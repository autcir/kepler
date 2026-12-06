import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { redactSecrets } from '../security';

/**
 * KS-5 (C-MEMORIA-REPO, C-DECISIONI): at the start of every step the pane reads the owner's rules
 * (`~/.claude/CLAUDE.md`) and the rules and decisions of the repository it works on
 * (`docs/REGOLE-FARE-NON-FARE.md`, `docs/decisioni/*.md`). They are read from the repository's own checkout,
 * never from the mission worktree, which the agent can edit.
 */
export interface RulesSource {
  /** Path as shown to the agent (`~/.claude/CLAUDE.md`, `docs/decisioni/0003.md`). */
  label: string;
  text: string;
}

export interface LessonRule {
  words: string[];
  reason: string;
}

export interface RulesBundle {
  sources: RulesSource[];
  lessons: LessonRule[];
  /** Where the rules were looked for, found or not: a question to the owner must say where it already looked. */
  searched: string[];
}

const MAX_FILE_CHARS = 20_000;
const MAX_DECISIONS = 30;
const MAX_LESSONS = 100;
const SAFE_WORD = /^[A-Za-z0-9._/@:=+,%~-]{1,80}$/;
/** `NON FARE: \`git pull --rebase\` — reason`; VIETATO and MAI work too, and the reason may follow without a separator. */
const LESSON_LINE = /^\s*(?:[-*]\s*)?(?:\*\*)?(?:NON FARE|VIETATO|MAI)(?:\*\*)?\s*:\s*`([^`\n]+)`(?:\s*(?:—|–|-|:)\s*|\s+)?(.*)$/i;

function readCapped(path: string): string | null {
  try {
    if (!existsSync(path) || !statSync(path).isFile()) return null;
    return redactSecrets(readFileSync(path, 'utf8')).slice(0, MAX_FILE_CHARS);
  } catch {
    return null;
  }
}

/** Forbidden commands written in the rules, one per line. A rule with a shell operator or an odd word is ignored. */
export function parseForbiddenCommands(text: string): LessonRule[] {
  const rules: LessonRule[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = LESSON_LINE.exec(line);
    if (!m) continue;
    const words = m[1].trim().split(/\s+/);
    if (words.length === 0 || words.length > 8 || !words.every((w) => SAFE_WORD.test(w))) continue;
    rules.push({ words, reason: (m[2] ?? '').trim().slice(0, 200) });
    if (rules.length >= MAX_LESSONS) break;
  }
  return rules;
}

export function readRulesBundle(repoDir: string | undefined, home = homedir()): RulesBundle {
  const sources: RulesSource[] = [];
  const searched: string[] = [];
  const add = (label: string, path: string) => {
    searched.push(label);
    const text = readCapped(path);
    if (text?.trim()) sources.push({ label, text });
  };
  add('~/.claude/CLAUDE.md', join(home, '.claude', 'CLAUDE.md'));
  if (repoDir) {
    add('docs/REGOLE-FARE-NON-FARE.md', join(repoDir, 'docs', 'REGOLE-FARE-NON-FARE.md'));
    const decisionsDir = join(repoDir, 'docs', 'decisioni');
    searched.push('docs/decisioni/');
    try {
      // Newest decisions first: the file names start with a number or a date.
      const files = readdirSync(decisionsDir).filter((f) => f.endsWith('.md')).sort().reverse().slice(0, MAX_DECISIONS);
      for (const file of files) {
        const text = readCapped(join(decisionsDir, file));
        if (text?.trim()) sources.push({ label: `docs/decisioni/${file}`, text });
      }
    } catch {
      // no decisions folder in this repository
    }
  }
  return { sources, lessons: sources.flatMap((s) => parseForbiddenCommands(s.text)).slice(0, MAX_LESSONS), searched };
}

/** The file the pane reads first: the rules, the decisions, and the places already searched. */
export function renderRulesMarkdown(bundle: RulesBundle): string {
  const parts = [
    '# Rules and decisions of the owner for this step',
    '',
    'Read this before the first edit. A question to the owner must say where you already looked: ' +
      `${bundle.searched.join(', ') || 'nothing was found'}.`,
    '',
  ];
  if (bundle.lessons.length > 0) {
    parts.push(
      '## Commands the command guard blocks',
      ...bundle.lessons.map((l) => `- \`${l.words.join(' ')}\`${l.reason ? `: ${l.reason}` : ''}`),
      '',
    );
  }
  for (const s of bundle.sources) parts.push(`## ${s.label}`, '', s.text.trim(), '');
  return parts.join('\n');
}
