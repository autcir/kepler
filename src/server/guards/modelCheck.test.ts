import { describe, expect, it } from 'vitest';
import { modelVerdictAfterGrace, MODEL_READ_GRACE_MS, verifyPanelIdentity } from './modelCheck';

describe('G-MODELLO: the model the panel shows must be the one that was chosen', () => {
  it('catches the 6/12 case: OpenCode started on Build with another model than the chosen one', () => {
    const panel = ['OpenCode', 'Build · deepseek-v3.2', '> ready'];
    const verdict = verifyPanelIdentity({ model: 'opencode/inkling-free', agentName: 'er0s-codice' }, panel);
    expect(verdict.status).toBe('mismatch');
  });

  it('passes when the chosen agent and model are the ones shown', () => {
    const panel = ['OpenCode', 'er0s-codice · inkling-free', '> ready'];
    expect(verifyPanelIdentity({ model: 'opencode/inkling-free', agentName: 'er0s-codice' }, panel).status).toBe('match');
  });

  it('catches a Claude pane that opened on another family or on Fable', () => {
    expect(verifyPanelIdentity({ model: 'sonnet' }, ['Claude Code', 'Opus 4.1 · Claude Max']).status).toBe('mismatch');
    expect(verifyPanelIdentity({ model: 'sonnet' }, ['Claude Code', 'Fable 5.2']).status).toBe('mismatch');
  });

  it('passes a Claude pane on the chosen family, by alias or full id', () => {
    expect(verifyPanelIdentity({ model: 'sonnet' }, ['Claude Code v2', 'Sonnet 5.5 · Claude Pro']).status).toBe('match');
    expect(verifyPanelIdentity({ model: 'claude-opus-5-5' }, ['claude-opus-5-5']).status).toBe('match');
  });

  it('asks again while the panel shows nothing, and fails after the grace time', () => {
    const quiet = verifyPanelIdentity({ model: 'haiku' }, ['']);
    expect(quiet.status).toBe('unknown');
    expect(modelVerdictAfterGrace(quiet, 0, MODEL_READ_GRACE_MS - 1).status).toBe('unknown');
    expect(modelVerdictAfterGrace(quiet, 0, MODEL_READ_GRACE_MS).status).toBe('mismatch');
  });

  it('leaves a match untouched after the grace time', () => {
    const ok = verifyPanelIdentity({ model: 'haiku' }, ['Haiku 5.5']);
    expect(modelVerdictAfterGrace(ok, 0, MODEL_READ_GRACE_MS * 10).status).toBe('match');
  });
});
