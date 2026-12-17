import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const file = (path) => fileURLToPath(new URL(path, import.meta.url))
const ANNA = '00000000-0000-0000-0000-000000000001'
const BEN = '00000000-0000-0000-0000-000000000002'

test('users are isolated, and deleting one account leaves the other intact', {
  skip: process.env.WEEKLIE_PG_TEST !== '1',
}, () => {
  const db = `weeklie_delete_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  const runFile = (path) => execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', db, '-f', path], {
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const admin = (sql) => execFileSync('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-d', db, '-c', sql], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
  const as = (user, sql) => admin(`set role authenticated; set request.jwt.claim.sub = '${user}'; ${sql}`)

  execFileSync('createdb', [db])
  try {
    runFile(file('./fixtures/supabase-auth-stub.sql'))
    // Supabase grants new functions to anon by default.
    admin('alter default privileges in schema public grant execute on functions to anon')
    runFile(file('../supabase/schema.sql'))
    const MIGRATION = file('../supabase/migrations/20261217000000_delete_my_account.sql')
    runFile(MIGRATION)
    runFile(MIGRATION)
    admin(`grant usage on schema auth to authenticated;
      grant select, insert, update, delete on all tables in schema public to authenticated;
      insert into auth.users (id) values ('${ANNA}'), ('${BEN}')`)

    for (const [user, name] of [[ANNA, 'anna'], [BEN, 'ben']]) {
      as(user, `insert into public.tasks (id, title) values ('${name}-task', '${name}');
        insert into public.task_events (id, task_id, type) values ('${name}-event', '${name}-task', 'created');
        insert into public.week_reviews (week_id) values ('2026-W51');
        insert into public.day_checkins (date) values ('2026-12-17');
        insert into public.habit_templates (id, task_id) values ('${name}-habit', '${name}-task');
        insert into public.habit_instances (id, habit_template_id, task_id, for_date, period_start)
          values ('${name}-instance', '${name}-habit', '${name}-task', '2026-12-17', '2026-12-14')`)
    }

    assert.equal(as(ANNA, 'select string_agg(title, \',\') from public.tasks'), 'anna')
    as(ANNA, `update public.tasks set title = 'stolen' where id = 'ben-task'`)
    assert.equal(admin(`select title from public.tasks where id = 'ben-task'`), 'ben')
    assert.throws(() => as(ANNA, `insert into public.tasks (id, user_id, title) values ('x', '${BEN}', 'x')`), /row-level security/)

    assert.equal(admin(`select has_function_privilege('anon', 'public.delete_my_account()', 'EXECUTE')`), 'f')
    assert.throws(() => as('', 'select public.delete_my_account()'), /Not signed in/)
    as(ANNA, 'select public.delete_my_account()')

    assert.equal(admin('select string_agg(id::text, \',\') from auth.users'), BEN)
    for (const table of ['tasks', 'task_events', 'week_reviews', 'day_checkins', 'habit_templates', 'habit_instances']) {
      assert.equal(admin(`select string_agg(user_id::text, ',') from public.${table}`), BEN, table)
    }
  } finally {
    execFileSync('dropdb', ['--if-exists', db])
  }
})
