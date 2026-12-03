import { afterEach, describe, expect, it, vi } from 'vitest';
import { capyApi, siteUrl } from './config';
import { redirectUri } from './providers/shared';

afterEach(() => vi.unstubAllEnvs());

describe('deployment config', () => {
  it('has no fallback deployment: an unset CONVEX_SITE_URL fails with its name', () => {
    vi.stubEnv('CONVEX_SITE_URL', '');
    expect(() => siteUrl()).toThrow('CONVEX_SITE_URL is not set');
    expect(() => redirectUri('google')).toThrow('CONVEX_SITE_URL is not set');
  });

  it('builds OAuth callbacks on this deployment, without a doubled slash', () => {
    vi.stubEnv('CONVEX_SITE_URL', 'https://example.convex.site/');
    expect(redirectUri('slack')).toBe('https://example.convex.site/oauth/slack/callback');
  });

  it("defaults to Capy's public API, and CAPY_API_URL overrides it", () => {
    vi.stubEnv('CAPY_API_URL', '');
    expect(capyApi()).toBe('https://api.capy.ai/api/v1');
    vi.stubEnv('CAPY_API_URL', 'https://capy.example/api/v1/');
    expect(capyApi()).toBe('https://capy.example/api/v1');
  });
});
