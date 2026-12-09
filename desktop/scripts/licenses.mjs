#!/usr/bin/env node
// pnpm licenses:check: fails when a package the Mac app ships has a licence outside the allowlist. That's every
// production dependency (pnpm licenses list --prod) plus the devDependencies the build bundles (notices.mjs BUNDLED).
// A licence that isn't open source, unknown, or "SEE LICENSE IN …" fails, so a package like Anthropic's Claude Agent
// SDK can't slip into the app again.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BUNDLED, LEFT_OUT } from './notices.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Permissive licences any shipped package may have (SPDX ids). */
export const ALLOWED = ['MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'BlueOak-1.0.0', 'Unlicense', 'CC0-1.0', 'Python-2.0'];

/** Packages allowed one more licence, each with the obligations THIRD_PARTY_NOTICES.md spells out. */
export const EXCEPTIONS = { 'heic-to': ['LGPL-3.0', 'LGPL-3.0-or-later'] };

/** Whether an SPDX expression is allowed for name: any OR branch whose AND terms are all allowed. */
export function allowed(name, license) {
  const ok = [...ALLOWED, ...(EXCEPTIONS[name] ?? [])];
  return String(license ?? '')
    .replace(/[()]/g, '')
    .split(/\s+OR\s+/i)
    .some((branch) => branch.split(/\s+AND\s+/i).every((term) => ok.includes(term.trim())));
}

/** "name@versions (licence)" for every package in pnpm's licences list that isn't allowed; `only` keeps those names. */
export function disallowed(licenses, only) {
  const out = [];
  for (const [group, pkgs] of Object.entries(licenses)) {
    for (const p of pkgs) {
      if ((only && !only.includes(p.name)) || LEFT_OUT.some((x) => p.name.startsWith(x))) continue;
      const license = p.license ?? group;
      if (!allowed(p.name, license)) out.push(`${p.name}@${p.versions.join(', ')} (${license})`);
    }
  }
  return out.sort();
}

/** pnpm's licences list for this package, production dependencies only when prod. */
export function pnpmLicenses(prod) {
  const r = spawnSync('pnpm', ['licenses', 'list', '--json', ...(prod ? ['--prod'] : [])], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, shell: process.platform === 'win32' });
  if (r.status !== 0) throw new Error(r.stderr || r.error?.message || 'pnpm licenses list failed');
  return JSON.parse(r.stdout);
}

/** Every shipped package whose licence isn't allowed. */
export const check = () => [...disallowed(pnpmLicenses(true)), ...disallowed(pnpmLicenses(false), BUNDLED)];

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bad = check();
  if (bad.length) {
    console.error(`licenses: ${bad.length} shipped package(s) outside the allowlist (scripts/licenses.mjs):\n  ${bad.join('\n  ')}`);
    process.exit(1);
  }
  console.log('licenses: every shipped package is on the allowlist.');
}
