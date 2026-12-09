// Fixed sample data for the Yoji Post screens: a fictional design studio's week of animations, image sets,
// music and SFX, a launch video and review notes. Every person, Captain, agent and message here is made up.
import type { Captain, CaptainMessage, CaptainView } from '../src/shared/captains';
import type { FlightThread } from '../src/shared/inFlight';
import type { Calendar, Connection, ExternalEvent, InboxItem, IntegrationsList, ThreadMessage } from '../src/shared/integrations';
import type { ChannelList } from '../src/shared/channelTags';
import type { Project, Session, Snapshot, Tag, Task } from '../src/shared/types';
import { NOW } from './clock';
import { CANVAS, CANVAS_NAME } from '../src/shared/canvasAgent';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const ago = (ms: number) => NOW - ms;
export const media = (name: string): string => import.meta.env.BASE_URL + 'media/' + name;

const face = (first: string) => media('faces/' + first.toLowerCase() + '.png');
export const ME = { name: 'Mara Quinn', title: 'Studio Lumen', photo: face('Mara') };

/* ---------- tasks, projects, tags, sessions ---------- */

const projects: Project[] = [
  { _id: 'p_orbit', _creationTime: 0, name: 'Orbit launch', color: 'oklch(70% .14 328)', icon: 'rocket', order: 0, createdAt: ago(20 * DAY) },
  { _id: 'p_brand', _creationTime: 0, name: 'Brand refresh', color: 'oklch(70% .14 240)', icon: 'palette', order: 1, createdAt: ago(40 * DAY) },
  { _id: 'p_sound', _creationTime: 0, name: 'Sound kit', color: 'oklch(70% .14 158)', icon: 'headphones', order: 2, createdAt: ago(12 * DAY) },
];

const tags: Tag[] = [
  { _id: 'tg_motion', _creationTime: 0, name: 'motion', color: 'oklch(70% .14 300)', order: 0 },
  { _id: 'tg_image', _creationTime: 0, name: 'images', color: 'oklch(70% .14 240)', order: 1 },
  { _id: 'tg_audio', _creationTime: 0, name: 'audio', color: 'oklch(70% .14 158)', order: 2 },
  { _id: 'tg_video', _creationTime: 0, name: 'video', color: 'oklch(70% .14 78)', order: 3 },
  { _id: 'tg_review', _creationTime: 0, name: 'review', color: 'oklch(70% .14 25)', order: 4 },
];

export const TODAY = '2026-11-04';
export const dayKey = (offset: number): string => new Date(Date.UTC(2026, 10, 4 + offset)).toISOString().slice(0, 10);

let num = 100;
function task(t: Partial<Task> & Pick<Task, 'title' | 'status'>): Task {
  num++;
  return { _id: 't_' + num, _creationTime: 0, num, notes: '', priority: 0, tags: [], length: 60, link: '', checklist: [], createdAt: ago(6 * DAY), updatedAt: ago(2 * HOUR), rank: num, ...t };
}
const owner = (name: string) => ({ id: 'u_' + name.split(' ')[0]!.toLowerCase(), name, avatar: face(name.split(' ')[0]!) });

