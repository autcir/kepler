import { describe, expect, it } from 'vitest';
import type { SourceLink } from './agent';
import { choiceButtons, footerSources, namedRefs, namesTask, replyRuns, replyTasks, shortTitle, suggestionButtons, taskMentions, tidyReply } from './agentReply';
import { CANVAS, CANVAS_NAME } from './canvasAgent';

const task = (id: string, label: string): SourceLink => ({ kind: 'task', id, label });
const url = (id: string, label: string): SourceLink => ({ kind: 'url', id, label });

const sources: SourceLink[] = [
  task('t27', 'YJ-27 Orbit launch'),
  task('t41', 'YJ-41 Orbit lockup'),
  url('https://github.com/lumen/engine/blob/main/skills/canvas/SKILL.md', CANVAS),
  { kind: 'item', id: 'i1', label: `Theo Park: Orbit kit + ${CANVAS_NAME}` },
  { kind: 'project', id: 'p1', label: 'Firecrawl' },
];

describe('task mentions in a reply', () => {
  it('turns a cited task into a pill that carries the id and title, and opens that task', () => {
    const tasks = taskMentions(sources);
    const runs = replyRuns('Moved YJ-27 to Friday, and left YJ-41 for the lockup.', tasks);
    const pills = runs.filter((r) => r.kind === 'task');
    expect(pills).toEqual([
      { kind: 'task', task: { id: 't27', num: 27, label: 'YJ-27', title: 'Orbit launch' } },
      { kind: 'task', task: { id: 't41', num: 41, label: 'YJ-41', title: 'Orbit lockup' } },
    ]);
    // The pill's id is what the panel and the sheet pass to revealTask / the task route.
    expect(pills.map((p) => (p.kind === 'task' ? p.task.id : ''))).toEqual(['t27', 't41']);
    expect(runs.filter((r) => r.kind === 'text').map((r) => (r.kind === 'text' ? r.text : ''))).toEqual(['Moved ', ' to Friday, and left ', ' for the lockup.']);
  });

  it('does not pill a task the answer never cited, so a stray id opens nothing', () => {
    const runs = replyRuns('See YJ-99, not YJ-27.', taskMentions(sources));
    expect(runs.filter((r) => r.kind === 'task')).toHaveLength(1);
    expect(runs[0]).toEqual({ kind: 'text', text: 'See YJ-99, not ' });
  });

  it('keeps only doc links under the reply: no task list, and no bare project or Inbox name', () => {
    expect(footerSources(sources).map((s) => s.kind)).toEqual(['url']);
    expect(footerSources(sources).map((s) => s.label)).toEqual([CANVAS]);
  });

  it('shows nothing under a reply that cited only a project, as the grey "Firecrawl" one did', () => {
    expect(footerSources([{ kind: 'project', id: 'p1', label: 'Firecrawl' }])).toEqual([]);
  });
});

describe('suggestion buttons', () => {
  it('keeps the first 3 when the model returns more, as short titles', () => {
    expect(suggestionButtons(['Draft a reply', 'Make a task', `Ask ${CANVAS_NAME}`, 'Ask a Capy thread', '  ', 'Make a task'])).toEqual([
      'Draft a reply',
      'Make a task',
      `Ask ${CANVAS_NAME}`,
    ]);
  });

  it('shows nothing when the agent suggested no next step', () => {
    expect(suggestionButtons(undefined)).toEqual([]);
    expect(suggestionButtons(['  ', ''])).toEqual([]);
  });
});

