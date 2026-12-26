// What only a window can do for Kepler: a theme, a page, a drawing, an install, an automation, a deletion that
// waits for a click. Projects, teams, notes, goals and cards are changed by the server, so that a request by
// voice does the same (`orchestrator/chat/changes.rs`).
import type { Project } from '../../../shared/commandCenter';
import { api, ApiError } from './apiClient';
import { addShapes, readElements, readRows, type BoardShape } from './boardModel';
import { requestPage, requestTheme } from './appRequests';
import { installFromMarket } from './marketInstall';
import { installLine, startsWith } from './installSummary';
import { placeOf } from './place';

export type AppAction =
  | { do: 'launch' }
  | { do: 'delete_task'; project: string; title: string }
  | { do: 'add_automation'; project: string; name: string; prompt: string; daily?: string; every_minutes?: number; human_first?: boolean }
  | { do: 'draw'; project: string; shapes: BoardShape[] }
  | { do: 'set_automation'; project: string; name: string; paused: boolean }
  | { do: 'delete_automation'; project: string; name: string }
  | { do: 'set_theme'; theme: 'dark' | 'light' }
  | { do: 'install'; name: string }
  | { do: 'equip_agent'; agent: string; give: string[]; take: string[] }
  | { do: 'open_page'; page: string; search?: string };

// A team set-up is one team change plus a note for the project and one per agent: a dozen or more.
const MAX_ACTIONS = 40;
const MAX_SHAPES = 60;
const SHAPE_KINDS: ReadonlyArray<BoardShape['kind']> = ['box', 'ellipse', 'diamond', 'note', 'section', 'text', 'arrow', 'table'];

function shapes(value: unknown): BoardShape[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_SHAPES).flatMap((raw: Record<string, unknown> | null): BoardShape[] => {
    const kind = raw?.kind as BoardShape['kind'];
    if (!raw || !SHAPE_KINDS.includes(kind)) return [];
    const size = (key: string): number | undefined => (typeof raw[key] === 'number' && Number.isFinite(raw[key]) ? (raw[key] as number) : undefined);
    const word = (key: string): string | undefined => text(raw[key], 500) || undefined;
    return [{ kind, id: word('id'), text: word('text'), color: word('color'), from: word('from'), to: word('to'), x: size('x'), y: size('y'), w: size('w'), h: size('h'), ...(kind === 'table' ? { rows: readRows(raw.rows) } : {}) }];
  });
}

const text = (value: unknown, max = 4000): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const names = (value: unknown): string[] => (Array.isArray(value) ? value.map((item) => text(item, 100)).filter(Boolean) : []);

/** One line of JSON as a known action, or null: anything else stays plain text. */
export function readAction(json: string): AppAction | null {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const project = text(raw.project, 100);
  switch (raw.do) {
    case 'launch':
      return { do: 'launch' };
    case 'delete_task': {
      const title = text(raw.title, 200);
      return project && title ? { do: 'delete_task', project, title } : null;
    }
    case 'add_automation': {
      const name = text(raw.name, 80);
      const prompt = text(raw.prompt);
      const daily = /^([01]?\d|2[0-3]):[0-5]\d$/.test(text(raw.daily)) ? text(raw.daily) : undefined;
      const every = Number(raw.every_minutes);
      const human_first = raw.human_first === true || raw.humanFirst === true ? true : undefined;
      return project && name && prompt
        ? { do: 'add_automation', project, name, prompt, daily, every_minutes: Number.isInteger(every) && every >= 15 && every <= 10080 ? every : undefined, ...(human_first ? { human_first } : {}) }
        : null;
    }
    case 'draw': {
      const drawn = shapes(raw.shapes);
      return project && drawn.length > 0 ? { do: 'draw', project, shapes: drawn } : null;
    }
    case 'set_automation': {
      const name = text(raw.name, 80);
      return project && name && typeof raw.paused === 'boolean' ? { do: 'set_automation', project, name, paused: raw.paused } : null;
    }
    case 'delete_automation': {
      const name = text(raw.name, 80);
      return project && name ? { do: 'delete_automation', project, name } : null;
    }
    case 'set_theme':
      return raw.theme === 'dark' || raw.theme === 'light' ? { do: 'set_theme', theme: raw.theme } : null;
    case 'install': {
      const name = text(raw.name, 120);
      return name ? { do: 'install', name } : null;
    }
    case 'equip_agent': {
      const agent = text(raw.agent, 100);
      const [give, take] = [names(raw.give), names(raw.take)];
      return agent && give.length + take.length > 0 ? { do: 'equip_agent', agent, give, take } : null;
    }
    case 'open_page': {
      const page = text(raw.page, 40).toLowerCase();
      return placeOf(`#${page}`) ? { do: 'open_page', page, search: text(raw.search, 100) || undefined } : null;
    }
    default:
      return null;
  }
}

