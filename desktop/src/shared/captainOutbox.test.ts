import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { landingSend, type CaptainMessage, type CaptainView, type PendingCaptainSend } from './captains';
import type { Upload } from './uploads';

vi.mock('convex/react', () => ({ ConvexReactClient: class {} }));

const { captainSendsOf, deliverToCaptain, keepCaptainViews, prefetchCaptain, sendToCaptain, settleCaptainSends, takeBackCaptainSend, useCaptainSends, CAPTAIN_SEND_KEPT_MS } = await import('./integrations');
type IntegrationsSource = import('./integrations').IntegrationsSource;

const pending = (key: string, text = key): PendingCaptainSend => ({ text, key, at: Date.now(), sent: false, before: ['m1'] });
const up: Upload = { id: 'u1', name: 'shot.png', type: 'image/png', bytes: 10, progress: 1, fileId: 'f1' };
const view = (id: string, messages: CaptainMessage[]): CaptainView => ({
  captain: { id, name: id, color: '#000', avatar: { emoji: '⭐' }, status: 'working', needsYou: false, crewNeedsYou: 0, crewCount: 0, unread: false, lastActivityAt: 0 },
  needs: [],
  crew: [],
  waitingOn: [],
  messages,
  before: null,
});

/** A source whose sends wait until the test lets them go. */
const sourceOf = (captain: (id: string) => Promise<CaptainView> = async (id) => view(id, [])) => {
  const sends: { resolve: () => void; reject: (e: Error) => void }[] = [];
  const sendCaptain = vi.fn((..._: unknown[]) => new Promise<void>((resolve, reject) => void sends.push({ resolve, reject })));
  return { source: { sendCaptain, captain: vi.fn(captain) } as unknown as IntegrationsSource, sendCaptain, sends };
};

/** The bubbles a Captain chat draws under its transcript, as the chat would on opening. */
const Chat = ({ id }: { id: string }) => createElement('ul', null, useCaptainSends(id).map((p) => createElement('li', { key: p.key }, `${p.text} · ${p.failed ? 'failed' : p.sent ? 'sent' : 'sending'}`)));
const drawn = (id: string) => renderToStaticMarkup(createElement(Chat, { id }));

afterEach(() => {
  keepCaptainViews(null);
  vi.restoreAllMocks();
});

