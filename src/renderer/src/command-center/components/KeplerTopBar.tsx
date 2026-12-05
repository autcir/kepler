import type { ReactElement } from 'react';
import {
  ArrowLeft,
  Code2,
  Globe2,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Search,
  Server,
  Terminal,
} from 'lucide-react';

export interface KeplerTopBarProps {
  leftOpen: boolean;
  rightOpen: boolean;
  terminalOpen: boolean;
  browserOpen: boolean;
  diagnosticsOpen?: boolean;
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
  onToggleDiagnostics?: () => void;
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
  diagnosticsOpen = false,
  centerMode,
  title,
  subtitle,
  activePtyCount,
  onExpandLeft,
  onToggleRight,
  onToggleTerminal,
  onToggleBrowser,
  onToggleDiagnostics,
  onOpenPalette,
  onSetCenterMode,
}: KeplerTopBarProps): ReactElement {
  const isSecondaryView = centerMode !== 'agent_thread';

  return (
    <header className="kp-topbar kp-ag-topbar">
      <div className="kp-topbar-left">
        {!leftOpen && (
          <button
            type="button"
            className="ag-icon-btn kp-topbar-btn"
            onClick={onExpandLeft}
            aria-label="Expand left sidebar"
            title="Show sidebar (Cmd+B)"
          >
            <PanelLeftOpen size={16} aria-hidden="true" />
          </button>
        )}

        {isSecondaryView && (
          <button
            type="button"
            className="kp-ag-back-btn kp-topbar-btn"
            onClick={() => onSetCenterMode('agent_thread')}
            title="Back to Agent Manager"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span className="kp-topbar-label-hide-sm">Conversations</span>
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
          className="kp-topbar-search"
          onClick={onOpenPalette}
          aria-label="Open command palette"
          title="Command Palette (Cmd+K)"
        >
          <Search size={14} aria-hidden="true" />
          <span className="kp-topbar-label-hide-sm">Search</span>
          <span className="kp-topbar-kbd kp-topbar-label-hide-sm">Ctrl+K</span>
        </button>

        <button
          type="button"
          className={`ag-icon-btn kp-topbar-btn ${centerMode === 'editor' ? 'active' : ''}`}
          onClick={() => onSetCenterMode(centerMode === 'editor' ? 'agent_thread' : 'editor')}
          aria-label="Toggle workspace code editor"
          aria-pressed={centerMode === 'editor'}
          title="Workspace Files & Code Editor"
        >
          <Code2 size={16} aria-hidden="true" />
        </button>

        {onToggleDiagnostics && (
          <button
            type="button"
            className={`ag-icon-btn kp-topbar-btn ${diagnosticsOpen ? 'active' : ''}`}
            onClick={onToggleDiagnostics}
            aria-label="Toggle Herdr diagnostics and SSH runners"
            aria-pressed={diagnosticsOpen}
            title="Herdr Runtime Diagnostics and SSH Runners"
          >
            <Server size={16} aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          className={`ag-icon-btn kp-topbar-btn ${terminalOpen ? 'active' : ''}`}
          onClick={onToggleTerminal}
          aria-label="Toggle agent terminal"
          aria-pressed={terminalOpen}
          title={activePtyCount > 0 ? `Terminal (${activePtyCount} active) (Cmd+J)` : 'Terminal (Cmd+J)'}
        >
          <Terminal size={16} aria-hidden="true" />
          {activePtyCount > 0 && <span className="kp-ag-icon-dot" aria-hidden="true" />}
        </button>

        <button
          type="button"
          className={`ag-icon-btn kp-topbar-btn ${browserOpen ? 'active' : ''}`}
          onClick={onToggleBrowser}
          aria-label="Toggle preview browser"
          aria-pressed={browserOpen}
          title="Open Browser Preview"
        >
          <Globe2 size={16} aria-hidden="true" />
        </button>

        <button
          type="button"
          className={`ag-icon-btn kp-topbar-btn ${rightOpen && !browserOpen ? 'active' : ''}`}
          onClick={onToggleRight}
          aria-label={rightOpen ? 'Close artifact panel' : 'Open artifact panel'}
          aria-pressed={rightOpen && !browserOpen}
          title="Review, Agents, Brain and Skills Panel (Cmd+.)"
        >
          {rightOpen ? <PanelRightClose size={16} aria-hidden="true" /> : <PanelRightOpen size={16} aria-hidden="true" />}
        </button>
      </div>
    </header>
  );
}