const tasks: Task[] = [
  task({ title: 'Storyboard the Orbit launch film', status: 'done', priority: 2, tags: ['motion', 'video'], project: 'p_orbit', completedAt: ago(DAY), checklist: [{ text: 'Thumbnails', done: true }, { text: '9-frame board', done: true }] }),
  task({ title: 'Animate the orb reveal (shot 3)', status: 'progress', priority: 1, tags: ['motion'], project: 'p_orbit', length: 120, owner: owner('Theo Park'), checklist: [{ text: 'Blocking pass', done: true }, { text: 'Easing polish', done: false, status: 'progress' }, { text: 'Glow trail', done: false, owner: owner('Theo Park') }] }),
  task({ title: 'Cut the 30s launch video', status: 'progress', priority: 2, tags: ['video'], project: 'p_orbit', length: 180, owner: owner('Lena Voss'), checklist: [{ text: 'Assemble selects', done: true }, { text: 'Temp score at 92 BPM', done: true, owner: owner('Ines Calloway') }, { text: 'Lock picture with Lena', done: false, owner: owner('Lena Voss') }, { text: 'Captions and end card', done: false }] }),
  task({ title: 'Score: 92 BPM synth bed', status: 'review', priority: 2, tags: ['audio'], project: 'p_sound', owner: owner('Ines Calloway'), day: dayKey(0) }),
  task({ title: 'Review notes: hero animation v4', status: 'review', priority: 1, tags: ['review', 'motion'], project: 'p_orbit', due: dayKey(0), checklist: [{ text: 'Hold the end card 12 frames', done: true }, { text: 'Drop the second sparkle', done: false, owner: owner('Theo Park') }] }),
  task({ title: 'Export app-icon set @1x / @2x / @3x', status: 'todo', priority: 3, tags: ['images'], project: 'p_brand', length: 45 }),
  task({ title: 'Sticker pack v3: 12 shapes', status: 'todo', priority: 3, tags: ['images'], project: 'p_brand', day: dayKey(1), checklist: [{ text: 'Sketch', done: true }, { text: 'Ink', done: false }, { text: 'Colour', done: false }] }),
  task({ title: 'UI tap & toggle SFX set', status: 'todo', priority: 2, tags: ['audio'], project: 'p_sound', length: 90 }),
  task({ title: '6s social loop from the reveal', status: 'blocked', priority: 2, tags: ['motion', 'video'], project: 'p_orbit' }),
  task({ title: 'Onboarding micro-animations', status: 'backlog', priority: 4, tags: ['motion'], project: 'p_brand' }),
  task({ title: 'Launch thumbnail A/B set', status: 'backlog', priority: 0, tags: ['images'], project: 'p_orbit' }),
  task({ title: 'Mix whoosh for the reveal', status: 'done', priority: 3, tags: ['audio'], project: 'p_sound', completedAt: ago(2 * DAY) }),
];

const session = (id: string, d: string, start: number, end: number, title: string, tag?: string): Session => ({ _id: id, _creationTime: 0, day: d, start, end, title, ...(tag ? { tag } : {}) });
const sessions: Session[] = [
  session('s1', dayKey(-2), 9 * 60 + 30, 11 * 60, 'Storyboard the Orbit launch film', 'motion'),
  session('s2', dayKey(-1), 13 * 60, 15 * 60, 'Mix whoosh for the reveal', 'audio'),
  session('s3', dayKey(0), 9 * 60, 11 * 60, 'Animate the orb reveal (shot 3)', 'motion'),
  session('s4', dayKey(0), 14 * 60, 15 * 60 + 30, 'Review notes: hero animation v4', 'review'),
  session('s5', dayKey(1), 10 * 60, 13 * 60, 'Cut the 30s launch video', 'video'),
  session('s6', dayKey(1), 15 * 60, 15 * 60 + 45, 'Export app-icon set @1x / @2x / @3x', 'images'),
  session('s7', dayKey(2), 9 * 60 + 30, 11 * 60, 'UI tap & toggle SFX set', 'audio'),
];
tasks[0]!.sessionId = 's1';
tasks[1]!.sessionId = 's3';
tasks[2]!.sessionId = 's5';
tasks[4]!.sessionId = 's4';
tasks[5]!.sessionId = 's6';
tasks[7]!.sessionId = 's7';
tasks[11]!.sessionId = 's2';

