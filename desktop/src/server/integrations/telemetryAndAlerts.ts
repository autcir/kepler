import { randomUUID } from 'node:crypto';
import type { CommandCenterStore } from '../store';
import { redactSecrets, validateAndResolveExternalUrl } from '../security';

export interface OperationalAlertInput {
  severity: 'info' | 'warning' | 'critical';
  category: string;
  title: string;
  message: string;
  projectId?: string;
  sessionId?: string;
  url?: string;
}

export interface AlertDispatchResult {
  delivered: string[];
  errors: string[];
}

export async function dispatchOperationalAlert(
  store: CommandCenterStore,
  alert: OperationalAlertInput,
): Promise<AlertDispatchResult> {
  const state = store.getState();
  const delivered: string[] = [];
  const errors: string[] = [];
  const allowPrivate = process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true';

  const slack = state.integrations.find((i) => i.id === 'slack');
  const slackUrl = slack?.endpointUrl?.trim() || process.env.SLACK_WEBHOOK_URL?.trim();
  if (slackUrl) {
    const check = await validateAndResolveExternalUrl(slackUrl, { allowPrivate });
    if (!check.ok) {
      errors.push(`slack: ${check.error}`);
    } else {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
          const res = await fetch(check.url.toString(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: `[${alert.severity.toUpperCase()}] ${redactSecrets(alert.title)} — ${redactSecrets(alert.message)}`,
            }),
            redirect: 'error',
            signal: controller.signal,
          });
          if (res.ok) delivered.push('slack');
          else errors.push(`slack: HTTP ${res.status}`);
        } finally {
          clearTimeout(timer);
        }
      } catch (err) {
        errors.push(`slack: ${redactSecrets(err instanceof Error ? err.message : 'Network error')}`);
      }
    }
  }

  return { delivered, errors };
}

export interface EmitOtelSpanInput {
  name: string;
  operation: string;
  projectId?: string;
  verticalId?: string;
  agentId?: string;
  status: 'ok' | 'error' | 'blocked';
  durationMs: number;
  errorMessage?: string;
  attributes?: Record<string, string | number | boolean>;
}

export async function emitOtelSpan(
  store: CommandCenterStore,
  input: EmitOtelSpanInput,
): Promise<{ exported: boolean; error?: string }> {
  const state = store.getState();
  const spanId = randomUUID().slice(0, 16);
  const traceId = randomUUID().replace(/-/g, '');
  state.telemetrySpans.unshift({
    id: `otel-${spanId.slice(0, 8)}`,
    spanId,
    traceId,
    name: input.name,
    component: input.operation,
    status: input.status,
    startedAt: new Date().toISOString(),
    endedAt: new Date().toISOString(),
    durationMs: Math.max(0, Math.round(input.durationMs)),
    attributes: {
      ...(input.attributes ?? {}),
      ...(input.projectId ? { projectId: input.projectId } : {}),
      ...(input.verticalId ? { verticalId: input.verticalId } : {}),
      ...(input.agentId ? { agentId: input.agentId } : {}),
      ...(input.errorMessage ? { error: redactSecrets(input.errorMessage).slice(0, 240) } : {}),
    },
  });
  if (state.telemetrySpans.length > 200) {
    state.telemetrySpans.length = 200;
  }

  const endpoint = store.getOtlpEndpoint()?.trim();
  if (!endpoint) {
    return { exported: false };
  }

  const allowPrivate = process.env.AUTCIR_ALLOW_PRIVATE_URLS === 'true';
  const check = await validateAndResolveExternalUrl(endpoint, { allowPrivate });
  if (!check.ok) {
    return { exported: false, error: check.error };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      const authHeader = store.getOtlpAuthHeader();
      if (authHeader) headers.Authorization = authHeader;
      const res = await fetch(check.url.toString(), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          resourceSpans: [
            {
              scopeSpans: [
                {
                  spans: [
                    {
                      traceId,
                      spanId,
                      name: input.name,
                      kind: 1,
                      status: { code: input.status === 'ok' ? 1 : 2 },
                    },
                  ],
                },
              ],
            },
          ],
        }),
        redirect: 'error',
        signal: controller.signal,
      });
      if (!res.ok) {
        return { exported: false, error: `OTLP HTTP ${res.status}` };
      }
      return { exported: true };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return {
      exported: false,
      error: redactSecrets(err instanceof Error ? err.message : 'OTLP export failed'),
    };
  }
}
