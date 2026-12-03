import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { seal, sealing, sealKept, unseal } from './config';

export function workspaceEncryptionKey(stateFile: string): string {
  const configured = process.env.AUTCIR_ENCRYPTION_KEY?.trim();
  if (configured) return configured;
  const path = `${stateFile}.key`;
  let stored: string;
  try {
    stored = readFileSync(path, 'utf8').trim();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    const key = randomBytes(32).toString('hex');
    const protectedKey = sealing() && sealKept() ? seal(key) : undefined;
    mkdirSync(dirname(path), { recursive: true });
    try {
      writeFileSync(path, protectedKey ? `sealed:${protectedKey}` : key, { flag: 'wx', mode: 0o600 });
      return key;
    } catch (race) {
      if ((race as NodeJS.ErrnoException).code !== 'EEXIST') throw race;
      stored = readFileSync(path, 'utf8').trim();
    }
  }
  const key = stored.startsWith('sealed:') ? unseal(stored.slice(7)) : stored;
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('Cannot unlock the workspace key. The key file was left intact.');
  return key;
}
