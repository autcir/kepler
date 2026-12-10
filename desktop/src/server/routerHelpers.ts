import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Permission, Project, TelemetrySpan } from '../shared/commandCenter';
import type { CommandCenterStore, StoredUser } from './store';

export interface AuthedRequest extends Request {
  autcirUser?: StoredUser;
  autcirToken?: string;
  rawBody?: Buffer;
}

export interface RouterHelpers {
  requirePerm: (perm: Permission, resourceType: string) => (req: AuthedRequest, res: Response, next: NextFunction) => void;
  canAccessProject: (user: StoredUser, project: Project) => boolean;
  canAccessProjectId: (user: StoredUser, projectId?: string) => boolean;
  denyProjectAccess: (user: StoredUser, res: Response, resourceType: string, resourceId: string, projectId?: string) => void;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function str(value: unknown, maxLen = 400): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function strArr(value: unknown, maxItems = 24, maxLen = 120): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, maxLen);
    if (trimmed) out.push(trimmed);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function paramStr(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value[0] ?? '').trim();
  return typeof value === 'string' ? value.trim() : '';
}

export function recordTelemetrySpan(
  store: CommandCenterStore,
  input: {
    name: string;
    component: TelemetrySpan['component'];
    status: TelemetrySpan['status'];
    startedAtMs: number;
    attributes?: Record<string, string | number | boolean>;
  },
  opts?: { save?: boolean },
): TelemetrySpan {
  const endedAtMs = Date.now();
  const span: TelemetrySpan = {
    id: `spn-${randomUUID().slice(0, 8)}`,
    traceId: randomUUID().replace(/-/g, '').slice(0, 16),
    name: input.name,
    component: input.component,
    status: input.status,
    durationMs: Math.max(0, endedAtMs - input.startedAtMs),
    startedAt: new Date(input.startedAtMs).toISOString(),
    endedAt: new Date(endedAtMs).toISOString(),
    attributes: input.attributes ?? {},
  };
  const state = store.getState();
  state.telemetrySpans.unshift(span);
  if (state.telemetrySpans.length > 300) {
    state.telemetrySpans.length = 300;
  }
  if (opts?.save !== false) {
    store.save();
  }
  return span;
}
