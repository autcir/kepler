import { describe, expect, it } from 'vitest';
import { decisionCards } from './ask';
import { cardNote, decidedBy, decidedWord, live, settleCards, shipCard, shipDecidedAt } from './cards';
import { shipDecision, shipsAll, typedApproval, type PullLanding, type ShipRow } from './ship';
import type { CaptainMessage } from './captains';

const ship = (o: object) => `<!-- yoji:ship ${JSON.stringify(o)} -->`;
const msg = (id: string, o: Partial<CaptainMessage>): CaptainMessage => ({ id, mine: false, text: '', at: 0, ...o });
const mine = (id: string, text: string, at = 0) => msg(id, { mine: true, text, at });
const inbox = { repo: 'lumen/site', number: 623, title: 'Inbox images load through a signed, expiring link', sha: '4b64513165', summary: 'Images in the Inbox load through a short-lived link.' };
const pin = { repo: 'lumen/site', number: 624, title: 'Hide the pin on pinned rows until hover', sha: '25a6f1b528', summary: 'A pinned row shows its pin only on hover.' };
const asked = (id: string, prs: object[], at = 1) => msg(id, { text: 'Ship or hold?', at, ...decisionCards(prs.map(ship).join('\n'), []) });
const landed = (row: ShipRow, pull: PullLanding): ShipRow => ({ ...row, pull });
const merged: PullLanding = { state: 'merged', base: 'main', commit: '9f3c2a1', at: Date.UTC(2026, 10, 25, 16, 10) };
const squashed: PullLanding = { state: 'landed', base: 'main', commit: '1648c01', at: Date.UTC(2026, 10, 25, 16, 12) };
const closed: PullLanding = { state: 'closed', base: 'main', at: Date.UTC(2026, 10, 25, 16, 16) };
const now = Date.UTC(2026, 10, 25, 18);

describe('a ship card follows its pull request on GitHub', () => {
  const [open] = asked('c', [inbox]).ships!;

  it('shows Shipped once GitHub says the pull request merged, with no buttons, whatever was said about it', () => {
    for (const row of [open!, { ...open!, state: 'approved' as const }, { ...open!, state: 'denied' as const }, { ...open!, state: 'answered' as const, said: 'rename it' }, { ...open!, state: 'closed' as const, by: 'Halcyon' }]) {
      const card = shipCard(landed(row, merged), []);
      expect([card.phase, live(card.phase), decidedWord(card), cardNote(card)]).toEqual(['shipped', false, 'Shipped', 'Merged into main']);
    }
    expect(decidedBy(shipCard(landed(open!, merged), []), merged.at, now)).toMatch(/^Merged into main as 9f3c2a1 · /);
  });

  it('shows Shipped when the squash is on main while GitHub still shows the pull request open', () => {
    const card = shipCard(landed(open!, squashed), [{ text: 'ship it on lumen/site#623', key: 'k', sent: false }]);
    expect([card.phase, decidedWord(card), cardNote(card)]).toEqual(['shipped', 'Shipped', 'On main as 1648c01']);
    expect(decidedBy(card, squashed.at, now)).toMatch(/^Landed on main as 1648c01 · /);
  });

  it('shows Closed when GitHub closed it without merging while it waited on you or was approved, and keeps your own answer otherwise', () => {
    for (const row of [open!, { ...open!, state: 'approved' as const }]) {
      const card = shipCard(landed(row, closed), []);
      expect([card.phase, live(card.phase), decidedWord(card), cardNote(card)]).toEqual(['dropped', false, 'Closed', 'Pull request closed without merging']);
    }
    expect(decidedBy(shipCard(landed(open!, closed), []), closed.at, now)).toMatch(/^Closed on GitHub without merging · /);
    expect(shipCard(landed({ ...open!, state: 'denied' }, closed), []).phase).toBe('denied');
  });

  it('leaves an older card the Captain asked again as Superseded, and the newer copy shows Shipped', () => {
    const chat = settleCards([asked('c1', [inbox], 1), asked('c2', [{ ...inbox, sha: 'aaaaaaa' }], 2)].map((m) => ({ ...m, ships: m.ships!.map((s) => landed(s, merged)) })));
    expect(chat.map((m) => shipCard(m.ships![0]!, []).phase)).toEqual(['replaced', 'shipped']);
  });

  it('times a shipped or closed card by when it landed or closed', () => {
    const chat = [asked('c', [inbox]), mine('y', 'ship it on lumen/site#623', 5)];
    expect(shipDecidedAt(chat, 0, landed(open!, squashed))).toBe(squashed.at);
    expect(shipDecidedAt(chat, 0, landed(open!, closed))).toBe(closed.at);
    expect(shipDecidedAt(chat, 0, { ...open!, state: 'approved' })).toBe(5);
  });

  it('takes a settled card out of the running for your words, so they go to the card that is still open', () => {
    const both = asked('c', [inbox, pin]);
    const chat = [{ ...both, ships: [landed(both.ships![0]!, merged), both.ships![1]!] }, mine('y', 'ship it', 2)];
    expect(settleCards(chat)[0]!.ships!.map((s) => shipCard(s, []).phase)).toEqual(['shipped', 'approved']);
  });
});

