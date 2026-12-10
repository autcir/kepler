import { randomUUID } from 'node:crypto';
import type { HerdrSession } from '../../shared/commandCenter';
import type {
  ChromeDevToolsMcpStatus,
  JsonHookEvent,
  LiveBrowserInspectResult,
} from '../../shared/storeCatalog';
import type { Role } from '../../shared/commandCenter';
import { realtimeBus } from '../realtimeBus';
import {
  isCloudMetadataAddress,
  redactSecrets,
  validateAndResolveExternalUrl,
  validateExternalUrl,
} from '../security';
import type { CommandCenterStore } from '../store';

const MAX_BODY_BYTES = 512 * 1024;
const MAX_REDIRECT_HOPS = 4;

const PLACEHOLDER_RE = /\b(placeholder|placehold\.co|dummyimage\.com|lorem\s+ipsum|illustrazione|dummy|coming\s+soon|sample\s+image|todo\.png)\b/i;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '));
}

export function normalizeBrowserTargetUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  // Preserve explicit non-HTTP schemes (e.g. file://, javascript:, ftp://) so protocol validation rejects them
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function isLoopbackHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1' || lower === '::1' || lower === '[::1]';
}

export function validateBrowserInspectTarget(
  rawUrl: string,
  options: { allowLoopback?: boolean } = {},
): { ok: true; url: string } | { ok: false; error: string } {
  const normalized = normalizeBrowserTargetUrl(rawUrl);
  if (!normalized) {
    return { ok: false, error: 'URL is required' };
  }
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return { ok: false, error: 'Invalid URL format' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// URLs are supported' };
  }
  if (isCloudMetadataAddress(parsed.hostname)) {
    return { ok: false, error: 'Cloud metadata addresses are blocked for security' };
  }
  if (options.allowLoopback && isLoopbackHostname(parsed.hostname)) {
    return { ok: true, url: parsed.toString() };
  }
  const ext = validateExternalUrl(parsed.toString(), {
    allowPrivate: process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true',
  });
  if (!ext.ok) {
    return { ok: false, error: ext.error || 'Target URL is not allowed' };
  }
  return { ok: true, url: parsed.toString() };
}

