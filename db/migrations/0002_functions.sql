-- Work that must fully succeed or not happen at all.
-- Errors have a short name as their message, such as nothing_to_publish. The API turns it into words.

create function item_state(i items) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'id', i.id, 'kind', i.kind, 'parent_id', i.parent_id, 'slug', i.slug,
    'position', i.position, 'hidden', i.hidden, 'data', i.draft
  )
$$;

-- What visitors can't see yet.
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

-- An item and everything inside it.
create function items_inside(p_ids uuid[]) returns setof uuid language sql stable as $$
  with recursive tree as (
    select id from items where id = any (p_ids)
    union
    select c.id from items c join tree t on c.parent_id = t.id
  )
  select id from tree
$$;

create function list_changes(p_before jsonb, p_after jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', coalesce(a.s, b.s) -> 'id',
    'kind', coalesce(a.s, b.s) -> 'kind',
    'name', coalesce(
      coalesce(a.s, b.s) #>> '{data,title}', coalesce(a.s, b.s) #>> '{data,name}',
      coalesce(a.s, b.s) ->> 'slug', ''),
    'change', case when b.s is null then 'added' when a.s is null then 'removed' else 'changed' end
  ) order by coalesce(a.s, b.s) ->> 'kind', coalesce(a.s, b.s) ->> 'id'), '[]')
  from (select s from jsonb_array_elements(p_before) s) b
  full join (select s from jsonb_array_elements(p_after) s) a on a.s ->> 'id' = b.s ->> 'id'
  where a.s is distinct from b.s
$$;

create function live_snapshot() returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(published order by kind, position, id), '[]')
  from items where published is not null
$$;

-- Shared by publishing and bringing back. Any unfinished build is given up first.
create function save_build(p_snapshot jsonb, p_restored_from bigint) returns versions
language plpgsql as $$
declare
  v versions;
begin
  if exists (
    select from jsonb_array_elements(p_snapshot) s
    where s ->> 'parent_id' is not null
      and not exists (select from jsonb_array_elements(p_snapshot) p where p ->> 'id' = s ->> 'parent_id')
  ) then
    raise exception 'needs_parent' using errcode = 'P0001',
      detail = 'An item is inside something that would not be on the site.';
  end if;
  if exists (
    select from jsonb_array_elements(p_snapshot) s
    where s ->> 'slug' is not null
    group by s ->> 'kind', s ->> 'parent_id', s ->> 'slug' having count(*) > 1
  ) then
    raise exception 'address_taken' using errcode = 'P0001',
      detail = 'Two items would have the same address on the site.';
  end if;

  update versions set state = 'failed' where state = 'building';
  insert into versions (snapshot, changes, restored_from)
  values (p_snapshot, list_changes(live_snapshot(), p_snapshot), p_restored_from)
  returning * into v;
  if v.changes = '[]' then
    raise exception 'nothing_to_publish' using errcode = 'P0001';
  end if;
  return v;
end $$;

-- Step 1 of publishing. Give no list to publish everything. The site doesn't change yet.
create function publish_start(p_ids uuid[] default null) returns versions
language plpgsql as $$
declare
  chosen uuid[];
  snap jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('publish'));
  -- Removing something also removes what is inside it.
  select array_agg(c.id) into chosen
  from item_changes c
  where p_ids is null or c.id = any (p_ids)
    or (c.change = 'removed' and c.id in (
      select items_inside(array(select id from items where id = any (p_ids) and deleted_at is not null))));

  select coalesce(jsonb_agg(s.state order by s.kind, s.pos, s.id), '[]') into snap
  from (
    select i.id, i.kind, i.position as pos,
      case when i.id = any (chosen)
        then case when i.deleted_at is null then item_state(i) end
        else i.published end as state
    from items i
  ) s
  where s.state is not null;
  return save_build(snap, null);
end $$;

-- The same first step, for bringing back an old version.
create function restore_start(p_version bigint) returns versions
language plpgsql as $$
declare
  snap jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('publish'));
  select snapshot into snap from versions where id = p_version and state = 'old';
  if snap is null then
    raise exception 'version_not_found' using errcode = 'P0001';
  end if;
  return save_build(snap, p_version);
end $$;

-- Step 2, when all pages are uploaded. After this, the version is live.
create function publish_finish(p_version bigint) returns int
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
      position = (s.s ->> 'position')::int, hidden = (s.s ->> 'hidden')::boolean,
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
      (s.s ->> 'position')::int, (s.s ->> 'hidden')::boolean, s.s -> 'data'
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

