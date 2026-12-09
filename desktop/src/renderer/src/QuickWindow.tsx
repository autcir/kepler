// The global quick add window: the compact quick add floating over whatever app is in front.
import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { QuickAdd } from './layers/QuickAdd';
import { bridge } from './platform';

export function QuickWindow(): ReactElement {
  const [n, setN] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  // A fresh quick add each time the window opens: reset it whenever it's hidden (Esc, blur,
  // or after creating a task), so it's already empty the next time it shows.
  useEffect(() => bridge.onHidden(() => setN((x) => x + 1)), []);
  useLayoutEffect(() => {
    const el = root.current?.querySelector('.qa');
    if (!el) return;
    const ro = new ResizeObserver(() => bridge.resizeWindow(Math.ceil(el.getBoundingClientRect().height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [n]);
  return (
    <div className="quickwin" ref={root} onPointerDown={(e) => e.target === e.currentTarget && bridge.hideWindow()}>
      <QuickAdd key={n} compact onClose={() => bridge.hideWindow()} />
    </div>
  );
}
