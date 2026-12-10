import type { Agent, AgentType, EngineeringVertical } from './commandCenter';

export interface ParsedKeplerYamlAgent {
  name: string;
  type: AgentType;
  model?: string;
  capabilities: string[];
  supportedTools: string[];
  assignedVerticalCodes: string[];
  assignedSkillSlugs: string[];
  assignedMcpServerIds: string[];
  systemPrompt?: string;
}

const VALID_TYPES: ReadonlySet<AgentType> = new Set(['coding', 'devops', 'review', 'mcp', 'orchestrator']);

function yamlScalar(value: string): string {
  if (/[:#\n"'`{}[\]]/.test(value) || value.trim() !== value || !value) {
    return JSON.stringify(value);
  }
  return value;
}

export function serializeAgentToKeplerYaml(agent: Agent, verticals: EngineeringVertical[]): string {
  const verticalCodes = (agent.assignedVerticalIds ?? [])
    .map((id) => verticals.find((v) => v.id === id)?.code ?? id)
    .filter(Boolean);

  const lines: string[] = [
    'apiVersion: kepler.autcir.dev/v1',
    'kind: AgentPersona',
    `name: ${yamlScalar(agent.name)}`,
    `type: ${agent.type}`,
  ];
  if (agent.model) lines.push(`model: ${yamlScalar(agent.model)}`);
  const writeList = (key: string, items: string[] | undefined) => {
    lines.push(`${key}:`);
    if (!items || items.length === 0) {
      lines.push('  []');
    } else {
      for (const item of items) {
        lines.push(`  - ${yamlScalar(item)}`);
      }
    }
  };
  writeList('capabilities', agent.capabilities);
  writeList('supportedTools', agent.supportedTools);
  writeList('verticals', verticalCodes);
  writeList('skills', agent.assignedSkillSlugs);
  writeList('mcpServers', agent.assignedMcpServerIds);
  if (agent.systemPrompt) {
    lines.push(`systemPrompt: ${JSON.stringify(agent.systemPrompt)}`);
  }
  return lines.join('\n') + '\n';
}

function unquoteScalar(raw: string): string {
  const s = raw.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    try {
      if (s.startsWith('"')) return JSON.parse(s) as string;
      return s.slice(1, -1);
    } catch {
      return s.slice(1, -1);
    }
  }
  return s;
}

export function parseAgentFromKeplerYaml(
  yamlText: string,
): { ok: true; agent: ParsedKeplerYamlAgent } | { ok: false; error: string } {
  if (!yamlText || !yamlText.trim()) {
    return { ok: false, error: 'kepler.yaml input is empty.' };
  }
  const scalarMap = new Map<string, string>();
  const listMap = new Map<string, string[]>();
  let activeListKey: string | null = null;

  for (const rawLine of yamlText.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (activeListKey && /^\s+-\s+/.test(line)) {
      const val = unquoteScalar(line.replace(/^\s+-\s+/, ''));
      if (val) listMap.get(activeListKey)?.push(val);
      continue;
    }
    if (activeListKey && trimmed === '[]') {
      activeListKey = null;
      continue;
    }

    const kv = /^([A-Za-z0-9_]+)\s*:\s*(.*)$/.exec(trimmed);
    if (!kv) continue;
    const [, key, rest] = kv;
    if (!rest) {
      activeListKey = key;
      listMap.set(key, []);
    } else if (rest === '[]') {
      activeListKey = null;
      listMap.set(key, []);
    } else if (rest.startsWith('[') && rest.endsWith(']')) {
      activeListKey = null;
      listMap.set(
        key,
        rest
          .slice(1, -1)
          .split(',')
          .map((item) => unquoteScalar(item))
          .filter(Boolean),
      );
    } else {
      activeListKey = null;
      scalarMap.set(key, unquoteScalar(rest));
    }
  }

  const name = (scalarMap.get('name') ?? '').trim();
  if (name.length < 2) {
    return { ok: false, error: 'kepler.yaml must define a valid agent name (at least 2 characters).' };
  }
  const rawType = (scalarMap.get('type') ?? 'coding').trim() as AgentType;
  const type: AgentType = VALID_TYPES.has(rawType) ? rawType : 'coding';

  return {
    ok: true,
    agent: {
      name,
      type,
      model: scalarMap.get('model')?.trim() || undefined,
      capabilities: listMap.get('capabilities') ?? [],
      supportedTools: listMap.get('supportedTools') ?? [],
      assignedVerticalCodes: listMap.get('verticals') ?? [],
      assignedSkillSlugs: listMap.get('skills') ?? [],
      assignedMcpServerIds: listMap.get('mcpServers') ?? [],
      systemPrompt: scalarMap.get('systemPrompt')?.trim() || undefined,
    },
  };
}
