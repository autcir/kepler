import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ANTIGRAVITY_DEFAULT_INSTALLED_SLUGS } from '../shared/storeCatalog';
import { CommandCenterStore } from './store';
import {
  isTrustedRawSkillUrl,
  searchUnifiedOfficialMarketplace,
} from './integrations/marketplaceRegistries';
import {
  getChromeDevToolsMcpStatus,
  normalizeBrowserTargetUrl,
  parseHtmlForBrowserAudit,
  validateBrowserInspectTarget,
} from './execution/browserVerifier';
import {
  extractUrlsFromPrompt,
  selectSwarmSpecialists,
} from './brain/swarmOrchestrator';

describe('Antigravity parity: store defaults, AES-256-GCM vault & JSON hooks', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kepler-parity-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('seeds all 15 Antigravity plugins, Chrome DevTools MCP (SEP-1865), and default JSON hooks', () => {
    const store = new CommandCenterStore(join(dir, 'workspace.json'));
    const state = store.getState();

    expect(state.installedPlugins.length).toBeGreaterThanOrEqual(ANTIGRAVITY_DEFAULT_INSTALLED_SLUGS.length);
    for (const slug of ANTIGRAVITY_DEFAULT_INSTALLED_SLUGS) {
      expect(state.installedPlugins.some((p) => p.slug === slug)).toBe(true);
    }

    const swarm = state.installedPlugins.find((p) => p.slug === 'swarm');
    expect(swarm).toMatchObject({ builtIn: true, enabled: true });

    const n8n = state.installedPlugins.find((p) => p.slug === 'n8n');
    expect(n8n).toMatchObject({ enabled: false });

    for (const reqSlug of ['cloudflare', 'figma', 'mobbin', 'stripe']) {
      const p = state.installedPlugins.find((x) => x.slug === reqSlug);
      expect(p?.setupRequired).toBe(true);
    }

    const chromeMcp = state.installedMcpServers.find((m) => m.slug === 'chrome-devtools-mcp');
    expect(chromeMcp).toBeDefined();
    expect(chromeMcp?.command).toContain('chrome-devtools-mcp@latest');
    expect(chromeMcp?.mcpAppSpec).toBe('SEP-1865');

    const chromeStatus = getChromeDevToolsMcpStatus(store);
    expect(chromeStatus.installed).toBe(true);
    expect(chromeStatus.enabled).toBe(true);

    expect(state.jsonHooks.length).toBeGreaterThanOrEqual(2);
  });

  it('reconciles legacy workspace snapshots without losing existing plugins', () => {
    const file = join(dir, 'legacy.json');
    const store = new CommandCenterStore(file);
    store.save();

    // Simulate an older persisted snapshot with empty installedPlugins & missing jsonHooks
    const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    raw.installedPlugins = [];
    raw.installedMcpServers = [];
    delete raw.jsonHooks;
    writeFileSync(file, JSON.stringify(raw));

    const reloaded = new CommandCenterStore(file);
    expect(reloaded.getState().installedPlugins.some((p) => p.slug === 'swarm')).toBe(true);
    expect(reloaded.getState().installedMcpServers.some((m) => m.slug === 'chrome-devtools-mcp')).toBe(true);
    expect(reloaded.getState().jsonHooks.length).toBeGreaterThanOrEqual(2);
  });

  it('encrypts plugin secrets in AES-256-GCM vault and redacts them from backup exports', () => {
    const store = new CommandCenterStore(join(dir, 'vault.json'));
    const stripe = store.getState().installedPlugins.find((p) => p.slug === 'stripe')!;
    expect(stripe.setupRequired).toBe(true);

    store.setPluginSecret(stripe.id, 'rk_live_super_secret_kepler_test_999');
    expect(store.hasPluginSecret(stripe.id)).toBe(true);
    expect(store.getPluginSecret(stripe.id)).toBe('rk_live_super_secret_kepler_test_999');
    expect(stripe.hasSecret).toBe(true);

    const backup = store.exportBackupSnapshot();
    const serialized = JSON.stringify(backup.snapshot);
    expect(serialized).not.toContain('rk_live_super_secret_kepler_test_999');
    expect(serialized).not.toContain('autcir-enc:v1:');
    expect(backup.snapshot.sealedPluginSecrets).toEqual({});
  });
});

