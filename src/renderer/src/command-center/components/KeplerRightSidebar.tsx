import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactElement, type ReactNode } from 'react';
import {
  Activity,
  Bot,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FolderGit2,
  GitBranch,
  Layers,
  LayoutGrid,
  Maximize2,
  MessageSquare,
  Minimize2,
  PanelRightClose,
  Play,
  Plug,
  Plus,
  Puzzle,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  Store,
  Terminal,
  Trash2,
  Wrench,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  Agent,
  AgentSkill,
  CapabilityActivationSnapshot,
  CapabilityRegistryEntry,
  EngineeringVertical,
  HerdrCliProfile,
  HerdrControlKey,
  HerdrMachine,
  HerdrRuntimeStatus,
  HerdrSession,
  IntegrationPublic,
  ModelRoute,
  Task,
  TaskStatus,
} from '../../../../shared/commandCenter';
import type { InstalledMcpServer, InstalledPlugin } from '../../../../shared/storeCatalog';
import type { McpRegistryEntry } from '../../../../shared/workspaceTools';
import { humanStatus } from '../agentManagerHelpers';
import { api, type ClientGitWorktree } from '../apiClient';
import { CURATED_KEPLER_SKILLS, filterSkillCatalog, type CuratedSkillBlueprint } from '../skillCatalog';
import type { AdaptiveRightContext, RightSidebarTab } from '../workspaceLayout';
import type { AgentStudioMode } from './AgentVerticalizerModal';

export interface KeplerRightSidebarProps {
  open: boolean;
  width: number;
  activeTab: RightSidebarTab;
  centerMode: string;
  browserOpen: boolean;
  workflowsOpened: boolean;
  context: AdaptiveRightContext;
  verticals: EngineeringVertical[];
  verticalCliBindings: Record<string, string>;
  herdrRuntime: HerdrRuntimeStatus | null;
  herdrCatalog: HerdrCliProfile[];
  herdrMachines?: HerdrMachine[];
  integrations: IntegrationPublic[];
  latestCapabilities: CapabilityActivationSnapshot | null;
  skills: AgentSkill[];
  capabilities: CapabilityRegistryEntry[];
  modelRoutes: ModelRoute[];
  storePlugins?: InstalledPlugin[];
  storeMcpServers?: InstalledMcpServer[];
  selectedVerticalId: string;
  busy: boolean;
  canApprove: boolean;
  canManage: boolean;
  canGovern: boolean;
  inspectorContent: ReactNode;
  browserContent: ReactNode;
  setWorkflowPropertiesHost: (el: HTMLDivElement | null) => void;
  onChangeTab: (tab: RightSidebarTab) => void;
  onClose: () => void;
  onFocusSession: (session: HerdrSession) => void;
  onCaptureSession: (sessionId: string) => void;
  onCollectEvidence: (session: HerdrSession) => void;
  onStopSession: (sessionId: string) => void;
  onAuthorizeWorkflow: (workflowId: string, decision: 'approved' | 'rejected') => void;
  onOpenBrain: (projectId?: string, sessionId?: string) => void;
  onOpenEditor: (repoPath?: string) => void;
  onOpenTerminal: () => void;
  onOpenBrowser?: () => void;
  onOpenMarket: () => void;
  onTogglePlugin?: (plugin: InstalledPlugin) => Promise<void>;
  onToggleMcpServer?: (server: InstalledMcpServer) => Promise<void>;
  onProbeMcpServer?: (server: InstalledMcpServer) => Promise<void>;
  onOpenParallelGrid?: () => void;
  onSpawnSquad?: () => void;
  onQuickLaunchAgent?: (agent: Agent) => void;
  onOpenAgentStudio: (mode: AgentStudioMode) => void;
  onNavigateView: (view: string) => void;
  onProbeCapabilities: () => void;
  onRefreshAll: () => Promise<void>;
  onRefreshHerdrAndGovernor: () => Promise<void>;
  onToast: (msg: string) => void;
}

type MarketSubTab = 'skills' | 'tools' | 'mcp';

