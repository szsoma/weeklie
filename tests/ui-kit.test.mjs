import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import test from 'node:test'
import {
  BUTTON_SIZES, BUTTON_VARIANTS, ICON_BUTTON_SIZES, INPUT_SIZES, buttonClass, iconButtonClass, inputClass,
} from '../src/ui/styles.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const kitFiles = globSync('src/ui/**/*.{ts,tsx}')
const kit = kitFiles.map((file) => [file, readFileSync(file, 'utf8')])

// Phones get 44px targets; only the lg: (mouse) breakpoint may go smaller.
const baseHeight = (classes) => {
  const base = classes.split(/\s+/).filter((name) => !name.includes(':'))
  const height = base.find((name) => /^(h|size)-\d+$/.test(name))
  return height ? Number(height.split('-')[1]) : 0
}

test('every control is at least 44px on touch screens', () => {
  for (const [name, sizes] of Object.entries({ BUTTON_SIZES, ICON_BUTTON_SIZES, INPUT_SIZES })) {
    for (const [size, classes] of Object.entries(sizes)) {
      assert.ok(baseHeight(classes) >= 11, `${name}.${size} is under 44px on phones: ${classes}`)
    }
  }
})

test('recipes combine variant, size and extra classes', () => {
  const primary = buttonClass({ variant: 'primary', size: 'lg', fullWidth: true, className: 'mt-2' })
  assert.ok(primary.includes(BUTTON_VARIANTS.primary))
  assert.ok(primary.includes(BUTTON_SIZES.lg))
  assert.match(primary, /\bw-full\b/)
  assert.match(primary, /\bmt-2$/)
  assert.match(iconButtonClass({ round: true }), /\brounded-full\b/)
  assert.match(inputClass({ variant: 'filled' }), /\bbg-bg\b/)
  assert.doesNotMatch(buttonClass(), /undefined|false|null/)
})

test('the kit only uses color tokens, never raw palette colors', () => {
  const palette = /\b(?:bg|text|ring|border|outline|fill|stroke|from|to)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d{2,3}\b|#[0-9a-f]{3,6}\b/i
  for (const [file, source] of kit) {
    assert.doesNotMatch(source, palette, `${file} uses a color outside the tokens`)
  }
})

test('kit focus styles use the ring, not a border', () => {
  for (const [file, source] of kit) assert.doesNotMatch(source, /focus:border-/, file)
})

test('controls without visible text must be named', () => {
  const button = read('src/ui/Button.tsx')
  assert.match(button, /label: string/)
  assert.match(button, /aria-label=\{label\}/)
  assert.match(read('src/ui/Controls.tsx'), /role="switch"/)
  assert.match(read('src/ui/Field.tsx'), /htmlFor=\{id\}/)
})

test('dialogs trap focus, close on Escape and give focus back', () => {
  const dialog = read('src/ui/Dialog.tsx')
  assert.match(dialog, /useFocusTrap\(panelRef, open\)/)
  assert.match(dialog, /event\.key !== 'Escape'/)
  assert.match(dialog, /returnTo\?\.focus/)
  assert.match(dialog, /if \(!busyRef\.current\) closeRef\.current\(\)/)
})

test('every component in the kit is shown in the gallery', () => {
  const index = read('src/ui/index.ts')
  const gallery = read('src/ui/gallery/Gallery.tsx')
  const components = [...index.matchAll(/export \{([^}]+)\} from '\.\/(?!styles|cn)/g)]
    .flatMap(([, names]) => names.split(','))
    .map((name) => name.trim())
    .filter((name) => /^[A-Z]/.test(name))
  assert.ok(components.length > 15)
  for (const name of components) assert.match(gallery, new RegExp(`<${name}\\b`), `${name} is missing from the gallery`)
})

test('the gallery is only reachable in development', () => {
  assert.match(read('src/main.tsx'), /import\.meta\.env\.DEV && window\.location\.pathname === '\/ui'/)
})