describe('Official Multi-Ecosystem Marketplace & Trusted SKILL.md allowlist', () => {
  it('filters curated official catalog offline across ecosystems', async () => {
    const all = await searchUnifiedOfficialMarketplace({ source: 'all', query: '', live: false });
    expect(all.items.length).toBeGreaterThanOrEqual(20);

    const anthropic = await searchUnifiedOfficialMarketplace({ source: 'anthropic', query: '', live: false });
    expect(anthropic.items.length).toBeGreaterThan(0);
    expect(
      anthropic.items.every((i) => i.source === 'anthropic' || (i.kind === 'skill' && i.category === 'anthropic')),
    ).toBe(true);

    const openai = await searchUnifiedOfficialMarketplace({ source: 'openai', query: '', live: false });
    expect(openai.items.length).toBeGreaterThan(0);

    const skillsOnly = await searchUnifiedOfficialMarketplace({ source: 'skills_market', query: '', live: false });
    expect(skillsOnly.items.length).toBeGreaterThan(0);
    expect(skillsOnly.items.every((i) => i.kind === 'skill')).toBe(true);
  });

  it('strictly allowlists official SKILL.md raw URLs and rejects untrusted hosts', () => {
    expect(isTrustedRawSkillUrl('https://raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/SKILL.md')).toBe(true);
    expect(isTrustedRawSkillUrl('https://raw.githubusercontent.com/openai/skills/main/skills/codex/SKILL.md')).toBe(true);
    expect(isTrustedRawSkillUrl('https://raw.githubusercontent.com/evil-org/malicious/main/SKILL.md')).toBe(false);
    expect(isTrustedRawSkillUrl('http://169.254.169.254/latest/meta-data/')).toBe(false);
    expect(isTrustedRawSkillUrl('https://example.com/SKILL.md')).toBe(false);
  });
});

describe('Live /browser Production Verifier SSRF guards & HTML audit parser', () => {
  it('blocks cloud metadata, private RFC1918, and non-HTTP schemes while supporting loopback when explicitly allowed', () => {
    expect(validateBrowserInspectTarget('http://169.254.169.254/latest/meta-data').ok).toBe(false);
    expect(validateBrowserInspectTarget('http://metadata.google.internal/computeMetadata/v1/').ok).toBe(false);
    expect(validateBrowserInspectTarget('http://10.0.0.1/admin').ok).toBe(false);
    expect(validateBrowserInspectTarget('file:///etc/passwd').ok).toBe(false);
    expect(validateBrowserInspectTarget('javascript:alert(1)').ok).toBe(false);

    expect(validateBrowserInspectTarget('http://localhost:3000', { allowLoopback: true }).ok).toBe(true);
    expect(normalizeBrowserTargetUrl('localhost:3000')).toBe('http://localhost:3000');
    expect(normalizeBrowserTargetUrl('example.com')).toBe('https://example.com');
  });

  it('extracts SEO metadata, headings, missing alt text, placeholder images, and iframe frame-blocking headers', () => {
    const sampleHtml = `<!doctype html>
      <html>
        <head>
          <title>Kepler Production Demo</title>
          <meta name="description" content="Official Kepler demo page" />
          <link rel="canonical" href="https://demo.example.com/" />
        </head>
        <body>
          <h1>Welcome to Kepler</h1>
          <h2>Architecture</h2>
          <img src="/hero.png" alt="Hero banner" />
          <img src="https://placehold.co/600x400" />
          <a href="/docs">Docs</a>
        </body>
      </html>`;

    const audit = parseHtmlForBrowserAudit(sampleHtml, {
      url: 'https://demo.example.com',
      finalUrl: 'https://demo.example.com/',
      statusCode: 200,
      statusText: 'OK',
      latencyMs: 142,
      contentType: 'text/html; charset=utf-8',
      xFrameOptions: 'DENY',
      robotsTxtStatus: 200,
      robotsTxtBody: 'User-agent: *\nAllow: /',
      chromeMcpAvailable: true,
    });

    expect(audit.title).toBe('Kepler Production Demo');
    expect(audit.metaDescription).toBe('Official Kepler demo page');
    expect(audit.canonicalUrl).toBe('https://demo.example.com/');
    expect(audit.headings).toHaveLength(2);
    expect(audit.imageAudit.total).toBe(2);
    expect(audit.imageAudit.missingAlt).toBe(1);
    expect(audit.imageAudit.placeholderSuspects.length).toBe(1);
    expect(audit.iframeBlocked).toBe(true);
    expect(audit.issues.some((i) => /alt/i.test(i.message))).toBe(true);
    expect(audit.issues.some((i) => /placeholder/i.test(i.message))).toBe(true);
  });
});

describe('Parallel /swarm Coordinator specialist routing', () => {
  it('extracts URLs and automatically activates Live Browser Production Verifier for URL/UI missions', () => {
    const prompt = '/swarm audit https://my-shop.example.com for SEO, layout issues, and API security';
    expect(extractUrlsFromPrompt(prompt)).toEqual(['https://my-shop.example.com']);

    const specialists = selectSwarmSpecialists(prompt);
    expect(specialists.length).toBeGreaterThanOrEqual(3);
    expect(specialists.some((s) => s.key === 'browser')).toBe(true);
  });

  it('omits Live Browser Verifier for pure backend/code missions', () => {
    const specialists = selectSwarmSpecialists('/swarm refactor SQLite WAL write mutex in src/server/store.ts');
    expect(specialists.length).toBeGreaterThanOrEqual(3);
    expect(specialists.some((s) => s.key === 'browser')).toBe(false);
  });
});
