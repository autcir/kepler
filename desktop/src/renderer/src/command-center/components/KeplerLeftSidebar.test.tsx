import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { pluginPages } from '../ownPlugins';
import { KeplerLeftSidebar, type KeplerLeftSidebarProps } from './KeplerLeftSidebar';

const noop = (): void => undefined;

function props(over: Partial<KeplerLeftSidebarProps>): KeplerLeftSidebarProps {
  const base = {
    open: true,
    width: 240,
    activeView: 'mission_control',
    centerMode: 'agent_thread',
    organizationName: 'Org',
    currentUser: { id: 'u1', email: 'a@example.test', displayName: 'A' },
    userInitials: 'A',
    activeTheme: { id: 't', name: 'T' },
    projects: [],
    repositories: [],
    focusedProjectId: null,
    primaryRepo: null,
    branchName: 'main',
    collapsedGroups: {},
    sidebarFilter: '',
    workspaceGroups: [],
    filteredVerticals: [],
    verticalCliBindings: {},
    herdrCatalog: [],
    herdrSessions: [],
    agents: [],
    tasks: [],
    runs: [],
    skillsCount: 0,
    agentRows: [],
    attentionCount: 0,
    pages: [],
    selectedVerticalId: '',
    busy: false,
    canGovern: true,
    canManage: true,
    onCollapse: noop,
    onSelectProject: noop,
    onToggleGroup: noop,
    onSidebarFilterChange: noop,
    onNavigateView: noop,
    onSetCenterMode: noop,
    onStartNewMission: noop,
    onOpenMission: noop,
    onFocusSession: noop,
    onOpenProjectSpace: noop,
    onSelectVertical: noop,
    onBindVerticalCli: noop,
    onQuickLaunchVertical: noop,
    onOpenAgentStudio: noop,
  };
  return { ...base, ...over } as unknown as KeplerLeftSidebarProps;
}

const render = (over: Partial<KeplerLeftSidebarProps> = {}): string =>
  renderToStaticMarkup(createElement(KeplerLeftSidebar, props(over)));

