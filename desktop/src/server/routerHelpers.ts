import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Permission, Project, TelemetrySpan } from '../shared/commandCenter';
import type { CommandCenterStore, StoredUser } from './store';

export interface AuthedRequest extends Request {
  autcirUser?: StoredUser;
  autcirToken?: string;
}

export interface RouterHelpers {
  requirePerm: (perm: Permission, resourceType: string) => (req: AuthedRequest, res: Response, next: NextFunction) => void;
  canAccessProject: (user: StoredUser, project: Project) => boolean;
  canAccessProjectId: (user: StoredUser, projectId?: string) => boolean;
  denyProjectAccess: (
    user: StoredUser,
    res: Response,
    resourceType: string,
    resourceId: string,
    projectId?: string,
  ) => void;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function str(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function paramStr(value: unknown, maxLen = 128): string {
  if (Array.isArray(value)) return str(value[0], maxLen);
  return str(value, maxLen);
}

export function strArr(value: unknown, maxItems = 50, maxLen = 160): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (out.length >= maxItems) break;
    const cleaned = str(item, maxLen);
    if (cleaned) out.push(cleaned);
  }
  return out;
}

export function recordTelemetrySpan(
  store: CommandCenterStore,
  input: {
    name: string;
    component: string;
    status: 'ok' | 'error' | 'blocked';
    startedAtMs: number;
    attributes?: Record<string, string | number | boolean>;
  },
  options: { save?: boolean } = {},
): TelemetrySpan {
  const spanId = randomUUID().slice(0, 16);
  const span: TelemetrySpan = {
    id: `spn-${spanId.slice(0, 8)}`,
    spanId,
    traceId: randomUUID().replace(/-/g, ''),
    name: input.name,
    component: input.component,
    status: input.status,
    startedAt: new Date(input.startedAtMs).toISOString(),
    endedAt: new Date().toISOString(),
    durationMs: Math.max(0, Date.now() - input.startedAtMs),
    attributes: input.attributes ?? {},
  };
  const state = store.getState();
  state.telemetrySpans.unshift(span);
  if (state.telemetrySpans.length > 200) {
    state.telemetrySpans.length = 200;
  }
  if (options.save !== false) {
    store.save();
  }
  return span;
}
