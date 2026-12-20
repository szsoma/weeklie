-- Weekly counts for the Stats screen, frozen the day after a week ends.
--
-- Weeks keep changing after they end (unfinished tasks move on, wrap-up
-- sends them to next week), so counts rebuilt later would undercount what
-- was planned. Counts only: no titles or notes, so erasing deleted tasks
-- (purge_deleted_tasks) still erases everything they said.

create table if not exists public.week_stats (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  week_id text not null,                                  -- same as getWeekId: 'IYYY-"W"IW'
  planned integer not null default 0,                     -- tasks that were on the week's days
  done integer not null default 0,
  carried integer not null default 0,                     -- moved on from "Still open"
  done_by_weekday integer[] not null default '{0,0,0,0,0,0,0}', -- Monday to Sunday
  created_at timestamptz not null default now(),
  primary key (user_id, week_id)
);

alter table public.week_stats enable row level security;

drop policy if exists "Users can read own week_stats" on public.week_stats;
create policy "Users can read own week_stats"
  on public.week_stats for select
  using (auth.uid() = user_id);

-- Planned: tasks dated in the week now, plus tasks that left it for another
-- week or the backlog ("rolled-over" or "moved" events), not deleted.
-- Done and done_by_weekday: by the task's own date.
-- Only weeks whose Sunday is before yesterday, so the week has ended in
-- every time zone. Existing rows are never changed.
create or replace function public.rollup_week_stats()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  with present as (
    select t.user_id, t.id as task_id, t.date::date as day, t.done
    from public.tasks t
    where t.deleted_at is null and t.date ~ '^\d{4}-\d{2}-\d{2}$'
  ),
  departed as (
    select distinct e.user_id, e.task_id, e.from_date::date as day, e.type
    from public.task_events e
    join public.tasks t on t.id = e.task_id and t.deleted_at is null
    where e.type in ('rolled-over', 'moved')
      and e.from_date ~ '^\d{4}-\d{2}-\d{2}$'
      and (e.to_date is null
        or e.to_date !~ '^\d{4}-\d{2}-\d{2}$'
        or date_trunc('week', e.to_date::date) <> date_trunc('week', e.from_date::date))
  ),
  membership as (
    select user_id, task_id, date_trunc('week', day)::date as week_start from present
    union
    select user_id, task_id, date_trunc('week', day)::date from departed
  ),
  weeks as (
    select user_id, week_start, count(*)::integer as planned
    from membership
    group by user_id, week_start
  ),
  finished as (
    select user_id, date_trunc('week', day)::date as week_start,
      count(*) filter (where done)::integer as done,
      array[
        count(*) filter (where done and extract(isodow from day) = 1),
        count(*) filter (where done and extract(isodow from day) = 2),
        count(*) filter (where done and extract(isodow from day) = 3),
        count(*) filter (where done and extract(isodow from day) = 4),
        count(*) filter (where done and extract(isodow from day) = 5),
        count(*) filter (where done and extract(isodow from day) = 6),
        count(*) filter (where done and extract(isodow from day) = 7)
      ]::integer[] as by_day
    from present
    group by user_id, date_trunc('week', day)::date
  ),
  carried as (
    select user_id, date_trunc('week', day)::date as week_start, count(distinct task_id)::integer as carried
    from departed
    where type = 'rolled-over'
    group by user_id, date_trunc('week', day)::date
  )
  insert into public.week_stats (user_id, week_id, planned, done, carried, done_by_weekday)
  select w.user_id, to_char(w.week_start, 'IYYY-"W"IW'), w.planned,
    coalesce(f.done, 0), coalesce(c.carried, 0), coalesce(f.by_day, '{0,0,0,0,0,0,0}')
  from weeks w
  left join finished f using (user_id, week_start)
  left join carried c using (user_id, week_start)
  where w.week_start + 6 < current_date - 1
  on conflict (user_id, week_id) do nothing;
end;
$$;

revoke all on function public.rollup_week_stats() from public;
revoke execute on function public.rollup_week_stats() from anon, authenticated;

-- Before purge-deleted-tasks (3:17), daily. The first run fills in every
-- past week. Skipped where pg_cron is not available.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('rollup-week-stats', '7 3 * * *', 'select public.rollup_week_stats()');
  end if;
end;
$$;
