import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import express from 'express';
import { createServer as createViteServer, type ViteDevServer } from 'vite';
import { createApiRouter } from './src/server/api';
import { AutonomousGovernorDaemon } from './src/server/autonomous/daemon';
import { startMorningBenchFromEnv } from './src/server/brain/morningBench';
import { attachPtyWebSocketServer } from './src/server/execution/webPtyWs';
import { HerdrLiveMonitor } from './src/server/integrations/herdrLiveMonitor';
import { shutdownMcpStdioPool } from './src/server/integrations/mcpStdio';
import { configureVaultKeyFile, isLoopbackBindHost, SessionManager } from './src/server/security';
import { CommandCenterStore } from './src/server/store';

function resolveServerArgs(): { port: number; host: string } {
  const argv = process.argv.slice(2);
  let port = Number(process.env.PORT || 3000);
  let host = process.env.HOST || '0.0.0.0';

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) port = parsed;
      i += 1;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice(7));
      if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) port = parsed;
    } else if (arg === '--host' && argv[i + 1]) {
      host = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--host=')) {
      host = arg.slice(7);
    }
  }

  return { port, host };
}

function isAllowedOrigin(origin: string, reqHost: string | undefined): boolean {
  try {
    const parsed = new URL(origin);
    if (reqHost && parsed.host.toLowerCase() === reqHost.toLowerCase()) return true;
  } catch {
    return false;
  }
  const extra = (process.env.AUTCIR_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return extra.includes(origin);
}

async function startServer(): Promise<void> {
  const { port, host } = resolveServerArgs();
  const app = express();
  const store = new CommandCenterStore(process.env.AUTCIR_STATE_FILE || undefined);
  const vaultKeyPath =
    process.env.KEPLER_VAULT_KEY_PATH?.trim() ||
    resolve(dirname(store.getStorageStats().dbPath), '.kepler-vault.key');
  configureVaultKeyFile(vaultKeyPath);

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Strict security headers & non-wildcard CORS boundary on API endpoints.
  app.use('/api/v1', (req, res, next) => {
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');

    const origin = req.headers.origin;
    if (typeof origin === 'string' && origin.trim()) {
      const reqHost = req.headers['x-forwarded-host']?.toString().split(',')[0]?.trim() || req.headers.host;
      if (isAllowedOrigin(origin, reqHost)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Kepler-Client');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      } else {
        res.status(403).json({ error: 'Cross-origin API request denied by CORS policy' });
        return;
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const daemon = new AutonomousGovernorDaemon(store, 'embedded_bff');
  daemon.start();

  const herdrMonitor = new HerdrLiveMonitor(store, 4500);
  herdrMonitor.start();

  // KS-3: the morning model bench runs at 06:30 when KEPLER_BENCH_COMMAND is set.
  const morningBench = startMorningBenchFromEnv();

  // Host-only capabilities (file editor, shell, PTY) stay off when the server is
  // reachable from other machines. Binding 0.0.0.0/:: is not loopback: allow it
  // only with an explicit operator opt-in.
  const allowHostWorkspace = process.env.KEPLER_ALLOW_HOST_WORKSPACE === 'true' || isLoopbackBindHost(host);
  if (!allowHostWorkspace) {
    console.warn(
      `[Kepler] Host workspace controls are disabled because the server binds ${host}. Set KEPLER_ALLOW_HOST_WORKSPACE=true only on a machine you control.`,
    );
  }
  const sessions = new SessionManager(store.sqlite);
  app.use('/api/v1', createApiRouter(store, sessions, daemon, { allowHostWorkspace }));

  const isProd = process.env.NODE_ENV === 'production';
  const webDist = resolve(process.cwd(), 'out', 'web');
  let vite: ViteDevServer | null = null;

  if (!isProd) {
    // HMR is disabled in middlewareMode; serve a clean zero-WebSocket /@vite/client
    // shim so Vite 7 CSS/HMR module imports work without opening a failing WebSocket.
    const NOOP_VITE_CLIENT = `
const sheetsMap = new Map();
let lastInsertedStyle;
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const data = {};
  return {
    data,
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`;
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(NOOP_VITE_CLIENT);
    });

    vite = await createViteServer({
      configFile: resolve(process.cwd(), 'vite.web.config.ts'),
      server: { middlewareMode: true, hmr: false, ws: false, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (existsSync(webDist)) {
    app.use(express.static(webDist));
    app.use((_req, res) => {
      res.sendFile(resolve(webDist, 'index.html'));
    });
  } else {
    app.use((_req, res) => {
      res.status(503).json({ error: 'Web bundle not built. Run npm run build first.' });
    });
  }

  const httpServer = app.listen(port, host, () => {
    console.log(`[AutCir DevOps Command Center] Listening on http://${host}:${port}`);
  });
  attachPtyWebSocketServer({
    httpServer,
    store,
    sessions,
    allowHostWorkspace,
    isAllowedOrigin,
  });

  let shuttingDown = false;
  const shutdown = (signal: string): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[AutCir DevOps Command Center] Received ${signal}, shutting down cleanly...`);
    herdrMonitor.stop();
    morningBench?.stop();
    daemon.stop();
    shutdownMcpStdioPool();
    httpServer.close(async () => {
      try {
        if (vite) await vite.close();
      } finally {
        process.exit(0);
      }
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

void startServer();