describe('Captain outbox', () => {
  it('keeps a send going after its chat unmounts, and draws it as sent when the chat opens again', async () => {
    const { source, sends } = sourceOf();
    const sent = vi.fn();
    expect(drawn('o1')).toBe('<ul></ul>');
    void sendToCaptain(source, 'o1', pending('k1', 'Ship it'), { files: [], ups: [] }, { sent });
    expect(drawn('o1')).toBe('<ul><li>Ship it · sending</li></ul>');
    sends[0]!.resolve();
    await vi.waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    expect(drawn('o1')).toBe('<ul><li>Ship it · sent</li></ul>');
    expect(landingSend(captainSendsOf('o1'))?.key).toBe('k1');
  });

  it('sends the model the picker chose with the message, and none when there isn’t one', async () => {
    const { source, sendCaptain, sends } = sourceOf();
    const model = { modelId: 'openai/gpt-6.2-sol', reasoningMode: 'high' as const };
    void sendToCaptain(source, 'om', pending('km1'), { files: [], ups: [], model });
    void sendToCaptain(source, 'om', pending('km2'), { files: [], ups: [] });
    await vi.waitFor(() => expect(sendCaptain).toHaveBeenCalledTimes(2));
    expect(sendCaptain.mock.calls).toEqual([['om', 'km1', 'km1', [], model], ['om', 'km2', 'km2', []]]);
    sends.forEach((s) => s.resolve());
  });

  it('drops a sent message once a read of the Captain shows it, and keeps it until then', async () => {
    let messages: CaptainMessage[] = [];
    const { source, sends } = sourceOf(async (id) => view(id, messages));
    void sendToCaptain(source, 'o2', pending('k2', 'Hello'), { files: [], ups: [] });
    sends[0]!.resolve();
    await vi.waitFor(() => expect(captainSendsOf('o2')[0]?.sent).toBe(true));
    settleCaptainSends('o2', [{ id: 'm1', mine: true, text: 'Hello', at: 0 }]);
    expect(captainSendsOf('o2')).toHaveLength(1);
    messages = [{ id: 'm2', mine: true, text: 'Hello (edited by Capy)', at: 1, key: 'k2' }];
    prefetchCaptain(source, 'o2');
    await vi.waitFor(() => expect(captainSendsOf('o2')).toHaveLength(0));
  });

  it('drops a sent message the transcript never shows after CAPTAIN_SEND_KEPT_MS, but never one still going out', async () => {
    const { source, sends } = sourceOf();
    void sendToCaptain(source, 'o3', pending('k3a'), { files: [], ups: [] });
    void sendToCaptain(source, 'o3', pending('k3b'), { files: [], ups: [] });
    sends[0]!.resolve();
    await vi.waitFor(() => expect(captainSendsOf('o3')[0]?.sent).toBe(true));
    settleCaptainSends('o3', [], Date.now() + CAPTAIN_SEND_KEPT_MS - 1000);
    expect(captainSendsOf('o3')).toHaveLength(2);
    settleCaptainSends('o3', [], Date.now() + CAPTAIN_SEND_KEPT_MS + 1000);
    expect(captainSendsOf('o3').map((p) => p.key)).toEqual(['k3b']);
  });

  it('keeps a failed send with Retry, and Edit takes it back with its uploads', async () => {
    const { source, sendCaptain, sends } = sourceOf();
    const failed = vi.fn();
    void sendToCaptain(source, 'o4', pending('k4', 'Try me'), { files: [{ fileId: 'f1', name: 'shot.png' }], ups: [up] }, { failed });
    sends[0]!.reject(new Error('Capy said no'));
    await vi.waitFor(() => expect(failed).toHaveBeenCalledTimes(1));
    expect(drawn('o4')).toBe('<ul><li>Try me · failed</li></ul>');
    void deliverToCaptain(source, 'o4', 'k4');
    expect(drawn('o4')).toBe('<ul><li>Try me · sending</li></ul>');
    await vi.waitFor(() => expect(sends).toHaveLength(2));
    expect(sendCaptain).toHaveBeenLastCalledWith('o4', 'Try me', 'k4', [{ fileId: 'f1', name: 'shot.png' }]);
    sends[1]!.reject(new Error('Capy said no'));
    await vi.waitFor(() => expect(captainSendsOf('o4')[0]?.failed).toBeTruthy());
    expect(takeBackCaptainSend('o4', 'k4')).toEqual({ text: 'Try me', ups: [up] });
    expect(captainSendsOf('o4')).toHaveLength(0);
    expect(takeBackCaptainSend('o4', 'k4')).toBeNull();
  });

  it('keeps every message in the store, sent or still going, so a relaunched app still draws them and waits for them', async () => {
    const disk = new Map<string, string>();
    const store = { read: (id: string) => disk.get(id) ?? null, write: (id: string, json: string) => void disk.set(id, json) };
    keepCaptainViews(store);
    const { source, sends } = sourceOf();
    void sendToCaptain(source, 'o5', pending('k5a', 'Landed later'), { files: [], ups: [] });
    void sendToCaptain(source, 'o5', pending('k5b', 'Still going'), { files: [], ups: [] });
    sends[0]!.resolve();
    await vi.waitFor(() => expect(captainSendsOf('o5')[0]?.sent).toBe(true));
    vi.resetModules();
    const relaunched = await import('./integrations');
    relaunched.keepCaptainViews(store);
    expect(relaunched.captainSendsOf('o5').map((p) => [p.key, p.sent])).toEqual([['k5a', true], ['k5b', false]]);
    expect(landingSend(relaunched.captainSendsOf('o5'))?.key).toBe('k5a');
    relaunched.keepCaptainViews(null);
  });

  it('keeps an unsent message with its account: another account never sees it, and it is there again on coming back', async () => {
    const diskA = new Map<string, string>(), diskB = new Map<string, string>();
    const storeOf = (disk: Map<string, string>) => ({ read: (id: string) => disk.get(id) ?? null, write: (id: string, json: string) => void disk.set(id, json) });
    const a = storeOf(diskA), b = storeOf(diskB);
    keepCaptainViews(a);
    const { source } = sourceOf();
    void sendToCaptain(source, 'o6', pending('k6', 'Only for A'), { files: [], ups: [] });
    expect(captainSendsOf('o6')).toHaveLength(1);
    keepCaptainViews(b);
    expect(captainSendsOf('o6')).toHaveLength(0);
    expect(diskB.size).toBe(0);
    keepCaptainViews(a);
    expect(captainSendsOf('o6').map((p) => p.key)).toEqual(['k6']);
  });
});
