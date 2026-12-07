import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'vitest';
import { compactConversationHistory, getBrainToolSchemas } from './llmStream';
import { dispatchOperationalAlert, emitOtelSpan } from '../integrations/telemetryAndAlerts';
import { CommandCenterStore } from '../store';

describe('llmStream tool schema parity & history compaction', () => {
  it('derives identical 13-tool definitions across Gemini, Anthropic, and OpenAI schemas', () => {
    const schemas = getBrainToolSchemas();
    assert.equal(schemas.gemini.length, 13);
    assert.equal(schemas.anthropic.length, 13);
    assert.equal(schemas.openai.length, 13);

    const geminiNames = schemas.gemini.map((t) => t.name);
    const anthropicNames = schemas.anthropic.map((t) => t.name);
    const openAiNames = schemas.openai.map((t) => t.function.name);

    assert.deepEqual(geminiNames, anthropicNames);
    assert.deepEqual(geminiNames, openAiNames);

    for (let i = 0; i < schemas.gemini.length; i += 1) {
      const gProps = Object.keys(schemas.gemini[i].parameters?.properties ?? {}).sort();
      const aProps = Object.keys(schemas.anthropic[i].input_schema.properties).sort();
      const oProps = Object.keys(schemas.openai[i].function.parameters.properties).sort();
      assert.deepEqual(gProps, aProps);
      assert.deepEqual(gProps, oProps);
    }
  });

  it('compacts long histories into a structured digest plus recent turns', () => {
    const turns = Array.from({ length: 14 }, (_, idx) => ({
      id: `turn-${idx}`,
      sessionId: 'sess-1',
      role: (idx % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: `Turn ${idx} message content`,
      createdAt: new Date(1700000000000 + idx * 1000).toISOString(),
    }));

    const compacted = compactConversationHistory(turns, 6, 50_000);
    assert.equal(compacted.compactedCount, 8);
    assert.equal(compacted.turns.length, 7);
    assert.ok(compacted.turns[0].content.includes('Compacted Conversation Memory — 8 earlier turn(s) summarized'));
  });
});

describe('telemetryAndAlerts SSRF safety', () => {
  it('blocks private/loopback Slack and OTLP collector URLs without throwing', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kepler-telemetry-'));
    const store = new CommandCenterStore(path.join(tmpDir, 'state.json'));
    try {
      const state = store.getState();
      const slack = state.integrations.find((i) => i.id === 'slack');
      if (slack) slack.endpointUrl = 'http://127.0.0.1:9999/webhook';
      state.otlpConfig = { endpointUrl: 'http://169.254.169.254/v1/traces' };

      const alertRes = await dispatchOperationalAlert(store, {
        severity: 'warning',
        category: 'herdr_blocked',
        title: 'Blocked test',
        message: 'Testing SSRF policy',
      });
      assert.equal(alertRes.delivered.length, 0);
      assert.ok(alertRes.errors.some((e) => e.startsWith('slack:')));

      const spanRes = await emitOtelSpan(store, {
        name: 'test.span',
        operation: 'brain_stream',
        status: 'ok',
        durationMs: 12,
      });
      assert.equal(spanRes.exported, false);
      assert.ok(spanRes.error && spanRes.error.length > 0);
    } finally {
      store.sqlite.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
