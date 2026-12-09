#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const packageRoot = path.resolve(__dirname, '..');

function printHelp() {
  console.log(`Kepler — AI Engineering Command Center

Usage:
  kepler [options]

Options:
  -p, --port <number>       HTTP/WebSocket server port (default: 3000)
  -H, --host <address>      Bind host address (default: 0.0.0.0)
  -w, --workspace <path>    Attach workspace root directory (sets KEPLER_ALLOW_HOST_WORKSPACE=1)
  -h, --help                Show this help message
`);
}

const args = process.argv.slice(2);
const env = { ...process.env };

for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '-h' || arg === '--help') {
    printHelp();
    process.exit(0);
  }
  if ((arg === '-p' || arg === '--port') && args[i + 1]) {
    const portNum = Number.parseInt(args[i + 1], 10);
    if (!Number.isFinite(portNum) || portNum <= 0 || portNum > 65535) {
      console.error(`Invalid port: ${args[i + 1]}`);
      process.exit(1);
    }
    env.PORT = String(portNum);
    i += 1;
    continue;
  }
  if ((arg === '-H' || arg === '--host') && args[i + 1]) {
    env.HOST = args[i + 1];
    i += 1;
    continue;
  }
  if ((arg === '-w' || arg === '--workspace') && args[i + 1]) {
    const resolved = path.resolve(process.cwd(), args[i + 1]);
    env.KEPLER_ALLOW_HOST_WORKSPACE = '1';
    env.KEPLER_HOST_WORKSPACE_ROOT = resolved;
    i += 1;
  }
}

const localTsx = path.join(
  packageRoot,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'tsx.cmd' : 'tsx',
);
const serverEntry = path.join(packageRoot, 'server.ts');

const cmd = fs.existsSync(localTsx) ? localTsx : 'npx';
const cmdArgs = fs.existsSync(localTsx) ? [serverEntry] : ['tsx', serverEntry];

const child = spawn(cmd, cmdArgs, {
  cwd: packageRoot,
  env,
  stdio: 'inherit',
  shell: false,
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    if (!child.killed) child.kill(sig);
  });
}

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});
