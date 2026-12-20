-- Tags group tasks ("#acme"). Stored lower case, without the "#".
-- Safe to apply before the frontend that uses it: the current app never
-- sends the column, and existing rows get an empty list.
alter table public.tasks
  add column if not exists tags text[] not null default '{}';

create index if not exists tasks_user_tags_idx on public.tasks using gin (tags);
