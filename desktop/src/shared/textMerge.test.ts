// The synced drafts' three-way text merge (textMerge.ts): what each device typed survives, wherever it typed it.
import { describe, expect, it } from 'vitest';
import { mapCaret, mergeText } from './textMerge';

describe('mergeText', () => {
  it('takes the only side that changed', () => {
    expect(mergeText('Ship it', 'Ship it', 'Ship it now')).toBe('Ship it now');
    expect(mergeText('Ship it', 'Ship it now', 'Ship it')).toBe('Ship it now');
    expect(mergeText('Ship it', 'Ship it now', 'Ship it now')).toBe('Ship it now');
  });

  it('combines edits in different places', () => {
    expect(mergeText('Cut it to 12 seconds and add music', 'Please cut it to 12 seconds and add music', 'Cut it to 10 seconds and add music')).toBe('Please cut it to 10 seconds and add music');
    expect(mergeText('one\ntwo\nthree', 'one!\ntwo\nthree', 'one\ntwo\nthree?')).toBe('one!\ntwo\nthree?');
  });

  it('keeps both where both typed at the same spot, theirs first', () => {
    const base = 'Draft typed on A';
    expect(mergeText(base, `${base} then more from A`, `${base} and B adds this`)).toBe('Draft typed on A and B adds this then more from A');
    expect(mergeText('the cat sat', 'the dog sat', 'the bird sat')).toBe('the bird dog sat');
    expect(mergeText('Mac text', 'Mac text, phone', 'Mac text again')).toBe('Mac text again, phone');
  });

  it('applies a delete on one side next to typing on the other', () => {
    expect(mergeText('Cut it to 12 seconds and add music', 'Cut it to 12 seconds', 'Please, cut it to 12 seconds and add music')).toBe('Please, cut it to 12 seconds');
    expect(mergeText('Hold the deploy', 'Hold the deploy until the render is checked', 'ok')).toBe('ok until the render is checked');
    expect(mergeText('ship the hero cut', 'ship the', 'ship the hero cut tonight')).toBe('ship the tonight');
  });

  it('keeps an edit over a delete of the same words', () => {
    expect(mergeText('ship the hero cut', 'ship the', 'ship the final cut')).toBe('ship the final cut');
    expect(mergeText('ship the hero cut', 'ship the final hero cut', 'ship the')).toBe('ship the final hero cut');
  });

  it('takes a side that already holds the other’s change once, not twice', () => {
    expect(mergeText('Ship #301', 'Ship #301 and #302', 'Please ship #301 and #302')).toBe('Please ship #301 and #302');
    expect(mergeText('a', 'a b', 'a b c')).toBe('a b c');
  });

  it('keeps two unrelated drafts both, theirs first, a blank line apart', () => {
    expect(mergeText('', 'Hold the deploy until the render is checked.', 'ok')).toBe('ok\n\nHold the deploy until the render is checked.');
    expect(mergeText('', 'Old local', 'Newer from the phone')).toBe('Newer from the phone\n\nOld local');
    expect(mergeText('', 'Old local', 'Old local, more')).toBe('Old local, more');
  });

  it('keeps emoji, accents and line breaks whole', () => {
    expect(mergeText('Café 🎬 cut', 'Café 🎬 cut 👍', 'Café 🎬 final cut')).toBe('Café 🎬 final cut 👍');
    expect(mergeText('line one\n\nline two', 'line one\n\nline two\n- mine', 'line one\n- theirs\n\nline two')).toBe('line one\n- theirs\n\nline two\n- mine');
  });

  it('never drops a word either device typed (random edits)', () => {
    let seed = 7;
    const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), seed % n);
    const words = 'the hero cut ships after the render check with music and a title card'.split(' ');
    for (let round = 0; round < 300; round++) {
      const base = Array.from({ length: 3 + rnd(12) }, () => words[rnd(words.length)]).join(' ');
      const edit = (tag: string) => {
        const parts = base.split(' '), added: string[] = [];
        for (let k = 0; k <= rnd(3); k++) {
          const word = `${tag}${round}x${k}`;
          parts.splice(rnd(parts.length + 1), 0, word);
          added.push(word);
        }
        if (rnd(3) === 0) parts.splice(rnd(parts.length), 1);
        return { text: parts.join(' '), added: added.filter((w) => parts.includes(w)) };
      };
      const mine = edit('mine'), theirs = edit('theirs');
      const merged = mergeText(base, mine.text, theirs.text);
      for (const w of [...mine.added, ...theirs.added]) expect(merged, `${base} | ${mine.text} | ${theirs.text}`).toContain(w);
      expect(mergeText(merged, merged, merged)).toBe(merged);
    }
  });

  it('merges 20,000-character drafts quickly', () => {
    const base = Array.from({ length: 2500 }, (_, i) => `w${i}`).join(' ');
    const start = performance.now();
    const merged = mergeText(base, `start ${base}`, `${base} end`);
    expect(merged).toBe(`start ${base} end`);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe('mapCaret', () => {
  it('moves with the words when text arrives before it, and stays put for text after it', () => {
    expect(mapCaret('abc def', 'xyz abc def', 3)).toBe(7);
    expect(mapCaret('abc def', 'abc def ghi', 7)).toBe(7);
    expect(mapCaret('abc def', 'abc X def', 7)).toBe(9);
    expect(mapCaret('abc def', 'abc def', 4)).toBe(4);
  });

  it('keeps the caret before text added exactly at it', () => {
    expect(mapCaret('Draft then more', 'Draft and B then more', 5)).toBe(5);
  });

  it('goes to the end of a stretch the other device rewrote around it', () => {
    expect(mapCaret('one two three', 'one 2 three', 5)).toBe(5);
    expect(mapCaret('one twelve three', 'one 2 three', 8)).toBe(5);
  });

  it('stays inside the new text', () => {
    expect(mapCaret('long text here', '', 9)).toBe(0);
    expect(mapCaret('a', 'a b', 1)).toBe(1);
  });
});
