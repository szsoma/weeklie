import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const file = (path) => fileURLToPath(new URL(path, import.meta.url))
const migration = (name) => file(`../supabase/migrations/${name}.sql`)
const STUB = file('./fixtures/supabase-auth-stub.sql')
const SCHEMA = file('../supabase/schema.sql')
const FIXES = migration('20261221020000_beta_fixes')
const LIMITS = migration('20261221030000_limits')
const ESTIMATE = migration('20261227000000_task_estimate')
const USER = '00000000-0000-0000-0000-000000000001'
const OTHER = '00000000-0000-0000-0000-000000000002'
const TABLES = ['tasks', 'task_events', 'week_reviews', 'day_checkins', 'habit_templates', 'habit_instances', 'week_stats']
const options = { skip: process.env.WEEKLIE_PG_TEST !== '1' }

function withDatabase(run) {
  const db = `weeklie_beta_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  const psql = (...args) => execFileSync('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-d', db, ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
  const admin = (sql) => psql('-c', sql)
  const as = (role, id, sql) => psql('-c', `set role ${role}; set request.jwt.claim.sub = '${id}'; ${sql}`)
  execFileSync('createdb', [db])
  try {
    psql('-f', STUB)
    // Supabase's own defaults: every right, for both roles.
    admin(`grant usage on schema public, auth to anon, authenticated;
      alter default privileges in schema public grant all on tables to anon, authenticated;
      alter default privileges in schema public grant execute on functions to anon, authenticated`)
    run({ psql, admin, as, asUser: (id, sql) => as('authenticated', id, sql) })
  } finally {
    execFileSync('dropdb', ['--if-exists', db])
  }
}

/** Everything the migrations are about, as text. */
const describe = (admin) => admin(`
  select 'policy ' || tablename || ' ' || policyname || ' ' || cmd || ' ' || roles::text || ' ' || coalesce(qual, '') || ' ' || coalesce(with_check, '')
    from pg_policies where schemaname = 'public'
  union all select 'constraint ' || conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid)
    from pg_constraint where connamespace = 'public'::regnamespace
  union all select 'index ' || indexdef from pg_indexes where schemaname = 'public'
  union all select 'function ' || pg_get_functiondef(oid) from pg_proc where pronamespace = 'public'::regnamespace and proname <> 'rollup_week_stats'
  union all select 'grant ' || table_name || ' ' || grantee || ' ' || privilege_type
    from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated')
  order by 1`)

test('schema.sql and the migrations end in the same place, also when run again', options, () => {
  withDatabase(({ psql, admin }) => {
    psql('-f', SCHEMA)
    const reference = describe(admin)
    psql('-f', migration('20261221000000_task_tags'))
    psql('-f', migration('20261221010000_week_stats'))
    for (let i = 0; i < 2; i += 1) {
      psql('-f', FIXES)
      psql('-f', LIMITS)
      psql('-f', ESTIMATE)
      assert.equal(describe(admin), reference)
    }
  })
})

test('the fixes refuse to run before tags and stats exist', options, () => {
  withDatabase(({ psql, admin }) => {
    psql('-f', SCHEMA)
    admin('drop table public.week_stats')
    assert.throws(() => psql('-f', FIXES), /Apply 20261221000000_task_tags\.sql and 20261221010000_week_stats\.sql first/)
  })
})

test('only real days are read as days', options, () => {
  withDatabase(({ psql, admin }) => {
    psql('-f', SCHEMA)
    const day = (text) => admin(`select coalesce(public.parse_day(${text === null ? 'null' : `'${text}'`})::text, 'none')`)
    assert.equal(day('2026-12-21'), '2026-12-21')
    assert.equal(day('2028-02-29'), '2028-02-29')
    for (const bad of [null, '', '2026-13-45', '2027-02-29', '0000-01-01', '2026-1-2', '2026-12-21T09:00', 'tomorrow']) {
      assert.equal(day(bad), 'none', String(bad))
    }
  })
})

test("one person's impossible date does not stop the weekly counts of everyone else", options, () => {
  withDatabase(({ psql, admin }) => {
    psql('-f', SCHEMA)
    psql('-f', migration('20261221010000_week_stats'))
    // As the live database is before the limits.
    admin('alter table public.tasks drop constraint tasks_dates_valid')
    admin(`insert into auth.users (id) values ('${USER}'), ('${OTHER}');
      insert into public.tasks (id, user_id, title, date, done) values
        ('bad', '${USER}', 'x', '2026-13-45', true), ('good', '${OTHER}', 'x', '2026-12-01', true);
      insert into public.task_events (id, user_id, task_id, type, from_date, to_date) values
        ('e', '${USER}', 'bad', 'rolled-over', '2026-02-31', '2026-99-99')`)
    assert.throws(() => admin('select public.rollup_week_stats()'), /out of range/)

    psql('-f', FIXES)
    admin('select public.rollup_week_stats()')
    assert.equal(admin('select user_id || week_id from public.week_stats'), `${OTHER}2026-W49`)
    for (const role of ['anon', 'authenticated']) {
      assert.equal(admin(`select has_function_privilege('${role}', 'public.rollup_week_stats()', 'EXECUTE')`), 'f')
    }
    // The limits name the rule that an old row breaks, and go in once it is fixed.
    assert.throws(() => psql('-f', LIMITS), /tasks_dates_valid/)
    admin(`update public.tasks set date = null where id = 'bad'`)
    psql('-f', LIMITS)
  })
})

test('copies of a repeating task keep its tags and estimate, and old deleted copies lose them', options, () => {
  withDatabase(({ psql, admin, asUser }) => {
    psql('-f', SCHEMA)
    admin(`insert into auth.users (id) values ('${USER}')`)
    asUser(USER, `insert into public.tasks (id, title, date, planned_date, note, tags, estimate_minutes) values ('base', 'Gym', '2026-12-21', '2026-12-21', 'legs', '{health,home}', 90);
      insert into public.habit_templates (id, task_id) values ('h', 'base')`)
    const create = (date) => asUser(USER, `select public.create_habit_occurrence('h', 'copy', 'i', 'e', '${date}', '2026-12-28')`)
    assert.throws(() => create('2026-02-30'), /Habit dates must use YYYY-MM-DD/)
    create('2026-12-28')
    assert.equal(admin(`select title || note || tags::text || estimate_minutes from public.tasks where id = 'copy'`), 'Gymlegs{health,home}90')

    admin(`update public.tasks set deleted_at = now() - interval '30 days' where id = 'copy'`)
    admin('select public.purge_deleted_tasks()')
    assert.equal(admin(`select title || coalesce(note, '') || tags::text || coalesce(estimate_minutes::text, '') from public.tasks where id = 'copy'`), '{}')
  })
})

test('nobody signed out can touch a table, and nobody at all can empty one', options, () => {
  withDatabase(({ psql, admin, as, asUser }) => {
    psql('-f', SCHEMA)
    admin(`insert into auth.users (id) values ('${USER}'), ('${OTHER}')`)
    for (const table of TABLES) {
      assert.throws(() => as('anon', '', `select count(*) from public.${table}`), /permission denied/, table)
      assert.throws(() => asUser(USER, `truncate public.${table} cascade`), /permission denied/, table)
    }
    // Each person sees and changes their own rows only.
    asUser(USER, `insert into public.tasks (id, title) values ('mine', 'Mine');
      insert into public.task_events (id, task_id, type) values ('e', 'mine', 'created');
      insert into public.week_reviews (week_id, reflection) values ('2026-W51', 'Private')`)
    for (const table of ['tasks', 'task_events', 'week_reviews']) {
      assert.equal(asUser(USER, `select count(*) from public.${table}`), '1', table)
      assert.equal(asUser(OTHER, `select count(*) from public.${table}`), '0', table)
    }
    asUser(OTHER, `update public.tasks set title = 'Taken'; update public.week_reviews set reflection = 'Taken'; delete from public.tasks`)
    assert.equal(admin('select title from public.tasks'), 'Mine')
    assert.equal(admin('select reflection from public.week_reviews'), 'Private')
    assert.throws(() => asUser(OTHER, `insert into public.tasks (id, user_id, title) values ('x', '${USER}', 'Planted')`), /row-level security/)
    assert.throws(() => asUser(USER, `update public.tasks set user_id = '${OTHER}'`), /row-level security/)
    assert.throws(() => asUser(USER, `insert into public.week_stats (week_id) values ('2026-W51')`), /permission denied/)
  })
})

test('sizes have a limit well above what the app allows', options, () => {
  withDatabase(({ psql, admin, asUser }) => {
    psql('-f', SCHEMA)
    admin(`insert into auth.users (id) values ('${USER}')`)
    const add = (columns, values) => asUser(USER, `insert into public.tasks (id, ${columns}) values ('t' || floor(random() * 1e9), ${values})`)
    add('title, note, due_time, date, tags', `repeat('x', 5000), repeat('x', 20000), '09:00', '2026-12-21', array_fill('tag'::text, array[50])`)
    for (const [columns, values, rule] of [
      ['title', `repeat('x', 5001)`, 'tasks_text_size'],
      ['title, note', `'x', repeat('x', 20001)`, 'tasks_text_size'],
      ['title, date', `'x', '2026-13-45'`, 'tasks_dates_valid'],
      ['title, planned_date', `'x', 'soon'`, 'tasks_dates_valid'],
      ['title, estimate_minutes', `'x', 0`, 'tasks_estimate_valid'],
      ['title, estimate_minutes', `'x', 1441`, 'tasks_estimate_valid'],
      ['title, tags', `'x', array_fill('tag'::text, array[51])`, 'tasks_tags_size'],
      ['title, tags', `'x', array[repeat('x', 2001)]`, 'tasks_tags_size'],
    ]) assert.throws(() => add(columns, values), new RegExp(rule), columns)

    const review = (columns, values) => asUser(USER, `insert into public.week_reviews (${columns}) values (${values})`)
    review('week_id, reflection, intention, completed_task_ids', `'2026-W51', repeat('x', 50000), repeat('x', 5000), array_fill(repeat('x', 21), array[2000])`)
    assert.throws(() => review('week_id', `'this week'`), /week_reviews_week_id_valid/)
    assert.throws(() => review('week_id, reflection', `'2026-W52', repeat('x', 50001)`), /week_reviews_text_size/)

    add('title', `'base'`)
    assert.throws(() => asUser(USER, `insert into public.habit_templates (id, task_id, recurrence)
      select 'h', id, jsonb_build_object('freq', repeat('x', 3000)) from public.tasks limit 1`), /habit_templates_text_size/)
  })
})
