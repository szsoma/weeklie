import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const keyboard = readFileSync(new URL("../src/lib/keyboard.ts", import.meta.url), "utf8");
const hook = readFileSync(new URL("../src/hooks/useGlobalShortcuts.ts", import.meta.url), "utf8");
const taskRow = readFileSync(new URL("../src/components/TaskRow.tsx", import.meta.url), "utf8");
const board = readFileSync(new URL("../src/components/WeekBoard.tsx", import.meta.url), "utf8");

test("global shortcuts are ignored while typing", () => {
  assert.match(keyboard, /isEditableShortcutTarget/);
  assert.match(keyboard, /HTMLInputElement/);
  assert.match(keyboard, /HTMLTextAreaElement/);
  assert.match(keyboard, /isContentEditable/);
});

test("every shortcut in the help exists in the hook", () => {
  for (const key of ["k", "n", "b", "/", "t", "?"]) {
    assert.ok(hook.includes(`case '${key}'`) || hook.includes(`=== '${key}'`), `no handler for ${key}`);
  }
  assert.match(hook, /event\.key === 'Escape'/);
});

test("single letters leave browser shortcuts like Cmd+T alone", () => {
  assert.match(hook, /if \(event\.metaKey \|\| event\.ctrlKey \|\| event\.altKey\) return/);
});

test("task rows expose keyboard task actions", () => {
  assert.match(taskRow, /tabIndex=\{0\}/);
  for (const key of ["Enter", " ", "Backspace", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]) {
    assert.ok(taskRow.includes(`case '${key}'`), `no handler for ${key}`);
  }
  assert.match(taskRow, /window\.confirm/);
});

test("days can be reached with the keyboard", () => {
  assert.match(board, /data-column-id/);
  assert.match(board, /tabIndex=\{0\}/);
  assert.match(board, /focusNeighborColumn/);
});
