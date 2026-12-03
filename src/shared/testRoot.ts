// A React root with no DOM, for tests of hooks that need their effects to run (renderToStaticMarkup runs none).
// The components under test draw nothing; they report what their hooks return.
import { act, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';

const g = globalThis as Record<string, unknown>;
g.IS_REACT_ACT_ENVIRONMENT = true;
const doc: Record<string, unknown> = { nodeType: 9, activeElement: null, addEventListener() {}, removeEventListener() {} };
const container = { nodeType: 1, nodeName: 'DIV', tagName: 'DIV', namespaceURI: 'http://www.w3.org/1999/xhtml', ownerDocument: doc, addEventListener() {}, removeEventListener() {} };
doc.body = container;
g.window ??= { event: undefined, HTMLIFrameElement: class {}, document: doc };
doc.defaultView = g.window;

export async function mount(element: ReactElement): Promise<{ render: (next: ReactElement) => Promise<void>; unmount: () => Promise<void> }> {
  const root = createRoot(container as unknown as Element);
  await act(async () => root.render(element));
  return {
    render: (next) => act(async () => root.render(next)),
    unmount: () => act(async () => root.unmount()),
  };
}

/** Lets pending promises and timers up to `ms` run, and React apply what they set. */
export const settle = (ms = 0): Promise<void> => act(() => new Promise<void>((r) => setTimeout(r, ms)));