// ?stress=<overdue>,<open> (default 12,128) gives the sidebar long project names and a Tasks row with an overdue count,
// for checking that no row wraps or clips at any width (scripts/sidebar-sweep.cjs).
const stress = new URLSearchParams(globalThis.location?.search).get('stress');
if (stress !== null) {
  const [over = 12, open = 128] = stress ? stress.split(',').map(Number) : [];
  projects[0]!.name = 'Orbit launch film, press kit and the spring campaign';
  projects[1]!.name = 'Brandrefreshwithoutanyspacesatall';
  for (let i = 0; i < over; i++) tasks.push(task({ title: 'Overdue sample ' + i, status: 'todo', project: 'p_sound', day: dayKey(-3) }));
  const already = tasks.filter((t) => ['todo', 'progress', 'review', 'blocked'].includes(t.status)).length;
  for (let i = already; i < open; i++) tasks.push(task({ title: 'Open sample ' + i, status: 'todo', project: 'p_brand' }));
}

export const snapshot: Snapshot = { tasks, sessions, tags, projects, nextNum: num + 1 };

/* ---------- integrations ---------- */

const connections: Connection[] = [
  { _id: 'cn_canvas', provider: CANVAS, label: 'Studio Lumen', status: 'active', lastSyncAt: ago(MIN) },
  { _id: 'cn_slack', provider: 'slack', label: 'studio-lumen', status: 'active', lastSyncAt: ago(MIN) },
  { _id: 'cn_google', provider: 'google', label: 'mara@studiolumen.example', status: 'active', lastSyncAt: ago(MIN), canEdit: true },
  { _id: 'cn_asana', provider: 'asana', label: 'Studio Lumen', status: 'active', lastSyncAt: ago(MIN) },
];
const calendars: Calendar[] = [
  { _id: 'cal_work', connectionId: 'cn_google', calendarId: 'work', name: 'Studio', color: '#449DF0', enabled: true, primary: true, writable: true },
  { _id: 'cal_launch', connectionId: 'cn_google', calendarId: 'launch', name: 'Orbit launch', color: '#8F6CE0', enabled: true, primary: false },
];
export const integrations: IntegrationsList = {
  providers: (['google', 'asana', 'slack', CANVAS] as const).map((provider) => ({ provider, configured: true })),
  connections,
  calendars,
};
/** The studio's Slack channels the # picker lists, A to Z as Slack's list comes. */
export const slackChannels: ChannelList = {
  channels: [
    { id: 'C1', name: 'brand-refresh' },
    { id: 'C2', name: 'design-crit' },
    { id: 'G3', name: 'exec-room', private: true },
    { id: 'C4', name: 'general' },
    { id: 'C5', name: 'mar-comms' },
    { id: 'C6', name: 'marketing' },
    { id: 'G7', name: 'marketing-leads', private: true },
    { id: 'C8', name: 'marketing-ops' },
    { id: 'C9', name: 'orbit-launch' },
    { id: 'C10', name: 'random' },
    { id: 'G11', name: 'sound-kit', private: true },
    { id: 'C12', name: 'summer-campaign' },
  ],
};

const at = (d: string, h: number, m = 0) => {
  const [y, mo, dd] = d.split('-').map(Number);
  return new Date(y!, mo! - 1, dd!, h, m).getTime();
};
const ev = (id: string, d: string, h1: number, m1: number, h2: number, m2: number, title: string, cal: Calendar = calendars[0]!, extra: Partial<ExternalEvent> = {}): ExternalEvent => ({
  _id: id, title, start: at(d, h1, m1), end: at(d, h2, m2), allDay: false, day: d, endDay: d, color: cal.color, account: 'mara@studiolumen.example', calendarName: cal.name, calendar: cal._id, editable: true, ...extra,
});
export const events: ExternalEvent[] = [
  ev('e1', dayKey(-2), 12, 0, 13, 0, 'Motion crit', calendars[0], { meetUrl: 'https://meet.example/motion-crit' }),
  ev('e2', dayKey(-1), 10, 0, 10, 30, 'Sound check-in with Ines'),
  ev('e3', dayKey(0), 11, 30, 12, 15, 'Orbit launch sync', calendars[1], { meetUrl: 'https://meet.example/orbit' }),
  ev('e4', dayKey(0), 16, 0, 16, 30, 'Review: hero animation v4'),
  ev('e5', dayKey(1), 13, 30, 14, 30, 'Lunch with Dev'),
  ev('e6', dayKey(2), 12, 0, 13, 0, 'Icon set handoff', calendars[1]),
  ev('e7', dayKey(3), 10, 0, 11, 0, 'Launch video lock', calendars[1]),
  { ...ev('e8', dayKey(3), 0, 0, 0, 0, 'Orbit launch day', calendars[1]), allDay: true },
];

