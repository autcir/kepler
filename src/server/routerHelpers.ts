import type { NextFunction, Request, Response } from 'express';
import type { Permission, Project, TelemetrySpan } from '../shared/commandCenter';
import { createTelemetrySpan } from './governor/policyEngine';
import type { CommandCenterStore, StoredUser } from './store';

export interface AuthedRequest extends Request {
  autcirUser?: StoredUser;
  autcirToken?: string;
}

export interface RouterHelpers {
  requirePerm: (
    perm: Permission,
    resourceType: string,
  ) => (req: AuthedRequest, res: Response, next: NextFunction) => void;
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

export function str(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function strArr(value: unknown, maxItems = 30, maxLen = 200): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function paramStr(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function recordTelemetrySpan(
  store: CommandCenterStore,
  input: Parameters<typeof createTelemetrySpan>[0],
  opts?: { save?: boolean; maxSpans?: number },
): TelemetrySpan {
  const span = createTelemetrySpan(input);
  const state = store.getState();
  const maxSpans = opts?.maxSpans ?? 400;
  state.telemetrySpans.unshift(span);
  if (state.telemetrySpans.length > maxSpans) {
    state.telemetrySpans.length = maxSpans;
  }
  if (opts?.save !== false) {
    store.save();
  }
  return span;
}
