import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { computeWebSocketAccept, decodeWsFrames, encodeWsFrame } from './webPtyWs';
import {
  getIsolatedWorktreeDiff,
  mergeIsolatedWorktree,
  validateGitCloneUrl,
} from './worktreeManager';

const dirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kepler-wt-test-'));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('RFC 6455 WebSocket frame helpers', () => {
  it('computes the standard RFC 6455 Sec-WebSocket-Accept digest', () => {
    expect(computeWebSocketAccept('dGhlIHNhbXBsZSBub25jZQ==')).toBe('s3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
  });

  it('encodes and decodes masked and unmasked frames and rejects >64KB frames', () => {
    const raw = encodeWsFrame(0x1, JSON.stringify({ type: 'input', data: 'ls -la\n' }));
    const unmasked = decodeWsFrames(raw);
    expect(unmasked.error).toBeUndefined();
    expect(unmasked.frames).toHaveLength(1);
    expect(unmasked.frames[0]?.payload.toString('utf8')).toBe('{"type":"input","data":"ls -la\\n"}');
    expect(unmasked.remaining.length).toBe(0);

    // Build a masked client frame manually
    const payload = Buffer.from('{"type":"resize","cols":120,"rows":32}', 'utf8');
    const mask = Buffer.from([0x37, 0xfa, 0x21, 0x3d]);
    const maskedPayload = Buffer.from(payload);
    for (let i = 0; i < maskedPayload.length; i += 1) {
      maskedPayload[i] ^= mask[i % 4];
    }
    const maskedFrame = Buffer.concat([Buffer.from([0x81, 0x80 | payload.length]), mask, maskedPayload]);
    const decodedMasked = decodeWsFrames(maskedFrame);
    expect(decodedMasked.error).toBeUndefined();
    expect(decodedMasked.frames[0]?.payload.toString('utf8')).toBe(payload.toString('utf8'));

    // Reject oversized frame (>64 KB)
    const oversizedHeader = Buffer.alloc(10);
    oversizedHeader[0] = 0x81;
    oversizedHeader[1] = 127;
    oversizedHeader.writeBigUInt64BE(BigInt(70_000), 2);
    const oversized = decodeWsFrames(oversizedHeader);
    expect(oversized.error).toBe('Frame exceeds maximum size');
  });
});

describe('Git worktree isolation and clone URL confinement', () => {
  it('refuses worktree diff and merge paths escaping .kepler-worktrees/', () => {
    const root = tempDir();
    const diffEscape = getIsolatedWorktreeDiff(root, join(root, '..', 'outside'));
    expect(diffEscape.ok).toBe(false);

    const mergeEscape = mergeIsolatedWorktree(root, root);
    expect(mergeEscape.ok).toBe(false);
  });

  it('validates allowed HTTPS clone URLs and rejects unsafe schemes or credentials', () => {
    expect(validateGitCloneUrl('autcir/kepler')).toMatchObject({
      ok: true,
      cloneUrl: 'https://github.com/autcir/kepler.git',
      fullName: 'autcir/kepler',
    });
    expect(validateGitCloneUrl('file:///etc/passwd').ok).toBe(false);
    expect(validateGitCloneUrl('http://github.com/autcir/kepler').ok).toBe(false);
    expect(validateGitCloneUrl('https://user:secret@github.com/autcir/kepler').ok).toBe(false);
  });
});
