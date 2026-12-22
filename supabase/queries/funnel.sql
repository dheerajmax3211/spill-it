-- The four signals of DESIGN §1. Run it in the Supabase dashboard (SQL editor).
-- A visitor is one browser. Someone who opens the link in an app's own browser and then again in
-- their usual one counts twice, so signal 2 reads a little low.
with
  -- "Of the first 10 groups": in the order they were created through the app.
  first_groups as (
    select g.id, g.timezone, (g.created_at at time zone g.timezone)::date as day_one
    from events e join groups g on g.id = e.group_id
    where e.name = 'group_created'
    order by e.created_at, g.id
    limit 10
  ),
  -- Days 8 to 14 of each group on which at least 2 guesses were made.
  playing_days as (
    select f.id, (x.created_at at time zone f.timezone)::date as day
    from first_groups f
    join rounds r on r.group_id = f.id and r.kind = 'daily'
    join guesses x on x.round_id = r.id
    where (x.created_at at time zone f.timezone)::date between f.day_one + 7 and f.day_one + 13
    group by f.id, 2
    having count(*) >= 2
  ),
  retention as (
    select
      count(*) filter (where (select count(*) from playing_days p where p.id = f.id) >= 4) as still_playing,
      count(*) filter (where (now() at time zone f.timezone)::date > f.day_one + 13) as reached_day_14,
      count(*) as groups
    from first_groups f
  ),
  -- Visitors (not yet members) who opened a group link, one per browser.
  opened as (
    select distinct props->>'visitorId' as visitor from events
    where name = 'link_opened' and props->>'member' = 'false' and group_id is not null
  ),
  guessed as (
    select distinct props->>'visitorId' as visitor from events
    where name = 'teaser_guessed' and props->>'visitorId' is not null
  ),
  joined as (
    select distinct props->>'visitorId' as visitor from events
    where name = 'member_joined' and props->>'visitorId' is not null
  ),
  open_to_guess as (
    select count(*) as total, count(*) filter (where visitor in (select visitor from guessed)) as made
    from opened
  ),
  guess_to_join as (
    select count(*) as total, count(*) filter (where visitor in (select visitor from joined)) as made
    from guessed
  ),
  gifts as (
    select count(distinct group_id) as groups, count(*) as requests from gift_requests
  )
select 1 as "order", 'First 10 groups still playing on day 14' as signal,
       still_playing::text as value, '3 or more' as bar,
       format('%s of %s groups have reached day 14', reached_day_14, groups) as detail
from retention
union all
select 2, 'Link opened → guess made',
       case when total = 0 then 'no data' else round(100.0 * made / total)::text || '%' end, '60%',
       format('%s of %s visitors', made, total)
from open_to_guess
union all
select 3, 'Guesser → joins the group',
       case when total = 0 then 'no data' else round(100.0 * made / total)::text || '%' end, '40%',
       format('%s of %s guessers', made, total)
from guess_to_join
union all
select 4, 'Groups that asked for a gift', groups::text, '1 or more (who also pay)',
       format('%s requests; payment happens by UPI outside the app', requests)
from gifts
order by 1;