export function parseHtmlForBrowserAudit(
  html: string,
  meta: {
    url: string;
    finalUrl: string;
    statusCode: number;
    statusText: string;
    latencyMs: number;
    contentType: string;
    xFrameOptions?: string | null;
    contentSecurityPolicy?: string | null;
    robotsTxtStatus?: number;
    robotsTxtBody?: string;
    chromeMcpAvailable?: boolean;
  },
): LiveBrowserInspectResult {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]).slice(0, 180) : '';

  const metaTags = Array.from(html.matchAll(/<meta\b[^>]*>/gi)).map((m) => m[0]);
  const readMetaContent = (nameValue: string): string => {
    for (const tag of metaTags) {
      const nameMatch = tag.match(/\b(?:name|property)\s*=\s*["']([^"']+)["']/i);
      if (nameMatch && nameMatch[1].toLowerCase() === nameValue.toLowerCase()) {
        const contentMatch = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i);
        if (contentMatch) return decodeHtmlEntities(contentMatch[1]).slice(0, 320);
      }
    }
    return '';
  };

  const metaDescription = readMetaContent('description') || readMetaContent('og:description');
  const robotsMeta = readMetaContent('robots') || undefined;
  const canonicalMatch = html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["'][^>]*>/i);
  const canonicalUrl = canonicalMatch ? canonicalMatch[1].trim() : undefined;

  const headings: Array<{ level: 'h1' | 'h2' | 'h3'; text: string }> = [];
  for (const match of html.matchAll(/<(h[1-3])\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const level = match[1].toLowerCase() as 'h1' | 'h2' | 'h3';
    const text = stripTags(match[2]).slice(0, 140);
    if (text) headings.push({ level, text });
    if (headings.length >= 24) break;
  }

  let totalImages = 0;
  let missingAlt = 0;
  const placeholderSuspects: string[] = [];
  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    totalImages += 1;
    const tag = match[0];
    const altMatch = tag.match(/\balt\s*=\s*["']([^"']*)["']/i);
    const srcMatch = tag.match(/\bsrc\s*=\s*["']([^"']*)["']/i);
    const altVal = altMatch ? decodeHtmlEntities(altMatch[1]) : '';
    const srcVal = srcMatch ? srcMatch[1] : '';
    if (!altMatch || !altVal.trim()) {
      missingAlt += 1;
    }
    if (PLACEHOLDER_RE.test(altVal) || PLACEHOLDER_RE.test(srcVal)) {
      placeholderSuspects.push((altVal || srcVal).slice(0, 100));
    }
  }

  const linkCount = (html.match(/<a\b[^>]*href=/gi) ?? []).length;
  const scriptCount = (html.match(/<script\b[^>]*>/gi) ?? []).length;

  const strippedVisible = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ');
  const visibleTextPreview = redactSecrets(stripTags(strippedVisible)).slice(0, 2600);

  const xfo = (meta.xFrameOptions ?? '').trim();
  const csp = (meta.contentSecurityPolicy ?? '').trim();
  const cspBlocksFrame = /frame-ancestors\s+[^;]*(?:'none'|'self')/i.test(csp);
  const xfoBlocksFrame = /deny|sameorigin/i.test(xfo);
  const iframeBlocked = Boolean(xfoBlocksFrame || cspBlocksFrame);
  const framePolicyHeader = xfo || (cspBlocksFrame ? 'CSP frame-ancestors restricted' : undefined);

  let robotsTxtAllowsAll: boolean | undefined;
  if (typeof meta.robotsTxtBody === 'string' && meta.robotsTxtStatus === 200) {
    robotsTxtAllowsAll = !/disallow:\s*\/\s*$/im.test(meta.robotsTxtBody);
  }

  const issues: Array<{ severity: 'error' | 'warn' | 'info'; message: string }> = [];
  if (meta.statusCode >= 400 || meta.statusCode === 0) {
    issues.push({ severity: 'error', message: `HTTP status ${meta.statusCode} (${meta.statusText || 'error'})` });
  }
  if (!title) {
    issues.push({ severity: 'warn', message: 'Missing <title> tag in HTML document.' });
  }
  if (!metaDescription) {
    issues.push({ severity: 'warn', message: 'Missing <meta name="description"> tag for SEO snippet.' });
  }
  if (missingAlt > 0) {
    issues.push({ severity: 'warn', message: `${missingAlt} of ${totalImages} image(s) missing alt text.` });
  }
  if (placeholderSuspects.length > 0) {
    issues.push({
      severity: 'warn',
      message: `Detected ${placeholderSuspects.length} possible placeholder image(s): ${placeholderSuspects.slice(0, 3).join(', ')}`,
    });
  }
  if (PLACEHOLDER_RE.test(visibleTextPreview)) {
    issues.push({ severity: 'warn', message: 'Visible body copy contains placeholder wording (e.g. lorem/placeholder/illustrazione).' });
  }
  if (robotsTxtAllowsAll === false) {
    issues.push({ severity: 'warn', message: '/robots.txt contains Disallow: / blocking crawlers.' });
  }
  if (iframeBlocked) {
    issues.push({
      severity: 'info',
      message: `Site restricts iframe embedding (${framePolicyHeader}). Live DOM Snapshot & Chrome DevTools MCP bridge are active.`,
    });
  }

  return {
    url: meta.url,
    finalUrl: meta.finalUrl,
    ok: meta.statusCode >= 200 && meta.statusCode < 400,
    statusCode: meta.statusCode,
    statusText: meta.statusText,
    latencyMs: meta.latencyMs,
    contentType: meta.contentType,
    title,
    metaDescription,
    canonicalUrl,
    robotsMeta,
    robotsTxtStatus: meta.robotsTxtStatus,
    robotsTxtAllowsAll,
    iframeBlocked,
    framePolicyHeader,
    headings,
    imageAudit: {
      total: totalImages,
      missingAlt,
      placeholderSuspects: placeholderSuspects.slice(0, 8),
    },
    linkCount,
    scriptCount,
    visibleTextPreview,
    issues,
    checkedAt: new Date().toISOString(),
    chromeMcpAvailable: meta.chromeMcpAvailable,
  };
}

