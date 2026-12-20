import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const file = (path) => fileURLToPath(new URL(path, import.meta.url))
const USER = '00000000-0000-0000-0000-000000000001'
const OTHER = '00000000-0000-0000-0000-000000000002'

test('weekly counts are frozen for ended weeks only, and private', {
  skip: process.env.WEEKLIE_PG_TEST !== '1',
}, () => {
  const db = `weeklie_stats_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  const psql = (...args) => execFileSync('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-d', db, ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
  const admin = (sql) => psql('-c', sql)
  const asUser = (id, sql) => psql('-c', `set role authenticated; set request.jwt.claim.sub = '${id}'; ${sql}`)

  execFileSync('createdb', [db])
  try {
    psql('-f', file('./fixtures/supabase-auth-stub.sql'))
    admin('alter default privileges in schema public grant execute on functions to anon, authenticated')
    admin('alter default privileges in schema public grant select on tables to authenticated')
    psql('-f', file('../supabase/schema.sql'))
    psql('-f', file('../supabase/migrations/20261221010000_week_stats.sql'))
    // Week A: Mon 2026-11-30 .. Sun 12-06. Week B: 12-07 .. 12-13. The current week is never counted.
    admin(`insert into auth.users (id) values ('${USER}'), ('${OTHER}');
      insert into public.tasks (id, user_id, title, date, done, deleted_at) values
        ('a1', '${USER}', 'x', '2026-11-30', true, null),
        ('a2', '${USER}', 'x', '2026-12-02', true, null),
        ('a3', '${USER}', 'x', '2026-12-06', false, null),
        ('moved', '${USER}', 'x', '2026-12-08', true, null),
        ('parked', '${USER}', 'x', null, false, null),
        ('gone', '${USER}', 'x', '2026-12-01', true, now()),
        ('b1', '${USER}', 'x', '2026-12-13', true, null),
        ('now', '${USER}', 'x', current_date::text, true, null),
        ('o1', '${OTHER}', 'x', '2026-12-01', true, null);
      insert into public.task_events (id, user_id, task_id, type, from_date, to_date) values
        ('e1', '${USER}', 'moved', 'rolled-over', '2026-12-03', '2026-12-08'),
        ('e2', '${USER}', 'parked', 'moved', '2026-12-04', null),
        ('e3', '${USER}', 'a2', 'moved', '2026-12-01', '2026-12-02')`)

    for (const role of ['anon', 'authenticated']) {
      assert.equal(admin(`select has_function_privilege('${role}', 'public.rollup_week_stats()', 'EXECUTE')`), 'f')
    }
    admin('select public.rollup_week_stats()')
    const row = (week) => admin(`select planned || '/' || done || '/' || carried || '/' || done_by_weekday::text
      from public.week_stats where user_id = '${USER}' and week_id = '${week}'`)
    // Week A: a1, a2, a3, plus "moved" (rolled over) and "parked" (to the backlog). "gone" is deleted.
    assert.equal(row('2026-W49'), '5/2/1/{1,0,1,0,0,0,0}')
    assert.equal(row('2026-W50'), '2/2/0/{0,1,0,0,0,0,1}')
    assert.equal(admin(`select count(*) from public.week_stats where week_id = to_char(current_date, 'IYYY-"W"IW')`), '0')

    // Frozen: later changes don't rewrite an ended week.
    admin(`update public.tasks set done = false where id = 'a1'`)
    admin('select public.rollup_week_stats()')
    assert.equal(row('2026-W49'), '5/2/1/{1,0,1,0,0,0,0}')

    // Each user reads only their own rows, and can't write them.
    assert.equal(asUser(USER, 'select count(*) from public.week_stats'), '2')
    assert.equal(asUser(OTHER, 'select count(*) from public.week_stats'), '1')
    assert.throws(() => asUser(USER, `insert into public.week_stats (user_id, week_id) values ('${USER}', '2020-W01')`))

    // Deleting the account removes them.
    admin(`delete from auth.users where id = '${USER}'`)
    assert.equal(admin(`select count(*) from public.week_stats where user_id = '${USER}'`), '0')
  } finally {
    execFileSync('dropdb', ['--if-exists', db])
  }
})
