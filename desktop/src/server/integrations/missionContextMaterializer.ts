import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import type {
  Agent,
  AgentSkill,
  EngineeringVertical,
  MemoryEntry,
} from '../../shared/commandCenter';
import type {
  InstalledMcpServer,
  InstalledPlugin,
} from '../../shared/storeCatalog';
import { redactSecrets } from '../security';
import { parseSafeStdioCommand } from './mcpStdio';
import { type RulesBundle, renderRulesMarkdown } from './repoRules';

export interface MaterializeMissionContextInput {
  worktreeDir: string;
  missionTitle: string;
  objective: string;
  vertical?: EngineeringVertical;
  agent?: Agent;
  skills: AgentSkill[];
  mcps: InstalledMcpServer[];
  plugins: InstalledPlugin[];
  brainMemories: MemoryEntry[];
  extraConstraints?: string[];
  /** The owner's rules and the repository's rules and decisions, read at the start of the step (KS-5). */
  rules?: RulesBundle;
}

export interface MaterializedMissionContext {
  keplerDir: string;
  briefPath: string;
  brainRulesPath: string;
  mcpConfigPath?: string;
  ownerRulesPath?: string;
  skillFiles: string[];
  compactInitialPrompt: string;
}

/** MCP servers an agent may be given: enabled, well-formed, stdio commands on the safe list. */
export function buildApprovedMcpServers(mcps: InstalledMcpServer[]): Record<string, Record<string, unknown>> {
  const servers: Record<string, Record<string, unknown>> = {};
  for (const srv of mcps.filter((m) => m.enabled).slice(0, 12)) {
    if (srv.transport === 'http' && srv.endpointUrl) {
      servers[srv.slug] = {
        type: 'http',
        url: srv.endpointUrl,
        ...(srv.secretEnvVar ? { bearerTokenEnvVar: srv.secretEnvVar } : {}),
        tools: srv.tools,
      };
    } else if (srv.transport === 'stdio' && srv.command) {
      const parsed = parseSafeStdioCommand(srv.command);
      if (parsed.ok && parsed.executable && parsed.args) {
        servers[srv.slug] = {
          command: parsed.executable,
          args: parsed.args,
          ...(srv.secretEnvVar ? { env: { [srv.secretEnvVar]: `\${${srv.secretEnvVar}}` } } : {}),
        };
      }
    }
  }
  return servers;
}

function safeFileSlug(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'skill';
}

function ensureKeplerExcludedFromGit(worktreeDir: string): void {
  try {
    const dotGitPath = join(worktreeDir, '.git');
    if (!existsSync(dotGitPath)) return;
    let gitDir = dotGitPath;
    let commonDir = dotGitPath;
    try {
      const content = readFileSync(dotGitPath, 'utf8').trim();
      if (content.startsWith('gitdir:')) {
        const target = content.slice('gitdir:'.length).trim();
        gitDir = resolve(worktreeDir, target);
        // A linked worktree lives in <common>/.git/worktrees/<name>; git only reads the common exclude file.
        commonDir = dirname(dirname(gitDir));
      }
    } catch {
      // .git is a normal directory
    }
    const excludePath = join(commonDir, 'info', 'exclude');
    mkdirSync(dirname(excludePath), { recursive: true });
    const existing = existsSync(excludePath) ? readFileSync(excludePath, 'utf8') : '';
    const additions: string[] = [];
    if (!existing.includes('.kepler/')) additions.push('.kepler/');
    if (!existing.includes('.mcp.json')) additions.push('.mcp.json');
    if (additions.length > 0) {
      const suffix = existing.endsWith('\n') || existing.length === 0 ? '' : '\n';
      writeFileSync(excludePath, `${existing}${suffix}# Kepler materialized mission context\n${additions.join('\n')}\n`, 'utf8');
    }
  } catch {
    // Non-git directory or read-only metadata; safe to skip
  }
}