/**
 * Actions the server runs for every client (projects, teams, notes, goals, cards, stop, merge, approve). The window never runs
 * them, so a line for one is dropped from the text without becoming an action here: its card comes from
 * the turn's own events.
 */
const SERVER_KINDS: readonly string[] = [
  'create_project',
  'set_team',
  'add_note',
  'add_task',
  'move_task',
  'add_goal',
  'edit_project',
  'edit_note',
  'stop_workers',
  'tell_lead',
  'ask_owner',
  'merge_branch',
  'discard_branch',
  'approve',
  'reject',
  'session_start',
  'session_send',
  'session_read',
  'session_key',
  'session_stop',
];

function isServerAction(json: string): boolean {
  try {
    return SERVER_KINDS.includes((JSON.parse(json) as { do?: unknown }).do as string);
  } catch {
    return false;
  }
}

/** Takes the action lines out of an answer. Lines inside a code fence are only text. */
export function splitActions(answer: string): { body: string; actions: AppAction[]; skipped: number } {
  const actions: AppAction[] = [];
  const body: string[] = [];
  let skipped = 0;
  let fenced = false;
  for (const line of answer.split('\n')) {
    if (line.trimStart().startsWith('```')) fenced = !fenced;
    const match = fenced ? null : /^\s*(?:[-*]\s+)?`?ACTION:\s*(\{.*\})`?\s*$/.exec(line);
    if (match && isServerAction(match[1]!)) continue;
    // Some models write the launch without its JSON. The plan has its own button, or started by itself.
    if (!fenced && /^\s*`?ACTION:\s*launch`?\s*$/.test(line)) continue;
    const action = match ? readAction(match[1]!) : null;
    if (action && actions.length < MAX_ACTIONS) actions.push(action);
    // A valid action past the limit is counted, never left in the answer as raw JSON.
    else if (action) skipped += 1;
    else body.push(line);
  }
  return { body: body.join('\n').trimEnd(), actions, skipped };
}

/** One short line for a list of changes: what happens, without the long text a note or an automation carries. */
export function summarizeAction(action: AppAction): string {
  switch (action.do) {
    case 'add_automation':
      return `Automation ${action.name} in ${action.project}`;
    case 'launch':
      return 'Workers started on the plan';
    case 'delete_task':
      return `Card in ${action.project}: “${action.title}” deleted`;
    default:
      return describeAction(action);
  }
}

/** The long text behind a short line, when there is any. */
export function actionDetail(action: AppAction): string {
  if (action.do === 'add_automation') return action.prompt;
  return '';
}

/** An answer that just arrived runs its changes; one opened later, here or on another device, waits for a click so nothing is made twice. */
export function isFreshTurn(createdAt: string, now: number = Date.now()): boolean {
  const at = Date.parse(createdAt);
  return Number.isFinite(at) && now - at < 5 * 60 * 1000;
}

