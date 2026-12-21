// "#acme" groups tasks. Stored lower case, without the "#".

/** A tag in text: starts a word, begins with a letter of any alphabet, up to 32 characters. */
export const TAG = /(^|\s)(#\p{L}[\p{L}\p{M}\p{N}_-]{0,31})(?=\s|$)/gu

const ONE_TAG = /^#?(\p{L}[\p{L}\p{M}\p{N}_-]{0,31})$/u

export function normalizeTag(text: string): string | null {
  // The same accented letter can be typed as one character or as two.
  const match = ONE_TAG.exec(text.trim().normalize('NFC'))
  return match ? match[1].toLowerCase() : null
}

/** "#Acme, home  #acme" → ['acme', 'home']. Words that are not tags are dropped. */
export function parseTagList(text: string): string[] {
  const tags = text.split(/[\s,]+/).map(normalizeTag).filter((tag): tag is string => tag !== null)
  return [...new Set(tags)]
}

export function formatTags(tags: string[]): string {
  return tags.map((tag) => `#${tag}`).join(' ')
}

/** Tasks saved before tags existed (or in an old demo) have no tags field. */
export function taskTags(task: { tags?: string[] | null }): string[] {
  return task.tags ?? []
}
