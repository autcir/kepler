export const WORKSPACE_AUTO_UPDATE_KEY = 'kepler:workspace-auto-update';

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

export interface DockerContainer {
  ID: string;
  Names: string;
  Image: string;
  Status: string;
  State: string;
  Ports?: string;
}

export interface GitHubWorkspace {
  repository: {
    nameWithOwner: string;
    url: string;
    description?: string | null;
    hasIssuesEnabled: boolean;
  };
  pulls: Array<{ number: number; title: string; state: string; url: string }>;
  issues: Array<{ number: number; title: string; state: string; url: string }>;
  runs: Array<{ displayTitle: string; status: string; conclusion?: string | null; url: string }>;
}

export interface WorkspaceUpdateInfo {
  current: string;
  autoInstallSupported: boolean;
  update?: {
    version: string;
    url: string;
    verifiedInstallationAvailable: boolean;
  };
}

export type ComparableReleaseVersion = [number, number, number, number];

export function releaseVersion(version: string): ComparableReleaseVersion | null {
  const trimmed = version.trim().replace(/^v/, '');
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-(?:[a-zA-Z-]+\.)?(\d+))?$/.exec(trimmed);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  const pre = match[4] !== undefined ? Number(match[4]) : trimmed.includes('-') ? 0 : Infinity;
  if (![major, minor, patch].every(Number.isSafeInteger)) return null;
  return [major, minor, patch, pre];
}

export function compareReleaseVersions(a: ComparableReleaseVersion, b: ComparableReleaseVersion): number {
  for (let i = 0; i < 4; i += 1) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

export function workspaceAppImageNames(version: string): string[] {
  const clean = version.trim().replace(/^v/, '');
  return [`Kepler-${clean}-x86_64.AppImage`, `Kepler-${clean}.AppImage`];
}
