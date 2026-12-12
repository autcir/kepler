/*
 * The scope every vendored affectUI component lives in.
 *
 * affectUI picks light or dark from a .dark class or [data-theme="dark"] on an ancestor. The desktop
 * window sets data-theme on <html>, the web build does not, so the scope reads the Command Center's
 * own data-cc-mode and puts the answer on itself. theme.css then paints --aui-* from the --cc-* tokens
 * of the theme in use.
 */
import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import './theme.css';

type Mode = 'dark' | 'light';

const ROOT = '.cc-root[data-cc-mode]';

function commandCenterMode(): Mode {
  if (typeof document === 'undefined') return 'dark';
  const root = document.querySelector<HTMLElement>(ROOT);
  return root?.dataset.ccMode === 'light' ? 'light' : 'dark';
}

/** The Command Center's current mode, kept live when the person switches theme. */
export function useCommandCenterMode(): Mode {
  const [mode, setMode] = useState<Mode>(commandCenterMode);

  useEffect(() => {
    const root = document.querySelector<HTMLElement>(ROOT);
    if (!root) return;
    const observer = new MutationObserver(() => setMode(commandCenterMode()));
    observer.observe(root, { attributes: true, attributeFilter: ['data-cc-mode'] });
    return () => observer.disconnect();
  }, []);

  return mode;
}

interface AffectUiScopeProps {
  children: ReactNode;
  className?: string;
}

export function AffectUiScope({ children, className }: AffectUiScopeProps): ReactElement {
  const mode = useCommandCenterMode();
  return (
    <div className={['aui-scope', className].filter(Boolean).join(' ')} data-theme={mode}>
      {children}
    </div>
  );
}
