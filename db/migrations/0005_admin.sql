-- What the admin needs: saving a draft from two places, publishing a choice of changes, and history.

-- An item can be put between two others without moving the rest.
drop view item_changes;
alter table items alter column position type float8;
create view item_changes with (security_invoker = true) as
select i.id, i.kind, i.parent_id,
  case when i.deleted_at is not null then 'removed'
       when i.published is null then 'added'
       else 'changed' end as change,
  i.published as before,
  case when i.deleted_at is null then item_state(i) end as after,
  i.updated_at
from items i
where (i.deleted_at is null and i.published is distinct from item_state(i))
   or (i.deleted_at is not null and i.published is not null);
grant select on item_changes to portfolio_app;

-- Items that are saved together may swap addresses, and may come in any order.
alter table items alter constraint items_parent_id_fkey deferrable initially immediate;

alter table versions add column note text not null default '';

-- A new place or a move to the trash is an edit too, so a second device can't undo it unseen.
create or replace function items_edited() returns trigger language plpgsql as $$
begin
  if (new.draft, new.slug, new.hidden, new.parent_id, new.private_notes, new.missing, new.position, new.deleted_at)
    is distinct from
    (old.draft, old.slug, old.hidden, old.parent_id, old.private_notes, old.missing, old.position, old.deleted_at)
  then
    new.revision := old.revision + 1;
    new.updated_at := now();
  end if;
  return new;
end $$;

-- The same as before, with places that can lie between two others.
create or replace function publish_finish(p_version bigint) returns int
language plpgsql as $$
declare
  v versions;
  clean uuid[] := '{}';
  next_number int;
begin
  perform pg_advisory_xact_lock(hashtext('publish'));
  select * into v from versions where id = p_version and state = 'building' for update;
  if not found then
    raise exception 'build_not_found' using errcode = 'P0001',
      detail = 'It was given up, replaced by a newer build, or already finished.';
  end if;

  if v.restored_from is not null then
    -- Items without unpublished edits follow the old version. Edits are never overwritten.
    select coalesce(array_agg(i.id), '{}') into clean
    from items i where not exists (select from item_changes c where c.id = i.id);
    -- An address that a newer item uses now is left to that item.
    update items i set
      parent_id = (s.s ->> 'parent_id')::uuid, slug = s.s ->> 'slug',
      position = (s.s ->> 'position')::float8, hidden = (s.s ->> 'hidden')::boolean,
      draft = s.s -> 'data', deleted_at = null
    from jsonb_array_elements(v.snapshot) s (s)
    where i.id = (s.s ->> 'id')::uuid and i.id = any (clean)
      and not exists (
        select from items o
        where o.id <> i.id and o.deleted_at is null and o.kind = i.kind
          and o.parent_id is not distinct from (s.s ->> 'parent_id')::uuid
          and o.slug = s.s ->> 'slug'
          and not (o.id = any (clean) and v.snapshot @> jsonb_build_array(jsonb_build_object('id', o.id)))
      );
    -- Items that were deleted forever come back too.
    insert into items (id, kind, parent_id, slug, position, hidden, draft)
    select (s.s ->> 'id')::uuid, s.s ->> 'kind', (s.s ->> 'parent_id')::uuid,
      case when exists (
        select from items o
        where o.deleted_at is null and o.kind = s.s ->> 'kind'
          and o.parent_id is not distinct from (s.s ->> 'parent_id')::uuid
          and o.slug = s.s ->> 'slug'
      ) then (s.s ->> 'slug') || '-' || left(s.s ->> 'id', 8) else s.s ->> 'slug' end,
      (s.s ->> 'position')::float8, (s.s ->> 'hidden')::boolean, s.s -> 'data'
    from jsonb_array_elements(v.snapshot) s (s)
    where not exists (select from items i where i.id = (s.s ->> 'id')::uuid);
  end if;

  update items i set published = s.s
  from jsonb_array_elements(v.snapshot) s (s)
  where i.id = (s.s ->> 'id')::uuid and i.published is distinct from s.s;
  update items i set published = null
  where i.published is not null
    and not exists (select from jsonb_array_elements(v.snapshot) s (s) where (s.s ->> 'id')::uuid = i.id);

  select coalesce(max(number), 0) + 1 into next_number from versions;
  update versions set state = 'old' where state = 'live';
  update versions set state = 'live', number = next_number, live_at = now() where id = v.id;
  return next_number;
end $$;

