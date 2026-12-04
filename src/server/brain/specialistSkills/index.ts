import type { AgentSkill } from '../../../shared/commandCenter';
import { createFrontendSkills } from './frontend';
import { createQaAgentsSkills } from './qaAgents';
import { createRustPostgresSkills } from './rustPostgres';
import { createSecurityOpsSkills } from './securityOps';
import verticalSkillMap from './verticalSkills.json';

/** Skill slugs a vertical gets on every Kepler install, and the extra ones the er0s setup adds on top. */
export interface VerticalSkillMap {
  base: Record<string, string[]>;
  er0s: Record<string, string[]>;
}

export const VERTICAL_SKILLS: VerticalSkillMap = verticalSkillMap;

/** The specialist skills of the 2026-12 vertical round: 7 frontend, 5 Rust and Postgres, 7 security and operations, 5 QA and agents. */
export function createSpecialistSkills(timestamp = new Date().toISOString()): AgentSkill[] {
  return [
    ...createFrontendSkills(timestamp),
    ...createRustPostgresSkills(timestamp),
    ...createSecurityOpsSkills(timestamp),
    ...createQaAgentsSkills(timestamp),
  ];
}

/** Skills for a vertical in the base set, or in the base plus er0s set. */
export function skillSlugsForVertical(verticalId: string, withEr0s = false): string[] {
  const base = VERTICAL_SKILLS.base[verticalId] ?? [];
  const extra = withEr0s ? (VERTICAL_SKILLS.er0s[verticalId] ?? []) : [];
  return [...new Set([...base, ...extra])];
}
