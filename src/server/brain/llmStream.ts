import { GoogleGenAI, Type, type Content, type FunctionDeclaration, type Part } from '@google/genai';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { Response } from 'express';
import type {
  Agent,
  EngineeringVertical,
  MemoryEntry,
  ModelRoute,
  Project,
  Repository,
} from '../../shared/commandCenter';
import type { CommandCenterStore } from '../store';
import type { BrainArtifact, BrainToolTrace, RichBrainTurn } from '../sqliteStore';
import { redactSecrets, validateAndResolveExternalUrl } from '../security';
import { realtimeBus } from '../realtimeBus';

export interface BrainStreamAttachment {
  name: string;
  mimeType: string;
  dataBase64: string;
  sizeBytes: number;
}

export interface BrainStreamRequestInput {
  sessionId: string;
  prompt: string;
  projectId?: string;
  repositoryId?: string;
  verticalId?: string;
  agentId?: string;
  cliId?: string;
  mode?: 'plan' | 'execute';
  attachments?: BrainStreamAttachment[];
}

const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
const MAX_AGENTIC_TOOL_ROUNDS = 4;

function sendSse(res: Response, event: string, payload: unknown): void {
  if (res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function safeConfinedPath(baseDir: string, relPath: string): string | null {
  if (!relPath || relPath.includes('\0')) return null;
  if (relPath.startsWith('/') || relPath.startsWith('\\') || /^[a-zA-Z]:/.test(relPath)) {
    return null;
  }
  const base = resolve(baseDir);
  const candidate = resolve(base, relPath);
  if (candidate !== base && !candidate.startsWith(base + sep)) {
    return null;
  }
  return candidate;
}

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'out', 'build', '.next', '.playwright-cli', 'coverage']);

function collectWorkspaceFiles(rootDir: string, subDir = '', maxFiles = 60): string[] {
  const startDir = subDir ? safeConfinedPath(rootDir, subDir) : rootDir;
  if (!startDir || !existsSync(startDir)) return [];
  const results: string[] = [];

  function walk(dir: string, depth: number): void {
    if (depth > 4 || results.length >= maxFiles) return;
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of entries) {
      if (results.length >= maxFiles) break;
      if (SKIP_DIRS.has(name) || name.startsWith('.env')) continue;
      const full = join(dir, name);
      try {
        const st = statSync(full);
        if (st.isDirectory()) {
          walk(full, depth + 1);
        } else {
          results.push(relative(rootDir, full));
        }
      } catch {
        // Ignore unreadable entries
      }
    }
  }

  walk(startDir, 0);
  return results;
}

function searchCodebaseInRoot(
  rootDir: string,
  query: string,
  maxMatches = 25,
): Array<{ path: string; line: number; text: string }> {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const files = collectWorkspaceFiles(rootDir, '', 300);
  const hits: Array<{ path: string; line: number; text: string }> = [];
  for (const rel of files) {
    if (hits.length >= maxMatches) break;
    if (/\.(png|jpg|jpeg|gif|webp|ico|woff2?|ttf|sqlite|db|lock|pdf|zip)$/i.test(rel)) continue;
    const full = safeConfinedPath(rootDir, rel);
    if (!full) continue;
    try {
      const st = statSync(full);
      if (st.size > 250_000) continue;
      const content = readFileSync(full, 'utf8');
      if (!content.toLowerCase().includes(needle)) continue;
      const lines = content.split('\n');
      for (let i = 0; i < lines.length && hits.length < maxMatches; i++) {
        if (lines[i].toLowerCase().includes(needle)) {
          hits.push({ path: rel, line: i + 1, text: lines[i].trim().slice(0, 180) });
        }
      }
    } catch {
      // Ignore unreadable files
    }
  }
  return hits;
}

function parseArtifactsFromResponse(fullText: string): { cleanMarkdown: string; artifacts: BrainArtifact[] } {
  const artifacts: BrainArtifact[] = [];
  const blockRegex = /```kepler-artifact\s*([\s\S]*?)```/gi;
  let clean = fullText;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(fullText)) !== null) {
    const rawJson = match[1]?.trim();
    if (!rawJson) continue;
    try {
      const parsed = JSON.parse(rawJson) as Partial<BrainArtifact>;
      if (parsed && (parsed.kind === 'plan' || parsed.kind === 'diff' || parsed.kind === 'walkthrough')) {
        artifacts.push({
          id: parsed.id || `art-${randomUUID().slice(0, 8)}`,
          kind: parsed.kind,
          title: String(parsed.title || (parsed.kind === 'diff' ? 'Proposed Code Changes' : 'Execution Plan')),
          summary: String(parsed.summary || ''),
          steps: Array.isArray(parsed.steps)
            ? parsed.steps.map((s, idx) => ({
                id: s.id || `step-${idx + 1}`,
                title: String(s.title || `Step ${idx + 1}`),
                verticalCode: s.verticalCode ? String(s.verticalCode) : undefined,
                cliId: s.cliId ? String(s.cliId) : undefined,
                status: s.status === 'done' || s.status === 'running' || s.status === 'approved' ? s.status : 'pending',
              }))
            : undefined,
          diffs: Array.isArray(parsed.diffs)
            ? parsed.diffs.map((d, idx) => ({
                id: d.id || `hunk-${idx + 1}`,
                filePath: String(d.filePath || 'unknown'),
                summary: String(d.summary || 'Proposed edit'),
                before: String(d.before ?? ''),
                after: String(d.after ?? ''),
                status: 'pending',
              }))
            : undefined,
        });
        clean = clean.replace(match[0], '').trim();
      }
    } catch {
      // Leave malformed artifact block inline as markdown
    }
  }

  return { cleanMarkdown: clean, artifacts };
}

