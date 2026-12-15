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

test("App lets this device forget its Supabase session", () => {
  assert.match(appSource, /const handleForgetDevice = async \(\) => \{/);
  assert.match(appSource, /supabase\.auth\.signOut\(\{ scope: 'local' \}\)/);
  assert.match(appSource, /onForgetDevice=\{handleForgetDevice\}/);
  assert.doesNotMatch(appSource, /onLogout|isAuthenticated=/);
});

test("The menu offers a local device forget action without account links", () => {
  assert.match(appMenuSource, /run\(onForgetDevice\)/);
  assert.match(appMenuSource, />\s*Forget this device\s*</);
  assert.doesNotMatch(appMenuSource, /href="#login"|href="#signup"|>\s*Logout\s*</);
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
