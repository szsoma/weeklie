import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { focusTaskRow } from '../lib/keyboard'
import { useStore } from '../store'
import type { Task } from '../types'
import { CloseIcon } from './icons'
import TaskDetails, { TitleField } from './TaskDetails'

const GAP = 8
const EDGE = 16

/** Board only: the open task's details, floating beside the task. */
export default function TaskPanel() {
  const task = useStore((s) => s.tasks.find((item) => item.id === s.openTaskId))
  // Backlog tasks open inside their own list.
  if (!task || task.date === null) return null
  return <Panel key={task.id} task={task} />
}

function Panel({ task }: { task: Task }) {
  const setOpenTask = useStore((s) => s.setOpenTask)
  const tasks = useStore((s) => s.tasks)
  const ref = useRef<HTMLElement>(null)
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    const place = () => {
      const panel = ref.current
      const row = document.querySelector(`[data-task-anchor="${task.id}"]`)
      const column = row?.closest('[data-column-id]')
      if (!panel || !row || !column) return
      const { left, right } = column.getBoundingClientRect()
      const fitsRight = right + GAP + panel.offsetWidth <= window.innerWidth - EDGE
      const lowest = window.innerHeight - panel.offsetHeight - EDGE
      setPosition({
        left: Math.max(EDGE, fitsRight ? right + GAP : left - GAP - panel.offsetWidth),
        top: Math.max(EDGE, Math.min(row.getBoundingClientRect().top - GAP, lowest)),
      })
    }
    place()
    // The panel grows with its note and repeat settings.
    const observer = new ResizeObserver(place)
    if (ref.current) observer.observe(ref.current)
    window.addEventListener('resize', place)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [task.id, task.date, tasks])

  useEffect(() => {
    // Capture runs before React's handlers, so clicking another task first
    // closes this one and then opens that one.
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element
      if (target.closest(`[data-task-panel], [data-toast], [role="dialog"], [data-task-id="${task.id}"]`)) return
      setOpenTask(null)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [setOpenTask, task.id])

  return (
    <aside
      ref={ref}
      data-task-panel
      aria-label="Task details"
      // Transparent until placed. Hidden elements could not take the title's focus.
      style={position ?? { opacity: 0, left: 0, top: 0 }}
      className="floating fixed z-40 max-h-[calc(100dvh-2rem)] w-[350px] overflow-y-auto rounded-[18px] p-4"
    >
      <div className="mb-3 flex items-start gap-2">
        <TitleField task={task} className="py-1 text-[18px] leading-snug font-semibold" />
        <button
          type="button"
          aria-label="Close task details"
          onClick={() => {
            setOpenTask(null)
            focusTaskRow(task.id)
          }}
          className="icon-btn -mt-0.5 -mr-1"
        >
          <CloseIcon className="size-[18px]" />
        </button>
      </div>
      <TaskDetails task={task} inline={false} />
    </aside>
  )
}
