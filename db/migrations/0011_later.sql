-- Changes that go online later, link checks at night, choices of the admin, and a password for the
-- whole website.

-- Later ----------------------------------------------------------------------

-- One row for each change that waits. "steps" is what it does to the website, as it was when you
-- chose the time: [{"id": "...", "to": {...}}, {"id": "...", "position": 2}, {"id": "...", "gone": true}]
create table schedules (
  change_id text primary key,
  run_at timestamptz not null,
  steps jsonb not null check (jsonb_typeof(steps) = 'array'),
  created_at timestamptz not null default clock_timestamp()
);
create index schedules_run on schedules (run_at);

-- The pages are made when you choose the time. Until then the version waits here.
alter table versions drop constraint versions_state_check;
alter table versions add constraint versions_state_check
  check (state in ('building', 'waiting', 'live', 'old', 'failed'));
alter table versions add column run_at timestamptz;
-- The version it was made on top of. When something else is online by then, its pages are too old.
alter table versions add column base bigint references versions;
alter table versions add column ready boolean not null default false;
alter table versions add check ((state = 'waiting') <= (run_at is not null));
create unique index versions_one_waiting on versions (run_at) where state = 'waiting';

-- What the website would be with these changes. The same rules as before, now in a place of its own.
create function snapshot_with(p_changes jsonb) returns jsonb language sql stable as $$
  with removed as (
    select items_inside(array(
      select i.id from items i join jsonb_array_elements(p_changes) c on c ->> 'id' = i.id::text
      where i.deleted_at is not null)) as id
  )
  select coalesce(jsonb_agg(s.state order by s.kind, (s.state ->> 'position')::float8, s.id), '[]')
  from (
    select i.id, i.kind, case
      when i.deleted_at is not null and i.id in (select id from removed) then null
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
  where s.state is not null
$$;

create or replace function publish_these(p_changes jsonb, p_note text) returns versions
language plpgsql as $$
declare
  v versions;
begin
  perform pg_advisory_xact_lock(hashtext('publish'));
  v := save_build(snapshot_with(p_changes), null);
  update versions set note = p_note where id = v.id returning * into v;
  return v;
end $$;

-- What has to happen to get from one website to the other.
create function steps_between(p_before jsonb, p_after jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(case
    when b.s is null then jsonb_build_object('id', a.s -> 'id', 'gone', true)
    when a.s - 'position' = b.s - 'position'
      then jsonb_build_object('id', b.s -> 'id', 'position', b.s -> 'position')
    else jsonb_build_object('id', b.s -> 'id', 'to', b.s) end), '[]')
  from jsonb_array_elements(p_before) a (s)
  full join jsonb_array_elements(p_after) b (s) on a.s ->> 'id' = b.s ->> 'id'
  where a.s is distinct from b.s
$$;

create function take_steps(p_snapshot jsonb, p_steps jsonb) returns jsonb
language sql immutable as $$
  with recursive after as (
    select coalesce(t.step -> 'to', a.s
      || case when t.step ? 'position' then jsonb_build_object('position', t.step -> 'position') else '{}' end) as s
    from jsonb_array_elements(p_snapshot) a (s)
    full join jsonb_array_elements(p_steps) t (step) on a.s ->> 'id' = t.step ->> 'id'
    where not coalesce(t.step ? 'gone', false)
  ), gone as (
    -- What sits inside something that goes, goes with it.
    select t.step ->> 'id' as id from jsonb_array_elements(p_steps) t (step) where t.step ? 'gone'
    union
    select a.s ->> 'id' from after a join gone g on a.s ->> 'parent_id' = g.id
  )
  select coalesce(jsonb_agg(s order by s ->> 'kind', (s ->> 'position')::float8, s ->> 'id'), '[]')
  from after where s is not null and s ->> 'id' not in (select id from gone)
$$;

-- p_changes is the same list as for publish_these.
create function schedule_these(p_changes jsonb, p_at timestamptz) returns void
language plpgsql as $$
declare
  now_live jsonb;
  c jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('publish'));
  now_live := live_snapshot();
  for c in select * from jsonb_array_elements(p_changes) loop
    insert into schedules (change_id, run_at, steps)
    values (c ->> 'id', p_at, steps_between(now_live, snapshot_with(jsonb_build_array(c))))
    on conflict (change_id) do update
      set run_at = excluded.run_at, steps = excluded.steps, created_at = clock_timestamp();
  end loop;
  -- All pages that wait are made again, so they never show an old plan.
  update versions set ready = false where state = 'waiting';
end $$;

create function unschedule(p_ids text[]) returns void language sql as $$
  delete from schedules where change_id = any (p_ids);
  update versions set ready = false where state = 'waiting';
$$;

-- Makes the version for one moment again, on top of what is online or planned before it.
-- Nothing comes back when there is nothing left to change: then the plan goes away.
create function schedule_build(p_at timestamptz) returns setof versions
language plpgsql as $$
declare
  before versions;
  snap jsonb;
  step jsonb;
  v versions;
