-- Facts the owner still has to give, such as [{"field": "start", "need": "Month and year it began"}].
-- Kept beside the content, so it is never part of a published version.
alter table items add column missing jsonb not null default '[]' check (jsonb_typeof(missing) = 'array');

create or replace function items_edited() returns trigger language plpgsql as $$
begin
  if (new.draft, new.slug, new.hidden, new.parent_id, new.private_notes, new.missing)
    is distinct from (old.draft, old.slug, old.hidden, old.parent_id, old.private_notes, old.missing)
  then
    new.revision := old.revision + 1;
    new.updated_at := now();
  end if;
  return new;
end $$;
