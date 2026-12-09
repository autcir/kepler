import { describe, expect, it } from 'vitest';
import type { AgentConn } from './agentClient';
import { canRetry, elapsed, finishTimeoutMs, insertTranscript, replaceTranscript, voiceKey, levelFromDb, micErrorCode, MIN_CLIP_MS, transcriptQueue, voiceErrorText, waveScale, WAVE_REST, type Transcript } from './voice';

describe('voice helpers', () => {
  it('inserts at the cursor like Capy: spaced from the words around it, one trailing space, caret after', () => {
    expect(insertTranscript('', 0, 0, ' move the launch to Friday ')).toEqual({ value: 'move the launch to Friday ', caret: 26 });
    expect(insertTranscript('Ask about', 9, 9, 'the budget')).toEqual({ value: 'Ask about the budget ', caret: 21 });
    expect(insertTranscript('Ask  today', 4, 4, 'Theo')).toEqual({ value: 'Ask Theo today', caret: 8 });
    expect(insertTranscript('Ask X today', 4, 5, 'Theo')).toEqual({ value: 'Ask Theo today', caret: 8 });
    expect(insertTranscript('hello', 0, 0, 'well')).toEqual({ value: 'well hello', caret: 5 });
    expect(insertTranscript('abc', 99, 99, 'd')).toEqual({ value: 'abc d ', caret: 6 });
    expect(insertTranscript('abc', 1, 1, '   ')).toBeNull();
    expect(insertTranscript('', 0, 0, 'two\n lines')).toEqual({ value: 'two lines ', caret: 10 });
  });

  it('swaps a cut-off transcript for the fuller one where it sits, or says it is gone', () => {
    expect(replaceTranscript('Ask move the launch to ', 'move the launch to', 'move the launch to Friday')).toEqual({ value: 'Ask move the launch to Friday ', caret: 29 });
    expect(replaceTranscript('a  b  c and more', ' a b  c ', 'a b c d')).toBeNull();
    expect(replaceTranscript('x a b c y', 'a  b c', 'a b c d')).toEqual({ value: 'x a b c d y', caret: 9 });
    expect(replaceTranscript('edited it away', 'move the launch', 'move the launch to Friday')).toBeNull();
    expect(replaceTranscript('text', '', 'more')).toBeNull();
  });

  it('reads ⌘⌥V and Enter the same way in every composer', () => {
    const k = (over: Partial<Parameters<typeof voiceKey>[0]>) => ({ key: 'v', code: 'KeyV', metaKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false, ...over });
    expect(voiceKey(k({ metaKey: true, altKey: true }), 'idle')).toBe('hold');
    expect(voiceKey(k({ metaKey: true, altKey: true }), 'error')).toBe('hold');
    expect(voiceKey(k({ metaKey: true, altKey: true, repeat: true }), 'recording')).toBe('swallow');
    expect(voiceKey(k({ metaKey: true, altKey: true }), 'finalizing')).toBe('swallow');
    expect(voiceKey(k({ key: 'Enter', code: 'Enter' }), 'recording')).toBe('accept');
    expect(voiceKey(k({ key: 'Enter', code: 'Enter', shiftKey: true }), 'recording')).toBeNull();
    expect(voiceKey(k({ key: 'Enter', code: 'Enter', isComposing: true }), 'recording')).toBeNull();
    expect(voiceKey(k({ key: 'Enter', code: 'Enter' }), 'finalizing')).toBe('swallow');
    expect(voiceKey(k({ key: 'Enter', code: 'Enter' }), 'starting')).toBe('swallow');
    expect(voiceKey(k({ key: 'Enter', code: 'Enter' }), 'idle')).toBeNull();
    expect(voiceKey(k({ key: 'Enter', code: 'Enter' }), 'error')).toBeNull();
    expect(voiceKey(k({ metaKey: true }), 'idle')).toBeNull();
  });

  it('formats the timer as m:ss', () => {
    expect([0, 999, 5_000, 61_000, 600_000].map(elapsed)).toEqual(['0:00', '0:00', '0:05', '1:01', '10:00']);
  });

  it('waits a minute plus a quarter of the clip, up to 3 minutes, past the slowest transcription seen on prod', () => {
    expect(finishTimeoutMs(4_000)).toBe(61_000);
    expect(finishTimeoutMs(600_000)).toBe(180_000);
    expect(finishTimeoutMs(3_600_000)).toBe(180_000);
    const prod = [[8_300, 27_900], [45_500, 24_400], [75_200, 35_200], [40_800, 52_900], [3_200, 10_700]];
    for (const [clip, took] of prod) expect(finishTimeoutMs(clip)).toBeGreaterThan(took + 1_500);
    expect(MIN_CLIP_MS).toBe(600);
  });

  it('names microphone failures the way Capy does', () => {
    expect(micErrorCode(new DOMException('no', 'NotAllowedError'))).toBe('microphone_permission_denied');
    expect(micErrorCode({ name: 'NotFoundError' })).toBe('microphone_not_found');
    expect(micErrorCode(new Error('Could not start audio source'))).toBe('microphone_unavailable');
    expect(voiceErrorText('unavailable')).toBe('Voice input is unavailable right now');
    expect(voiceErrorText('empty_transcript')).toBe('Nothing was heard');
    expect(voiceErrorText('too_short')).toBe('Too short to transcribe, record a little longer');
    expect(voiceErrorText('rate_limited')).toBe('Voice input is busy, try again in a moment');
    expect(voiceErrorText('network')).toBe('The connection dropped while transcribing');
    expect(voiceErrorText('not_set_up')).toBe('Voice input isn’t set up');
    expect((['transcribe_failed', 'timeout', 'rate_limited', 'network', 'unavailable', 'not_set_up', 'too_short'] as const).every(canRetry)).toBe(true);
    expect((['empty_transcript', 'too_long', 'microphone_permission_denied', 'microphone_silent'] as const).some(canRetry)).toBe(false);
  });

  it('scales the waveform bars from rest to full, from the recorder\'s metering', () => {
    expect(waveScale(0)).toBe(WAVE_REST);
    expect(waveScale(1)).toBe(1);
    expect(waveScale(7)).toBe(1);
    expect([undefined, -160, -60, -30, 0, 6, Number.NaN].map(levelFromDb)).toEqual([0, 0, 0, 0.5, 1, 1, 0]);
  });

  /** A Convex client whose voice:transcribe answers from `replies` after `delays`, recording each call's bytes. */
  function fake(replies: (Transcript | Error)[], delays: number[] = []) {
    const calls: number[] = [];
    let n = 0;
    const client = {
      action: (_ref: unknown, args: { audio: ArrayBuffer }) => {
        const i = n++;
        calls.push(args.audio.byteLength);
        return new Promise((resolve, reject) => setTimeout(() => (replies[i] instanceof Error ? reject(replies[i]) : resolve(replies[i])), delays[i] ?? 0));
      },
    };
    return { conn: { client } as unknown as AgentConn, calls };
  }

  it('sends each segment as it closes and joins the text in recording order, even when replies come back out of order', async () => {
    const { conn, calls } = fake([{ ok: true, text: 'first part' }, { ok: false, code: 'empty_transcript' }, { ok: true, text: 'last part' }], [30, 0, 5]);
    const q = transcriptQueue(conn);
    q.add(new ArrayBuffer(3), 'audio/mp4');
    q.add(Promise.resolve(new ArrayBuffer(2)), 'audio/mp4');
    q.add(new ArrayBuffer(1), 'audio/mp4');
    expect(q.size()).toBe(3);
    expect(await q.finish(1000)).toEqual({ ok: true, text: 'first part last part' });
    expect(calls).toEqual([3, 2, 1]);
  });

  it('answers with the first failure, says nothing was heard when every segment is silent, and gives up at the timeout', async () => {
    const failed = fake([{ ok: true, text: 'a' }, { ok: false, code: 'too_long' }, new Error('offline')]);
    const q1 = transcriptQueue(failed.conn);
    for (let i = 0; i < 3; i += 1) q1.add(new ArrayBuffer(1), 'audio/mp4');
    expect(await q1.finish(1000)).toEqual({ ok: false, code: 'too_long' });
    const dropped = transcriptQueue(fake([new Error('offline')]).conn);
    dropped.add(new ArrayBuffer(1), 'audio/mp4');
    expect(await dropped.finish(1000)).toEqual({ ok: false, code: 'transcribe_failed' });
    const silent = transcriptQueue(fake([{ ok: false, code: 'empty_transcript' }, { ok: false, code: 'empty_transcript' }]).conn);
    silent.add(new ArrayBuffer(1), 'audio/mp4');
    silent.add(new ArrayBuffer(1), 'audio/mp4');
    expect(await silent.finish(1000)).toEqual({ ok: false, code: 'empty_transcript' });
    const slow = transcriptQueue(fake([{ ok: true, text: 'late' }], [200]).conn);
    slow.add(new ArrayBuffer(1), 'audio/mp4');
    expect(await slow.finish(20)).toEqual({ ok: false, code: 'timeout' });
  });

  it('calls a connection lost mid-call a dropped connection', async () => {
    const q = transcriptQueue(fake([new Error('Connection lost while action was in flight')]).conn);
    q.add(new ArrayBuffer(1), 'audio/mp4');
    expect(await q.finish(1000)).toEqual({ ok: false, code: 'network' });
  });

  it('keeps the audio after a failure, and Retry sends only the segments that failed', async () => {
    const { conn, calls } = fake([{ ok: true, text: 'first' }, { ok: false, code: 'transcribe_failed' }, new Error('Connection lost while action was in flight'), { ok: true, text: 'second' }, { ok: true, text: 'third' }]);
    const q = transcriptQueue(conn);
    q.add(new ArrayBuffer(3), 'audio/mp4');
    q.add(new ArrayBuffer(2), 'audio/mp4');
    q.add(new ArrayBuffer(1), 'audio/mp4');
    expect(await q.finish(1000)).toEqual({ ok: false, code: 'transcribe_failed' });
    q.retry();
    expect(await q.finish(1000)).toEqual({ ok: true, text: 'first second third' });
    expect(calls).toEqual([3, 2, 1, 2, 1]);
  });

  it('passes a cut-off transcript on as text marked truncated, works without the flag, and Retry resends only the cut segment', async () => {
    const { conn, calls } = fake([{ ok: true, text: 'one' }, { ok: true, text: 'two cut', truncated: true }, { ok: true, text: 'two in full' }]);
    const q = transcriptQueue(conn);
    q.add(new ArrayBuffer(5), 'audio/mp4');
    q.add(new ArrayBuffer(6), 'audio/mp4');
    expect(await q.finish(1000)).toEqual({ ok: true, text: 'one two cut', truncated: true });
    q.retry();
    expect(await q.finish(1000)).toEqual({ ok: true, text: 'one two in full' });
    expect(calls).toEqual([5, 6, 6]);
    const plain = transcriptQueue(fake([{ ok: true, text: 'whole' }]).conn);
    plain.add(new ArrayBuffer(1), 'audio/mp4');
    expect(await plain.finish(1000)).toEqual({ ok: true, text: 'whole' });
  });

  it('keeps a clip the transcriber calls too short, and Retry sends it again', async () => {
    const { conn, calls } = fake([{ ok: false, code: 'too_short' }, { ok: false, code: 'too_short' }]);
    const q = transcriptQueue(conn);
    q.add(new ArrayBuffer(2), 'audio/mp4');
    expect(await q.finish(1000)).toEqual({ ok: false, code: 'too_short' });
    q.retry();
    expect(await q.finish(1000)).toEqual({ ok: false, code: 'too_short' });
    expect(calls).toEqual([2, 2]);
  });

  it('uses a transcript that lands after the deadline on Retry, without paying for it twice', async () => {
    const { conn, calls } = fake([{ ok: true, text: 'late but fine' }], [60]);
    const q = transcriptQueue(conn);
    q.add(new ArrayBuffer(4), 'audio/mp4');
    expect(await q.finish(10)).toEqual({ ok: false, code: 'timeout' });
    q.retry();
    expect(await q.finish(1000)).toEqual({ ok: true, text: 'late but fine' });
    await new Promise((r) => setTimeout(r, 80));
    q.retry();
    expect(await q.finish(1000)).toEqual({ ok: true, text: 'late but fine' });
    expect(calls).toEqual([4]);
  });
});