/* ---------- agent chats (Agents) and the Inbox ---------- */

type Outputs = NonNullable<InboxItem[typeof CANVAS]>['outputs'];
function canvasTurn(id: string, canvasId: string, chatId: string, title: string, minsAgo: number, kind: InboxItem['kind'], body: string, extra: Partial<InboxItem> = {}, outputs: Outputs = []): InboxItem {
  return {
    _id: id, provider: CANVAS, connectionId: 'cn_canvas', externalId: id, kind, title, body, author: CANVAS_NAME, context: title,
    url: 'https://agent.example/canvas/' + canvasId + '/chat/' + chatId, createdAt: ago(minsAgo * MIN), read: true, archived: false, ...extra,
    [CANVAS]: { eventId: 'ev_' + id, canvasId, chatId, turnId: 'tr_' + id, outputs, startedAt: ago((minsAgo + 4) * MIN), start: { requestId: 'rq_' + id }, ...(extra[CANVAS] ?? {}) },
  };
}
const you = (text: string, minsAgo: number) => ({ author: 'You', text, createdAt: ago(minsAgo * MIN), mine: true });

export const canvasItems: InboxItem[] = [
  canvasTurn('a1', 'cv_orbit', 'ch_film', 'Orbit launch film', 52, 'ready', 'Here is the storyboard: 9 frames at 24 fps, with the orb reveal on beat 3.', { comments: [you('Rough storyboard from the moodboard, please. Keep the reveal on beat 3.', 58)] }, [{ fileId: 'f_board', kind: 'image', name: 'orbit-storyboard-v2.png', width: 1600, height: 1000 }]),
  canvasTurn('a2', 'cv_orbit', 'ch_film', 'Orbit launch film', 6, 'ready', 'Key art, the launch cut and a score pass are ready.\n\n- **Key art:** 1600×1000, the orb on brand pink.\n- **Launch cut:** 1080p, captions off.\n- **Score:** 92 BPM synth bed with the whoosh on the reveal.', { read: false, comments: [you('Now the hero still, the launch cut and a first score pass.', 14)] }, [
    { fileId: 'f_keyart', kind: 'image', name: 'orbit-keyart.png', width: 1600, height: 1000 },
    { fileId: 'f_cut', kind: 'video', name: 'orbit-launch-cut.mp4', width: 1280, height: 720, durationSeconds: 6 },
    { fileId: 'f_score', kind: 'audio', name: 'orbit-score-v1.m4a', durationSeconds: 24 },
  ]),
  canvasTurn('a3', 'cv_sticker', 'ch_sticker', 'Sticker pack v3', 2, 'working', '', { comments: [you('Ink the 12 shapes from the sketch sheet: flat colours, 4px outline.', 3)] }),
  canvasTurn('a4', 'cv_sfx', 'ch_sfx', 'UI tap & toggle SFX', 25, 'question', 'Which tap should the toggle use?', { read: false, [CANVAS]: { eventId: 'ev_a4', canvasId: 'cv_sfx', chatId: 'ch_sfx', turnId: 'tr_a4', outputs: [], start: { requestId: 'rq_a4' }, question: { itemId: 'q1', questions: [{ id: 'q1', header: 'Toggle sound', question: 'Which tap should the toggle use?', options: [{ label: 'Soft click', description: 'Felt, 40 ms' }, { label: 'Glass tick', description: 'Bright, 25 ms' }, { label: 'Wood knock', description: 'Warm, 60 ms' }] }] } } }),
  canvasTurn('a5', 'cv_icons', 'ch_icons', 'App-icon set', 3 * 60, 'ready', 'Exported 18 icons at @1x, @2x and @3x, in a zip and as a contact sheet.', {}, [{ fileId: 'f_icons', kind: 'image', name: 'app-icons-contact-sheet.png', width: 1600, height: 1000 }]),
  canvasTurn('a6', 'cv_onboard', 'ch_onboard', 'Onboarding micro-animations', 26 * 60, 'ready', 'Three spring presets for the onboarding cards: gentle, snappy and bouncy.'),
  canvasTurn('a7', 'cv_loop', 'ch_loop', 'Lo-fi loop: night drive', 2 * 24 * 60, 'ready', 'An 8-bar lo-fi loop at 78 BPM, with vinyl crackle on its own stem.'),
];

