import { randomBytes } from 'node:crypto';
import type { TelemetrySpan } from '../../shared/commandCenter';
import { redactSecrets, unsealSecret, validateAndResolveExternalUrl } from '../security';
import type { CommandCenterStore } from '../store';

export interface OperationalAlertPayload {
  severity: 'info' | 'warning' | 'critical';
  category: 'herdr_blocked' | 'herdr_kill_switch' | 'herdr_pr_opened' | 'approval_required' | 'github_ci_failed';
  title: string;
  message: string;
  projectId?: string;
  sessionId?: string;
  url?: string;
}

/**
 * Dispatches real outbound operational alerts to configured Slack webhook / Linear / generic webhook
 * endpoints. Strictly SSRF-validated, timeout-bounded, non-blocking, and secret-redacted.
 */
export async function dispatchOperationalAlert(
  store: CommandCenterStore,
  alert: OperationalAlertPayload,
): Promise<{ delivered: string[]; errors: string[] }> {
  const delivered: string[] = [];
  const errors: string[] = [];
  const state = store.getState();

  // Resolve Slack webhook URL from env or configured Slack integration
  const slackIntegration = state.integrations.find((i) => i.id === 'slack');
  const slackUrl =
    process.env.SLACK_WEBHOOK_URL?.trim() ||
    (slackIntegration?.endpointUrl?.trim() ? slackIntegration.endpointUrl.trim() : '');

  if (slackUrl) {
    const valid = await validateAndResolveExternalUrl(slackUrl);
    if (!valid.ok) {
      errors.push(`slack: ${valid.error}`);
    } else {
      const emoji = alert.severity === 'critical' ? ':rotating_light:' : alert.severity === 'warning' ? ':warning:' : ':white_check_mark:';
      const payload = {
        text: `${emoji} *[Kepler ${alert.category}]* ${alert.title}\n${alert.message}${alert.url ? `\n<${alert.url}|Inspect in Kepler / GitHub>` : ''}`,
      };
      try {
        const res = await fetch(valid.url.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          delivered.push('slack');
        } else {
          errors.push(`slack: HTTP ${res.status}`);
        }
      } catch (err) {
        errors.push(`slack: ${redactSecrets(err instanceof Error ? err.message : String(err))}`);
      }
    }
  }

  // Optional Linear webhook / GraphQL API if LINEAR_API_KEY + LINEAR_TEAM_ID are configured for critical issues
  const linearKey = process.env.LINEAR_API_KEY?.trim();
  const linearTeamId = process.env.LINEAR_TEAM_ID?.trim();
  if (linearKey && linearTeamId && (alert.severity === 'critical' || alert.category === 'herdr_blocked')) {
    const valid = await validateAndResolveExternalUrl('https://api.linear.app/graphql');
    if (valid.ok) {
      try {
        const mutation = `mutation CreateIssue($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { identifier url } } }`;
        const res = await fetch(valid.url.toString(), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: linearKey,
          },
          body: JSON.stringify({
            query: mutation,
            variables: {
              input: {
                teamId: linearTeamId,
                title: `[Kepler] ${alert.title}`.slice(0, 200),
                description: `${alert.message}${alert.url ? `\n\nLink: ${alert.url}` : ''}`.slice(0, 3000),
                priority: alert.severity === 'critical' ? 1 : 2,
              },
            },
          }),
          redirect: 'error',
          signal: AbortSignal.timeout(6000),
        });
        if (res.ok) {
          delivered.push('linear');
        } else {
          errors.push(`linear: HTTP ${res.status}`);
        }
      } catch (err) {
        errors.push(`linear: ${redactSecrets(err instanceof Error ? err.message : String(err))}`);
      }
    }
  }

  return { delivered, errors };
}

export interface OtelSpanInput {
  name: string;
  operation: 'brain_stream' | 'agent_run' | 'herdr_session' | 'mcp_tool' | 'policy' | 'scheduler' | 'review';
  projectId?: string;
  verticalId?: string;
  agentId?: string;
  status: 'ok' | 'error';
  durationMs: number;
  attributes?: Record<string, string | number | boolean>;
  errorMessage?: string;
}

function mapOperationToComponent(op: OtelSpanInput['operation']): TelemetrySpan['component'] {
  if (op === 'brain_stream') return 'brain';
  if (op === 'herdr_session') return 'herdr_fabric';
  if (op === 'mcp_tool') return 'mcp';
  if (op === 'policy') return 'policy_engine';
  if (op === 'scheduler') return 'scheduler';
  if (op === 'review') return 'review_engine';
  return 'agent';
}

