-- weekly schema (reference; applied via Supabase migrations)
-- Note: last_rolled_over_at is TEXT (date-only string used in equality comparisons).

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

-- ============================================================
-- Base tables
-- ============================================================

create table if not exists public.tasks (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  date text,
  done boolean not null default false,
  done_at timestamptz,
  color text,
  "order" double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  planned_date text,
  rolled_over_count integer not null default 0,
  last_rolled_over_at text
);

alter table public.tasks
  add column if not exists recurrence text, -- legacy, unused; see 20261208000000 migration
  add column if not exists note text,
  add column if not exists due_time text;

create index if not exists tasks_user_date_idx on public.tasks (user_id, date);

-- Tags, see migrations/20261221000000_task_tags.sql.
alter table public.tasks
  add column if not exists tags text[] not null default '{}';
create index if not exists tasks_user_tags_idx on public.tasks using gin (tags);

-- How long a task should take, see migrations/20261227000000_task_estimate.sql.
alter table public.tasks
  add column if not exists estimate_minutes integer;
alter table public.tasks
  drop constraint if exists tasks_estimate_valid,
  add constraint tasks_estimate_valid check (estimate_minutes between 1 and 1440);

create table if not exists public.task_events (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  task_id text references public.tasks(id) on delete cascade,
  type text not null,
  from_date text,
  to_date text,
  created_at timestamptz not null default now()
);

create index if not exists task_events_user_created_idx on public.task_events (user_id, created_at);

create table if not exists public.week_reviews (
  week_id text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  completed_count integer not null default 0,
  planned_count integer not null default 0,
  rolled_over_count integer not null default 0,
  reflection text not null default '',
  viewed_at timestamptz,
  streak integer not null default 0,
  completed_task_ids text[] not null default '{}',
  rolled_over_task_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, week_id)
);

alter table public.week_reviews
  add column if not exists intention text;

alter table public.week_reviews
  add column if not exists reviewed_at timestamptz;

-- day_checkins is no longer used by the app; kept so past check-ins are not lost.
create table if not exists public.day_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  energy smallint,
  mood text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, date),
  check (energy is null or energy between 1 and 5)
);

create index if not exists day_checkins_user_id_date_idx
  on public.day_checkins (user_id, date);

-- ============================================================
-- Habit tables
-- ============================================================

