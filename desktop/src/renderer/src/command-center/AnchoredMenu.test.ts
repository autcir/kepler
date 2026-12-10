// @vitest-environment jsdom
// The composer menu must keep the button that opened it when the user switches from the model list to
// the CLI list. That row lives inside the menu, so its own button is unmounted by the switch: an
// anchor taken from it is a detached node and the panel lands in the corner of the viewport. The pair
// below proves the anchor survives the switch, and that a menu whose anchor really left the document
// closes instead of flying to the corner.
import { act, createElement, useState, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AnchoredMenu } from './components/AnchoredMenu';
import { switchPopoverKind, togglePopoverKind, type PopoverState } from './popoverSwitch';

type Kind = 'model' | 'cli';

// A trigger in the toolbar, placed where the browser measured it during the QA pass.
const TRIGGER = { top: 300, bottom: 326, left: 400, right: 460, width: 60, height: 26, x: 400, y: 300 };

let root: Root | null = null;

const mount = (el: ReactElement): HTMLElement => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(el));
  return host;
};

function Composer({ onClose }: { onClose: () => void }): ReactElement {
  const [popover, setPopover] = useState<PopoverState<Kind> | null>(null);
  const [kind, setKind] = useState<Kind>('model');
  return createElement(
    'div',
    null,
    createElement(
      'button',
      {
        id: 'trigger',
        type: 'button',
        onClick: (event: React.MouseEvent<HTMLButtonElement>) => setPopover({ kind: 'model', anchor: event.currentTarget }),
      },
      'Model',
    ),
    popover &&
      createElement(
        AnchoredMenu,
        {
          anchor: popover.anchor,
          label: popover.kind,
          onClose: () => {
            setPopover(null);
            onClose();
          },
        },
        popover.kind === 'model'
          ? createElement(
              'button',
              {
                id: 'switch',
                type: 'button',
                onClick: () => {
                  setKind('cli');
                  setPopover((current) => switchPopoverKind(current, 'cli'));
                },
              },
              'Claude Code',
            )
          : createElement('button', { id: 'item', type: 'button' }, 'Claude Code · Herdr'),
      ),
    createElement('span', { id: 'kind' }, kind),
  );
}

function OldComposer({ onClose }: { onClose: () => void }): ReactElement {
  // The shape the composer had before the fix: the switch takes the anchor from the row that was
  // clicked, and that row is unmounted a moment later.
  const [popover, setPopover] = useState<PopoverState<Kind> | null>(null);
  return createElement(
    'div',
    null,
    createElement(
      'button',
      {
        id: 'trigger',
        type: 'button',
        onClick: (event: React.MouseEvent<HTMLButtonElement>) => setPopover({ kind: 'model', anchor: event.currentTarget }),
      },
      'Model',
    ),
    popover &&
      createElement(
        AnchoredMenu,
        { anchor: popover.anchor, label: popover.kind, onClose: () => (setPopover(null), onClose()) },
        popover.kind === 'model'
          ? createElement(
              'button',
              {
                id: 'switch',
                key: 'switch',
                type: 'button',
                onClick: (event: React.MouseEvent<HTMLButtonElement>) =>
                  setPopover({ kind: 'cli', anchor: event.currentTarget }),
              },
              'Claude Code',
            )
          : createElement('button', { id: 'item', key: 'item', type: 'button' }, 'Claude Code · Herdr'),
      ),
  );
}

const trigger = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('#trigger')!;
const panel = (): HTMLElement | null => document.querySelector<HTMLElement>('.ag-popover-menu[role="menu"]');
const click = (id: string): void => {
  const el = document.querySelector<HTMLElement>(`#${id}`)!;
  act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
};
const reposition = (): void => act(() => void window.dispatchEvent(new Event('resize')));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no layout: the trigger sits where the browser put it, and the panel has a real size.
  Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
    if (this.id === 'trigger') return { ...TRIGGER, toJSON: () => TRIGGER } as DOMRect;
    return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  };
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
});

describe('the composer menu on a kind switch', () => {
  it('stays under the button that opened it when the model menu becomes the CLI menu', () => {
    const onClose = vi.fn();
    mount(createElement(Composer, { onClose }));

    click('trigger');
    const opened = panel()!;
    expect(opened).not.toBeNull();
    Object.defineProperty(opened, 'offsetWidth', { value: 320, configurable: true });
    Object.defineProperty(opened, 'scrollHeight', { value: 260, configurable: true });
    reposition();

    expect(panel()!.style.top).toBe('332px'); // trigger bottom 326 + the 6px gap
    expect(panel()!.style.left).toBe('400px'); // the trigger left edge, not the 8px margin

    click('switch');
    reposition();

    // The row that asked for the switch is gone, the panel is not.
    expect(document.querySelector('#switch')).toBeNull();
    expect(panel()).not.toBeNull();
    expect(panel()!.getAttribute('aria-label')).toBe('cli');
    expect(panel()!.style.top).toBe('332px');
    expect(panel()!.style.left).toBe('400px');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes when the button itself leaves the document', () => {
    const onClose = vi.fn();
    mount(createElement(Composer, { onClose }));

    click('trigger');
    const opened = panel()!;
    Object.defineProperty(opened, 'offsetWidth', { value: 320, configurable: true });
    Object.defineProperty(opened, 'scrollHeight', { value: 260, configurable: true });
    reposition();
    expect(panel()!.style.top).toBe('332px');

    // The whole toolbar unmounts, so the anchor is a node that is no longer in the document.
    const anchor = trigger();
    anchor.remove();
    reposition();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(panel()).toBeNull();
  });
  it('closes instead of jumping to the corner when a menu is opened from a row inside itself', () => {
    const onClose = vi.fn();
    mount(createElement(OldComposer, { onClose }));

    click('trigger');
    const opened = panel()!;
    Object.defineProperty(opened, 'offsetWidth', { value: 320, configurable: true });
    Object.defineProperty(opened, 'scrollHeight', { value: 260, configurable: true });
    reposition();
    expect(panel()!.style.top).toBe('332px');

    // This is the bug people saw: the panel flew to top 6px, left 8px, far from the button.
    click('switch');
    reposition();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(panel()).toBeNull();
  });
});

describe('the switch helpers', () => {
  const anchor = document.createElement('button');

  it('keeps the anchor of the button that opened the menu', () => {
    const next = switchPopoverKind<Kind>({ kind: 'model', anchor }, 'cli');
    expect(next?.kind).toBe('cli');
    expect(next?.anchor).toBe(anchor);
  });

  it('does not open a menu that was not open', () => {
    expect(switchPopoverKind<Kind>(null, 'cli')).toBeNull();
  });

  it('a click on the same trigger closes, a click on another one opens on that button', () => {
    const other = document.createElement('button');
    expect(togglePopoverKind<Kind>({ kind: 'model', anchor }, 'model', other)).toBeNull();
    const opened = togglePopoverKind<Kind>({ kind: 'model', anchor }, 'cli', other);
    expect(opened?.kind).toBe('cli');
    expect(opened?.anchor).toBe(other);
  });
});
