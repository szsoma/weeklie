import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const file = (path) => fileURLToPath(new URL(path, import.meta.url))
const USER = '00000000-0000-0000-0000-000000000001'

test('old deleted tasks are erased without bringing back or losing repeats', {
  skip: process.env.WEEKLIE_PG_TEST !== '1',
}, () => {
  const db = `weeklie_purge_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  const psql = (...args) => execFileSync('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-d', db, ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
  const admin = (sql) => psql('-c', sql)

  execFileSync('createdb', [db])
  try {
    psql('-f', file('./fixtures/supabase-auth-stub.sql'))
    admin('alter default privileges in schema public grant execute on functions to anon, authenticated')
    psql('-f', file('../supabase/schema.sql'))
    psql('-f', file('../supabase/migrations/20261217010000_purge_deleted_tasks.sql'))
    admin(`insert into auth.users (id) values ('${USER}');
      insert into public.tasks (id, user_id, title, note, date, deleted_at) values
        ('live', '${USER}', 'Live', null, '2026-01-01', null),
        ('recent', '${USER}', 'Recent', null, null, now() - interval '28 days'),
        ('old', '${USER}', 'Old', 'secret', null, now() - interval '30 days'),
        ('base', '${USER}', 'Gym', 'secret', '2026-01-05', now() - interval '30 days'),
        ('copy', '${USER}', 'Gym', 'secret', '2026-01-06', now() - interval '30 days'),
        ('next', '${USER}', 'Gym', null, '2026-01-07', null);
      insert into public.task_events (id, user_id, task_id, type) values ('e', '${USER}', 'old', 'deleted');
      insert into public.habit_templates (id, user_id, task_id) values ('h', '${USER}', 'base');
      insert into public.habit_instances (id, habit_template_id, user_id, task_id, for_date, period_start) values
        ('i1', 'h', '${USER}', 'copy', '2026-01-06', '2026-01-05'),
        ('i2', 'h', '${USER}', 'next', '2026-01-07', '2026-01-05')`)

    for (const role of ['anon', 'authenticated']) {
      assert.equal(admin(`select has_function_privilege('${role}', 'public.purge_deleted_tasks()', 'EXECUTE')`), 'f')
    }
    admin('select public.purge_deleted_tasks()')
    admin('select public.purge_deleted_tasks()')

    assert.equal(
      admin(`select string_agg(id || '=' || title || coalesce(note, ''), ',' order by id) from public.tasks`),
      'base=,copy=,live=Live,next=Gym,recent=Recent',
    )
    assert.equal(admin('select count(*) from public.task_events'), '0')
    assert.equal(admin('select count(*) from public.habit_templates'), '1')
    assert.equal(admin('select count(*) from public.habit_instances'), '2')
  } finally {
    execFileSync('dropdb', ['--if-exists', db])
  }
})
