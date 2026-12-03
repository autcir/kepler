import { describe, expect, it } from 'vitest';
import { CARD_GAP_X, CARD_TEXT, cardGroups, folderColour, gridLayout, gridMove, LABEL_HEIGHT, lineOf, PAD_TOP, RECENT_MS, SECTION_GAP, visibleLines } from './documentGrid';

const DAY = 24 * 60 * 60 * 1000, now = 100 * DAY;
const doc = (id: string, ago: number) => ({ _id: id, updatedAt: now - ago });

describe('card sections', () => {
  it('puts the past week under Last edited and the rest under Earlier, keeping their order', () => {
    const docs = [doc('a', 0), doc('b', 6 * DAY), doc('c', RECENT_MS), doc('d', 30 * DAY)];
    expect(cardGroups(docs, 'edited', now).map((g) => [g.label, g.documents.map((d) => d._id)])).toEqual([['Last edited', ['a', 'b']], ['Earlier', ['c', 'd']]]);
    expect(cardGroups([doc('d', 30 * DAY)], 'edited', now).map((g) => g.label)).toEqual(['Earlier']);
    expect(cardGroups(docs, 'title', now)).toEqual([{ label: 'Documents', documents: docs }]);
    expect(cardGroups([], 'edited', now)).toEqual([]);
  });
});

describe('grid layout', () => {
  const ids = (n: number, p = 'd') => Array.from({ length: n }, (_, i) => `${p}${i}`);

  it('fits as many 150 px cards as the width allows, at least two, and stacks the sections', () => {
    const layout = gridLayout(1100, ids(3, 'f'), [{ label: 'Last edited', ids: ids(8) }, { label: 'Earlier', ids: [] }]);
    expect(layout.columns).toBe(6);
    expect(layout.card).toBeCloseTo((1100 - 5 * CARD_GAP_X) / 6);
    expect(layout.lines.map((l) => [l.kind, l.label ?? l.items.length])).toEqual([['label', 'Folders'], ['folders', 3], ['label', 'Last edited'], ['cards', 6], ['cards', 2]]);
    const cards = layout.lines[3];
    expect(cards.top).toBe(PAD_TOP + LABEL_HEIGHT + 50 + SECTION_GAP + LABEL_HEIGHT);
    expect(cards.height).toBe(Math.round(layout.card * 1.25) + CARD_TEXT);
    expect(gridLayout(200, [], [{ label: 'Documents', ids: ids(3) }]).columns).toBe(2);
  });

  it('draws only the lines near the view, and finds the line of any item', () => {
    const layout = gridLayout(1000, [], [{ label: 'Documents', ids: ids(2000) }]);
    expect(layout.height).toBeGreaterThan(80_000);
    const shown = visibleLines(layout, 40_000, 800);
    expect(shown.length).toBeLessThan(10);
    expect(layout.lines.length).toBeGreaterThan(300);
    expect(shown.every((l) => l.top + l.height > 39_600 && l.top < 41_200)).toBe(true);
    expect(lineOf(layout, 'd:d1999')?.items).toContain('d:d1999');
  });
});

describe('arrow keys on the grid', () => {
  const layout = gridLayout(680, ['a', 'b', 'c', 'd', 'e'], [{ label: 'Last edited', ids: ['1', '2', '3', '4', '5'] }, { label: 'Earlier', ids: ['6', '7'] }]);

  it('steps left and right through everything in reading order', () => {
    expect(layout.folderColumns).toBe(3);
    expect(layout.columns).toBe(4);
    expect(gridMove(layout, 'f:d', 'right')).toBe('f:e');
    expect(gridMove(layout, 'f:e', 'right')).toBe('d:1');
    expect(gridMove(layout, 'd:1', 'left')).toBe('f:e');
    expect(gridMove(layout, 'f:a', 'left')).toBeNull();
    expect(gridMove(layout, 'd:7', 'right')).toBeNull();
  });

  it('goes up and down to the nearest item across, across sections and short lines', () => {
    expect(gridMove(layout, 'd:3', 'down')).toBe('d:5');
    expect(gridMove(layout, 'd:5', 'down')).toBe('d:6');
    expect(gridMove(layout, 'd:2', 'up')).toBe('f:e');
    expect(gridMove(layout, 'f:c', 'down')).toBe('f:e');
    expect(gridMove(layout, 'f:e', 'down')).toBe('d:2');
    expect(gridMove(layout, 'f:b', 'up')).toBeNull();
    expect(gridMove(layout, null, 'down')).toBe('f:a');
    expect(gridMove(layout, 'gone', 'right')).toBe('f:a');
  });

  it('keeps each folder’s colour from its id', () => {
    expect(folderColour('k57abc')).toBe(folderColour('k57abc'));
    expect(new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(folderColour)).size).toBeGreaterThan(2);
  });
});
