import { MouseSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core'
import type { CollisionDetection, DndContextProps, DragEndEvent } from '@dnd-kit/core'
import { pickDropTarget, type DropRow, type DropZone } from '../lib/drop-target'
import { computeDropOrder } from '../lib/reorder'
import { useStore } from '../store'

const collisionDetection: CollisionDetection = ({ droppableContainers, droppableRects, pointerCoordinates }) => {
  if (!pointerCoordinates) return []
  const zones: DropZone[] = []
  const rows: DropRow[] = []
  for (const { id, data } of droppableContainers) {
    const rect = droppableRects.get(id)
    const info = data.current
    if (!rect || info?.hidden) continue
    if (info?.type === 'task') rows.push({ id: String(id), zoneId: info.zoneId, rect })
    // The backlog floats above the days, so it is checked first.
    else if (info?.date === null) zones.unshift({ id: String(id), rect })
    else zones.push({ id: String(id), rect, blocked: info?.blocked })
  }
  const target = pickDropTarget(pointerCoordinates, zones, rows)
  return target === null ? [] : [{ id: target }]
}

function handleDragEnd({ active, over }: DragEndEvent) {
  const { tasks, moveTask, setBacklogFaded } = useStore.getState()
  setBacklogFaded(false)
  const task = tasks.find((item) => item.id === active.id)
  // Days and tasks both carry the day they stand for.
  const targetDate = over?.data.current?.date as string | null | undefined
  if (!over || !task || targetDate === undefined) return

  const overTaskId = over.data.current?.type === 'task' ? String(over.id) : null
  if (overTaskId === task.id) return

  const targetTasks = tasks.filter((item) => item.date === targetDate).sort((a, b) => a.order - b.order)
  const order = computeDropOrder(targetTasks, task.id, overTaskId)
  if (task.date === targetDate && task.order === order) return
  void moveTask(task.id, targetDate, order)
}

/** Drag and drop for tasks: the props for the DndContext around the planner. */
export function useTaskDrag(): DndContextProps {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // A long press, so that scrolling the list never picks up a task.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  )

  return {
    sensors,
    collisionDetection,
    onDragStart: () => useStore.getState().setOpenTask(null),
    onDragOver: ({ active, over }) => {
      // The backlog covers some days. Get it out of the way once a task leaves it.
      const fromBacklog = active.data.current?.date === null
      if (fromBacklog && over?.data.current?.date) useStore.getState().setBacklogFaded(true)
    },
    onDragEnd: handleDragEnd,
    onDragCancel: () => useStore.getState().setBacklogFaded(false),
  }
}
