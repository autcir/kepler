export const WORKSPACE_AUTO_UPDATE_KEY = 'kepler_workspace_auto_update';

export interface McpRegistryEntry {
  name: string;
  title?: string;
  description: string;
  version?: string;
  repositoryUrl?: string;
  source?: string;
  remote?: string;
  transport: 'http' | 'stdio' | 'unknown';
  endpointUrl?: string;
  command?: string;
  args?: string[];
  envVars?: string[];
  packages?: Array<{ registry: string; identifier: string }>;
}

export interface OpenVsxExtension {
  namespace: string;
  name: string;
  title?: string;
  displayName?: string;
  version: string;
  description: string;
  downloadUrl?: string;
  url?: string;
  iconUrl?: string;
  downloadCount?: number;
  averageRating?: number;
}

export interface WorkspaceUpdateInfo {
  currentVersion: string;
  latestVersion?: string;
  autoInstallSupported: boolean;
  update: {
    version: string;
    releaseUrl?: string;
    notes?: string;
    verifiedInstallationAvailable?: boolean;
  } | null;
}

export interface GitHubWorkspace {
  repo: string;
  fullName: string;
  description?: string;
  defaultBranch: string;
  openIssues: number;
  pullRequests: Array<{ number: number; title: string; author: string; state: string; url: string }>;
  issues: Array<{ number: number; title: string; author: string; state: string; url: string }>;
  workflowRuns: Array<{ id: number; name: string; status: string; conclusion: string | null; url: string }>;
}

export interface DockerContainer {
  id: string;
  name: string;
  image: string;
  state: string;
  status: string;
  ports: string;
}

export function releaseVersion(raw: string): string {
  return raw.trim().replace(/^v/i, '');
}

export function compareReleaseVersions(a: string, b: string): number {
  const pa = releaseVersion(a).split(/[.-]/).map((p) => Number.parseInt(p, 10));
  const pb = releaseVersion(b).split(/[.-]/).map((p) => Number.parseInt(p, 10));
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const na = Number.isFinite(pa[i]) ? pa[i] : 0;
    const nb = Number.isFinite(pb[i]) ? pb[i] : 0;
    if (na !== nb) return na - nb;
  }
  return 0;
}

export function workspaceAppImageNames(version: string): string[] {
  const clean = releaseVersion(version);
  return [`Kepler-${clean}-x86_64.AppImage`, `Kepler-${clean}.AppImage`];
}
