import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface BrowserAgentAccess {
  endpoint: string;
  configPath: string;
}

export async function openBrowserAgent(
  execute: (request: unknown, saveScreenshot: (data: Buffer) => Promise<string>) => Promise<unknown>,
) {
  const token = randomBytes(32).toString('hex');
  const expected = Buffer.from(`Bearer ${token}`);
  let closed = false;
  let busy = false;
  let directory: string | undefined;

  async function saveScreenshot(data: Buffer) {
    if (closed || !directory) throw new Error('Browser access revoked');
    const path = join(directory, 'preview.png');
    await writeFile(path, data, { mode: 0o600 });
    return path;
  }

  const server = createServer({ requestTimeout: 5000, headersTimeout: 5000 }, async (request, response) => {
    response.setHeader('Content-Type', 'application/json');
    response.setHeader('Cache-Control', 'no-store');
    const reply = (status: number, body: unknown) => {
      response.writeHead(status, { Connection: 'close' });
      response.end(JSON.stringify(body));
    };

    const auth = Buffer.from(request.headers.authorization ?? '');
    if (closed || request.headers.origin || auth.length !== expected.length || !timingSafeEqual(auth, expected)) {
      reply(403, { error: 'Browser access denied' });
      return;
    }
    if (request.method !== 'POST' || request.url !== '/qa' || request.headers['content-type'] !== 'application/json') {
      reply(400, { error: 'Use POST /qa with application/json' });
      return;
    }
    const length = Number(request.headers['content-length']);
    if (!Number.isSafeInteger(length) || length < 1 || length > 4096) {
      reply(413, { error: 'Browser request must have a body of 1–4096 bytes' });
      return;
    }
    if (busy) {
      reply(409, { error: 'A browser action is already running' });
      return;
    }

    busy = true;
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(chunk);
      if (closed) throw new Error('Browser access revoked');
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
      reply(200, await execute(body, saveScreenshot));
    } catch (error) {
      reply(400, { error: error instanceof Error ? error.message : 'Browser action failed' });
    } finally {
      busy = false;
    }
  });
  server.setTimeout(5000, (socket) => socket.destroy());
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve();
    });
  });
  const { port } = server.address() as AddressInfo;
  const endpoint = `http://127.0.0.1:${port}/qa`;
  let configPath: string;
  try {
    directory = await mkdtemp(join(tmpdir(), 'vdo-browser-'));
    configPath = join(directory, 'curl.conf');
    await writeFile(configPath, `url = "${endpoint}"\nheader = "Authorization: Bearer ${token}"\nheader = "Content-Type: application/json"\nmax-time = 5\n`, { mode: 0o600 });
  } catch (error) {
    server.close();
    if (directory) await rm(directory, { recursive: true, force: true });
    throw error;
  }
  const credentialsDirectory = directory;

  return {
    access: { endpoint, configPath } satisfies BrowserAgentAccess,
    close() {
      closed = true;
      server.close();
      server.closeAllConnections();
      void rm(credentialsDirectory, { recursive: true, force: true }).catch(() => undefined);
    },
  };
}