/**
 * Records a TelemetrySpan locally in Kepler state and exports it via OTLP/HTTP JSON
 * (`POST <OTEL_EXPORTER_OTLP_ENDPOINT>/v1/traces`) when an OTLP collector is configured.
 */
export async function emitOtelSpan(
  store: CommandCenterStore,
  input: OtelSpanInput,
): Promise<{ span: TelemetrySpan; exported: boolean; error?: string }> {
  const nowMs = Date.now();
  const startMs = Math.max(0, nowMs - Math.max(1, Math.round(input.durationMs)));
  const traceId = randomBytes(16).toString('hex');
  const spanId = randomBytes(8).toString('hex');

  const span: TelemetrySpan = {
    traceId,
    spanId,
    name: input.name,
    component: mapOperationToComponent(input.operation),
    status: input.status,
    startedAt: new Date(startMs).toISOString(),
    endedAt: new Date(nowMs).toISOString(),
    durationMs: Math.max(1, Math.round(input.durationMs)),
    attributes: {
      ...(input.attributes ?? {}),
      ...(input.projectId ? { 'kepler.project_id': input.projectId } : {}),
      ...(input.verticalId ? { 'kepler.vertical_id': input.verticalId } : {}),
      ...(input.agentId ? { 'kepler.agent_id': input.agentId } : {}),
      ...(input.errorMessage ? { 'error.message': input.errorMessage.slice(0, 300) } : {}),
    },
    exportedToOtlp: false,
  };

  const state = store.getState();
  state.telemetrySpans.unshift(span);
  if (state.telemetrySpans.length > 250) {
    state.telemetrySpans = state.telemetrySpans.slice(0, 250);
  }

  const endpointBase =
    state.otlpConfig?.endpointUrl?.trim() ||
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim() ||
    '';

  if (!endpointBase) {
    return { span, exported: false };
  }

  const tracesUrl = endpointBase.endsWith('/v1/traces')
    ? endpointBase
    : `${endpointBase.replace(/\/+$/, '')}/v1/traces`;

  const valid = await validateAndResolveExternalUrl(tracesUrl);
  if (!valid.ok) {
    return { span, exported: false, error: valid.error };
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const sealedAuth = state.otlpConfig?.sealedAuthHeader;
  const authHeader = sealedAuth ? unsealSecret(sealedAuth, 'otlp:auth') : null;
  if (authHeader) {
    headers.Authorization = authHeader;
  } else if (process.env.OTEL_EXPORTER_OTLP_HEADERS?.trim()) {
    for (const pair of process.env.OTEL_EXPORTER_OTLP_HEADERS.split(',')) {
      const idx = pair.indexOf('=');
      if (idx > 0) {
        const k = pair.slice(0, idx).trim();
        const v = pair.slice(idx + 1).trim();
        if (k && v && /^[A-Za-z0-9-]+$/.test(k)) {
          headers[k] = v;
        }
      }
    }
  }

  const otlpAttrs = Object.entries(span.attributes).map(([key, value]) => ({
    key,
    value:
      typeof value === 'boolean'
        ? { boolValue: value }
        : typeof value === 'number'
          ? Number.isInteger(value)
            ? { intValue: String(value) }
            : { doubleValue: value }
          : { stringValue: String(value) },
  }));

  const body = {
    resourceSpans: [
      {
        resource: {
          attributes: [
            { key: 'service.name', value: { stringValue: 'kepler-command-center' } },
            { key: 'service.version', value: { stringValue: '1.0.0' } },
          ],
        },
        scopeSpans: [
          {
            scope: { name: 'kepler.orchestrator', version: '1.0.0' },
            spans: [
              {
                traceId,
                spanId,
                name: span.name,
                kind: 1,
                startTimeUnixNano: String(BigInt(startMs) * 1_000_000n),
                endTimeUnixNano: String(BigInt(nowMs) * 1_000_000n),
                attributes: otlpAttrs,
                status: {
                  code: span.status === 'ok' ? 1 : 2,
                  message: input.errorMessage ?? '',
                },
              },
            ],
          },
        ],
      },
    ],
  };

  try {
    const res = await fetch(valid.url.toString(), {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      span.exportedToOtlp = true;
      return { span, exported: true };
    }
    return { span, exported: false, error: `OTLP collector returned HTTP ${res.status}` };
  } catch (err) {
    return {
      span,
      exported: false,
      error: redactSecrets(err instanceof Error ? err.message : String(err)),
    };
  }
}