export function KeplerRightSidebar({
  open,
  width,
  activeTab,
  centerMode,
  browserOpen,
  workflowsOpened,
  context,
  verticals,
  verticalCliBindings,
  herdrRuntime,
  herdrCatalog,
  herdrMachines = [],
  integrations,
  latestCapabilities,
  skills,
  capabilities,
  modelRoutes,
  storePlugins = [],
  storeMcpServers = [],
  selectedVerticalId,
  busy,
  canApprove,
  canManage,
  canGovern,
  inspectorContent,
  browserContent,
  setWorkflowPropertiesHost,
  onChangeTab,
  onClose,
  onFocusSession,
  onCaptureSession,
  onCollectEvidence,
  onStopSession,
  onAuthorizeWorkflow,
  onOpenBrain,
  onOpenEditor,
  onOpenTerminal,
  onOpenBrowser,
  onOpenMarket,
  onTogglePlugin,
  onToggleMcpServer,
  onProbeMcpServer,
  onOpenParallelGrid,
  onSpawnSquad,
  onQuickLaunchAgent,
  onOpenAgentStudio,
  onNavigateView,
  onProbeCapabilities,
  onRefreshAll,
  onRefreshHerdrAndGovernor,
  onToast,
}: KeplerRightSidebarProps): ReactElement {
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [togglingPluginId, setTogglingPluginId] = useState<string | null>(null);
  const [togglingMcpId, setTogglingMcpId] = useState<string | null>(null);
  const [probingMcpId, setProbingMcpId] = useState<string | null>(null);
  const fullscreenBtnRef = useRef<HTMLButtonElement | null>(null);
  const launcherRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!launcherOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (launcherRef.current && !launcherRef.current.contains(e.target as Node)) {
        setLauncherOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [launcherOpen]);

  useEffect(() => {
    if (!open && isFullscreen) setIsFullscreen(false);
  }, [open, isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsFullscreen(false);
        requestAnimationFrame(() => fullscreenBtnRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  // Herdr tab: Quick Spawn + Broadcast + 13-CLI Engine Matrix
  const [showSpawnForm, setShowSpawnForm] = useState(false);
  const [showCliMatrix, setShowCliMatrix] = useState(false);
  const [spawnVerticalId, setSpawnVerticalId] = useState<string>(selectedVerticalId || verticals[0]?.id || '');
  const [spawnCliId, setSpawnCliId] = useState<string>(
    verticalCliBindings[selectedVerticalId || verticals[0]?.id || ''] || 'claude-code',
  );
  const [spawnMachineId, setSpawnMachineId] = useState<string>('');
  const [spawnAgentId, setSpawnAgentId] = useState<string>('');
  const [spawnPrompt, setSpawnPrompt] = useState('');
  const [spawning, setSpawning] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [broadcastInput, setBroadcastInput] = useState('');
  const [broadcasting, setBroadcasting] = useState(false);

  // Inline quick message to any live Herdr pane
  const [paneInputs, setPaneInputs] = useState<Record<string, string>>({});
  const [sendingPaneId, setSendingPaneId] = useState<string | null>(null);
  const [expandedPaneId, setExpandedPaneId] = useState<string | null>(null);

  // Isolated Git Worktrees (parallel agent execution)
  const [showWorktrees, setShowWorktrees] = useState(false);
  const [worktrees, setWorktrees] = useState<ClientGitWorktree[]>([]);
  const [worktreeBranch, setWorktreeBranch] = useState('');
  const [worktreeBusy, setWorktreeBusy] = useState(false);
  const [inspectingWtPath, setInspectingWtPath] = useState<string | null>(null);
  const [inspectedWorktreeDiff, setInspectedWorktreeDiff] = useState<{
    path: string;
    branch: string;
    mainBranch: string;
    status: string;
    diff: string;
    commitCount: number;
  } | null>(null);

  const currentProjectId = context.currentProject?.id;
  useEffect(() => {
    if (!showWorktrees || activeTab !== 'herdr') return;
    let active = true;
    void api
      .listWorkspaceWorktrees(currentProjectId)
      .then((res) => {
        if (active) setWorktrees(res.worktrees ?? []);
      })
      .catch(() => {
        if (active) setWorktrees([]);
      });
    return () => {
      active = false;
    };
  }, [showWorktrees, activeTab, currentProjectId]);

  async function handleCreateWorktree(e: FormEvent): Promise<void> {
    e.preventDefault();
    const branch = worktreeBranch.trim();
    if (!branch) return;
    setWorktreeBusy(true);
    try {
      const res = await api.createWorkspaceWorktree(branch, currentProjectId);
      setWorktreeBranch('');
      const listed = await api.listWorkspaceWorktrees(currentProjectId);
      setWorktrees(listed.worktrees ?? []);
      onToast(`Created isolated worktree "${res.worktree.branch}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create worktree');
    } finally {
      setWorktreeBusy(false);
    }
  }

  async function handleInspectWorktreeDiff(wtPath: string, branch: string): Promise<void> {
    if (inspectedWorktreeDiff?.path === wtPath) {
      setInspectedWorktreeDiff(null);
      return;
    }
    setInspectingWtPath(wtPath);
    try {
      const res = await api.getWorkspaceWorktreeDiff(wtPath, currentProjectId);
      setInspectedWorktreeDiff({
        path: wtPath,
        branch: res.branch || branch,
        mainBranch: res.mainBranch || 'main',
        status: res.status || '',
        diff: res.diff || '',
        commitCount: res.commitCount ?? 0,
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to inspect worktree diff');
    } finally {
      setInspectingWtPath(null);
    }
  }

  async function handleMergeWorktree(wtPath: string, branch: string): Promise<void> {
    setWorktreeBusy(true);
    try {
      const res = await api.mergeWorkspaceWorktree(wtPath, undefined, currentProjectId);
      if (inspectedWorktreeDiff?.path === wtPath) setInspectedWorktreeDiff(null);
      const listed = await api.listWorkspaceWorktrees(currentProjectId);
      setWorktrees(listed.worktrees ?? []);
      await onRefreshAll();
      onToast(`Merged "${res.mergedBranch || branch}" into "${res.mainBranch}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to merge worktree branch');
    } finally {
      setWorktreeBusy(false);
    }
  }

  async function handleRemoveWorktree(wtPath: string, branch: string): Promise<void> {
    setWorktreeBusy(true);
    try {
      await api.removeWorkspaceWorktree(wtPath, currentProjectId);
      if (inspectedWorktreeDiff?.path === wtPath) setInspectedWorktreeDiff(null);
      const listed = await api.listWorkspaceWorktrees(currentProjectId);
      setWorktrees(listed.worktrees ?? []);
      onToast(`Removed worktree "${branch}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to remove worktree');
    } finally {
      setWorktreeBusy(false);
    }
  }

  // Brain tab: Memory rule authoring + Inline Quick Task creation
  const [showMemoryForm, setShowMemoryForm] = useState(false);
  const [memTitle, setMemTitle] = useState('');
  const [memContent, setMemContent] = useState('');
  const [savingMem, setSavingMem] = useState(false);
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [savingTask, setSavingTask] = useState(false);

  // Market tab: Skills, Tool Policy Gates, & Live MCP Search
  const [marketSub, setMarketSub] = useState<MarketSubTab>('skills');
  const [marketFilter, setMarketFilter] = useState('');
  const [installingSlug, setInstallingSlug] = useState<string | null>(null);
  const [togglingToolKey, setTogglingToolKey] = useState<string | null>(null);
  const [mcpQuery, setMcpQuery] = useState('');
  const [mcpResults, setMcpResults] = useState<McpRegistryEntry[]>([]);
  const [mcpSearching, setMcpSearching] = useState(false);

  useEffect(() => {
    if (selectedVerticalId) {
      setSpawnVerticalId(selectedVerticalId);
      const bound = verticalCliBindings[selectedVerticalId];
      if (bound) setSpawnCliId(bound);
    }
  }, [selectedVerticalId, verticalCliBindings]);

  const installedSlugs = useMemo(() => new Set(skills.map((s) => s.slug)), [skills]);
  const filteredInstalledSkills = useMemo(() => filterSkillCatalog(skills, marketFilter), [skills, marketFilter]);
  const filteredCuratedSkills = useMemo(
    () => filterSkillCatalog(CURATED_KEPLER_SKILLS, marketFilter).filter((s) => !installedSlugs.has(s.slug)),
    [marketFilter, installedSlugs],
  );

  async function handleQuickSpawnPane(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!canManage) return;
    setSpawning(true);
    try {
      const targetVertical = verticals.find((v) => v.id === spawnVerticalId);
      const targetCli = herdrCatalog.find((c) => c.id === spawnCliId);
      const targetAgent = context.projectAgents.find((a) => a.id === spawnAgentId);
      const res = await api.spawnHerdrSession({
        title: spawnPrompt.trim()
          ? spawnPrompt.trim().slice(0, 72)
          : `${targetAgent?.name || targetVertical?.code || 'Agent'} · ${targetCli?.name || spawnCliId}`,
        cliId: spawnCliId || targetAgent?.preferredCliId || 'claude-code',
        agentId: spawnAgentId || undefined,
        machineId: spawnMachineId || undefined,
        projectId: context.currentProject?.id,
        repositoryId: context.primaryRepo?.id,
        verticalId: spawnVerticalId || undefined,
        initialPrompt: spawnPrompt.trim() || undefined,
      });
      setSpawnPrompt('');
      setShowSpawnForm(false);
      await onRefreshHerdrAndGovernor();
      onFocusSession(res.session);
      onToast(
        `Spawned ${res.session.cliName} pane (${res.session.paneId})${res.session.machineLabel ? ` on @${res.session.machineLabel}` : ''}`,
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to spawn Herdr pane');
    } finally {
      setSpawning(false);
    }
  }

  async function handleReconcilePanes(): Promise<void> {
    setReconciling(true);
    try {
      const res = await api.reconcileHerdrSessions({ projectId: context.currentProject?.id });
      await onRefreshHerdrAndGovernor();
      onToast(res.result.detail);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to reconcile Herdr panes');
    } finally {
      setReconciling(false);
    }
  }

  async function handleSendPaneKey(session: HerdrSession, key: HerdrControlKey): Promise<void> {
    setSendingPaneId(session.id);
    try {
      const res = await api.sendHerdrKeys(session.id, key);
      await onRefreshHerdrAndGovernor();
      onToast(res.ok ? `Sent [${key}] to ${session.paneId}` : res.detail);
    } catch (err) {
      onToast(err instanceof Error ? err.message : `Failed to send ${key}`);
    } finally {
      setSendingPaneId(null);
    }
  }

  async function handleSplitPane(session: HerdrSession): Promise<void> {
    setSendingPaneId(session.id);
    try {
      const res = await api.splitHerdrPane(session.id, 'right');
      await onRefreshHerdrAndGovernor();
      onToast(res.ok ? `Split pane created (${res.splitPaneId || 'companion'})` : res.detail);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to split pane');
    } finally {
      setSendingPaneId(null);
    }
  }

  async function handleBroadcastAll(e: FormEvent): Promise<void> {
    e.preventDefault();
    const text = broadcastInput.trim();
    const targets = context.activeSessions.filter((s) => s.state !== 'stopped');
    if (!text || targets.length === 0) return;
    setBroadcasting(true);
    try {
      await Promise.all(targets.map((s) => api.sendHerdrSessionPrompt(s.id, text)));
      setBroadcastInput('');
      await onRefreshHerdrAndGovernor();
      onToast(`Broadcasted to ${targets.length} active Herdr pane${targets.length === 1 ? '' : 's'}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Broadcast failed');
    } finally {
      setBroadcasting(false);
    }
  }

  async function handleQuickSendPane(e: FormEvent, session: HerdrSession): Promise<void> {
    e.preventDefault();
    const text = (paneInputs[session.id] || '').trim();
    if (!text) return;
    setSendingPaneId(session.id);
    try {
      await api.sendHerdrSessionPrompt(session.id, text);
      setPaneInputs((prev) => ({ ...prev, [session.id]: '' }));
      await onRefreshHerdrAndGovernor();
      onToast(`Sent to ${session.paneId}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to send input to pane');
    } finally {
      setSendingPaneId(null);
    }
  }

  async function handleAddMemoryRule(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!memTitle.trim() || !memContent.trim()) return;
    setSavingMem(true);
    try {
      await api.createMemoryEntry({
        title: memTitle.trim(),
        content: memContent.trim(),
        type: 'architecture_decision',
        scope: context.currentProject ? 'project' : 'organization',
        projectId: context.currentProject?.id,
        verticalId: selectedVerticalId || undefined,
        tags: ['central-brain', 'rule'],
      });
      setMemTitle('');
      setMemContent('');
      setShowMemoryForm(false);
      await onRefreshAll();
      onToast('Saved rule to Central Brain memory.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to store memory rule');
    } finally {
      setSavingMem(false);
    }
  }

  async function handleCreateQuickTask(e: FormEvent): Promise<void> {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (!title || !context.currentProject) return;
    setSavingTask(true);
    try {
      await api.createTask({
        projectId: context.currentProject.id,
        title,
        priority: 'high',
        status: 'todo',
      });
      setNewTaskTitle('');
      setShowTaskForm(false);
      await onRefreshAll();
      onToast(`Added task "${title}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create task');
    } finally {
      setSavingTask(false);
    }
  }

  async function handleInstallBlueprint(bp: CuratedSkillBlueprint): Promise<void> {
    setInstallingSlug(bp.slug);
    try {
      const res = await api.ingestAgentSkill({
        slug: bp.slug,
        name: bp.name,
        description: bp.description,
        version: bp.version,
        category: bp.category,
        sourceType: 'local_skill_md',
        markdownBody: bp.markdownBody,
      });
      if (canGovern && res.skill.trustStatus !== 'approved') {
        await api.reviewAgentSkill(res.skill.id, 'approve');
      }
      await onRefreshHerdrAndGovernor();
      onToast(`Installed skill "${bp.name}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Skill install failed');
    } finally {
      setInstallingSlug(null);
    }
  }

  async function handleToggleToolPolicy(capId: string, toolName: string, allowed: boolean): Promise<void> {
    const key = `${capId}:${toolName}`;
    setTogglingToolKey(key);
    try {
      await api.updateCapabilityToolPolicy(capId, toolName, { allowedByPolicy: allowed });
      await onRefreshHerdrAndGovernor();
      onToast(`${toolName} ${allowed ? 'allowed' : 'blocked'} by policy.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Policy update failed');
    } finally {
      setTogglingToolKey(null);
    }
  }

  async function handleSearchMcp(e: FormEvent): Promise<void> {
    e.preventDefault();
    setMcpSearching(true);
    try {
      const res = await api.searchMcpRegistry(mcpQuery.trim());
      setMcpResults(res.entries || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'MCP search failed');
    } finally {
      setMcpSearching(false);
    }
  }

  async function handleDecideApproval(id: string, decision: 'approved' | 'rejected'): Promise<void> {
    setDecidingId(id);
    try {
      await api.decideApproval(id, { decision });
      await onRefreshAll();
      onToast(`Approval ${decision}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Approval update failed');
    } finally {
      setDecidingId(null);
    }
  }

  async function handleToggleTask(task: Task): Promise<void> {
    const nextStatus: TaskStatus = task.status === 'done' ? 'in_progress' : 'done';
    setUpdatingTaskId(task.id);
    try {
      await api.updateTask(task.id, { status: nextStatus });
      await onRefreshAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Task update failed');
    } finally {
      setUpdatingTaskId(null);
    }
  }

  async function handleTogglePluginItem(plugin: InstalledPlugin): Promise<void> {
    setTogglingPluginId(plugin.id);
    try {
      if (onTogglePlugin) {
        await onTogglePlugin(plugin);
      } else {
        await api.updateStorePlugin(plugin.id, { enabled: !plugin.enabled });
        await onRefreshHerdrAndGovernor();
        onToast(`${plugin.name} ${plugin.enabled ? 'disabled' : 'enabled'}.`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to toggle plugin');
    } finally {
      setTogglingPluginId(null);
    }
  }

  async function handleToggleMcpItem(server: InstalledMcpServer): Promise<void> {
    setTogglingMcpId(server.id);
    try {
      if (onToggleMcpServer) {
        await onToggleMcpServer(server);
      } else {
        await api.updateStoreMcpServer(server.id, { enabled: !server.enabled });
        await onRefreshHerdrAndGovernor();
        onToast(`${server.name} ${server.enabled ? 'paused' : 'enabled'}.`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to toggle MCP server');
    } finally {
      setTogglingMcpId(null);
    }
  }

  async function handleProbeMcpItem(server: InstalledMcpServer): Promise<void> {
    setProbingMcpId(server.id);
    try {
      if (onProbeMcpServer) {
        await onProbeMcpServer(server);
      } else {
        const res = await api.probeStoreMcpServer(server.id);
        await onRefreshHerdrAndGovernor();
        onToast(
          res.ok
            ? `${server.name} connected${res.latencyMs ? ` (${res.latencyMs}ms)` : ''}`
            : `${server.name}: ${res.server.lastError || 'probe failed'}`,
        );
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to probe MCP server');
    } finally {
      setProbingMcpId(null);
    }
  }

  if (browserOpen && open) {
    return (
      <aside className="kp-right kp-ag-right open" style={{ width }} aria-label="Workspace preview browser">
        {browserContent}
      </aside>
    );
  }

  const showWorkflowProperties = centerMode === 'workflows' && activeTab === 'inspector';
  const connectedIntegrations = integrations.filter((i) => i.status === 'connected');
  const mcpIntegration = integrations.find((i) => i.id === 'mcp');
  const activeVertical = verticals.find((v) => v.id === selectedVerticalId) || verticals[0] || null;
  const activeCliId = activeVertical ? verticalCliBindings[activeVertical.id] || 'claude-code' : 'claude-code';
  const activeCliProfile = herdrCatalog.find((c) => c.id === activeCliId);
  const taskProgressPct =
    context.projectTasks.length > 0
      ? Math.round((context.doneTaskCount / context.projectTasks.length) * 100)
      : 0;

  return (
    <aside
      className={`kp-right kp-ag-right ${open ? 'open' : 'collapsed'}${isFullscreen ? ' is-fullscreen' : ''}`}
      style={{ width: open ? (isFullscreen ? '100%' : width) : 0 }}
      aria-hidden={!open}
      aria-label="Review, Agents, Brain, and Skills panel"
    >
      {/* 1. Flush Underline Tab Bar with + Quick Launcher, Fullscreen & Close */}
      <header className="kp-ag-right-head">
        <div className="kp-ag-right-tabs" role="tablist" aria-label="Right panel tabs" style={{ overflowX: 'auto' }}>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'inspector'}
            className={`kp-ag-tab ${activeTab === 'inspector' ? 'active' : ''}`}
            onClick={() => onChangeTab('inspector')}
          >
            <span>Review</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'herdr'}
            className={`kp-ag-tab ${activeTab === 'herdr' ? 'active' : ''}`}
            onClick={() => onChangeTab('herdr')}
          >
            <span>Agents</span>
            {context.activeSessions.length > 0 && <span className="kp-ag-tab-dot ok kp-ag-pulse" aria-hidden="true" />}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'plugins'}
            className={`kp-ag-tab ${activeTab === 'plugins' ? 'active' : ''}`}
            onClick={() => onChangeTab('plugins')}
          >
            <span>Plugins</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'brain'}
            className={`kp-ag-tab ${activeTab === 'brain' ? 'active' : ''}`}
            onClick={() => onChangeTab('brain')}
          >
            <span>Brain</span>
            {context.totalPendingApprovals > 0 && <span className="kp-ag-tab-dot warn" aria-hidden="true" />}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'market'}
            className={`kp-ag-tab ${activeTab === 'market' ? 'active' : ''}`}
            onClick={() => onChangeTab('market')}
          >
            <span>Skills</span>
          </button>
        </div>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2, position: 'relative' }} ref={launcherRef}>
          <button
            type="button"
            className={`ag-icon-btn ${launcherOpen ? 'active' : ''}`}
            onClick={() => setLauncherOpen((v) => !v)}
            aria-label="Open panel launcher"
            aria-expanded={launcherOpen}
            title="Switch or launch workspace surface"
          >
            <Plus size={14} aria-hidden="true" />
          </button>
          {launcherOpen && (
            <div className="ag-menu-popover" style={{ right: 0, left: 'auto', top: 'calc(100% + 6px)', minWidth: 210 }} role="menu">
              <div className="ag-menu-head">Open Surface</div>
              <button type="button" className="ag-menu-item" onClick={() => { onChangeTab('inspector'); setLauncherOpen(false); }}>
                <span>Review &amp; File Diffs</span>
                <FileCode2 size={13} />
              </button>
              <button type="button" className="ag-menu-item" onClick={() => { onChangeTab('herdr'); setLauncherOpen(false); }}>
                <span>Subagents &amp; Worktrees</span>
                <Bot size={13} />
              </button>
              <button type="button" className="ag-menu-item" onClick={() => { onChangeTab('plugins'); setLauncherOpen(false); }}>
                <span>Plugins &amp; MCP Servers</span>
                <Puzzle size={13} />
              </button>
              <button type="button" className="ag-menu-item" onClick={() => { onChangeTab('brain'); setLauncherOpen(false); }}>
                <span>Central Brain &amp; Rules</span>
                <Brain size={13} />
              </button>
              <div className="ag-menu-divider" />
              <button type="button" className="ag-menu-item" onClick={() => { onOpenEditor(context.primaryRepo?.localPath); setLauncherOpen(false); }}>
                <span>Code Editor</span>
                <FileCode2 size={13} />
              </button>
              <button type="button" className="ag-menu-item" onClick={() => { onOpenTerminal(); setLauncherOpen(false); }}>
                <span>Interactive Terminal</span>
                <Terminal size={13} />
              </button>
              {onOpenBrowser && (
                <button type="button" className="ag-menu-item" onClick={() => { onOpenBrowser(); setLauncherOpen(false); }}>
                  <span>Live App Browser</span>
                  <Eye size={13} />
                </button>
              )}
              <button type="button" className="ag-menu-item" onClick={() => { onOpenAgentStudio('agent'); setLauncherOpen(false); }}>
                <span>New Custom Agent</span>
                <Sparkles size={13} />
              </button>
            </div>
          )}
          <button
            ref={fullscreenBtnRef}
            type="button"
            className="ag-icon-btn"
            onClick={() => setIsFullscreen((v) => !v)}
            aria-label={isFullscreen ? 'Exit fullscreen panel' : 'Expand panel to fullscreen'}
            aria-pressed={isFullscreen}
            title={isFullscreen ? 'Exit fullscreen (Esc)' : 'Expand panel'}
          >
            {isFullscreen ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="ag-icon-btn"
            onClick={() => {
              setIsFullscreen(false);
              onClose();
            }}
            aria-label="Close side panel"
            title="Close panel (Cmd+.)"
          >
            <PanelRightClose size={14} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Workflow Properties Portal Host */}
      {workflowsOpened && (
        <div
          className="kp-right-scroll kepler-properties-dock"
          hidden={!showWorkflowProperties}
          ref={setWorkflowPropertiesHost}
        />
      )}

      {/* TAB 1: HERDR CENTRALIZED COMMAND DECK */}
      {activeTab === 'herdr' && (
        <div className="kp-ag-right-scroll">
          {/* Active Agents & Panes Header with Squad + Spawn Toggle */}
          <section className="kp-ag-panel-sec">
            <div className="kp-ag-sec-head">
              <div className="kp-ag-sec-title">
                <Bot size={13} style={{ color: 'var(--cc-accent)' }} />
                <span>Active Agents &amp; Panes</span>
                <span className="kp-ag-sec-pill">
                  {context.activeSessions.length + context.projectAgents.length}
                </span>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <button
                  type="button"
                  className="kp-ag-head-icon"
                  disabled={reconciling || busy}
                  title="Reconcile live Herdr panes"
                  aria-label="Reconcile live Herdr panes"
                  onClick={() => void handleReconcilePanes()}
                >
                  <RefreshCw size={12} />
                </button>
                {canManage && onSpawnSquad && (
                  <button
                    type="button"
                    className="kp-ag-micro-pill"
                    disabled={busy}
                    title="Spawn 3-Agent Parallel Squad (V02 Backend · V03 Frontend · V04 Security)"
                    onClick={onSpawnSquad}
                  >
                    <Zap size={10} />
                    <span>Squad</span>
                  </button>
                )}
                {canManage && (
                  <button
                    type="button"
                    className={`kp-ag-head-icon ${showSpawnForm ? 'active' : ''}`}
                    title="Spawn Herdr Agent Pane"
                    aria-label="Spawn Herdr Agent Pane"
                    onClick={() => setShowSpawnForm((v) => !v)}
                  >
                    <Plus size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Collapsible Inline Quick Spawn Pane Drawer */}
            {showSpawnForm && canManage && (
              <form className="kp-ag-inline-drawer" onSubmit={(e) => void handleQuickSpawnPane(e)}>
                <div className="kp-form-grid-2" style={{ gap: 6 }}>
                  <select
                    aria-label="Vertical specialist to spawn"
                    className="cc-select"
                    style={{ fontSize: 11.5 }}
                    value={spawnVerticalId}
                    onChange={(e) => {
                      const nextV = e.target.value;
                      setSpawnVerticalId(nextV);
                      if (verticalCliBindings[nextV]) setSpawnCliId(verticalCliBindings[nextV]);
                    }}
                  >
                    {verticals.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.code} · {v.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Herdr CLI engine to spawn"
                    className="cc-select cc-mono"
                    style={{ fontSize: 11 }}
                    value={spawnCliId}
                    onChange={(e) => setSpawnCliId(e.target.value)}
                  >
                    {herdrCatalog.map((cli) => (
                      <option key={cli.id} value={cli.id}>
                        {cli.name}
                      </option>
                    ))}
                  </select>
                </div>
                {(herdrMachines.length > 0 || context.projectAgents.length > 0) && (
                  <div className="kp-form-grid-2" style={{ gap: 6 }}>
                    <select
                      aria-label="Target execution machine"
                      className="cc-select cc-mono"
                      style={{ fontSize: 11 }}
                      value={spawnMachineId}
                      onChange={(e) => setSpawnMachineId(e.target.value)}
                    >
                      <option value="">Local Host</option>
                      {herdrMachines.map((m) => (
                        <option key={m.id} value={m.id}>
                          @{m.label} ({m.sshHost})
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Custom agent persona"
                      className="cc-select"
                      style={{ fontSize: 11 }}
                      value={spawnAgentId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setSpawnAgentId(nextId);
                        const ag = context.projectAgents.find((a) => a.id === nextId);
                        if (ag?.preferredCliId) setSpawnCliId(ag.preferredCliId);
                      }}
                    >
                      <option value="">Vertical Default</option>
                      {context.projectAgents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="kp-inline-form">
                  <input
                    aria-label="Initial prompt for Herdr agent pane"
                    className="cc-input"
                    style={{ fontSize: 12 }}
                    placeholder="Initial task instruction…"
                    value={spawnPrompt}
                    onChange={(e) => setSpawnPrompt(e.target.value)}
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="kp-gold-cta"
                    style={{ padding: '0 10px', fontSize: 11.5 }}
                    disabled={spawning || busy}
                  >
                    <Play size={11} />
                    <span>{spawning ? '…' : 'Spawn'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Multi-Pane Parallel Broadcast Bar when live panes exist */}
            {canManage && context.activeSessions.length > 0 && (
              <form className="kp-ag-broadcast" onSubmit={(e) => void handleBroadcastAll(e)}>
                <Radio size={12} style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />
                <input
                  aria-label="Broadcast instruction to all live Herdr panes"
                  className="kp-ag-broadcast-input"
                  placeholder={`Broadcast to all ${context.activeSessions.length} live pane${context.activeSessions.length === 1 ? '' : 's'}…`}
                  value={broadcastInput}
                  onChange={(e) => setBroadcastInput(e.target.value)}
                />
                <button
                  type="submit"
                  className="kp-ag-mini-btn accent"
                  disabled={broadcasting || !broadcastInput.trim()}
                  title="Send to all running Herdr panes"
                  aria-label="Broadcast to all panes"
                >
                  <Send size={10} />
                </button>
              </form>
            )}

            {/* Live Herdr Panes & Registered Agents */}
            <div className="kp-ag-item-stack">
              {context.activeSessions.map((session) => {
                const tailLines = session.terminalBuffer.slice(-4).map((l) => l.text).join('\n');
                const isExpanded = expandedPaneId === session.id;
                return (
                  <div
                    key={session.id}
                    className={`kp-ag-agent-tile ${session.state === 'running' ? 'live' : ''}`}
                  >
                    <div
                      className="kp-ag-agent-tile-head"
                      role="button"
                      tabIndex={0}
                      onClick={() => setExpandedPaneId(isExpanded ? null : session.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setExpandedPaneId(isExpanded ? null : session.id);
                        }
                      }}
                    >
                      <span className="kp-ag-tile-icon">
                        <Terminal size={13} />
                      </span>
                      <div className="kp-ag-tile-body">
                        <div className="kp-ag-tile-top">
                          <span
                            className={`kp-status-dot ${
                              session.state === 'running'
                                ? 'ok kp-ag-pulse'
                                : session.state === 'awaiting_input'
                                  ? 'danger kp-ag-pulse'
                                  : 'warn'
                            }`}
                          />
                          <strong className="kp-ag-truncate">{session.cliName}</strong>
                          <span className="kp-ag-tile-model cc-mono">
                            {session.paneId}
                            {session.machineLabel ? ` @${session.machineLabel}` : ''}
                          </span>
                        </div>
                        <div className="kp-ag-tile-sub kp-ag-truncate">
                          {session.title}
                          {session.branchName ? ` · ${session.branchName}` : ''}
                          {typeof session.costUsd === 'number' && session.costUsd > 0
                            ? ` · $${session.costUsd.toFixed(4)}`
                            : ''}
                        </div>
                      </div>
                      <div className="kp-ag-tile-actions" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="kp-ag-mini-btn"
                          title="Message subagent"
                          aria-label={`Message ${session.paneId}`}
                          onClick={() => setExpandedPaneId(isExpanded ? null : session.id)}
                        >
                          <MessageSquare size={11} />
                        </button>
                        <button
                          type="button"
                          className="kp-ag-mini-btn"
                          title="Open PTY Terminal"
                          aria-label={`Open PTY for ${session.paneId}`}
                          onClick={() => onFocusSession(session)}
                        >
                          <Terminal size={11} />
                        </button>
                        {canManage && session.state !== 'stopped' && (
                          <button
                            type="button"
                            className="kp-ag-mini-btn"
                            title="Stop pane"
                            aria-label={`Stop ${session.paneId}`}
                            disabled={busy}
                            onClick={() => onStopSession(session.id)}
                          >
                            <Square size={10} />
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="kp-ag-tile-expand">
                        {tailLines && <pre className="kp-terminal-snippet">{tailLines}</pre>}
                        {canManage && session.state !== 'stopped' && (
                          <>
                            <form className="kp-inline-form" onSubmit={(e) => void handleQuickSendPane(e, session)}>
                              <input
                                aria-label={`Send follow-up to ${session.paneId}`}
                                className="cc-input"
                                style={{ fontSize: 11.5 }}
                                placeholder={`Message ${session.cliName}…`}
                                value={paneInputs[session.id] || ''}
                                onChange={(e) => setPaneInputs((prev) => ({ ...prev, [session.id]: e.target.value }))}
                              />
                              <button
                                type="submit"
                                className="cc-btn cc-btn-sm"
                                disabled={sendingPaneId === session.id || !(paneInputs[session.id] || '').trim()}
                                aria-label={`Send to ${session.paneId}`}
                              >
                                <Send size={11} />
                              </button>
                            </form>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                              {(['enter', 'y', 'n', 'esc', 'ctrl+c'] as const).map((k) => (
                                <button
                                  key={k}
                                  type="button"
                                  className="cc-btn cc-btn-sm cc-mono"
                                  style={{ padding: '2px 6px', fontSize: 10 }}
                                  disabled={sendingPaneId === session.id}
                                  onClick={() => void handleSendPaneKey(session, k)}
                                >
                                  {k}
                                </button>
                              ))}
                              <button
                                type="button"
                                className="cc-btn cc-btn-sm"
                                style={{ padding: '2px 6px', fontSize: 10 }}
                                disabled={sendingPaneId === session.id}
                                onClick={() => void handleSplitPane(session)}
                              >
                                Split
                              </button>
                            </div>
                          </>
                        )}
                        <div className="kp-inline-actions">
                          <button type="button" className="cc-btn cc-btn-sm" disabled={busy} onClick={() => onCaptureSession(session.id)}>
                            <RefreshCw size={11} />
                            <span>Capture</span>
                          </button>
                          <button type="button" className="cc-btn cc-btn-sm" disabled={busy} onClick={() => onCollectEvidence(session)}>
                            <CheckCircle2 size={11} />
                            <span>Evidence</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Custom Registered Agents with 1-click Launch */}
              {context.projectAgents.slice(0, 6).map((agent) => (
                <div key={agent.id} className="kp-ag-agent-tile">
                  <div className="kp-ag-agent-tile-head">
                    <span className="kp-ag-tile-icon accent">
                      <Bot size={13} />
                    </span>
                    <div className="kp-ag-tile-body">
                      <div className="kp-ag-tile-top">
                        <span className="kp-status-dot ok" />
                        <strong className="kp-ag-truncate">{agent.name}</strong>
                        <span className="kp-ag-tile-model cc-mono">{agent.model || agent.provider}</span>
                      </div>
                      <div className="kp-ag-tile-sub kp-ag-truncate">
                        {agent.type} · {agent.provider}
                        {agent.assignedVerticalIds[0] ? ` · ${agent.assignedVerticalIds[0]}` : ''}
                      </div>
                    </div>
                    {canManage && onQuickLaunchAgent && (
                      <button
                        type="button"
                        className="kp-ag-mini-btn accent"
                        title={`Launch ${agent.name} on Herdr`}
                        aria-label={`Launch ${agent.name}`}
                        disabled={busy}
                        onClick={() => onQuickLaunchAgent(agent)}
                      >
                        <Play size={10} />
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {/* Active Vertical Specialist Context Tile when no panes running yet */}
              {context.activeSessions.length === 0 && activeVertical && (
                <div className="kp-ag-agent-tile live">
                  <div className="kp-ag-agent-tile-head">
                    <span className="kp-ag-tile-icon accent">
                      <Layers size={13} />
                    </span>
                    <div className="kp-ag-tile-body">
                      <div className="kp-ag-tile-top">
                        <span className="kp-status-dot ok" />
                        <strong className="kp-ag-truncate">{activeVertical.name}</strong>
                        <span className="kp-ag-tile-model cc-mono">
                          {activeCliProfile?.name.replace(/\s+CLI$/i, '') || activeCliId}
                        </span>
                      </div>
                      <div className="kp-ag-tile-sub kp-ag-truncate">
                        {activeVertical.code} · Ready on centralized Herdr
                      </div>
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        className="kp-ag-mini-btn accent"
                        title="Spawn pane for active vertical"
                        onClick={() => setShowSpawnForm(true)}
                      >
                        <Play size={10} />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Current Activity / Scope Block */}
          <section className="kp-ag-panel-sec">
            <div className="kp-ag-sec-head">
              <div className="kp-ag-sec-title">
                <Activity size={13} style={{ color: 'var(--cc-accent)' }} />
                <span>Current Activity</span>
              </div>
              <span className="kp-ag-sec-status">
                {context.activeSessions.length > 0
                  ? `${context.activeSessions.length} running`
                  : 'Standby'}
              </span>
            </div>
            <div className="kp-ag-activity-box">
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--cc-text)' }}>
                {context.contextSubjectLabel}
              </div>
              <div className="kp-ag-activity-sub">
                {activeVertical
                  ? activeVertical.mission
                  : 'Centralized Herdr fabric ready to orchestrate parallel engineering work.'}
              </div>
            </div>
          </section>

          {/* Interactive 13-CLI Centralized Herdr Fabric Matrix */}
          <section className="kp-ag-panel-sec">
            <div className="kp-ag-sec-head">
              <button
                type="button"
                className="kp-ag-sec-toggle"
                onClick={() => setShowCliMatrix((v) => !v)}
              >
                <Terminal size={13} style={{ color: 'var(--kp-blue-bright)' }} />
                <span>Centralized Herdr ({herdrCatalog.length})</span>
                {showCliMatrix ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              </button>
              <button type="button" className="kp-ag-text-link" onClick={onOpenTerminal}>
                Terminal
              </button>
            </div>

            <div className="kp-ag-kv-list">
              <div className="kp-ag-kv-row">
                <span>Runtime</span>
                <span className="cc-mono" style={{ color: 'var(--cc-ok)' }}>
                  {herdrRuntime?.socketReachable ? 'Daemon live' : 'Managed fabric'}
                </span>
              </div>
              <div className="kp-ag-kv-row">
                <span>Branch</span>
                <span className="cc-mono" style={{ color: 'var(--kp-blue-bright)' }}>{context.branchName}</span>
              </div>
            </div>

            {showCliMatrix && (
              <div className="kp-ag-cli-matrix">
                {herdrCatalog.map((cli) => (
                  <button
                    key={cli.id}
                    type="button"
                    className={`kp-ag-cli-chip ${spawnCliId === cli.id ? 'active' : ''}`}
                    title={`Click to spawn ${cli.name} (${cli.binary})`}
                    onClick={() => {
                      setSpawnCliId(cli.id);
                      setShowSpawnForm(true);
                    }}
                  >
                    <span className={`kp-status-dot ${cli.binaryInstalledLocally ? 'ok' : 'info'}`} />
                    <span className="kp-ag-truncate">{cli.name.replace(/\s+CLI$/i, '')}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="kp-ag-quick-links">
              <button type="button" className="kp-ag-subtle-btn" onClick={() => onOpenAgentStudio('agent')}>
                <Plus size={12} />
                <span>New Agent</span>
              </button>
              <button type="button" className="kp-ag-subtle-btn" onClick={() => onOpenAgentStudio('vertical')}>
                <Layers size={12} />
                <span>Verticalize</span>
              </button>
            </div>

            {onOpenParallelGrid && (
              <button type="button" className="kp-ag-subtle-btn" onClick={onOpenParallelGrid}>
                <LayoutGrid size={12} />
                <span>Open Parallel Multi-Pane Grid</span>
              </button>
            )}
          </section>

          {/* Isolated Git Worktrees (Parallel Multi-Agent Branches) */}
          <section className="kp-ag-panel-sec">
            <div className="kp-ag-sec-head">
              <button
                type="button"
                className="kp-ag-sec-toggle"
                onClick={() => setShowWorktrees((v) => !v)}
              >
                <GitBranch size={13} style={{ color: 'var(--kp-blue-bright)' }} />
                <span>Git Worktrees</span>
                {worktrees.length > 0 && <span className="kp-ag-sec-pill">{worktrees.length}</span>}
                {showWorktrees ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              </button>
            </div>

            {showWorktrees && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {canManage && (
                  <form className="kp-inline-form" onSubmit={(e) => void handleCreateWorktree(e)}>
                    <input
                      aria-label="New isolated worktree branch name"
                      className="cc-input cc-mono"
                      style={{ fontSize: 11.5 }}
                      placeholder="feat/agent-task"
                      value={worktreeBranch}
                      onChange={(e) => setWorktreeBranch(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="cc-btn cc-btn-sm"
                      disabled={worktreeBusy || !worktreeBranch.trim()}
                      title="Create isolated git worktree"
                    >
                      <Plus size={11} />
                    </button>
                  </form>
                )}

                {worktrees.length === 0 ? (
                  <p className="kp-empty-note">
                    Attach a git repository to isolate parallel agents in dedicated worktrees.
                  </p>
                ) : (
                  <div className="kp-ag-flat-list">
                    {worktrees.map((wt) => (
                      <div key={wt.path} className="kp-ag-kv-row" style={{ gap: 6 }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="cc-mono kp-ag-truncate" style={{ fontSize: 11.5, color: 'var(--cc-text)' }}>
                            {wt.branch}
                            {wt.isMain ? ' (main)' : ''}
                          </div>
                          <div className="cc-mono kp-ag-truncate" style={{ fontSize: 10, color: 'var(--cc-text-3)' }}>
                            {wt.head.slice(0, 7)}
                          </div>
                        </div>
                        {!wt.isMain && (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <button
                              type="button"
                              className="kp-ag-mini-btn"
                              title={`Inspect diff for ${wt.branch}`}
                              disabled={worktreeBusy || inspectingWtPath === wt.path}
                              onClick={() => void handleInspectWorktreeDiff(wt.path, wt.branch)}
                            >
                              {inspectingWtPath === wt.path ? '…' : inspectedWorktreeDiff?.path === wt.path ? 'Hide' : 'Diff'}
                            </button>
                            {canManage && (
                              <>
                                <button
                                  type="button"
                                  className="kp-ag-mini-btn"
                                  title={`Merge ${wt.branch} into main branch`}
                                  disabled={worktreeBusy}
                                  onClick={() => void handleMergeWorktree(wt.path, wt.branch)}
                                >
                                  Merge
                                </button>
                                <button
                                  type="button"
                                  className="kp-ag-mini-btn"
                                  title={`Remove worktree ${wt.branch}`}
                                  aria-label={`Remove worktree ${wt.branch}`}
                                  disabled={worktreeBusy}
                                  onClick={() => void handleRemoveWorktree(wt.path, wt.branch)}
                                >
                                  <Trash2 size={10} />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {inspectedWorktreeDiff && (
                  <div className="kp-wt-diff-box">
                    <div className="kp-ag-kv-row">
                      <strong className="cc-mono kp-ag-truncate" style={{ fontSize: 11 }}>
                        {inspectedWorktreeDiff.branch} → {inspectedWorktreeDiff.mainBranch}
                      </strong>
                      <span className="cc-mono" style={{ fontSize: 10.5, color: 'var(--cc-text-3)' }}>
                        {inspectedWorktreeDiff.commitCount} commit{inspectedWorktreeDiff.commitCount === 1 ? '' : 's'}
                      </span>
                    </div>
                    <pre className="kp-terminal-snippet kp-wt-diff-pre">
                      {inspectedWorktreeDiff.diff || inspectedWorktreeDiff.status || 'Working tree clean.'}
                    </pre>
                    <div className="kp-inline-actions" style={{ justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="kp-ag-mini-btn"
                        onClick={() => setInspectedWorktreeDiff(null)}
                      >
                        Close
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          className="cc-btn cc-btn-primary cc-btn-sm"
                          disabled={worktreeBusy}
                          onClick={() =>
                            void handleMergeWorktree(inspectedWorktreeDiff.path, inspectedWorktreeDiff.branch)
                          }
                        >
                          Merge into {inspectedWorktreeDiff.mainBranch}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: REVIEW & ARTIFACTS INSPECTOR (Antigravity Signature Review Surface) */}
      {activeTab === 'inspector' && !showWorkflowProperties && (
        <div className="kp-right-inspector-host">{inspectorContent}</div>
      )}

      {/* TAB 3: CENTRAL BRAIN, LIVE TOOL ACTIVITY, MEMORY, INLINE TASKS & MODEL ROUTER */}
      {activeTab === 'brain' && (
        <div className="kp-ag-right-scroll">
          {/* Context & Resource Meter */}
          <section className="kp-ag-panel-sec">
            <div className="kp-ag-sec-head">
              <div className="kp-ag-sec-title">
                <Brain size={13} style={{ color: 'var(--cc-accent)' }} />
                <span>Context &amp; Brain</span>
              </div>
              {context.currentProject && (
                <button
                  type="button"
                  className="kp-ag-text-link"
                  onClick={() => onOpenBrain(context.currentProject!.id)}
                >
                  Open Brain
                </button>
              )}
            </div>

            {context.budgetSummary.hasBudgets && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div className="kp-ag-kv-row">
                  <span>Budget Usage</span>
                  <span className="cc-mono" style={{ color: 'var(--cc-accent)' }}>
                    ${context.budgetSummary.totalSpendUsd.toFixed(2)} / ${context.budgetSummary.totalLimitUsd.toFixed(0)}
                  </span>
                </div>
                <div className="kp-meter-track">
                  <div className="kp-meter-fill" style={{ width: `${context.budgetSummary.utilizationPct}%` }} />
                </div>
              </div>
            )}

            <div className="kp-ag-kv-list">
              <div className="kp-ag-kv-row">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <FolderGit2 size={12} style={{ color: 'var(--kp-blue-bright)' }} />
                  <span>Project Scope</span>
                </span>
                <span className="kp-ag-truncate" style={{ maxWidth: 150, color: 'var(--cc-text)' }}>
                  {context.currentProject?.name || 'All Workspaces'}
                </span>
              </div>
              <div className="kp-ag-kv-row">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <GitBranch size={12} style={{ color: 'var(--cc-text-3)' }} />
                  <span>Repository</span>
                </span>
                <span className="cc-mono kp-ag-truncate" style={{ maxWidth: 150 }}>
                  {context.primaryRepo ? context.primaryRepo.fullName : 'Workspace root'}
                </span>
              </div>
              <div className="kp-ag-kv-row">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={12} style={{ color: 'var(--cc-accent)' }} />
                  <span>Brain Rules · Skills</span>
                </span>
                <span className="cc-mono">
                  {context.contextMemories.length} · {skills.length}
                </span>
              </div>
            </div>

            {context.primaryRepo && (
              <button
                type="button"
                className="kp-ag-subtle-btn"
                onClick={() => onOpenEditor(context.primaryRepo?.localPath)}
              >
                <FileCode2 size={12} />
                <span>Open in Code Editor</span>
              </button>
            )}
          </section>

          {/* Live Tool & Execution Activity Feed (Matching Kepler Reference Image!) */}
          {(context.projectRuns.length > 0 || context.activeSessions.length > 0) && (
            <section className="kp-ag-panel-sec">
              <div className="kp-ag-sec-head">
                <div className="kp-ag-sec-title">
                  <Wrench size={12} style={{ color: 'var(--kp-blue-bright)' }} />
                  <span>Tool Activity</span>
                </div>
                <button type="button" className="kp-ag-text-link" onClick={() => onNavigateView('runs')}>
                  View all
                </button>
              </div>
              <div className="kp-ag-tool-feed">
                {context.activeSessions.slice(0, 2).map((s) => (
                  <div key={`tool-s-${s.id}`} className="kp-ag-tool-row">
                    <span className="kp-ag-tool-verb cc-mono">Herdr</span>
                    <span className="kp-ag-truncate" style={{ color: 'var(--cc-text-2)' }}>
                      {s.cliName} · {s.paneId}
                    </span>
                    <span className={`kp-status-dot ${s.state === 'running' ? 'ok kp-ag-pulse' : 'info'}`} />
                  </div>
                ))}
                {context.projectRuns.slice(0, 3).map((run) => (
                  <div key={`tool-r-${run.id}`} className="kp-ag-tool-row">
                    <span className="kp-ag-tool-verb cc-mono">{run.provider || 'Exec'}</span>
                    <span className="kp-ag-truncate" style={{ color: 'var(--cc-text-2)' }}>
                      {run.summary || run.branch || run.id}
                    </span>
                    <span
                      className={`kp-status-dot ${
                        run.status === 'succeeded'
                          ? 'ok'
                          : run.status === 'failed'
                            ? 'danger'
                            : 'warn'
                      }`}
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Centralized Brain Memory Rules with Inline Authoring */}
          <section className="kp-ag-panel-sec">
            <div className="kp-ag-sec-head">
              <div className="kp-ag-sec-title">
                <span>Brain Memory</span>
                <span className="kp-ag-sec-pill">{context.contextMemories.length}</span>
              </div>
              {canManage && (
                <button
                  type="button"
                  className="kp-ag-text-link"
                  onClick={() => setShowMemoryForm((v) => !v)}
                >
                  {showMemoryForm ? 'Close' : '+ Add Rule'}
                </button>
              )}
            </div>

            {showMemoryForm && (
              <form className="kp-ag-inline-drawer" onSubmit={(e) => void handleAddMemoryRule(e)}>
                <input
                  aria-label="Memory rule title"
                  className="cc-input"
                  style={{ fontSize: 12 }}
                  required
                  placeholder="Rule title (e.g. Idempotent Ledger Writes)"
                  value={memTitle}
                  onChange={(e) => setMemTitle(e.target.value)}
                  autoFocus
                />
                <textarea
                  aria-label="Memory rule content"
                  className="cc-textarea"
                  rows={2}
                  required
                  style={{ fontSize: 12 }}
                  placeholder="Constraint or architectural decision all vertical agents must respect…"
                  value={memContent}
                  onChange={(e) => setMemContent(e.target.value)}
                />
                <button type="submit" className="kp-gold-cta" style={{ fontSize: 11.5 }} disabled={savingMem}>
                  <Check size={12} />
                  <span>{savingMem ? 'Storing…' : 'Store in Central Brain'}</span>
                </button>
              </form>
            )}

            {context.contextMemories.length === 0 ? (
              <p className="kp-empty-note">
                Add architectural rules so every vertical specialist shares Central Brain memory.
              </p>
            ) : (
              <div className="kp-ag-flat-list">
                {context.contextMemories.slice(0, 5).map((mem) => (
                  <div key={mem.id} className="kp-ag-flat-item">
                    <div className="kp-ag-flat-title">{mem.title}</div>
                    <div className="kp-ag-flat-sub">
                      {mem.content.length > 100 ? `${mem.content.slice(0, 100)}…` : mem.content}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Interactive Task Progress Checklist + Inline + Add Task */}
          <section className="kp-ag-panel-sec">
            <div className="kp-ag-sec-head">
              <div className="kp-ag-sec-title">
                <span>Tasks</span>
                <span className="kp-ag-sec-pill">
                  {context.doneTaskCount}/{context.projectTasks.length}
                </span>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                {canManage && context.currentProject && (
                  <button
                    type="button"
                    className="kp-ag-text-link"
                    onClick={() => setShowTaskForm((v) => !v)}
                  >
                    {showTaskForm ? 'Close' : '+ Task'}
                  </button>
                )}
                <button type="button" className="kp-ag-text-link" onClick={() => onNavigateView('tasks')}>
                  All
                </button>
              </div>
            </div>

            {context.projectTasks.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div className="kp-meter-track" style={{ flex: 1 }}>
                  <div className="kp-meter-fill" style={{ width: `${taskProgressPct}%` }} />
                </div>
                <span className="cc-mono" style={{ fontSize: 10.5, color: 'var(--cc-text-3)' }}>
                  {taskProgressPct}%
                </span>
              </div>
            )}

            {showTaskForm && context.currentProject && (
              <form className="kp-inline-form" onSubmit={(e) => void handleCreateQuickTask(e)}>
                <input
                  aria-label="New engineering task title"
                  className="cc-input"
                  style={{ fontSize: 12 }}
                  placeholder="New task title…"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  autoFocus
                  required
                />
                <button
                  type="submit"
                  className="kp-gold-cta"
                  style={{ padding: '0 9px', fontSize: 11.5 }}
                  disabled={savingTask || !newTaskTitle.trim()}
                >
                  <Plus size={11} />
                </button>
              </form>
            )}

            {context.projectTasks.length === 0 ? (
              <p className="kp-empty-note">No tasks in this workspace yet.</p>
            ) : (
              <div className="kp-ag-flat-list">
                {context.projectTasks.slice(0, 4).map((task) => {
                  const isDone = task.status === 'done';
                  return (
                    <div key={task.id} className="kp-ag-task-item">
                      <button
                        type="button"
                        className={`kp-task-check ${isDone ? 'done' : ''}`}
                        disabled={updatingTaskId === task.id}
                        aria-label={isDone ? `Mark ${task.title} in progress` : `Mark ${task.title} done`}
                        onClick={() => void handleToggleTask(task)}
                      >
                        {isDone && <Check size={11} />}
                      </button>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: 12,
                            color: isDone ? 'var(--cc-text-3)' : 'var(--cc-text)',
                            textDecoration: isDone ? 'line-through' : 'none',
                          }}
                        >
                          {task.title}
                        </div>
                        <div className="kp-meta-line">
                          <span className="cc-mono">{task.key}</span>
                          <span>·</span>
                          <span>{humanStatus(task.status)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Central Model Router */}
          <section className="kp-ag-panel-sec">
            <div className="kp-ag-sec-head">
              <div className="kp-ag-sec-title">
                <span>Model Router</span>
                <span className="kp-ag-sec-pill">{modelRoutes.length}</span>
              </div>
              <button type="button" className="kp-ag-text-link" onClick={() => onNavigateView('governor')}>
                Configure
              </button>
            </div>
            {modelRoutes.length === 0 ? (
              <p className="kp-empty-note">Configure planning and execution model routes in Governor.</p>
            ) : (
              <div className="kp-ag-flat-list">
                {modelRoutes.slice(0, 4).map((route) => (
                  <div key={route.id} className="kp-ag-flat-item">
                    <div className="kp-ag-kv-row">
                      <span className="kp-ag-truncate" style={{ color: 'var(--cc-text)', fontWeight: 500 }}>
                        {route.name}
                      </span>
                      <span
                        className="cc-mono"
                        style={{
                          fontSize: 10.5,
                          color: route.enabled ? 'var(--cc-ok)' : 'var(--cc-text-3)',
                          flexShrink: 0,
                        }}
                      >
                        {route.role}
                      </span>
                    </div>
                    <div className="cc-mono kp-ag-truncate" style={{ fontSize: 10.5, color: 'var(--cc-text-3)' }}>
                      {route.modelId}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Pending Governance Approvals Inline */}
          {context.totalPendingApprovals > 0 && (
            <section className="kp-ag-panel-sec">
              <div className="kp-ag-sec-head">
                <div className="kp-ag-sec-title">
                  <ShieldCheck size={13} style={{ color: 'var(--cc-accent)' }} />
                  <span>Pending Approvals</span>
                  <span className="kp-ag-badge warn">{context.totalPendingApprovals}</span>
                </div>
              </div>
              <div className="kp-ag-item-stack">
                {context.pendingWorkflowApprovals.slice(0, 3).map((wf) => (
                  <div key={wf.id} className="kp-ag-agent-tile live">
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{wf.title}</div>
                    <div className="kp-meta-line">{wf.repositoryFullName}</div>
                    {canApprove && (
                      <div className="kp-inline-actions" style={{ marginTop: 4 }}>
                        <button type="button" className="cc-btn cc-btn-primary cc-btn-sm" disabled={busy} onClick={() => onAuthorizeWorkflow(wf.id, 'approved')}>
                          <CheckCircle2 size={11} />
                          <span>Approve</span>
                        </button>
                        <button type="button" className="cc-btn cc-btn-sm" disabled={busy} onClick={() => onAuthorizeWorkflow(wf.id, 'rejected')}>
                          <XCircle size={11} />
                          <span>Reject</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {context.pendingApprovals.slice(0, 3).map((ap) => (
                  <div key={ap.id} className="kp-ag-agent-tile live">
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{ap.title}</div>
                    <div className="kp-meta-line">
                      <span>{ap.type.replaceAll('_', ' ')}</span>
                      <span>·</span>
                      <span style={{ color: 'var(--cc-accent)' }}>{ap.riskLevel} risk</span>
                    </div>
                    {canApprove && (
                      <div className="kp-inline-actions" style={{ marginTop: 4 }}>
                        <button type="button" className="cc-btn cc-btn-primary cc-btn-sm" disabled={decidingId === ap.id} onClick={() => void handleDecideApproval(ap.id, 'approved')}>
                          <CheckCircle2 size={11} />
                          <span>Approve</span>
                        </button>
                        <button type="button" className="cc-btn cc-btn-sm" disabled={decidingId === ap.id} onClick={() => void handleDecideApproval(ap.id, 'rejected')}>
                          <XCircle size={11} />
                          <span>Reject</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 4: INTERACTIVE SKILLS, TOOL POLICY GATES & LIVE MCP REGISTRY */}
      {activeTab === 'market' && (
        <div className="kp-ag-right-scroll">
          <section className="kp-ag-panel-sec">
            <div className="kp-ag-sec-head">
              <div className="kp-ag-sec-title">
                <Store size={13} style={{ color: 'var(--cc-accent)' }} />
                <span>Skills &amp; MCP Market</span>
              </div>
              <button type="button" className="kp-ag-text-link" onClick={onOpenMarket}>
                Full Market
              </button>
            </div>

            {/* Crisp 3-mode Market Sub-Switcher */}
            <div className="kp-ag-subtabs" role="tablist" aria-label="Market sections">
              <button
                type="button"
                role="tab"
                aria-selected={marketSub === 'skills'}
                className={`kp-ag-subtab ${marketSub === 'skills' ? 'active' : ''}`}
                onClick={() => setMarketSub('skills')}
              >
                <Sparkles size={11} />
                <span>Skills ({skills.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={marketSub === 'tools'}
                className={`kp-ag-subtab ${marketSub === 'tools' ? 'active' : ''}`}
                onClick={() => setMarketSub('tools')}
              >
                <Sliders size={11} />
                <span>Tools ({capabilities.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={marketSub === 'mcp'}
                className={`kp-ag-subtab ${marketSub === 'mcp' ? 'active' : ''}`}
                onClick={() => setMarketSub('mcp')}
              >
                <Plug size={11} />
                <span>MCP</span>
              </button>
            </div>

            {marketSub === 'skills' && (
              <input
                aria-label="Filter skills marketplace"
                className="ag-search"
                placeholder="Search skills, security, herdr…"
                value={marketFilter}
                onChange={(e) => setMarketFilter(e.target.value)}
              />
            )}
          </section>

          {marketSub === 'skills' && (
            <>
              <section className="kp-ag-panel-sec">
                <div className="kp-ag-sec-head">
                  <div className="kp-ag-sec-title">
                    <span>Installed Skills</span>
                    <span className="kp-ag-sec-pill">{filteredInstalledSkills.length}</span>
                  </div>
                </div>
                {filteredInstalledSkills.length === 0 ? (
                  <p className="kp-empty-note">Install skills below to equip vertical agents.</p>
                ) : (
                  <div className="kp-ag-flat-list">
                    {filteredInstalledSkills.slice(0, 6).map((skill) => (
                      <div key={skill.id} className="kp-ag-flat-item">
                        <div className="kp-ag-kv-row">
                          <span className="kp-ag-truncate" style={{ fontWeight: 600, color: 'var(--cc-text)' }}>
                            {skill.name}
                          </span>
                          <span
                            className="cc-mono"
                            style={{
                              fontSize: 10.5,
                              color: skill.trustStatus === 'approved' ? 'var(--cc-ok)' : 'var(--cc-accent)',
                            }}
                          >
                            {skill.trustStatus}
                          </span>
                        </div>
                        <div className="kp-meta-line">
                          <span className="cc-mono">{skill.slug}</span>
                          <span>·</span>
                          <span>{skill.category}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="kp-ag-panel-sec">
                <div className="kp-ag-sec-head">
                  <div className="kp-ag-sec-title">
                    <span>Ready to Install</span>
                    <span className="kp-ag-sec-pill">{filteredCuratedSkills.length}</span>
                  </div>
                </div>
                {filteredCuratedSkills.length === 0 ? (
                  <p className="kp-empty-note">All curated skills installed. Open Full Market to publish SKILL.md modules.</p>
                ) : (
                  <div className="kp-ag-flat-list">
                    {filteredCuratedSkills.slice(0, 5).map((bp) => (
                      <div key={bp.slug} className="kp-ag-flat-item">
                        <div className="kp-ag-kv-row">
                          <span style={{ fontWeight: 600, color: 'var(--cc-text)' }}>{bp.name}</span>
                          <button
                            type="button"
                            className="kp-ag-install-btn"
                            disabled={installingSlug === bp.slug || !canGovern}
                            onClick={() => void handleInstallBlueprint(bp)}
                          >
                            <Download size={10} />
                            <span>{installingSlug === bp.slug ? '…' : 'Install'}</span>
                          </button>
                        </div>
                        <div className="kp-ag-flat-sub">{bp.description}</div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {marketSub === 'tools' && (
            <section className="kp-ag-panel-sec">
              <div className="kp-ag-sec-head">
                <div className="kp-ag-sec-title">
                  <Cpu size={13} style={{ color: 'var(--kp-blue-bright)' }} />
                  <span>Capability Tool Gates</span>
                </div>
                <button type="button" className="kp-ag-text-link" disabled={busy} onClick={onProbeCapabilities}>
                  Probe
                </button>
              </div>
              <div className="kp-ag-kv-list" style={{ marginBottom: 4 }}>
                <div className="kp-ag-kv-row">
                  <span>Live Engines</span>
                  <span className="cc-mono">
                    {latestCapabilities
                      ? `${latestCapabilities.connectedCount}/${latestCapabilities.totalCount}`
                      : `${connectedIntegrations.length} connected`}
                  </span>
                </div>
                <div className="kp-ag-kv-row">
                  <span>MCP Discovered Tools</span>
                  <span className="cc-mono">{mcpIntegration?.discoveredTools?.length ?? 0}</span>
                </div>
              </div>
              <div className="kp-ag-flat-list">
                {capabilities.slice(0, 5).map((cap) => (
                  <div key={cap.id} className="kp-ag-flat-item">
                    <div className="kp-ag-kv-row">
                      <span style={{ fontWeight: 600, color: 'var(--cc-text)' }}>{cap.providerName}</span>
                      <span
                        className="cc-mono"
                        style={{
                          fontSize: 10.5,
                          color: cap.status === 'connected' ? 'var(--cc-ok)' : 'var(--cc-text-3)',
                        }}
                      >
                        {cap.status}
                      </span>
                    </div>
                    {cap.tools.slice(0, 3).map((tool) => {
                      const key = `${cap.id}:${tool.name}`;
                      return (
                        <div key={tool.name} className="kp-ag-kv-row" style={{ marginTop: 3 }}>
                          <span className="cc-mono kp-ag-truncate" style={{ fontSize: 10.5, color: 'var(--cc-text-2)' }}>
                            {tool.name}
                          </span>
                          <button
                            type="button"
                            className={`kp-ag-policy-toggle ${tool.allowedByPolicy ? 'on' : 'off'}`}
                            disabled={!canGovern || togglingToolKey === key}
                            onClick={() => void handleToggleToolPolicy(cap.id, tool.name, !tool.allowedByPolicy)}
                          >
                            {tool.allowedByPolicy ? 'Allow' : 'Block'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </section>
          )}

          {marketSub === 'mcp' && (
            <section className="kp-ag-panel-sec">
              <form className="kp-inline-form" onSubmit={(e) => void handleSearchMcp(e)}>
                <input
                  aria-label="Search MCP server registry"
                  className="cc-input"
                  style={{ fontSize: 12 }}
                  placeholder="Search MCP (github, postgres, sentry)…"
                  value={mcpQuery}
                  onChange={(e) => setMcpQuery(e.target.value)}
                />
                <button
                  type="submit"
                  className="kp-gold-cta"
                  style={{ padding: '0 10px', fontSize: 11.5 }}
                  disabled={mcpSearching}
                >
                  <Search size={11} />
                </button>
              </form>
              {mcpResults.length === 0 ? (
                <p className="kp-empty-note">
                  Search the live MCP Registry for remote tool servers or open Full Market to explore OpenVSX IDE extensions.
                </p>
              ) : (
                <div className="kp-ag-flat-list">
                  {mcpResults.slice(0, 6).map((entry) => (
                    <div key={`${entry.name}-${entry.version}`} className="kp-ag-flat-item">
                      <div className="kp-ag-kv-row">
                        <span className="kp-ag-truncate" style={{ fontWeight: 600, color: 'var(--cc-text)' }}>
                          {entry.name}
                        </span>
                        <span className="cc-mono" style={{ fontSize: 10, color: 'var(--cc-accent)' }}>
                          v{entry.version}
                        </span>
                      </div>
                      {entry.description && <div className="kp-ag-flat-sub">{entry.description}</div>}
                    </div>
                  ))}
                </div>
              )}
              <button type="button" className="kp-ag-subtle-btn" onClick={onOpenMarket}>
                <ExternalLink size={12} />
                <span>Open Full Skills, MCP &amp; Plugins Store</span>
              </button>
            </section>
          )}
        </div>
      )}

      {/* TAB 5: PLUGINS & MCP LIVE TOGGLE DECK */}
      {activeTab === 'plugins' && (
        <div className="kp-ag-right-scroll">
          <section className="kp-ag-panel-sec">
            <div className="kp-ag-sec-head">
              <div className="kp-ag-sec-title">
                <Puzzle size={13} style={{ color: 'var(--cc-accent)' }} />
                <span>Installed Plugins</span>
                <span className="kp-ag-sec-pill">
                  {storePlugins.filter((p) => p.enabled).length}/{storePlugins.length}
                </span>
              </div>
              <button type="button" className="kp-ag-text-link" onClick={onOpenMarket}>
                Manage Store
              </button>
            </div>

            {storePlugins.length === 0 ? (
              <p className="kp-empty-note">
                No IDE/agent plugins installed yet. Open the Plugins &amp; Store catalog to install or create custom plugins.
              </p>
            ) : (
              <div className="kp-ag-flat-list">
                {storePlugins.map((plugin) => (
                  <div key={plugin.id} className="kp-ag-flat-item">
                    <div className="kp-ag-kv-row">
                      <span className="kp-ag-truncate" style={{ fontWeight: 600, color: 'var(--cc-text)' }}>
                        {plugin.name}
                      </span>
                      <button
                        type="button"
                        className={`kp-ag-policy-toggle ${plugin.enabled ? 'on' : 'off'}`}
                        disabled={!canGovern || togglingPluginId === plugin.id}
                        onClick={() => void handleTogglePluginItem(plugin)}
                      >
                        {togglingPluginId === plugin.id ? '…' : plugin.enabled ? 'Enabled' : 'Paused'}
                      </button>
                    </div>
                    <div className="kp-meta-line">
                      <span>{plugin.publisher}</span>
                      <span>·</span>
                      <span className="cc-mono">v{plugin.version}</span>
                      <span>·</span>
                      <span>{plugin.category}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="kp-ag-panel-sec">
            <div className="kp-ag-sec-head">
              <div className="kp-ag-sec-title">
                <Plug size={13} style={{ color: 'var(--kp-blue-bright)' }} />
                <span>MCP Servers</span>
                <span className="kp-ag-sec-pill">
                  {storeMcpServers.filter((s) => s.enabled).length}/{storeMcpServers.length}
                </span>
              </div>
              <button type="button" className="kp-ag-text-link" onClick={() => onChangeTab('market')}>
                Skills &amp; Registry
              </button>
            </div>

            {storeMcpServers.length === 0 ? (
              <p className="kp-empty-note">
                No MCP servers installed yet. Add custom or curated MCP servers in Plugins &amp; Store.
              </p>
            ) : (
              <div className="kp-ag-flat-list">
                {storeMcpServers.map((srv) => (
                  <div key={srv.id} className="kp-ag-flat-item">
                    <div className="kp-ag-kv-row">
                      <span className="kp-ag-truncate" style={{ fontWeight: 600, color: 'var(--cc-text)' }}>
                        {srv.name}
                      </span>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <button
                          type="button"
                          className="kp-ag-mini-btn"
                          disabled={!canGovern || probingMcpId === srv.id}
                          onClick={() => void handleProbeMcpItem(srv)}
                          title="Probe live MCP tools"
                        >
                          {probingMcpId === srv.id ? '…' : 'Probe'}
                        </button>
                        <button
                          type="button"
                          className={`kp-ag-policy-toggle ${srv.enabled ? 'on' : 'off'}`}
                          disabled={!canGovern || togglingMcpId === srv.id}
                          onClick={() => void handleToggleMcpItem(srv)}
                        >
                          {togglingMcpId === srv.id ? '…' : srv.enabled ? 'On' : 'Off'}
                        </button>
                      </div>
                    </div>
                    <div className="kp-meta-line">
                      <span className="cc-mono">{srv.transport}</span>
                      <span>·</span>
                      <span>{srv.tools.length} tools</span>
                      <span>·</span>
                      <span style={{ color: srv.status === 'connected' ? 'var(--cc-ok)' : srv.status === 'error' ? 'var(--cc-danger)' : 'var(--cc-text-3)' }}>
                        {srv.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button type="button" className="kp-ag-subtle-btn" onClick={onOpenMarket}>
              <Plus size={12} />
              <span>Add Plugins, Skills &amp; MCP Servers</span>
            </button>
          </section>
        </div>
      )}

      {/* 2. Antigravity / Kepler Reference Pinned Bottom Approvals Footer Bar */}
      {activeTab !== 'inspector' && (
        <button
          type="button"
          className={`kp-ag-approvals-bar ${context.totalPendingApprovals > 0 ? 'has-pending' : ''}`}
          onClick={() => {
            if (context.totalPendingApprovals > 0) onChangeTab('brain');
            else onNavigateView('approvals');
          }}
        >
          <span className="kp-ag-row-left">
            <ShieldCheck size={13} style={{ color: 'var(--cc-accent)' }} />
            <span>Approvals</span>
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {context.totalPendingApprovals > 0 ? (
              <span className="kp-ag-badge warn">{context.totalPendingApprovals} pending</span>
            ) : (
              <span className="kp-ag-conv-meta">All clear</span>
            )}
            <ChevronRight size={12} style={{ color: 'var(--cc-text-3)' }} />
          </span>
        </button>
      )}
    </aside>
  );
}
