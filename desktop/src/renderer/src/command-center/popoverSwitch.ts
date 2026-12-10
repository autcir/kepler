// One anchored menu at a time, always owned by the button in the toolbar that opened it. The rows
// that ask for another menu live inside the menu and are unmounted by the switch, so an anchor taken
// from one of those rows is a detached node and the panel lands in the corner of the viewport.
export interface PopoverState<Kind extends string> {
  kind: Kind;
  anchor: HTMLElement;
}

/** A click on a trigger: the same menu closes, another one opens on the button that was clicked. */
export function togglePopoverKind<Kind extends string>(
  current: PopoverState<Kind> | null,
  kind: Kind,
  anchor: HTMLElement,
): PopoverState<Kind> | null {
  if (current?.kind === kind) return null;
  return { kind, anchor };
}

/** A switch from inside the menu: the new menu stays on the button that opened the old one. */
export function switchPopoverKind<Kind extends string>(
  current: PopoverState<Kind> | null,
  kind: Kind,
): PopoverState<Kind> | null {
  if (!current) return null;
  return { kind, anchor: current.anchor };
}
