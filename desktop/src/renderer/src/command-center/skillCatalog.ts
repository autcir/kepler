export interface CuratedSkillBlueprint {
  slug: string;
  name: string;
  category: string;
  version: string;
  description: string;
  verticalHint: string;
  tools: string[];
  markdownBody: string;
}

export const CURATED_KEPLER_SKILLS: CuratedSkillBlueprint[] = [
  {
    slug: 'herdr-parallel-refactor',
    name: 'Herdr Parallel Multi-Pane Refactor',
    category: 'Orchestration',
    version: '1.2.0',
    description: 'Coordinate backend, frontend, and test refactors across isolated Herdr CLI worktrees with atomic verification.',
    verticalHint: 'V02 / V03',
    tools: ['herdr_spawn', 'git_diff', 'run_tests'],
    markdownBody: [
      '# Herdr Parallel Multi-Pane Refactor',
      '',
      '## Objective',
      'Decompose cross-cutting refactors into independent file-ownership lanes executed via centralized Herdr panes.',
      '',
      '## Guardrails',
      '- Verify clean git status before mutating files.',
      '- Assign disjoint directories per lane to avoid merge conflicts.',
      '- Collect unit test and typecheck evidence before marking steps verified.',
    ].join('\n'),
  },
  {
    slug: 'rbac-security-auditor',
    name: 'RBAC & API Boundary Auditor',
    category: 'Security',
    version: '1.4.0',
    description: 'Inspect Express/API routes for authentication guards, project-scoped IDOR protection, and secret redaction.',
    verticalHint: 'V04 Security',
    tools: ['repo_search', 'sbom_scan', 'policy_eval'],
    markdownBody: [
      '# RBAC & API Boundary Auditor',
      '',
      '## Checklist',
      '1. Confirm every mutating route enforces authentication and role permissions.',
      '2. Verify project ownership checks prevent cross-project IDOR access.',
      '3. Ensure API keys and bearer tokens are never returned to clients or logged.',
    ].join('\n'),
  },
  {
    slug: 'ci-flake-detective',
    name: 'CI Pipeline & Flake Detective',
    category: 'DevOps',
    version: '1.1.0',
    description: 'Diagnose flaky builds, slow test suites, and deployment rollbacks with deterministic repro steps.',
    verticalHint: 'V05 DevOps',
    tools: ['github_actions', 'docker_logs', 'herdr_capture'],
    markdownBody: [
      '# CI Pipeline & Flake Detective',
      '',
      '## Protocol',
      '- Inspect failing workflow logs and isolate nondeterministic timing or network dependencies.',
      '- Reproduce locally in an isolated Herdr pane before proposing a patch.',
      '- Attach green verification evidence to the Central Brain plan.',
    ].join('\n'),
  },
  {
    slug: 'brain-architecture-adr',
    name: 'Central Brain ADR Synthesizer',
    category: 'Architecture',
    version: '1.0.0',
    description: 'Distill verified engineering decisions and codebase findings into structured Central Brain memory and ADRs.',
    verticalHint: 'V01 Architecture',
    tools: ['brain_memory', 'knowledge_docs', 'repo_index'],
    markdownBody: [
      '# Central Brain ADR Synthesizer',
      '',
      '## Output Contract',
      '- Record context, decision rationale, trade-offs, and affected modules.',
      '- Persist approved architectural invariants to Central Brain memory.',
      '- Supersede outdated memory entries instead of duplicating conflicting rules.',
    ].join('\n'),
  },
  {
    slug: 'ui-craft-verifier',
    name: 'Browser Visual & Accessibility Verifier',
    category: 'Frontend',
    version: '1.3.0',
    description: 'Audit desktop and responsive layouts, keyboard navigation, contrast ratios, and zero-console-error runtime state.',
    verticalHint: 'V03 Frontend',
    tools: ['browser_preview', 'dom_snapshot', 'evidence_capture'],
    markdownBody: [
      '# Browser Visual & Accessibility Verifier',
      '',
      '## Verification Steps',
      '- Confirm zero uncaught exceptions or failed API requests in console.',
      '- Validate focus visibility, ARIA labels, and absence of horizontal overflow.',
      '- Save before/after visual review evidence on the active mission.',
    ].join('\n'),
  },
  {
    slug: 'release-gate-guardian',
    name: 'Release Readiness & Rollback Guardian',
    category: 'Release',
    version: '1.0.0',
    description: 'Validate build artifacts, changelog diffs, policy approvals, and rollback runbooks before production shipping.',
    verticalHint: 'V12 Release',
    tools: ['policy_eval', 'github_pr', 'approval_gate'],
    markdownBody: [
      '# Release Readiness & Rollback Guardian',
      '',
      '## Release Criteria',
      '- All high-risk steps require explicit human approval via Governance.',
      '- Build, lint, and regression suites must exit with status 0.',
      '- Rollback procedure must be verified and attached to the release record.',
    ].join('\n'),
  },
];

export function filterSkillCatalog<T extends { name: string; slug?: string; category?: string; description?: string }>(
  items: T[],
  query: string,
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((item) => {
    return (
      item.name.toLowerCase().includes(q) ||
      (item.slug || '').toLowerCase().includes(q) ||
      (item.category || '').toLowerCase().includes(q) ||
      (item.description || '').toLowerCase().includes(q)
    );
  });
}
