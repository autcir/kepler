import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { HerdrSession, OrchestrationPlan, OrchestrationStep, Repository } from '../../shared/commandCenter';
import { CommandCenterStore } from '../store';
import { createMissionWorktree } from './missionWorktree';
import { writeProtectedMcpConfig } from './protectedMcpConfig';

const spawnHerdrPane = vi.hoisted(() =>
  vi.fn(async () => ({
    ok: true,
    executionMode: 'live_herdr_cli' as const,
    output: 'ready',
    state: 'running' as const,
    nativePaneId: 'w9:p9',
  })),
);

vi.mock('./herdr', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./herdr')>()),
  spawnHerdrPane,
}));

const machine = vi.hoisted(() => ({ reading: { load1: 1, diskUsedPct: 40, swapUsedMb: 0 } }));

vi.mock('./machineLoad', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./machineLoad')>()),
  readMachine: () => machine.reading,
}));

import { HerdrLiveMonitor } from './herdrLiveMonitor';

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-C', cwd, ...args], {
    encoding: 'utf8',
  }).trim();

function step(id: string, status: OrchestrationStep['status'], dependsOnStepIds: string[] = []): OrchestrationStep {
  return { id, order: 1, title: id, verticalId: 'v02-backend', dependsOnStepIds, status, evidence: [] };
}

