export const WORKSPACE_AUTO_UPDATE_KEY = 'kepler_workspace_auto_update';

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
    hasIssuesEnabled?: boolean;
  };
  pulls: Array<{ number: number; title: string; state: string; url: string }>;
  issues: Array<{ number: number; title: string; state: string; url: string }>;
  runs: Array<{ displayTitle: string; status: string; conclusion?: string | null; url: string }>;
}

export interface DockerContainer {
  ID: string;
  Names: string;
  Image: string;
  State: string;
  Status: string;
  Ports?: string;
}

export interface OpenVsxExtension {
  namespace: string;
  name: string;
  version: string;
  title: string;
  description: string;
}

export interface McpRegistryEntry {
  name: string;
  version: string;
  description: string;
  source?: string;
  remote?: string;
}

export type ComparableReleaseVersion = [number, number, number, number];

export function releaseVersion(raw: string): ComparableReleaseVersion | null {
  const match = raw.trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/);
  if (!match) return null;
  return [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    match[4] !== undefined ? Number(match[4]) : Infinity,
  ];
}

export function compareReleaseVersions(a: ComparableReleaseVersion, b: ComparableReleaseVersion): number {
  for (let i = 0; i < 4; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

export function workspaceAppImageNames(version: string): string[] {
  return [
    `Kepler-${version}.AppImage`,
    `Kepler-${version}-x86_64.AppImage`,
    `kepler-${version}.AppImage`,
    `kepler-${version}-x86_64.AppImage`,
  ];
}
