export const WORKSPACE_AUTO_UPDATE_KEY = 'kepler:auto-update';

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

export interface WorkspaceUpdateInfo {
  current: string;
  autoInstallSupported: boolean;
  update?: {
    version: string;
    url: string;
    verifiedInstallationAvailable: boolean;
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

export type ReleaseVersionTuple = [number, number, number, number];

export function releaseVersion(input: string): ReleaseVersionTuple | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim().replace(/^v/i, '');
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-(?:beta|alpha|rc)\.?(\d+))?$/i.exec(trimmed);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  const prerelease = match[4] !== undefined ? Number(match[4]) : Infinity;
  if (![major, minor, patch].every((n) => Number.isSafeInteger(n) && n >= 0)) return null;
  if (prerelease !== Infinity && (!Number.isSafeInteger(prerelease) || prerelease < 0)) return null;
  return [major, minor, patch, prerelease];
}

export function compareReleaseVersions(a: ReleaseVersionTuple, b: ReleaseVersionTuple): number {
  for (let i = 0; i < 4; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

export function workspaceAppImageNames(version: string): string[] {
  return [
    `Kepler-${version}-x86_64.AppImage`,
    `Kepler-${version}.AppImage`,
    `kepler-${version}-x86_64.AppImage`,
  ];
}
