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
    expect(selectClaudeModel('v02-backend', 'haiku')).toBe('haiku');
    expect(selectClaudeModel('v02-backend', 'claude-sonnet-5-5')).toBe('claude-sonnet-5-5');
  });

  // Cold review 6/12: a denylist on "fable" let through aliases the CLI resolves on its own.
  it.each(['default', 'best', 'opusplan', 'sonnet[1m]', 'gpt-5', 'claude-mythos-1', 'f\u0061ble'])('never passes the alias %s to the CLI', (alias) => {
    expect(selectClaudeModel('v02-backend', alias)).toBe('sonnet');
  });

  it('keeps Opus on a review vertical whatever the profile asks', () => {
    expect(selectClaudeModel('v04-security', 'haiku')).toBe('opus');
    expect(selectClaudeModel('v09-code-review', 'sonnet')).toBe('opus');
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

  it('loads settings only from the user file and the protected --settings file, never from the worktree', () => {
    const args = buildClaudeLaunchArgs({ id: 'v02-backend' }, undefined, undefined, '/home/u/.vdo/guard/hsess-1/settings.json');
    expect(args[args.indexOf('--setting-sources') + 1]).toBe('user');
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
    const rules = approvedCommandRules('/home/u');
    for (const tool of ['ls', 'cat', 'head']) {
      expect(rules).toContain(`Bash(${tool} ~/mcp:*)`);
      expect(rules).toContain(`Bash(${tool} /home/u/mcp:*)`);
    }
  });

  it('pre-approves no script: the worktree script is rewritable and the proof runner is approved only by the guard', () => {
    for (const id of ['v02-backend', 'v06-database', 'v07-qa', 'v03-frontend']) {
      const joined = buildClaudeLaunchArgs({ id }).join(' ');
      expect(joined).not.toMatch(/pesante|prova-soliso|\.sh/);
    }
    expect(verticalNeedsRemoteProof('v02-backend')).toBe(true);
    expect(verticalNeedsRemoteProof('v06-database')).toBe(true);
    expect(verticalNeedsRemoteProof('v03-frontend')).toBe(false);
  });
});

describe('G-TETTI: no subagent on a customer plan', () => {
  it('adds --disallowedTools Task Agent only when asked', () => {
    const on = buildClaudeLaunchArgs({ id: 'v02-backend' }, 'sonnet', undefined, undefined, true);
    const at = on.indexOf('--disallowedTools');
    expect(on.slice(at, at + 3)).toEqual(['--disallowedTools', 'Task', 'Agent']);
    expect(at).toBeLessThan(on.indexOf('--allowedTools'));
    expect(buildClaudeLaunchArgs({ id: 'v02-backend' }, 'sonnet')).not.toContain('--disallowedTools');
  });
});
