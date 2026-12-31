-- Every table of the portfolio. Times are stored in UTC.

create function touch() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Files ----------------------------------------------------------------------

create table media (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  mime text not null,
  bytes bigint not null check (bytes >= 0),
  width int check (width > 0),
  height int check (height > 0),
  -- Where the important part of the photo is: 0 to 1 from the left and from the top.
  focus_x real not null default 0.5 check (focus_x between 0 and 1),
  focus_y real not null default 0.5 check (focus_y between 0 and 1),
  -- In the media bucket. sizes is a list like [{"width": 480, "path": "...", "bytes": 1234}].
  path text not null unique,
  sizes jsonb not null default '[]' check (jsonb_typeof(sizes) = 'array'),
  -- In the originals bucket.
  original_path text unique,
  state text not null default 'uploading' check (state in ('uploading', 'ready')),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger media_touch before update on media for each row execute function touch();

-- Content --------------------------------------------------------------------

create table items (
  id uuid primary key default gen_random_uuid(),
  -- The list of kinds lives in packages/content, so a new kind needs no migration.
  kind text not null check (kind ~ '^[a-z][a-z-]*$'),
  -- A section belongs to a page, a photo to an album, and so on.
  parent_id uuid references items on delete cascade check (parent_id <> id),
  slug text check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  position int not null default 0,
  hidden boolean not null default false,
  draft jsonb not null default '{}' check (jsonb_typeof(draft) = 'object'),
  -- What visitors see: the whole state of the item, or null when it isn't on the site.
  published jsonb check (jsonb_typeof(published) = 'object'),
  -- Only for the admin. Never part of a published version.
  private_notes text not null default '',
  -- Goes up with each edit, so two tabs can't overwrite each other.
  revision int not null default 1,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- One address per kind and parent. Items in the trash don't count.
  constraint items_slug_taken exclude using btree (
    kind with =,
    (coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid)) with =,
    slug with =
  ) where (slug is not null and deleted_at is null) deferrable initially immediate
);
create index items_list on items (kind, position) where deleted_at is null;
create index items_parent on items (parent_id);
create index items_trash on items (deleted_at) where deleted_at is not null;

create function items_edited() returns trigger language plpgsql as $$
begin
  if (new.draft, new.slug, new.hidden, new.parent_id, new.private_notes)
    is distinct from (old.draft, old.slug, old.hidden, old.parent_id, old.private_notes)
  then
    new.revision := old.revision + 1;
    new.updated_at := now();
  end if;
  return new;
end $$;
create trigger items_edited before update on items for each row execute function items_edited();

create table media_uses (
  item_id uuid not null references items on delete cascade,
  media_id uuid not null references media on delete cascade,
  place text not null check (place in ('draft', 'published')),
  primary key (media_id, item_id, place)
);
create index media_uses_item on media_uses (item_id);

-- Content always points to a file as {"media": "<id>"}. This keeps "where used" right by itself.
create function items_find_media() returns trigger language plpgsql as $$
begin
  delete from media_uses where item_id = new.id;
  insert into media_uses (item_id, media_id, place)
  select distinct new.id, m.id, found.place
  from (
    select 'draft' as place, jsonb_path_query(new.draft, 'strict $.**.media') #>> '{}' as ref
    union all
    select 'published', jsonb_path_query(new.published, 'strict $.**.media') #>> '{}'
  ) found
  join media m on m.id::text = found.ref;
  return null;
end $$;
create trigger items_find_media_new after insert on items
  for each row execute function items_find_media();
create trigger items_find_media_edit after update of draft, published on items
  for each row when (old.draft is distinct from new.draft or old.published is distinct from new.published)
  execute function items_find_media();

create table versions (
  id bigint generated always as identity primary key,
  -- Given when it goes live, so failed tries leave no gaps.
  number int unique,
  state text not null default 'building' check (state in ('building', 'live', 'old', 'failed')),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'array'),
  changes jsonb not null check (jsonb_typeof(changes) = 'array'),
  restored_from bigint references versions,
  created_at timestamptz not null default now(),
  live_at timestamptz,
  check ((state in ('live', 'old')) = (number is not null))
);
create unique index versions_one_live on versions (state) where state = 'live';
create unique index versions_one_building on versions (state) where state = 'building';

