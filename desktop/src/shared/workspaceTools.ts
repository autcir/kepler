export const WORKSPACE_AUTO_UPDATE_KEY = 'kepler.workspace.autoUpdate';

export interface DockerContainer {
  id: string;
  name: string;
  image: string;
  state: string;
  status: string;
  ports?: string;
}

export interface GitHubWorkspace {
  fullName: string;
  description?: string | null;
  private: boolean;
  defaultBranch: string;
  htmlUrl: string;
  language?: string | null;
  updatedAt?: string;
}

export interface McpRegistryEntry {
  id?: string;
  name: string;
  description: string;
  version?: string;
  publisher?: string;
  repositoryUrl?: string;
  transport?: 'stdio' | 'http';
  command?: string;
  endpointUrl?: string;
  packageName?: string;
  tools?: string[];
}

export interface OpenVsxExtension {
  namespace: string;
  name: string;
  version: string;
  title: string;
  description: string;
  downloadUrl?: string;
  iconUrl?: string;
}

export interface WorkspaceUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  verifiedInstallationAvailable: boolean;
  releaseUrl?: string;
  notes?: string;
}

export function releaseVersion(raw: string): number[] {
  return raw
    .replace(/^v/i, '')
    .split(/[.-]+/)
    .map((part) => {
      const n = Number.parseInt(part, 10);
      return Number.isFinite(n) ? n : 0;
    });
}

export function compareReleaseVersions(a: string, b: string): number {
  const pa = releaseVersion(a);
  const pb = releaseVersion(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va !== vb) return va > vb ? 1 : -1;
  }
  return 0;
}

export function workspaceAppImageNames(version: string, arch = 'x86_64'): string[] {
  return [`Kepler-${version}-${arch}.AppImage`, `kepler-${version}.AppImage`];
}
