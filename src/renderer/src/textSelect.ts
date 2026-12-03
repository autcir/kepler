/**
 * A click that ends a drag which selected text finishes the selection: the yoji Agent panel's pills, links and buttons
 * ignore it, so selecting a reply to copy it never opens a task or sends a quick action.
 */
export function selectedByDrag(from: { x: number; y: number } | null, to: { clientX: number; clientY: number }, selected: string): boolean {
  return !!from && !!selected.trim() && Math.hypot(to.clientX - from.x, to.clientY - from.y) > 3;
}
