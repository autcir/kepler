import { useSyncExternalStore } from 'react';

export type Route =
  | { view: 'projects' }
  | { view: 'project'; projectId: string }
  | { view: 'run'; runId: string }
  | { view: 'orchestrator'; runId: string }
  | { view: 'agents' }
  | { view: 'brain' }
  | { view: 'notFound' };

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function getSnapshot(): string {
  return window.location.hash;
}

function parse(hash: string): Route {
  const path = hash.replace(/^#\/?/, '');
  const parts = path.split('/').filter(Boolean);

  if (parts.length === 0 || parts[0] === 'projects') {
    if (parts[1]) return { view: 'project', projectId: parts[1] };
    return { view: 'projects' };
  }
  if (parts[0] === 'runs' && parts[1]) {
    if (parts[2] === 'orchestrator') return { view: 'orchestrator', runId: parts[1] };
    return { view: 'run', runId: parts[1] };
  }
  if (parts[0] === 'agents') {
    return { view: 'agents' };
  }
  if (parts[0] === 'brain') {
    return { view: 'brain' };
  }
  return { view: 'notFound' };
}

export function useRoute(): Route {
  return parse(useSyncExternalStore(subscribe, getSnapshot, () => ''));
}

export function navigate(path: string): void {
  const next = path.startsWith('#') ? path : `#${path.startsWith('/') ? path : `/${path}`}`;
  if (window.location.hash === next) return;
  window.location.hash = next;
}

export function projectPath(projectId: string): string {
  return `/projects/${projectId}`;
}

export function runPath(runId: string): string {
  return `/runs/${runId}`;
}

export function orchestratorPath(runId: string): string {
  return `/runs/${runId}/orchestrator`;
}
