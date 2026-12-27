-- How long a task should take, in minutes, or null when it was not estimated.
-- Safe to apply before the frontend that uses it, and safe to run more than
-- once. Needs 20261221030000_limits.sql.
alter table public.tasks
  add column if not exists estimate_minutes integer;
alter table public.tasks
  drop constraint if exists tasks_estimate_valid,
  add constraint tasks_estimate_valid check (estimate_minutes between 1 and 1440);

-- As in 20261221020000_beta_fixes.sql, and now the estimate too.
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
    set title = '', note = null, due_time = null, tags = '{}', estimate_minutes = null
    where t.deleted_at < now() - interval '29 days'
      and (t.title <> '' or t.note is not null or t.due_time is not null or t.tags <> '{}'
        or t.estimate_minutes is not null)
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

-- As in 20261221020000_beta_fixes.sql, and now the copy keeps the estimate.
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
    id, title, date, done, color, recurrence, note, due_time, tags, estimate_minutes, "order", planned_date
  ) values (
    p_task_id, base_task.title, p_for_date, false, base_task.color, null,
    base_task.note, base_task.due_time, base_task.tags, base_task.estimate_minutes,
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
