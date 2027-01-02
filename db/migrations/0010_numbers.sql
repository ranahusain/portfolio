-- Visitor numbers. What stays is totals, and each total says one thing only: how many visitors,
-- or how many of them from one country. Nobody can put them together into one person.

-- A visitor is a code made from the address and browser, with a secret that changes every day.
-- Both are gone after the day. The address itself never arrives here.
create table visit_days (
  day date primary key,
  secret text not null default gen_random_uuid()::text || gen_random_uuid()::text
);
create table visitors_today (
  day date not null references visit_days on update cascade on delete cascade,
  code text not null,
  seen int not null default 0,
  primary key (day, code)
);

-- The day of the owner.
create function stats_day() returns date language sql stable as $$
  select (now() at time zone 'Asia/Karachi')::date
$$;

create function add_one(p_metric text, p_path text default '', p_country text default '',
  p_source text default '', p_device text default '', p_link uuid default null)
returns void language sql as $$
  insert into stats_daily (day, metric, path, country, source, device, link_id, total)
  values (stats_day(), p_metric, p_path, p_country, p_source, p_device, p_link, 1)
  on conflict on constraint stats_daily_once do update set total = stats_daily.total + 1
$$;

-- One page that was opened, or one link that was followed (p_what is 'view', 'demo' or 'code').
-- p_who is a hash already. Here it is mixed with the secret of the day.
create function count_visit(p_what text, p_who text, p_path text, p_country text, p_source text,
  p_device text, p_link text) returns void language plpgsql as $$
declare
  today date := stats_day();
  who text;
  times int;
  link uuid;
begin
  delete from visit_days where day < today;
  insert into visit_days (day) values (today) on conflict do nothing;
  select encode(sha256(convert_to(secret || p_who, 'UTF8')), 'hex') into who
  from visit_days where day = today;
  insert into visitors_today as v (day, code, seen) values (today, who, 1)
  on conflict (day, code) do update set seen = v.seen + 1 returning seen into times;
  -- A program that reloads all day does not get to change the numbers.
  if times > 200 then return; end if;

  if p_what <> 'view' then
    perform add_one(p_what || '-open');
    return;
  end if;
  if times = 1 then
    perform add_one('visitor');
    perform add_one('country', p_country => p_country);
    perform add_one('source', p_source => p_source);
    perform add_one('device', p_device => p_device);
  end if;
  -- Made-up addresses must not fill the table.
  if exists (select from stats_daily where day = today and metric = 'view' and path = p_path)
    or (select count(*) from stats_daily where day = today and metric = 'view') < 200 then
    perform add_one('view', p_path => p_path);
  end if;
  select id into link from named_links where code = p_link and off_at is null;
  if link is not null then perform add_one('link', p_link => link); end if;
end $$;

-- All totals of the last p_days days, and the visitors of the same time before that.
create function numbers(p_days int) returns json language sql stable as $$
  with s as (select * from stats_daily where day > stats_day() - p_days)
  select json_build_object(
    'today', stats_day(),
    'since', (select min(day) from stats_daily where metric = 'visitor'),
    'days', (select coalesce(json_agg(json_build_array(day, total) order by day), '[]')
      from s where metric = 'visitor'),
    'before', (select coalesce(sum(total), 0) from stats_daily where metric = 'visitor'
      and day <= stats_day() - p_days and day > stats_day() - 2 * p_days),
    'parts', (select coalesce(json_agg(p), '[]') from (
      select metric, path || country || source || device as name, sum(total)::int as total
      from s where metric not in ('visitor', 'link') group by 1, 2 order by 3 desc, 2) p))
$$;

create function named_link_list() returns json language sql stable as $$
  select coalesce(json_agg(json_build_object('id', l.id, 'code', l.code, 'name', l.name,
    'path', l.to_path, 'opened', (select coalesce(sum(total), 0) from stats_daily where link_id = l.id),
    'last', (select max(day) from stats_daily where link_id = l.id)) order by l.created_at), '[]')
  from named_links l
$$;

revoke all on visit_days, visitors_today from public;
grant select, insert, update, delete on visit_days, visitors_today to portfolio_app;
revoke all on function stats_day, add_one, count_visit, numbers, named_link_list from public;
grant execute on function stats_day, add_one, count_visit, numbers, named_link_list to portfolio_app;
