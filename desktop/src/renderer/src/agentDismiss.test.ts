import { afterEach, describe, expect, it, vi } from 'vitest';
import { agentPanelShown, agentToggled, bindAgentDismiss, panelFocus, panelKey, type DismissWorld } from './agentDismiss';

const clear: DismissWorld = { covered: false, menuOpen: false, fieldOutside: false };

/** jsdom isn't in this project, so the listeners run against a small stand-in for window and document. */
function harness() {
  const listeners = new Map<string, Set<(e: Event) => void>>();
  const on = (type: string, fn: (e: Event) => void) => {
    const set = listeners.get(type) ?? new Set();
    set.add(fn);
    listeners.set(type, set);
  };
  const off = (type: string, fn: (e: Event) => void) => listeners.get(type)?.delete(fn);
  vi.stubGlobal('window', { addEventListener: on, removeEventListener: off });
  vi.stubGlobal('document', { addEventListener: on, removeEventListener: off });
  const fire = (type: string, init: Partial<KeyboardEvent & MouseEvent>) => {
    const e = { type, preventDefault: vi.fn(), stopPropagation: vi.fn(), key: '', isComposing: false, target: null, ...init } as KeyboardEvent & MouseEvent;
    for (const fn of listeners.get(type) ?? []) fn(e);
    return e;
  };
  return { fire };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('clicking off the agent panel', () => {
  it('does not close the panel when the click lands on the app behind it', () => {
    const { fire } = harness();
    const close = vi.fn();
    const unbind = bindAgentDismiss(() => clear, close);
    fire('mousedown', { target: { nodeName: 'BUTTON' } as unknown as EventTarget });
    expect(close).not.toHaveBeenCalled();
    const esc = fire('keydown', { key: 'Escape' });
    expect(close).toHaveBeenCalledOnce();
    expect(esc.preventDefault).toHaveBeenCalled();
    unbind();
    fire('keydown', { key: 'Escape' });
    expect(close).toHaveBeenCalledOnce();
  });

  it('leaves an open menu or a field outside the panel alone, and ignores every other key', () => {
    const { fire } = harness();
    const close = vi.fn();
    let world: DismissWorld = { ...clear, menuOpen: true };
    bindAgentDismiss(() => world, close);
    fire('keydown', { key: 'Escape' });
    world = { ...clear, fieldOutside: true };
    fire('keydown', { key: 'Escape' });
    world = { ...clear, covered: true };
    fire('keydown', { key: 'Escape' });
    world = clear;
    fire('keydown', { key: 'Enter' });
    fire('keydown', { key: 'Escape', isComposing: true });
    expect(close).not.toHaveBeenCalled();
    fire('keydown', { key: 'Escape' });
    expect(close).toHaveBeenCalledOnce();
  });
});

describe('opening, minimizing and closing the agent panel', () => {
  it('toggles open and closed with ⌘J, and opens a minimized panel again instead of closing it', () => {
    expect(agentToggled({ agent: false, agentMin: false })).toEqual({ agent: true, agentMin: false });
    expect(agentToggled({ agent: true, agentMin: false })).toEqual({ agent: false, agentMin: false });
    expect(agentToggled({ agent: true, agentMin: true })).toEqual({ agent: true, agentMin: false });
  });

  it('lights the sidebar row only while the full panel is on screen', () => {
    expect(agentPanelShown({ agent: true, agentMin: false })).toBe(true);
    expect(agentPanelShown({ agent: false, agentMin: false })).toBe(false);
    expect(agentPanelShown({ agent: true, agentMin: true })).toBe(false);
  });
});

describe('focus when the agent panel opens', () => {
  it('lands on the panel, never in the composer, and stays in a panel field you were already typing in', () => {
    expect(panelFocus(true, { inPanel: false, inField: false })).toBe('panel');
    expect(panelFocus(true, { inPanel: false, inField: true })).toBe('panel');
    expect(panelFocus(true, { inPanel: true, inField: false })).toBe('panel');
    expect(panelFocus(true, { inPanel: true, inField: true })).toBeNull();
  });

  it('goes back to the app when the panel closes with focus in it, and is left alone otherwise', () => {
    expect(panelFocus(false, { inPanel: true, inField: true })).toBe('app');
    expect(panelFocus(false, { inPanel: true, inField: false })).toBe('app');
    expect(panelFocus(false, { inPanel: false, inField: true })).toBeNull();
  });
});

describe('keys on the agent panel', () => {
  const key = (k: string, more: Partial<KeyboardEvent> = {}) => ({ key: k, isComposing: false, ...more });

  it('leaves the app its single-key and ⌘ shortcuts while focus is on the panel', () => {
    const onPanel = { ...clear, onPanel: true };
    for (const k of ['j', 'k', 'e', 'z', 'c', 'f', 'F', '/', 'Tab', ' ', 'ArrowDown']) expect(panelKey(key(k), onPanel)).toBeNull();
    expect(panelKey(key('k', { metaKey: true }), onPanel)).toBeNull();
    expect(panelKey(key('z', { metaKey: true }), onPanel)).toBeNull();
  });

  it('starts typing on a plain Enter on the panel, and only there', () => {
    expect(panelKey(key('Enter'), { ...clear, onPanel: true })).toBe('type');
    expect(panelKey(key('Enter'), clear)).toBeNull();
    expect(panelKey(key('Enter'), { ...clear, fieldInside: true })).toBeNull();
    for (const mod of ['metaKey', 'ctrlKey', 'altKey', 'shiftKey'] as const) expect(panelKey(key('Enter', { [mod]: true }), { ...clear, onPanel: true })).toBeNull();
    expect(panelKey(key('Enter', { isComposing: true }), { ...clear, onPanel: true })).toBeNull();
    expect(panelKey(key('Enter'), { ...clear, onPanel: true, covered: true })).toBeNull();
  });

  it('steps out of the composer on the first Esc and closes on the second', () => {
    expect(panelKey(key('Escape'), { ...clear, fieldInside: true })).toBe('leave');
    expect(panelKey(key('Escape'), { ...clear, onPanel: true })).toBe('close');
    expect(panelKey(key('Escape'), clear)).toBe('close');
    expect(panelKey(key('Escape'), { ...clear, fieldOutside: true })).toBeNull();
    expect(panelKey(key('Escape'), { ...clear, fieldInside: true, menuOpen: true })).toBeNull();
  });

  it('runs those through the listener: typing and closing stop the key, leaving lets the field see its Esc', () => {
    const { fire } = harness();
    const close = vi.fn(), leave = vi.fn(), type = vi.fn();
    let world: DismissWorld = { ...clear, onPanel: true };
    bindAgentDismiss(() => world, close, { leave, type });
    const j = fire('keydown', { key: 'j' });
    expect(j.preventDefault).not.toHaveBeenCalled();
    const enter = fire('keydown', { key: 'Enter' });
    expect(type).toHaveBeenCalledOnce();
    expect(enter.stopPropagation).toHaveBeenCalled();
    world = { ...clear, fieldInside: true };
    const esc = fire('keydown', { key: 'Escape' });
    expect(leave).toHaveBeenCalledOnce();
    expect(esc.preventDefault).toHaveBeenCalled();
    expect(esc.stopPropagation).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    world = { ...clear, onPanel: true };
    fire('keydown', { key: 'Escape' });
    expect(close).toHaveBeenCalledOnce();
  });
});
