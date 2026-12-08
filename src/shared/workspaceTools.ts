export const WORKSPACE_AUTO_UPDATE_KEY = 'kepler_workspace_auto_update';

export interface WorkspaceUpdateInfo {
  current: string;
  autoInstallSupported: boolean;
  update?: {
    version: string;
    url: string;
    verifiedInstallationAvailable?: boolean;
  };
}

export interface GitHubWorkspace {
  repository: {
    nameWithOwner: string;
    url: string;
    description?: string;
    hasIssuesEnabled: boolean;
  };
  pulls: Array<{ number: number; title: string; state: string; url: string }>;
  issues: Array<{ number: number; title: string; state: string; url: string }>;
  runs: Array<{ displayTitle: string; status: string; conclusion?: string; url: string }>;
}

export interface DockerContainer {
  ID: string;
  Names: string;
  Image: string;
  Status: string;
  State: string;
  Ports?: string;
}

export interface McpRegistryEntry {
  name: string;
  version: string;
  description: string;
  source?: string;
  remote?: string;
}

export interface OpenVsxExtension {
  namespace: string;
  name: string;
  version: string;
  title: string;
  description: string;
}

export interface SkillRegistryEntry {
  id: string;
  slug: string;
  name: string;
  owner: string;
  repository: string;
  description: string;
  stars: number;
  category: string;
  rawSkillUrl: string;
  htmlUrl: string;
  updatedAt?: string;
}

export interface BrowserInspectResult {
  url: string;
  finalUrl: string;
  status: number;
  ok: boolean;
  contentType: string;
  title: string;
  description: string;
  headings: string[];
  linkCount: number;
  scriptCount: number;
  frameBlocked: boolean;
  frameHeader?: string;
  latencyMs: number;
  snippet: string;
}

export type ComparableVersion = [number, number, number, number, string];

export function releaseVersion(raw: string): ComparableVersion | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([a-zA-Z0-9.-]+))?$/.exec(raw.trim());
  if (!m) return null;
  const pre = m[4] ?? '';
  const preRank = pre ? 0 : Infinity;
  return [Number(m[1]), Number(m[2]), Number(m[3]), preRank, pre];
}

export function compareReleaseVersions(a: ComparableVersion, b: ComparableVersion): number {
  for (let i = 0; i < 4; i++) {
    if (a[i] !== b[i]) return (a[i] as number) - (b[i] as number);
  }
  if (a[4] === b[4]) return 0;
  return a[4] < b[4] ? -1 : 1;
}

export function workspaceAppImageNames(version: string): string[] {
  return [
    `Kepler-${version}-x86_64.AppImage`,
    `Kepler-${version}.AppImage`,
    `kepler-${version}-x86_64.AppImage`,
    `kepler-${version}.AppImage`,
  ];
}