async function readLimitedText(res: Response, maxBytes = MAX_BODY_BYTES): Promise<string> {
  if (!res.body) return (await res.text()).slice(0, maxBytes);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        const remaining = maxBytes - total;
        if (remaining <= 0) break;
        chunks.push(value.byteLength > remaining ? value.subarray(0, remaining) : value);
        total += Math.min(value.byteLength, remaining);
        if (total >= maxBytes) break;
      }
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // ignore cancel errors
    }
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function getChromeDevToolsMcpStatus(store: CommandCenterStore): ChromeDevToolsMcpStatus {
  const srv = store.getState().installedMcpServers.find((s) => s.slug === 'chrome-devtools-mcp');
  if (!srv) {
    return {
      installed: false,
      enabled: false,
      command: 'npx -y chrome-devtools-mcp@latest',
      status: 'missing',
      tools: ['navigate_page', 'take_snapshot', 'take_screenshot', 'list_console_messages', 'list_network_requests'],
    };
  }
  return {
    installed: true,
    enabled: srv.enabled,
    command: srv.command || 'npx -y chrome-devtools-mcp@latest',
    status: srv.status ?? 'unverified',
    tools: srv.tools,
    lastTestedAt: srv.lastTestedAt,
    lastError: srv.lastError,
  };
}

export async function triggerMatchingJsonHooks(
  store: CommandCenterStore,
  event: JsonHookEvent,
  contextTarget: string,
  summary: string,
  actor?: { userId?: string; email?: string; role?: 'system' | Role },
): Promise<string[]> {
  const hooks = store.getState().jsonHooks.filter((h) => h.enabled && h.event === event);
  const notes: string[] = [];
  const ts = new Date().toISOString();

  for (const hook of hooks) {
    const matcher = hook.matcher.trim();
    const matched =
      !matcher ||
      matcher === '*' ||
      (matcher.endsWith('*')
        ? contextTarget.toLowerCase().startsWith(matcher.slice(0, -1).toLowerCase())
        : contextTarget.toLowerCase().includes(matcher.toLowerCase()));
    if (!matched) continue;

    hook.triggerCount = (hook.triggerCount || 0) + 1;
    hook.lastTriggeredAt = ts;
    hook.updatedAt = ts;

    if (hook.actionType === 'inject_note' && hook.note) {
      notes.push(`[Hook: ${hook.name}] ${hook.note}`);
    } else if (hook.actionType === 'append_audit') {
      store.appendAudit({
        actorUserId: actor?.userId || 'system',
        actorEmail: actor?.email || 'system@kepler.local',
        actorRole: actor?.role || 'system',
        action: `hook:${event}`,
        resourceType: 'json_hook',
        resourceId: hook.id,
        outcome: 'success',
        details: redactSecrets(`${hook.name}: ${summary}`).slice(0, 400),
      });
    } else if (hook.actionType === 'webhook_post' && hook.targetUrl) {
      const check = validateExternalUrl(hook.targetUrl, {
        allowPrivate: process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true',
      });
      if (check.ok) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        try {
          await fetch(hook.targetUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'User-Agent': 'Kepler-JSON-Hook/1.0' },
            body: JSON.stringify({ event, target: contextTarget, summary: redactSecrets(summary), timestamp: ts }),
            signal: controller.signal,
          });
        } catch {
          // Hook webhook failure must not crash primary workflow
        } finally {
          clearTimeout(timer);
        }
      }
    }
  }
  if (hooks.length > 0) {
    store.save();
  }
  return notes;
}

