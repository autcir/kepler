import { describe, expect, it } from 'vitest';
import { dueWakeups, findAnnouncedTimes, unwatchedAnnouncements, unwatchedSteps, wakeupsForMessage, type Wakeup } from './wakeups';

// 5/12 at 22:00 local time.
const NOW = new Date(2026, 11, 5, 22, 0, 0).getTime();
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m, 0).getTime();

describe('G-SVEGLIA: every announced time gets its own wakeup', () => {
  it('finds the 4/12 announcement: a round at 03:30, which means tomorrow when it is 22:00', () => {
    expect(findAnnouncedTimes('Parte il giro alle 03:30, poi ti scrivo.', NOW)).toEqual([{ raw: 'alle 03:30', atMs: at(6, 3, 30) }]);
  });

  it('finds clock times written in the other usual ways, and delays', () => {
    expect(findAnnouncedTimes('entro le 23', NOW)[0].atMs).toBe(at(5, 23));
    expect(findAnnouncedTimes('verso le 6.15', NOW)[0].atMs).toBe(at(6, 6, 15));
    expect(findAnnouncedTimes('domani alle 16:00', NOW)[0].atMs).toBe(at(6, 16));
    expect(findAnnouncedTimes('ti scrivo tra 20 minuti', NOW)[0].atMs).toBe(NOW + 20 * 60_000);
    expect(findAnnouncedTimes('fra 2 ore', NOW)[0].atMs).toBe(NOW + 120 * 60_000);
  });

  it('does not take amounts, percentages or impossible hours for a time', () => {
    expect(findAnnouncedTimes('per le 5 sessioni, alle 30%, alle 25:00, entro le 40 giri', NOW)).toEqual([]);
  });

  it('creates the missing wakeup, and none when one already covers the time', () => {
    let n = 0;
    const created = wakeupsForMessage('Il giro parte alle 03:30.', [], NOW, () => `w${++n}`);
    expect(created).toHaveLength(1);
    expect(created[0].at).toBe(new Date(at(6, 3, 30)).toISOString());
    expect(wakeupsForMessage('Il giro parte alle 03:30.', created, NOW, () => `w${++n}`)).toEqual([]);
    expect(unwatchedAnnouncements('alle 03:30', created, NOW)).toEqual([]);
    expect(unwatchedAnnouncements('alle 05:30', created, NOW)).toHaveLength(1);
  });

  it('raises a wakeup once its time has come and only once', () => {
    const wakeups: Wakeup[] = [
      { id: 'a', at: new Date(at(6, 3, 30)).toISOString(), note: 'x', createdAt: new Date(NOW).toISOString() },
      { id: 'b', at: new Date(at(6, 3, 30)).toISOString(), note: 'y', createdAt: new Date(NOW).toISOString(), firedAt: new Date(at(6, 3, 31)).toISOString() },
    ];
    expect(dueWakeups(wakeups, at(6, 3, 0))).toEqual([]);
    expect(dueWakeups(wakeups, at(6, 3, 31)).map((w) => w.id)).toEqual(['a']);
  });
});

describe('G-SVEGLIA: delegated work always has someone watching it', () => {
  it('flags a running step with no live pane and no run (said stopped, never stopped; round 19 for six hours)', () => {
    const steps = [{ id: 's1', title: 'Round', status: 'running' }, { id: 's2', title: 'Docs', status: 'running' }, { id: 's3', title: 'Done', status: 'completed' }];
    const sessions = [{ stepId: 's2', state: 'running' }, { stepId: 's1', state: 'stopped' }];
    expect(unwatchedSteps(steps, sessions).map((s) => s.id)).toEqual(['s1']);
  });

  it('accepts a step watched through an external run', () => {
    expect(unwatchedSteps([{ id: 's1', title: 'x', status: 'running', runId: 'run-1' }], [])).toEqual([]);
  });
});
