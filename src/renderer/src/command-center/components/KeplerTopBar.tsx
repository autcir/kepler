import type { ReactElement } from 'react';
import {
  ArrowLeft,
  Code2,
  Globe2,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Puzzle,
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
  pluginsCount?: number;
  onExpandLeft: () => void;
  onToggleRight: () => void;
  onToggleTerminal: () => void;
  onToggleBrowser: () => void;
  onToggleDiagnostics?: () => void;
  onOpenPalette: () => void;
  onOpenPlugins?: () => void;
  onSetCenterMode: (mode: 'agent_thread' | 'editor' | 'workflows') => void;
  onNavigateView: (view: string, tab?: string) => void;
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
  pluginsCount = 0,
  onExpandLeft,
  onToggleRight,
  onToggleTerminal,
  onToggleBrowser,
  onToggleDiagnostics,
  onOpenPalette,
  onOpenPlugins,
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
            title="Show sidebar (Ctrl+B)"
          >
            <PanelLeftOpen size={16} aria-hidden="true" />
          </button>
        )}

        {isSecondaryView && (
          <button
            type="button"
            className="kp-ag-back-btn kp-topbar-btn"
            onClick={() => onSetCenterMode('agent_thread')}
            title="Back to Conversations"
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
          aria-label="Search commands, projects, and conversations"
          title="Search / Command Palette (Ctrl+K)"
        >
          <Search size={14} aria-hidden="true" />
          <span className="kp-topbar-label-hide-sm">Search</span>
          <span className="kp-topbar-kbd kp-topbar-label-hide-sm">Ctrl+K</span>
        </button>

        {onOpenPlugins && (
          <button
            type="button"
            className="ag-icon-btn kp-topbar-btn"
            onClick={onOpenPlugins}
            aria-label="Open Plugins and Customizations"
            title={`Plugins, MCP Servers and Skills (${pluginsCount})`}
          >
            <Puzzle size={16} aria-hidden="true" />
          </button>
        )}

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
            aria-label="Toggle runtime diagnostics and hosts"
            aria-pressed={diagnosticsOpen}
            title="Execution Hosts & Runtime Diagnostics"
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
          title={activePtyCount > 0 ? `Terminal (${activePtyCount} active) (Ctrl+J)` : 'Terminal (Ctrl+J)'}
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
          aria-label={rightOpen ? 'Close Overview panel' : 'Open Overview panel'}
          aria-pressed={rightOpen && !browserOpen}
          title="Overview, Subagents, Review & Plugins (Ctrl+.)"
        >
          {rightOpen ? <PanelRightClose size={16} aria-hidden="true" /> : <PanelRightOpen size={16} aria-hidden="true" />}
        </button>
      </div>
    </header>
  );
}
