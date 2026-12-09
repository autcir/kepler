#!/usr/bin/env node
// pnpm auth:keys [--prod]: gives a Convex deployment the signing keys Convex Auth needs (convex/auth.ts).
//
// It makes an RS256 key pair and sets JWT_PRIVATE_KEY (the private key, PEM on one line) and JWKS (the public key) on
// the deployment, piping each value into `convex env set` so no value reaches the terminal, a file or shell
// history. A deployment that already has JWT_PRIVATE_KEY is left alone: new keys would sign every device out. Pass
// --rotate to replace them anyway. Other arguments (--prod, --deployment-name …) go to the Convex CLI.
import { execFileSync, spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { convexCommand } from './setup.mjs';

const args = process.argv.slice(2);
const rotate = args.includes('--rotate');
const cli = args.filter((a) => a !== '--rotate');

const existing = spawnSync(...convexCommand(['env', 'get', 'JWT_PRIVATE_KEY', ...cli]), { encoding: 'utf8' });
if (existing.status === 0 && existing.stdout.trim() && !rotate) {
  console.log('auth:keys: JWT_PRIVATE_KEY is already set on this deployment, so nothing changed. Pass --rotate to replace it (every device signs in again).');
  process.exit(0);
}

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString().trimEnd().replace(/\n/g, ' ');
const jwks = JSON.stringify({ keys: [{ use: 'sig', alg: 'RS256', ...publicKey.export({ format: 'jwk' }) }] });

for (const [name, value] of [['JWT_PRIVATE_KEY', pem], ['JWKS', jwks]]) {
  execFileSync(...convexCommand(['env', 'set', name, ...cli, ...(rotate ? ['--force'] : [])]), { input: value, stdio: ['pipe', 'ignore', 'inherit'] });
  console.log(`auth:keys: set ${name}.`);
}
