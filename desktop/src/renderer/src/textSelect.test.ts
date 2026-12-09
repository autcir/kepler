import { describe, expect, it } from 'vitest';
import { selectedByDrag } from './textSelect';

describe('selecting text in the yoji Agent panel', () => {
  it('a drag that selected text is not a click', () => {
    expect(selectedByDrag({ x: 10, y: 10 }, { clientX: 120, clientY: 14 }, 'Moved YJ-41')).toBe(true);
  });

  it('a click is still a click: no movement, no selection, or no press seen', () => {
    expect(selectedByDrag({ x: 10, y: 10 }, { clientX: 11, clientY: 11 }, 'Moved YJ-41')).toBe(false);
    expect(selectedByDrag({ x: 10, y: 10 }, { clientX: 120, clientY: 14 }, '')).toBe(false);
    expect(selectedByDrag(null, { clientX: 120, clientY: 14 }, 'Moved YJ-41')).toBe(false);
  });
});