/**
 * Materializes 100% of the verticalized agent's Dynamic Stack directly inside the isolated
 * Herdr mission worktree (`.kepler/MISSION_BRIEF.md`, `.kepler/BRAIN_RULES.md`,
 * `.kepler/skills/*.md`, and `.kepler/mcp.json`), preventing prompt truncation and enabling
 * Claude Code, Codex CLI, OpenCode, and Gemini CLI to consume full project rules & skills.
 */
export function materializeMissionContext(
  input: MaterializeMissionContextInput,
): MaterializedMissionContext {
  const root = resolve(input.worktreeDir);
  const keplerDir = resolve(root, '.kepler');
  if (!keplerDir.startsWith(root + sep)) {
    throw new Error('Materialized context directory escaped worktree boundary.');
  }
  const skillsDir = join(keplerDir, 'skills');
  mkdirSync(skillsDir, { recursive: true });

  // 1. Write full Agent Skills (.kepler/skills/<slug>.md)
  const skillFiles: string[] = [];
  for (const skill of input.skills.slice(0, 16)) {
    const fileName = `${safeFileSlug(skill.slug)}.md`;
    const filePath = join(skillsDir, fileName);
    const md = [
      `# Skill: ${skill.name} (${skill.slug} v${skill.version})`,
      '',
      skill.description,
      '',
      (skill.verificationCriteria?.length ?? 0) > 0
        ? `## Verification Criteria\n${(skill.verificationCriteria ?? []).map((c) => `- ${c}`).join('\n')}\n`
        : '',
      '## Instructions',
      redactSecrets(skill.markdownBody || skill.description),
      '',
    ].join('\n');
    writeFileSync(filePath, md, 'utf8');
    skillFiles.push(`.kepler/skills/${fileName}`);
  }

  // 2. Write full Brain Best Practices, Lessons Learned & Architecture Rules (.kepler/BRAIN_RULES.md)
  const brainRulesPath = join(keplerDir, 'BRAIN_RULES.md');
  const priorityOrder: Record<string, number> = {
    security_guardrail: 1,
    best_practice: 2,
    lesson_learned: 3,
    coding_convention: 4,
    architecture: 5,
    architecture_decision: 6,
    engineering_decision: 7,
  };
  const sortedMemories = [...input.brainMemories]
    .filter((m) => m.status !== 'invalidated')
    .sort((a, b) => (priorityOrder[a.type] ?? 50) - (priorityOrder[b.type] ?? 50))
    .slice(0, 40);

  const brainMd = [
    '# Kepler Central Brain — Best Practices, Lessons Learned & Architecture Rules',
    '',
    sortedMemories.length === 0
      ? '_No project-specific Brain rules recorded yet._'
      : sortedMemories
          .map(
            (m) =>
              `## [${m.type}] ${m.title}\n- Source: ${m.source} (v${m.version}, confidence=${m.confidence})\n\n${redactSecrets(m.content)}\n`,
          )
          .join('\n'),
  ].join('\n');
  writeFileSync(brainRulesPath, brainMd, 'utf8');

  // 3. Write Multi-CLI MCP Configuration (.kepler/mcp.json — env references only, zero plaintext secrets)
  let mcpConfigPath: string | undefined;
  const enabledMcps = input.mcps.filter((m) => m.enabled);
  const mcpServersObj = buildApprovedMcpServers(input.mcps);
  if (Object.keys(mcpServersObj).length > 0) {
    // Informational copy for the agent to read. It is never loaded as configuration: the launch uses a
    // protected file outside the worktree (protectedMcpConfig.ts), and no `.mcp.json` is written here.
    mcpConfigPath = join(keplerDir, 'mcp.json');
    writeFileSync(mcpConfigPath, JSON.stringify({ mcpServers: mcpServersObj }, null, 2), 'utf8');
  }

  // 3b. Owner rules and repository decisions (.kepler/OWNER_RULES.md), read before the first edit.
  let ownerRulesPath: string | undefined;
  if (input.rules && (input.rules.sources.length > 0 || input.rules.searched.length > 0)) {
    ownerRulesPath = join(keplerDir, 'OWNER_RULES.md');
    writeFileSync(ownerRulesPath, renderRulesMarkdown(input.rules), 'utf8');
  }

  // 4. Write Master Mission Brief (.kepler/MISSION_BRIEF.md)
  const briefPath = join(keplerDir, 'MISSION_BRIEF.md');
  const briefSections: string[] = [
    `# Mission Brief: ${input.missionTitle}`,
    '',
    '## Primary Objective',
    redactSecrets(input.objective),
    '',
  ];

  if (input.vertical) {
    briefSections.push(
      `## Assigned Engineering Vertical: ${input.vertical.code} ${input.vertical.name}`,
      input.vertical.mission,
      '',
      '### Operating Instructions',
      redactSecrets(input.vertical.operatingInstructions),
      '',
      input.vertical.completionCriteria.length > 0
        ? `### Completion Criteria\n${input.vertical.completionCriteria.map((c) => `- ${c}`).join('\n')}\n`
        : '',
    );
  }

  if (input.agent) {
    briefSections.push(
      `## Verticalized Agent Profile: ${input.agent.name}`,
      `- Role: ${input.agent.type} · Capabilities: ${input.agent.capabilities.join(', ') || 'general'}`,
      input.agent.systemPrompt ? `\n### Agent System Instructions\n${redactSecrets(input.agent.systemPrompt)}\n` : '',
    );
  }

  if (skillFiles.length > 0) {
    briefSections.push(
      '## Active Agent Skills (Read Before Editing)',
      ...skillFiles.map((f) => `- \`${f}\``),
      '',
    );
  }

  if (input.plugins.length > 0) {
    briefSections.push(
      '## Active IDE Plugins & Verification Expectations',
      ...input.plugins.map((p) => `- **${p.name}** (${p.capabilities.join(', ')}): ${p.description}`),
      '',
    );
  }

  if (enabledMcps.length > 0) {
    briefSections.push(
      '## Enabled MCP Servers (`.kepler/mcp.json`)',
      ...enabledMcps.map((m) => `- **${m.name}** (${m.transport}): ${m.tools.slice(0, 8).join(', ') || 'standard tools'}`),
      '',
    );
  }

  if (input.extraConstraints && input.extraConstraints.length > 0) {
    briefSections.push(
      '## Additional Guardrails',
      ...input.extraConstraints.map((c) => `- ${c}`),
      '',
    );
  }

  if (ownerRulesPath) {
    briefSections.push(
      '## Owner Rules and Decisions (Read First)',
      `Read \`.kepler/OWNER_RULES.md\` (${input.rules?.sources.length ?? 0} source(s), ${input.rules?.lessons.length ?? 0} blocked command rule(s)) before the first edit. Do not ask the owner what is already decided there.`,
      '',
    );
  }

  briefSections.push(
    '## Central Brain Rules',
    `Read \`.kepler/BRAIN_RULES.md\` (${sortedMemories.length} rule(s) & lessons learned) before finalizing your implementation.`,
    '',
  );

  writeFileSync(briefPath, briefSections.filter(Boolean).join('\n'), 'utf8');
  ensureKeplerExcludedFromGit(root);

  const compactInitialPrompt = [
    `Mission: ${input.missionTitle}.`,
    `Read .kepler/MISSION_BRIEF.md${ownerRulesPath ? ', .kepler/OWNER_RULES.md' : ''} and .kepler/BRAIN_RULES.md${skillFiles.length > 0 ? ` plus ${skillFiles.join(', ')}` : ''} for complete instructions, skills, and project best practices.`,
    `Objective: ${redactSecrets(input.objective).slice(0, 1200)}`,
    'Work inside this isolated git worktree, verify with tests/typecheck, and summarize changed files and verification results.',
  ].join('\n');

  return {
    keplerDir,
    briefPath,
    brainRulesPath,
    mcpConfigPath,
    ownerRulesPath,
    skillFiles,
    compactInitialPrompt,
  };
}
