import type { ReactElement } from 'react';
import { Activity, Bot, Layers, LayoutGrid, Play, Plus, Radio, Send, Square, Terminal } from 'lucide-react';
import type {
  Agent,
  AgentRun,
  EngineeringVertical,
  MemoryEntry,
  ModelRoute,
  OrchestrationPlan,
  Project,
  Repository,
  Task,
} from '../../../../shared/commandCenter';
import { humanStatus, toneForStatus } from '../agentManagerHelpers';
import { EmptyStateCard, StepStateBadge } from '../components/UiStates';
import type { MissionRuntimeBridge } from '../missionRuntimeTypes';
import { AgentsRunsView } from './AgentsRunsView';
import { VerticalsView } from './VerticalsView';

export type AgentsHubTab = 'agents' | 'verticals' | 'runs' | 'herdr' | 'grid';

interface AgentsHubViewProps {
  activeTab: AgentsHubTab;
  onTabChange: (tab: AgentsHubTab) => void;
  agents: Agent[];
  runs: AgentRun[];
  verticals: EngineeringVertical[];
  plans: OrchestrationPlan[];
  memoryEntries: MemoryEntry[];
  projects: Project[];
  repositories: Repository[];
  tasks: Task[];
  modelRoutes: ModelRoute[];
  runtime: MissionRuntimeBridge;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function AgentsHubView({
  activeTab,
  onTabChange,
  agents,
  runs,
  verticals,
  plans,
  memoryEntries,
  projects,
  repositories,
  tasks,
  modelRoutes,
  runtime,
  onRefresh,
  onToast,
}: AgentsHubViewProps): ReactElement {
  const effectiveAgents = agents.length > 0 ? agents : runtime.herdrAgents;
  const activeRunCount = runs.filter(
    (r) => r.status === 'running' || r.status === 'queued' || r.status === 'awaiting_approval',
  ).length;
  const installedCliCount = runtime.herdrCatalog.filter((c) => c.binaryInstalledLocally).length;

  return (
    <div className="kp-view-page">
      <header className="kp-view-header">
        <div>
          <h1 className="kp-view-title">Agents &amp; Execution Fabric</h1>
          <p className="kp-view-subtitle">
            Autonomous agent registry, specialist engineering verticals, run supervision, Herdr 13-CLI routing, and parallel terminals.
          </p>
        </div>
        <div className="kp-view-actions">
          {runtime.canManage && (
            <button
              type="button"
              className="cc-btn cc-btn-primary cc-btn-sm"
              disabled={runtime.busy}
              onClick={() => {
                onTabChange('grid');
                void runtime.onSpawnParallelSquad();
              }}
            >
              <Play size={13} aria-hidden="true" />
              <span>Spawn 3-Agent Squad</span>
            </button>
          )}
        </div>
      </header>

      <div className="kp-hub-tabs" role="tablist" aria-label="Agents sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'agents'}
          className={`kp-hub-tab ${activeTab === 'agents' ? 'active' : ''}`}
          onClick={() => onTabChange('agents')}
        >
          <Bot size={14} aria-hidden="true" />
          <span>Agents</span>
          <span className="kp-hub-tab-count cc-num">{effectiveAgents.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'verticals'}
          className={`kp-hub-tab ${activeTab === 'verticals' ? 'active' : ''}`}
          onClick={() => onTabChange('verticals')}
        >
          <Layers size={14} aria-hidden="true" />
          <span>Verticals</span>
          <span className="kp-hub-tab-count cc-num">{verticals.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'runs'}
          className={`kp-hub-tab ${activeTab === 'runs' ? 'active' : ''}`}
          onClick={() => onTabChange('runs')}
        >
          <Activity size={14} aria-hidden="true" />
          <span>Runs</span>
          <span className="kp-hub-tab-count cc-num">{activeRunCount || runs.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'herdr'}
          className={`kp-hub-tab ${activeTab === 'herdr' ? 'active' : ''}`}
          onClick={() => onTabChange('herdr')}
        >
          <Terminal size={14} aria-hidden="true" />
          <span>Herdr CLIs</span>
          <span className="kp-hub-tab-count cc-num">
            {installedCliCount}/{runtime.herdrCatalog.length}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'grid'}
          className={`kp-hub-tab ${activeTab === 'grid' ? 'active' : ''}`}
          onClick={() => onTabChange('grid')}
        >
          <LayoutGrid size={14} aria-hidden="true" />
          <span>Parallel Grid</span>
          <span className="kp-hub-tab-count cc-num">{runtime.activePtyCount}</span>
        </button>
      </div>

      {activeTab === 'agents' && (
        <AgentsRunsView
          mode="agents"
          hideHeader
          agents={effectiveAgents}
          runs={runs}
          projects={projects}
          repositories={repositories}
          tasks={tasks}
          verticals={verticals}
          onRefresh={onRefresh}
          onToast={onToast}
        />
      )}

      {activeTab === 'verticals' && (
        <VerticalsView
          hideHeader
          verticals={verticals}
          agents={effectiveAgents}
          tasks={tasks}
          plans={plans}
          memoryEntries={memoryEntries}
          repositories={repositories}
          modelRoutes={modelRoutes}
          onRefresh={onRefresh}
          onToast={onToast}
        />
      )}

      {activeTab === 'runs' && (
        <AgentsRunsView
          mode="runs"
          hideHeader
          agents={effectiveAgents}
          runs={runs}
          projects={projects}
          repositories={repositories}
          tasks={tasks}
          verticals={verticals}
          onRefresh={onRefresh}
          onToast={onToast}
        />
      )}

      {activeTab === 'herdr' && (
        <div className="cc-stack-md">
          {runtime.herdrRuntime && (
            <section className="cc-panel">
              <div className="cc-panel-head">
                <div>
                  <h2 className="cc-panel-title">Herdr Multi-CLI Execution Fabric</h2>
                  <span className="cc-panel-sub">
                    13 coding CLI runtimes cleanly decoupled from Central Brain, Governor, and EROS Policy Engine
                  </span>
                </div>
                <StepStateBadge
                  status={runtime.herdrRuntime.installed ? 'verified' : 'waiting_machine'}
                  detail={
                    runtime.herdrRuntime.installed
                      ? `Installed (${runtime.herdrRuntime.version || 'socket'})`
                      : 'Herdr binary not installed on host'
                  }
                />
              </div>
              <div className="cc-panel-body cc-stack-sm">
                <div style={{ fontSize: 13, color: 'var(--cc-text-2)' }}>{runtime.herdrRuntime.detail}</div>
                <div style={{ fontSize: 13, color: 'var(--cc-text-2)' }}>
                  {runtime.herdrRuntime.persistenceSemantics}
                </div>
                {runtime.herdrRuntime.remediationHint && (
                  <div className="cc-row-meta">Setup: {runtime.herdrRuntime.remediationHint}</div>
                )}
              </div>
            </section>
          )}

          <section className="cc-panel">
            <div className="cc-panel-head" style={{ flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h2 className="cc-panel-title">Brain Plan to Multi-CLI Router</h2>
                <span className="cc-panel-sub">
                  Routes each vertical step to its assigned Herdr CLI engine in parallel
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  aria-label="Select Brain plan to route to Herdr CLIs"
                  className="cc-select"
                  style={{ maxWidth: 240 }}
                  value={runtime.selectedPlanIdForRoute}
                  onChange={(e) => runtime.setSelectedPlanIdForRoute(e.target.value)}
                >
                  {plans.length === 0 ? (
                    <option value="">No Brain plans yet</option>
                  ) : (
                    plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.id} · {p.objective.slice(0, 36)}
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  className="cc-btn cc-btn-sm"
                  disabled={runtime.busy || !runtime.selectedPlanIdForRoute}
                  onClick={() => void runtime.onRoutePlanToHerdr(runtime.selectedPlanIdForRoute, false)}
                >
                  Preview Routing
                </button>
                <button
                  type="button"
                  className="cc-btn cc-btn-primary cc-btn-sm"
                  disabled={runtime.busy || !runtime.selectedPlanIdForRoute || !runtime.canManage}
                  onClick={() => void runtime.onRoutePlanToHerdr(runtime.selectedPlanIdForRoute, true)}
                >
                  <Play size={12} aria-hidden="true" />
                  <span>Spawn Parallel Panes</span>
                </button>
              </div>
            </div>
            {runtime.planRoutingPreview.length > 0 && (
              <div className="cc-row-list">
                {runtime.planRoutingPreview.map((r) => (
                  <div key={r.stepId} className="cc-row-item">
                    <div>
                      <div className="cc-row-title">
                        <strong>{r.verticalId}</strong> → <code className="cc-mono">{r.recommendedCliName}</code>
                      </div>
                      <div className="cc-row-meta">
                        {r.stepTitle} — {r.rationale}
                      </div>
                    </div>
                    <StepStateBadge
                      status={r.supportTier === 'full_session_resume' ? 'verified' : 'waiting_machine'}
                      detail={r.supportTier === 'full_session_resume' ? 'Session Resume' : 'Terminal State'}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="ag-parallel-grid">
            {runtime.herdrCatalog.map((cli) => {
              const isRegistered = runtime.herdrAgents.some((a) => a.model === cli.id);
              return (
                <div key={cli.id} className="cc-panel">
                  <div className="cc-panel-body cc-stack-sm">
                    <div className="ag-inspector-row">
                      <strong style={{ fontSize: 13 }}>{cli.name}</strong>
                      <StepStateBadge
                        status={cli.supportsSessionResume ? 'verified' : 'waiting_machine'}
                        detail={cli.supportsSessionResume ? 'Session Resume' : 'Terminal State'}
                      />
                    </div>
                    <div className="cc-row-meta">
                      Binary <code className="cc-mono">{cli.binary}</code> ·{' '}
                      {cli.binaryInstalledLocally ? `Detected (${cli.localVersion || 'ok'})` : 'Not in PATH'}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--cc-text-2)' }}>{cli.notes}</div>
                    <div className="ag-inspector-row" style={{ marginTop: 'auto', paddingTop: 6 }}>
                      <span className="cc-row-meta cc-mono">{cli.recommendedVerticalIds.slice(0, 2).join(', ')}</span>
                      <button
                        type="button"
                        className="cc-btn cc-btn-sm"
                        disabled={runtime.busy || !runtime.canManage}
                        onClick={() => void runtime.onRegisterHerdrCli(cli.id)}
                      >
                        {isRegistered ? 'Registered' : 'Register Agent'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'grid' && (
        <div className="cc-stack-md">
          {runtime.canManage && (
            <section className="cc-panel">
              <div className="cc-panel-head">
                <div>
                  <h2 className="cc-panel-title">Parallel Multi-Agent Grid</h2>
                  <span className="cc-panel-sub">
                    Concurrent specialist vertical agents running in persistent Herdr CLI terminals
                  </span>
                </div>
                {runtime.activePtyCount > 0 && (
                  <button
                    type="button"
                    className="cc-btn cc-btn-danger cc-btn-sm"
                    disabled={runtime.busy}
                    onClick={() => void runtime.onStopAllPanes()}
                  >
                    <Square size={11} aria-hidden="true" />
                    <span className="cc-num">Stop All ({runtime.activePtyCount})</span>
                  </button>
                )}
              </div>
              <div className="cc-panel-body cc-stack-sm">
                <form className="ag-grid-form" onSubmit={(e) => void runtime.onSpawnCustomGridPane(e)}>
                  <select
                    aria-label="Vertical for new parallel pane"
                    className="ag-inline-select"
                    value={runtime.gridVerticalId}
                    onChange={(e) => {
                      runtime.setGridVerticalId(e.target.value);
                      const bound = runtime.verticalCliBindings[e.target.value];
                      if (bound) runtime.setGridCliId(bound);
                    }}
                  >
                    {verticals.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.code} · {v.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Herdr CLI for new parallel pane"
                    className="ag-inline-select cc-mono"
                    value={runtime.gridCliId}
                    onChange={(e) => runtime.setGridCliId(e.target.value)}
                  >
                    {runtime.herdrCatalog.map((cli) => (
                      <option key={cli.id} value={cli.id}>
                        {cli.name}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="Initial prompt for new agent pane"
                    className="cc-input"
                    style={{ flex: 1, minWidth: 180, fontSize: 12 }}
                    placeholder="Optional initial prompt for this specialist pane..."
                    value={runtime.gridPrompt}
                    onChange={(e) => runtime.setGridPrompt(e.target.value)}
                  />
                  <button type="submit" className="cc-btn cc-btn-sm" disabled={runtime.busy}>
                    <Plus size={12} aria-hidden="true" />
                    <span>Launch Pane</span>
                  </button>
                </form>

                {runtime.activePtyCount > 0 && (
                  <form className="ag-grid-form" onSubmit={(e) => void runtime.onBroadcastAllPanes(e)}>
                    <span className="ag-mission-sub cc-num" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                      <Radio size={12} aria-hidden="true" style={{ color: 'var(--cc-accent)' }} />
                      Broadcast ({runtime.activePtyCount})
                    </span>
                    <input
                      aria-label="Broadcast prompt to all active Herdr panes"
                      className="cc-input"
                      style={{ flex: 1, fontSize: 12 }}
                      placeholder="Send a coordinated instruction to all active agent panes..."
                      value={runtime.broadcastText}
                      onChange={(e) => runtime.setBroadcastText(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="cc-btn cc-btn-primary cc-btn-sm"
                      disabled={runtime.busy || !runtime.broadcastText.trim()}
                    >
                      <Send size={11} aria-hidden="true" />
                      <span>Broadcast</span>
                    </button>
                  </form>
                )}
              </div>
            </section>
          )}

          {runtime.herdrSessions.length === 0 ? (
            <EmptyStateCard
              icon={<LayoutGrid size={18} />}
              title="No parallel CLI agents running yet"
              description="Spawn the 3-Agent Squad or launch a custom specialist pane above to run multiple Herdr CLIs side-by-side."
              actionLabel={runtime.canManage ? 'Spawn 3-Agent Squad' : undefined}
              onAction={runtime.canManage ? () => void runtime.onSpawnParallelSquad() : undefined}
            />
          ) : (
            <div className="ag-parallel-grid">
              {runtime.herdrSessions.map((sess) => {
                const v = verticals.find((item) => item.id === sess.verticalId);
                const tail = sess.terminalBuffer.slice(-5);
                return (
                  <div key={sess.id} className="ag-agent-tile">
                    <div className="ag-agent-tile-head">
                      <div style={{ minWidth: 0 }}>
                        <div className="ag-mission-title">
                          {v ? `${v.code} · ${v.name}` : sess.verticalId || 'Vertical Agent'}
                        </div>
                        <div className="ag-mission-sub cc-mono">
                          {sess.cliName} · {sess.paneId}
                        </div>
                      </div>
                      <span className={`ag-status ${toneForStatus(sess.state)}`}>
                        {humanStatus(sess.state)}
                      </span>
                    </div>

                    <div className="ag-agent-tile-term">
                      {tail.map((line, idx) => (
                        <div key={idx} className={`cc-herdr-line-${line.stream}`}>
                          {line.text}
                        </div>
                      ))}
                    </div>

                    {runtime.canManage && sess.state !== 'stopped' && (
                      <form
                        className="ag-tile-input-row"
                        onSubmit={(e) => void runtime.onSendTilePrompt(e, sess)}
                      >
                        <input
                          aria-label={`Send command to ${sess.paneId}`}
                          className="ag-tile-input"
                          placeholder={`Steer ${sess.cliName}...`}
                          value={runtime.tileInputs[sess.id] || ''}
                          onChange={(e) =>
                            runtime.setTileInputs((prev) => ({ ...prev, [sess.id]: e.target.value }))
                          }
                        />
                        <button
                          type="submit"
                          className="cc-btn cc-btn-sm"
                          disabled={runtime.busy || !(runtime.tileInputs[sess.id] || '').trim()}
                          aria-label={`Dispatch to ${sess.paneId}`}
                        >
                          <Send size={10} aria-hidden="true" />
                        </button>
                      </form>
                    )}

                    <div className="ag-agent-tile-foot">
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="cc-btn cc-btn-sm"
                          onClick={() => runtime.onFocusGridSession(sess)}
                        >
                          Focus
                        </button>
                        <button
                          type="button"
                          className="cc-btn cc-btn-sm"
                          disabled={runtime.busy}
                          onClick={() => void runtime.onCollectEvidence(sess)}
                        >
                          Evidence
                        </button>
                      </div>
                      <button
                        type="button"
                        className="cc-btn cc-btn-sm"
                        disabled={runtime.busy || sess.state === 'stopped'}
                        onClick={() => void runtime.onStopSession(sess.id)}
                      >
                        <Square size={10} aria-hidden="true" />
                        <span>Stop</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