describe('approvals you type', () => {
  const states = (chat: CaptainMessage[]) => settleCards(chat).flatMap((m) => (m.ships ?? []).map((s) => [s.number, s.state]));

  it('reads a bare approval, and one that names its pull requests, and nothing else', () => {
    for (const t of ['ship it', 'Ship it!', 'approve', 'Approved.', 'ok, merge it', 'lgtm, ship it', 'yes ship it please']) expect(typedApproval(t)).toEqual({ refs: [] });
    expect(typedApproval('ship 623')).toEqual({ refs: [{ number: 623 }] });
    expect(typedApproval('ship it on #623')).toEqual({ refs: [{ number: 623 }] });
    expect(typedApproval('approve lumen/site#623 and #624')).toEqual({ refs: [{ repo: 'lumen/site', number: 623 }, { number: 624 }] });
    expect(typedApproval('ship https://github.com/lumen/site/pull/624/files')).toEqual({ refs: [{ repo: 'lumen/site', number: 624 }] });
    for (const t of ['ship it after the copy fix', 'approve, but rename it first', 'don’t ship it', 'should I approve?', 'Approve on yoji-chats-final-design', 'shipping is slow today', 'looks good']) expect(typedApproval(t)).toBeNull();
  });

  it('approves the one ship card you haven’t written since, and shows it Approved instead of offering buttons', () => {
    const [m] = settleCards([asked('c', [inbox]), mine('y', 'ship it', 2)]);
    const card = shipCard(m!.ships![0]!, []);
    expect([m!.ships![0]!.state, card.phase, live(card.phase), decidedWord(card)]).toEqual(['approved', 'approved', false, 'Approved']);
    expect(shipDecidedAt([asked('c', [inbox]), mine('y', 'ship it', 2)], 0, m!.ships![0]!)).toBe(2);
  });

  it('approves nothing on a bare approval when two cards are open, or after you wrote about something else', () => {
    expect(states([asked('c', [inbox, pin]), mine('y', 'ship it', 2)])).toEqual([[623, 'open'], [624, 'open']]);
    expect(states([asked('c', [inbox]), mine('y1', 'what changed?', 2), mine('y2', 'approve', 3)])).toEqual([[623, 'open']]);
  });

  it('approves exactly the cards an approval names by number, however many are open', () => {
    expect(states([asked('c', [inbox, pin]), mine('y', 'ship 624', 2)])).toEqual([[623, 'open'], [624, 'approved']]);
    expect(states([asked('c', [inbox, pin]), mine('y1', 'what changed?', 2), mine('y2', 'approve #623 and #624', 3)])).toEqual([[623, 'approved'], [624, 'approved']]);
    expect(states([asked('c', [inbox]), mine('y', 'ship other/repo#623', 2)])).toEqual([[623, 'open']]);
  });

  it('replays a real batch answer: \"All of the cards you sent, I approve of them\" approves every open ship card', () => {
    const said = 'All of the cards you sent, I approve of them. I see that there\'s more than four';
    expect(shipsAll(said)).toBe(true);
    expect(shipDecision(said, inbox)).toBe('approved');
    expect(states([asked('c1', [inbox]), asked('c2', [pin], 2), mine('y', said, 3)])).toEqual([[623, 'approved'], [624, 'approved']]);
    expect(decisionCards(ship(inbox), [said]).ships[0]!.state).toBe('approved');
  });

  it('keeps batch approval to messages about the cards, and never on a question or a not', () => {
    for (const t of ['approve them all, the cards look right', 'ship both PRs', 'I approve all of these PRs']) expect(shipsAll(t)).toBe(true);
    for (const t of ['And I approve all of these changes', 'lets approve the changes and ship them', 'don’t approve those cards yet', 'should I approve both PRs?', 'hold the PRs, I will approve them later']) expect(shipsAll(t)).toBe(false);
  });
});