function resolveConfiguredModelRoutes(store: CommandCenterStore): Array<{ route: ModelRoute; apiKey: string }> {
  const routes = store.getState().modelRoutes.filter((r) => r.enabled && r.configured && r.endpointUrl);
  const resolved: Array<{ route: ModelRoute; apiKey: string }> = [];
  for (const route of routes) {
    const isAnthropic =
      String(route.provider) === 'anthropic' || (route.endpointUrl ?? '').toLowerCase().includes('anthropic.com');
    const secret =
      store.getModelRouteSecret(route.id) ||
      (isAnthropic ? process.env.ANTHROPIC_API_KEY?.trim() : undefined) ||
      (route.provider === 'openai_compatible' ? process.env.OPENAI_API_KEY?.trim() || process.env.INKLING_VLLM_API_KEY?.trim() : undefined) ||
      '';
    if (route.endpointUrl && (secret || route.provider === 'openai_compatible')) {
      resolved.push({ route, apiKey: secret });
    }
  }
  return resolved;
}

const SAFE_TOOL_CHECKS: Record<string, { bin: string; args: string[] }> = {
  'git status': { bin: 'git', args: ['status', '--short', '--branch'] },
  'git log': { bin: 'git', args: ['log', '-n', '10', '--oneline'] },
  'git diff --stat': { bin: 'git', args: ['diff', '--stat'] },
  'npm run lint': { bin: 'npm', args: ['run', 'lint'] },
  'npm run typecheck': { bin: 'npm', args: ['run', 'typecheck'] },
  'npm run test': { bin: 'npm', args: ['run', 'test'] },
  'npm run build': { bin: 'npm', args: ['run', 'build'] },
};

const WORKSPACE_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'list_workspace_files',
    description: 'List files inside the attached local project repository (optionally scoped to a relative subdirectory).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        subdir: { type: Type.STRING, description: 'Optional relative subdirectory path, e.g. "src/server".' },
      },
    },
  },
  {
    name: 'read_workspace_file',
    description: 'Read source code or configuration from a relative file path inside the attached repository.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        path: { type: Type.STRING, description: 'Relative path inside repository, e.g. "package.json" or "src/App.tsx".' },
        startLine: { type: Type.INTEGER, description: 'Optional 1-indexed start line.' },
        endLine: { type: Type.INTEGER, description: 'Optional 1-indexed end line.' },
      },
      required: ['path'],
    },
  },
  {
    name: 'search_codebase',
    description: 'Search for a symbol, function name, route, or text pattern across the attached repository.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Case-insensitive text or symbol to search for.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'git_status_and_diff',
    description: 'Inspect current git branch, modified files, and unified working tree diff in the attached repository.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'propose_file_edit',
    description: 'Propose a concrete code change to a file in the attached repository. Emits an interactive Diff Artifact that the user can inspect and apply in 1 click (with automatic Time-Travel Checkpoint).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        filePath: { type: Type.STRING, description: 'Relative path inside the attached repository.' },
        summary: { type: Type.STRING, description: 'Short 1-line description of what this edit does.' },
        before: { type: Type.STRING, description: 'Exact existing lines from the file to replace (leave empty for new file or append).' },
        after: { type: Type.STRING, description: 'Replacement or new code lines.' },
      },
      required: ['filePath', 'summary', 'after'],
    },
  },
  {
    name: 'run_workspace_check',
    description: 'Run an allowlisted verification command in the attached repository: "git status", "git log", "git diff --stat", "npm run lint", "npm run typecheck", "npm run test", or "npm run build".',
    parameters: {
      type: Type.OBJECT,
      properties: {
        command: { type: Type.STRING, description: 'One of the allowlisted check commands.' },
      },
      required: ['command'],
    },
  },
  {
    name: 'query_brain_memory',
    description: 'Search Kepler Central Brain memory rules, engineering policies, and knowledge documents.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        topic: { type: Type.STRING, description: 'Optional keyword to filter memory rules and knowledge docs.' },
      },
    },
  },
  {
    name: 'call_mcp_tool',
    description: 'Invoke a tool on a configured and verified HTTPS MCP server registered in Kepler Integrations.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        serverName: { type: Type.STRING, description: 'Name or ID of the configured MCP integration.' },
        toolName: { type: Type.STRING, description: 'MCP tool name to execute.' },
        argumentsJson: { type: Type.STRING, description: 'Optional JSON string of arguments for the MCP tool.' },
      },
      required: ['serverName', 'toolName'],
    },
  },
];

// OpenAI & Anthropic JSON-schema equivalents derived from the same tool set
const GENERIC_TOOL_SPECS: Array<{
  name: string;
  description: string;
  parameters: { type: 'object'; properties: Record<string, { type: string; description: string }>; required?: string[] };
}> = [
  {
    name: 'list_workspace_files',
    description: 'List files inside the attached local project repository.',
    parameters: {
      type: 'object',
      properties: { subdir: { type: 'string', description: 'Optional relative subdirectory path.' } },
    },
  },
  {
    name: 'read_workspace_file',
    description: 'Read source code from a relative file path inside the attached repository.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path inside repository.' },
        startLine: { type: 'integer', description: 'Optional 1-indexed start line.' },
        endLine: { type: 'integer', description: 'Optional 1-indexed end line.' },
      },
      required: ['path'],
    },
  },
  {
    name: 'search_codebase',
    description: 'Search for a symbol or text pattern across the attached repository.',
    parameters: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Case-insensitive text or symbol to search for.' } },
      required: ['query'],
    },
  },
  {
    name: 'git_status_and_diff',
    description: 'Inspect current git branch, modified files, and unified working tree diff.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'propose_file_edit',
    description: 'Propose an interactive diff artifact for a file inside the attached repository.',
    parameters: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Relative file path.' },
        summary: { type: 'string', description: 'Short 1-line summary of the change.' },
        before: { type: 'string', description: 'Exact existing lines to replace (optional).' },
        after: { type: 'string', description: 'Replacement lines.' },
      },
      required: ['filePath', 'summary', 'after'],
    },
  },
  {
    name: 'run_workspace_check',
    description: 'Run allowlisted check: git status, git log, git diff --stat, npm run lint, npm run typecheck, npm run test, npm run build.',
    parameters: {
      type: 'object',
      properties: { command: { type: 'string', description: 'Allowlisted check command.' } },
      required: ['command'],
    },
  },
  {
    name: 'query_brain_memory',
    description: 'Search Kepler Central Brain memory rules and engineering docs.',
    parameters: {
      type: 'object',
      properties: { topic: { type: 'string', description: 'Optional keyword.' } },
    },
  },
  {
    name: 'call_mcp_tool',
    description: 'Invoke a tool on a configured verified HTTPS MCP server.',
    parameters: {
      type: 'object',
      properties: {
        serverName: { type: 'string', description: 'MCP integration name or ID.' },
        toolName: { type: 'string', description: 'MCP tool name.' },
        argumentsJson: { type: 'string', description: 'Optional JSON string arguments.' },
      },
      required: ['serverName', 'toolName'],
    },
  },
];