function item(provider: 'slack' | 'asana', id: string, minsAgo: number, author: string, context: string, title: string, body: string, extra: Partial<InboxItem> = {}): InboxItem {
  return {
    _id: id, provider, connectionId: provider === 'slack' ? 'cn_slack' : 'cn_asana', externalId: id, kind: provider === 'slack' ? 'mention' : 'assigned', title, body, author,
    authorAvatar: face(author.split(' ')[0]!), context, url: 'https://' + provider + '.example/' + id, createdAt: ago(minsAgo * MIN), read: false, archived: false, ...extra,
  };
}

export const inboxItems: InboxItem[] = [
  item('slack', 'i1', 4, 'Theo Park', '#orbit-launch', 'Theo Park in #orbit-launch', '@Mara shot 3 is rendering now. The glow trail feels a frame late on the reveal; can you look before the 4pm review?', { images: [{ url: media('orbit-keyart.png'), width: 1600, height: 1000 }] }),
  item('slack', 'i2', 18, 'Ines Calloway', 'Direct message', 'Ines Calloway', `Score v1 is in ${CANVAS_NAME}. I kept the bed at 92 BPM and pulled the whoosh down 2 dB so the reveal doesn’t clip.`, { kind: 'dm' }),
  item('asana', 'i3', 41, 'Dev Okafor', 'Brand refresh', 'Export app-icon set @1x / @2x / @3x', 'Assigned to you, due Thursday. Contact sheet first, then the zip for the store listing.', { due: dayKey(1), section: 'Ready for design' }),
  item('slack', 'i4', 75, 'Lena Voss', '#design-review', 'Lena Voss in #design-review', 'Review notes for hero v4: the ease-out on the orb is great. Hold the end card 12 frames longer and drop the second sparkle.', { kind: 'thread', read: true }),
  item('asana', 'i5', 3 * 60, 'Dev Okafor', 'Orbit launch', 'Launch thumbnail A/B set', 'Dev commented: “Two options are plenty: one with the orb, one type-only.”', { kind: 'comment', read: true }),
  item('slack', 'i6', 5 * 60, 'Sol Mendez', '#sound', 'Sol Mendez in #sound', 'Uploaded 24 tap and toggle candidates to the SFX folder. Favourites are starred.', { read: true }),
  item('slack', 'i7', 26 * 60, 'Theo Park', '#orbit-launch', 'Theo Park in #orbit-launch', 'Storyboard v2 is signed off. Moving to animation.', { read: true }),
];

