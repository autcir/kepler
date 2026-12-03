export interface GitHubWorkspace {
  repository: { nameWithOwner: string; url: string; description: string; hasIssuesEnabled: boolean };
  pulls: { number: number; title: string; state: string; url: string }[];
  issues: { number: number; title: string; state: string; url: string }[];
  runs: { displayTitle: string; status: string; conclusion: string; url: string }[];
}

export interface DockerContainer {
  ID: string;
  Names: string;
  Image: string;
  State: string;
  Status: string;
  Ports: string;
}

export interface McpRegistryEntry {
  name: string;
  version: string;
  description: string;
  source?: string;
  remote?: string;
}

export const WORKSPACE_AUTO_UPDATE_KEY = 'vdo:auto-update';

export interface WorkspaceUpdateInfo {
  current: string;
  autoInstallSupported: boolean;
  update?: { version: string; url: string; verifiedInstallationAvailable: boolean };
}

export interface OpenVsxExtension {
  namespace: string;
  name: string;
  version: string;
  title: string;
  description: string;
}

export function releaseVersion(value: string) {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/.exec(value);
  return match ? match.slice(1).map((part) => part === undefined ? Infinity : Number(part)) : undefined;
}

export function compareReleaseVersions(left: number[], right: number[]) {
  const index = left.findIndex((value, i) => value !== right[i]);
  return index < 0 ? 0 : left[index] > right[index] ? 1 : -1;
}


export function workspaceAppImageNames(version: string): string[] {
  return [`KEPLER-${version}-linux-x86_64.AppImage`];
}
