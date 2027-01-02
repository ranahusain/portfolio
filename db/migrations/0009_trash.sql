-- The nightly clean-up must not take a picture from a deleted project that can still come back.
create or replace function empty_trash(p_before timestamptz, p_ids uuid[] default null) returns jsonb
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
      -- By itself, a picture never goes before the things that show it, also when those are in the trash.
      and (p_ids is not null or not exists (select from media_uses u where u.media_id = m.id))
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
