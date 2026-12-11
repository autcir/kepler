import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  DEFAULT_LAYOUT_PREFS,
  LEFT_WIDTH_MAX,
  LEFT_WIDTH_MIN,
  RIGHT_WIDTH_MAX,
  RIGHT_WIDTH_MIN,
  TERMINAL_HEIGHT_MAX,
  TERMINAL_HEIGHT_MIN,
  clampLeftWidth,
  clampRightWidth,
  clampTerminalHeight,
  deriveRightContext,
  matchWorkspaceShortcut,
  parseLayoutPrefs,
  serializeLayoutPrefs,
  toggleNavGroup,
} from './workspaceLayout';
import { CURATED_KEPLER_SKILLS, filterSkillCatalog } from './skillCatalog';
import { BUILTIN_DYNAMIC_MODELS } from '../../../shared/storeCatalog';

test('width and height clampers enforce safe desktop bounds', () => {
  assert.equal(clampLeftWidth(50), LEFT_WIDTH_MIN);
  assert.equal(clampLeftWidth(900), LEFT_WIDTH_MAX);
  assert.equal(clampLeftWidth(290.6), 291);
  assert.equal(clampLeftWidth(Number.NaN), DEFAULT_LAYOUT_PREFS.leftWidth);

  assert.equal(clampRightWidth(100), RIGHT_WIDTH_MIN);
  assert.equal(clampRightWidth(999), RIGHT_WIDTH_MAX);
  assert.equal(clampRightWidth(380), 380);

  assert.equal(clampTerminalHeight(40), TERMINAL_HEIGHT_MIN);
  assert.equal(clampTerminalHeight(800), TERMINAL_HEIGHT_MAX);
  assert.equal(clampTerminalHeight(260), 260);
});

test('parseLayoutPrefs and serializeLayoutPrefs round-trip and sanitize invalid JSON', () => {
  assert.deepEqual(parseLayoutPrefs(null), DEFAULT_LAYOUT_PREFS);
  assert.deepEqual(parseLayoutPrefs('{not-valid-json'), DEFAULT_LAYOUT_PREFS);

  const customized = toggleNavGroup(
    {
      ...DEFAULT_LAYOUT_PREFS,
      leftOpen: false,
      leftWidth: 312,
      rightWidth: 420,
      rightTab: 'market',
      terminalOpen: true,
      terminalHeight: 280,
      focusedProjectId: 'proj-kepler',
      cliId: 'opencode',
    },
    'backoffice',
  );

  const raw = serializeLayoutPrefs(customized);
  const restored = parseLayoutPrefs(raw);
  assert.equal(restored.leftOpen, false);
  assert.equal(restored.leftWidth, 312);
  assert.equal(restored.rightWidth, 420);
  assert.equal(restored.rightTab, 'market');
  assert.equal(restored.terminalOpen, true);
  assert.equal(restored.terminalHeight, 280);
  assert.equal(restored.focusedProjectId, 'proj-kepler');
  assert.equal(restored.cliId, 'opencode');
  assert.equal(restored.collapsedGroups.backoffice, false);

  const clamped = parseLayoutPrefs(JSON.stringify({ leftWidth: 10, rightWidth: 9999, rightTab: 'bogus' }));
  assert.equal(clamped.leftWidth, LEFT_WIDTH_MIN);
  assert.equal(clamped.rightWidth, RIGHT_WIDTH_MAX);
  assert.equal(clamped.rightTab, DEFAULT_LAYOUT_PREFS.rightTab);
});

test('matchWorkspaceShortcut maps IDE keyboard shortcuts accurately', () => {
  const base = { key: '', metaKey: true, ctrlKey: false, shiftKey: false, altKey: false };
  assert.equal(matchWorkspaceShortcut({ ...base, key: 'k' }), 'palette');
  assert.equal(matchWorkspaceShortcut({ ...base, key: 'b' }), 'toggleLeft');
  assert.equal(matchWorkspaceShortcut({ ...base, key: '.' }), 'toggleRight');
  assert.equal(matchWorkspaceShortcut({ ...base, key: 'j' }), 'toggleTerminal');
  assert.equal(matchWorkspaceShortcut({ ...base, shiftKey: true, key: 'T' }), 'toggleThemes');
  assert.equal(matchWorkspaceShortcut({ ...base, metaKey: false, key: 'k' }), null);
  assert.equal(matchWorkspaceShortcut({ ...base, altKey: true, key: 'b' }), null);
});