async function executeAgentTool(
  toolName: string,
  rawArgs: Record<string, unknown>,
  ctx: {
    localRoot: string | null;
    repoFullName?: string;
    store: CommandCenterStore;
    project?: Project;
    vertical?: EngineeringVertical;
    emitArtifact: (artifact: BrainArtifact) => void;
  },
): Promise<{ output: Record<string, unknown>; label: string; summary: string; ok: boolean }> {
  const { localRoot, store, project, vertical, emitArtifact } = ctx;

  if (toolName === 'query_brain_memory') {
    const topic = typeof rawArgs.topic === 'string' ? rawArgs.topic.trim().toLowerCase() : '';
    const state = store.getState();
    const rules = state.memoryEntries
      .filter((m) => {
        const scoped =
          m.scope === 'organization' ||
          (project && m.projectId === project.id) ||
          (vertical && m.verticalId === vertical.id);
        if (!scoped) return false;
        if (!topic) return true;
        return `${m.title} ${m.content} ${m.type}`.toLowerCase().includes(topic);
      })
      .slice(0, 10)
      .map((m) => ({ title: m.title, type: m.type, content: m.content.slice(0, 500) }));
    const docs = state.documents
      .filter((d) => !topic || `${d.title} ${d.contentMarkdown}`.toLowerCase().includes(topic))
      .slice(0, 5)
      .map((d) => ({ title: d.title, category: d.category, excerpt: d.contentMarkdown.slice(0, 400) }));
    return {
      ok: true,
      label: `Brain memory${topic ? ` (${topic})` : ''}`,
      summary: `${rules.length} rules, ${docs.length} docs`,
      output: { rules, docs },
    };
  }

  if (toolName === 'call_mcp_tool') {
    const serverName = typeof rawArgs.serverName === 'string' ? rawArgs.serverName.trim() : '';
    const mcpTool = typeof rawArgs.toolName === 'string' ? rawArgs.toolName.trim() : '';
    if (!serverName || !mcpTool) {
      return {
        ok: false,
        label: 'MCP call',
        summary: 'Missing serverName or toolName',
        output: { error: 'Both serverName and toolName are required.' },
      };
    }
    const mcpInt = store
      .getState()
      .integrations.find(
        (i) =>
          (i.id === 'mcp' || i.name.toLowerCase().includes('mcp')) &&
          (i.id === serverName || i.name.toLowerCase() === serverName.toLowerCase() || i.name.toLowerCase().includes(serverName.toLowerCase())),
      );
    if (!mcpInt || !mcpInt.endpointUrl) {
      return {
        ok: false,
        label: `MCP ${serverName}:${mcpTool}`,
        summary: 'MCP server not configured',
        output: { error: `No configured MCP integration matching "${serverName}". Add one in Skills & MCP.` },
      };
    }
    const urlCheck = await validateAndResolveExternalUrl(mcpInt.endpointUrl, {
      allowPrivate: process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true',
    });
    if (!urlCheck.ok) {
      return {
        ok: false,
        label: `MCP ${mcpInt.name}:${mcpTool}`,
        summary: 'Endpoint blocked by security policy',
        output: { error: urlCheck.error },
      };
    }
    let parsedArgs: Record<string, unknown> = {};
    if (typeof rawArgs.argumentsJson === 'string' && rawArgs.argumentsJson.trim()) {
      try {
        parsedArgs = JSON.parse(rawArgs.argumentsJson) as Record<string, unknown>;
      } catch {
        return {
          ok: false,
          label: `MCP ${mcpInt.name}:${mcpTool}`,
          summary: 'Invalid JSON arguments',
          output: { error: 'argumentsJson must be valid JSON.' },
        };
      }
    }
    const secret = store.getIntegrationSecret(mcpInt.id);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const resp = await fetch(urlCheck.url.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(secret ? { Authorization: `Bearer ${secret}` } : {}),
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: randomUUID().slice(0, 8),
          method: 'tools/call',
          params: { name: mcpTool, arguments: parsedArgs },
        }),
        signal: controller.signal,
      });
      const text = redactSecrets(await resp.text()).slice(0, 8000);
      if (!resp.ok) {
        return {
          ok: false,
          label: `MCP ${mcpInt.name}:${mcpTool}`,
          summary: `HTTP ${resp.status}`,
          output: { error: `MCP server returned HTTP ${resp.status}: ${text.slice(0, 400)}` },
        };
      }
      return {
        ok: true,
        label: `MCP ${mcpInt.name}:${mcpTool}`,
        summary: `200 OK (${text.length} chars)`,
        output: { server: mcpInt.name, tool: mcpTool, response: text },
      };
    } catch (err) {
      return {
        ok: false,
        label: `MCP ${mcpInt.name}:${mcpTool}`,
        summary: 'Request failed or timed out',
        output: { error: err instanceof Error ? redactSecrets(err.message) : 'MCP call failed' },
      };
    } finally {
      clearTimeout(timer);
    }
  }

  if (!localRoot) {
    return {
      ok: false,
      label: `${toolName} (no checkout)`,
      summary: 'No local repository attached to this workspace project yet.',
      output: { error: 'No local repository checkout attached to this project. Ask the user to attach a local checkout.' },
    };
  }

  if (toolName === 'list_workspace_files') {
    const subdir = typeof rawArgs.subdir === 'string' ? rawArgs.subdir.trim() : '';
    const files = collectWorkspaceFiles(localRoot, subdir, 80);
    return {
      ok: true,
      label: subdir ? `List ${subdir}/` : 'List workspace files',
      summary: `${files.length} files`,
      output: { root: ctx.repoFullName ?? 'local', subdir: subdir || '.', files },
    };
  }

  if (toolName === 'read_workspace_file') {
    const relPath = typeof rawArgs.path === 'string' ? rawArgs.path.trim() : '';
    if (!relPath || relPath.includes('.env')) {
      return {
        ok: false,
        label: `Read ${relPath || 'file'}`,
        summary: 'Path rejected by security confinement',
        output: { error: 'Invalid or restricted path' },
      };
    }
    const safePath = safeConfinedPath(localRoot, relPath);
    if (!safePath || !existsSync(safePath) || !statSync(safePath).isFile()) {
      return {
        ok: false,
        label: `Read ${relPath}`,
        summary: 'File not found',
        output: { error: `File not found: ${relPath}` },
      };
    }
    const raw = readFileSync(safePath, 'utf8');
    const lines = raw.split('\n');
    const startLine = typeof rawArgs.startLine === 'number' && rawArgs.startLine >= 1 ? Math.floor(rawArgs.startLine) : 1;
    const endLine =
      typeof rawArgs.endLine === 'number' && rawArgs.endLine >= startLine
        ? Math.min(lines.length, Math.floor(rawArgs.endLine))
        : Math.min(lines.length, startLine + 199);
    const snippet = lines
      .slice(startLine - 1, endLine)
      .map((line, i) => `${startLine + i}: ${line}`)
      .join('\n')
      .slice(0, 12_000);
    return {
      ok: true,
      label: `Read ${relPath}`,
      summary: `Lines ${startLine}–${endLine} of ${lines.length}`,
      output: { path: relPath, totalLines: lines.length, startLine, endLine, content: redactSecrets(snippet) },
    };
  }

  if (toolName === 'search_codebase') {
    const q = typeof rawArgs.query === 'string' ? rawArgs.query.trim() : '';
    const hits = searchCodebaseInRoot(localRoot, q, 25);
    return {
      ok: true,
      label: `Search "${q.slice(0, 32)}"`,
      summary: `${hits.length} matches`,
      output: { query: q, matches: hits },
    };
  }

  if (toolName === 'propose_file_edit') {
    const filePath = typeof rawArgs.filePath === 'string' ? rawArgs.filePath.trim() : '';
    const summary = typeof rawArgs.summary === 'string' ? rawArgs.summary.trim().slice(0, 160) : 'Proposed code edit';
    const before = typeof rawArgs.before === 'string' ? rawArgs.before : '';
    const after = typeof rawArgs.after === 'string' ? rawArgs.after : '';
    if (!filePath || filePath.includes('.env') || filePath.includes('.git/')) {
      return {
        ok: false,
        label: `Propose edit ${filePath || 'file'}`,
        summary: 'Path rejected by security confinement',
        output: { error: 'Target file path is restricted.' },
      };
    }
    const safePath = safeConfinedPath(localRoot, filePath);
    if (!safePath) {
      return {
        ok: false,
        label: `Propose edit ${filePath}`,
        summary: 'Path escaped repository boundary',
        output: { error: 'Path must remain inside attached repository.' },
      };
    }
    let matchedOnDisk = true;
    if (before && existsSync(safePath) && statSync(safePath).isFile()) {
      const diskText = readFileSync(safePath, 'utf8');
      matchedOnDisk = diskText.includes(before);
    }
    const artifact: BrainArtifact = {
      id: `art-${randomUUID().slice(0, 8)}`,
      kind: 'diff',
      title: `Proposed edit · ${filePath}`,
      summary,
      diffs: [
        {
          id: `hunk-${randomUUID().slice(0, 8)}`,
          filePath,
          summary,
          before,
          after,
          status: 'pending',
        },
      ],
    };
    emitArtifact(artifact);
    return {
      ok: true,
      label: `Proposed edit ${filePath}`,
      summary: matchedOnDisk ? 'Ready for 1-click Accept & Checkpoint' : 'Proposed (verify hunk context before apply)',
      output: { proposed: true, filePath, artifactId: artifact.id, matchedOnDisk },
    };
  }

  if (toolName === 'git_status_and_diff') {
    try {
      const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
        cwd: localRoot,
        encoding: 'utf8',
        timeout: 2500,
      }).trim();
      const status = execFileSync('git', ['status', '--short'], {
        cwd: localRoot,
        encoding: 'utf8',
        timeout: 2500,
      }).trim();
      const diff = execFileSync('git', ['diff', '--unified=3'], {
        cwd: localRoot,
        encoding: 'utf8',
        timeout: 3500,
      }).slice(0, 12_000);
      return {
        ok: true,
        label: `Git @ ${branch}`,
        summary: status ? `${status.split('\n').length} changed paths` : 'Clean working tree',
        output: { branch, status, diff: redactSecrets(diff) },
      };
    } catch (err) {
      return {
        ok: false,
        label: 'Git status & diff',
        summary: 'Not a git repository',
        output: { error: err instanceof Error ? err.message : 'Git unavailable' },
      };
    }
  }

  if (toolName === 'run_workspace_check') {
    const cmdKey = typeof rawArgs.command === 'string' ? rawArgs.command.trim().toLowerCase() : '';
    const spec = SAFE_TOOL_CHECKS[cmdKey];
    if (!spec) {
      return {
        ok: false,
        label: `Check "${cmdKey}"`,
        summary: 'Command not in allowlist',
        output: { error: `Allowed commands: ${Object.keys(SAFE_TOOL_CHECKS).join(', ')}` },
      };
    }
    try {
      const stdout = execFileSync(spec.bin, spec.args, {
        cwd: localRoot,
        encoding: 'utf8',
        timeout: 25_000,
        maxBuffer: 512 * 1024,
      });
      return {
        ok: true,
        label: `Ran ${cmdKey}`,
        summary: 'Passed (exit 0)',
        output: { ok: true, command: cmdKey, stdout: redactSecrets(stdout).slice(0, 6000) },
      };
    } catch (err) {
      const e = err as { stdout?: string; stderr?: string; message?: string };
      return {
        ok: false,
        label: `Ran ${cmdKey}`,
        summary: 'Exited with errors',
        output: {
          ok: false,
          command: cmdKey,
          stdout: redactSecrets(String(e.stdout ?? '')).slice(0, 3000),
          stderr: redactSecrets(String(e.stderr ?? e.message ?? 'Check failed')).slice(0, 3000),
        },
      };
    }
  }

  return {
    ok: false,
    label: toolName,
    summary: 'Unknown tool',
    output: { error: `Unknown tool: ${toolName}` },
  };
}