describe('tasks named in words', () => {
  const tasks = taskMentions([task('t104', 'YJ-104 Holiday comets visual'), task('t105', 'YJ-105 Lumen winter sale + gift finder launch: visual')]);

  it('names a button\'s task by its title, cut at a word, and still sends the id to the agent', () => {
    expect(choiceButtons(['Open YJ-104', 'Break YJ-105 into subtasks'], tasks)).toEqual([
      { send: 'Open YJ-104', label: 'Open Holiday comets visual', hint: 'YJ-104 Holiday comets visual' },
      { send: 'Break YJ-105 into subtasks', label: 'Break Lumen winter sale + gift… into subtasks', hint: 'YJ-105 Lumen winter sale + gift finder launch: visual' },
    ]);
  });

  it('leaves a button alone when it names no task, or one the answer never cited', () => {
    expect(choiceButtons(['Draft a reply', 'Open YJ-99'], tasks)).toEqual([{ send: 'Draft a reply', label: 'Draft a reply' }, { send: 'Open YJ-99', label: 'Open YJ-99' }]);
  });

  it('cuts a long title at a word and keeps a short one whole', () => {
    expect(shortTitle('Holiday comets visual')).toBe('Holiday comets visual');
    expect(shortTitle('Lumen winter sale + gift finder launch: visual')).toBe('Lumen winter sale + gift…');
    expect(shortTitle('Supercalifragilisticexpialidocious-launch-visual')).toBe('Supercalifragilisticexpiali…');
  });

  it('collects every task a reply and its buttons name, once each, so the server can cite them all', () => {
    expect(namedRefs('YJ-105 on Tue; its visual is yj-104. Then YJ-105 again.', ['Open YJ-104', 'Schedule YJ-109 at a time'])).toEqual(['YJ-105', 'YJ-104', 'YJ-109']);
    expect(namedRefs('Nothing to name.')).toEqual([]);
  });
});

describe('a reply as the apps draw it', () => {
  const known = [{ _id: 't104', num: 104, title: 'Holiday comets visual' }, { _id: 't7', num: 7, title: 'Unrelated' }];
  const cited = [task('t105', 'YJ-105 Lumen winter sale + gift finder launch: visual'), task('t109', 'YJ-109 Launch: Live comet tracking for holiday nights')];

  it('names a task the reply or a button mentions but never cited, when it is one of yours', () => {
    const tasks = replyTasks(cited, 'Its visual is YJ-104.', ['Open YJ-104', 'Open YJ-99'], known);
    expect(tasks.map((t) => [t.id, t.label, t.title])).toEqual([
      ['t105', 'YJ-105', 'Lumen winter sale + gift finder launch: visual'],
      ['t109', 'YJ-109', 'Launch: Live comet tracking for holiday nights'],
      ['t104', 'YJ-104', 'Holiday comets visual'],
    ]);
    expect(choiceButtons(['Open YJ-104'], tasks)[0].label).toBe('Open Holiday comets visual');
  });

  it('unbolds a task id so it draws as its chip, and keeps the words around it, since the chip is the id alone', () => {
    const tasks = taskMentions(cited);
    expect(tidyReply('Next: **YJ-105** Lumen winter sale visual, 9:00 session.', tasks)).toBe('Next: YJ-105 Lumen winter sale visual, 9:00 session.');
    expect(tidyReply('Next: YJ-105 Lumen winter sale visual.\n<invoke name="getTask">\n<parameter name="task">YJ-105</parameter>\n</invoke>', tasks)).toBe('Next: YJ-105 Lumen winter sale visual.');
    expect(tidyReply('Match: YJ-105 (Lumen winter sale + gift finder launch: visual), booked at 9:00.', tasks)).toBe('Match: YJ-105 (Lumen winter sale + gift finder launch: visual), booked at 9:00.');
  });

  it('leaves other words, other tasks and a paraphrase alone', () => {
    const tasks = taskMentions(cited);
    expect(tidyReply('YJ-109 is the comet launch; **Tue** at 12:00. See **YJ-99**.', tasks)).toBe('YJ-109 is the comet launch; **Tue** at 12:00. See YJ-99.');
  });
});

/** An over-tagged reply as the model wrote it on Nov 25, over fictional tasks with the same codes and titles. */
const TITLES: [number, string][] = [
  [104, 'Comet Tracking Visual'],
  [105, 'Lumen winter sale + gift finder launch: visual'],
  [106, 'Orbit Field Notes (ORB-notes) launch visual'],
  [107, 'Studio program ($5k) launch visual'],
  [108, 'Lumen Local sketch launch visual'],
  [109, 'Launch: Live comet tracking for holiday nights'],
  [111, 'Launch: Orbit Field Notes (ORB-notes)'],
  [112, 'Launch: Studio program ($5k)'],
  [113, 'Launch: Lumen Local sketch'],
];
const overTagged = [
  'Next most important is YJ-107, the Studio program visual, due **Fri Nov 27**. It\'s the soonest visual still open, and nothing is in progress ahead of it.',
  '',
  'After that the visuals line up by launch date:',
  '',
  '- YJ-107 **Fri Nov 27**, Todo. Its launch is YJ-112 on **Mon Nov 30**.',
  '- YJ-106 **Mon Nov 30**, Todo. Its launch is YJ-111 on **Tue Dec 1**.',
  '- YJ-108 **Tue Dec 1**, Todo. Its launch is YJ-113 on **Wed Dec 2**.',
  '',
  'YJ-109 (comet tracking) is still open and overdue from yesterday, and its visual YJ-104 isn\'t in your open list, so it looks done. Tell me whether it went out and I can close it.',
  '',
  'I can also clean up the launch tasks. YJ-105 is still In Progress even though you said the winter sale is done, and YJ-109 to YJ-113 are launch tasks you said should be calendar items.',
].join('\n');

