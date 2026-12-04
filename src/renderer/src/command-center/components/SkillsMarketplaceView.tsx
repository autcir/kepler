import { useMemo, useState, type FormEvent, type ReactElement } from 'react';
import {
  CheckCircle2,
  Download,
  Package,
  Plug,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { AgentSkill, CapabilityRegistryEntry } from '../../../../shared/commandCenter';
import type { McpRegistryEntry, OpenVsxExtension } from '../../../../shared/workspaceTools';
import { api } from '../apiClient';
import { CURATED_KEPLER_SKILLS, filterSkillCatalog, type CuratedSkillBlueprint } from '../skillCatalog';

export interface SkillsMarketplaceViewProps {
  skills: AgentSkill[];
  capabilities: CapabilityRegistryEntry[];
  canGovern: boolean;
  onRefreshGovernor: () => Promise<void>;
  onToast: (msg: string) => void;
}

type MarketSection = 'skills' | 'mcp' | 'policies' | 'extensions';

export function SkillsMarketplaceView({
  skills,
  capabilities,
  canGovern,
  onRefreshGovernor,
  onToast,
}: SkillsMarketplaceViewProps): ReactElement {
  const [section, setSection] = useState<MarketSection>('skills');
  const [query, setQuery] = useState('');
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [showAuthorForm, setShowAuthorForm] = useState(false);

  // Author custom SKILL.md state
  const [slug, setSlug] = useState('');
  const [skillName, setSkillName] = useState('');
  const [skillCategory, setSkillCategory] = useState('Engineering');
  const [skillDesc, setSkillDesc] = useState('');
  const [skillMarkdown, setSkillMarkdown] = useState(
    '# Custom Agent Skill\n\n## Instructions\n- Verify inputs and run automated checks before completing.\n',
  );

  // MCP & OpenVSX search state
  const [mcpQuery, setMcpQuery] = useState('');
  const [mcpResults, setMcpResults] = useState<McpRegistryEntry[]>([]);
  const [mcpSearching, setMcpSearching] = useState(false);
  const [vsxQuery, setVsxQuery] = useState('');
  const [vsxResults, setVsxResults] = useState<OpenVsxExtension[]>([]);
  const [vsxSearching, setVsxSearching] = useState(false);

  const installedBySlug = useMemo(() => {
    const map = new Map<string, AgentSkill>();
    for (const s of skills) map.set(s.slug, s);
    return map;
  }, [skills]);

  const filteredInstalled = useMemo(() => filterSkillCatalog(skills, query), [skills, query]);
  const filteredCurated = useMemo(() => filterSkillCatalog(CURATED_KEPLER_SKILLS, query), [query]);

  async function handleInstallBlueprint(bp: CuratedSkillBlueprint): Promise<void> {
    setBusySlug(bp.slug);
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
      await onRefreshGovernor();
      onToast(`Installed & enabled skill "${bp.name}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Skill installation failed');
    } finally {
      setBusySlug(null);
    }
  }

  async function handleAuthorSkill(e: FormEvent): Promise<void> {
    e.preventDefault();
    const cleanName = skillName.trim();
    const cleanSlug = (slug.trim() || cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).slice(0, 60);
    if (!cleanName || !cleanSlug || !skillMarkdown.trim()) {
      onToast('Provide a skill name, slug, and SKILL.md instructions.');
      return;
    }
    setBusySlug(cleanSlug);
    try {
      const res = await api.ingestAgentSkill({
        slug: cleanSlug,
        name: cleanName,
        description: skillDesc.trim() || `${cleanName} specialist workflow skill`,
        version: '1.0.0',
        category: skillCategory.trim() || 'Engineering',
        sourceType: 'local_skill_md',
        markdownBody: skillMarkdown,
      });
      if (canGovern && res.skill.trustStatus !== 'approved') {
        await api.reviewAgentSkill(res.skill.id, 'approve');
      }
      setSlug('');
      setSkillName('');
      setSkillDesc('');
      setShowAuthorForm(false);
      await onRefreshGovernor();
      onToast(`Published skill "${cleanName}" to Kepler Market`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to publish skill');
    } finally {
      setBusySlug(null);
    }
  }

  async function handleReviewSkill(skill: AgentSkill, decision: 'approve' | 'quarantine' | 'deprecate'): Promise<void> {
    setBusySlug(skill.id);
    try {
      await api.reviewAgentSkill(skill.id, decision);
      await onRefreshGovernor();
      onToast(`Skill "${skill.name}" marked ${decision}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Review failed');
    } finally {
      setBusySlug(null);
    }
  }

  async function handleToggleToolPolicy(
    capId: string,
    toolName: string,
    patch: { allowedByPolicy?: boolean; requiresApproval?: boolean },
  ): Promise<void> {
    setBusySlug(`${capId}:${toolName}`);
    try {
      await api.updateCapabilityToolPolicy(capId, toolName, patch);
      await onRefreshGovernor();
      onToast(`Updated policy for ${toolName}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Policy update failed');
    } finally {
      setBusySlug(null);
    }
  }

  async function handleSearchMcp(e: FormEvent): Promise<void> {
    e.preventDefault();
    setMcpSearching(true);
    try {
      const res = await api.searchMcpRegistry(mcpQuery.trim());
      setMcpResults(res.entries || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'MCP registry search failed');
    } finally {
      setMcpSearching(false);
    }
  }

  async function handleSearchVsx(e: FormEvent): Promise<void> {
    e.preventDefault();
    setVsxSearching(true);
    try {
      const res = await api.searchOpenVsx(vsxQuery.trim());
      setVsxResults(res.entries || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'OpenVSX search failed');
    } finally {
      setVsxSearching(false);
    }
  }

  const approvedCount = skills.filter((s) => s.trustStatus === 'approved').length;

  return (
    <div className="kp-market-page">
      <div className="kp-market-inner">
        <header className="kp-market-header">
          <div>
            <h1 className="kp-home-title">Kepler Skills, MCP &amp; Capabilities Market</h1>
            <p className="kp-home-meta">
              <span>{approvedCount} approved skills</span>
              <span>·</span>
              <span>{capabilities.length} capability engines</span>
              <span>·</span>
              <span>Governed by Central Brain Policy Authority</span>
            </p>
          </div>
          <div className="kp-home-actions">
            {canGovern && (
              <button
                type="button"
                className="kp-gold-cta"
                onClick={() => {
                  setSection('skills');
                  setShowAuthorForm((v) => !v);
                }}
              >
                <Plus size={13} />
                <span>{showAuthorForm ? 'Close Authoring' : 'Publish Skill (.md)'}</span>
              </button>
            )}
          </div>
        </header>

        {/* Clean segmented tabs */}
        <div className="kp-market-tabs" role="tablist" aria-label="Marketplace categories">
          <button
            type="button"
            role="tab"
            aria-selected={section === 'skills'}
            className={`kp-mode-tab ${section === 'skills' ? 'active' : ''}`}
            onClick={() => setSection('skills')}
          >
            <Sparkles size={13} />
            <span>Agent Skills ({skills.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'policies'}
            className={`kp-mode-tab ${section === 'policies' ? 'active' : ''}`}
            onClick={() => setSection('policies')}
          >
            <Sliders size={13} />
            <span>Capability Tools ({capabilities.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'mcp'}
            className={`kp-mode-tab ${section === 'mcp' ? 'active' : ''}`}
            onClick={() => setSection('mcp')}
          >
            <Plug size={13} />
            <span>MCP Registry</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'extensions'}
            className={`kp-mode-tab ${section === 'extensions' ? 'active' : ''}`}
            onClick={() => setSection('extensions')}
          >
            <Package size={13} />
            <span>IDE Extensions</span>
          </button>
        </div>

        {/* SECTION 1: AGENT SKILLS */}
        {section === 'skills' && (
          <>
            {showAuthorForm && (
              <form className="kp-composer-surface" onSubmit={(e) => void handleAuthorSkill(e)}>
                <div className="kp-section-kicker">
                  <span>Author &amp; Publish Custom SKILL.md</span>
                </div>
                <div className="kp-form-grid-3">
                  <label className="kp-field">
                    <span>Skill Name</span>
                    <input
                      className="cc-input"
                      required
                      placeholder="e.g. Postgres Index Optimizer"
                      value={skillName}
                      onChange={(e) => setSkillName(e.target.value)}
                    />
                  </label>
                  <label className="kp-field">
                    <span>Slug</span>
                    <input
                      className="cc-input cc-mono"
                      placeholder="postgres-index-optimizer"
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                    />
                  </label>
                  <label className="kp-field">
                    <span>Category</span>
                    <input
                      className="cc-input"
                      value={skillCategory}
                      onChange={(e) => setSkillCategory(e.target.value)}
                    />
                  </label>
                </div>
                <label className="kp-field">
                  <span>Description</span>
                  <input
                    className="cc-input"
                    placeholder="Concise summary of what this skill equips vertical agents to execute."
                    value={skillDesc}
                    onChange={(e) => setSkillDesc(e.target.value)}
                  />
                </label>
                <label className="kp-field">
                  <span>SKILL.md Specification</span>
                  <textarea
                    className="cc-textarea cc-mono"
                    rows={5}
                    required
                    value={skillMarkdown}
                    onChange={(e) => setSkillMarkdown(e.target.value)}
                  />
                </label>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="cc-btn" onClick={() => setShowAuthorForm(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="kp-gold-cta" disabled={busySlug !== null}>
                    <CheckCircle2 size={13} />
                    <span>Ingest &amp; Approve Skill</span>
                  </button>
                </div>
              </form>
            )}

            <div className="kp-market-search-row">
              <Search size={14} style={{ color: 'var(--cc-text-3)' }} />
              <input
                aria-label="Filter agent skills"
                className="kp-market-search-input"
                placeholder="Search installed skills and curated Kepler blueprints (security, herdr, ci, adr)…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            {/* Installed Registry Skills */}
            <section className="kp-market-section">
              <div className="kp-section-kicker">
                <span>Workspace Installed Skills ({filteredInstalled.length})</span>
              </div>
              {filteredInstalled.length === 0 ? (
                <p className="kp-empty-note">
                  No custom skills installed yet. Install any curated Kepler skill blueprint below or publish your own SKILL.md.
                </p>
              ) : (
                <div className="kp-market-grid">
                  {filteredInstalled.map((skill) => (
                    <article key={skill.id} className="kp-market-card">
                      <div className="kp-agent-card-top">
                        <strong style={{ fontSize: 13 }}>{skill.name}</strong>
                        <span
                          className="cc-mono"
                          style={{
                            fontSize: 11,
                            color:
                              skill.trustStatus === 'approved'
                                ? 'var(--cc-ok)'
                                : skill.trustStatus === 'quarantined'
                                  ? 'var(--cc-danger)'
                                  : 'var(--cc-accent)',
                          }}
                        >
                          {skill.trustStatus}
                        </span>
                      </div>
                      <p className="kp-market-desc">{skill.description}</p>
                      <div className="kp-meta-line">
                        <span className="cc-mono">{skill.slug}</span>
                        <span>·</span>
                        <span>{skill.category}</span>
                        <span>·</span>
                        <span className="cc-mono">v{skill.version}</span>
                      </div>
                      {canGovern && (
                        <div className="kp-inline-actions" style={{ marginTop: 4 }}>
                          {skill.trustStatus !== 'approved' && (
                            <button
                              type="button"
                              className="cc-btn cc-btn-primary cc-btn-sm"
                              disabled={busySlug === skill.id}
                              onClick={() => void handleReviewSkill(skill, 'approve')}
                            >
                              <ShieldCheck size={12} />
                              <span>Approve</span>
                            </button>
                          )}
                          {skill.trustStatus !== 'quarantined' && (
                            <button
                              type="button"
                              className="cc-btn cc-btn-sm"
                              disabled={busySlug === skill.id}
                              onClick={() => void handleReviewSkill(skill, 'quarantine')}
                            >
                              <ShieldAlert size={12} />
                              <span>Quarantine</span>
                            </button>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Curated Kepler Skill Blueprints */}
            <section className="kp-market-section">
              <div className="kp-section-kicker">
                <span>Curated Kepler Agent Skill Blueprints ({filteredCurated.length})</span>
              </div>
              <div className="kp-market-grid">
                {filteredCurated.map((bp) => {
                  const installed = installedBySlug.get(bp.slug);
                  return (
                    <article key={bp.slug} className="kp-market-card">
                      <div className="kp-agent-card-top">
                        <strong style={{ fontSize: 13 }}>{bp.name}</strong>
                        <span className="cc-mono" style={{ fontSize: 11, color: 'var(--kp-blue-bright)' }}>
                          {bp.verticalHint}
                        </span>
                      </div>
                      <p className="kp-market-desc">{bp.description}</p>
                      <div className="kp-meta-line">
                        <span>{bp.category}</span>
                        <span>·</span>
                        <span className="cc-mono">{bp.tools.join(' · ')}</span>
                      </div>
                      <div className="kp-inline-actions" style={{ marginTop: 4 }}>
                        {installed ? (
                          <span style={{ fontSize: 11.5, color: 'var(--cc-ok)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <CheckCircle2 size={12} />
                            Installed ({installed.trustStatus})
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="cc-btn cc-btn-primary cc-btn-sm"
                            disabled={busySlug === bp.slug || !canGovern}
                            onClick={() => void handleInstallBlueprint(bp)}
                          >
                            <Download size={12} />
                            <span>{busySlug === bp.slug ? 'Installing…' : 'Install Skill'}</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* SECTION 2: CAPABILITY TOOLS & POLICY GATES */}
        {section === 'policies' && (
          <section className="kp-market-section">
            <div className="kp-section-kicker">
              <span>Governed Capability Engines &amp; Tool Gates</span>
            </div>
            {capabilities.length === 0 ? (
              <p className="kp-empty-note">No capability engines registered yet.</p>
            ) : (
              <div className="kp-market-grid">
                {capabilities.map((cap) => (
                  <article key={cap.id} className="kp-market-card">
                    <div className="kp-agent-card-top">
                      <strong style={{ fontSize: 13 }}>{cap.providerName}</strong>
                      <span
                        className="cc-mono"
                        style={{
                          fontSize: 11,
                          color: cap.status === 'connected' ? 'var(--cc-ok)' : 'var(--cc-text-3)',
                        }}
                      >
                        {cap.status}
                      </span>
                    </div>
                    <div className="kp-meta-line">
                      <span>{cap.protocol}</span>
                      <span>·</span>
                      <span>{cap.tools.length} tool{cap.tools.length === 1 ? '' : 's'}</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                      {cap.tools.slice(0, 6).map((tool) => (
                        <div key={tool.name} className="kp-list-row" style={{ padding: '6px 9px' }}>
                          <div style={{ minWidth: 0 }}>
                            <div className="cc-mono" style={{ fontSize: 11.5 }}>{tool.name}</div>
                            <div className="kp-meta-line">
                              <span>{tool.riskLevel} risk</span>
                              <span>·</span>
                              <span>{tool.requiresApproval ? 'approval required' : 'auto-approved'}</span>
                            </div>
                          </div>
                          {canGovern && (
                            <button
                              type="button"
                              className="cc-btn cc-btn-sm"
                              disabled={busySlug === `${cap.id}:${tool.name}`}
                              onClick={() =>
                                void handleToggleToolPolicy(cap.id, tool.name, {
                                  allowedByPolicy: !tool.allowedByPolicy,
                                })
                              }
                            >
                              <Wrench size={11} />
                              <span>{tool.allowedByPolicy ? 'Allowed' : 'Blocked'}</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* SECTION 3: MCP REGISTRY */}
        {section === 'mcp' && (
          <section className="kp-market-section">
            <form className="kp-inline-form" onSubmit={(e) => void handleSearchMcp(e)}>
              <input
                className="cc-input"
                placeholder="Search official MCP Registry (github, postgres, linear, sentry, slack)…"
                value={mcpQuery}
                onChange={(e) => setMcpQuery(e.target.value)}
              />
              <button type="submit" className="kp-gold-cta" disabled={mcpSearching}>
                <Search size={13} />
                <span>{mcpSearching ? 'Searching…' : 'Search MCP'}</span>
              </button>
            </form>
            {mcpResults.length === 0 ? (
              <p className="kp-empty-note">
                Search the live Model Context Protocol registry to discover remote tool servers for your agents.
              </p>
            ) : (
              <div className="kp-market-grid">
                {mcpResults.map((entry) => (
                  <article key={`${entry.name}-${entry.version || ''}`} className="kp-market-card">
                    <div className="kp-agent-card-top">
                      <strong style={{ fontSize: 13 }}>{entry.name}</strong>
                      {entry.version && <span className="cc-mono" style={{ fontSize: 11, color: 'var(--cc-accent)' }}>v{entry.version}</span>}
                    </div>
                    {entry.description && <p className="kp-market-desc">{entry.description}</p>}
                    {entry.remote && (
                      <div className="kp-meta-line">
                        <span className="cc-mono">{entry.remote}</span>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* SECTION 4: IDE EXTENSIONS (OPENVSX) */}
        {section === 'extensions' && (
          <section className="kp-market-section">
            <form className="kp-inline-form" onSubmit={(e) => void handleSearchVsx(e)}>
              <input
                className="cc-input"
                placeholder="Search OpenVSX extensions (eslint, prettier, rust, docker, tailwind)…"
                value={vsxQuery}
                onChange={(e) => setVsxQuery(e.target.value)}
              />
              <button type="submit" className="kp-gold-cta" disabled={vsxSearching}>
                <Search size={13} />
                <span>{vsxSearching ? 'Searching…' : 'Search OpenVSX'}</span>
              </button>
            </form>
            {vsxResults.length === 0 ? (
              <p className="kp-empty-note">
                Search OpenVSX for language servers, linters, and developer extensions compatible with the workspace editor.
              </p>
            ) : (
              <div className="kp-market-grid">
                {vsxResults.map((ext) => {
                  const extId = `${ext.namespace}.${ext.name}`;
                  return (
                    <article key={extId} className="kp-market-card">
                      <div className="kp-agent-card-top">
                        <strong style={{ fontSize: 13 }}>{ext.title || ext.name}</strong>
                        <span className="cc-mono" style={{ fontSize: 11, color: 'var(--kp-blue-bright)' }}>{ext.version}</span>
                      </div>
                      {ext.description && <p className="kp-market-desc">{ext.description}</p>}
                      <div className="kp-meta-line">
                        <span>{ext.namespace}</span>
                        <span>·</span>
                        <span className="cc-mono">{extId}</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
