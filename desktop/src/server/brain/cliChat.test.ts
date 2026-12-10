import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { runsOnClaudeSubscription } from './cliChat';

describe('Claude Code answering its own models', () => {
  it('runs the subscription CLI when Claude Code is the engine and the model is one it names', () => {
    assert.equal(runsOnClaudeSubscription('claude-code', 'sonnet'), true);
    assert.equal(runsOnClaudeSubscription('claude-code', 'opus'), true);
    assert.equal(runsOnClaudeSubscription('claude-code', 'haiku'), true);
  });

  it('leaves the built-in brain and other engines alone', () => {
    assert.equal(runsOnClaudeSubscription('claude-code', 'auto'), false);
    assert.equal(runsOnClaudeSubscription('claude-code', 'gemini-4-hydrogen'), false);
    assert.equal(runsOnClaudeSubscription('codex-cli', 'sonnet'), false);
    assert.equal(runsOnClaudeSubscription(undefined, 'sonnet'), false);
  });
});
