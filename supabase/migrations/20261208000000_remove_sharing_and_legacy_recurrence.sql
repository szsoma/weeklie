-- Removes week sharing and the legacy Daily/Weekly task repeat.
-- Apply before deploying the frontend that no longer generates legacy
-- recurring tasks, or those tasks stop repeating until this runs.

-- ------------------------------------------------------------
-- 1. Week sharing: drop the anonymous read function and its table.
-- ------------------------------------------------------------

drop function if exists public.get_shared_week(text);
drop table if exists public.week_shares;

-- ------------------------------------------------------------
-- 2. Legacy recurrence -> habits.
--
-- The old model kept a chain of tasks with the same title and
-- tasks.recurrence = 'daily' | 'weekly'. Each chain becomes one habit:
-- its earliest task is the habit's base task (and anchor date), and every
-- dated task in the chain is registered as that habit's occurrence for its
-- date, so habit generation does not create a second copy on those days.
-- ------------------------------------------------------------

create temporary table legacy_chains as
select distinct on (t.user_id, t.title, t.recurrence)
  gen_random_uuid()::text as template_id,
  t.user_id,
  t.title,
  t.recurrence,
  t.id as base_task_id,
  coalesce(t.planned_date, t.date)::date as anchor
from public.tasks t
where t.recurrence in ('daily', 'weekly')
  and t.deleted_at is null
  and t.date is not null
order by t.user_id, t.title, t.recurrence, coalesce(t.planned_date, t.date), t.created_at, t.id;

insert into public.habit_templates (id, user_id, task_id, recurrence, target_per_period, active)
select
  c.template_id,
  c.user_id,
  c.base_task_id,
  case c.recurrence
    when 'daily' then '{"freq":"daily","interval":1,"byWeekdays":[]}'::jsonb
    else jsonb_build_object(
      'freq', 'weekly',
      'interval', 1,
      'byWeekdays', jsonb_build_array(extract(dow from c.anchor)::int)
    )
  end,
  1,
  true
from legacy_chains c
where not exists (
  select 1 from public.habit_templates h
  where h.task_id = c.base_task_id and h.active
);

-- One occurrence per habit and date; prefer the done copy if a day has two.
insert into public.habit_instances (id, habit_template_id, user_id, task_id, for_date, period_start)
select distinct on (c.template_id, t.date)
  gen_random_uuid()::text,
  c.template_id,
  t.user_id,
  t.id,
  t.date,
  to_char(date_trunc('week', t.date::date), 'YYYY-MM-DD')
from legacy_chains c
join public.habit_templates h on h.id = c.template_id
join public.tasks t
  on t.user_id = c.user_id
 and t.title = c.title
 and t.recurrence = c.recurrence
 and t.deleted_at is null
 and t.date is not null
order by c.template_id, t.date, t.done desc, t.created_at, t.id
on conflict (habit_template_id, for_date) do nothing;

-- The column stays (create_habit_occurrence writes null to it) but is no
-- longer read by the app.
update public.tasks set recurrence = null where recurrence is not null;

drop table legacy_chains;