describe('each task chipped once', () => {
  const tasks = taskMentions(TITLES.map(([n, t]) => task(`t${n}`, `YJ-${n} ${t}`)));
  const drawn = (text: string) => tidyReply(text, tasks).split('\n').flatMap((line) => replyRuns(line, tasks)).filter((r) => r.kind !== 'text').map((r) => `${r.kind === 'task' ? 'chip' : 'link'} ${r.task.label}`);

  it('chips a task at its first mention and draws every later one as a quiet link that still opens it', () => {
    expect(drawn(overTagged)).toEqual([
      'chip YJ-107',
      'link YJ-107', 'chip YJ-112',
      'chip YJ-106', 'chip YJ-111',
      'chip YJ-108', 'chip YJ-113',
      'chip YJ-109', 'chip YJ-104',
      'chip YJ-105', 'link YJ-109', 'link YJ-113',
    ]);
    const runs = replyRuns(tidyReply('Moved YJ-107 to Friday; YJ-107 launches Monday.', tasks), tasks);
    expect(runs).toEqual([
      { kind: 'text', text: 'Moved ' },
      { kind: 'task', task: tasks[3] },
      { kind: 'text', text: ' to Friday; ' },
      { kind: 'ref', task: tasks[3] },
      { kind: 'text', text: ' launches Monday.' },
    ]);
    expect(tasks[3].id).toBe('t107');
  });

  it('draws no chip in a list line that already names the task in words, and that counts as its mention', () => {
    const text = ['- Studio program visual YJ-107, due **Fri Nov 27**. Launches with YJ-109.', '- Orbit Field Notes visual, **Mon Nov 30**: YJ-106', '  then the comet visual YJ-104.', '', 'Start with YJ-107 and YJ-106.'].join('\n');
    expect(drawn(text)).toEqual(['link YJ-107', 'chip YJ-109', 'link YJ-106', 'chip YJ-104', 'link YJ-107', 'link YJ-106']);
  });

  it('still chips a task in a sentence that names it, outside a list', () => {
    expect(drawn('Next is the Studio program visual YJ-107, due **Fri Nov 27**.')).toEqual(['chip YJ-107']);
  });

  it('reads a list line as naming a task by two of its title words in a row, or a one-word title whole', () => {
    expect(namesTask('- Studio program visual, **Fri**', 'Studio program ($5k) launch visual')).toBe(true);
    expect(namesTask('- YJ-107 **Fri Nov 27**, Todo. Its launch is YJ-112 on **Mon Nov 30**.', 'Launch: Studio program ($5k)')).toBe(false);
    expect(namesTask('- the **Studio** one', 'Studio program ($5k) launch visual')).toBe(false);
    expect(namesTask('- Onboarding, Tue', 'Onboarding')).toBe(true);
    expect(namesTask('- YJ-12 on Tue', '12')).toBe(false);
  });

  it('never chips or links a task the answer did not cite, however often it is named', () => {
    expect(tidyReply('YJ-99 and YJ-99.', tasks)).toBe('YJ-99 and YJ-99.');
    expect(drawn('YJ-99 and YJ-99.')).toEqual([]);
  });

  it('cites a quiet mention once with the server, the same as a chip', () => {
    expect(namedRefs(overTagged)).toEqual(['YJ-107', 'YJ-112', 'YJ-106', 'YJ-111', 'YJ-108', 'YJ-113', 'YJ-109', 'YJ-104', 'YJ-105']);
  });
});