create table if not exists public.habit_templates (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  task_id text not null references public.tasks(id) on delete cascade,
  recurrence jsonb not null default '{"freq":"weekly","interval":1,"byWeekdays":[]}'::jsonb,
  target_per_period integer not null default 1,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.habit_instances (
  id text primary key,
  habit_template_id text not null references public.habit_templates(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  task_id text not null references public.tasks(id) on delete cascade,
  for_date text not null,
  period_start text not null,
  created_at timestamptz not null default now()
);

create index if not exists habit_templates_user_id_idx
  on public.habit_templates (user_id);

create index if not exists habit_instances_user_id_date_idx
  on public.habit_instances (user_id, for_date);

create unique index if not exists habit_instances_template_date_idx
  on public.habit_instances (habit_template_id, for_date);


-- ============================================================
-- updated_at trigger function
-- ============================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

drop trigger if exists week_reviews_set_updated_at on public.week_reviews;
create trigger week_reviews_set_updated_at
  before update on public.week_reviews
  for each row execute function public.set_updated_at();

drop trigger if exists day_checkins_set_updated_at on public.day_checkins;
create trigger day_checkins_set_updated_at
  before update on public.day_checkins
  for each row execute function public.set_updated_at();

drop trigger if exists habit_templates_set_updated_at on public.habit_templates;
create trigger habit_templates_set_updated_at
  before update on public.habit_templates
  for each row execute function public.set_updated_at();


-- ============================================================
-- RLS
-- ============================================================

alter table public.tasks enable row level security;
alter table public.task_events enable row level security;
alter table public.week_reviews enable row level security;
alter table public.day_checkins enable row level security;
alter table public.habit_templates enable row level security;
alter table public.habit_instances enable row level security;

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

drop policy if exists "Users can read own day_checkins" on public.day_checkins;
create policy "Users can read own day_checkins"
  on public.day_checkins for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create own day_checkins" on public.day_checkins;
create policy "Users can create own day_checkins"
  on public.day_checkins for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own day_checkins" on public.day_checkins;
create policy "Users can update own day_checkins"
  on public.day_checkins for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Habit templates RLS
drop policy if exists "Users can read own habit_templates" on public.habit_templates;
create policy "Users can read own habit_templates"
  on public.habit_templates for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create own habit_templates" on public.habit_templates;
create policy "Users can create own habit_templates"
  on public.habit_templates for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own habit_templates" on public.habit_templates;
create policy "Users can update own habit_templates"
  on public.habit_templates for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Habit instances RLS
drop policy if exists "Users can read own habit_instances" on public.habit_instances;
create policy "Users can read own habit_instances"
  on public.habit_instances for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create own habit_instances" on public.habit_instances;
create policy "Users can create own habit_instances"
  on public.habit_instances for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own habit_instances" on public.habit_instances;
create policy "Users can update own habit_instances"
  on public.habit_instances for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Week sharing was removed (20261208000000 migration).
drop function if exists public.get_shared_week(text);
drop table if exists public.week_shares;

-- ============================================================
-- Habit integrity RPCs (also applied by the 2026-10-05 migration)
-- ============================================================

-- Apply before deploying the frontend that calls these functions.

drop policy if exists "Users can delete own habit_templates" on public.habit_templates;
create policy "Users can delete own habit_templates"
  on public.habit_templates for delete to authenticated
  using ((select auth.uid()) = user_id);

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
grant execute on function public.create_habit_occurrence(text, text, text, text, text, text) to authenticated;

create or replace function public.remove_habit_template_for_task(
  p_task_id text,
  p_from_date text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  template_record public.habit_templates%rowtype;
  removed_task public.tasks%rowtype;
  removed_ids text[] := '{}';
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_from_date is null or p_from_date <> to_char(p_from_date::date, 'YYYY-MM-DD') then
    raise exception 'Habit dates must use YYYY-MM-DD' using errcode = '22007';
  end if;

  select * into template_record
    from public.habit_templates
    where task_id = p_task_id and user_id = auth.uid()
    for update;
  if not found then
    return jsonb_build_object('deleted_task_ids', '[]'::jsonb);
  end if;

  for removed_task in
    update public.tasks
      set deleted_at = now()
      where user_id = auth.uid()
        and deleted_at is null
        and id in (
          select task_id from public.habit_instances
          where habit_template_id = template_record.id
            and for_date >= p_from_date
        )
      returning *
  loop
    removed_ids := array_append(removed_ids, removed_task.id);
    insert into public.task_events (id, task_id, type, from_date, to_date)
      values (gen_random_uuid()::text, removed_task.id, 'deleted', removed_task.date, null);
  end loop;

  delete from public.habit_templates where id = template_record.id and user_id = auth.uid();

  return jsonb_build_object('deleted_task_ids', to_jsonb(removed_ids));
end;
$$;

revoke all on function public.remove_habit_template_for_task(text, text) from public;
grant execute on function public.remove_habit_template_for_task(text, text) to authenticated;

-- Supabase default privileges grant anon EXECUTE directly on new functions.
revoke execute on function public.create_habit_occurrence(text, text, text, text, text, text) from anon;
revoke execute on function public.remove_habit_template_for_task(text, text) from anon;

-- Lets a signed-in user delete their own account. Every table's user_id
-- references auth.users with on delete cascade, so their data goes with it.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public;
revoke execute on function public.delete_my_account() from anon;
grant execute on function public.delete_my_account() to authenticated;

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

-- Weekly counts for Stats. The table and its policy are here; the function
-- that fills it (rollup_week_stats) is in migrations/20261221020000_beta_fixes.sql
-- and its daily job in migrations/20261221010000_week_stats.sql.
create table if not exists public.week_stats (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  week_id text not null,
  planned integer not null default 0,
  done integer not null default 0,
  carried integer not null default 0,
  done_by_weekday integer[] not null default '{0,0,0,0,0,0,0}',
  created_at timestamptz not null default now(),
  primary key (user_id, week_id)
);

alter table public.week_stats enable row level security;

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

-- ============================================================
-- Limits: real dates, and sizes far above what the app allows
-- (also applied by migrations/20261221030000_limits.sql)
-- ============================================================

alter table public.tasks
  drop constraint if exists tasks_dates_valid,
  add constraint tasks_dates_valid check (
    (date is null or public.parse_day(date) is not null)
    and (planned_date is null or public.parse_day(planned_date) is not null)
  ),
  drop constraint if exists tasks_text_size,
  add constraint tasks_text_size check (
    length(id) <= 64
    and length(title) <= 5000
    and length(note) <= 20000
    and length(color) <= 32
    and length(due_time) <= 16
    and length(recurrence) <= 2000
    and length(last_rolled_over_at) <= 40
  ),
  drop constraint if exists tasks_tags_size,
  add constraint tasks_tags_size check (
    cardinality(tags) <= 50 and length(array_to_string(tags, ' ')) <= 2000
  );

alter table public.task_events
  drop constraint if exists task_events_text_size,
  add constraint task_events_text_size check (
    length(id) <= 64
    and length(type) <= 32
    and length(from_date) <= 32
    and length(to_date) <= 32
  );

alter table public.week_reviews
  drop constraint if exists week_reviews_week_id_valid,
  add constraint week_reviews_week_id_valid check (week_id ~ '^\d{4}-W\d{2}$'),
  drop constraint if exists week_reviews_text_size,
  add constraint week_reviews_text_size check (
    length(reflection) <= 50000
    and length(intention) <= 5000
    and length(array_to_string(completed_task_ids, ' ')) <= 200000
    and length(array_to_string(rolled_over_task_ids, ' ')) <= 200000
  );

alter table public.day_checkins
  drop constraint if exists day_checkins_text_size,
  add constraint day_checkins_text_size check (length(mood) <= 200 and length(note) <= 20000);

alter table public.habit_templates
  drop constraint if exists habit_templates_text_size,
  add constraint habit_templates_text_size check (
    length(id) <= 64 and length(recurrence::text) <= 2000
  );

alter table public.habit_instances
  drop constraint if exists habit_instances_text_size,
  add constraint habit_instances_text_size check (
    length(id) <= 64 and length(for_date) <= 32 and length(period_start) <= 32
  );
