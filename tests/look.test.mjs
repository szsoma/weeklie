import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const css = read('src/index.css')

function tokens(selector, source = css) {
  const block = source.slice(source.indexOf(selector)).match(/\{([^}]*)\}/)[1]
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map(([, name, hex]) => [name, hex]))
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

const PAIRS = [
  ...['ink', 'muted', 'faint', 'accent', 'warn', 'danger'].flatMap((text) => [[text, 'bg'], [text, 'surface']]),
  ['ink', 'warn-soft'], ['muted', 'warn-soft'], ['accent', 'warn-soft'], ['warn', 'warn-soft'],
  ['ink', 'accent-soft'], ['muted', 'accent-soft'],
  ['accent', 'accent-soft'], ['bg', 'ink'],
  // Solid buttons in the UI kit: bg-colored text on the fill.
  ['bg', 'accent'], ['bg', 'danger'],
  ['ink', 'danger-soft'], ['danger', 'danger-soft'],
  ['toast-muted', 'ink'], ['toast-accent', 'ink'],
]

for (const theme of ['light', 'dark']) {
  test(`${theme} text has at least 4.5:1 contrast`, () => {
    const colors = tokens(`:root[data-theme="${theme}"]`)
    for (const [text, background] of PAIRS) {
      const ratio = contrast(colors[text], colors[background])
      assert.ok(ratio >= 4.5, `${text} on ${background} is ${ratio.toFixed(2)}:1`)
    }
  })
}

test('choosing a theme gives the same colors as the system setting', () => {
  assert.deepEqual(tokens(':root {'), tokens(':root[data-theme="light"]'))
  const darkSystem = css.slice(css.indexOf('@media (prefers-color-scheme: dark)'))
  assert.deepEqual(tokens(':root {', darkSystem), tokens(':root[data-theme="dark"]'))
})

test('Geist replaces Google Sans', () => {
  assert.match(css, /@import "@fontsource-variable\/geist"/)
  assert.match(css, /--font-sans: "Geist Variable"/)
  assert.doesNotMatch(css + read('index.html'), /Google.Sans/)
})
