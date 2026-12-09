// The on/off switch Settings rows use.
import type { ReactElement } from 'react';

export function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }): ReactElement {
  return (
    <button role="switch" aria-checked={on} aria-label={label} disabled={disabled} className={`st-sw ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>
      <i />
    </button>
  );
}
