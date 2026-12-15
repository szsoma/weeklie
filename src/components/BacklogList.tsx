import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { splitBacklog } from '../lib/week-sections'
import { useStore } from '../store'
import TaskList from './TaskList'

type Props = {
  /** Title and any controls, shown before the Find box. */
  header: ReactNode
  headerClassName: string
  listClassName?: string
  collapsed?: boolean
  onFind?: () => void
}

/** The backlog with its Find box, shared by the popover and the phone list. */
export default function BacklogList({ header, headerClassName, listClassName = '', collapsed = false, onFind }: Props) {
  const tasks = useStore((s) => s.tasks)
  const foldingIds = useStore((s) => s.foldingIds)
  const [query, setQuery] = useState('')
  const { open, done } = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return splitBacklog(tasks.filter((task) => task.title.toLowerCase().includes(needle)), foldingIds)
  }, [tasks, foldingIds, query])

  return (
    <>
      <div className={headerClassName}>
        {header}
        <input
          type="search"
          name="backlog-filter"
          value={query}
          placeholder="Find…"
          aria-label="Find in backlog"
          onFocus={onFind}
          onChange={(event) => setQuery(event.target.value)}
          className="ml-auto h-11 w-36 min-w-0 rounded-xl bg-ink/[0.06] px-3 text-[16px] outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-accent lg:h-9 lg:text-[14px]"
        />
      </div>
      {!collapsed && (
        <div className={listClassName}>
          <TaskList
            id="backlog"
            open={open}
            done={done}
            inlineDetails
            emptyText={query.trim() ? `Nothing matches “${query.trim()}”.` : 'Nothing waiting. Add “later” to a task to keep it here.'}
          />
        </div>
      )}
    </>
  )
}