-- One item as the admin gets it.
create function admin_item(i items) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', i.id, 'kind', i.kind, 'parent_id', i.parent_id, 'slug', i.slug, 'position', i.position,
    'hidden', i.hidden, 'data', i.draft, 'note', i.private_notes, 'deleted', i.deleted_at,
    'revision', i.revision, 'edited', i.updated_at,
    -- Most items are published as they are, so they are not sent twice.
    'published', case when i.published = item_state(i) then 'true'::jsonb else i.published end)
$$;

-- Saves edits. Each one says which revision it was made from. When somebody saved that item in the
-- meantime, it is left alone and sent back, so the admin can ask which one to keep.
create function save_items(p_rows jsonb, p_gone jsonb) returns jsonb language plpgsql as $$
declare
  r record;
  cur items;
  saved jsonb := '{}';
  clash jsonb := '[]';
  gone uuid[];
begin
  set constraints all deferred;
  for r in
    select * from jsonb_to_recordset(p_rows) as x (id uuid, kind text, parent_id uuid, slug text,
      position float8, hidden boolean, data jsonb, note text, deleted timestamptz, revision int)
    order by id
  loop
    select * into cur from items where id = r.id for update;
    if not found then
      insert into items (id, kind, parent_id, slug, position, hidden, draft, private_notes, deleted_at)
      values (r.id, r.kind, r.parent_id, r.slug, r.position, r.hidden, r.data, r.note, r.deleted)
      returning * into cur;
    elsif (cur.draft, cur.slug, cur.hidden, cur.parent_id, cur.private_notes, cur.position, cur.deleted_at is null)
      is not distinct from (r.data, r.slug, r.hidden, r.parent_id, r.note, r.position, r.deleted is null)
    then
      -- Saved before, but the answer got lost on the way.
      null;
    elsif cur.revision <> r.revision then
      clash := clash || jsonb_build_array(admin_item(cur));
      continue;
    else
      update items set parent_id = r.parent_id, slug = r.slug, position = r.position,
        hidden = r.hidden, draft = r.data, private_notes = r.note, deleted_at = r.deleted
      where id = r.id returning * into cur;
    end if;
    saved := saved || jsonb_build_object(cur.id, cur.revision);
  end loop;

  -- Gone for good. What is online, or holds something else, waits in the trash.
  select coalesce(array_agg(i.id), '{}') into gone
  from items i join jsonb_to_recordset(p_gone) as g (id uuid, revision int)
    on g.id = i.id and g.revision = i.revision;
  update items set deleted_at = now() where id = any (gone) and deleted_at is null;
  delete from items i where i.id = any (gone) and i.published is null
    and not exists (select from items_inside(array[i.id]) x join items o on o.id = x
      where o.id <> all (gone) or o.published is not null);

  set constraints all immediate;
  return jsonb_build_object('saved', saved, 'conflicts', clash);
end $$;

-- Step 1 of publishing a choice. p_changes is a list like [{"id": "..."}, {"id": "order:role:"}].
-- "order:<kind>:<parent>" puts a new order online. "data" can stand in for the draft of an item,
-- such as the same item without a link to something that is not online yet.
create function publish_these(p_changes jsonb, p_note text) returns versions
language plpgsql as $$
declare
  removed uuid[];
  snap jsonb;
  v versions;
begin
  perform pg_advisory_xact_lock(hashtext('publish'));
  select array(select items_inside(array(
    select i.id from items i join jsonb_array_elements(p_changes) c on c ->> 'id' = i.id::text
    where i.deleted_at is not null))) into removed;

  select coalesce(jsonb_agg(s.state order by s.kind, (s.state ->> 'position')::float8, s.id), '[]') into snap
  from (
    select i.id, i.kind, case
      when i.id = any (removed) and i.deleted_at is not null then null
      when c.change is not null and i.deleted_at is null then
        item_state(i)
        || jsonb_build_object('position',
          case when o.change is null and i.published is not null
            then i.published -> 'position' else to_jsonb(i.position) end)
        || case when c.change ? 'data' then jsonb_build_object('data', c.change -> 'data') else '{}' end
      when o.change is not null and i.published is not null and i.deleted_at is null then
        i.published || jsonb_build_object('position', i.position)
      else i.published end as state
    from items i
    left join jsonb_array_elements(p_changes) c (change) on c.change ->> 'id' = i.id::text
    left join jsonb_array_elements(p_changes) o (change)
      on o.change ->> 'id' = 'order:' || i.kind || ':' || coalesce(i.parent_id::text, '')
  ) s
  where s.state is not null;

  v := save_build(snap, null);
  update versions set note = p_note where id = v.id returning * into v;
  return v;
end $$;

revoke all on function admin_item, save_items, publish_these from public;
grant execute on function admin_item, save_items, publish_these to portfolio_app;
