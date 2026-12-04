import type { ReactElement } from 'react';
import {
  ArrowLeft,
  Globe2,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Terminal,
} from 'lucide-react';

export interface KeplerTopBarProps {
  leftOpen: boolean;
  rightOpen: boolean;
  terminalOpen: boolean;
  browserOpen: boolean;
  activeView: string;
  centerMode: string;
  title?: string;
  subtitle?: string;
  activeCliLabel: string;
  activePtyCount: number;
  onExpandLeft: () => void;
  onToggleRight: () => void;
  onToggleTerminal: () => void;
  onToggleBrowser: () => void;
  onOpenPalette: () => void;
  onSetCenterMode: (mode: 'agent_thread' | 'editor' | 'workflows' | 'marketplace') => void;
  onNavigateView: (view: string) => void;
  onOpenAgentStudio: () => void;
}

export function KeplerTopBar({
  leftOpen,
  rightOpen,
  terminalOpen,
  browserOpen,
  centerMode,
  title,
  subtitle,
  activePtyCount,
  onExpandLeft,
  onToggleRight,
  onToggleTerminal,
  onToggleBrowser,
  onSetCenterMode,
}: KeplerTopBarProps): ReactElement {
  const isSecondaryView = centerMode !== 'agent_thread';

  return (
    <header className="kp-topbar kp-ag-topbar">
      <div className="kp-topbar-left">
        {!leftOpen && (
          <button
            type="button"
            className="ag-icon-btn"
            onClick={onExpandLeft}
            aria-label="Expand left sidebar"
            title="Show sidebar (Cmd+B)"
          >
            <PanelLeftOpen size={15} />
          </button>
        )}

        {isSecondaryView && (
          <button
            type="button"
            className="kp-ag-back-btn"
            onClick={() => onSetCenterMode('agent_thread')}
            title="Back to Agent Manager"
          >
            <ArrowLeft size={13} />
            <span>Agents</span>
          </button>
        )}

        <div className="kp-ag-topbar-title-wrap">
          <span className="kp-ag-topbar-title">{title || 'Agent Manager'}</span>
          {subtitle && <span className="kp-ag-topbar-sub kp-hide-md">{subtitle}</span>}
        </div>
      </div>

      <div className="kp-topbar-right">
        <button
          type="button"
          className={`ag-icon-btn ${terminalOpen ? 'active' : ''}`}
          onClick={onToggleTerminal}
          aria-label="Toggle agent terminal"
          aria-pressed={terminalOpen}
          title={activePtyCount > 0 ? `Terminal (${activePtyCount} active) · Cmd+J` : 'Terminal (Cmd+J)'}
        >
          <Terminal size={15} />
          {activePtyCount > 0 && <span className="kp-ag-icon-dot" />}
        </button>

        <button
          type="button"
          className={`ag-icon-btn ${browserOpen ? 'active' : ''}`}
          onClick={onToggleBrowser}
          aria-label="Toggle preview browser"
          aria-pressed={browserOpen}
          title="Open Browser Preview"
        >
          <Globe2 size={15} />
        </button>

        <button
          type="button"
          className={`ag-icon-btn ${rightOpen && !browserOpen ? 'active' : ''}`}
          onClick={onToggleRight}
          aria-label={rightOpen ? 'Close side panel' : 'Open side panel'}
          aria-pressed={rightOpen && !browserOpen}
          title="Review, Agents & Brain Panel (Cmd+.)"
        >
          {rightOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
        </button>
      </div>
    </header>
  );
}