const msg = (ts: string, author: string, text: string): ThreadMessage => ({ ts, author, authorAvatar: face(author.split(' ')[0]!), text, files: 0 });
export const threads: Record<string, ThreadMessage[]> = {
  i1: [msg('1730740000.000100', 'Theo Park', 'Shot 3 blocking is done; rendering the glow pass next.'), msg('1730741000.000200', 'Theo Park', '@Mara shot 3 is rendering now. The glow trail feels a frame late on the reveal; can you look before the 4pm review?')],
  i2: [msg('1730740500.000100', 'Ines Calloway', `Score v1 is in ${CANVAS_NAME}. I kept the bed at 92 BPM and pulled the whoosh down 2 dB so the reveal doesn’t clip.`)],
  i4: [msg('1730736000.000100', 'Lena Voss', 'Review notes for hero v4: the ease-out on the orb is great. Hold the end card 12 frames longer and drop the second sparkle.'), msg('1730736600.000100', 'Theo Park', 'On it, new render after lunch.')],
};

/* ---------- Captains ---------- */

export const captains: Captain[] = [
  { id: 'cap_halcyon', name: 'Halcyon', color: '#AE69B1', avatar: { emoji: '🎬' }, status: 'waiting', needsYou: true, crewNeedsYou: 0, crewCount: 4, unread: true, lastActivityAt: ago(3 * MIN) },
  { id: 'cap_bramble', name: 'Bramble', color: '#5AAB6B', avatar: { emoji: '🎧' }, status: 'working', needsYou: false, crewNeedsYou: 0, crewCount: 2, unread: false, lastActivityAt: ago(9 * MIN) },
  { id: 'cap_juniper', name: 'Juniper', color: '#4471D0', avatar: { emoji: '🚀' }, status: 'idle', needsYou: false, crewNeedsYou: 1, crewCount: 3, unread: false, lastActivityAt: ago(48 * MIN) },
  { id: 'cap_quill', name: 'Quill', color: '#E0A033', avatar: { emoji: '✏️' }, status: 'idle', needsYou: false, crewNeedsYou: 0, crewCount: 1, unread: false, lastActivityAt: ago(2 * DAY), cleared: true },
];

const halcyonMessages: CaptainMessage[] = [
  { id: 'm1', mine: true, at: ago(95 * MIN), text: 'Kicking off the Orbit launch film. Moodboard attached: we need a launch cut and a 6s loop for socials, on the brand pink.', files: [{ name: 'orbit-moodboard.png', mediaType: 'image/png', fileId: 'cf_mood' }] },
  { id: 'm2', mine: false, at: ago(80 * MIN), from: 'Storyboard pass → Halcyon', sender: { name: 'Storyboard pass', color: '#E0A033' }, text: 'Storyboard v2 is up: 9 frames, and the orb reveal lands on beat 3.' },
  { id: 'm3', mine: false, at: ago(78 * MIN), from: 'Animatic → Halcyon', sender: { name: 'Animatic', color: '#4471D0' }, text: 'Animatic rendered at 24 fps.' },
  { id: 'm4', mine: false, at: ago(62 * MIN), text: 'The storyboard and the first animatic are in. The reveal reads well at full speed, and the key art is below so you can check colour before the cut goes further.', files: [{ name: 'orbit-animatic.mp4', mediaType: 'video/mp4', fileId: 'cf_cut' }, { name: 'orbit-keyart.png', mediaType: 'image/png', fileId: 'cf_keyart' }] },
  { id: 'm5', mine: true, at: ago(40 * MIN), text: 'Love the reveal. Can Bramble score it? Something warm, around 92 BPM.' },
  { id: 'm6', mine: false, at: ago(3 * MIN), text: 'Bramble sent the first score pass: a 92 BPM synth bed with the whoosh on the reveal.\n\nLena’s review notes are folded in:\n- Hold the end card 12 frames longer.\n- Drop the second sparkle.\n\nOne call for you: which end-card line do we lock, **“Plan in orbit”** or **“Everything, in orbit”**?', files: [{ name: 'orbit-score-v1.m4a', mediaType: 'audio/mp4', fileId: 'cf_score' }] },
];

