import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { createApiRouter } from '../src/server/api.ts';
import { CommandCenterStore } from '../src/server/store.ts';

const withMcp = process.argv.includes('--mcp');
const directory = await mkdtemp(join(tmpdir(), 'vdo-herdr-evidence-'));
const stateFile = join(directory, 'state.json');
const account = { email: 'pilot@example.test', password: randomBytes(24).toString('hex') };
let server, token, mission;

async function startBackend() {
  const app = express();
  app.use('/api/v1', createApiRouter(new CommandCenterStore(stateFile)));
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
}

async function stopBackend() {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  server = undefined;
}

async function call(path, body, method = 'POST') {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(`${path}: ${response.status} ${result.error ?? ''}`);
  return result;
}

try {
  await startBackend();
  ({ token } = await call('/auth/claim', { ...account, name: 'VDO Live MCP Pilot' }));
  const { project } = await call('/projects', { name: 'VDO Live MCP Pilot', environment: 'development' });
  const { repository } = await call('/repositories/attach-local', { projectId: project.id, useWorkspaceRoot: true });
  const endpoint = 'https://mcp.deepwiki.com/mcp';
  if (withMcp) {
    await call('/integrations/mcp', { endpointUrl: endpoint }, 'PUT');
    const verified = await call('/integrations/mcp/test', {});
    assert.ok(verified.ok && verified.integration.discoveredTools.includes('read_wiki_structure'));
  }
  const marker = `VDO_LIVE_${randomBytes(4).toString('hex')}`;
  ({ session: mission } = await call('/autonomous/herdr/sessions', {
    cliId: 'codex-cli',
    projectId: project.id,
    repositoryId: repository.id,
    verticalId: 'v11-documentation',
    ...(withMcp ? { mcp: { endpoint, tools: ['read_wiki_structure'] } } : {}),
    initialPrompt: withMcp
      ? `Use the installed vdo_mission MCP tool read_wiki_structure exactly once for the public repository microsoft/TypeScript. Do not edit files. If and only if the tool returned a wiki structure, respond with this exact final line: ${marker} 12`
      : `Read src/server/brain/verticals.ts in this worktree. Leave all files unchanged. Report the count of EngineeringVertical definitions on a line by itself in the format ${marker} followed by a single space and the count.`,
  }));
  assert.match(mission.paneId, /^w[A-Za-z0-9]+:p[0-9]+$/);
  assert.match(mission.baseCommitSha, /^[0-9a-f]{40,64}$/);
  console.log(`Herdr ${mission.paneId}, base ${mission.baseCommitSha}, worktree ${mission.workingDirectory}`);

  await stopBackend();
  token = undefined;
  await startBackend();
  ({ token } = await call('/auth/login', account));
  const capturePath = `/autonomous/herdr/sessions/${mission.id}/capture`;
  let observed = false;
  let toolSeen = false;
  let approved = false;
  for (let attempt = 0; attempt < 45; attempt++) {
    const captured = await call(capturePath, {});
    assert.ok(captured.captureOk);
    assert.equal(captured.session.paneId, mission.paneId);
    if (withMcp && !approved && captured.session.terminalBuffer.some(({stream, text}) => stream === 'stdout' &&
      text.trim() === 'Allow the vdo_mission MCP server to run tool "read_wiki_structure"?')) {
      const result = await call(`/autonomous/herdr/sessions/${mission.id}/mcp-approval`, { tool:'read_wiki_structure', decision:'allow' });
      assert.equal(result.ok, true);
      approved = true;
      console.log('PASS actual one-time MCP approval via VDO API');
    }
    toolSeen ||= captured.session.terminalBuffer.some(({stream, text}) => stream === 'stdout' && /vdo_mission.*read_wiki_structure/.test(text) && !text.includes('exactly once'));
    if (captured.session.terminalBuffer.some(({ stream, text }) =>
      stream === 'stdout' && text.trim().replace(/^•\s*/, '') === `${marker} 12`)) {
      observed = true;
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  assert.ok(observed, 'No completion marker was observed after the MCP call');
  if (withMcp) {
    assert.ok(approved);
    assert.ok(toolSeen, 'Terminal capture did not show a real MCP tool call.');
  }
  const { evidence } = await call(`/autonomous/herdr/sessions/${mission.id}/collect-evidence`, {});
  assert.equal(evidence.git.diffCheckExitCode, 0);
  assert.equal(evidence.git.status, '');
  console.log(`PASS real backend restart, same Herdr pane, Codex output and Git check. State saved at ${stateFile}`);
} finally {
  try {
    if (mission && /^w[A-Za-z0-9]+:p[0-9]+$/.test(mission.paneId) && server && token) {
      const result = await call(`/autonomous/herdr/sessions/${mission.id}/stop`, {});
      assert.equal(result.session.state, 'stopped');
      console.log('Herdr pane closed');
    }
  } finally {
    await stopBackend();
  }
}