create table redirects (
  id uuid primary key default gen_random_uuid(),
  from_path text not null unique check (from_path ~ '^/'),
  to_path text not null check (to_path <> from_path),
  created_at timestamptz not null default now()
);

-- Messages -------------------------------------------------------------------

create table messages (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  email text not null default '',
  body text not null default '',
  -- Every answer as it was sent, because the form can be changed later.
  answers jsonb not null default '{}' check (jsonb_typeof(answers) = 'object'),
  label text,
  starred boolean not null default false,
  spam boolean not null default false,
  private_notes text not null default '',
  read_at timestamptz,
  replied_at timestamptz,
  archived_at timestamptz,
  -- When the email alert went out. Empty means it still has to be sent.
  alerted_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index messages_list on messages (created_at desc) where deleted_at is null;

-- Resume ---------------------------------------------------------------------

create table resumes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  file_name text not null,
  path text not null unique,
  bytes bigint not null check (bytes >= 0),
  is_main boolean not null default false,
  downloads int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  check (not (is_main and deleted_at is not null))
);
create unique index resumes_one_main on resumes (is_main) where is_main;

create table resume_links (
  id uuid primary key default gen_random_uuid(),
  resume_id uuid not null references resumes on delete cascade,
  code text not null unique check (length(code) >= 20),
  name text not null default '',
  downloads int not null default 0,
  off_at timestamptz,
  created_at timestamptz not null default now()
);
create index resume_links_resume on resume_links (resume_id);

-- Sign-in --------------------------------------------------------------------

create table admin_account (
  only_one boolean primary key default true check (only_one),
  username text not null check (length(username) between 3 and 40),
  email text not null,
  auth_user_id uuid not null,
  updated_at timestamptz not null default now()
);
create trigger admin_account_touch before update on admin_account
  for each row execute function touch();

create table admin_sessions (
  id uuid primary key default gen_random_uuid(),
  -- SHA-256 of the code in the cookie. The code itself is never stored.
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  device text not null default '',
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now()
);

create table sign_in_attempts (
  id bigint generated always as identity primary key,
  door text not null check (door in ('admin', 'private-site')),
  -- A hash of the visitor's address, not the address.
  place_hash text not null,
  at timestamptz not null default now()
);
create index sign_in_attempts_place on sign_in_attempts (door, place_hash, at);

create table activity (
  id bigint generated always as identity primary key,
  what text not null,
  detail jsonb not null default '{}',
  device text not null default '',
  at timestamptz not null default now()
);
create index activity_at on activity (at desc);

-- Links and numbers ----------------------------------------------------------

create table preview_links (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (length(code) >= 20),
  name text not null default '',
  expires_at timestamptz,
  off_at timestamptz,
  created_at timestamptz not null default now()
);

create table named_links (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  to_path text not null default '/' check (to_path ~ '^/'),
  off_at timestamptz,
  created_at timestamptz not null default now()
);

-- Totals only. Nothing here is about a single visitor.
create table stats_daily (
  day date not null,
  metric text not null,
  path text not null default '',
  country text not null default '',
  source text not null default '',
  device text not null default '',
  link_id uuid references named_links on delete cascade,
  total int not null default 0,
  constraint stats_daily_once unique nulls not distinct
    (day, metric, path, country, source, device, link_id)
);

-- Looking after the site -----------------------------------------------------

create table backups (
  id uuid primary key default gen_random_uuid(),
  reason text not null check (reason in ('daily', 'by-hand', 'before-restore')),
  state text not null default 'running' check (state in ('running', 'done', 'failed')),
  path text unique,
  bytes bigint,
  error text,
  created_at timestamptz not null default now()
);

create table jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  payload jsonb not null default '{}',
  run_at timestamptz not null default now(),
  state text not null default 'waiting' check (state in ('waiting', 'running', 'done', 'failed')),
  tries int not null default 0,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index jobs_next on jobs (run_at) where state = 'waiting';
create trigger jobs_touch before update on jobs for each row execute function touch();