export async function inspectLiveBrowserUrl(
  rawUrl: string,
  options: { allowLoopback?: boolean; store?: CommandCenterStore } = {},
): Promise<LiveBrowserInspectResult> {
  const validation = validateBrowserInspectTarget(rawUrl, { allowLoopback: options.allowLoopback });
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const startedAt = Date.now();
  let currentUrl = validation.url;
  let finalResponse: Response | null = null;
  const allowPrivate = process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true';

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
    const parsed = new URL(currentUrl);
    if (!(options.allowLoopback && isLoopbackHostname(parsed.hostname))) {
      const dnsCheck = await validateAndResolveExternalUrl(currentUrl, { allowPrivate });
      if (!dnsCheck.ok) {
        throw new Error(dnsCheck.error || 'Resolved target IP is blocked by SSRF policy');
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; KeplerLiveBrowserVerifier/1.0; +https://kepler.local)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        signal: controller.signal,
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          finalResponse = res;
          break;
        }
        const nextUrl = new URL(location, currentUrl).toString();
        const hopCheck = validateBrowserInspectTarget(nextUrl, { allowLoopback: options.allowLoopback });
        if (!hopCheck.ok) {
          throw new Error(`Redirect blocked: ${hopCheck.error}`);
        }
        currentUrl = hopCheck.url;
        continue;
      }

      finalResponse = res;
      break;
    } finally {
      clearTimeout(timer);
    }
  }

  if (!finalResponse) {
    throw new Error('Too many redirects while inspecting target URL');
  }

  const latencyMs = Date.now() - startedAt;
  const contentType = finalResponse.headers.get('content-type') || 'text/html';
  const body = await readLimitedText(finalResponse, MAX_BODY_BYTES);

  // Best-effort /robots.txt check on the final origin
  let robotsTxtStatus: number | undefined;
  let robotsTxtBody: string | undefined;
  try {
    const robotsUrl = new URL('/robots.txt', currentUrl).toString();
    const rCtrl = new AbortController();
    const rTimer = setTimeout(() => rCtrl.abort(), 3000);
    try {
      const rRes = await fetch(robotsUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': 'KeplerLiveBrowserVerifier/1.0' },
        signal: rCtrl.signal,
      });
      robotsTxtStatus = rRes.status;
      if (rRes.ok) {
        robotsTxtBody = (await readLimitedText(rRes, 16 * 1024)).slice(0, 4096);
      }
    } finally {
      clearTimeout(rTimer);
    }
  } catch {
    // ignore robots.txt fetch errors
  }

  const chromeMcp = options.store ? getChromeDevToolsMcpStatus(options.store) : undefined;
  const result = parseHtmlForBrowserAudit(body, {
    url: validation.url,
    finalUrl: currentUrl,
    statusCode: finalResponse.status,
    statusText: finalResponse.statusText,
    latencyMs,
    contentType,
    xFrameOptions: finalResponse.headers.get('x-frame-options'),
    contentSecurityPolicy: finalResponse.headers.get('content-security-policy'),
    robotsTxtStatus,
    robotsTxtBody,
    chromeMcpAvailable: Boolean(chromeMcp?.installed && chromeMcp?.enabled),
  });

  if (options.store) {
    const hookNotes = await triggerMatchingJsonHooks(
      options.store,
      'on_browser_verify',
      result.finalUrl,
      `HTTP ${result.statusCode} (${result.latencyMs}ms) title="${result.title || 'n/a'}" issues=${result.issues.length}`,
    );
    for (const note of hookNotes) {
      result.issues.push({ severity: 'info', message: note });
    }
  }

  return result;
}

export function recordBrowserVerifierSubagent(
  store: CommandCenterStore,
  result: LiveBrowserInspectResult,
  actorEmail: string,
): HerdrSession {
  const ts = new Date().toISOString();
  const subId = `sub-browser-${randomUUID().slice(0, 8)}`;
  const session: HerdrSession = {
    id: subId,
    paneId: subId,
    cliId: 'browser-verifier',
    cliName: 'Live Browser Verifier',
    title: 'Live Browser Production Verifier',
    verticalId: 'v07-qa',
    workingDirectory: result.finalUrl,
    state: result.ok ? 'completed' : 'failed',
    executionMode: 'live_herdr_cli',
    lastPrompt: `Verify ${result.finalUrl}`,
    lastActivityAt: ts,
    stoppedAt: ts,
    createdBy: actorEmail,
    createdAt: ts,
    updatedAt: ts,
    terminalBuffer: [
      {
        timestamp: ts,
        stream: 'stdout',
        text: `GET ${result.finalUrl} -> HTTP ${result.statusCode} (${result.latencyMs}ms)`,
      },
      {
        timestamp: ts,
        stream: 'stdout',
        text: `Title: "${result.title || '(missing)'}" · Meta: ${result.metaDescription ? 'present' : 'missing'} · Images: ${result.imageAudit.total} (missing alt: ${result.imageAudit.missingAlt})`,
      },
      ...result.issues.slice(0, 5).map((issue) => ({
        timestamp: ts,
        stream: (issue.severity === 'error' ? 'stderr' : 'system') as 'stderr' | 'system',
        text: `[${issue.severity.toUpperCase()}] ${issue.message}`,
      })),
    ],
    structuredEvidence: {
      extractedAt: ts,
      summary: `HTTP ${result.statusCode} (${result.latencyMs}ms) · Title: ${result.title || 'missing'} · Images: ${result.imageAudit.total} (${result.imageAudit.missingAlt} missing alt)${result.iframeBlocked ? ' · Live DOM Snapshot ready' : ''}`,
      detectedFiles: [],
      detectedCommands: [`/browser ${result.finalUrl}`],
      errorsDetected: result.issues.filter((i) => i.severity === 'error').map((i) => i.message),
    },
  };

  store.getState().herdrSessions.unshift(session);
  if (store.getState().herdrSessions.length > 60) {
    store.getState().herdrSessions = store.getState().herdrSessions.slice(0, 60);
  }
  store.save();
  realtimeBus.publish('herdr:updated', session.id);
  return session;
}
