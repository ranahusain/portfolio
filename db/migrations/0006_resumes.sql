-- Resumes are uploaded in the admin. One is the main download, the others open with a private link.

alter table resumes add column pages int;

-- Puts one resume in the place of another: its links, and being the main one. The old one goes to
-- the trash. Calling it the other way around undoes it.
create function swap_resume(p_old uuid, p_new uuid) returns void language plpgsql as $$
declare
  was_main boolean;
begin
  select is_main into was_main from resumes where id = p_old and deleted_at is null for update;
  if not found or p_old = p_new or not exists (select from resumes where id = p_new) then
    raise exception 'resume_not_found' using errcode = 'P0001';
  end if;
  update resume_links set resume_id = p_new where resume_id = p_old;
  update resumes set is_main = false, deleted_at = now() where id = p_old;
  update resumes set is_main = is_main or was_main, deleted_at = null where id = p_new;
end $$;

create function main_resume(p_id uuid) returns void language plpgsql as $$
begin
  if not exists (select from resumes where id = p_id) then
    raise exception 'resume_not_found' using errcode = 'P0001';
  end if;
  update resumes set is_main = false where is_main and id <> p_id;
  update resumes set is_main = true, deleted_at = null where id = p_id;
end $$;

-- Keeps an uploaded file. Until then a job waits to delete it, so nothing is left behind.
-- Asking twice, after a lost answer, adds it once.
create function add_resume(p_path text, p_name text, p_file text, p_pages int, p_instead uuid)
returns uuid language plpgsql as $$
declare
  made uuid;
  size bigint;
begin
  select id into made from resumes where path = p_path;
  if found then return made; end if;
  delete from jobs where kind = 'delete-files' and state = 'waiting' and payload ->> 'upload' = p_path
  returning (payload ->> 'bytes')::bigint into size;
  if size is null then
    raise exception 'resume_not_found' using errcode = 'P0001';
  end if;
  insert into resumes (name, file_name, path, bytes, pages)
  values (p_name, p_file, p_path, size, p_pages) returning id into made;
  if p_instead is not null then
    perform swap_resume(p_instead, made);
  elsif not exists (select from resumes where deleted_at is null and id <> made) then
    perform main_resume(made);
  end if;
  return made;
end $$;

-- Makes the pages of the live version again, such as when the resume buttons come or go.
create function publish_again(p_note text) returns versions language plpgsql as $$
declare
  v versions;
begin
  perform pg_advisory_xact_lock(hashtext('publish'));
  update versions set state = 'failed' where state = 'building';
  insert into versions (snapshot, changes, note)
  select snapshot, '[]', p_note from versions where state = 'live' returning * into v;
  if not found then
    raise exception 'nothing_to_publish' using errcode = 'P0001';
  end if;
  return v;
end $$;

revoke all on function swap_resume, main_resume, add_resume, publish_again from public;
grant execute on function swap_resume, main_resume, add_resume, publish_again to portfolio_app;
