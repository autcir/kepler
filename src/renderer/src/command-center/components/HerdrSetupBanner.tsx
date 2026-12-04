import { useState, type FormEvent, type ReactElement } from 'react';
import {
  CheckCircle2,
  Copy,
  Cpu,
  Database,
  FolderGit2,
  Link2,
  Plus,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  HerdrCliProfile,
  HerdrMachine,
  HerdrReconcileResult,
  HerdrRuntimeStatus,
  Project,
  Repository,
} from '../../../../shared/commandCenter';
import { api } from '../apiClient';

export interface HerdrSetupBannerProps {
  currentProject: Project | null;
  repositories: Repository[];
  herdrCatalog: HerdrCliProfile[];
  herdrRuntime: HerdrRuntimeStatus | null;
  herdrMachines?: HerdrMachine[];
  canGovern?: boolean;
  storageEngine?: 'sqlite-wal' | 'json-fallback';
  realtimeConnected: boolean;
  geminiConfigured?: boolean;
  vaultKeyMode?: 'persistent' | 'ephemeral';
  mcpStdioPool?: { activeConnections: number; maxConnections: number; entries: Array<{ serverId: string; command: string; toolCount: number; lastUsedAt: string }> };
  forceOpenDiagnostics?: boolean;
  onCloseDiagnostics?: () => void;
  onRefreshAll: () => Promise<void>;
  onToast: (msg: string) => void;
}

const QUICK_SETUP_COMMANDS = [
  { label: 'Install Herdr (Homebrew)', cmd: 'brew install herdrdev/tap/herdr' },
  { label: 'Install Herdr (Cargo)', cmd: 'cargo install herdr' },
  { label: 'Verify Daemon & Panes', cmd: 'herdr agent list --json' },
];

