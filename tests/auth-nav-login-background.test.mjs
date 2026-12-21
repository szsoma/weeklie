import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const appSource = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const appMenuSource = readFileSync(
  new URL("../src/components/AppMenu.tsx", import.meta.url),
  "utf8",
);
const authScreenSource = readFileSync(
  new URL("../src/components/AuthScreen.tsx", import.meta.url),
  "utf8",
);

test("Signing out ends this device's session and returns to the demo", () => {
  assert.match(appSource, /supabase\.auth\.signOut\(\{ scope: 'local' \}\)/);
  assert.match(appSource, /window\.location\.assign\('\/'\)/);
});

test("Resetting the demo asks first; signing out does not", () => {
  assert.match(appSource, /onSignOut=\{isDemoMode \? \(\) => setMenuDialog\('reset-demo'\) : handleSignOut\}/);
  assert.match(appSource, /onResetDemo=\{handleSignOut\}/);
});

test("The menu offers sign out, or a reset in the demo", () => {
  assert.match(appMenuSource, /run\(onSignOut\)/);
  assert.match(appMenuSource, /isDemoMode \? 'Reset demo data' : 'Sign out'/);
});

test("AuthScreen uses the supplied full-screen image and blurred white panel", () => {
  assert.match(authScreenSource, /url\('\/hero-bg-p-2600\.jpg'\)/);
  assert.match(authScreenSource, /bg-cover/);
  assert.match(authScreenSource, /bg-center/);
  assert.match(authScreenSource, /bg-white\/80/);
  assert.match(authScreenSource, /backdrop-blur/);
});

test("AuthScreen pins light theme tokens on the white unlock panel", () => {
  assert.match(authScreenSource, /"--bg": "#f5f5f3"/);
  assert.match(authScreenSource, /"--surface": "#ffffff"/);
  assert.match(authScreenSource, /"--ink": "#15171a"/);
  assert.match(authScreenSource, /"--muted": "#5c626c"/);
  assert.match(authScreenSource, /"--faint": "#676b71"/);
  assert.match(authScreenSource, /"--rule": "#e3e4e7"/);
  assert.match(authScreenSource, /"--rule-strong": "#c9ccd1"/);
  assert.match(authScreenSource, /as React\.CSSProperties/);
});
