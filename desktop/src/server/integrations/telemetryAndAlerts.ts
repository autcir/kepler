import type { CommandCenterStore } from '../store';
import { redactSecrets, validateExternalUrl } from '../security';
import { safeFetchWithRetry } from './httpClient';

export interface OperationalAlertInput {
  severity: 'info' | 'warning' | 'critical';
  category: string;
  title: string;
  message: string;
  projectId?: string;
}

export interface TelemetrySpanInput {
  name: string;
  operation: string;
  status: 'ok' | 'error';
  durationMs: number;
  attributes?: Record<string, string | number | boolean>;
}

export async function dispatchOperationalAlert(
  store: CommandCenterStore,
  input: OperationalAlertInput,
): Promise<{ delivered: string[]; errors: string[] }> {
  const delivered: string[] = [];
  const errors: string[] = [];
  const state = store.getState();

  const slack = state.integrations.find((i) => i.id === 'slack');
  if (slack?.endpointUrl) {
    const check = validateExternalUrl(slack.endpointUrl);
    if (!check.ok) {
      errors.push(`slack: ${check.error}`);
    } else {
      const secret = store.getIntegrationSecret('slack');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (secret) headers.Authorization = `Bearer ${secret}`;
      const res = await safeFetchWithRetry(slack.endpointUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          text: `[${input.severity.toUpperCase()}] ${redactSecrets(input.title)}: ${redactSecrets(input.message)}`,
        }),
        timeoutMs: 5_000,
        maxRetries: 0,
      });
      if (res.ok) delivered.push('slack');
      else errors.push(`slack: ${res.error || `HTTP ${res.status}`}`);
    }
  }

  return { delivered, errors };
}

export async function emitOtelSpan(
  store: CommandCenterStore,
  input: TelemetrySpanInput,
): Promise<{ exported: boolean; error?: string }> {
  const state = store.getState();
  state.telemetrySpans.unshift({
    id: `spn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: input.name,
    operation: input.operation,
    status: input.status,
    durationMs: input.durationMs,
    attributes: input.attributes,
    timestamp: new Date().toISOString(),
  });
  if (state.telemetrySpans.length > 500) {
    state.telemetrySpans.length = 500;
  }

  const endpoint = store.getOtlpEndpoint();
  if (!endpoint) {
    return { exported: false };
  }

  const check = validateExternalUrl(endpoint);
  if (!check.ok) {
    return { exported: false, error: check.error };
  }

  const authHeader = store.getOtlpAuthHeader();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authHeader) headers.Authorization = authHeader;

  const res = await safeFetchWithRetry(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      resourceSpans: [
        {
          scopeSpans: [
            {
              spans: [
                {
                  name: input.name,
                  kind: 1,
                  attributes: Object.entries(input.attributes ?? {}).map(([k, v]) => ({
                    key: k,
                    value: typeof v === 'number' ? { intValue: v } : typeof v === 'boolean' ? { boolValue: v } : { stringValue: String(v) },
                  })),
                },
              ],
            },
          ],
        },
      ],
    }),
    timeoutMs: 5_000,
    maxRetries: 0,
  });

  return res.ok ? { exported: true } : { exported: false, error: res.error || `HTTP ${res.status}` };
}
