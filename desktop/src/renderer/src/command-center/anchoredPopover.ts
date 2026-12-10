// Where an anchored menu goes. The menu is fixed to the viewport and measured from its trigger, so it
// stays beside the button even when the list or the composer scrolls and clips absolute children.

export interface TriggerRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface PopoverSize {
  width: number;
  height: number;
}

export interface Viewport {
  width: number;
  height: number;
}

export interface PopoverPlacement {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: 'below' | 'above';
}

export interface PopoverOptions {
  /** Space between the trigger and the panel. */
  gap?: number;
  /** Minimum distance kept from every viewport edge. */
  margin?: number;
  /** Which edge of the trigger the panel follows. */
  align?: 'start' | 'end';
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

export function placePopover(
  trigger: TriggerRect,
  size: PopoverSize,
  viewport: Viewport,
  options: PopoverOptions = {},
): PopoverPlacement {
  const gap = options.gap ?? 6;
  const margin = options.margin ?? 8;
  const align = options.align ?? 'start';

  const width = Math.max(0, Math.min(size.width, viewport.width - margin * 2));
  const preferredLeft = align === 'end' ? trigger.right - width : trigger.left;
  const left = clamp(preferredLeft, margin, viewport.width - width - margin);

  const roomBelow = viewport.height - trigger.bottom - gap - margin;
  const roomAbove = trigger.top - gap - margin;
  // Below when it fits, or when there is at least as much room as above; above otherwise.
  const placement: 'below' | 'above' = size.height <= roomBelow || roomBelow >= roomAbove ? 'below' : 'above';
  const room = placement === 'below' ? roomBelow : roomAbove;
  const maxHeight = Math.max(0, Math.min(size.height, room));
  const top = placement === 'below' ? trigger.bottom + gap : Math.max(margin, trigger.top - gap - maxHeight);

  return { top, left, width, maxHeight, placement };
}
