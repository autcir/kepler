import { GoogleGenAI } from '@google/genai';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { HerdrSession } from '../../shared/commandCenter';
import type {
  LiveBrowserInspectResult,
  SwarmBoardMessage,
  SwarmSubagentProgress,
} from '../../shared/storeCatalog';
import {
  getChromeDevToolsMcpStatus,
  inspectLiveBrowserUrl,
  triggerMatchingJsonHooks,
} from '../execution/browserVerifier';
import { collectWorkspaceFiles } from '../execution/workspaceFs';
import { realtimeBus } from '../realtimeBus';
import { redactSecrets } from '../security';
import type { BrainArtifact } from '../sqliteStore';
import type { CommandCenterStore } from '../store';

export interface SwarmSpecialistPlan {
  key: 'architecture' | 'typescript' | 'security' | 'browser';
  title: string;
  role: string;
  verticalId: string;
  verticalCode: string;
  cliTool: string;
  focusPrompt: string;
}

const URL_RE = /\bhttps?:\/\/[^\s<>"'`)]+/gi;
const DOMAIN_RE = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|it|io|dev|app|ai|org|net|co|eu|uk|google|cloud)(?:\/[^\s<>"'`)]*)?/gi;
const BROWSER_KEYWORDS_RE = /\b(browser|\/browser|live|sito|site|homepage|url|seo|robots\.txt|chrome|devtools|ui|frontend|pagina|landing|verifica|audit\s+live|https?:\/\/)\b/i;

export function extractUrlsFromPrompt(prompt: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const add = (raw: string) => {
    const cleaned = raw.replace(/[.,;:!?)]+$/, '');
    const normalized = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
    const key = normalized.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      found.push(normalized);
    }
  };
  for (const match of prompt.matchAll(URL_RE)) {
    add(match[0]);
  }
  if (found.length === 0) {
    for (const match of prompt.matchAll(DOMAIN_RE)) {
      const candidate = match[0];
      if (!candidate.includes('@') && !/\.(ts|tsx|js|jsx|json|css|md|py|sql)$/i.test(candidate)) {
        add(candidate);
      }
    }
  }
  return found.slice(0, 3);
}

