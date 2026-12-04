import { useState, type ReactElement } from 'react';
import {
  CheckCircle2,
  Database,
  FolderGit2,
  Link2,
  Radio,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import type { HerdrCliProfile, HerdrRuntimeStatus, Project, Repository } from '../../../../shared/commandCenter';
import { api } from '../apiClient';

export interface HerdrSetupBannerProps {
  currentProject: Project | null;
  repositories: Repository[];
  herdrCatalog: HerdrCliProfile[];
  herdrRuntime: HerdrRuntimeStatus | null;
  storageEngine?: 'sqlite-wal' | 'json-fallback';
  realtimeConnected: boolean;
  geminiConfigured?: boolean;
  forceOpenDiagnostics?: boolean;
  onCloseDiagnostics?: () => void;
  onRefreshAll: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function HerdrSetupBanner({
  currentProject,
  repositories,
  herdrCatalog,
  herdrRuntime,
  storageEngine,
  realtimeConnected,
  geminiConfigured,
  forceOpenDiagnostics = false,
  onCloseDiagnostics,
  onRefreshAll,
  onToast,
}: HerdrSetupBannerProps): ReactElement | null {
  const [attaching, setAttaching] = useState(false);
  const [showDiag, setShowDiag] = useState(false);
  const [customPath, setCustomPath] = useState('');

  const attachedRepo = currentProject
    ? repositories.find((r) => r.projectId === currentProject.id && Boolean(r.localPath))
    : repositories.find((r) => Boolean(r.localPath));

  const diagVisible = forceOpenDiagnostics || showDiag;

  // AAA Antigravity polish: stay completely invisible once a workspace repo is ready,
  // unless the user explicitly toggles Runtime Diagnostics from the IDE status bar.
  if (attachedRepo && !diagVisible) return null;

  async function handleAttach(pathOverride?: string): Promise<void> {
    if (!currentProject) {
      onToast('Create or select a workspace project first.');
      return;
    }
    setAttaching(true);
    try {
      const res = await api.attachCurrentWorkspace(currentProject.id, pathOverride?.trim() || undefined);
      await onRefreshAll();
      setCustomPath('');
      onToast(`Attached local checkout ${res.repository.fullName} (${res.repository.defaultBranch}) to ${currentProject.name}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to attach local workspace');
    } finally {
      setAttaching(false);
    }
  }

  return (
    <div className="kp-ag-readiness">
      <div className="kp-ag-readiness-bar">
        <div className="kp-ag-readiness-left">
          {attachedRepo ? (
            <>
              <CheckCircle2 size={13} style={{ color: 'var(--cc-ok)', flexShrink: 0 }} />
              <span className="kp-ag-truncate">
                Runtime Diagnostics · <strong className="cc-mono">{attachedRepo.fullName}</strong> ({attachedRepo.defaultBranch})
              </span>
            </>
          ) : (
            <>
              <FolderGit2 size={13} style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />
              <span className="kp-ag-truncate">
                Attach a local repository checkout to unlock live code tools, Herdr CLI execution &amp; Git diffs
              </span>
            </>
          )}
        </div>

        <div className="kp-ag-readiness-right">
          {!attachedRepo && currentProject && (
            <button
              type="button"
              className="kp-ag-install-btn"
              disabled={attaching}
              onClick={() => void handleAttach()}
            >
              <Link2 size={11} />
              <span>{attaching ? 'Attaching…' : 'Attach Local Workspace'}</span>
            </button>
          )}
          {!forceOpenDiagnostics && (
            <button
              type="button"
              className="kp-ag-text-link"
              onClick={() => setShowDiag((v) => !v)}
            >
              {showDiag ? 'Hide Diagnostics' : 'Diagnostics'}
            </button>
          )}
          {diagVisible && (
            <button
              type="button"
              className="kp-ag-head-icon"
              aria-label="Close runtime diagnostics"
              onClick={() => {
                setShowDiag(false);
                onCloseDiagnostics?.();
              }}
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {diagVisible && (
        <div className="kp-ag-diag-panel">
          <div className="kp-ag-diag-grid">
            <div className="kp-ag-diag-item">
              <Database size={12} style={{ color: 'var(--cc-ok)' }} />
              <span>Database</span>
              <strong className="cc-mono">{storageEngine === 'sqlite-wal' ? 'SQLite WAL' : 'Synced Store'}</strong>
            </div>
            <div className="kp-ag-diag-item">
              <Radio size={12} style={{ color: realtimeConnected ? 'var(--cc-ok)' : 'var(--cc-accent)' }} />
              <span>Real-Time SSE</span>
              <strong className="cc-mono">{realtimeConnected ? 'Live stream' : 'Reconnecting'}</strong>
            </div>
            <div className="kp-ag-diag-item">
              <Sparkles size={12} style={{ color: geminiConfigured ? 'var(--cc-ok)' : 'var(--kp-blue-bright)' }} />
              <span>Central Brain LLM</span>
              <strong className="cc-mono">{geminiConfigured ? 'Gemini 4 Live' : 'Model Router'}</strong>
            </div>
            <div className="kp-ag-diag-item">
              <Terminal size={12} style={{ color: herdrRuntime?.socketReachable ? 'var(--cc-ok)' : 'var(--cc-accent)' }} />
              <span>Herdr Daemon</span>
              <strong className="cc-mono">
                {herdrRuntime?.socketReachable ? 'Daemon live' : `${herdrCatalog.length} CLI adapters`}
              </strong>
            </div>
          </div>

          {currentProject && (
            <form
              className="kp-ag-diag-attach-form"
              onSubmit={(e) => {
                e.preventDefault();
                void handleAttach(customPath);
              }}
            >
              <input
                className="cc-input cc-mono"
                placeholder="Attach another local repo path (leave blank for current workspace)"
                value={customPath}
                onChange={(e) => setCustomPath(e.target.value)}
              />
              <button type="submit" className="kp-ag-install-btn" disabled={attaching}>
                {attaching ? 'Attaching…' : 'Attach Path'}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
