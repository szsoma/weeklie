import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const { headers } = JSON.parse(read('vercel.json'))
const everywhere = Object.fromEntries(headers.find(({ source }) => source === '/(.*)').headers.map(({ key, value }) => [key, value]))
const policy = Object.fromEntries(everywhere['Content-Security-Policy'].split('; ').map((rule) => {
  const [name, ...values] = rule.split(' ')
  return [name, values]
}))

test('only files of the site itself can run or style a page, and nobody can frame it', () => {
  assert.deepEqual(policy['default-src'], ["'self'"])
  // Either of these would replace default-src, so adding one needs a look here.
  assert.equal(policy['script-src'] ?? policy['style-src'], undefined)
  assert.deepEqual(policy['frame-ancestors'], ["'none'"])
  assert.equal(everywhere['X-Content-Type-Options'], 'nosniff')
})

test('the pages follow that policy: no inline scripts, styles or handlers', () => {
  for (const page of ['index.html', 'privacy.html', 'terms.html', 'tweek-alternative.html']) {
    const html = read(page)
    for (const [tag] of html.matchAll(/<script[^>]*>/g)) assert.match(tag, / src="\//, page)
    assert.doesNotMatch(html, /<style|\sstyle=|\son\w+=/, page)
    assert.match(html, /<script src="\/theme\.js"><\/script>/, page)
  }
})

test('the theme script reads what the menu saves', () => {
  const key = /THEME_STORAGE_KEY = "([^"]+)"/.exec(read('src/hooks/useTheme.ts'))[1]
  assert.ok(read('public/theme.js').includes(`localStorage.getItem('${key}')`))
})
