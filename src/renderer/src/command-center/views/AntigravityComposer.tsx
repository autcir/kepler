import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
} from 'react';
import {
  Activity,
  ArrowUp,
  BookOpen,
  Bot,
  Brain,
  Check,
  ChevronDown,
  Cpu,
  GitBranch,
  Layers,
  LayoutGrid,
  Mic,
  MicOff,
  Paperclip,
  Plug,
  Plus,
  Puzzle,
  ShieldCheck,
  Slash,
  Sparkles,
  Square,
  Store,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import type { ClientBrainAttachment } from '../apiClient';
import type {
  Agent,
  AgentSkill,
  EngineeringVertical,
  HerdrCliProfile,
  ModelRoute,
  Repository,
} from '../../../../shared/commandCenter';
import {
  BUILTIN_DYNAMIC_MODELS,
  type InstalledMcpServer,
  type InstalledPlugin,
} from '../../../../shared/storeCatalog';
import {
  detectComposerTrigger,
  filterMentions,
  filterSlashWorkflows,
  type MentionItem,
  type SlashWorkflowItem,
} from '../agentManagerHelpers';

export type ComposerMode = 'planning' | 'fast';
type OpenPopover = null | 'quick' | 'mode' | 'model' | 'cli' | 'vertical' | 'agent' | 'stack';

interface Props {
  compact: boolean;
  busy: boolean;
  streaming?: boolean;
  canManage: boolean;
  composerMode: ComposerMode;
  onChangeMode: (mode: ComposerMode) => void;
  selectedModelId?: string;
  onChangeModelId?: (modelId: string, routeId?: string) => void;
  modelRoutes?: ModelRoute[];
  dockCliId: string;
  onChangeCliId: (cliId: string) => void;
  selectedVerticalId: string;
  onChangeVerticalId: (verticalId: string) => void;
  selectedAgentId?: string;
  onChangeAgentId?: (agentId: string) => void;
  dockPrompt: string;
  onChangePrompt: (prompt: string) => void;
  herdrCatalog: HerdrCliProfile[];
  verticals: EngineeringVertical[];
  repositories: Repository[];
  verticalCliBindings: Record<string, string>;
  agents?: Agent[];
  skills?: AgentSkill[];
  mcpServers?: InstalledMcpServer[];
  plugins?: InstalledPlugin[];
  activeSkillSlugs?: string[] | null;
  onToggleSkillSlug?: (slug: string) => void;
  activeMcpIds?: string[] | null;
  onToggleMcpId?: (id: string) => void;
  activePluginIds?: string[] | null;
  onTogglePluginId?: (id: string) => void;
  includeBestPractices?: boolean;
  onToggleBestPractices?: () => void;
  bestPracticesCount?: number;
  swarmReview?: boolean;
  onToggleSwarmReview?: () => void;
  attachments?: ClientBrainAttachment[];
  onChangeAttachments?: (next: ClientBrainAttachment[]) => void;
  onSelectRepoId: (repoId: string) => void;
  onSubmit: (overridePrompt?: string) => Promise<void>;
  onStopStream?: () => void;
  onSpawnSquad: () => Promise<void>;
  onProbeCapabilities: () => Promise<void>;
  onOpenMandateForm: () => void;
  onOpenAgentStudio?: (mode: 'agent' | 'vertical') => void;
  onOpenMarket?: () => void;
  onOpenRepoStudy?: () => void;
}

export function AntigravityComposer({
  compact,
  busy,
  streaming = false,
  canManage,
  composerMode,
  onChangeMode,
  selectedModelId = 'gemini-4-hydrogen',
  onChangeModelId,
  modelRoutes = [],
  dockCliId,
  onChangeCliId,
  selectedVerticalId,
  onChangeVerticalId,
  selectedAgentId = '',
  onChangeAgentId,
  dockPrompt,
  onChangePrompt,
  herdrCatalog,
  verticals,
  repositories,
  verticalCliBindings,
  agents = [],
  skills = [],
  mcpServers = [],
  plugins = [],
  activeSkillSlugs = null,
  onToggleSkillSlug,
  activeMcpIds = null,
  onToggleMcpId,
  activePluginIds = null,
  onTogglePluginId,
  includeBestPractices = true,
  onToggleBestPractices,
  bestPracticesCount = 0,
  swarmReview = false,
  onToggleSwarmReview,
  attachments = [],
  onChangeAttachments,
  onSelectRepoId,
  onSubmit,
  onStopStream,
  onSpawnSquad,
  onProbeCapabilities,
  onOpenMandateForm,
  onOpenAgentStudio,
  onOpenMarket,
  onOpenRepoStudy,
}: Props): ReactElement {
  const [openPopover, setOpenPopover] = useState<OpenPopover>(null);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [dismissedTrigger, setDismissedTrigger] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [listening, setListening] = useState(false);
  const cardRef = useRef<HTMLFormElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const promptRef = useRef(dockPrompt);
  promptRef.current = dockPrompt;

  type SpeechRecognitionCtor = new () => {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onresult: ((ev: { results: ArrayLike<{ 0?: { transcript?: string }; isFinal?: boolean }> }) => void) | null;
    onerror: (() => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
  };
  const speechCtor = useMemo(() => {
    if (typeof window === 'undefined') return undefined;
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    return w.SpeechRecognition ?? w.webkitSpeechRecognition;
  }, []);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup stop errors
      }
      recognitionRef.current = null;
    };
  }, []);

  const toggleVoiceDictation = () => {
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
      setListening(false);
      return;
    }
    if (!speechCtor) return;
    const rec = new speechCtor();
    rec.lang = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const parts: string[] = [];
      for (let i = 0; i < ev.results.length; i += 1) {
        const res = ev.results[i];
        if (res?.isFinal && res[0]?.transcript) {
          parts.push(res[0].transcript.trim());
        }
      }
      const spoken = parts.join(' ').trim();
      if (spoken) {
        const base = promptRef.current.trim();
        onChangePrompt(base ? `${base} ${spoken}` : spoken);
      }
    };
    rec.onerror = () => {
      setListening(false);
      recognitionRef.current = null;
    };
    rec.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };
    recognitionRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
    }
  };

  const readFilesToAttachments = (fileList: FileList | File[]) => {
    if (!onChangeAttachments) return;
    const files = Array.from(fileList).slice(0, Math.max(0, 4 - attachments.length));
    for (const file of files) {
      if (file.size > 3_500_000) continue;
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        if (!base64) return;
        onChangeAttachments([
          ...attachments,
          {
            name: file.name || 'pasted-image.png',
            mimeType: file.type || 'text/plain',
            dataBase64: base64,
            sizeBytes: file.size,
          },
        ]);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDrop = (e: DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer?.files?.length) {
      readFilesToAttachments(e.dataTransfer.files);
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.files;
    if (items && items.length > 0) {
      readFilesToAttachments(items);
    }
  };

  const activeVertical = useMemo(
    () => verticals.find((v) => v.id === selectedVerticalId) ?? verticals[0],
    [verticals, selectedVerticalId],
  );
  const boundProfile = useMemo(
    () => herdrCatalog.find((c) => c.id === dockCliId),
    [herdrCatalog, dockCliId],
  );
  const selectedAgent = useMemo(
    () => agents.find((a) => a.id === selectedAgentId) ?? null,
    [agents, selectedAgentId],
  );
  const dynamicModels = useMemo(() => {
    const builtins = BUILTIN_DYNAMIC_MODELS.map((m) => ({
      id: m.id,
      label: m.label,
      provider: m.provider,
      summary: m.summary,
      routeId: undefined as string | undefined,
    }));
    const seen = new Set(builtins.map((b) => b.id));
    const extras = modelRoutes
      .filter((r) => r.enabled && !seen.has(r.modelId))
      .map((r) => ({
        id: r.modelId,
        label: r.name,
        provider: r.provider,
        summary: `${r.modelId} · ${r.role}`,
        routeId: r.id,
      }));
    return [...builtins, ...extras];
  }, [modelRoutes]);

  const activeModel = useMemo(
    () => dynamicModels.find((m) => m.id === selectedModelId) ?? dynamicModels[0],
    [dynamicModels, selectedModelId],
  );

  const approvedSkills = useMemo(() => skills.filter((s) => s.trustStatus === 'approved'), [skills]);
  const enabledMcps = useMemo(() => mcpServers.filter((m) => m.enabled), [mcpServers]);
  const enabledPlugins = useMemo(() => plugins.filter((p) => p.enabled), [plugins]);

  const activeSkillsCount = activeSkillSlugs === null ? approvedSkills.length : activeSkillSlugs.length;
  const activeMcpsCount = activeMcpIds === null ? enabledMcps.length : activeMcpIds.length;
  const activePluginsCount = activePluginIds === null ? enabledPlugins.length : activePluginIds.length;
  const totalDynamicStackCount = activeSkillsCount + activeMcpsCount + activePluginsCount + (includeBestPractices ? 1 : 0);

  const trigger = useMemo(() => detectComposerTrigger(dockPrompt), [dockPrompt]);
  const triggerSignature = trigger ? `${trigger.kind}:${trigger.startIndex}:${trigger.query}` : null;

  const slashItems = useMemo(
    () => (trigger?.kind === '/' ? filterSlashWorkflows(trigger.query) : []),
    [trigger],
  );

  const mentionItems = useMemo(() => {
    if (trigger?.kind !== '@') return [];
    const base = filterMentions(trigger.query, verticals, herdrCatalog, repositories);
    const q = trigger.query.trim().toLowerCase();
    const extra: MentionItem[] = [];
    for (const a of agents) {
      if (!q || a.name.toLowerCase().includes(q) || a.provider.toLowerCase().includes(q)) {
        extra.push({
          kind: 'vertical',
          id: a.assignedVerticalIds[0] || selectedVerticalId,
          token: `@${a.name.replace(/\s+/g, '-')}`,
          label: a.name,
          meta: `Custom Agent · ${a.provider} (${a.model || 'default'})`,
        });
      }
    }
    for (const s of skills.slice(0, 8)) {
      if (!q || s.slug.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)) {
        extra.push({
          kind: 'repo',
          id: '',
          token: `@skill:${s.slug}`,
          label: s.name,
          meta: `Skill · ${s.category} (${s.trustStatus})`,
        });
      }
    }
    return [...extra.slice(0, 4), ...base].slice(0, 10);
  }, [trigger, verticals, herdrCatalog, repositories, agents, skills, selectedVerticalId]);

  const autocompleteVisible =
    Boolean(trigger) &&
    triggerSignature !== dismissedTrigger &&
    ((trigger?.kind === '/' && slashItems.length > 0) ||
      (trigger?.kind === '@' && mentionItems.length > 0));

  useEffect(() => {
    setHighlightIdx(0);
  }, [triggerSignature]);

  useEffect(() => {
    if (!openPopover) return;
    const handleOutside = (e: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [openPopover]);

  const applySlashWorkflow = (wf: SlashWorkflowItem) => {
    setDismissedTrigger(null);
    setOpenPopover(null);
    if (wf.mode === 'action') {
      onChangePrompt('');
      if (wf.actionId === 'spawn_squad') void onSpawnSquad();
      else if (wf.actionId === 'probe') void onProbeCapabilities();
      else if (wf.actionId === 'mandate') onOpenMandateForm();
      return;
    }
    onChangeMode(wf.mode);
    if (wf.verticalId) onChangeVerticalId(wf.verticalId);
    onChangePrompt(wf.templatePrompt || '');
    textareaRef.current?.focus();
  };

  const applyMention = (item: MentionItem) => {
    if (!trigger) return;
    const prefix = dockPrompt.slice(0, trigger.startIndex);
    const nextText = `${prefix}${item.token} `;
    onChangePrompt(nextText);
    setDismissedTrigger(null);
    if (item.kind === 'vertical' && item.id) onChangeVerticalId(item.id);
    else if (item.kind === 'cli' && item.id) onChangeCliId(item.id);
    else if (item.kind === 'repo' && item.id) onSelectRepoId(item.id);
    textareaRef.current?.focus();
  };

  const insertTriggerChar = (ch: '/' | '@') => {
    setOpenPopover(null);
    const trimmed = dockPrompt;
    const next = trimmed.length === 0 || /\s$/.test(trimmed) ? `${trimmed}${ch}` : `${trimmed} ${ch}`;
    onChangePrompt(next);
    setDismissedTrigger(null);
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (autocompleteVisible && trigger) {
      const count = trigger.kind === '/' ? slashItems.length : mentionItems.length;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightIdx((idx) => (idx + 1) % count);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightIdx((idx) => (idx - 1 + count) % count);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        if (trigger.kind === '/' && slashItems[highlightIdx]) {
          applySlashWorkflow(slashItems[highlightIdx]);
        } else if (trigger.kind === '@' && mentionItems[highlightIdx]) {
          applyMention(mentionItems[highlightIdx]);
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setDismissedTrigger(triggerSignature);
        return;
      }
    }

    if (e.key === 'Escape' && openPopover) {
      e.preventDefault();
      setOpenPopover(null);
      return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!busy && canManage && dockPrompt.trim()) {
        void onSubmit();
      }
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    setOpenPopover(null);
    void onSubmit();
  };

  return (
    <form
      ref={cardRef}
      className={`ag-composer-card${dragging ? ' dragging' : ''}`}
      onSubmit={handleFormSubmit}
      onDragOver={(e) => {
        e.preventDefault();
        if (!dragging) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      {/* Live / Slash Workflow or @ Mention Autocomplete Menu */}
      {autocompleteVisible && trigger && (
        <div
          className="ag-autocomplete"
          role="listbox"
          aria-label={trigger.kind === '/' ? 'Slash workflows' : 'Context mentions'}
        >
          <div className="ag-autocomplete-head">
            <span>
              {trigger.kind === '/' ? 'DevOps Slash Workflows' : 'Mention Repo, Vertical Agent, or Herdr CLI'}
            </span>
            <span className="cc-mono">↑↓ · Enter · Esc</span>
          </div>
          {trigger.kind === '/'
            ? slashItems.map((wf, idx) => (
                <button
                  key={wf.command}
                  type="button"
                  role="option"
                  aria-selected={idx === highlightIdx}
                  className={`ag-autocomplete-item ${idx === highlightIdx ? 'active' : ''}`}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applySlashWorkflow(wf);
                  }}
                >
                  <div className="ag-autocomplete-main">
                    <span className="ag-autocomplete-cmd">{wf.command}</span>
                    <span className="ag-autocomplete-title">{wf.title}</span>
                  </div>
                  <div className="ag-autocomplete-desc">{wf.description}</div>
                </button>
              ))
            : mentionItems.map((item, idx) => (
                <button
                  key={`${item.kind}-${item.token}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={idx === highlightIdx}
                  className={`ag-autocomplete-item ${idx === highlightIdx ? 'active' : ''}`}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applyMention(item);
                  }}
                >
                  <div className="ag-autocomplete-main">
                    <span className="ag-autocomplete-cmd">{item.token}</span>
                    <span className="ag-autocomplete-title">{item.label}</span>
                  </div>
                  <div className="ag-autocomplete-desc">{item.meta}</div>
                </button>
              ))}
        </div>
      )}

      {/* + Quick Actions Popover */}
      {openPopover === 'quick' && (
        <div className="ag-popover-menu" style={{ left: 12 }} role="menu" aria-label="Quick DevOps actions">
          <div className="ag-popover-head">Quick DevOps Actions</div>
          <button
            type="button"
            className="ag-popover-item"
            disabled={busy || !canManage}
            onClick={() => {
              setOpenPopover(null);
              void onSpawnSquad();
            }}
          >
            <span className="ag-popover-item-left">
              <LayoutGrid size={14} />
              <span>
                <strong>Spawn 3-Agent Squad</strong>
                <span className="ag-popover-sub">V02 Backend · V03 Frontend · V04 Security in parallel</span>
              </span>
            </span>
          </button>
          <button
            type="button"
            className="ag-popover-item"
            disabled={busy}
            onClick={() => {
              setOpenPopover(null);
              void onProbeCapabilities();
            }}
          >
            <span className="ag-popover-item-left">
              <Activity size={14} />
              <span>
                <strong>Run Live Capability Probe</strong>
                <span className="ag-popover-sub">Verify vLLM, OSV, Trivy, OTLP, Herdr, EROS & GitHub</span>
              </span>
            </span>
          </button>
          <button
            type="button"
            className="ag-popover-item"
            onClick={() => {
              setOpenPopover(null);
              onOpenMandateForm();
            }}
          >
            <span className="ag-popover-item-left">
              <GitBranch size={14} />
              <span>
                <strong>Assign Permanent Mandate</strong>
                <span className="ag-popover-sub">Continuous Engineering Governor loop on a repository</span>
              </span>
            </span>
          </button>
          {onOpenAgentStudio && (
            <>
              <button
                type="button"
                className="ag-popover-item"
                onClick={() => {
                  setOpenPopover(null);
                  onOpenAgentStudio('agent');
                }}
              >
                <span className="ag-popover-item-left">
                  <Bot size={14} style={{ color: 'var(--cc-accent)' }} />
                  <span>
                    <strong>Create Specialized Agent</strong>
                    <span className="ag-popover-sub">Register a custom agent bound to Herdr CLI &amp; tools</span>
                  </span>
                </span>
              </button>
              <button
                type="button"
                className="ag-popover-item"
                onClick={() => {
                  setOpenPopover(null);
                  onOpenAgentStudio('vertical');
                }}
              >
                <span className="ag-popover-item-left">
                  <Layers size={14} style={{ color: 'var(--cc-accent)' }} aria-hidden="true" />
                  <span>
                    <strong>Verticalize Domain Specialist</strong>
                    <span className="ag-popover-sub">Create a new V-code specialist with Central Brain rules</span>
                  </span>
                </span>
              </button>
            </>
          )}
          {onOpenMarket && (
            <button
              type="button"
              className="ag-popover-item"
              onClick={() => {
                setOpenPopover(null);
                onOpenMarket();
              }}
            >
              <span className="ag-popover-item-left">
                <Store size={14} />
                <span>
                  <strong>Browse Skills &amp; MCP Market</strong>
                  <span className="ag-popover-sub">Install SKILL.md runbooks, MCP servers &amp; tool gates</span>
                </span>
              </span>
            </button>
          )}
          <button
            type="button"
            className="ag-popover-item"
            onClick={() => insertTriggerChar('/')}
          >
            <span className="ag-popover-item-left">
              <Slash size={14} />
              <span>
                <strong>Browse / Slash Workflows</strong>
                <span className="ag-popover-sub">/plan · /security-audit · /ci-triage · /release-check</span>
              </span>
            </span>
          </button>
        </div>
      )}

      {/* Planning / Fast Mode Popover */}
      {openPopover === 'mode' && (
        <div className="ag-popover-menu" style={{ left: 46 }} role="menu" aria-label="Select execution mode">
          <div className="ag-popover-head">Execution Mode</div>
          <button
            type="button"
            className={`ag-popover-item ${composerMode === 'planning' ? 'active' : ''}`}
            onClick={() => {
              onChangeMode('planning');
              setOpenPopover(null);
            }}
          >
            <span className="ag-popover-item-left">
              <Sparkles size={14} />
              <span>
                <strong>Make a plan</strong>
                <span className="ag-popover-sub">
                  Break the work into steps and assign them to agents.
                </span>
              </span>
            </span>
            {composerMode === 'planning' && <Check size={14} style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />}
          </button>
          <button
            type="button"
            className={`ag-popover-item ${composerMode === 'fast' ? 'active' : ''}`}
            onClick={() => {
              onChangeMode('fast');
              setOpenPopover(null);
            }}
          >
            <span className="ag-popover-item-left">
              <Zap size={14} />
              <span>
                <strong>Run directly</strong>
                <span className="ag-popover-sub">
                  Start one agent on the selected project and follow its output.
                </span>
              </span>
            </span>
            {composerMode === 'fast' && <Check size={14} style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />}
          </button>
        </div>
      )}

      {/* Dynamic Multi-Model Picker Popover (Mammouth.ai style) */}
      {openPopover === 'model' && (
        <div className="ag-popover-menu ag-popover-tall" style={{ left: 46 }} role="menu" aria-label="Select AI model">
          <div className="ag-popover-head">
            <span>Dynamic Model Switcher ({dynamicModels.length})</span>
            <span className="cc-mono">Mid-chat</span>
          </div>
          {dynamicModels.map((m) => {
            const active = m.id === activeModel?.id;
            return (
              <button
                key={`${m.id}-${m.routeId || 'builtin'}`}
                type="button"
                className={`ag-popover-item ${active ? 'active' : ''}`}
                onClick={() => {
                  onChangeModelId?.(m.id, m.routeId);
                  setOpenPopover(null);
                }}
              >
                <span className="ag-popover-item-left">
                  <Cpu size={13} style={{ color: 'var(--cc-accent)' }} />
                  <span>
                    <strong>{m.label}</strong>
                    <span className="ag-popover-sub">
                      {m.provider} · {m.summary}
                    </span>
                  </span>
                </span>
                {active && <Check size={14} style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />}
              </button>
            );
          })}
          {herdrCatalog.length > 0 && (
            <>
              <div className="ag-popover-head" style={{ marginTop: 6 }}>
                <span>Herdr CLI Engine ({boundProfile?.name || dockCliId})</span>
              </div>
              <button
                type="button"
                className="ag-popover-item"
                onClick={() => setOpenPopover('cli')}
              >
                <span className="ag-popover-item-left">
                  <Terminal size={13} />
                  <span>
                    <strong>Switch Herdr CLI Runtime…</strong>
                    <span className="ag-popover-sub">Active CLI: {boundProfile?.name || dockCliId}</span>
                  </span>
                </span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Dynamic Context Stack Popover (Skills, MCP, Plugins, Brain Best Practices) */}
      {openPopover === 'stack' && (
        <div className="ag-popover-menu ag-popover-tall kp-popover-responsive" style={{ left: 190, minWidth: 310 }} role="menu" aria-label="Dynamic agent context stack">
          <div className="ag-popover-head">
            <span>Dynamic Context Stack</span>
            <span className="cc-mono">Live per turn</span>
          </div>

          <button
            type="button"
            className={`ag-popover-item ${includeBestPractices ? 'active' : ''}`}
            onClick={() => onToggleBestPractices?.()}
          >
            <span className="ag-popover-item-left">
              <Brain size={13} style={{ color: 'var(--cc-accent)' }} />
              <span>
                <strong>Brain Best Practices &amp; Lessons ({bestPracticesCount})</strong>
                <span className="ag-popover-sub">Inject studied repo rules &amp; lessons learned</span>
              </span>
            </span>
            {includeBestPractices && <Check size={14} style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />}
          </button>

          {enabledMcps.length > 0 && (
            <>
              <div className="ag-popover-head" style={{ marginTop: 6 }}>
                <span>MCP Servers ({activeMcpsCount}/{enabledMcps.length})</span>
              </div>
              {enabledMcps.slice(0, 6).map((mcp) => {
                const isOn = activeMcpIds === null || activeMcpIds.includes(mcp.id);
                return (
                  <button
                    key={mcp.id}
                    type="button"
                    className={`ag-popover-item ${isOn ? 'active' : ''}`}
                    onClick={() => onToggleMcpId?.(mcp.id)}
                  >
                    <span className="ag-popover-item-left">
                      <Plug size={12} />
                      <span>
                        <strong>{mcp.name}</strong>
                        <span className="ag-popover-sub">{mcp.transport} · {mcp.tools.length} tools</span>
                      </span>
                    </span>
                    {isOn && <Check size={13} style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />}
                  </button>
                );
              })}
            </>
          )}

          {enabledPlugins.length > 0 && (
            <>
              <div className="ag-popover-head" style={{ marginTop: 6 }}>
                <span>IDE Plugins ({activePluginsCount}/{enabledPlugins.length})</span>
              </div>
              {enabledPlugins.slice(0, 6).map((plg) => {
                const isOn = activePluginIds === null || activePluginIds.includes(plg.id);
                return (
                  <button
                    key={plg.id}
                    type="button"
                    className={`ag-popover-item ${isOn ? 'active' : ''}`}
                    onClick={() => onTogglePluginId?.(plg.id)}
                  >
                    <span className="ag-popover-item-left">
                      <Puzzle size={12} />
                      <span>
                        <strong>{plg.name}</strong>
                        <span className="ag-popover-sub">{plg.capabilities.slice(0, 3).join(', ')}</span>
                      </span>
                    </span>
                    {isOn && <Check size={13} style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />}
                  </button>
                );
              })}
            </>
          )}

          {approvedSkills.length > 0 && (
            <>
              <div className="ag-popover-head" style={{ marginTop: 6 }}>
                <span>Active Skills ({activeSkillsCount}/{approvedSkills.length})</span>
              </div>
              {approvedSkills.slice(0, 6).map((sk) => {
                const isOn = activeSkillSlugs === null || activeSkillSlugs.includes(sk.slug);
                return (
                  <button
                    key={sk.id}
                    type="button"
                    className={`ag-popover-item ${isOn ? 'active' : ''}`}
                    onClick={() => onToggleSkillSlug?.(sk.slug)}
                  >
                    <span className="ag-popover-item-left">
                      <Sparkles size={12} />
                      <span>
                        <strong>{sk.name}</strong>
                        <span className="ag-popover-sub cc-mono">{sk.slug}</span>
                      </span>
                    </span>
                    {isOn && <Check size={13} style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />}
                  </button>
                );
              })}
            </>
          )}

          <div className="ag-popover-head" style={{ marginTop: 6 }}>
            <span>Manage Store &amp; Repo Study</span>
          </div>
          {onOpenMarket && (
            <button
              type="button"
              className="ag-popover-item"
              onClick={() => {
                setOpenPopover(null);
                onOpenMarket();
              }}
            >
              <span className="ag-popover-item-left">
                <Store size={12} />
                <span><strong>Open IDE Store</strong> <span className="ag-popover-sub">Themes · MCP · Plugins · Skills</span></span>
              </span>
            </button>
          )}
          {onOpenRepoStudy && (
            <button
              type="button"
              className="ag-popover-item"
              onClick={() => {
                setOpenPopover(null);
                onOpenRepoStudy();
              }}
            >
              <span className="ag-popover-item-left">
                <BookOpen size={12} />
                <span><strong>Study Codebase &amp; Lessons</strong> <span className="ag-popover-sub">Analyze repo patterns into Central Brain</span></span>
              </span>
            </button>
          )}
        </div>
      )}

      {/* 13 Herdr CLI Model Picker Popover */}
      {openPopover === 'cli' && (
        <div className="ag-popover-menu ag-popover-tall kp-popover-responsive" style={{ left: 120 }} role="menu" aria-label="Select Herdr CLI engine">
          <div className="ag-popover-head">
            <span>Herdr CLI Engine ({herdrCatalog.length})</span>
            <span className="cc-mono">Execution Fabric</span>
          </div>
          {herdrCatalog.map((cli) => {
            const active = cli.id === dockCliId;
            return (
              <button
                key={cli.id}
                type="button"
                className={`ag-popover-item ${active ? 'active' : ''}`}
                onClick={() => {
                  onChangeCliId(cli.id);
                  setOpenPopover(null);
                }}
              >
                <span className="ag-popover-item-left">
                  <Terminal size={13} />
                  <span>
                    <strong className="cc-mono" style={{ fontSize: 12 }}>{cli.name}</strong>
                    <span className="ag-popover-sub">
                      {cli.supportsSessionResume ? 'Full Session Resume' : 'Terminal State Only'} ·{' '}
                      {cli.binaryInstalledLocally ? `PATH ok` : cli.binary}
                    </span>
                  </span>
                </span>
                {active && <Check size={14} style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />}
              </button>
            );
          })}
        </div>
      )}

      {/* Custom Agent Persona Picker Popover */}
      {openPopover === 'agent' && agents.length > 0 && (
        <div className="ag-popover-menu ag-popover-tall kp-popover-responsive" style={{ left: 260 }} role="menu" aria-label="Select custom agent">
          <div className="ag-popover-head">
            <span>Custom Agents ({agents.length})</span>
          </div>
          <button
            type="button"
            className={`ag-popover-item ${!selectedAgentId ? 'active' : ''}`}
            onClick={() => {
              onChangeAgentId?.('');
              setOpenPopover(null);
            }}
          >
            <span className="ag-popover-item-left">
              <Sparkles size={13} />
              <span>
                <strong>Vertical Default</strong>
                <span className="ag-popover-sub">Use active vertical rules &amp; Central Brain routing</span>
              </span>
            </span>
            {!selectedAgentId && <Check size={14} style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />}
          </button>
          {agents.map((agent) => {
            const active = agent.id === selectedAgentId;
            return (
              <button
                key={agent.id}
                type="button"
                className={`ag-popover-item ${active ? 'active' : ''}`}
                onClick={() => {
                  onChangeAgentId?.(agent.id);
                  if (agent.assignedVerticalIds[0]) onChangeVerticalId(agent.assignedVerticalIds[0]);
                  setOpenPopover(null);
                }}
              >
                <span className="ag-popover-item-left">
                  <Bot size={13} style={{ color: 'var(--cc-accent)' }} />
                  <span>
                    <strong>{agent.name}</strong>
                    <span className="ag-popover-sub">
                      {agent.model} · {agent.assignedSkillSlugs?.length ?? 0} skills · {agent.assignedMcpServerIds?.length ?? 0} MCP
                    </span>
                  </span>
                </span>
                {active && <Check size={14} style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />}
              </button>
            );
          })}
        </div>
      )}

      {/* 12 Specialist Vertical Agent Picker Popover */}
      {openPopover === 'vertical' && (
        <div className="ag-popover-menu ag-popover-tall kp-popover-responsive" style={{ left: 220 }} role="menu" aria-label="Select specialist vertical agent">
          <div className="ag-popover-head">
            <span>Specialist Vertical Agents ({verticals.length})</span>
          </div>
          {verticals.map((v) => {
            const active = v.id === selectedVerticalId;
            const boundCli = herdrCatalog.find((c) => c.id === verticalCliBindings[v.id])?.name || 'Claude Code';
            return (
              <button
                key={v.id}
                type="button"
                className={`ag-popover-item ${active ? 'active' : ''}`}
                onClick={() => {
                  onChangeVerticalId(v.id);
                  setOpenPopover(null);
                }}
              >
                <span className="ag-popover-item-left">
                  <Layers size={13} />
                  <span>
                    <strong>
                      <span className="cc-mono" style={{ color: 'var(--cc-accent)', marginRight: 6 }}>
                        {v.code}
                      </span>
                      {v.name}
                    </strong>
                    <span className="ag-popover-sub">Bound CLI: {boundCli}</span>
                  </span>
                </span>
                {active && <Check size={14} style={{ color: 'var(--cc-accent)', flexShrink: 0 }} />}
              </button>
            );
          })}
        </div>
      )}

      {attachments.length > 0 && (
        <div className="kp-ag-attach-row" style={{ padding: '6px 12px 0' }}>
          {attachments.map((att, idx) => (
            <span key={`${att.name}-${idx}`} className="kp-ag-attach-chip">
              <Paperclip size={11} />
              <span className="kp-ag-truncate" style={{ maxWidth: 150 }}>{att.name}</span>
              <button
                type="button"
                className="kp-ag-attach-remove"
                aria-label={`Remove ${att.name}`}
                onClick={() => onChangeAttachments?.(attachments.filter((_, i) => i !== idx))}
              >
                <X size={10} />
              </button>
            </span>
          ))}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.ts,.tsx,.js,.jsx,.json,.md,.py,.go,.rs,.css,.html,.txt,.yml,.yaml"
        style={{ display: 'none' }}
        onChange={(e) => {
          if (e.target.files?.length) readFilesToAttachments(e.target.files);
          e.target.value = '';
        }}
      />

      <textarea
        ref={textareaRef}
        aria-label="Ask anything"
        className={`ag-composer-textarea ${compact ? 'compact' : ''}`}
        rows={compact ? 2 : 3}
        placeholder={
          composerMode === 'planning'
            ? 'Ask anything, @ to mention, / for workflows…'
            : 'Run a direct agent task in this workspace…'
        }
        value={dockPrompt}
        onChange={(e) => {
          onChangePrompt(e.target.value);
          setDismissedTrigger(null);
        }}
        onPaste={handlePaste}
        onKeyDown={handleKeyDown}
      />

      <div className="ag-composer-rows">
        {/* Row 1: Quiet workspace and model configuration controls */}
        <div className="ag-composer-row ag-composer-row--controls">
          <div className="ag-composer-row-group">
            <button
              type="button"
              className={`ag-plus-btn ${openPopover === 'quick' ? 'active' : ''}`}
              aria-label="Add context or actions"
              aria-expanded={openPopover === 'quick'}
              title="Actions, Squad, Custom Agents and Skills"
              onClick={() => setOpenPopover((p) => (p === 'quick' ? null : 'quick'))}
            >
              <Plus size={15} aria-hidden="true" />
            </button>

            <button
              type="button"
              className={`ag-picker-btn kp-touch-btn ${openPopover === 'mode' ? 'active' : ''}`}
              aria-label="Execution mode"
              aria-expanded={openPopover === 'mode'}
              onClick={() => setOpenPopover((p) => (p === 'mode' ? null : 'mode'))}
            >
              <span>{composerMode === 'planning' ? 'Plan' : 'Fast'}</span>
              <ChevronDown size={12} aria-hidden="true" />
            </button>

            <button
              type="button"
              className={`ag-picker-btn kp-touch-btn ${openPopover === 'model' ? 'active' : ''}`}
              aria-label="Dynamic AI model"
              aria-expanded={openPopover === 'model'}
              onClick={() => setOpenPopover((p) => (p === 'model' ? null : 'model'))}
            >
              <Cpu size={13} aria-hidden="true" />
              <span className="ag-picker-truncate">{activeModel?.label || 'Gemini 4 Hydrogen'}</span>
              <ChevronDown size={12} aria-hidden="true" />
            </button>

            {herdrCatalog.length > 0 && (
              <button
                type="button"
                className={`ag-picker-btn kp-touch-btn ${openPopover === 'cli' ? 'active' : ''}`}
                aria-label="Herdr CLI engine"
                aria-expanded={openPopover === 'cli'}
                title="Select Herdr CLI execution engine"
                onClick={() => setOpenPopover((p) => (p === 'cli' ? null : 'cli'))}
              >
                <Terminal size={13} aria-hidden="true" />
                <span className="ag-picker-truncate">{boundProfile?.name || dockCliId}</span>
                <ChevronDown size={12} aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              className={`ag-picker-btn kp-touch-btn ${openPopover === 'vertical' ? 'active' : ''}`}
              aria-label="Specialist agent"
              aria-expanded={openPopover === 'vertical'}
              onClick={() => setOpenPopover((p) => (p === 'vertical' ? null : 'vertical'))}
            >
              <span className="ag-picker-truncate">
                {selectedAgent ? selectedAgent.name : activeVertical?.name || 'Backend'}
              </span>
              <ChevronDown size={12} aria-hidden="true" />
            </button>

            {agents.length > 0 && onChangeAgentId && (
              <button
                type="button"
                className={`ag-picker-btn kp-touch-btn ${openPopover === 'agent' ? 'active' : ''}`}
                aria-label="Custom agent persona"
                aria-expanded={openPopover === 'agent'}
                title="Custom agent persona"
                onClick={() => setOpenPopover((p) => (p === 'agent' ? null : 'agent'))}
              >
                <Bot size={13} aria-hidden="true" />
                <ChevronDown size={12} aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              className={`ag-picker-btn kp-touch-btn ${openPopover === 'stack' ? 'active' : ''}`}
              aria-label="Dynamic context stack (Skills, MCP, Plugins, Brain)"
              aria-expanded={openPopover === 'stack'}
              title="Toggle active Skills, MCP Servers, Plugins and Best Practices"
              onClick={() => setOpenPopover((p) => (p === 'stack' ? null : 'stack'))}
            >
              <Plug size={12} aria-hidden="true" />
              <span className="ag-picker-truncate">Stack ({totalDynamicStackCount})</span>
              <ChevronDown size={12} aria-hidden="true" />
            </button>

            {composerMode === 'planning' && onToggleSwarmReview && (
              <button
                type="button"
                className={`ag-picker-btn kp-touch-btn ${swarmReview ? 'active' : ''}`}
                aria-pressed={swarmReview}
                title="Swarm Review: run an independent second-model critic pass and emit a Verification Walkthrough"
                onClick={onToggleSwarmReview}
              >
                <ShieldCheck size={12} aria-hidden="true" />
                <span>{swarmReview ? 'Swarm On' : 'Swarm'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Attachments & Voice on left, Stop / Send on right */}
        <div className="ag-composer-row">
          <div className="ag-composer-row-group">
            {onChangeAttachments && (
              <button
                type="button"
                className="ag-picker-btn kp-touch-btn"
                title="Attach image or file"
                aria-label="Attach file"
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip size={14} aria-hidden="true" />
                <span>{attachments.length > 0 ? `Attach (${attachments.length})` : 'Attach'}</span>
              </button>
            )}
            {speechCtor && (
              <button
                type="button"
                className={`ag-picker-btn kp-touch-btn ${listening ? 'active' : ''}`}
                aria-pressed={listening}
                aria-label={listening ? 'Stop voice dictation' : 'Voice dictation'}
                title={listening ? 'Stop voice dictation' : 'Dictate prompt by voice'}
                onClick={toggleVoiceDictation}
              >
                {listening ? (
                  <MicOff size={14} style={{ color: 'var(--cc-danger)' }} aria-hidden="true" />
                ) : (
                  <Mic size={14} aria-hidden="true" />
                )}
                <span>{listening ? 'Listening…' : 'Voice'}</span>
              </button>
            )}
            <span className="kp-topbar-label-hide-sm" style={{ fontSize: 12, color: 'var(--cc-text-3)', paddingLeft: 4 }}>
              Cmd+Enter to send
            </span>
          </div>

          <div className="ag-composer-right">
            {streaming && onStopStream ? (
              <button
                type="button"
                className="ag-send-circle ag-stop-btn"
                aria-label="Stop response"
                title="Stop generating"
                onClick={onStopStream}
              >
                <Square size={13} aria-hidden="true" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                className="ag-send-circle"
                aria-label="Send"
                title="Send (Cmd+Enter)"
                disabled={busy || !canManage || !dockPrompt.trim()}
              >
                <ArrowUp size={16} aria-hidden="true" />
                <span>Send</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
