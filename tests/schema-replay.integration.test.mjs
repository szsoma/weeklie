import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const file = (path) => fileURLToPath(new URL(path, import.meta.url))
const AUTH_STUB = file('./fixtures/supabase-auth-stub.sql')
const SCHEMA = file('../supabase/schema.sql')
const NEW_MIGRATIONS = [
  file('../supabase/migrations/20261207000000_review_completion_marker.sql'),
  file('../supabase/migrations/20261207010000_drop_habit_instances_updated_at_trigger.sql'),
  file('../supabase/migrations/20261221000000_task_tags.sql'),
  file('../supabase/migrations/20261221010000_week_stats.sql'),
]
const USER = '00000000-0000-0000-0000-000000000001'

test('schema.sql replays twice on an empty database and habit instances accept updates', {
  skip: process.env.WEEKLIE_PG_TEST !== '1',
}, () => {
  const db = `weeklie_schema_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  const runFile = (path) => execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', db, '-f', path], {
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const sql = (query) => execFileSync('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-d', db, '-c', query], {
    encoding: 'utf8',
  }).trim()

  execFileSync('createdb', [db])
  try {
    runFile(AUTH_STUB)
    runFile(SCHEMA)
    runFile(SCHEMA) // the reference schema must be idempotent
    sql(`insert into auth.users (id) values ('${USER}')`)
    sql(`update public.week_reviews set reviewed_at = null`)
    sql(`insert into public.week_reviews (week_id, user_id, intention) values ('2026-W49', '${USER}', 'Ship it')`)
    sql(`insert into public.week_reviews (week_id, user_id, planned_count, completed_count, viewed_at)
         values ('2026-W48', '${USER}', 5, 3, '2026-11-29T18:00:00Z')`)
    for (const migration of NEW_MIGRATIONS) runFile(migration)
    assert.equal(sql(`select reviewed_at is null from public.week_reviews where week_id = '2026-W49'`), 't')
    assert.equal(sql(`select reviewed_at = '2026-11-29T18:00:00Z' from public.week_reviews where week_id = '2026-W48'`), 't')

    sql(`insert into public.tasks (id, user_id, title, date) values ('t1', '${USER}', 'Stretch', '2026-12-07')`)
    sql(`insert into public.habit_templates (id, user_id, task_id) values ('h1', '${USER}', 't1')`)
    sql(`insert into public.habit_instances (id, habit_template_id, user_id, task_id, for_date, period_start)
         values ('i1', 'h1', '${USER}', 't1', '2026-12-07', '2026-12-07')`)
    sql(`update public.habit_instances set period_start = '2026-12-07' where id = 'i1'`)
    assert.equal(sql('select count(*) from public.habit_instances'), '1')

    // Tags: old rows get an empty list; new ones keep theirs.
    assert.equal(sql(`select tags = '{}' from public.tasks where id = 't1'`), 't')
    sql(`insert into public.tasks (id, user_id, title, tags) values ('t2', '${USER}', 'Copy', '{acme,site}')`)
    assert.equal(sql(`select count(*) from public.tasks where tags @> '{acme}'`), '1')
  } finally {
    execFileSync('dropdb', ['--if-exists', db])
  }
})

test('legacy daily/weekly recurrence becomes habits and week sharing is dropped', {
  skip: process.env.WEEKLIE_PG_TEST !== '1',
}, () => {
  const db = `weeklie_legacy_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  const MIGRATION = file('../supabase/migrations/20261208000000_remove_sharing_and_legacy_recurrence.sql')
  const runFile = (path) => execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', db, '-f', path], {
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const sql = (query) => execFileSync('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-d', db, '-c', query], {
    encoding: 'utf8',
  }).trim()

  execFileSync('createdb', [db])
  try {
    runFile(AUTH_STUB)
    runFile(SCHEMA)
    sql(`insert into auth.users (id) values ('${USER}')`)
    // A database that still has sharing from before this change.
    sql(`create table public.week_shares (id text primary key)`)
    sql(`create function public.get_shared_week(share_token text) returns jsonb language sql as $$ select '{}'::jsonb $$`)
    // Daily chain: Mon (done), Tue (undone), plus a duplicate undone Tue copy.
    sql(`insert into public.tasks (id, user_id, title, date, planned_date, done, recurrence) values
      ('d1', '${USER}', 'Stretch', '2026-12-07', '2026-12-07', true, 'daily'),
      ('d2', '${USER}', 'Stretch', '2026-12-08', '2026-12-08', false, 'daily'),
      ('d3', '${USER}', 'Stretch', '2026-12-08', '2026-12-08', false, 'daily'),
      ('w1', '${USER}', 'Plan', '2026-12-04', '2026-12-04', false, 'weekly'),
      ('x1', '${USER}', 'Gone', '2026-12-04', '2026-12-04', false, 'weekly'),
      ('p1', '${USER}', 'Plain', '2026-12-04', '2026-12-04', false, null)`)
    sql(`update public.tasks set deleted_at = now() where id = 'x1'`)

    runFile(MIGRATION)

    assert.equal(sql(`select to_regclass('public.week_shares') is null`), 't')
    assert.equal(sql(`select count(*) from pg_proc where proname = 'get_shared_week'`), '0')
    assert.equal(sql(`select count(*) from public.tasks where recurrence is not null`), '0')
    assert.equal(sql(`select string_agg(task_id || ':' || recurrence::text, ' | ' order by task_id) from public.habit_templates`),
      'd1:{"freq": "daily", "interval": 1, "byWeekdays": []} | w1:{"freq": "weekly", "interval": 1, "byWeekdays": [5]}')
    assert.equal(sql(`select string_agg(i.task_id || '@' || i.for_date || '/' || i.period_start, ' ' order by i.task_id)
      from public.habit_instances i`), 'd1@2026-12-07/2026-12-07 d2@2026-12-08/2026-12-07 w1@2026-12-04/2026-11-30')
  } finally {
    execFileSync('dropdb', ['--if-exists', db])
  }
})
