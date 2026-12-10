import { describe, expect, it } from 'vitest';
import { herdrCliModels, herdrModelArgs } from '../integrations/herdr';

describe('the model a Herdr CLI runs', () => {
  it('writes the flag each CLI documents, verified with --help on this machine', () => {
    expect(herdrModelArgs('claude-code', 'sonnet')).toEqual(['--model', 'sonnet']);
    expect(herdrModelArgs('codex-cli', 'gpt-5-codex')).toEqual(['-m', 'gpt-5-codex']);
    expect(herdrModelArgs('opencode', 'anthropic/claude-sonnet-5')).toEqual(['-m', 'anthropic/claude-sonnet-5']);
    expect(herdrModelArgs('cursor-agent', 'sonnet-4-thinking')).toEqual(['--model', 'sonnet-4-thinking']);
  });

  it('lists the models each profile declares, first being the default', () => {
    expect(herdrCliModels('claude-code')).toEqual(['sonnet', 'opus', 'haiku']);
    expect(herdrCliModels('codex-cli')).toEqual(['gpt-5-codex', 'gpt-5', 'o3']);
    // These two hold a long list of their own (opencode models prints 772) and validate the id themselves.
    expect(herdrCliModels('opencode')).toEqual([]);
    expect(herdrCliModels('cursor-agent')).toEqual([]);
  });

  it('adds nothing when no model was asked for, or the CLI takes no model flag', () => {
    expect(herdrModelArgs('claude-code', undefined)).toEqual([]);
    expect(herdrModelArgs('claude-code', '')).toEqual([]);
    expect(herdrModelArgs('github-copilot-cli', 'x')).toEqual([]);
    expect(herdrModelArgs('droid', 'x')).toEqual([]);
    expect(herdrModelArgs('nope', 'x')).toEqual([]);
  });

  it('refuses a model the CLI does not list, and a value that is not a plain id', () => {
    // claude-code lists sonnet/opus/haiku; anything else would be a model it does not have.
    expect(herdrModelArgs('claude-code', 'gpt-5')).toEqual([]);
    for (const bad of ['--dangerously-skip-permissions', 'x; rm -rf /', 'a b', '-x', '', 'y'.repeat(130)]) {
      expect(herdrModelArgs('claude-code', bad)).toEqual([]);
    }
  });
});