-- The list must hold exactly the items that are there now, so a second tab can't lose one.
create function reorder_items(p_kind text, p_parent uuid, p_ids uuid[]) returns void
language plpgsql as $$
begin
  perform from items
  where kind = p_kind and parent_id is not distinct from p_parent and deleted_at is null
  for update;
  if (select array_agg(id order by id) from items
      where kind = p_kind and parent_id is not distinct from p_parent and deleted_at is null)
    is distinct from (select array_agg(x order by x) from unnest(p_ids) x)
  then
    raise exception 'list_changed' using errcode = 'P0001';
  end if;
  update items i set position = o.n
  from unnest(p_ids) with ordinality o (id, n)
  where i.id = o.id and i.position <> o.n;
end $$;

-- Everything inside goes along, with the same time, so it can come back together.
create function trash_items(p_ids uuid[]) returns int language plpgsql as $$
declare
  n int;
begin
  update items set deleted_at = now()
  where id in (select items_inside(p_ids)) and deleted_at is null;
  get diagnostics n = row_count;
  return n;
end $$;

create function untrash_items(p_ids uuid[]) returns int language plpgsql as $$
declare
  n int;
begin
  if exists (
    select from items i join items p on p.id = i.parent_id
    where i.id = any (p_ids) and p.deleted_at is not null and p.id <> all (p_ids)
  ) then
    raise exception 'parent_in_trash' using errcode = 'P0001';
  end if;
  with recursive tree as (
    select id, deleted_at from items where id = any (p_ids) and deleted_at is not null
    union
    select c.id, c.deleted_at from items c join tree t on c.parent_id = t.id
    where c.deleted_at = t.deleted_at
  )
  update items i set deleted_at = null from tree t where i.id = t.id;
  get diagnostics n = row_count;
  return n;
end $$;

-- Deletes forever: everything that was in the trash before a time, or only the chosen things.
-- What visitors still see stays until the removal is published. Files in the buckets are deleted
-- by a job, saved together with this, so no file is forgotten.
create function empty_trash(p_before timestamptz, p_ids uuid[] default null) returns jsonb
language plpgsql as $$
declare
  gone uuid[];
  n int;
  total int := 0;
  waiting int;
  public_files text[];
  original_files text[];
  resume_files text[];
begin
  perform pg_advisory_xact_lock(hashtext('publish'));

  select coalesce(array_agg(i.id), '{}') into gone from items i
  where i.deleted_at < p_before and (p_ids is null or i.id = any (p_ids))
    and not exists (
      select from items x
      where x.id in (select items_inside(array[i.id])) and (x.published is not null or x.deleted_at is null)
    );
  delete from items where id = any (gone);
  total := cardinality(gone);

  with dead as (
    delete from media m
    where m.deleted_at < p_before and (p_ids is null or m.id = any (p_ids))
      and not exists (select from media_uses u where u.media_id = m.id and u.place = 'published')
    returning m.*
  )
  select count(*), array_agg(d.original_path) filter (where d.original_path is not null),
    array_agg(d.path) || (select array_agg(z ->> 'path') from dead e, jsonb_array_elements(e.sizes) z)
  into n, original_files, public_files from dead d;
  total := total + n;

  with dead as (
    delete from resumes r
    where r.deleted_at < p_before and (p_ids is null or r.id = any (p_ids))
    returning r.path
  )
  select count(*), array_agg(path) into n, resume_files from dead;
  total := total + n;

  delete from messages where deleted_at < p_before and (p_ids is null or id = any (p_ids));
  get diagnostics n = row_count;
  total := total + n;

  if public_files is not null or original_files is not null or resume_files is not null then
    insert into jobs (kind, payload) values ('delete-files', jsonb_build_object(
      'media', coalesce(to_jsonb(public_files), '[]'),
      'originals', coalesce(to_jsonb(original_files), '[]'),
      'resumes', coalesce(to_jsonb(resume_files), '[]')));
  end if;

  select (select count(*) from items where deleted_at < p_before and (p_ids is null or id = any (p_ids)))
       + (select count(*) from media where deleted_at < p_before and (p_ids is null or id = any (p_ids)))
  into waiting;
  return jsonb_build_object('deleted', total, 'waiting', waiting);
end $$;
