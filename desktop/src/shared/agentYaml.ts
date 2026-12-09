import type { Agent, AgentType, EngineeringVertical } from './commandCenter';

export interface ParsedKeplerAgentYaml {
  name: string;
  type: AgentType;
  model: string;
  systemPrompt: string;
  capabilities: string[];
  supportedTools: string[];
  assignedSkillSlugs: string[];
  assignedMcpServerIds: string[];
  assignedVerticalCodes: string[];
}

const VALID_AGENT_TYPES: readonly AgentType[] = [
  'coding',
  'devops',
  'review',
  'mcp',
  'orchestrator',
] as const;

const AGENT_TYPE_ALIASES: Record<string, AgentType> = {
  coder: 'coding',
  code: 'coding',
  engineer: 'coding',
  planner: 'orchestrator',
  architect: 'orchestrator',
  reviewer: 'review',
  qa: 'review',
  security: 'review',
  docs: 'review',
  ops: 'devops',
  sre: 'devops',
};

function quoteYamlScalar(value: string): string {
  const clean = value.replace(/\r/g, '');
  if (!clean) return '""';
  if (/[:#[\]{}&*!|>'"%@`,?]/.test(clean) || /^\s|\s$/.test(clean)) {
    return JSON.stringify(clean);
  }
  return clean;
}

function unquoteYamlScalar(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    if (trimmed.startsWith('"')) {
      try {
        return JSON.parse(trimmed) as string;
      } catch {
        return trimmed.slice(1, -1);
      }
    }
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  return trimmed;
}

function formatListBlock(key: string, items: string[]): string[] {
  if (!items || items.length === 0) return [`${key}: []`];
  return [`${key}:`, ...items.map((item) => `  - ${quoteYamlScalar(item)}`)];
}

/**
 * Deterministic, dependency-free serializer producing portable open-source
 * `kepler.yaml` agent definitions.
 */
export function serializeAgentToKeplerYaml(
  agent: Pick<
    Agent,
    | 'name'
    | 'type'
    | 'model'
    | 'systemPrompt'
    | 'capabilities'
    | 'supportedTools'
    | 'assignedSkillSlugs'
    | 'assignedMcpServerIds'
    | 'assignedVerticalIds'
  >,
  verticals: Pick<EngineeringVertical, 'id' | 'code'>[] = [],
): string {
  const verticalMap = new Map(verticals.map((v) => [v.id, v.code]));
  const verticalCodes = (agent.assignedVerticalIds ?? [])
    .map((id) => verticalMap.get(id) ?? id)
    .filter(Boolean);

  const lines: string[] = [
    'apiVersion: kepler.dev/v1',
    'kind: AgentPersona',
    `name: ${quoteYamlScalar(agent.name)}`,
    `type: ${agent.type}`,
    `model: ${quoteYamlScalar(agent.model || 'gemini-4-hydrogen')}`,
    ...formatListBlock('verticals', verticalCodes),
    ...formatListBlock('skills', agent.assignedSkillSlugs ?? []),
    ...formatListBlock('mcpServers', agent.assignedMcpServerIds ?? []),
    ...formatListBlock('capabilities', agent.capabilities ?? []),
    ...formatListBlock('tools', agent.supportedTools ?? []),
  ];

  const prompt = (agent.systemPrompt ?? '').replace(/\r/g, '').trim();
  if (prompt) {
    lines.push('systemPrompt: |');
    for (const line of prompt.split('\n')) {
      lines.push(`  ${line}`);
    }
  } else {
    lines.push('systemPrompt: ""');
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Parses a portable `kepler.yaml` agent manifest with strict schema validation.
 */
export function parseAgentFromKeplerYaml(
  yamlText: string,
): { ok: true; agent: ParsedKeplerAgentYaml } | { ok: false; error: string } {
  if (typeof yamlText !== 'string' || !yamlText.trim()) {
    return { ok: false, error: 'YAML content is empty.' };
  }
  if (yamlText.length > 32_000) {
    return { ok: false, error: 'YAML file exceeds maximum size (32 KB).' };
  }

  const lines = yamlText.replace(/\r/g, '').split('\n');
  const scalars: Record<string, string> = {};
  const lists: Record<string, string[]> = {};

  let currentListKey: string | null = null;
  let blockKey: string | null = null;
  let blockIndent = 0;
  const blockLines: string[] = [];

  const flushBlock = () => {
    if (blockKey) {
      scalars[blockKey] = blockLines.join('\n').trimEnd();
      blockKey = null;
      blockIndent = 0;
      blockLines.length = 0;
    }
  };

  for (const rawLine of lines) {
    if (blockKey) {
      if (rawLine.trim() === '') {
        blockLines.push('');
        continue;
      }
      const indentMatch = /^(\s+)/.exec(rawLine);
      const indent = indentMatch ? indentMatch[1].length : 0;
      if (indent > 0 && (blockIndent === 0 || indent >= blockIndent)) {
        if (blockIndent === 0) blockIndent = indent;
        blockLines.push(rawLine.slice(blockIndent));
        continue;
      }
      flushBlock();
    }

    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (currentListKey && /^\s*-\s+/.test(rawLine)) {
      const item = rawLine.replace(/^\s*-\s+/, '');
      const val = unquoteYamlScalar(item);
      if (val) lists[currentListKey].push(val);
      continue;
    }

    currentListKey = null;
    const kv = /^([a-zA-Z0-9_-]+):\s*(.*)$/.exec(trimmed);
    if (!kv) continue;
    const [, key, rest] = kv;

    if (rest === '|' || rest === '|-') {
      blockKey = key;
      blockIndent = 0;
      blockLines.length = 0;
      continue;
    }
    if (rest === '' ) {
      currentListKey = key;
      lists[key] = lists[key] ?? [];
      continue;
    }
    if (rest === '[]') {
      lists[key] = [];
      continue;
    }
    if (rest.startsWith('[') && rest.endsWith(']')) {
      lists[key] = rest
        .slice(1, -1)
        .split(',')
        .map((part) => unquoteYamlScalar(part))
        .filter(Boolean);
      continue;
    }
    scalars[key] = unquoteYamlScalar(rest);
  }
  flushBlock();

  const name = (scalars.name ?? '').trim().slice(0, 100);
  if (name.length < 2) {
    return { ok: false, error: 'Missing required "name" field (minimum 2 characters).' };
  }

  const rawType = (scalars.type ?? 'coding').trim().toLowerCase();
  const type: AgentType = (VALID_AGENT_TYPES as readonly string[]).includes(rawType)
    ? (rawType as AgentType)
    : (AGENT_TYPE_ALIASES[rawType] ?? 'coding');
  const model = (scalars.model ?? 'gemini-4-hydrogen').trim().slice(0, 120) || 'gemini-4-hydrogen';

  return {
    ok: true,
    agent: {
      name,
      type,
      model,
      systemPrompt: (scalars.systemPrompt ?? '').slice(0, 4000),
      capabilities: (lists.capabilities ?? []).slice(0, 20),
      supportedTools: (lists.tools ?? lists.supportedTools ?? ['git', 'terminal', 'files']).slice(0, 30),
      assignedSkillSlugs: (lists.skills ?? lists.assignedSkillSlugs ?? []).slice(0, 40),
      assignedMcpServerIds: (lists.mcpServers ?? lists.assignedMcpServerIds ?? []).slice(0, 20),
      assignedVerticalCodes: (lists.verticals ?? []).slice(0, 20),
    },
  };
}
