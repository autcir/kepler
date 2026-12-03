import { describe, expect, it, vi } from 'vitest';
import { archiveTitle, CONFIRM_ARM_MS, confirmKey, createArchiveConfirm } from './archiveConfirm';

const clocked = () => {
  let t = 1000;
  const run = vi.fn();
  const c = createArchiveConfirm(() => t);
  return { c, run, later: (ms: number) => void (t += ms) };
};

describe('archiving asks first', () => {
  it('asks "Archive Halcyon?"', () => {
    expect(archiveTitle('Halcyon')).toBe('Archive Halcyon?');
  });

  it('one E alone never archives: it only opens the question', () => {
    const { c, run, later } = clocked();
    c.ask({ key: 'capy:cap1', name: 'Halcyon', run });
    later(10_000);
    expect(run).not.toHaveBeenCalled();
    expect(c.get()?.key).toBe('capy:cap1');
  });

  it('E again, a held E or a bare modifier keeps the question open without archiving', () => {
    const { c, run, later } = clocked();
    c.ask({ key: 'k', name: 'Halcyon', run });
    later(CONFIRM_ARM_MS);
    for (const e of [{ key: 'e' }, { key: 'E' }, { key: 'e', repeat: true }, { key: 'Shift' }, { key: 'Meta' }]) expect(c.key(e)).toBe('hold');
    expect(run).not.toHaveBeenCalled();
    expect(c.get()).not.toBeNull();
  });

  it('Return archives exactly once, then finds nothing to confirm', () => {
    const { c, run, later } = clocked();
    c.ask({ key: 'k', name: 'Halcyon', run });
    later(CONFIRM_ARM_MS);
    expect(c.key({ key: 'Enter' })).toBe('archive');
    expect(c.key({ key: 'Enter' })).toBe('hold');
    expect(c.confirm()).toBe(false);
    expect(run).toHaveBeenCalledTimes(1);
    expect(c.get()).toBeNull();
  });

  it('a Return before the popover has arrived, or a held one, does nothing, so a typed "sure⏎" can\'t archive', () => {
    const { c, run, later } = clocked();
    c.ask({ key: 'k', name: 'Halcyon', run });
    later(120);
    expect(c.key({ key: 'Enter' })).toBe('hold');
    expect(c.confirm()).toBe(false);
    later(CONFIRM_ARM_MS);
    expect(c.key({ key: 'Enter', repeat: true })).toBe('hold');
    expect(run).not.toHaveBeenCalled();
    expect(c.get()).not.toBeNull();
  });

  it('Esc cancels, and so does any other key, swallowed, so a word typed outside the composer never confirms', () => {
    for (const key of ['Escape', 'l', 'j', 'ArrowDown', ' ', 'z']) {
      const { c, run, later } = clocked();
      c.ask({ key: 'k', name: 'Halcyon', run });
      later(CONFIRM_ARM_MS);
      expect(c.key({ key })).toBe('cancel');
      expect(c.get()).toBeNull();
      c.key({ key: 'Enter' });
      expect(run).not.toHaveBeenCalled();
    }
  });

  it('Tab swaps the default to Cancel, where Return cancels', () => {
    expect(confirmKey({ key: 'Tab' }, true)).toBe('swap');
    const { c, run, later } = clocked();
    c.ask({ key: 'k', name: 'Halcyon', run });
    later(CONFIRM_ARM_MS);
    expect(c.key({ key: 'Enter' }, true)).toBe('cancel');
    expect(run).not.toHaveBeenCalled();
  });

  it('a new question replaces the open one, and only the new one can archive', () => {
    const { c, run, later } = clocked();
    const other = vi.fn();
    c.ask({ key: 'a', name: 'Halcyon', run: other });
    c.ask({ key: 'b', name: 'Orbit', run });
    later(CONFIRM_ARM_MS);
    c.confirm();
    expect(other).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledTimes(1);
  });
});
