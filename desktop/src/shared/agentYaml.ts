import type { Agent, AgentProvider, AgentType } from './commandCenter';

export function serializeAgentToKeplerYaml(agent: Agent): string {
  const lines = [
    `name: ${JSON.stringify(agent.name)}`,
    `type: ${agent.type}`,
    `provider: ${agent.provider}`,
    `model: ${JSON.stringify(agent.model || '')}`,
    `capabilities:`,
    ...(agent.capabilities.length > 0 ? agent.capabilities.map((c) => `  - ${JSON.stringify(c)}`) : ['  - code_synthesis']),
  ];
  if (agent.systemPrompt) {
    lines.push(`systemPrompt: ${JSON.stringify(agent.systemPrompt)}`);
  }
  return `${lines.join('\n')}\n`;
}

export function parseAgentFromKeplerYaml(yaml: string): Partial<{
  name: string;
  type: AgentType;
  provider: AgentProvider;
  model: string;
  capabilities: string[];
  systemPrompt: string;
}> {
  const out: Record<string, unknown> = {};
  const caps: string[] = [];
  let inCaps = false;
  for (const rawLine of yaml.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (inCaps && /^\s*-\s+/.test(line)) {
      const val = line.replace(/^\s*-\s+/, '').trim().replace(/^["']|["']$/g, '');
      if (val) caps.push(val);
      continue;
    }
    inCaps = false;
    const match = /^([a-zA-Z0-9_]+)\s*:\s*(.*)$/.exec(line.trim());
    if (!match) continue;
    const [, key, rawVal] = match;
    const val = rawVal.trim().replace(/^["']|["']$/g, '');
    if (key === 'capabilities') {
      inCaps = true;
    } else if (key === 'name' || key === 'type' || key === 'provider' || key === 'model' || key === 'systemPrompt') {
      out[key] = val;
    }
  }
  if (caps.length > 0) out.capabilities = caps;
  return out as ReturnType<typeof parseAgentFromKeplerYaml>;
}