function streamChunkedText(res: Response, text: string): void {
  const words = text.split(/(\s+)/);
  let buf = '';
  for (const token of words) {
    buf += token;
    if (buf.length >= 28) {
      sendSse(res, 'delta', { text: buf });
      buf = '';
    }
  }
  if (buf) sendSse(res, 'delta', { text: buf });
}

export async function runStreamingBrainTurn(
  store: CommandCenterStore,
  res: Response,
  input: BrainStreamRequestInput,
  actorEmail: string,
): Promise<void> {
  const turnStartedAt = Date.now();
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const state = store.getState();
  const project: Project | undefined =
    state.projects.find((p) => p.id === input.projectId) ?? state.projects[0];
  const repo: Repository | undefined =
    state.repositories.find((r) => r.id === input.repositoryId) ??
    state.repositories.find((r) => r.projectId === project?.id && r.localPath) ??
    state.repositories.find((r) => r.projectId === project?.id);
  const vertical: EngineeringVertical | undefined =
    state.verticals.find((v) => v.id === input.verticalId) ?? state.verticals[0];
  const agent: Agent | undefined = input.agentId
    ? state.agents.find((a) => a.id === input.agentId)
    : state.agents.find((a) => vertical && a.assignedVerticalIds.includes(vertical.id));

  const userTurnId = `turn-${randomUUID().slice(0, 10)}`;
  const assistantTurnId = `turn-${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();

  // Load prior persisted turns BEFORE saving the new user turn so multi-turn history is clean
  const priorTurns = store.sqlite.listBrainTurns(input.sessionId).slice(-12);

  // Persist user turn to SQLite immediately
  store.sqlite.saveBrainTurn({
    id: userTurnId,
    sessionId: input.sessionId,
    projectId: project?.id,
    role: 'user',
    content: input.prompt,
    toolCalls: [],
    artifacts: [],
    verticalId: vertical?.id,
    attachments: (input.attachments ?? []).map((a) => ({
      name: a.name,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
    })),
    createdAt: now,
  });
  sendSse(res, 'turn_start', { userTurnId, assistantTurnId, sessionId: input.sessionId });

  const toolCalls: BrainToolTrace[] = [];
  const emittedToolArtifacts: BrainArtifact[] = [];
  const emitArtifact = (artifact: BrainArtifact) => {
    emittedToolArtifacts.push(artifact);
    sendSse(res, 'artifact', artifact);
  };

  // Context hydration: Central Brain Memory + Specialist Skills + MCP bindings
  const memStart = Date.now();
  const relevantMemory: MemoryEntry[] = state.memoryEntries
    .filter(
      (m) =>
        m.scope === 'organization' ||
        (project && m.projectId === project.id) ||
        (vertical && m.verticalId === vertical.id),
    )
    .slice(0, 10);
  const memTrace: BrainToolTrace = {
    id: `tool-${randomUUID().slice(0, 8)}`,
    tool: 'query_brain_memory',
    label: `Loaded ${relevantMemory.length} Brain rules`,
    status: 'ok',
    durationMs: Math.max(1, Date.now() - memStart),
    summary: relevantMemory.map((m) => m.title).join(', ') || 'No custom memory rules yet',
  };
  toolCalls.push(memTrace);
  sendSse(res, 'tool_call', memTrace);

  const skillStart = Date.now();
  const explicitSlugs = new Set<string>([
    ...(agent?.assignedSkillSlugs ?? []),
    ...(vertical?.assignedSkillSlugs ?? []),
  ]);
  const activeSkills = state.agentSkills
    .filter((s) => s.trustStatus === 'approved' && (explicitSlugs.size === 0 || explicitSlugs.has(s.slug)))
    .slice(0, 10);
  const assignedMcp = [
    ...(agent?.assignedMcpServerIds ?? []),
    ...(vertical?.assignedMcpServerIds ?? []),
  ];
  const configuredMcpNames = state.integrations
    .filter((i) => i.id === 'mcp' || i.name.toLowerCase().includes('mcp'))
    .map((i) => i.name);
  const skillTrace: BrainToolTrace = {
    id: `tool-${randomUUID().slice(0, 8)}`,
    tool: 'load_specialist_skills',
    label: `Active skills (${activeSkills.length})`,
    status: 'ok',
    durationMs: Math.max(1, Date.now() - skillStart),
    summary:
      activeSkills.map((s) => s.slug).join(', ') ||
      (assignedMcp.length > 0 ? `MCP: ${assignedMcp.join(', ')}` : 'Standard engineering profile'),
  };
  toolCalls.push(skillTrace);
  sendSse(res, 'tool_call', skillTrace);

  const localRoot = repo?.localPath && existsSync(resolve(repo.localPath)) ? resolve(repo.localPath) : null;
  let workspaceSummary = 'No local repository checkout attached yet.';
  if (localRoot) {
    const sampleFiles = collectWorkspaceFiles(localRoot, '', 35);
    workspaceSummary = `Attached repo: ${repo?.fullName} (branch: ${repo?.defaultBranch ?? 'main'})\nTop files:\n${sampleFiles.slice(0, 25).join('\n')}`;
  }

  const systemInstruction = [
    `You are Kepler Central Brain operating as an Antigravity-class AI software engineering workspace.`,
    project ? `Active Project: ${project.name} (${project.environment}). ${project.description}` : '',
    vertical
      ? `Active Vertical Specialist: ${vertical.code} ${vertical.name} — ${vertical.mission}\nOperating Instructions: ${vertical.operatingInstructions}`
      : '',
    agent
      ? `Active Custom Agent: ${agent.name} (type: ${agent.type}, preferred model: ${agent.model}).${agent.systemPrompt ? `\nCustom Instructions: ${agent.systemPrompt}` : ''}`
      : '',
    input.cliId ? `Target Herdr CLI Engine: ${input.cliId}` : '',
    assignedMcp.length > 0 || configuredMcpNames.length > 0
      ? `Available MCP Servers: ${[...new Set([...assignedMcp, ...configuredMcpNames])].join(', ')}`
      : '',
    relevantMemory.length > 0
      ? `Central Brain Memory & Mandatory Rules:\n${relevantMemory.map((m) => `- [${m.type}] ${m.title}: ${m.content}`).join('\n')}`
      : '',
    activeSkills.length > 0
      ? `Installed Engineering Skills:\n${activeSkills.map((s) => `- ${s.slug}: ${s.description}`).join('\n')}`
      : '',
    `Workspace Context:\n${workspaceSummary}`,
    `Tool Usage:`,
    `- You have real workspace tools: list_workspace_files, read_workspace_file, search_codebase, git_status_and_diff, propose_file_edit, run_workspace_check, query_brain_memory, call_mcp_tool.`,
    `- Whenever the user asks about files, bugs, architecture, git changes, or code edits, ALWAYS inspect the codebase first using tools instead of guessing.`,
    `- To propose concrete edits the user can accept in 1 click (with automatic Time-Travel Checkpoint), call propose_file_edit with exact before/after lines.`,
    `Response Guidelines:`,
    `- Answer concisely, concretely, and directly in the same language as the user's request.`,
    `- When proposing a multi-step engineering plan, include ONE optional fenced block tagged \`\`\`kepler-artifact containing valid JSON:`,
    `  {"kind":"plan","title":"...","summary":"...","steps":[{"id":"s1","title":"...","verticalCode":"V02","cliId":"claude-code","status":"pending"}]}`,
    `- Keep the main answer crisp markdown outside any artifact block.`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const geminiClient = getGeminiClient();
  const modelRoutes = resolveConfiguredModelRoutes(store);
  let fullResponse = '';
  let thinkingTrace = '';
  let usedModel = DEFAULT_GEMINI_MODEL;
  let usedProvider = 'gemini';
  let totalToolRounds = 0;
  let inputTokens: number | undefined;
  let outputTokens: number | undefined;
  let handled = false;
  let lastProviderError = '';

  const toolCtx = {
    localRoot,
    repoFullName: repo?.fullName,
    store,
    project,
    vertical,
    emitArtifact,
  };

  try {
    // 1. Primary Gemini provider with multi-round agentic tools + streaming
    if (geminiClient) {
      try {
        usedModel = DEFAULT_GEMINI_MODEL;
        usedProvider = 'gemini';
        sendSse(res, 'thinking', {
          text: `Routing to ${usedModel} with ${agent ? agent.name : vertical ? vertical.code : 'Central Brain'} (${priorTurns.length} prior turns, ${relevantMemory.length} Brain rules, ${activeSkills.length} skills)...`,
        });

        const contents: Content[] = [];
        for (const t of priorTurns) {
          if (!t.content.trim()) continue;
          contents.push({
            role: t.role === 'user' ? 'user' : 'model',
            parts: [{ text: t.content.slice(0, 4000) }],
          });
        }

        const currentParts: Part[] = [];
        for (const att of (input.attachments ?? []).slice(0, 4)) {
          if (att.mimeType.startsWith('image/') && att.dataBase64) {
            currentParts.push({ inlineData: { mimeType: att.mimeType, data: att.dataBase64 } });
          } else if (att.dataBase64) {
            try {
              const decoded = Buffer.from(att.dataBase64, 'base64').toString('utf8').slice(0, 8000);
              currentParts.push({ text: `Attached file "${att.name}":\n\`\`\`\n${decoded}\n\`\`\`` });
            } catch {
              // Ignore binary attachment
            }
          }
        }
        currentParts.push({ text: input.prompt });
        contents.push({ role: 'user', parts: currentParts });

        let directAnswer = '';
        while (totalToolRounds < MAX_AGENTIC_TOOL_ROUNDS) {
          const probeResp = await geminiClient.models.generateContent({
            model: usedModel,
            contents,
            config: {
              systemInstruction,
              tools: [{ functionDeclarations: WORKSPACE_FUNCTION_DECLARATIONS }],
            },
          });

          if (probeResp.usageMetadata) {
            inputTokens = (inputTokens ?? 0) + (probeResp.usageMetadata.promptTokenCount ?? 0);
            outputTokens = (outputTokens ?? 0) + (probeResp.usageMetadata.candidatesTokenCount ?? 0);
          }

          const calls = probeResp.functionCalls;
          if (!calls || calls.length === 0) {
            directAnswer = probeResp.text ?? '';
            break;
          }

          totalToolRounds += 1;
          const modelContent = probeResp.candidates?.[0]?.content;
          if (modelContent) contents.push(modelContent);

          const responseParts: Part[] = [];
          for (const call of calls) {
            const callName = call.name || 'unknown_tool';
            const callArgs = (call.args && typeof call.args === 'object' ? call.args : {}) as Record<string, unknown>;
            const started = Date.now();
            const result = await executeAgentTool(callName, callArgs, toolCtx);
            const trace: BrainToolTrace = {
              id: `tool-${randomUUID().slice(0, 8)}`,
              tool: callName,
              label: result.label,
              status: result.ok ? 'ok' : 'error',
              durationMs: Math.max(1, Date.now() - started),
              summary: result.summary,
            };
            toolCalls.push(trace);
            sendSse(res, 'tool_call', trace);
            responseParts.push({ functionResponse: { name: callName, response: result.output } });
          }
          contents.push({ role: 'user', parts: responseParts });
          sendSse(res, 'thinking', {
            text: `Completed tool round ${totalToolRounds} (${calls.map((c) => c.name).join(', ')}). Synthesizing response...`,
          });
        }

        if (directAnswer) {
          fullResponse = directAnswer;
          streamChunkedText(res, directAnswer);
        } else {
          const stream = await geminiClient.models.generateContentStream({
            model: usedModel,
            contents,
            config: { systemInstruction },
          });
          for await (const chunk of stream) {
            const text = chunk.text;
            if (text) {
              fullResponse += text;
              sendSse(res, 'delta', { text });
            }
          }
        }
        thinkingTrace = `Analyzed via ${usedModel} (${agent ? `Agent ${agent.name}` : vertical ? `${vertical.code} ${vertical.name}` : 'Central Brain'}, ${totalToolRounds} autonomous tool round${totalToolRounds === 1 ? '' : 's'}, ${toolCalls.length} tool traces).`;
        handled = true;
      } catch (gemErr) {
        lastProviderError = gemErr instanceof Error ? gemErr.message : 'Gemini call failed';
        if (modelRoutes.length > 0) {
          sendSse(res, 'thinking', {
            text: `Primary Gemini route unavailable (${lastProviderError.slice(0, 80)}). Falling back to configured Model Router...`,
          });
        } else {
          throw gemErr;
        }
      }
    }

    // 2. Fallback / Configured Multi-Provider Model Router (Anthropic + OpenAI-Compatible / OpenRouter / vLLM / Ollama)
    if (!handled) {
      for (const candidate of modelRoutes) {
        const { route, apiKey } = candidate;
        if (!route.endpointUrl) continue;
        const urlCheck = await validateAndResolveExternalUrl(route.endpointUrl, {
          allowPrivate: process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true',
        });
        if (!urlCheck.ok) {
          lastProviderError = `Model Router endpoint blocked: ${urlCheck.error}`;
          continue;
        }

        usedModel = route.modelId;
        usedProvider = route.provider;
        sendSse(res, 'thinking', {
          text: `Routing to ${route.name} (${usedModel}) with full workspace tool parity...`,
        });

        try {
          const isAnthropicRoute =
            String(route.provider) === 'anthropic' || route.endpointUrl.toLowerCase().includes('anthropic.com');
          if (isAnthropicRoute) {
            // Real Anthropic Messages API multi-round tool-calling loop
            const endpoint = route.endpointUrl.endsWith('/messages')
              ? route.endpointUrl
              : `${route.endpointUrl.replace(/\/+$/, '')}/messages`;
            const messages: Array<Record<string, unknown>> = [
              ...priorTurns.map((t) => ({
                role: t.role === 'user' ? 'user' : 'assistant',
                content: t.content.slice(0, 3000),
              })),
              { role: 'user', content: input.prompt },
            ];
            const anthropicTools = GENERIC_TOOL_SPECS.map((t) => ({
              name: t.name,
              description: t.description,
              input_schema: t.parameters,
            }));

            let round = 0;
            while (round < MAX_AGENTIC_TOOL_ROUNDS) {
              const resp = await fetch(endpoint, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-api-key': apiKey,
                  'anthropic-version': '2023-06-01',
                },
                body: JSON.stringify({
                  model: usedModel,
                  max_tokens: 4096,
                  system: systemInstruction,
                  tools: anthropicTools,
                  messages,
                }),
              });
              if (!resp.ok) {
                throw new Error(`Anthropic HTTP ${resp.status}: ${(await resp.text().catch(() => '')).slice(0, 200)}`);
              }
              const data = (await resp.json()) as {
                content?: Array<{ type: string; text?: string; id?: string; name?: string; input?: Record<string, unknown> }>;
                usage?: { input_tokens?: number; output_tokens?: number };
              };
              if (data.usage) {
                inputTokens = (inputTokens ?? 0) + (data.usage.input_tokens ?? 0);
                outputTokens = (outputTokens ?? 0) + (data.usage.output_tokens ?? 0);
              }
              const blocks = data.content ?? [];
              const toolUses = blocks.filter((b) => b.type === 'tool_use');
              const textParts = blocks
                .filter((b) => b.type === 'text' && b.text)
                .map((b) => b.text!)
                .join('\n');

              if (toolUses.length === 0) {
                fullResponse = textParts;
                break;
              }
              round += 1;
              totalToolRounds += 1;
              messages.push({ role: 'assistant', content: blocks });
              const toolResults: Array<Record<string, unknown>> = [];
              for (const use of toolUses) {
                const started = Date.now();
                const result = await executeAgentTool(use.name || 'unknown', use.input ?? {}, toolCtx);
                const trace: BrainToolTrace = {
                  id: `tool-${randomUUID().slice(0, 8)}`,
                  tool: use.name || 'unknown',
                  label: result.label,
                  status: result.ok ? 'ok' : 'error',
                  durationMs: Math.max(1, Date.now() - started),
                  summary: result.summary,
                };
                toolCalls.push(trace);
                sendSse(res, 'tool_call', trace);
                toolResults.push({
                  type: 'tool_result',
                  tool_use_id: use.id,
                  content: JSON.stringify(result.output),
                });
              }
              messages.push({ role: 'user', content: toolResults });
            }
            if (fullResponse) streamChunkedText(res, fullResponse);
            thinkingTrace = `Completed via Anthropic (${route.name} · ${usedModel}, ${totalToolRounds} tool rounds).`;
            handled = true;
            break;
          } else {
            // Real OpenAI-compatible (OpenAI, OpenRouter, vLLM, Ollama) multi-round tool-calling loop
            const endpoint = route.endpointUrl.endsWith('/chat/completions')
              ? route.endpointUrl
              : `${route.endpointUrl.replace(/\/+$/, '')}/chat/completions`;
            const messages: Array<Record<string, unknown>> = [
              { role: 'system', content: systemInstruction },
              ...priorTurns.map((t) => ({
                role: t.role === 'user' ? 'user' : 'assistant',
                content: t.content.slice(0, 3000),
              })),
              { role: 'user', content: input.prompt },
            ];
            const openAiTools = GENERIC_TOOL_SPECS.map((t) => ({
              type: 'function',
              function: {
                name: t.name,
                description: t.description,
                parameters: t.parameters,
              },
            }));

            let round = 0;
            while (round < MAX_AGENTIC_TOOL_ROUNDS) {
              const resp = await fetch(endpoint, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
                },
                body: JSON.stringify({
                  model: usedModel,
                  stream: false,
                  messages,
                  tools: openAiTools,
                  tool_choice: 'auto',
                }),
              });
              if (!resp.ok) {
                throw new Error(`Model Router HTTP ${resp.status}: ${(await resp.text().catch(() => '')).slice(0, 200)}`);
              }
              const data = (await resp.json()) as {
                choices?: Array<{
                  message?: {
                    content?: string | null;
                    tool_calls?: Array<{ id: string; function?: { name?: string; arguments?: string } }>;
                  };
                }>;
                usage?: { prompt_tokens?: number; completion_tokens?: number };
              };
              if (data.usage) {
                inputTokens = (inputTokens ?? 0) + (data.usage.prompt_tokens ?? 0);
                outputTokens = (outputTokens ?? 0) + (data.usage.completion_tokens ?? 0);
              }
              const msg = data.choices?.[0]?.message;
              const tCalls = msg?.tool_calls ?? [];
              if (tCalls.length === 0) {
                fullResponse = (msg?.content ?? '').trim();
                break;
              }
              round += 1;
              totalToolRounds += 1;
              messages.push({ role: 'assistant', content: msg?.content ?? null, tool_calls: tCalls });
              for (const tc of tCalls) {
                const fnName = tc.function?.name ?? 'unknown';
                let fnArgs: Record<string, unknown> = {};
                try {
                  fnArgs = tc.function?.arguments ? (JSON.parse(tc.function.arguments) as Record<string, unknown>) : {};
                } catch {
                  fnArgs = {};
                }
                const started = Date.now();
                const result = await executeAgentTool(fnName, fnArgs, toolCtx);
                const trace: BrainToolTrace = {
                  id: `tool-${randomUUID().slice(0, 8)}`,
                  tool: fnName,
                  label: result.label,
                  status: result.ok ? 'ok' : 'error',
                  durationMs: Math.max(1, Date.now() - started),
                  summary: result.summary,
                };
                toolCalls.push(trace);
                sendSse(res, 'tool_call', trace);
                messages.push({
                  role: 'tool',
                  tool_call_id: tc.id,
                  content: JSON.stringify(result.output),
                });
              }
            }
            if (fullResponse) streamChunkedText(res, fullResponse);
            thinkingTrace = `Completed via ${route.name} (${usedModel}, ${totalToolRounds} tool rounds).`;
            handled = true;
            break;
          }
        } catch (routeErr) {
          lastProviderError = routeErr instanceof Error ? routeErr.message : 'Model route failed';
          continue;
        }
      }

      if (!handled) {
        sendSse(res, 'error', {
          error:
            lastProviderError ||
            'No live LLM provider is configured yet. Set GEMINI_API_KEY or configure an Anthropic / OpenAI-compatible Model Route in Settings.',
        });
        res.end();
        return;
      }
    }

    const { cleanMarkdown, artifacts: parsedArtifacts } = parseArtifactsFromResponse(fullResponse);
    for (const art of parsedArtifacts) {
      sendSse(res, 'artifact', art);
    }
    const allArtifacts = [...emittedToolArtifacts, ...parsedArtifacts];
    const metrics = {
      durationMs: Math.max(1, Date.now() - turnStartedAt),
      inputTokens,
      outputTokens,
      provider: usedProvider,
      toolRounds: totalToolRounds,
    };

    const assistantTurn: RichBrainTurn = {
      id: assistantTurnId,
      sessionId: input.sessionId,
      projectId: project?.id,
      role: 'assistant',
      content: cleanMarkdown || fullResponse,
      thinking: thinkingTrace,
      toolCalls,
      artifacts: allArtifacts,
      model: usedModel,
      verticalId: vertical?.id,
      metrics,
      createdAt: new Date().toISOString(),
    };
    store.sqlite.saveBrainTurn(assistantTurn);

    let existingSession = state.brainSessions.find((s) => s.id === input.sessionId);
    if (!existingSession) {
      const createdSession = {
        id: input.sessionId,
        projectId: project?.id,
        title: input.prompt.slice(0, 72),
        createdByUserId: actorEmail,
        createdByName: actorEmail,
        status: 'active' as const,
        messages: [],
        createdAt: now,
        updatedAt: assistantTurn.createdAt,
      };
      state.brainSessions.unshift(createdSession);
      existingSession = createdSession;
    }
    existingSession.updatedAt = assistantTurn.createdAt;
    existingSession.messages.push(
      {
        id: userTurnId,
        role: 'user',
        authorName: actorEmail,
        content: input.prompt,
        createdAt: now,
      },
      {
        id: assistantTurnId,
        role: 'brain',
        authorName: agent?.name ?? `${vertical?.code ?? 'Brain'} (${usedModel})`,
        content: assistantTurn.content,
        createdAt: assistantTurn.createdAt,
      },
    );
    store.save();

    realtimeBus.publish('brain:updated', input.sessionId, { turnId: assistantTurnId, model: usedModel });
    sendSse(res, 'done', { turn: assistantTurn, metrics });
    res.end();
  } catch (err) {
    const message = err instanceof Error ? redactSecrets(err.message) : 'Streaming LLM execution failed';
    sendSse(res, 'error', { error: message });
    res.end();
  }
}