test('deriveRightContext scopes agents, tasks, approvals, memory, files, and budgets to focused project', () => {
  const ctx = deriveRightContext({
    focusedProjectId: 'p2',
    activeView: 'mission_control',
    projects: [
      { id: 'p1', name: 'Core API', key: 'API', status: 'active', description: '', organizationId: 'o1', teamId: 't1', ownerId: 'u1', memberIds: [], createdAt: '', updatedAt: '' },
      { id: 'p2', name: 'Kepler IDE', key: 'KEP', status: 'active', description: '', organizationId: 'o1', teamId: 't1', ownerId: 'u1', memberIds: [], createdAt: '', updatedAt: '' },
    ],
    repositories: [
      { id: 'r1', projectId: 'p1', fullName: 'autcir/core-api', defaultBranch: 'main', provider: 'github', url: '', syncStatus: 'synced', createdAt: '', updatedAt: '' },
      { id: 'r2', projectId: 'p2', fullName: 'autcir/kepler', defaultBranch: 'feat/ide', provider: 'github', url: '', syncStatus: 'synced', createdAt: '', updatedAt: '' },
    ],
    agents: [
      { id: 'a1', assignedProjectId: 'p1', name: 'API Agent', type: 'coding', provider: 'herdr', status: 'running', capabilities: [], createdAt: '', updatedAt: '' },
      { id: 'a2', assignedProjectId: 'p2', name: 'Frontend Agent', type: 'coding', provider: 'herdr', status: 'running', capabilities: [], createdAt: '', updatedAt: '' },
    ],
    herdrSessions: [
      { id: 'hs-1', paneId: 'pane-1', title: 'Build sidebar', cliId: 'claude-code', cliName: 'Claude Code', projectId: 'p2', state: 'running', terminalBuffer: [], createdAt: '', updatedAt: '' },
      { id: 'hs-2', paneId: 'pane-2', title: 'Stopped session', cliId: 'codex-cli', cliName: 'Codex', projectId: 'p2', state: 'stopped', terminalBuffer: [], createdAt: '', updatedAt: '' },
    ],
    tasks: [
      { id: 't1', key: 'KEP-1', projectId: 'p2', title: 'Dual sidebar', description: '', status: 'in_progress', priority: 'high', createdBy: 'u1', createdAt: '', updatedAt: '' },
      { id: 't2', key: 'KEP-2', projectId: 'p2', title: 'Design tokens', description: '', status: 'done', priority: 'medium', createdBy: 'u1', createdAt: '', updatedAt: '' },
      { id: 't3', key: 'API-1', projectId: 'p1', title: 'Other task', description: '', status: 'todo', priority: 'low', createdBy: 'u1', createdAt: '', updatedAt: '' },
    ],
    runs: [
      { id: 'run-1', agentId: 'a2', projectId: 'p2', summary: 'Active run', status: 'running', createdAt: '', updatedAt: '' },
    ],
    approvals: [
      { id: 'ap-1', projectId: 'p2', title: 'Deploy Kepler', type: 'deployment', riskLevel: 'medium', status: 'pending', requesterName: 'u1', requesterType: 'user', resource: 'kepler', context: '', rationale: '', evidence: [], createdAt: '' },
      { id: 'ap-2', projectId: 'p1', title: 'Deploy API', type: 'deployment', riskLevel: 'high', status: 'pending', requesterName: 'u1', requesterType: 'user', resource: 'api', context: '', rationale: '', evidence: [], createdAt: '' },
    ],
    closedLoopWorkflows: [],
    plans: [],
    memoryEntries: [
      { id: 'm1', projectId: 'p2', scope: 'project', type: 'architecture', title: 'Navy Gold Tokens', content: 'Use deep navy and gold', confidence: 0.95, source: 'brain', author: 'u1', version: 1, status: 'active', evidenceRefs: [], createdAt: '', updatedAt: '' },
    ],
    documents: [
      { id: 'd1', projectId: 'p2', title: 'IDE Architecture ADR', category: 'adr', sourceOfTruth: 'repository', content: '', updatedBy: 'u1', createdAt: '', updatedAt: '' },
    ],
    budgets: [
      { id: 'b1', scopeName: 'Org Budget', scope: 'organization', scopeId: 'o1', monthlyLimitUsd: 200, spentUsd: 50, alertThresholdPct: 80, status: 'healthy', updatedAt: '' },
    ],
  });

  assert.equal(ctx.currentProject?.id, 'p2');
  assert.equal(ctx.branchName, 'feat/ide');
  assert.equal(ctx.projectAgents.length, 1);
  assert.equal(ctx.activeSessions.length, 1);
  assert.equal(ctx.openTaskCount, 1);
  assert.equal(ctx.inProgressTaskCount, 1);
  assert.equal(ctx.doneTaskCount, 1);
  assert.equal(ctx.activeRunCount, 1);
  assert.equal(ctx.totalPendingApprovals, 1);
  assert.equal(ctx.contextMemories.length, 1);
  assert.equal(ctx.fileReferences.some((f) => f.label === 'autcir/kepler'), true);
  assert.equal(ctx.fileReferences.some((f) => f.label === 'IDE Architecture ADR'), true);
  assert.equal(ctx.budgetSummary.utilizationPct, 25);
});

test('filterSkillCatalog filters curated skills by slug, category, and keyword', () => {
  assert.equal(filterSkillCatalog(CURATED_KEPLER_SKILLS, '').length, CURATED_KEPLER_SKILLS.length);
  const securityMatches = filterSkillCatalog(CURATED_KEPLER_SKILLS, 'security');
  assert.equal(securityMatches.some((s) => s.slug === 'rbac-security-auditor'), true);
  const herdrMatches = filterSkillCatalog(CURATED_KEPLER_SKILLS, 'herdr');
  assert.equal(herdrMatches.some((s) => s.slug === 'herdr-parallel-refactor'), true);
  assert.equal(filterSkillCatalog(CURATED_KEPLER_SKILLS, 'nonexistent-xyz').length, 0);
});

test('plugins right tab persists cleanly and auto dynamic model is first choice', () => {
  const saved = parseLayoutPrefs(serializeLayoutPrefs({ ...DEFAULT_LAYOUT_PREFS, rightTab: 'plugins' }));
  assert.equal(saved.rightTab, 'plugins');
  assert.equal(BUILTIN_DYNAMIC_MODELS[0]?.id, 'auto');
});
