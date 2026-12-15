import { useEffect, useRef } from 'react'
import { useDndContext, useDroppable } from '@dnd-kit/core'
import { focusNeighborColumn } from '../lib/keyboard'
import { useStore } from '../store'
import BacklogList from './BacklogList'

/** Board only: the backlog button, also a drop area, and its popover. */
export default function BacklogPopover() {
  const open = useStore((s) => s.backlogOpen)
  const setOpen = useStore((s) => s.setBacklogOpen)
  const captureTarget = useStore((s) => s.captureTarget)
  const count = useStore((s) => s.tasks.filter((task) => task.date === null && !task.done).length)
  const { active, over } = useDndContext()
  const { setNodeRef } = useDroppable({ id: 'backlog-button', data: { date: null } })
  const isTarget = active ? over?.id === 'backlog-button' : captureTarget === null

  return (
    <div className="relative flex-none">
      {open && <Popover />}
      <button
        ref={setNodeRef}
        type="button"
        aria-expanded={open}
        title="Backlog (B)"
        onClick={() => setOpen(!open)}
        className={`floating flex h-14 items-center gap-2 rounded-[18px] px-[18px] text-[15px] font-semibold ${
          isTarget ? 'outline-2 outline-accent' : ''
        }`}
      >
        Backlog
        <span className="font-medium text-muted tabular-nums">{count}</span>
      </button>
    </div>
  )
}

function Popover() {
  const setOpen = useStore((s) => s.setBacklogOpen)
  const faded = useStore((s) => s.backlogFaded)
  const setFocusedColumn = useStore((s) => s.setFocusedColumn)
  const { setNodeRef } = useDroppable({ id: 'backlog', data: { date: null, hidden: faded } })
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    // A click, not a press, so that dragging a task here keeps it open. The
    // dock stays usable, because new tasks go to the backlog while it is open.
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element
      if (target.closest('[data-dock], [data-toast], [data-task-panel], [role="dialog"]')) return
      setOpen(false)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [setOpen])

  return (
    <section
      ref={(node) => {
        ref.current = node
        setNodeRef(node)
      }}
      data-column-id="backlog"
      aria-label="Backlog"
      tabIndex={-1}
      onFocus={() => setFocusedColumn('backlog')}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return
        if (event.key === 'ArrowDown') ref.current?.querySelector<HTMLElement>('[data-task-id]')?.focus()
        else if (event.key === 'ArrowLeft') focusNeighborColumn('backlog', -1)
        else return
        event.preventDefault()
      }}
      className={`floating absolute bottom-[66px] left-0 z-30 flex max-h-[min(500px,calc(100dvh-8rem))] w-[370px] flex-col overflow-hidden rounded-[20px] transition-opacity ${
        faded ? 'pointer-events-none opacity-10' : ''
      }`}
    >
      <BacklogList
        header={<h2 className="text-[16px] font-semibold">Backlog</h2>}
        headerClassName="flex items-center gap-3 py-3 pr-3 pl-4"
        listClassName="min-h-0 overflow-y-auto px-3 pb-3 pt-px"
      />
    </section>
  )
}
