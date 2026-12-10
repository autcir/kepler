import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { boardAgent, boardBinary, boardDirFor, callBoardTool } from './swarmBoardTools';

const binary = boardBinary();
// The desktop job has no Rust toolchain: the binary is there only when somebody built it. Ask the
// binary itself, so a name on PATH that does not answer is not taken for a server.
const runnable = spawnSync(binary, ['--help'], { stdio: 'ignore', timeout: 10_000 }).status === 0;
const dirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kepler-brain-board-'));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('swarm board tools for the Brain', () => {
  it.skipIf(!runnable)('posts, reads back and reports the roster through the real MCP server', async () => {
    const dir = tempDir();
    // The worker exists before the brief: a mention is reconciled against the roster.
    await callBoardTool({ dir, agent: 'parser', role: 'worker', tool: 'swarm', args: { action: 'status' } });
    const posted = await callBoardTool({
      dir,
      agent: 'coordinator',
      role: 'coordinator',
      tool: 'post_message',
      args: { text: '@parser the lexer is yours' },
    });
    expect(posted.ok).toBe(true);
    expect(posted.result).toMatchObject({ seq: 1, mentions: ['parser'] });

    const status = await callBoardTool({
      dir,
      agent: 'coordinator',
      role: 'coordinator',
      tool: 'swarm',
      args: { action: 'status' },
    });
    expect(status.ok).toBe(true);
    expect(status.result).toMatchObject({ head: 1 });
    const members = (status.result as { members: Array<{ name: string; role: string }> }).members;
    expect(members.find((member) => member.name === 'coordinator')?.role).toBe('coordinator');

    const read = await callBoardTool({
      dir,
      agent: 'coordinator',
      role: 'coordinator',
      tool: 'read_board',
      args: { since: 0 },
    });
    expect(read.ok).toBe(true);
    expect((read.result as { messages: unknown[] }).messages).toHaveLength(1);
    expect(readFileSync(join(dir, 'board.jsonl'), 'utf8').trim().split('\n')).toHaveLength(1);
  });

  it.skipIf(!runnable)('the server refuses an empty post', async () => {
    const dir = tempDir();
    const result = await callBoardTool({
      dir,
      agent: 'coordinator',
      role: 'coordinator',
      tool: 'post_message',
      args: { text: '' },
    });
    expect(result.ok).toBe(false);
    expect(String(result.error)).toContain('text');
  });

  it('names the conversation board when the environment does not', () => {
    const previous = process.env.KEPLER_SWARM_DIR;
    delete process.env.KEPLER_SWARM_DIR;
    expect(boardDirFor('conv-1')).toContain('conv-1');
    expect(boardAgent()).toEqual({ agent: 'coordinator', role: 'coordinator' });
    if (previous !== undefined) process.env.KEPLER_SWARM_DIR = previous;
  });
});
