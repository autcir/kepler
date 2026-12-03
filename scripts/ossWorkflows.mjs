// The workflow files a sync holds back (ossSync.mjs). The sync App has no workflows permission, so GitHub refuses any
// sync branch that adds, changes or removes a file under .github/workflows. The sync keeps public main's workflow files
// exactly as they are, and its pull request lists what it held back, for a maintainer to land by hand.
import { execFileSync } from 'node:child_process';

export const WORKFLOWS = '.github/workflows/';

const git = (gitDir, args, opts = {}) => execFileSync('git', ['--git-dir', gitDir, ...args], { encoding: 'utf8', maxBuffer: 1 << 28, ...opts });

/** Each workflow file head adds, changes or removes from base in the bare repo gitDir, with its added and removed lines. */
export function workflowChanges(gitDir, base, head) {
  const diff = (format) => git(gitDir, ['diff', '--no-renames', format, '-z', base, head, '--', WORKFLOWS]);
  const words = diff('--name-status').split('\0').filter(Boolean);
  const status = new Map();
  for (let i = 0; i < words.length; i += 2) status.set(words[i + 1], { A: 'added', M: 'changed', D: 'removed' }[words[i]] ?? 'changed');
  return diff('--numstat')
    .split('\0')
    .filter(Boolean)
    .map((line) => {
      const [added, removed, path] = line.split('\t');
      return { path, status: status.get(path), added, removed };
    })
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** The tree of head with every file under .github/workflows exactly as base has it, built in indexFile. */
export function withBaseWorkflows(gitDir, base, head, indexFile) {
  const env = { ...process.env, GIT_INDEX_FILE: indexFile };
  git(gitDir, ['read-tree', head], { env });
  const ours = git(gitDir, ['ls-tree', '-r', '-z', '--name-only', head, '--', WORKFLOWS]).split('\0').filter(Boolean);
  const removals = ours.map((p) => `0 ${'0'.repeat(40)}\t${p}\0`).join('');
  const theirs = git(gitDir, ['ls-tree', '-r', '-z', base, '--', WORKFLOWS]);
  if (removals || theirs) git(gitDir, ['update-index', '-z', '--index-info'], { env, input: removals + theirs });
  return git(gitDir, ['write-tree'], { env }).trim();
}

/** The pull request's list of held-back workflow files, or nothing when there are none. */
export function heldBackLines(changes) {
  if (!changes.length) return [];
  return [
    '',
    'Workflow changes held back. The sync never writes .github/workflows, so a maintainer lands these by hand (the full patch is the sync run\'s workflows-held-back artifact):',
    '',
    ...changes.map((c) => `- \`${c.path}\`: ${c.status}, +${c.added} -${c.removed}`),
  ];
}
