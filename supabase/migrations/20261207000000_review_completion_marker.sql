-- A week_reviews row is also created by setting a week intention, so a row's
-- existence does not mean the week was reviewed. reviewed_at marks the rows
-- written by the review's Done button.
alter table public.week_reviews
  add column if not exists reviewed_at timestamptz;

-- Backfill rows that carry review content. Intention-only rows keep null.
update public.week_reviews
  set reviewed_at = coalesce(viewed_at, updated_at)
  where reviewed_at is null
    and (reflection <> '' or planned_count > 0 or completed_count > 0);
