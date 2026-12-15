export type Rect = { left: number; top: number; right: number; bottom: number }
export type DropZone = { id: string; rect: Rect; blocked?: boolean }
export type DropRow = { id: string; zoneId: string; rect: Rect }
type Point = { x: number; y: number }

const contains = (rect: Rect, { x, y }: Point) =>
  x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom

/**
 * What a drag is over: first the visible day or backlog under the pointer,
 * then the task inside it. Matching tasks directly would let rows scrolled out
 * of view catch drops, because their boxes still exist behind other days.
 *
 * Zones are listed front to back, so the first match is the one on top.
 */
export function pickDropTarget(point: Point, zones: DropZone[], rows: DropRow[]): string | null {
  const zone = zones.find((item) => contains(item.rect, point))
  if (!zone || zone.blocked) return null
  const row = rows.find((item) => item.zoneId === zone.id && contains(item.rect, point))
  return row?.id ?? zone.id
}