export function HerdrSetupBanner({
  currentProject,
  repositories,
  herdrCatalog,
  herdrRuntime,
  herdrMachines = [],
  canGovern = false,
  storageEngine,
  realtimeConnected,
  geminiConfigured,
  vaultKeyMode,
  mcpStdioPool,
  forceOpenDiagnostics = false,
  onCloseDiagnostics,
  onRefreshAll,
  onToast,
}: HerdrSetupBannerProps): ReactElement | null {
  const [attaching, setAttaching] = useState(false);
  const [showDiag, setShowDiag] = useState(false);
  const [customPath, setCustomPath] = useState('');

  // Reconcile state
  const [reconciling, setReconciling] = useState(false);
  const [lastReconcile, setLastReconcile] = useState<HerdrReconcileResult | null>(null);

  // Remote SSH Machine management state
  const [showAddMachine, setShowAddMachine] = useState(false);
  const [machineLabel, setMachineLabel] = useState('');
  const [machineHost, setMachineHost] = useState('');
  const [machineUser, setMachineUser] = useState('');
  const [machinePort, setMachinePort] = useState('22');
  const [machineBusy, setMachineBusy] = useState(false);

  const attachedRepo = currentProject
    ? repositories.find((r) => r.projectId === currentProject.id && Boolean(r.localPath))
    : repositories.find((r) => Boolean(r.localPath));

  const diagVisible = forceOpenDiagnostics || showDiag;

  if (attachedRepo && !diagVisible) return null;

  const installedCliCount = herdrCatalog.filter((c) => c.binaryInstalledLocally).length;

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

  async function handleReconcile(machineId?: string): Promise<void> {
    setReconciling(true);
    try {
      const res = await api.reconcileHerdrSessions({
        machineId,
        projectId: currentProject?.id,
      });
      setLastReconcile(res.result);
      await onRefreshAll();
      onToast(res.result.detail);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to reconcile Herdr panes');
    } finally {
      setReconciling(false);
    }
  }

  async function handleAddMachine(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!machineLabel.trim() || !machineHost.trim()) return;
    setMachineBusy(true);
    try {
      const portNum = Number(machinePort) || 22;
      const res = await api.addHerdrMachine({
        label: machineLabel.trim(),
        sshHost: machineHost.trim(),
        sshUser: machineUser.trim() || undefined,
        port: portNum,
        registerWithCli: Boolean(herdrRuntime?.installed),
      });
      setMachineLabel('');
      setMachineHost('');
      setMachineUser('');
      setMachinePort('22');
      setShowAddMachine(false);
      await onRefreshAll();
      onToast(`Registered remote Herdr runner "${res.machine.label}" (${res.machine.sshHost}).`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to register remote machine');
    } finally {
      setMachineBusy(false);
    }
  }

  async function handleProbeMachine(machine: HerdrMachine): Promise<void> {
    setMachineBusy(true);
    try {
      const res = await api.probeHerdrMachine(machine.id);
      await onRefreshAll();
      onToast(`${machine.label}: ${res.detail}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Probe failed');
    } finally {
      setMachineBusy(false);
    }
  }

  async function handleDeleteMachine(machine: HerdrMachine): Promise<void> {
    setMachineBusy(true);
    try {
      await api.deleteHerdrMachine(machine.id);
      await onRefreshAll();
      onToast(`Removed remote runner "${machine.label}".`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to remove machine');
    } finally {
      setMachineBusy(false);
    }
  }

  async function handleCopyCommand(cmd: string): Promise<void> {
    try {
      await navigator.clipboard?.writeText(cmd);
      onToast(`Copied: ${cmd}`);
    } catch {
      onToast(cmd);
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
                Herdr &amp; Runtime Diagnostics · <strong className="cc-mono">{attachedRepo.fullName}</strong> ({attachedRepo.defaultBranch})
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
        <div className="kp-ag-diag-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Core Health Strip */}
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
              <strong className="cc-mono">{geminiConfigured ? 'Gemini Live' : 'Model Router'}</strong>
            </div>
            <div className="kp-ag-diag-item">
              <Terminal size={12} style={{ color: herdrRuntime?.socketReachable ? 'var(--cc-ok)' : 'var(--cc-accent)' }} />
              <span>Herdr Fabric</span>
              <strong className="cc-mono">
                {herdrRuntime?.installed
                  ? `${herdrRuntime.version || 'CLI ready'} · ${herdrRuntime.activePanesDiscovered} panes`
                  : `${installedCliCount}/${herdrCatalog.length} CLIs local`}
              </strong>
            </div>
            <div className="kp-ag-diag-item">
              <ShieldCheck size={12} style={{ color: vaultKeyMode === 'persistent' ? 'var(--cc-ok)' : 'var(--cc-warn)' }} />
              <span>Vault Master Key</span>
              <strong className="cc-mono">
                {vaultKeyMode === 'persistent' ? 'Persistent (0o600)' : 'Ephemeral'}
              </strong>
            </div>
            <div className="kp-ag-diag-item">
              <Cpu size={12} style={{ color: (mcpStdioPool?.activeConnections ?? 0) > 0 ? 'var(--cc-ok)' : 'var(--cc-text-3)' }} />
              <span>MCP Stdio Pool</span>
              <strong className="cc-mono">
                {mcpStdioPool ? `${mcpStdioPool.activeConnections}/${mcpStdioPool.maxConnections ?? 8} warm` : '0/8 warm'}
              </strong>
            </div>
          </div>

          {/* Reconcile & Herdr Daemon Controls */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 4, borderTop: '1px solid var(--cc-border)' }}>
            <div style={{ fontSize: 11.5, color: 'var(--cc-text-2)' }}>
              <strong>Herdr Socket &amp; Panes:</strong>{' '}
              <span className="cc-mono" style={{ marginLeft: 4 }}>
                {herdrRuntime?.socketReachable
                  ? `Connected (${herdrRuntime.activePanesDiscovered} active)`
                  : herdrRuntime?.installed
                    ? 'CLI installed (daemon starts on first pane)'
                    : 'Not installed on this host — configure local binary or remote SSH runners'}
              </span>
              {lastReconcile && (
                <span className="cc-mono" style={{ marginLeft: 8, color: 'var(--cc-accent)' }}>
                  · Reconciled: {lastReconcile.reattachedCount} linked, {lastReconcile.adoptedCount} adopted, {lastReconcile.stoppedOrphanCount} closed
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="cc-btn cc-btn-sm"
                disabled={reconciling}
                onClick={() => void handleReconcile()}
              >
                <RefreshCw size={11} />
                <span>{reconciling ? 'Reconciling…' : 'Reconcile Panes'}</span>
              </button>
              {canGovern && (
                <button
                  type="button"
                  className="cc-btn cc-btn-primary cc-btn-sm"
                  onClick={() => setShowAddMachine((v) => !v)}
                >
                  <Plus size={11} />
                  <span>Add SSH Runner</span>
                </button>
              )}
            </div>
          </div>

          {/* Remote SSH Runners (herdr --machine) */}
          {(herdrMachines.length > 0 || showAddMachine) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4, borderTop: '1px solid var(--cc-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 600, color: 'var(--cc-text)' }}>
                <Server size={12} style={{ color: 'var(--cc-accent)' }} />
                <span>Remote Herdr SSH Runners ({herdrMachines.length})</span>
              </div>

              {showAddMachine && canGovern && (
                <form
                  onSubmit={(e) => void handleAddMachine(e)}
                  style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr 0.9fr 72px auto', gap: 6, alignItems: 'center' }}
                >
                  <input
                    aria-label="Remote machine label"
                    className="cc-input cc-mono"
                    placeholder="gpu-runner-1"
                    value={machineLabel}
                    onChange={(e) => setMachineLabel(e.target.value)}
                    required
                  />
                  <input
                    aria-label="Remote SSH host"
                    className="cc-input cc-mono"
                    placeholder="build.internal.example.com"
                    value={machineHost}
                    onChange={(e) => setMachineHost(e.target.value)}
                    required
                  />
                  <input
                    aria-label="Remote SSH user"
                    className="cc-input cc-mono"
                    placeholder="ubuntu (opt)"
                    value={machineUser}
                    onChange={(e) => setMachineUser(e.target.value)}
                  />
                  <input
                    aria-label="Remote SSH port"
                    className="cc-input cc-mono"
                    type="number"
                    min={1}
                    max={65535}
                    value={machinePort}
                    onChange={(e) => setMachinePort(e.target.value)}
                  />
                  <button type="submit" className="cc-btn cc-btn-primary cc-btn-sm" disabled={machineBusy}>
                    {machineBusy ? 'Saving…' : 'Register'}
                  </button>
                </form>
              )}

              {herdrMachines.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {herdrMachines.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '5px 8px',
                        borderRadius: 6,
                        background: 'var(--cc-surface)',
                        border: '1px solid var(--cc-border)',
                        fontSize: 11.5,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <span
                          className={`kp-status-dot ${
                            m.status === 'connected' ? 'ok' : m.status === 'unreachable' ? 'danger' : 'warn'
                          }`}
                        />
                        <strong className="cc-mono">{m.label}</strong>
                        <span className="cc-mono" style={{ color: 'var(--cc-text-3)' }}>
                          {m.sshUser ? `${m.sshUser}@` : ''}
                          {m.sshHost}:{m.port}
                        </span>
                        <span className="cc-mono" style={{ fontSize: 10.5, color: 'var(--cc-text-3)' }}>
                          {m.status}
                          {m.lastError ? ` · ${m.lastError}` : ''}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button
                          type="button"
                          className="cc-btn cc-btn-sm"
                          disabled={machineBusy}
                          onClick={() => void handleProbeMachine(m)}
                        >
                          Probe
                        </button>
                        <button
                          type="button"
                          className="cc-btn cc-btn-sm"
                          disabled={reconciling}
                          onClick={() => void handleReconcile(m.id)}
                        >
                          Sync
                        </button>
                        {canGovern && (
                          <button
                            type="button"
                            className="cc-btn cc-btn-sm"
                            aria-label={`Remove machine ${m.label}`}
                            disabled={machineBusy}
                            onClick={() => void handleDeleteMachine(m)}
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Copyable Herdr Install & Setup Commands when local binary is absent */}
          {!herdrRuntime?.installed && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, paddingTop: 4, borderTop: '1px solid var(--cc-border)' }}>
              {QUICK_SETUP_COMMANDS.map((item) => (
                <button
                  key={item.cmd}
                  type="button"
                  className="cc-btn cc-btn-sm cc-mono"
                  title={item.label}
                  onClick={() => void handleCopyCommand(item.cmd)}
                >
                  <Copy size={10} />
                  <span>{item.cmd}</span>
                </button>
              ))}
            </div>
          )}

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
