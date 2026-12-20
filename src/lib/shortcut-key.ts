// Which shortcut a key press means, on any keyboard layout.
//
// The character typed (event.key) wins, so shortcuts follow the layout:
// on German QWERTZ "z" is the key labelled Z, and "?" works however the
// layout makes it (Shift+ß in German, Shift+comma in Hungarian). Shift is
// never refused, because many layouts need it: AZERTY types digits and "."
// with Shift.
//
// Only when the key types no plain ASCII character (Cyrillic, Greek, Hebrew,
// an accented letter, a dead key) does the physical key decide, so N still
// adds a task on a Russian layout. Digit keys never fall back: on AZERTY the
// unshifted row types "&é\"'(-è", and mapping only some of them would surprise.

const PRINTABLE_ASCII = /^[\x21-\x7e]$/
const CODE_FALLBACK: Record<string, string> = { Comma: ',', Period: '.' }

export function shortcutKey(event: { key: string; code?: string }): string {
  if (PRINTABLE_ASCII.test(event.key)) return event.key.toLowerCase()
  const code = event.code ?? ''
  const letter = /^Key([A-Z])$/.exec(code)
  if (letter) return letter[1].toLowerCase()
  return CODE_FALLBACK[code] ?? event.key.toLowerCase()
}
