import { describe, expect, it } from 'vitest';
import { approvedCommandRules, buildClaudeLaunchArgs, selectClaudeModel, verticalNeedsRemoteProof } from './launchPolicy';

describe('selectClaudeModel', () => {
  it('uses Sonnet for code and Opus for review verticals', () => {
    expect(selectClaudeModel('v02-backend')).toBe('sonnet');
    expect(selectClaudeModel('v09-code-review')).toBe('opus');
    expect(selectClaudeModel('v04-security')).toBe('opus');
    expect(selectClaudeModel(undefined)).toBe('sonnet');
  });

  it('never accepts the forbidden family or an unsafe value', () => {
    expect(selectClaudeModel('v02-backend', 'claude-fable-5')).toBe('sonnet');
    expect(selectClaudeModel('v09-code-review', 'Fable')).toBe('opus');
    expect(selectClaudeModel('v02-backend', 'sonnet; rm -rf ~')).toBe('sonnet');
    expect(selectClaudeModel('v02-backend', 'configured')).toBe('sonnet');
  });

  it('accepts an explicit safe alias', () => {
    expect(selectClaudeModel('v02-backend', 'opus')).toBe('opus');
  });
});

describe('buildClaudeLaunchArgs', () => {
  it('pins the model and pre-approves only file edits and plain git', () => {
    const args = buildClaudeLaunchArgs({ id: 'v02-backend' });
    expect(args.slice(0, 4)).toEqual(['--model', 'sonnet', '--permission-mode', 'acceptEdits']);
    expect(args).toContain('--strict-mcp-config');
    expect(args.join(' ')).not.toMatch(/dangerously|\brm\b|sudo/);
  });

  it('loads MCP servers only from the protected file and never auto-approves project ones', () => {
    const args = buildClaudeLaunchArgs({ id: 'v02-backend' }, undefined, '/home/u/.vdo/mcp/hsess-1/mcp.json');
    const joined = args.join(' ');
    expect(joined).not.toContain('enableAllProjectMcpServers');
    expect(joined).not.toContain('.mcp.json');
    expect(args[args.indexOf('--mcp-config') + 1]).toBe('/home/u/.vdo/mcp/hsess-1/mcp.json');
    expect(args).toContain('--strict-mcp-config');
  });

  it('still passes strict mode with no file, so a worktree .mcp.json is ignored', () => {
    const args = buildClaudeLaunchArgs({ id: 'v02-backend' });
    expect(args).toContain('--strict-mcp-config');
    expect(args).not.toContain('--mcp-config');
  });
});

describe('command guard and approved commands', () => {
  it('passes the guard settings outside the worktree when there are some, and never without a flag', () => {
    const args = buildClaudeLaunchArgs({ id: 'v02-backend' }, undefined, undefined, '/home/u/.vdo/guard/hsess-1/settings.json');
    expect(args[args.indexOf('--settings') + 1]).toBe('/home/u/.vdo/guard/hsess-1/settings.json');
    expect(buildClaudeLaunchArgs({ id: 'v02-backend' })).not.toContain('--settings');
  });

  it('lets every vertical read the mcpfs mounts with ls, cat and head', () => {
    const rules = approvedCommandRules('v11-documentation', '/home/u');
    for (const tool of ['ls', 'cat', 'head']) {
      expect(rules).toContain(`Bash(${tool} ~/mcp:*)`);
      expect(rules).toContain(`Bash(${tool} /home/u/mcp:*)`);
    }
    expect(rules.join(' ')).not.toContain('prova-soliso');
    expect(rules.join(' ')).not.toContain('pesante');
  });

  it('adds the er0s proof commands only to the Rust and Postgres verticals', () => {
    expect(verticalNeedsRemoteProof('v02-backend')).toBe(true);
    expect(verticalNeedsRemoteProof('v06-database')).toBe(true);
    expect(verticalNeedsRemoteProof('v03-frontend')).toBe(false);
    const rules = approvedCommandRules('v02-backend', '/home/u');
    expect(rules).toContain('Bash(scripts/pesante.sh:*)');
    expect(rules).toContain('Bash(/home/u/.cache/er0s-coda/prova-soliso.sh:*)');
    expect(buildClaudeLaunchArgs({ id: 'v02-backend' })).toContain('Bash(scripts/pesante.sh:*)');
  });
});
