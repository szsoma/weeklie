// "/" at the start of the input bar turns it into a command list.

export type SlashCommandId =
  | 'this-week' | 'next-week' | 'last-week' | 'backlog'
  | 'plan' | 'wrap-up' | 'stats' | 'print' | 'focus' | 'tag' | 'shortcuts'

export type SlashCommand = {
  id: SlashCommandId
  /** Shown in the list and completed with Tab. */
  name: string
  aliases: string[]
  hint: string
  /** The words after the name are the command's text: "/focus ship it". */
  takesText?: boolean
}

export const SLASH_COMMANDS: SlashCommand[] = [
  { id: 'this-week', name: 'this week', aliases: ['today'], hint: 'Go to the current week' },
  { id: 'next-week', name: 'next week', aliases: ['next'], hint: 'One week ahead' },
  { id: 'last-week', name: 'last week', aliases: ['prev', 'previous'], hint: 'One week back' },
  { id: 'backlog', name: 'backlog', aliases: ['later'], hint: 'Open the backlog' },
  { id: 'plan', name: 'plan', aliases: ['plan week'], hint: 'Plan the week one task at a time' },
  { id: 'wrap-up', name: 'wrap up', aliases: ['wrap', 'review'], hint: 'Wrap up the week' },
  { id: 'stats', name: 'stats', aliases: ['history'], hint: 'See how your weeks have gone' },
  { id: 'print', name: 'print', aliases: [], hint: 'Print the week you are viewing' },
  { id: 'focus', name: 'focus', aliases: [], hint: 'Set the week’s focus: /focus ship the homepage', takesText: true },
  { id: 'tag', name: 'tag', aliases: [], hint: 'Show only tasks with a tag: /tag acme', takesText: true },
  { id: 'shortcuts', name: 'shortcuts', aliases: ['keys', 'help'], hint: 'See every keyboard shortcut' },
]

export type SlashMatch = { command: SlashCommand; text: string }

/** Null unless the text starts with "/". A leading space escapes it. */
export function readSlash(input: string): { query: string; raw: string } | null {
  if (!input.startsWith('/')) return null
  const raw = input.slice(1).trimStart()
  return { query: raw.toLowerCase().replace(/\s+/g, ' '), raw }
}

/** Commands the text could mean, best first. */
export function matchSlash(input: string): SlashMatch[] {
  const slash = readSlash(input)
  if (!slash) return []
  const query = slash.query.trimEnd()
  if (query === '') return SLASH_COMMANDS.map((command) => ({ command, text: '' }))

  const ranked: { match: SlashMatch; rank: number }[] = []
  for (const command of SLASH_COMMANDS) {
    if (command.takesText && (query === command.name || query.startsWith(`${command.name} `))) {
      ranked.push({ match: { command, text: slash.raw.slice(command.name.length).trim() }, rank: 0 })
      continue
    }
    const words = [command.name, ...command.aliases]
    if (words.includes(query)) ranked.push({ match: { command, text: '' }, rank: 0 })
    else if (command.name.startsWith(query)) ranked.push({ match: { command, text: '' }, rank: 1 })
    else if (command.aliases.some((alias) => alias.startsWith(query))) ranked.push({ match: { command, text: '' }, rank: 2 })
  }
  // Array.prototype.sort is stable, so the table order breaks ties.
  return ranked.sort((a, b) => a.rank - b.rank).map(({ match }) => match)
}

/** Ids that tie the input bar (combobox) to the list for screen readers. */
export const SLASH_MENU_ID = 'slash-menu'
export const slashOptionId = (index: number) => `slash-option-${index}`
