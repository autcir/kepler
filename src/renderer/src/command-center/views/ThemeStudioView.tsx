import { useMemo, useState } from 'react';
import { Check, Palette, Search } from 'lucide-react';
import {
  AUTCIR_THEMES,
  filterThemesByCollection,
  getThemeById,
  type AutCirThemeDefinition,
  type AutCirThemeId,
  type ThemeCollectionFilter,
} from '../themes';

export interface ThemeStudioViewProps {
  activeThemeId: AutCirThemeId;
  onSelectTheme: (themeId: AutCirThemeId) => void;
  embedded?: boolean;
}

const COLLECTION_TABS: Array<{ id: ThemeCollectionFilter; label: string }> = [
  { id: 'all', label: `All (${AUTCIR_THEMES.length})` },
  { id: 'kepler', label: 'Kepler & Antigravity' },
  { id: 'omarchy', label: 'Omarchy IDE' },
  { id: 'editorial', label: 'Editorial' },
];

export function ThemeStudioView({ activeThemeId, onSelectTheme, embedded = false }: ThemeStudioViewProps) {
  const [collection, setCollection] = useState<ThemeCollectionFilter>('all');
  const [query, setQuery] = useState('');

  const activeTheme = getThemeById(activeThemeId);
  const filtered = useMemo(() => filterThemesByCollection(collection, query), [collection, query]);

  return (
    <div className={embedded ? 'ag-theme-studio ag-theme-studio-embedded' : 'ag-theme-studio'}>
      {!embedded && (
        <div className="ag-theme-studio-header">
          <div>
            <div className="ag-theme-studio-eyebrow">
              <Palette size={13} />
              IDE Theme Store
            </div>
            <h1 className="ag-theme-studio-title">Workspace Themes</h1>
            <p className="ag-theme-studio-sub">
              Choose a full IDE color theme across the editor, agent threads, terminal, and sidebars. Applied live with zero reload.
            </p>
          </div>
          <div className="ag-theme-active-summary">
            <span className="ag-theme-active-label">Active theme</span>
            <strong className="ag-theme-active-name">{activeTheme.name}</strong>
            <span className="cc-row-meta" style={{ marginTop: 0 }}>
              {activeTheme.family} · {activeTheme.inspiration}
            </span>
          </div>
        </div>
      )}

      <div className="ag-theme-toolbar">
        <div className="ag-theme-search">
          <Search size={13} />
          <input
            aria-label="Filter IDE themes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search themes (Tokyo Night, Catppuccin, Nord, Gruvbox, Rosé Pine, Dracula)..."
          />
        </div>
        <div className="ag-theme-filter-group" role="tablist" aria-label="Filter themes by collection">
          {COLLECTION_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={collection === tab.id}
              className={`ag-theme-filter-btn ${collection === tab.id ? 'active' : ''}`}
              onClick={() => setCollection(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Active Theme Token Strip */}
      <div className="ag-theme-token-strip" aria-label="Active theme semantic tokens">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <strong style={{ fontSize: 12.5 }}>{activeTheme.name}</strong>
          <span className="cc-row-meta" style={{ marginTop: 0 }}>
            {activeTheme.family} · {activeTheme.inspiration}
          </span>
        </div>
        <div className="ag-theme-token-swatches">
          {(
            [
              ['Canvas', activeTheme.palette.bg],
              ['Surface', activeTheme.palette.surface],
              ['Accent', activeTheme.palette.accent],
              ['Success', activeTheme.palette.ok],
              ['Warning', activeTheme.palette.warn],
              ['Danger', activeTheme.palette.danger],
              ['Terminal', activeTheme.palette.terminalBg],
            ] as const
          ).map(([label, hex]) => (
            <div key={label} className="ag-theme-token-chip" title={`${label}: ${hex}`}>
              <span className="ag-theme-swatch-dot" style={{ background: hex }} />
              <span>{label}</span>
              <code className="cc-mono">{hex}</code>
            </div>
          ))}
        </div>
      </div>

      {/* Live Theme Gallery */}
      <div className="ag-theme-grid">
        {filtered.map((theme) => (
          <ThemeCard
            key={theme.id}
            theme={theme}
            active={theme.id === activeThemeId}
            onSelect={() => onSelectTheme(theme.id)}
          />
        ))}
        {filtered.length === 0 && (
          <div className="ag-inspector-block" style={{ gridColumn: '1 / -1' }}>
            No IDE themes match &ldquo;{query}&rdquo;. Clear the search filter to browse all {AUTCIR_THEMES.length} themes.
          </div>
        )}
      </div>
    </div>
  );
}

function ThemeCard({
  theme,
  active,
  onSelect,
}: {
  theme: AutCirThemeDefinition;
  active: boolean;
  onSelect: () => void;
}) {
  const { palette } = theme;
  return (
    <button
      type="button"
      className={`ag-theme-card ${active ? 'active' : ''}`}
      onClick={onSelect}
      aria-pressed={active}
    >
      {/* Mini Live IDE Shell Preview */}
      <div
        className="ag-theme-preview"
        style={{
          background: palette.bg,
          borderColor: active ? palette.accent : 'var(--cc-border)',
        }}
      >
        <div className="ag-theme-preview-rail" style={{ background: palette.surface }}>
          <span className="ag-theme-preview-bar" style={{ background: palette.accent, width: '72%' }} />
          <span className="ag-theme-preview-bar" style={{ background: palette.text, opacity: 0.25, width: '58%' }} />
          <span className="ag-theme-preview-bar" style={{ background: palette.text, opacity: 0.18, width: '80%' }} />
          <span className="ag-theme-preview-bar" style={{ background: palette.text, opacity: 0.14, width: '48%' }} />
        </div>
        <div className="ag-theme-preview-canvas">
          <div className="ag-theme-preview-bubble" style={{ background: palette.surface2 }}>
            <span className="ag-theme-preview-bar" style={{ background: palette.text, opacity: 0.85, width: '68%' }} />
            <span className="ag-theme-preview-bar" style={{ background: palette.text, opacity: 0.35, width: '46%' }} />
          </div>
          <div className="ag-theme-preview-dots">
            <span style={{ background: palette.accent }} />
            <span style={{ background: palette.ok }} />
            <span style={{ background: palette.warn }} />
            <span style={{ background: palette.danger }} />
          </div>
          <div className="ag-theme-preview-term" style={{ background: palette.terminalBg }}>
            <span className="ag-theme-preview-bar" style={{ background: palette.ok, width: '42%' }} />
            <span className="ag-theme-preview-bar" style={{ background: palette.text, opacity: 0.45, width: '64%' }} />
          </div>
        </div>
      </div>

      <div className="ag-theme-card-body">
        <div className="ag-theme-card-head">
          <div style={{ minWidth: 0, textAlign: 'left' }}>
            <div className="ag-theme-card-name">{theme.name}</div>
            <div className="ag-theme-card-meta">
              {theme.family} · {theme.inspiration}
            </div>
          </div>
          {active ? (
            <span
              className="cc-mono"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                fontWeight: 600,
                color: 'var(--cc-accent)',
                flexShrink: 0,
              }}
            >
              <Check size={12} />
              Active
            </span>
          ) : (
            <span className="cc-mono" style={{ fontSize: 11, color: 'var(--cc-text-3)', flexShrink: 0 }}>
              Apply
            </span>
          )}
        </div>
        <p className="ag-theme-card-tagline">{theme.tagline}</p>
      </div>
    </button>
  );
}
