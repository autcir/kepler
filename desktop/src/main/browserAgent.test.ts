import { readFile, stat } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { openBrowserAgent } from './browserAgent';
import { browserPageActionSource, parseBrowserPageAction } from './browserAgentPage';
import { isPreviewLoopback, previewUrl } from '../shared/workspaceBrowser';

describe('VDO preview access', () => {
  it('accepts HTTPS and HTTP loopback URLs without credentials', () => {
    expect(previewUrl('https://example.com')?.origin).toBe('https://example.com');
    expect(previewUrl('http://localhost:3000')?.origin).toBe('http://localhost:3000');
    expect(isPreviewLoopback(new URL('http://[::1]:3000'))).toBe(true);
    for (const invalid of ['file:///tmp/index.html', 'javascript:alert(1)', 'http://example.com', 'https://user:password@localhost', 'http://localhost.example.com', undefined]) {
      expect(previewUrl(invalid)).toBeNull();
    }
  });

  it('accepts bounded actions and serializes selector and value as data', () => {
    const input = { action: 'fill', selector: '#search', value: '" }; throw Error(1); //' };
    const source = browserPageActionSource(parseBrowserPageAction(input));
    expect(source).toContain(JSON.stringify(input));
    expect(() => parseBrowserPageAction({ action: 'evaluate', selector: 'body' })).toThrow();
    expect(() => parseBrowserPageAction({ action: 'fill', selector: 'x', value: 'x'.repeat(1001) })).toThrow();
  });

  it('requires the private config and rejects requests from a browser origin', async () => {
    const execute = vi.fn(async () => ({ text: 'ready' }));
    const agent = await openBrowserAgent(execute);
    const { endpoint, configPath } = agent.access;
    try {
      const config = await readFile(configPath, 'utf8');
      if (process.platform !== 'win32') expect((await stat(configPath)).mode & 0o777).toBe(0o600);
      const authorization = config.match(/Authorization: (Bearer [0-9a-f]+)/)?.[1];
      if (!authorization) throw new Error('Missing local authorization');
      const body = JSON.stringify({ action: 'inspect' });
      const headers = { 'content-type': 'application/json', authorization };
      expect((await fetch(endpoint, { method: 'POST', body })).status).toBe(403);
      expect((await fetch(endpoint, {
        method: 'POST', body, headers: { ...headers, origin: 'http://localhost:3000' },
      })).status).toBe(403);
      const accepted = await fetch(endpoint, { method: 'POST', body, headers });
      expect(await accepted.json()).toEqual({ text: 'ready' });
      expect(execute).toHaveBeenCalledExactlyOnceWith({ action: 'inspect' }, expect.any(Function));
    } finally {
      agent.close();
    }
    await expect(fetch(endpoint, { method: 'POST', body: '{}' })).rejects.toThrow();
  });
});