/** What the owner reads before confirming: every name and the folder, nothing hidden. */
export function describeAction(action: AppAction): string {
  switch (action.do) {
    case 'draw': {
      const words = action.shapes.map((shape) => shape.text).filter(Boolean);
      return `Draw on the whiteboard of ${action.project}, ${action.shapes.length} shapes: ${words.join(', ')}`;
    }
    case 'launch':
      return 'Start the workers of this plan';
    case 'delete_task':
      return `Delete the card “${action.title}” from the Task board of ${action.project}`;
    case 'set_automation':
      return `${action.paused ? 'Pause' : 'Resume'} the automation ${action.name} of ${action.project}`;
    case 'delete_automation':
      return `Delete the automation ${action.name} of ${action.project}`;
    case 'set_theme':
      return `Use the ${action.theme} theme`;
    case 'install':
      return `Install ${action.name} from the Market. ${installLine(action.name)}`;
    case 'equip_agent':
      return [action.give.length > 0 && `Give ${action.give.join(', ')} to ${action.agent}`, action.take.length > 0 && `Take ${action.take.join(', ')} from ${action.agent}`]
        .filter(Boolean)
        .join('. ');
    case 'open_page':
      return `Open ${action.page[0]!.toUpperCase()}${action.page.slice(1)}${action.search ? `, searching “${action.search}”` : ''}`;
    case 'add_automation': {
      const when = action.daily ? `every day at ${action.daily}` : action.every_minutes ? `every ${action.every_minutes} minutes` : 'when you press Run';
      return `Add the automation ${action.name} to ${action.project}, ${when}${action.human_first ? ' (human-first, waits for your confirmation)' : ' (Kepler checks each run)'}: ${action.prompt}`;
    }
  }
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A human-first automation, an install and what is deleted wait for the owner's confirmation click; everything else runs directly. */
export function needsConfirmation(action: AppAction): boolean {
  return (action.do === 'add_automation' && action.human_first === true) || action.do === 'install' || action.do === 'delete_task' || action.do === 'delete_automation';
}

/** Gives an agent skills, plugins and tool servers of the workspace by name, or takes them back. */
async function equipAgent(name: string, give: string[], take: string[]): Promise<void> {
  const [{ agents }, governor, store, tools] = await Promise.all([api.getOrganisationAgents(), api.getGovernorSummary(), api.getStorePlugins(), api.getStoreMcpServers()]);
  const agent = agents.find((item) => same(item.name, name));
  if (!agent) throw new Error(`There is no agent called ${name}.`);
  const has = { skills: new Set(agent.assigned_skill_slugs), plugins: new Set(agent.assigned_plugin_ids), servers: new Set(agent.assigned_mcp_server_ids) };
  const find = (wanted: string): { of: Set<string>; id: string } => {
    const skill = governor.skills.find((item) => item.trustStatus === 'approved' && (same(item.name, wanted) || same(item.slug, wanted)));
    if (skill) return { of: has.skills, id: skill.slug };
    const plugin = store.plugins.find((item) => same(item.name, wanted));
    if (plugin?.notConnected) throw new Error(`${plugin.name} is not connected yet. ${plugin.notConnected}`);
    if (plugin) return { of: has.plugins, id: plugin.id };
    const server = tools.servers.find((item) => same(item.name, wanted));
    if (server) return { of: has.servers, id: server.id };
    throw new Error(`${wanted} is not installed, or waits for your review.`);
  };
  // Every name is found before anything changes: half a change would be told as a whole one.
  const [given, taken] = [give.map(find), take.map(find)];
  given.forEach(({ of, id }) => of.add(id));
  taken.forEach(({ of, id }) => of.delete(id));
  await api.updateAgent(agent.id, { assignedSkillSlugs: [...has.skills], assignedPluginIds: [...has.plugins], assignedMcpServerIds: [...has.servers] });
}

/** The programs and addresses that start with the agent once it has what it is given. Not read: it says so, and the owner still decides. */
export async function whatStarts(action: AppAction): Promise<string[]> {
  if (action.do !== 'equip_agent' || action.give.length === 0) return [];
  try {
    const [store, tools] = await Promise.all([api.getStorePlugins(), api.getStoreMcpServers()]);
    const lines = startsWith(action.give, tools.servers, store.plugins);
    return lines.length > 0 ? [`From then on this starts each time ${action.agent} works, with the permissions of your account.`, ...lines] : [];
  } catch {
    return [`Kepler could not read what starts when ${action.agent} has it.`];
  }
}

/** Runs one owner-authorized action. Returns the project it touched. */
export async function runAction(action: AppAction, projects: Project[]): Promise<string> {
  const find = (name: string): Project | undefined => projects.find((project) => same(project.name, name));
  // Starting the workers belongs to the plan card, which has the orders; here there is nothing to do.
  if (action.do === 'launch') return '';
  if (action.do === 'set_theme') {
    requestTheme(action.theme);
    return '';
  }
  if (action.do === 'install') {
    // Only what ships with Kepler: a program somebody published is chosen by the owner on the page.
    const { items } = await api.searchOfficialMarketplace({ q: action.name, live: false });
    const found = items.filter((item) => same(item.name, action.name));
    if (found.length !== 1) throw new Error(`${action.name} is not in Kepler's own catalogue. Choose it in the Market.`);
    await installFromMarket(found[0]!);
    return '';
  }
  if (action.do === 'equip_agent') {
    await equipAgent(action.agent, action.give, action.take);
    return '';
  }
  if (action.do === 'open_page') {
    requestPage(placeOf(`#${action.page}`)!, action.search);
    return '';
  }
  // A project the server made for the same answer is not in the list yet.
  const project = find(action.project) ?? (await api.getProjects()).projects.find((item) => same(item.name, action.project));
  if (!project) throw new Error(`There is no project called ${action.project}.`);
  if (action.do === 'draw') {
    const write = async (): Promise<void> => {
      const board = await api.getBoard(project.id);
      const elements = addShapes(readElements(board.content), action.shapes);
      await api.saveBoard(project.id, { content: { elements }, version: board.version });
    };
    // Someone drawing at the same moment: read again and add to what is there now.
    await write().catch((err: unknown) => (err instanceof ApiError && err.status === 409 ? write() : Promise.reject(err)));
  } else if (action.do === 'delete_task') {
    const cards = (await api.getTasks()).tasks.filter((task) => task.projectId === project.id && same(task.title, action.title));
    if (cards.length === 0) throw new Error(`There is no card called ${action.title} in ${project.name}.`);
    // Two cards with the same title: touching one by guess could change the wrong one.
    if (cards.length > 1) throw new Error(`${cards.length} cards in ${project.name} are called ${action.title}. Use the board.`);
    await api.deleteTask(cards[0]!.id);
  } else if (action.do === 'set_automation' || action.do === 'delete_automation') {
    const routines = (await api.getRoutines()).routines.filter((routine) => routine.projectId === project.id && same(routine.name, action.name));
    if (routines.length === 0) throw new Error(`There is no automation called ${action.name} in ${project.name}.`);
    if (routines.length > 1) throw new Error(`${routines.length} automations in ${project.name} are called ${action.name}. Use the Automations page.`);
    if (action.do === 'set_automation') await api.updateRoutine(routines[0]!.id, { paused: action.paused });
    else await api.deleteRoutine(routines[0]!.id);
  } else {
    const [hour, minute] = (action.daily ?? '').split(':').map(Number);
    const trigger = action.daily
      ? { kind: 'daily', hour, minute }
      : action.every_minutes
        ? { kind: 'every', minutes: action.every_minutes }
        : { kind: 'manual' };
    await api.createRoutine({ projectId: project.id, name: action.name, prompt: action.prompt, trigger, autoLaunch: !action.human_first, maxLaunchesPerDay: 3 });
  }
  return project.id;
}