export const captainViews: Record<string, CaptainView> = {
  cap_halcyon: { captain: captains[0]!, needs: ['Pick the end-card line: “Plan in orbit” or “Everything, in orbit”'], crew: [], waitingOn: [{ id: 'th_loop', title: 'Orbit: 6s social loop' }], messages: halcyonMessages, before: null },
  cap_bramble: { captain: captains[1]!, needs: [], crew: [], waitingOn: [{ id: 'th_sfx', title: 'UI tap & toggle SFX' }], messages: [{ id: 'b1', mine: true, at: ago(30 * MIN), text: 'Score the Orbit film at 92 BPM, warm synths.' }, { id: 'b2', mine: false, at: ago(9 * MIN), text: 'Score v1 is with Halcyon. Starting the SFX set now.' }], before: null },
  cap_juniper: { captain: captains[2]!, needs: [], crew: [{ id: 'th_thumb', title: 'Launch thumbnail A/B set' }], messages: [{ id: 'j1', mine: false, at: ago(48 * MIN), text: 'The launch checklist is drafted; one crew thread needs your pick on thumbnails.' }], before: null },
  cap_quill: { captain: captains[3]!, needs: [], crew: [], messages: [{ id: 'q1', mine: false, at: ago(2 * DAY), text: 'Release notes for the icon refresh are done.' }], before: null },
};

/** The Captains' crew threads in flight, for the In flight panel. */
export const flight: FlightThread[] = [
  { id: 'th_loop', captainId: 'cap_halcyon', title: 'Orbit: 6s social loop', status: 'working', at: ago(2 * MIN), summary: 'Cutting a seamless 6-second loop from the launch film for socials, on the brand pink' },
  { id: 'th_endcard', captainId: 'cap_halcyon', title: 'Orbit: end-card typography', status: 'waiting', at: ago(21 * MIN), reason: 'Waiting for the end-card renders', summary: 'Setting both end-card lines in the brand face so you can pick one' },
  { id: 'th_sfx', captainId: 'cap_bramble', title: 'UI tap & toggle SFX', status: 'working', at: ago(4 * MIN), summary: 'Designing soft tap and toggle sounds for the app, matched to the 92 BPM score' },
  { id: 'th_press', captainId: 'cap_juniper', title: 'Launch checklist: press kit', status: 'working', at: ago(7 * MIN), summary: 'Gathering the key art, logos and a one-page fact sheet into the press kit' },
  { id: 'th_shots', captainId: 'cap_juniper', title: 'App Store screenshots', status: 'waiting', at: ago(35 * MIN), reason: 'Waiting on the final key art', summary: 'Framing six App Store screenshots and waiting on the final key art' },
];

/** Captain files and agent outputs, by file id. */
export const files: Record<string, { url: string; poster?: string }> = {
  cf_mood: { url: media('orbit-moodboard.png') },
  cf_keyart: { url: media('orbit-keyart.png') },
  cf_cut: { url: media('orbit-launch.mp4'), poster: media('orbit-keyart.png') },
  cf_score: { url: media('orbit-score-v1.m4a') },
  f_board: { url: media('orbit-storyboard.png') },
  f_keyart: { url: media('orbit-keyart.png') },
  f_cut: { url: media('orbit-launch.mp4'), poster: media('orbit-keyart.png') },
  f_score: { url: media('orbit-score-v1.m4a') },
  f_icons: { url: media('app-icons.png') },
};

/** The score's waveform peaks (0..1): a soft intro, a swell at the reveal and a tail. */
export const peaks: number[] = Array.from({ length: 64 }, (_, i) => {
  const x = i / 63;
  const env = Math.min(1, x * 4) * (x > 0.85 ? (1 - x) / 0.15 : 1);
  const swell = Math.exp(-((x - 0.42) ** 2) / 0.006) * 0.35;
  return Math.max(0.08, Math.min(1, (0.45 + 0.2 * Math.sin(i * 1.7) + 0.12 * Math.sin(i * 0.53)) * env + swell));
});
