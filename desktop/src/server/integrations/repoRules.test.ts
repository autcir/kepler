import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { materializeMissionContext } from './missionContextMaterializer';
import { parseForbiddenCommands, readRulesBundle, renderRulesMarkdown } from './repoRules';

const root = mkdtempSync(join(tmpdir(), 'kepler-rules-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function fixture() {
  const home = join(root, 'home');
  const repo = join(root, 'repo');
  mkdirSync(join(home, '.claude'), { recursive: true });
  mkdirSync(join(repo, 'docs', 'decisioni'), { recursive: true });
  writeFileSync(join(home, '.claude', 'CLAUDE.md'), '# Rules of the owner\nNever push to main.\n');
  writeFileSync(
    join(repo, 'docs', 'REGOLE-FARE-NON-FARE.md'),
    ['# Fare e non fare', '- NON FARE: `git pull --rebase` — lesson of 22/11', '- VIETATO: `rm -rf *` ; evil', 'MAI: `cargo build` su questo PC', 'Testo libero.'].join('\n'),
  );
  writeFileSync(join(repo, 'docs', 'decisioni', '0001-vecchia.md'), 'Decision one.\n');
  writeFileSync(join(repo, 'docs', 'decisioni', '0002-nuova.md'), 'Decision two: avatar is SVG, not PNG.\n');
  return { home, repo };
}

describe('parseForbiddenCommands', () => {
  it('reads NON FARE, VIETATO and MAI lines with a backticked command', () => {
    const rules = parseForbiddenCommands('- NON FARE: `git pull --rebase` — why\n**MAI**: `pkill -f x`\nMAI: `cargo build` su questo PC\nnothing here');
    expect(rules).toEqual([
      { words: ['git', 'pull', '--rebase'], reason: 'why' },
      { words: ['pkill', '-f', 'x'], reason: '' },
      { words: ['cargo', 'build'], reason: 'su questo PC' },
    ]);
  });

  it('ignores rules with shell operators or odd words', () => {
    expect(parseForbiddenCommands('NON FARE: `a && b`\nNON FARE: `echo $(x)`\nNON FARE: ``')).toEqual([]);
  });
});

describe('readRulesBundle', () => {
  it('reads owner rules, repo rules and the decisions, newest first, and records where it searched', () => {
    const { home, repo } = fixture();
    const bundle = readRulesBundle(repo, home);
    expect(bundle.sources.map((s) => s.label)).toEqual([
      '~/.claude/CLAUDE.md',
      'docs/REGOLE-FARE-NON-FARE.md',
      'docs/decisioni/0002-nuova.md',
      'docs/decisioni/0001-vecchia.md',
    ]);
    expect(bundle.lessons.map((l) => l.words.join(' '))).toEqual(['git pull --rebase', 'cargo build']);
    expect(bundle.searched).toEqual(['~/.claude/CLAUDE.md', 'docs/REGOLE-FARE-NON-FARE.md', 'docs/decisioni/']);
    expect(renderRulesMarkdown(bundle)).toContain('avatar is SVG');
  });

  it('survives missing files and no repository', () => {
    const empty = readRulesBundle(join(root, 'nope'), join(root, 'nohome'));
    expect(empty.sources).toEqual([]);
    expect(empty.lessons).toEqual([]);
    expect(readRulesBundle(undefined, join(root, 'nohome')).searched).toEqual(['~/.claude/CLAUDE.md']);
  });

  it('redacts secrets found in a rules file', () => {
    const { home, repo } = fixture();
    writeFileSync(join(repo, 'docs', 'REGOLE-FARE-NON-FARE.md'), 'token: ghp_abcdefghijklmnopqrstuvwxyz0123456789\n');
    const text = readRulesBundle(repo, home).sources.map((s) => s.text).join('\n');
    expect(text).not.toContain('ghp_abcdefghijklmnopqrstuvwxyz0123456789');
  });
});

describe('the step brief carries the rules', () => {
  it('writes .kepler/OWNER_RULES.md and points the first prompt at it', () => {
    const { home, repo } = fixture();
    const worktreeDir = join(root, 'wt');
    mkdirSync(worktreeDir, { recursive: true });
    const out = materializeMissionContext({
      worktreeDir,
      missionTitle: 'Step',
      objective: 'Do it',
      skills: [],
      mcps: [],
      plugins: [],
      brainMemories: [],
      rules: readRulesBundle(repo, home),
    });
    expect(out.ownerRulesPath).toMatch(/OWNER_RULES\.md$/);
    expect(out.compactInitialPrompt).toContain('.kepler/OWNER_RULES.md');
  });
});
