-- Erases the text of tasks deleted more than 29 days ago. With a daily run,
-- that keeps the privacy policy's promise of 30 days.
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
    set title = '', note = null, due_time = null
    where t.deleted_at < now() - interval '29 days'
      and (t.title <> '' or t.note is not null or t.due_time is not null)
      and (exists (select 1 from public.habit_instances i where i.task_id = t.id)
        or exists (select 1 from public.habit_templates h where h.task_id = t.id));

  delete from public.tasks t
    where t.deleted_at < now() - interval '29 days'
      and not exists (select 1 from public.habit_instances i where i.task_id = t.id)
      and not exists (select 1 from public.habit_templates h where h.task_id = t.id);
end;
$$;

-- Only the daily job runs this.
revoke all on function public.purge_deleted_tasks() from public;
revoke execute on function public.purge_deleted_tasks() from anon, authenticated;

-- Skipped where pg_cron is not available, such as a plain test database.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('purge-deleted-tasks', '17 3 * * *', 'select public.purge_deleted_tasks()');
  end if;
end;
$$;
