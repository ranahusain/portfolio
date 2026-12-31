-- The website signs in to the database as portfolio_app. It can use its own tables and nothing else.
-- It gets a password outside this file: npm run db -- app-password test

do $$ begin
  if not exists (select from pg_roles where rolname = 'portfolio_app') then
    create role portfolio_app nologin;
  end if;
end $$;

revoke all on all tables in schema public from public;
revoke all on all functions in schema public from public;

grant usage on schema public to portfolio_app;
grant select, insert, update, delete on
  media, items, media_uses, redirects, messages, resumes, resume_links, admin_account,
  admin_sessions, sign_in_attempts, preview_links, named_links, stats_daily, backups, jobs
  to portfolio_app;
-- History can't be deleted, and the activity list can't be rewritten.
grant select, insert, update on versions to portfolio_app;
grant select, insert, delete on activity to portfolio_app;
grant select on item_changes to portfolio_app;
grant execute on all functions in schema public to portfolio_app;
