import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { renderLegal } from '../legal-pages.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('both legal texts are complete and become HTML', () => {
  for (const path of ['docs/legal/privacy-policy.md', 'docs/legal/terms-of-use.md']) {
    assert.match(renderLegal(read(path)), /<h1>/)
  }
})

test('a blank stops the build, a link does not', () => {
  assert.throws(() => renderLegal('Run by [FULL NAME OR BUSINESS NAME].'), /blank/)
  assert.doesNotThrow(() => renderLegal('See [NAIH SITE](https://www.naih.hu).'))
})

test('the menu and the sign-in page link to both', () => {
  for (const path of ['src/components/AppMenu.tsx', 'src/components/AuthScreen.tsx']) {
    assert.match(read(path), /href="\/privacy"/)
    assert.match(read(path), /href="\/terms"/)
  }
})

test('no page loads anything from Google Fonts', () => {
  for (const path of ['index.html', 'privacy.html', 'terms.html', 'src/index.css']) {
    assert.doesNotMatch(read(path), /fonts\.(googleapis|gstatic)/)
  }
})

test('every item the app keeps in the browser is in the policy', () => {
  const policy = read('docs/legal/privacy-policy.md')
  for (const [path, name] of [
    ['src/lib/demo-client.ts', 'STORAGE_KEY'],
    ['src/hooks/useTheme.ts', 'THEME_STORAGE_KEY'],
    ['src/lib/apple-reminders.ts', 'APPLE_SHORTCUT_FLAG_KEY'],
    ['src/lib/calendar-settings.ts', 'FEED_KEY'],
    ['src/lib/install.ts', 'HINT_KEY'],
  ]) {
    const key = read(path).match(new RegExp(`const ${name} = ['"]([^'"]+)`))[1]
    assert.ok(policy.includes(`\`${key}\``), key)
  }
})