describe('left sidebar', () => {
  it('puts Kepler first, lit while its chat over every project is open', () => {
    for (const open of [true, false]) {
      const html = render({ open, onOpenKepler: noop, overAll: true });
      const at = html.indexOf('one chat over every project');
      expect(at).toBeGreaterThan(0);
      expect(at).toBeLessThan(html.indexOf('title="New chat"'));
      expect(html.slice(html.lastIndexOf('<button', at), at)).toContain('active');
      const elsewhere = render({ open, onOpenKepler: noop, overAll: false });
      const there = elsewhere.indexOf('one chat over every project');
      expect(elsewhere.slice(elsewhere.lastIndexOf('<button', there), there)).not.toContain('active');
    }
  });

  it('begins a new chat with Kepler from the chat with Kepler, and in the project from a project', () => {
    const begin = (overAll: boolean): unknown => {
      const started: unknown[] = [];
      const walk = (node: unknown): void => {
        if (Array.isArray(node)) return node.forEach(walk);
        const element = node as { props?: { title?: string; onClick?: () => void; children?: unknown } } | null;
        if (!element?.props) return;
        if (element.props.title === 'New chat') element.props.onClick?.();
        walk(element.props.children);
      };
      const Probe = (): null => {
        walk(KeplerLeftSidebar(props({ overAll, focusedProjectId: 'p1', onStartNewMission: (id) => void started.push(id) })));
        return null;
      };
      renderToStaticMarkup(createElement(Probe));
      return started;
    };
    expect(begin(true)).toEqual([undefined]);
    expect(begin(false)).toEqual(['p1']);
  });

  it('opens with a new chat and the Inbox, and no other place', () => {
    const html = render();
    const start = html.indexOf('<nav class="kp-nav-primary kp-ag-nav-clean"');
    const nav = html.slice(start, html.indexOf('</nav>', start));
    expect(nav).toContain('New chat');
    expect(nav).toContain('Inbox');
    for (const word of ['Automations', 'Task board', 'Market', 'Orchestrator', 'Brain', 'Cloud']) {
      expect(nav).not.toContain(word);
    }
  });

  it('shows every place in the open, with nothing hidden under a More group', () => {
    const html = render();
    const bottom = html.slice(html.indexOf('kp-ag-single-footer'));
    const places = ['Brain', 'Automations', 'Task board', 'Market', 'Settings'];
    for (const word of places) {
      expect(bottom).toContain(word);
    }
    expect(html).not.toContain('kp-ag-more');
    expect(html).not.toContain('>More<');
    expect(places.map((word) => bottom.indexOf(word))).toEqual([...places.map((word) => bottom.indexOf(word))].sort((a, b) => a - b));
  });

  it.each([['Cloud', 'kepler-cloud'], ['Browser', 'kepler-browser']])('gives %s a line only while its plugin is installed and on', (label, slug) => {
    const cloud = (enabled: boolean) => pluginPages([{ slug, enabled }]);
    for (const open of [true, false]) {
      const line = open ? `>${label}<` : `aria-label="${label}"`;
      expect(render({ open })).not.toContain(line);
      expect(render({ open, pages: cloud(false) })).not.toContain(line);
      expect(render({ open, pages: cloud(true) })).toContain(line);
    }
  });

  it('shows one number, on the Inbox, and none when nothing waits', () => {
    expect(render({ attentionCount: 3 })).toContain('aria-label="3 waiting for you"');
    expect(render({ attentionCount: 0 })).not.toContain('kp-ag-inbox-count');
  });

  it('the rail names its destinations instead of showing seven bare icons', () => {
    const html = render({ open: false, attentionCount: 2 });
    for (const label of ['New chat', 'Inbox, 2 waiting for you', 'Brain', 'Automations', 'Task board', 'Market', 'Settings']) {
      expect(html).toContain(`aria-label="${label}"`);
    }
    expect(html).not.toContain('Orchestrator chat');
  });

  it('puts under a project who works in it and its chats, and the line of agents while somebody works or waits', () => {
    const chat = (id: string) => ({ id, kind: 'chat' as const, title: `Chat ${id}`, status: '', subtitle: '', timestamp: '2026-12-22T10:00:00Z' });
    const worker = { kind: 'worker' as const, label: 'Fix `greet`', projectId: 'p1', since: '2026-12-22T10:00:00Z' };
    const over = {
      projects: [{ id: 'p1', name: 'Alpha', status: 'active' }] as unknown as KeplerLeftSidebarProps['projects'],
      workspaceGroups: [{ id: 'g1', name: 'Alpha', projectId: 'p1', missions: ['1', '2', '3', '4'].map(chat) }],
      agentPlaces: { limit: 3, busy: 1, working: [worker], waiting: [] },
    };
    const html = render(over);
    const under = html.slice(html.indexOf('kp-ag-ws-work'));
    expect(under).toContain('Fix greet');
    expect(under).toContain('Chat 3');
    expect(under).not.toContain('Chat 4');
    expect(under).toContain('Show all 4');
    expect(html).toContain('kp-places');
    expect(render({ ...over, agentPlaces: { limit: 3, busy: 0, working: [], waiting: [] } })).not.toContain('kp-places');
  });

  it('shows a project inside its folder, and every project when folders are not there', () => {
    const project = (id: string, name: string) => ({ id, name, status: 'active' });
    const group = (id: string, name: string) => ({ id: `project:${id}`, name, projectId: id, missions: [] });
    const over = {
      projects: [project('p1', 'Alpha'), project('p2', 'Beta')],
      workspaceGroups: [group('p1', 'Alpha'), group('p2', 'Beta')],
      projectFolders: [{ id: 'f1', name: 'Games', parentId: null, position: 0, projectIds: ['p2'] }],
    } as unknown as Partial<KeplerLeftSidebarProps>;
    const html = render({ ...over, folderActions: {} as KeplerLeftSidebarProps['folderActions'] });
    const at = (word: string): number => html.indexOf(`>${word}<`);
    expect(at('Games')).toBeGreaterThan(0);
    expect(at('Beta')).toBeGreaterThan(at('Games'));
    expect(at('Alpha')).toBeGreaterThan(at('Beta'));
    const without = render(over);
    expect(without).not.toContain('>Games<');
    expect(without).toContain('>Beta<');
  });
});
