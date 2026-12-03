// Segmented tabs that switch a page between its views (Inbox: Primary, Later, Archived; Agents: Active, Archived), in the page header beside its title.
import type { ReactElement } from 'react';
import './ViewTabs.css';

/** One view: `count`, when above 0, shows quietly after the label. */
export interface ViewTab<T extends string> { id: T; label: string; count?: number }

export function ViewTabs<T extends string>({ tabs, value, onChange, label }: { tabs: readonly ViewTab<T>[]; value: T; onChange: (id: T) => void; label: string }): ReactElement {
  return (
    <div className="view-tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} className={value === t.id ? 'on' : ''} onClick={() => onChange(t.id)}>
          {t.label}
          {t.count ? <span className="view-tab-n">{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}
