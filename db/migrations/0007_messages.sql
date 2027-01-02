-- The contact form. Messages are saved first, and the email alert follows.

-- Why the last email alert didn't go out. Empty when it did, or when none was needed.
alter table messages add column alert_error text;

-- Old messages are deleted after this many months. Empty means never.
alter table admin_account add column message_months int check (message_months between 1 and 120);

-- The limit for each visitor uses the same table as sign-in.
alter table sign_in_attempts drop constraint sign_in_attempts_door_check;
alter table sign_in_attempts add constraint sign_in_attempts_door_check
  check (door in ('admin', 'private-site', 'contact'));

-- Old messages go to the trash first. Spam and the trash are emptied after 30 days.
-- Starred messages stay. Gives back how many went to the trash.
create function tidy_messages() returns int language plpgsql as $$
declare
  moved int;
begin
  delete from messages where deleted_at < now() - interval '30 days'
    or (spam and not starred and created_at < now() - interval '30 days');
  update messages set deleted_at = now()
  where deleted_at is null and not starred and created_at < now() - make_interval(months =>
    (select message_months from admin_account));
  get diagnostics moved = row_count;
  return moved;
end $$;

revoke all on function tidy_messages from public;
grant execute on function tidy_messages to portfolio_app;