begin
  perform pg_advisory_xact_lock(hashtext('publish'));
  update versions w set state = 'failed' where w.state = 'waiting'
    and (w.run_at >= p_at or not exists (select from schedules s where s.run_at = w.run_at));
  select * into before from versions where state = 'waiting' order by run_at desc limit 1;
  if not found then
    select * into before from versions where state = 'live';
  end if;
  snap := coalesce(before.snapshot, '[]');
  for step in select steps from schedules where run_at = p_at order by created_at loop
    snap := take_steps(snap, step);
  end loop;

  if exists (
    select from jsonb_array_elements(snap) s where s ->> 'parent_id' is not null
      and not exists (select from jsonb_array_elements(snap) p where p ->> 'id' = s ->> 'parent_id')
  ) then
    raise exception 'needs_parent' using errcode = 'P0001';
  end if;
  if exists (
    select from jsonb_array_elements(snap) s where s ->> 'slug' is not null
    group by s ->> 'kind', s ->> 'parent_id', s ->> 'slug' having count(*) > 1
  ) then
    raise exception 'address_taken' using errcode = 'P0001';
  end if;

  if list_changes(coalesce(before.snapshot, '[]'), snap) = '[]' then
    delete from schedules where run_at = p_at;
    return;
  end if;
  insert into versions (state, snapshot, changes, note, run_at, base)
  values ('waiting', snap, list_changes(coalesce(before.snapshot, '[]'), snap),
    'Published at the time you chose', p_at, before.id)
  returning * into v;
  return next v;
end $$;

-- True when every planned moment has its pages, each on top of the one before.
create function schedules_fine() returns boolean language sql stable as $$
  select coalesce(bool_and(coalesce(v.ready, false) and v.base is not distinct from coalesce(v.before,
    (select id from versions where state = 'live'))), true)
  from (select distinct run_at from schedules) s
  left join (
    select run_at, ready, base, lag(id) over (order by run_at) as before
    from versions w where state = 'waiting' and exists (select from schedules p where p.run_at = w.run_at)
  ) v using (run_at)
$$;

-- The switch for a version that waited. Pages that are too old never go online.
create function schedule_finish(p_version bigint) returns int language plpgsql as $$
declare
  v versions;
  n int;
begin
  perform pg_advisory_xact_lock(hashtext('publish'));
  select * into v from versions where id = p_version and state = 'waiting' for update;
  if not found or not v.ready
    or v.base is distinct from (select id from versions where state = 'live') then
    raise exception 'plan_too_old' using errcode = 'P0001';
  end if;
  -- Somebody is publishing at this very moment. The timer comes back.
  if exists (select from versions where state = 'building' and created_at > now() - interval '5 minutes') then
    raise exception 'busy_publishing' using errcode = 'P0001';
  end if;
  update versions set state = 'failed' where state = 'building';
  update versions set state = 'building' where id = v.id;
  n := publish_finish(v.id);
  delete from schedules where run_at <= v.run_at;
  return n;
end $$;

-- Links to other websites ----------------------------------------------------

create table link_checks (
  address text primary key,
  found text not null default '',
  -- How many nights in a row it was broken. One bad night says little.
  broken int not null default 0,
  checked_at timestamptz,
  told boolean not null default false
);

-- Follows what is online now.
create function collect_links(p_own text) returns void language sql as $$
  with now_used as (
    select distinct l #>> '{}' as address
    from items i, jsonb_path_query(i.published -> 'data', 'strict $.** ? (@.to == "web").address') l
    where i.published is not null and i.published ->> 'hidden' = 'false'
      and l #>> '{}' ~ '^https?://' and not starts_with(l #>> '{}', p_own)
  ), gone as (
    delete from link_checks where address not in (select address from now_used)
  )
  insert into link_checks (address) select address from now_used on conflict do nothing
$$;

-- Yours ----------------------------------------------------------------------

-- Choices that are the same on every device, such as which emails you want.
alter table admin_account add column prefs jsonb not null default '{}';
-- The password for the whole website, while it is private. Only a slow hash of it is kept.
-- site_key is what an open browser keeps, and it changes with the password.
alter table admin_account add column site_salt text, add column site_hash text, add column site_key text;

-- Slow on purpose, so guessing takes long. Together with at most 5 tries in 15 minutes.
create function slow_hash(p_text text, p_salt text) returns text language plpgsql immutable as $$
declare
  h bytea := convert_to(p_salt || p_text, 'UTF8');
begin
  for i in 1..20000 loop
    h := sha256(h || convert_to(p_salt, 'UTF8'));
  end loop;
  return encode(h, 'hex');
end $$;

revoke all on schedules, link_checks from public;
grant select, insert, update, delete on schedules, link_checks to portfolio_app;
revoke all on function snapshot_with, steps_between, take_steps, schedule_these, unschedule, schedule_build,
  schedules_fine, schedule_finish, collect_links, slow_hash from public;
grant execute on function snapshot_with, steps_between, take_steps, schedule_these, unschedule, schedule_build,
  schedules_fine, schedule_finish, collect_links, slow_hash to portfolio_app;
