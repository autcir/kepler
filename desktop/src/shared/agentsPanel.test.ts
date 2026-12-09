import { describe, expect, it } from 'vitest';
import type { Chat } from './agents';
import { agentBrief, archivedChats, crewLine, conversationKind, panelChats, panelSections, stillArchived, STARTER_AGENT, type CapyChat } from './agentsPanel';
import type { FlightThread } from './inFlight';
import { CANVAS } from './canvasAgent';

const flight = (over: Partial<FlightThread> = {}): FlightThread => ({ id: 't1', captainId: 'c1', title: 'Render the launch reel', status: 'working', at: 10, ...over });

describe('conversationKind', () => {
  it('starts every new conversation as a chat', () => {
    expect(conversationKind({})).toBe('chat');
    expect(conversationKind({ name: 'Launch reel' })).toBe('chat');
    expect(conversationKind({ instructions: 'Cut the reel' })).toBe('chat');
    expect(conversationKind({ name: '  ', instructions: 'Cut the reel' })).toBe('chat');
  });
  it('makes it an agent once it has a name and instructions', () => {
    expect(conversationKind({ name: 'Editor', instructions: 'Cut the reel' })).toBe('agent');
  });
  it('makes it an agent once it runs a crew, named or not', () => {
    expect(conversationKind({ crewCount: 1 })).toBe('agent');
    expect(conversationKind({ crewCount: 0 })).toBe('chat');
  });
  it('counts every Capy Captain as an agent', () => {
    expect(conversationKind({ captain: true, crewCount: 0 })).toBe('agent');
  });
});

describe('panelSections (first run and sections)', () => {
  const a = (id: string, pinnedAt?: number) => ({ id, pinnedAt });
  const c = (id: string, at: number, pinnedAt?: number) => ({ id, at, pinnedAt });

  it('gives an empty workspace the starter block, then an empty Chats to start one from', () => {
    expect(panelSections([], [])).toEqual([
      { id: 'agents', title: 'Captains', agents: [], chats: [], starter: true },
      { id: 'chats', title: 'Chats', agents: [], chats: [] },
    ]);
  });
  it('always shows Chats, even with no chat in it, and no other empty header', () => {
    const s = panelSections([a('x')], []);
    expect(s.map((b) => b.id)).toEqual(['agents', 'chats']);
    expect(s.find((b) => b.id === 'chats')!.chats).toEqual([]);
    expect(s.some((b) => b.starter)).toBe(false);
  });
  it('drops the starter as soon as a chat exists, and shows no Agents header without agents', () => {
    expect(panelSections([], [c('k', 1)]).map((b) => b.id)).toEqual(['chats']);
  });
  it('keeps Pinned as today: pinned agents, then pinned chats, each in its own order', () => {
    const s = panelSections([a('x'), a('y', 5), a('z', 1)], [c('k', 9, 2), c('l', 3)]);
    expect(s[0]).toMatchObject({ id: 'pinned', agents: [a('y', 5), a('z', 1)], chats: [c('k', 9, 2)] });
    expect(s.map((b) => b.id)).toEqual(['pinned', 'agents', 'chats']);
  });
  it('lists chats newest first and agents in the order given', () => {
    const s = panelSections([a('b'), a('a')], [c('old', 1), c('new', 9), c('mid', 5)]);
    expect(s.find((b) => b.id === 'agents')!.agents.map((x) => x.id)).toEqual(['b', 'a']);
    expect(s.find((b) => b.id === 'chats')!.chats.map((x) => x.id)).toEqual(['new', 'mid', 'old']);
  });
  it('shows Pinned and an empty Chats when everything is pinned', () => {
    expect(panelSections([a('x', 1)], [c('k', 1, 1)]).map((b) => b.id)).toEqual(['pinned', 'chats']);
  });
});

describe('Archived beside the live list', () => {
  const capy = (id: string, at: number, archived?: boolean): CapyChat => ({ id, title: id, status: 'idle', needsYou: false, unread: false, lastActivityAt: at, createdAt: 0, ...(archived ? { archived } : {}) });
  const chat = (key: string, at: number) => ({ key, at }) as Chat;

  it('lists every archived chat under Archived, newest first, and none of them in the live list', () => {
    const capyChats = [capy('c1', 5), capy('c2', 9, true), capy('c3', 3, true)];
    expect(panelChats([chat(`${CANVAS}:a`, 4)], capyChats).map((c) => c.key)).toEqual([`${CANVAS}:a`, 'capychat:c1']);
    expect(archivedChats([chat(`${CANVAS}:b`, 6)], capyChats).map((c) => c.key)).toEqual(['capychat:c2', `${CANVAS}:b`, 'capychat:c3']);
  });

  it('keeps a chat archived until it moves on after you archived it', () => {
    expect(stillArchived({ lastActivityAt: 10 })).toBe(false);
    expect(stillArchived({ archivedAt: 10, lastActivityAt: 10 })).toBe(true);
    expect(stillArchived({ archivedAt: 10, lastActivityAt: 11 })).toBe(false);
  });

  it('calls the Capy Captains section Captains, and the rest stays Pinned and Chats', () => {
    expect(panelSections<{ id: string; pinnedAt?: number }, { at: number }>([{ id: 'cap' }], []).map((s) => s.title)).toEqual(['Captains', 'Chats']);
  });
});

describe('agentBrief', () => {
  it('needs a name and instructions', () => {
    expect(agentBrief({ name: ' ', instructions: 'x', from: null })).toEqual({ error: 'Give the Captain a name' });
    expect(agentBrief({ name: 'Editor', instructions: '  ', from: null })).toEqual({ error: 'Write what the Captain should do' });
    expect(agentBrief({ name: 'x'.repeat(61), instructions: 'y', from: null })).toHaveProperty('error');
    expect(agentBrief({ name: 'Editor', instructions: 'y'.repeat(8001), from: null })).toEqual({ error: 'The instructions are 1 characters too long' });
  });
  it('passes the instructions through, with where the agent came from', () => {
    expect(agentBrief({ name: 'Editor', instructions: ' Cut the reel ', from: null })).toEqual({ text: 'Cut the reel' });
    expect('text' in agentBrief({ name: 'Editor', instructions: 'Cut', from: 'crew' }) && agentBrief({ name: 'Editor', instructions: 'Cut', from: 'crew' })).toMatchObject({ text: expect.stringContaining('now in your crew') });
    expect(agentBrief({ name: 'Editor', instructions: 'Cut', from: { title: 'Reel v2', url: 'https://example.com/c/1' } })).toEqual({ text: 'Cut\n\nYou were made from the chat “Reel v2” (https://example.com/c/1). Read it for what we already said.' });
  });
  it('has a starter agent that is a valid brief', () => {
    expect(agentBrief({ ...STARTER_AGENT, from: null })).toHaveProperty('text');
  });
});

describe('crewLine', () => {
  it('says what a crew thread is doing in the agent’s waiting-on list', () => {
    expect(crewLine(flight())).toBe('Working');
    expect(crewLine(flight({ status: 'waiting', queued: true, reason: 'x' }))).toBe('Queued to start');
    expect(crewLine(flight({ status: 'waiting', reason: 'Waiting for the last three render chunks' }))).toBe('Waiting for the last three render chunks');
    expect(crewLine(flight({ status: 'waiting' }))).toBe('Waiting');
  });
});
