import { SLASH_MENU_ID, slashOptionId, type SlashMatch } from '../lib/slash-commands'

type Props = {
  query: string
  matches: SlashMatch[]
  activeIndex: number
  onPick: (index: number) => void
}

/** The command list above the input bar while its text starts with "/". */
export default function SlashMenu({ query, matches, activeIndex, onPick }: Props) {
  return (
    <div className="floating absolute right-0 bottom-[calc(100%+0.5rem)] left-0 z-30 max-h-[50dvh] overflow-y-auto rounded-2xl p-1.5">
      {matches.length === 0 ? (
        <p id={SLASH_MENU_ID} className="px-3 py-2.5 text-[14px] text-muted">
          No command called “/{query.trim()}”. Start with a space to add it as a task.
        </p>
      ) : (
        <ul id={SLASH_MENU_ID} role="listbox" aria-label="Commands">
          {matches.map(({ command }, index) => (
            <li
              key={command.id}
              id={slashOptionId(index)}
              role="option"
              aria-selected={index === activeIndex}
              // Keeps the focus in the input bar.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onPick(index)}
              className={`flex cursor-pointer items-baseline gap-3 rounded-xl px-3 py-2 text-[14px] ${
                index === activeIndex ? 'bg-ink/[0.06]' : 'hover:bg-ink/[0.03]'
              }`}
            >
              <span className="flex-none font-semibold text-ink">/{command.name}</span>
              <span className="min-w-0 truncate text-muted">{command.hint}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