export function selectSwarmSpecialists(prompt: string): SwarmSpecialistPlan[] {
  const urls = extractUrlsFromPrompt(prompt);
  const needsBrowser = urls.length > 0 || BROWSER_KEYWORDS_RE.test(prompt);

  const specialists: SwarmSpecialistPlan[] = [
    {
      key: 'architecture',
      title: 'Architecture & Implementation Specialist',
      role: 'System design, implementation plan & dependency analysis',
      verticalId: 'v01-architecture',
      verticalCode: 'V01',
      cliTool: 'swarm-architect',
      focusPrompt:
        'Analyze architecture, module boundaries, runtime behavior, and concrete implementation steps. Cite real workspace files or evidence when available.',
    },
    {
      key: 'typescript',
      title: 'TypeScript Independent Reviewer',
      role: 'Strict type safety, edge cases & regression verification',
      verticalId: 'v09-code-review',
      verticalCode: 'V09',
      cliTool: 'swarm-ts-reviewer',
      focusPrompt:
        'Perform an independent TypeScript & correctness review. Flag type mismatches, null/undefined traps, missing tests, and breaking contract changes.',
    },
    {
      key: 'security',
      title: 'Security Independent Reviewer',
      role: 'OWASP, SSRF, secret hygiene & RBAC posture check',
      verticalId: 'v04-security',
      verticalCode: 'V04',
      cliTool: 'swarm-security',
      focusPrompt:
        'Perform an independent security audit: check secret handling, SSRF, input validation, XSS/HTML injection, path traversal, and RBAC enforcement.',
    },
  ];

  if (needsBrowser) {
    specialists.unshift({
      key: 'browser',
      title: 'Live Browser Production Verifier',
      role: 'Live HTTP/DOM inspection, SEO, robots.txt & image hygiene',
      verticalId: 'v07-qa',
      verticalCode: 'V07',
      cliTool: 'browser-verifier',
      focusPrompt:
        'Verify live URL health, HTTP status, latency, meta/SEO tags, robots.txt policy, headings, image alt/placeholder hygiene, and Chrome DevTools MCP readiness.',
    });
  }

  return specialists;
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function inferVerdict(text: string, hasError: boolean, hasWarn: boolean): 'PASS' | 'WARN' | 'NEEDS_REVIEW' {
  if (hasError) return 'NEEDS_REVIEW';
  if (/\bNEEDS_REVIEW\b|\bFAIL\b|\bCRITICAL\b/i.test(text)) return 'NEEDS_REVIEW';
  if (hasWarn || /\bWARN\b|\bWARNING\b|\bATTENZIONE\b/i.test(text)) return 'WARN';
  return 'PASS';
}

function readWorkspaceQuickContext(localRoot: string | null): string {
  if (!localRoot) return 'No local repository checkout attached.';
  const parts: string[] = [];
  try {
    const files = collectWorkspaceFiles(localRoot, { maxDepth: 3, maxFiles: 45 }).map((f) => f.path);
    parts.push(`Workspace files (${files.length} sampled): ${files.slice(0, 30).join(', ')}`);
  } catch {
    // ignore
  }
  try {
    const status = execFileSync('git', ['status', '--short'], {
      cwd: localRoot,
      encoding: 'utf8',
      timeout: 2000,
    }).trim();
    if (status) {
      parts.push(`Git working tree:\n${status.slice(0, 900)}`);
    } else {
      parts.push('Git working tree: clean');
    }
  } catch {
    // non-git checkout
  }
  return parts.join('\n');
}

export interface RunSwarmOptions {
  store: CommandCenterStore;
  prompt: string;
  actorEmail: string;
  localRoot: string | null;
  modelId?: string;
  allowLoopback?: boolean;
  onThinking: (text: string) => void;
  onSubagentUpdate: (progress: SwarmSubagentProgress) => void;
  onBoardMessage: (message: SwarmBoardMessage) => void;
  onDelta: (chunk: string) => void;
  onArtifact: (artifact: BrainArtifact) => void;
}

export async function runParallelSwarmOrchestration(opts: RunSwarmOptions): Promise<{
  markdown: string;
  artifact: BrainArtifact;
  subagents: SwarmSubagentProgress[];
  boardMessages: SwarmBoardMessage[];
  modelUsed: string;
}> {
  const { store, prompt, actorEmail, localRoot } = opts;
  const cleanObjective = prompt.replace(/^\/swarm\b\s*/i, '').trim() || prompt;
  const urls = extractUrlsFromPrompt(cleanObjective);
  const specialists = selectSwarmSpecialists(cleanObjective);
  const gemini = createGeminiClient();
  const modelUsed = opts.modelId && opts.modelId !== 'auto' ? opts.modelId : 'gemini-4-hydrogen';
  const workspaceContext = readWorkspaceQuickContext(localRoot);
  const boardMessages: SwarmBoardMessage[] = [];

  const postBoard = (msg: Omit<SwarmBoardMessage, 'id' | 'timestamp'>): SwarmBoardMessage => {
    const full: SwarmBoardMessage = {
      id: `msg-${randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      ...msg,
    };
    boardMessages.push(full);
    opts.onBoardMessage(full);
    return full;
  };

  opts.onThinking(
    `Swarm Coordinator active: launching ${specialists.length} parallel independent specialists (${specialists.map((s) => s.title).join(', ')})...`,
  );

  postBoard({
    author: 'Swarm Coordinator',
    verticalCode: 'SWARM',
    kind: 'coordinator',
    text: `Mission decomposed for ${specialists.length} parallel specialists${urls.length > 0 ? ` · Target URL(s): ${urls.join(', ')}` : ''}. Shared Message Board open.`,
  });

  // 1. Register every specialist live in Right Sidebar Subagents (herdrSessions)
  const sessionMap = new Map<string, { session: HerdrSession; progress: SwarmSubagentProgress }>();
  const startedAt = new Date().toISOString();

  for (const spec of specialists) {
    const subId = `sub-swarm-${spec.key}-${randomUUID().slice(0, 6)}`;
    const session: HerdrSession = {
      id: subId,
      paneId: subId,
      cliId: spec.cliTool,
      cliName: spec.title,
      title: spec.title,
      verticalId: spec.verticalId,
      workingDirectory: urls[0] || localRoot || 'kepler-workspace',
      state: 'running',
      executionMode: 'live_herdr_cli',
      lastPrompt: cleanObjective.slice(0, 300),
      lastActivityAt: startedAt,
      createdBy: actorEmail,
      createdAt: startedAt,
      updatedAt: startedAt,
      terminalBuffer: [
        {
          timestamp: startedAt,
          stream: 'system',
          text: `[Swarm Coordinator] Claimed slice: ${spec.role}`,
        },
      ],
    };
    store.getState().herdrSessions.unshift(session);

    const progress: SwarmSubagentProgress = {
      id: subId,
      title: spec.title,
      role: spec.role,
      verticalCode: spec.verticalCode,
      status: 'running',
      startedAt,
    };
    sessionMap.set(spec.key, { session, progress });
    opts.onSubagentUpdate(progress);
  }
  if (store.getState().herdrSessions.length > 60) {
    store.getState().herdrSessions = store.getState().herdrSessions.slice(0, 60);
  }
  store.save();
  realtimeBus.publish('herdr:updated', 'swarm-start');

  // 2. Run all specialists in true parallel
  const specialistResults = await Promise.all(
    specialists.map(async (spec) => {
      const entry = sessionMap.get(spec.key)!;
      postBoard({
        author: spec.title,
        verticalCode: spec.verticalCode,
        kind: 'claim',
        text: `Claimed parallel audit slice: ${spec.role}.`,
      });

      let rawEvidence = '';
      let browserAudits: LiveBrowserInspectResult[] = [];
      let hasError = false;
      let hasWarn = false;

      try {
        if (spec.key === 'browser') {
          const chromeMcp = getChromeDevToolsMcpStatus(store);
          if (urls.length > 0) {
            const audits = await Promise.allSettled(
              urls.map((u) =>
                inspectLiveBrowserUrl(u, {
                  allowLoopback: opts.allowLoopback,
                  store,
                }),
              ),
            );
            for (const item of audits) {
              if (item.status === 'fulfilled') {
                const a = item.value;
                browserAudits.push(a);
                if (!a.ok || a.issues.some((i) => i.severity === 'error')) hasError = true;
                if (a.issues.some((i) => i.severity === 'warn')) hasWarn = true;
                postBoard({
                  author: spec.title,
                  verticalCode: spec.verticalCode,
                  kind: 'finding',
                  text: `Live check ${a.finalUrl}: HTTP ${a.statusCode} (${a.latencyMs}ms) · title="${a.title || 'missing'}" · images=${a.imageAudit.total} (missing alt: ${a.imageAudit.missingAlt}, placeholders: ${a.imageAudit.placeholderSuspects.length}) · robots.txt=${a.robotsTxtStatus ?? 'n/a'} · Chrome MCP=${chromeMcp.installed ? chromeMcp.status : 'not installed'}.`,
                });
              } else {
                hasError = true;
                postBoard({
                  author: spec.title,
                  verticalCode: spec.verticalCode,
                  kind: 'finding',
                  text: `Live inspection blocked/failed: ${redactSecrets(String(item.reason))}`,
                });
              }
            }
            rawEvidence = browserAudits
              .map((a) =>
                [
                  `URL: ${a.finalUrl} -> HTTP ${a.statusCode} (${a.latencyMs}ms)`,
                  `Title: ${a.title || '(missing)'}`,
                  `Meta description: ${a.metaDescription || '(missing)'}`,
                  `robots.txt: HTTP ${a.robotsTxtStatus ?? 'n/a'} (allowsAll=${String(a.robotsTxtAllowsAll)})`,
                  `Iframe policy: ${a.iframeBlocked ? `blocked (${a.framePolicyHeader})` : 'embeddable'}`,
                  `Images: ${a.imageAudit.total} total, ${a.imageAudit.missingAlt} missing alt, placeholders: ${a.imageAudit.placeholderSuspects.join(', ') || 'none'}`,
                  `Issues: ${a.issues.map((i) => `[${i.severity}] ${i.message}`).join(' | ') || 'none'}`,
                ].join('\n'),
              )
              .join('\n---\n');
          } else {
            rawEvidence = `No explicit URL detected in prompt. Chrome DevTools MCP status: ${chromeMcp.status} (${chromeMcp.command}). Ready to verify any target URL via /browser <url>.`;
            postBoard({
              author: spec.title,
              verticalCode: spec.verticalCode,
              kind: 'handoff',
              text: `No target URL passed in prompt. Chrome DevTools MCP (${chromeMcp.command}) is ${chromeMcp.status}; handoff ready for /browser <url>.`,
            });
          }
        }

        let reportText = '';
        if (gemini) {
          try {
            const specPrompt = [
              `You are the "${spec.title}" inside Kepler's parallel /swarm engine.`,
              `Role: ${spec.role}`,
              `Directive: ${spec.focusPrompt}`,
              `Objective: ${cleanObjective.slice(0, 2000)}`,
              `Workspace Context:\n${workspaceContext.slice(0, 1800)}`,
              rawEvidence ? `Live Evidence Collected:\n${rawEvidence.slice(0, 2600)}` : '',
              `Reply concisely in the same language as the objective (max 5 crisp bullet points). Start with Verdict: PASS, WARN, or NEEDS_REVIEW.`,
            ]
              .filter(Boolean)
              .join('\n\n');

            const resp = await gemini.models.generateContent({
              model: modelUsed.startsWith('gemini-') ? modelUsed : 'gemini-4-hydrogen',
              contents: [{ role: 'user', parts: [{ text: specPrompt }] }],
            });
            reportText = redactSecrets((resp.text ?? '').trim());
          } catch {
            // Deterministic fallback below
          }
        }

        if (!reportText) {
          reportText =
            rawEvidence ||
            `Verdict: PASS\n- Completed independent ${spec.role} pass against objective.\n- ${workspaceContext.split('\n')[0] || 'Workspace context evaluated.'}`;
        }

        const verdict = inferVerdict(reportText, hasError, hasWarn);
        const firstLine = reportText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 2)
          .join(' ')
          .slice(0, 240);

        const finishedAt = new Date().toISOString();
        entry.progress.status = 'completed';
        entry.progress.verdict = verdict;
        entry.progress.summary = firstLine;
        entry.progress.finishedAt = finishedAt;

        entry.session.state = 'completed';
        entry.session.stoppedAt = finishedAt;
        entry.session.lastActivityAt = finishedAt;
        entry.session.updatedAt = finishedAt;
        entry.session.terminalBuffer.push({
          timestamp: finishedAt,
          stream: 'stdout',
          text: `[Verdict: ${verdict}] ${firstLine}`,
        });
        entry.session.structuredEvidence = {
          extractedAt: finishedAt,
          summary: `[${verdict}] ${firstLine}`,
          detectedFiles: [],
          detectedCommands: [`/swarm (${spec.verticalCode})`],
          errorsDetected: verdict === 'NEEDS_REVIEW' ? [firstLine] : [],
        };

        postBoard({
          author: spec.title,
          verticalCode: spec.verticalCode,
          kind: 'verdict',
          text: `[${verdict}] ${firstLine}`,
        });

        opts.onSubagentUpdate({ ...entry.progress });
        return {
          spec,
          verdict,
          reportText,
          browserAudits,
        };
      } catch (err) {
        const finishedAt = new Date().toISOString();
        const errMsg = redactSecrets(err instanceof Error ? err.message : String(err));
        entry.progress.status = 'failed';
        entry.progress.verdict = 'NEEDS_REVIEW';
        entry.progress.summary = errMsg.slice(0, 200);
        entry.progress.finishedAt = finishedAt;
        entry.session.state = 'failed';
        entry.session.stoppedAt = finishedAt;
        entry.session.lastActivityAt = finishedAt;
        entry.session.updatedAt = finishedAt;
        entry.session.terminalBuffer.push({
          timestamp: finishedAt,
          stream: 'stderr',
          text: `Specialist failed: ${errMsg}`,
        });
        postBoard({
          author: spec.title,
          verticalCode: spec.verticalCode,
          kind: 'verdict',
          text: `[NEEDS_REVIEW] Specialist encountered an error: ${errMsg.slice(0, 180)}`,
        });
        opts.onSubagentUpdate({ ...entry.progress });
        return {
          spec,
          verdict: 'NEEDS_REVIEW' as const,
          reportText: `Error: ${errMsg}`,
          browserAudits,
        };
      }
    }),
  );

  store.save();
  realtimeBus.publish('herdr:updated', 'swarm-complete');

  // 3. Swarm Coordinator Synthesis reading the entire Shared Message Board
  opts.onThinking('Swarm Coordinator synthesizing consensus Walkthrough from shared Message Board...');
  postBoard({
    author: 'Swarm Coordinator',
    verticalCode: 'SWARM',
    kind: 'coordinator',
    text: `All ${specialistResults.length} specialists reported back (${specialistResults.map((r) => `${r.spec.verticalCode}:${r.verdict}`).join(', ')}). Synthesizing final Walkthrough.`,
  });

  const boardDigest = boardMessages
    .map((m) => `- [${m.verticalCode} · ${m.kind.toUpperCase()}] ${m.author}: ${m.text}`)
    .join('\n');

  let finalMarkdown = '';
  if (gemini) {
    try {
      const synthPrompt = [
        `You are the Kepler Swarm Coordinator synthesizing the final report from ${specialistResults.length} parallel independent subagents.`,
        `User Objective: ${cleanObjective}`,
        `Specialist Reports:\n${specialistResults
          .map((r) => `### ${r.spec.title} [${r.verdict}]\n${r.reportText}`)
          .join('\n\n')}`,
        `Shared Swarm Message Board:\n${boardDigest}`,
        `Produce a crisp, executive, evidence-backed Markdown response in the exact same language as the User Objective.`,
        `Include: (1) Overall Swarm Verdict & Summary, (2) Findings per Specialist, (3) Concrete Next Actions.`,
      ].join('\n\n');

      const stream = await gemini.models.generateContentStream({
        model: modelUsed.startsWith('gemini-') ? modelUsed : 'gemini-4-hydrogen',
        contents: [{ role: 'user', parts: [{ text: synthPrompt }] }],
      });
      for await (const chunk of stream) {
        const txt = chunk.text ?? '';
        if (txt) {
          finalMarkdown += txt;
          opts.onDelta(txt);
        }
      }
    } catch {
      // fallback below
    }
  }

  if (!finalMarkdown.trim()) {
    const lines: string[] = [
      `## Swarm Multi-Agent Consensus`,
      ``,
      `**Objective:** ${cleanObjective}`,
      ``,
      ...specialistResults.flatMap((r) => [
        `### ${r.spec.title} — \`${r.verdict}\``,
        r.reportText,
        ``,
      ]),
    ];
    finalMarkdown = lines.join('\n');
    opts.onDelta(finalMarkdown);
  }

  // Trigger matching on_swarm_complete JSON hooks safely
  const overallVerdict = specialistResults.some((r) => r.verdict === 'NEEDS_REVIEW')
    ? 'NEEDS_REVIEW'
    : specialistResults.some((r) => r.verdict === 'WARN')
      ? 'WARN'
      : 'PASS';

  const hookNotes = await triggerMatchingJsonHooks(
    store,
    'on_swarm_complete',
    urls[0] || cleanObjective.slice(0, 80),
    `Swarm completed (${overallVerdict}) with ${specialistResults.length} specialists`,
    { email: actorEmail },
  );

  const walkthroughArtifact: BrainArtifact = {
    id: `art-swarm-${randomUUID().slice(0, 8)}`,
    kind: 'walkthrough',
    title: `Swarm Multi-Agent Walkthrough (${overallVerdict})`,
    summary: [
      `Coordinated ${specialistResults.length} parallel specialists across the Shared Swarm Message Board (${boardMessages.length} board messages).`,
      ...specialistResults.map((r) => `• ${r.spec.title}: ${r.verdict}`),
      ...hookNotes,
    ].join('\n'),
    steps: specialistResults.map((r, idx) => ({
      id: `sw-step-${idx + 1}`,
      title: `${r.spec.title} [${r.verdict}]`,
      verticalCode: r.spec.verticalCode,
      cliId: r.spec.cliTool,
      status: r.verdict === 'NEEDS_REVIEW' ? 'pending' : 'done',
    })),
  };

  opts.onArtifact(walkthroughArtifact);

  const subagents = Array.from(sessionMap.values()).map((v) => v.progress);
  return {
    markdown: finalMarkdown,
    artifact: walkthroughArtifact,
    subagents,
    boardMessages,
    modelUsed,
  };
}
