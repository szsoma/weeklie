// "#acme" groups tasks. Stored lower case, without the "#".

/** A tag in text: starts a word, begins with a letter, up to 32 characters. */
export const TAG = /(^|\s)(#[a-z][\w-]{0,31})(?=\s|$)/gi

const ONE_TAG = /^#?([a-z][\w-]{0,31})$/i

export function normalizeTag(text: string): string | null {
  const match = ONE_TAG.exec(text.trim())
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
