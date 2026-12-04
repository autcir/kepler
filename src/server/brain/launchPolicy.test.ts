import { describe, expect, it } from 'vitest';
import { buildClaudeLaunchArgs, selectClaudeModel } from './launchPolicy';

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
    expect(args).not.toContain('--settings');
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
