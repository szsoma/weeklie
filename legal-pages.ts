import { readFileSync } from 'node:fs'
import { marked } from 'marked'
import type { Plugin } from 'vite'

const SOURCES: Record<string, string> = {
  '/privacy.html': 'docs/legal/privacy-policy.md',
  '/terms.html': 'docs/legal/terms-of-use.md',
  '/tweek-alternative.html': 'docs/pages/tweek-alternative.md',
}

export function renderLegal(markdown: string): string {
  // A draft with [BLANKS] must never reach the site.
  const blank = markdown.match(/\[[A-Z][A-Z ,]{3,}[^\]]*\](?!\()/)
  if (blank) throw new Error(`Legal text still has a blank to fill in: ${blank[0]}`)
  const html = marked.parse(markdown, { async: false })
  // Wide tables scroll on their own on a phone; focusable so the keyboard can scroll them.
  return html
    .replaceAll('<table>', '<div class="legal-table" tabindex="0" role="region" aria-label="Table"><table>')
    .replaceAll('</table>', '</table></div>')
}

/** Puts the Markdown pages (legal texts, the Tweek comparison) into their HTML shells as plain HTML. */
export function legalPages(): Plugin {
  return {
    name: 'legal-pages',
    transformIndexHtml: {
      order: 'pre',
      handler(html, { path }) {
        const source = SOURCES[path]
        return source ? html.replace('<!--legal-->', () => renderLegal(readFileSync(source, 'utf8'))) : html
      },
    },
  }
}
