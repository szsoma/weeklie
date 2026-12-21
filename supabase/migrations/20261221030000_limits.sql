-- Limits on what a signed-in user can store: real dates, and sizes far above
-- what the app allows but far below what would fill the database.
-- Safe to run more than once. Needs 20261221020000_beta_fixes.sql.
--
-- If this stops with "is violated by some row", the name in the message says
-- which rule an existing row breaks. Fix that row and run it again.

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
