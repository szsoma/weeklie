-- Fixes found while testing for the closed beta. Safe to run more than once.
--
--   * Copies of a repeating task lost its tags.
--   * One impossible date ("2026-13-45") in anyone's tasks stopped the weekly
--     counts for everyone.
--   * Tags of deleted repeating tasks were kept, against the privacy policy.
--   * Tighter access, and rules the database checks once per query, not per row.

-- create_habit_occurrence below needs tasks.tags. Without the column every
-- repeat would fail, so stop here instead.
do $$
begin
  if to_regclass('public.week_stats') is null or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tasks' and column_name = 'tags'
  ) then
    raise exception 'Apply 20261221000000_task_tags.sql and 20261221010000_week_stats.sql first';
  end if;
end;
$$;

-- "2026-12-21" as a date. Null for anything else, including days that do not
-- exist, where a cast would raise an error.
create or replace function public.parse_day(p_text text)
returns date
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_text is null or p_text !~ '^\d{4}-\d{2}-\d{2}$' then
    return null;
  end if;
  return make_date(substr(p_text, 1, 4)::integer, substr(p_text, 6, 2)::integer, substr(p_text, 9, 2)::integer);
exception when datetime_field_overflow then
  return null;
end;
$$;

-- The same counts as in 20261221010000_week_stats.sql, which explains them.
-- Only the reading of dates changed.
create or replace function public.rollup_week_stats()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  with present as (
    select t.user_id, t.id as task_id, public.parse_day(t.date) as day, t.done
    from public.tasks t
    where t.deleted_at is null and public.parse_day(t.date) is not null
  ),
  moves as (
    select e.user_id, e.task_id, e.type,
      public.parse_day(e.from_date) as day, public.parse_day(e.to_date) as to_day
    from public.task_events e
    join public.tasks t on t.id = e.task_id and t.deleted_at is null
    where e.type in ('rolled-over', 'moved')
  ),
  departed as (
    select distinct user_id, task_id, day, type
    from moves
    where day is not null
      and (to_day is null or date_trunc('week', to_day) <> date_trunc('week', day))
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

-- As in 20261217010000_purge_deleted_tasks.sql, and now the tags too.
create or replace function public.purge_deleted_tasks()
returns void
language plpgsql
set search_path = ''
as $$
begin
  -- A deleted copy of a repeating task stays as an empty marker. Without it the
  -- app would create that copy again, and deleting a repeat's first task would
  -- delete the whole repeat.
  update public.tasks t
    set title = '', note = null, due_time = null, tags = '{}'
    where t.deleted_at < now() - interval '29 days'
      and (t.title <> '' or t.note is not null or t.due_time is not null or t.tags <> '{}')
      and (exists (select 1 from public.habit_instances i where i.task_id = t.id)
        or exists (select 1 from public.habit_templates h where h.task_id = t.id));

  delete from public.tasks t
    where t.deleted_at < now() - interval '29 days'
      and not exists (select 1 from public.habit_instances i where i.task_id = t.id)
      and not exists (select 1 from public.habit_templates h where h.task_id = t.id);
end;
$$;

revoke all on function public.purge_deleted_tasks() from public;
revoke execute on function public.purge_deleted_tasks() from anon, authenticated;

-- As in 20261005000000_habit_integrity.sql, and now the copy keeps the tags.
create or replace function public.create_habit_occurrence(
  p_template_id text,
  p_task_id text,
  p_instance_id text,
  p_event_id text,
  p_for_date text,
  p_period_start text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  template_record public.habit_templates%rowtype;
  base_task public.tasks%rowtype;
  created_task public.tasks%rowtype;
  created_instance public.habit_instances%rowtype;
  created_event public.task_events%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if public.parse_day(p_for_date) is null or public.parse_day(p_period_start) is null then
    raise exception 'Habit dates must use YYYY-MM-DD' using errcode = '22007';
  end if;

  select * into template_record
    from public.habit_templates
    where id = p_template_id and user_id = auth.uid() and active
    for update;
  if not found then
    raise exception 'Habit template unavailable' using errcode = '42501';
  end if;

  select * into base_task
    from public.tasks
    where id = template_record.task_id and user_id = auth.uid() and deleted_at is null;
  if not found then
    raise exception 'Habit base task unavailable' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.habit_instances
    where habit_template_id = p_template_id and for_date = p_for_date
  ) then
    return null;
  end if;

  insert into public.tasks (
    id, title, date, done, color, recurrence, note, due_time, tags, "order", planned_date
  ) values (
    p_task_id, base_task.title, p_for_date, false, base_task.color, null,
    base_task.note, base_task.due_time, base_task.tags,
    coalesce((
      select max("order") + 1 from public.tasks
      where user_id = auth.uid() and date = p_for_date and deleted_at is null
    ), 1),
    p_for_date
  ) returning * into created_task;

  insert into public.habit_instances (
    id, habit_template_id, task_id, for_date, period_start
  ) values (
    p_instance_id, p_template_id, p_task_id, p_for_date, p_period_start
  ) returning * into created_instance;

  insert into public.task_events (id, task_id, type, from_date, to_date)
    values (p_event_id, p_task_id, 'created', null, p_for_date)
    returning * into created_event;

  return jsonb_build_object(
    'task', to_jsonb(created_task),
    'instance', to_jsonb(created_instance),
    'event', to_jsonb(created_event)
  );
end;
$$;

revoke all on function public.create_habit_occurrence(text, text, text, text, text, text) from public;
revoke execute on function public.create_habit_occurrence(text, text, text, text, text, text) from anon;
grant execute on function public.create_habit_occurrence(text, text, text, text, text, text) to authenticated;

-- The same rules as before. With "select", Postgres looks up the user once per
-- query instead of once per row.
drop policy if exists "Users can read own tasks" on public.tasks;
create policy "Users can read own tasks"
  on public.tasks for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create own tasks" on public.tasks;
create policy "Users can create own tasks"
  on public.tasks for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own tasks" on public.tasks;
create policy "Users can update own tasks"
  on public.tasks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own tasks" on public.tasks;
create policy "Users can delete own tasks"
  on public.tasks for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can read own task events" on public.task_events;
create policy "Users can read own task events"
  on public.task_events for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create own task events" on public.task_events;
create policy "Users can create own task events"
  on public.task_events for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can read own week reviews" on public.week_reviews;
create policy "Users can read own week reviews"
  on public.week_reviews for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create own week reviews" on public.week_reviews;
create policy "Users can create own week reviews"
  on public.week_reviews for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own week reviews" on public.week_reviews;
create policy "Users can update own week reviews"
  on public.week_reviews for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can read own week_stats" on public.week_stats;
create policy "Users can read own week_stats"
  on public.week_stats for select to authenticated
  using ((select auth.uid()) = user_id);

-- Supabase gives both roles every right on new tables and leaves the rest to
-- the policies. Nobody signed out has any business here, and policies do not
-- cover truncate.
revoke all on public.tasks, public.task_events, public.week_reviews, public.day_checkins,
  public.habit_templates, public.habit_instances, public.week_stats from anon;
revoke truncate, references, trigger on public.tasks, public.task_events, public.week_reviews,
  public.day_checkins, public.habit_templates, public.habit_instances, public.week_stats from authenticated;
revoke insert, update, delete on public.week_stats from authenticated;

-- Removing a task looks for its rows in these tables.
create index if not exists task_events_task_id_idx on public.task_events (task_id);
create index if not exists habit_templates_task_id_idx on public.habit_templates (task_id);
create index if not exists habit_instances_task_id_idx on public.habit_instances (task_id);
