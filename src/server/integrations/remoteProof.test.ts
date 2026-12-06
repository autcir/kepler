import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { proofLabelForSession, readRegistryEnds, readRemoteProofOutcome, remoteProofInstructions, resolveWorktreeStep } from './remoteProof';

const root = mkdtempSync(join(tmpdir(), 'kepler-proof-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const SHA = 'a'.repeat(40);
const SHA8 = SHA.slice(0, 8);
const registryPath = join(root, 'turno-soliso.md');
const logRoot = join(root, 'logs');

function registry(...lines: string[]) {
  writeFileSync(registryPath, `${lines.join('\n')}\n`);
}

function log(label: string, sha: string, body: string) {
  const dir = join(logRoot, `${label}-${sha.slice(0, 12)}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'out.log'), body);
  return join(dir, 'out.log');
}

describe('remote proof outcome', () => {
  it('builds a safe label from the session id', () => {
    expect(proofLabelForSession('hsess-1a2b3c4d')).toBe('kep-1a2b3c4d');
    expect(proofLabelForSession('hsess-../x;y')).toBe('kep-xy');
  });

  it('is missing when the proof never ran for the commit', () => {
    registry('- 22:00 CET claude prova kep-1 inizio aaaaaaaa: cargo fmt');
    expect(readRemoteProofOutcome('kep-1', SHA, { registryPath, logRoot }).state).toBe('missing');
  });

  it('is green only with exit 0 and a log that names the full revision', () => {
    const path = log('kep-1', SHA, `revision ${SHA}\n    Finished \`dev\` profile in 3s\n`);
    registry(`- 22:01 CET claude prova kep-1 fine ${SHA8}, uscita 0, log ${path}`);
    const outcome = readRemoteProofOutcome('kep-1', SHA, { registryPath, logRoot });
    expect(outcome.state).toBe('green');
    expect(outcome.summary).toContain('green');
  });

  it('does not call a proof green when exit 0 comes with a log that shows no work (6/12)', () => {
    for (const body of ['CLIPPY-FINE 0\n', 'bash: bunx: command not found\n', '']) {
      const path = log('kep-8', SHA, `revision ${SHA}\n${body}`);
      registry(`- 22:01 CET claude prova kep-8 fine ${SHA8}, uscita 0, log ${path}`);
      const outcome = readRemoteProofOutcome('kep-8', SHA, { registryPath, logRoot });
      expect(outcome.state).toBe('missing');
      expect(outcome.summary).toContain('not green');
    }
  });

  it('does not trust a registry line whose log is missing or names another revision', () => {
    registry(`- 22:01 CET claude prova kep-2 fine ${SHA8}, uscita 0, log ${join(logRoot, 'nowhere.log')}`);
    expect(readRemoteProofOutcome('kep-2', SHA, { registryPath, logRoot }).state).toBe('missing');
    const path = log('kep-2', SHA, `revision ${'b'.repeat(40)}\n`);
    registry(`- 22:01 CET claude prova kep-2 fine ${SHA8}, uscita 0, log ${path}`);
    expect(readRemoteProofOutcome('kep-2', SHA, { registryPath, logRoot }).state).toBe('missing');
  });

  it('is red when the last run of that commit failed, and a later green run wins', () => {
    const path = log('kep-3', SHA, `revision ${SHA}\n    Finished \`dev\` profile in 3s\n`);
    registry(`- 22:01 CET claude prova kep-3 fine ${SHA8}, uscita 1, log ${path}`);
    expect(readRemoteProofOutcome('kep-3', SHA, { registryPath, logRoot }).state).toBe('red');
    registry(`- 22:01 CET claude prova kep-3 fine ${SHA8}, uscita 1, log ${path}`, `- 22:05 CET claude prova kep-3 fine ${SHA8}, uscita 0, log ${path}`);
    expect(readRemoteProofOutcome('kep-3', SHA, { registryPath, logRoot }).state).toBe('green');
  });

  it('ignores runs of another label or another commit', () => {
    const path = log('kep-4', SHA, `revision ${SHA}\n`);
    registry(`- 22:01 CET claude prova kep-40 fine ${SHA8}, uscita 0, log ${path}`, `- 22:02 CET claude prova kep-4 fine bbbbbbbb, uscita 0, log ${path}`);
    expect(readRegistryEnds('kep-4', registryPath)).toHaveLength(1);
    expect(readRemoteProofOutcome('kep-4', SHA, { registryPath, logRoot }).state).toBe('missing');
  });

  it('tells the pane the exact runner command', () => {
    const text = remoteProofInstructions('kep-5', '/w/repo');
    expect(text).toContain('prova-soliso.sh /w/repo HEAD kep-5 -- cargo clippy --locked --workspace -- -D warnings');
    expect(text).toContain('alone on the line');
  });
});

describe('step status for a worktree pane', () => {
  it('needs only the commit when no proof is owed', () => {
    expect(resolveWorktreeStep({ committed: true, errorsInText: 3 }).status).toBe('completed');
    expect(resolveWorktreeStep({ committed: false, errorsInText: 0 }).status).toBe('review_required');
    expect(resolveWorktreeStep({ committed: false, errorsInText: 2 }).status).toBe('failed');
  });

  it('closes a proof step only after the green proof', () => {
    const base = { committed: true, errorsInText: 0, proofLabel: 'kep-6', headSha: SHA, registryPath, logRoot };
    registry();
    expect(resolveWorktreeStep(base).status).toBe('review_required');
    const path = log('kep-6', SHA, `revision ${SHA}\n    Finished \`dev\` profile in 3s\n`);
    registry(`- 22:01 CET claude prova kep-6 fine ${SHA8}, uscita 2, log ${path}`);
    expect(resolveWorktreeStep(base).status).toBe('failed');
    registry(`- 22:01 CET claude prova kep-6 fine ${SHA8}, uscita 0, log ${path}`);
    const done = resolveWorktreeStep(base);
    expect(done.status).toBe('completed');
    expect(done.proof?.state).toBe('green');
  });

  it('keeps a committed step open when the tests of the touched files were not seen green (G-PRONTO-FILE)', () => {
    const notReady = { ok: false, reason: 'not ready: 1 test file of the touched files not seen green in the round (src/a.test.ts)' };
    const noProof = resolveWorktreeStep({ committed: true, errorsInText: 0, readiness: notReady });
    expect(noProof.status).toBe('review_required');
    expect(noProof.notReady).toContain('not ready');
    expect(resolveWorktreeStep({ committed: true, errorsInText: 0, readiness: { ok: true } }).status).toBe('completed');
    expect(resolveWorktreeStep({ committed: true, errorsInText: 0 }).status).toBe('completed');
  });

  it('does not close a proof step when the commit cannot be read', () => {
    expect(resolveWorktreeStep({ committed: true, errorsInText: 0, proofLabel: 'kep-7' }).status).toBe('review_required');
  });
});
