import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CommandCenterStore } from '../../store';
import { createDefaultVerticals } from '../verticals';
import { createDefaultAgentSkills } from '../../governor/skillsCatalog';
import { createSpecialistSkills, skillSlugsForVertical, VERTICAL_SKILLS } from './index';
import { MAX_SKILL_BODY_CHARS } from './define';

const skills = createSpecialistSkills('2026-12-04T00:00:00.000Z');
const catalog = [...createDefaultAgentSkills(), ...skills];
const slugs = new Set(catalog.map((s) => s.slug));

/** The seven areas of the round and the vertical that owns each one. */
const AREAS: Array<{ area: string; verticalId: string; minimumSpecialist: number; mustHave: string[] }> = [
  { area: 'frontend', verticalId: 'v03-frontend', minimumSpecialist: 6, mustHave: ['frontend-fixed-rules', 'frontend-design-md-format', 'frontend-extract-design-md', 'frontend-a11y-audit'] },
  { area: 'rust backend', verticalId: 'v02-backend', minimumSpecialist: 2, mustHave: ['rust-backend-practice', 'rust-test-and-lint-gate'] },
  { area: 'postgres', verticalId: 'v06-database', minimumSpecialist: 3, mustHave: ['postgres-rls-tenancy', 'postgres-safe-migrations', 'postgres-pgvector'] },
  { area: 'security', verticalId: 'v04-security', minimumSpecialist: 4, mustHave: ['security-owasp-2025', 'security-supply-chain-checks', 'security-cold-review'] },
  { area: 'qa and browser', verticalId: 'v07-qa', minimumSpecialist: 2, mustHave: ['qa-real-session-acceptance', 'qa-browser-tools'] },
  { area: 'release and operations', verticalId: 'v12-release', minimumSpecialist: 2, mustHave: ['ops-release-and-watch', 'ops-backup-restore-proof'] },
  { area: 'agents and mcp', verticalId: 'v08-ai-agents', minimumSpecialist: 3, mustHave: ['agents-mcp-protocol-trust', 'agents-claude-code-hooks-subagents', 'agents-mcpfs-usage'] },
];

describe('specialist skills', () => {
  it('has unique slugs that do not clash with the generic catalog', () => {
    const generic = new Set(createDefaultAgentSkills().map((s) => s.slug));
    const own = skills.map((s) => s.slug);
    expect(new Set(own).size).toBe(own.length);
    expect(own.filter((slug) => generic.has(slug))).toEqual([]);
  });

  it.each(skills.map((s) => [s.slug, s] as const))('%s is approved, safe, short and carries its sources', (_slug, skill) => {
    expect(skill.trustStatus).toBe('approved');
    expect(skill.injectionScan.safe, skill.injectionScan.findings.join('; ')).toBe(true);
    expect(skill.markdownBody.length).toBeLessThanOrEqual(MAX_SKILL_BODY_CHARS);
    expect(skill.markdownBody.startsWith(`---\nname: ${skill.slug}\n`)).toBe(true);
    expect(skill.description.length).toBeLessThanOrEqual(400);
    expect(skill.verificationCriteria.length).toBeGreaterThan(0);
    expect(skill.markdownBody).not.toMatch(/—/);
    // A skill adapted from a licensed upstream names it with the licence and the date it was read.
    for (const source of skill.sources) expect(source.length).toBeGreaterThan(10);
    if (skill.sources[0]?.includes('github.com/google') || skill.sources[0]?.includes('GoogleChrome')) {
      expect(skill.markdownBody).toContain('Apache-2.0');
      expect(skill.markdownBody).toContain('read 2026-12-04');
    }
  });

  it.each(AREAS)('the $area vertical has its skills and every one exists', ({ verticalId, minimumSpecialist, mustHave }) => {
    const vertical = createDefaultVerticals().find((v) => v.id === verticalId);
    expect(vertical).toBeDefined();
    const withEr0s = skillSlugsForVertical(verticalId, true);
    for (const slug of withEr0s) expect(slugs.has(slug), `missing skill ${slug}`).toBe(true);
    for (const slug of mustHave) expect(withEr0s).toContain(slug);
    const specialist = withEr0s.filter((slug) => skills.some((s) => s.slug === slug));
    expect(specialist.length).toBeGreaterThanOrEqual(minimumSpecialist);
    expect(withEr0s).toContain('engineering-governance');
    // The materializer writes at most 16 skills per pane.
    expect(withEr0s.length).toBeLessThanOrEqual(16);
  });

  it('wires the base list into the default verticals and leaves the er0s extras to the setup script', () => {
    for (const vertical of createDefaultVerticals()) {
      expect(vertical.assignedSkillSlugs ?? []).toEqual(VERTICAL_SKILLS.base[vertical.id] ?? []);
      expect(vertical.assignedSkillSlugs ?? []).not.toContain('rust-backend-practice');
    }
  });

  it('refers only to verticals that exist', () => {
    const ids = new Set(createDefaultVerticals().map((v) => v.id));
    for (const id of [...Object.keys(VERTICAL_SKILLS.base), ...Object.keys(VERTICAL_SKILLS.er0s)]) expect(ids.has(id), id).toBe(true);
  });

  it('every specialist skill is used by at least one vertical', () => {
    const used = new Set(Object.values({ ...VERTICAL_SKILLS.base, ...VERTICAL_SKILLS.er0s }).flat());
    for (const skill of skills) expect(used.has(skill.slug), skill.slug).toBe(true);
  });

  it('gives a saved state from before this round the specialist skills it lacks, and keeps a skill the owner changed', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kepler-skills-'));
    try {
      const file = join(dir, 'state.json');
      const first = new CommandCenterStore(file);
      first.getState().agentSkills = createDefaultAgentSkills().filter((s) => s.slug !== 'engineering-governance');
      first.getState().agentSkills.push({ ...skills[0]!, trustStatus: 'quarantined' });
      first.save();
      const reloaded = new CommandCenterStore(file).getState().agentSkills;
      for (const skill of skills) expect(reloaded.some((s) => s.slug === skill.slug), skill.slug).toBe(true);
      expect(reloaded.find((s) => s.slug === skills[0]!.slug)?.trustStatus).toBe('quarantined');
      expect(reloaded.filter((s) => s.slug === skills[0]!.slug)).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
