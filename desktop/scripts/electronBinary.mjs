#!/usr/bin/env node
// Electron 44 no longer downloads its binary when it installs, and electron-vite dev needs it, so pnpm install and
// pnpm dev fetch it here. Electron's installer does nothing when the binary for this version is already there.
// ELECTRON_SKIP_BINARY_DOWNLOAD=1 skips the download, as it did for older Electrons; CI sets it.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

if (!process.env.ELECTRON_SKIP_BINARY_DOWNLOAD) {
  const install = createRequire(import.meta.url).resolve('electron/install.js');
  process.exit(spawnSync(process.execPath, [install], { stdio: 'inherit' }).status ?? 1);
}
