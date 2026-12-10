import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const schema = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
const types = readFileSync(new URL("../src/types.ts", import.meta.url), "utf8");

test("Weeklie 2.1 schema defines persisted check-in tables", () => {
  assert.match(schema, /create table if not exists public\.day_checkins/);
  assert.match(schema, /unique \(user_id, date\)/);
  assert.match(schema, /check \(energy is null or energy between 1 and 5\)/);
});

test("Weeklie 2.1 schema scopes new data to authenticated users", () => {
  for (const table of ["day_checkins"]) {
    assert.match(schema, new RegExp(`alter table public\\.${table} enable row level security`));
    assert.match(schema, new RegExp(`Users can read own ${table}`));
    assert.match(schema, new RegExp(`Users can create own ${table}`));
    assert.match(schema, new RegExp(`Users can update own ${table}`));
  }
});

test("Weeklie 2.1 TypeScript contracts are present", () => {
  assert.doesNotMatch(types, /export type (DayCheckin|WeekShare|TaskRecurrence) =/);
  assert.match(types, /export type QuickCaptureDestination =/);
  assert.match(types, /export type FocusColumnId =/);
});