describe('HerdrLiveMonitor step advance', () => {
  let root: string;
  let originalHome: string | undefined;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'kepler-monitor-'));
    originalHome = process.env.HOME;
    process.env.HOME = join(root, 'home');
    mkdirSync(process.env.HOME, { recursive: true });
  });

  afterAll(() => {
    process.env.HOME = originalHome;
    rmSync(root, { recursive: true, force: true });
  });

  function setup(name: string) {
    const repoDir = join(root, name);
    mkdirSync(repoDir, { recursive: true });
    git(repoDir, 'init', '-q', '-b', 'main');
    writeFileSync(join(repoDir, 'a.txt'), 'a\n');
    git(repoDir, 'add', 'a.txt');
    git(repoDir, 'commit', '-q', '-m', 'base');
    const baseCommitSha = git(repoDir, 'rev-parse', 'HEAD');

    const store = new CommandCenterStore(join(root, `${name}.json`));
    const state = store.getState();
    const plan = {
      id: 'plan-1',
      sessionId: 'ses-1',
      projectId: 'prj-1',
      objective: 'Docs',
      steps: [step('s1', 'running'), step('s2', 'pending', ['s1'])],
      evidence: [],
      stage: 'execution',
    } as unknown as OrchestrationPlan;
    state.orchestrationPlans.push(plan);
    state.repositories.push({ id: 'rep-1', projectId: 'prj-1', localPath: repoDir } as unknown as Repository);
    const session = {
      id: 'hsess-1',
      paneId: 'w9:p1',
      cliId: 'claude-code',
      cliName: 'Claude Code',
      workingDirectory: repoDir,
      branchName: 'kepler/test',
      baseCommitSha,
      planId: plan.id,
      stepId: 's1',
      terminalBuffer: [],
      state: 'completed',
    } as unknown as HerdrSession;
    const monitor = new HerdrLiveMonitor(store);
    const advance = (monitor as unknown as {
      advanceLinkedPlanStepAndAutoLearn(s: HerdrSession, ts: string): Promise<void>;
    }).advanceLinkedPlanStepAndAutoLearn.bind(monitor);
    return { repoDir, plan, session, advance, monitor };
  }

  it('keeps the step open when the pane finished without a commit in the worktree', async () => {
    spawnHerdrPane.mockClear();
    const { plan, session, advance } = setup('nocommit');

    await advance(session, new Date().toISOString());

    expect(plan.steps[0].status).toBe('review_required');
    expect(plan.steps[0].completedAt).toBeUndefined();
    expect(plan.steps[1].status).toBe('pending');
    expect(spawnHerdrPane).not.toHaveBeenCalled();
  });

  it('trusts the commit over error words in the terminal text', async () => {
    spawnHerdrPane.mockClear();
    const { repoDir, plan, session, advance } = setup('noisy');
    writeFileSync(join(repoDir, 'c.txt'), 'c\n');
    git(repoDir, 'add', 'c.txt');
    git(repoDir, 'commit', '-q', '-m', 'work');
    session.terminalBuffer = [{ timestamp: 't', stream: 'stdout', text: 'SessionStart:startup hook failed' }];

    await advance(session, new Date().toISOString());

    expect(plan.steps[0].status).toBe('completed');
  });

  it('marks the step failed when there is no commit and the terminal shows errors', async () => {
    spawnHerdrPane.mockClear();
    const { plan, session, advance } = setup('failing');
    session.terminalBuffer = [{ timestamp: 't', stream: 'stderr', text: 'error: boom' }];

    await advance(session, new Date().toISOString());

    expect(plan.steps[0].status).toBe('failed');
    expect(spawnHerdrPane).not.toHaveBeenCalled();
  });

  it('completes the step after a real commit and starts the next step by itself', async () => {
    spawnHerdrPane.mockClear();
    const { repoDir, plan, session, advance } = setup('committed');
    writeFileSync(join(repoDir, 'b.txt'), 'b\n');
    git(repoDir, 'add', 'b.txt');
    git(repoDir, 'commit', '-q', '-m', 'work');

    await advance(session, new Date().toISOString());

    expect(plan.steps[0].status).toBe('completed');
    expect(plan.steps[1].status).toBe('running');
    expect(spawnHerdrPane).toHaveBeenCalledTimes(1);
    const launch = (spawnHerdrPane.mock.calls[0] as unknown as [{ cliArgs?: string[] }])[0];
    expect(launch.cliArgs?.join(' ')).not.toContain('enableAllProjectMcpServers');
    expect(launch.cliArgs).toContain('--strict-mcp-config');
  });

  it('closes a proof step only after a green proof on the exact commit', async () => {
    spawnHerdrPane.mockClear();
    const { repoDir, plan, session, advance } = setup('proof');
    writeFileSync(join(repoDir, 'd.txt'), 'd\n');
    git(repoDir, 'add', 'd.txt');
    git(repoDir, 'commit', '-q', '-m', 'work');
    const head = git(repoDir, 'rev-parse', 'HEAD');
    session.remoteProofLabel = 'kep-proof1';

    await advance(session, new Date().toISOString());
    expect(plan.steps[0].status).toBe('review_required');
    expect(plan.steps[0].outputSummary).toContain('No proof on soliso');
    expect(plan.steps[1].status).toBe('pending');
    expect(spawnHerdrPane).not.toHaveBeenCalled();

    const registry = join(process.env.HOME as string, '.cache', 'er0s-coda');
    const logDir = join(process.env.HOME as string, '.cache', 'prova-soliso', `kep-proof1-${head.slice(0, 12)}`);
    mkdirSync(registry, { recursive: true });
    mkdirSync(logDir, { recursive: true });
    writeFileSync(join(logDir, 'out.log'), `revision ${head}\n    Finished \`dev\` profile in 3s\n`);
    writeFileSync(join(registry, 'turno-soliso.md'), `- 22:00 CET claude prova kep-proof1 fine ${head.slice(0, 8)}, uscita 1, log ${join(logDir, 'out.log')}\n`);
    await advance(session, new Date().toISOString());
    expect(plan.steps[0].status).toBe('failed');
    expect(plan.steps[0].outputSummary).toContain('red');

    writeFileSync(join(registry, 'turno-soliso.md'), `- 22:05 CET claude prova kep-proof1 fine ${head.slice(0, 8)}, uscita 0, log ${join(logDir, 'out.log')}\n`);
    plan.steps[0].status = 'running';
    await advance(session, new Date().toISOString());
    expect(plan.steps[0].status).toBe('completed');
    expect(plan.steps[0].outputSummary).toContain('green');
    expect(plan.steps[1].status).toBe('running');
    const launch = (spawnHerdrPane.mock.calls[0] as unknown as [{ cliArgs?: string[]; initialPrompt?: string }])[0];
    expect(launch.cliArgs).toContain('--settings');
    expect(launch.initialPrompt).toContain('prova-soliso.sh');
  });

  it('waits while the machine is busy and starts the step by itself when it is quiet', async () => {
    spawnHerdrPane.mockClear();
    const { repoDir, plan, session, advance, monitor } = setup('busy');
    writeFileSync(join(repoDir, 'e.txt'), 'e\n');
    git(repoDir, 'add', 'e.txt');
    git(repoDir, 'commit', '-q', '-m', 'work');

    machine.reading = { load1: 20, diskUsedPct: 40, swapUsedMb: 0 };
    await advance(session, new Date().toISOString());
    expect(plan.steps[0].status).toBe('completed');
    expect(plan.steps[1].status).toBe('ready');
    expect(plan.steps[1].waitingForMachine).toBe(true);
    expect(plan.steps[1].outputSummary).toContain('load 20.0 is above 16');
    expect(spawnHerdrPane).not.toHaveBeenCalled();

    machine.reading = { load1: 2, diskUsedPct: 85, swapUsedMb: 0 };
    await monitor.tick();
    expect(plan.steps[1].outputSummary).toContain('disk 85% is above 80%');
    expect(spawnHerdrPane).not.toHaveBeenCalled();

    machine.reading = { load1: 2, diskUsedPct: 40, swapUsedMb: 0 };
    await monitor.tick();
    expect(plan.steps[1].status).toBe('running');
    expect(plan.steps[1].waitingForMachine).toBeFalsy();
    expect(spawnHerdrPane).toHaveBeenCalledTimes(1);
  });

  it('keeps at most two heavy proof panes running at once', async () => {
    spawnHerdrPane.mockClear();
    machine.reading = { load1: 1, diskUsedPct: 40, swapUsedMb: 0 };
    const { repoDir, plan, session, advance, monitor } = setup('crowded');
    writeFileSync(join(repoDir, 'f.txt'), 'f\n');
    git(repoDir, 'add', 'f.txt');
    git(repoDir, 'commit', '-q', '-m', 'work');
    const running = (id: string) => ({ ...session, id, state: 'running', remoteProofLabel: `kep-${id}`, planId: undefined, stepId: undefined }) as unknown as HerdrSession;
    (monitor as unknown as { store: CommandCenterStore }).store.getState().herdrSessions.push(running('a'), running('b'));

    await advance(session, new Date().toISOString());
    expect(plan.steps[1].waitingForMachine).toBe(true);
    expect(plan.steps[1].outputSummary).toContain('2 heavy panes already run');
    expect(spawnHerdrPane).not.toHaveBeenCalled();
  });

  it('runs a release waiting step before a normal one, whichever plan it is in', async () => {
    spawnHerdrPane.mockClear();
    machine.reading = { load1: 1, diskUsedPct: 40, swapUsedMb: 0 };
    const { plan, session, monitor } = setup('ordered-queue');
    const state = (monitor as unknown as { store: CommandCenterStore }).store.getState();

    // The normal step is in the first plan; the release step arrived later, in a second plan.
    plan.steps = [
      {
        id: 's-normal',
        order: 1,
        title: 'normal proof',
        verticalId: 'v02-backend',
        dependsOnStepIds: [],
        status: 'ready',
        waitingForMachine: true,
        waitingSince: '2026-12-05T09:00:00.000Z',
        evidence: [],
      },
    ];
    const releasePlan = {
      id: 'plan-release',
      sessionId: 'ses-2',
      projectId: 'prj-1',
      objective: 'Release',
      steps: [
        {
          id: 's-release',
          order: 1,
          title: 'release proof',
          verticalId: 'v12-release',
          dependsOnStepIds: [],
          status: 'ready',
          waitingForMachine: true,
          waitingSince: '2026-12-05T09:59:00.000Z',
          evidence: [],
        },
      ],
      evidence: [],
      stage: 'execution',
    } as unknown as OrchestrationPlan;
    state.orchestrationPlans.push(releasePlan);

    // One heavy pane already runs, so the machine has a single free slot for the two waiting steps.
    state.herdrSessions.push({
      ...session,
      id: 'hsess-busy',
      paneId: 'busy',
      state: 'running',
      remoteProofLabel: 'kep-busy',
      planId: undefined,
      stepId: undefined,
    } as unknown as HerdrSession);

    await monitor.tick();

    // The release took the free slot; the normal step kept waiting and shows its place.
    expect(releasePlan.steps[0].status).toBe('running');
    expect(plan.steps[0].status).toBe('ready');
    expect(plan.steps[0].waitingForMachine).toBe(true);
    expect(plan.steps[0].outputSummary).toContain('normal work');
    expect(spawnHerdrPane).toHaveBeenCalledTimes(1);
  });

  it('removes the mission worktree and the per-step config folders when the step closes', async () => {
    const repoDir = join(root, 'plan-cleanup');
    mkdirSync(repoDir, { recursive: true });
    git(repoDir, 'init', '-q', '-b', 'main');
    writeFileSync(join(repoDir, 'a.txt'), 'a\n');
    git(repoDir, 'add', 'a.txt');
    git(repoDir, 'commit', '-q', '-m', 'base');
    const wt = createMissionWorktree(repoDir, 'cleanup');
    writeFileSync(join(wt.workingDirectory, 'b.txt'), 'b\n');
    git(wt.workingDirectory, 'add', 'b.txt');
    git(wt.workingDirectory, 'commit', '-q', '-m', 'work');
    expect(writeProtectedMcpConfig('hsess-clean', { er0s: { command: 'node', args: ['server.js'] } })).toBeDefined();

    const store = new CommandCenterStore(join(root, 'plan-cleanup.json'));
    const state = store.getState();
    const plan = {
      id: 'plan-clean',
      sessionId: 'ses-clean',
      projectId: 'prj-1',
      objective: 'Docs',
      steps: [step('s1', 'running')],
      evidence: [],
      stage: 'execution',
    } as unknown as OrchestrationPlan;
    state.orchestrationPlans.push(plan);
    state.repositories.push({ id: 'rep-clean', projectId: 'prj-1', localPath: repoDir } as unknown as Repository);
    const session = {
      id: 'hsess-clean',
      paneId: 'w9:p7',
      cliId: 'claude-code',
      cliName: 'Claude Code',
      workingDirectory: wt.workingDirectory,
      branchName: wt.branchName,
      baseCommitSha: wt.baseCommitSha,
      planId: plan.id,
      stepId: 's1',
      terminalBuffer: [],
      state: 'completed',
    } as unknown as HerdrSession;
    const monitor = new HerdrLiveMonitor(store);
    const advance = (monitor as unknown as {
      advanceLinkedPlanStepAndAutoLearn(s: HerdrSession, ts: string): Promise<void>;
    }).advanceLinkedPlanStepAndAutoLearn.bind(monitor);

    await advance(session, new Date().toISOString());

    expect(plan.steps[0].status).toBe('completed');
    expect(existsSync(wt.workingDirectory)).toBe(false);
    expect(existsSync(join(process.env.HOME as string, '.vdo', 'mcp', 'hsess-clean'))).toBe(false);
    expect(session.worktreeClosedAt).toBeTruthy();
  });

  it('leaves no mission worktree behind after a whole plan closes', async () => {
    spawnHerdrPane.mockClear();
    machine.reading = { load1: 1, diskUsedPct: 40, swapUsedMb: 0 };
    const worktreesRoot = join(process.env.HOME as string, '.vdo', 'worktrees');
    const before = new Set(existsSync(worktreesRoot) ? readdirSync(worktreesRoot) : []);
    const repoDir = join(root, 'whole-plan');
    mkdirSync(repoDir, { recursive: true });
    git(repoDir, 'init', '-q', '-b', 'main');
    writeFileSync(join(repoDir, 'a.txt'), 'a\n');
    git(repoDir, 'add', 'a.txt');
    git(repoDir, 'commit', '-q', '-m', 'base');

    const store = new CommandCenterStore(join(root, 'whole-plan.json'));
    const state = store.getState();
    const plan = {
      id: 'plan-whole',
      sessionId: 'ses-whole',
      projectId: 'prj-1',
      objective: 'Docs',
      steps: [
        { ...step('s1', 'running'), verticalId: 'v10-documentation' },
        { ...step('s2', 'pending', ['s1']), verticalId: 'v10-documentation' },
      ],
      evidence: [],
      stage: 'execution',
    } as unknown as OrchestrationPlan;
    state.orchestrationPlans.push(plan);
    state.repositories.push({ id: 'rep-whole', projectId: 'prj-1', localPath: repoDir } as unknown as Repository);
    const monitor = new HerdrLiveMonitor(store);
    const advance = (monitor as unknown as {
      advanceLinkedPlanStepAndAutoLearn(s: HerdrSession, ts: string): Promise<void>;
    }).advanceLinkedPlanStepAndAutoLearn.bind(monitor);

    const first = createMissionWorktree(repoDir, 'first-step');
    writeFileSync(join(first.workingDirectory, 'b.txt'), 'b\n');
    git(first.workingDirectory, 'add', 'b.txt');
    git(first.workingDirectory, 'commit', '-q', '-m', 'first');
    const firstSession = {
      id: 'hsess-first',
      paneId: 'w9:p11',
      cliId: 'claude-code',
      cliName: 'Claude Code',
      workingDirectory: first.workingDirectory,
      branchName: first.branchName,
      baseCommitSha: first.baseCommitSha,
      planId: plan.id,
      stepId: 's1',
      terminalBuffer: [],
      state: 'completed',
    } as unknown as HerdrSession;

    await advance(firstSession, new Date().toISOString());
    expect(plan.steps[0].status).toBe('completed');
    const secondSession = store
      .getState()
      .herdrSessions.find((candidate) => candidate.planId === plan.id && candidate.stepId === 's2');
    expect(secondSession).toBeTruthy();
    expect(existsSync(first.workingDirectory)).toBe(false);

    writeFileSync(join(secondSession!.workingDirectory, 'c.txt'), 'c\n');
    git(secondSession!.workingDirectory, 'add', 'c.txt');
    git(secondSession!.workingDirectory, 'commit', '-q', '-m', 'second');
    secondSession!.state = 'completed';
    await advance(secondSession!, new Date().toISOString());

    expect(plan.steps.every((entry) => entry.status === 'completed')).toBe(true);
    expect(existsSync(secondSession!.workingDirectory)).toBe(false);
    expect(readdirSync(worktreesRoot).filter((dir) => !before.has(dir))).toEqual([]);
  });

  it('sees a pane closed by hand at once: session stopped, running step sent to review, step folders removed', () => {
    const { plan, session, monitor } = setup('closed-by-hand');
    session.state = 'running';
    session.paneId = 'w9:p3';
    session.stepId = 's1';
    (monitor as unknown as { store: CommandCenterStore }).store.getState().herdrSessions.push(session);

    monitor.handlePaneEvent({ kind: 'closed', paneId: 'w9:p3' });

    expect(session.state).toBe('stopped');
    expect(plan.steps[0].status).toBe('review_required');
    expect(plan.steps[0].outputSummary).toContain('was closed');
    expect(plan.steps[1].status).toBe('pending');
    expect(session.terminalBuffer.some((l) => l.text.includes('[Herdr Events]'))).toBe(true);
  });

  it('ignores an event for a pane Kepler does not track or a remote machine', () => {
    const { plan, session, monitor } = setup('foreign');
    session.state = 'running';
    session.machineLabel = 'remote-1';
    (monitor as unknown as { store: CommandCenterStore }).store.getState().herdrSessions.push(session);

    monitor.handlePaneEvent({ kind: 'closed', paneId: session.paneId });
    monitor.handlePaneEvent({ kind: 'closed', paneId: 'w0:p0' });

    expect(session.state).toBe('running');
    expect(plan.steps[0].status).toBe('running');
  });
});
