import { describe, expect, it } from 'vitest';
import { channelChips, channelQuery, channelRuns, chipAt, chipDeleted, findChannels, fromChannelIds, taggedChannelId, taggedRuns, withChannelIds, type Channel } from './channelTags';
import { sentCopies } from './integrations';

const list: Channel[] = [
  { id: 'C01', name: 'design-crit' },
  { id: 'C02', name: 'mar-comms' },
  { id: 'C03', name: 'marketing' },
  { id: 'G04', name: 'marketing-leads', private: true },
  { id: 'C05', name: 'summer-campaign' },
  { id: 'C06', name: 'team-mar' },
];
const marketing = list[2]!, leads = list[3]!;

describe('channelQuery', () => {
  it('opens on a # at the start or after a space or (, and follows what is typed after it', () => {
    expect(channelQuery('#', 1)).toEqual({ start: 0, q: '' });
    expect(channelQuery('post to #mar', 12)).toEqual({ start: 8, q: 'mar' });
    expect(channelQuery('(#mar', 5)).toEqual({ start: 1, q: 'mar' });
  });
  it('stays shut for a # inside a word, after a space, or before the caret', () => {
    expect(channelQuery('issue#4', 7)).toBeNull();
    expect(channelQuery('#mar ', 5)).toBeNull();
    expect(channelQuery('#mar later', 10)).toBeNull();
    expect(channelQuery('#mar later', 4)).toEqual({ start: 0, q: 'mar' });
  });
});

describe('findChannels', () => {
  it('lists every channel for a bare #, and for #mar the names that start with it first, then a part that does, then any containing it', () => {
    expect(findChannels(list, '')).toEqual(list);
    expect(findChannels(list, 'mar').map((c) => c.name)).toEqual(['mar-comms', 'marketing', 'marketing-leads', 'team-mar']);
    expect(findChannels(list, 'camp').map((c) => c.name)).toEqual(['summer-campaign']);
    expect(findChannels(list, 'MARK').map((c) => c.name)).toEqual(['marketing', 'marketing-leads']);
    expect(findChannels(list, 'zzz')).toEqual([]);
  });
});

describe('chips', () => {
  it('finds each picked channel as a whole #name, the longest name first', () => {
    const text = 'Draft for #marketing-leads and #marketing, not #marketingx or a#marketing';
    expect(channelChips(text, [marketing, leads]).map((c) => [c.start, c.end, c.channel.id])).toEqual([[10, 26, 'G04'], [31, 41, 'C03']]);
    expect(channelChips(text, [])).toEqual([]);
  });
  it('cuts the text into runs for the layer under the field', () => {
    expect(channelRuns('to #marketing now', [marketing])).toEqual([{ text: 'to ' }, { text: '#marketing', channel: marketing }, { text: ' now' }]);
    expect(channelRuns('', [marketing])).toEqual([{ text: '' }]);
  });
  it('Backspace takes the whole chip when the caret is at its end or inside it, and nothing else', () => {
    const text = 'to #marketing now';
    expect(chipAt(text, 13, [marketing])).toEqual({ start: 3, end: 13 });
    expect(chipAt(text, 8, [marketing])).toEqual({ start: 3, end: 13 });
    expect(chipAt(text, 3, [marketing])).toBeNull();
    expect(chipAt(text, 14, [marketing])).toBeNull();
    expect(chipAt(text, 13, [])).toBeNull();
  });
  it('on a field that only reports its new text, one deleted character in a chip takes the whole chip', () => {
    const text = 'to #marketing now';
    expect(chipDeleted(text, 'to #marketin now', [marketing])).toEqual({ text: 'to  now', caret: 3 });
    expect(chipDeleted(text, 'to marketing now', [marketing])).toEqual({ text: 'to  now', caret: 3 });
    expect(chipDeleted(text, 'to #marketingnow', [marketing])).toBeNull();
    expect(chipDeleted(text, 'to #marketing no', [marketing])).toBeNull();
    expect(chipDeleted(text, 'to #marketin now', [])).toBeNull();
    expect(chipDeleted(text, 'to #marketing now!', [marketing])).toBeNull();
  });
});

describe('the exact channel goes out with the text', () => {
  it('sends each chip as <#id|name>, and leaves a # nobody picked alone', () => {
    expect(withChannelIds('Post the recap in #marketing and #marketing-leads, cc #random', [marketing, leads])).toBe('Post the recap in <#C03|marketing> and <#G04|marketing-leads>, cc #random');
  });
  it('puts a sent text back in the box as chips', () => {
    expect(fromChannelIds('Post in <#C03|marketing> and <#C99>')).toEqual({ text: 'Post in #marketing and <#C99>', picked: [{ id: 'C03', name: 'marketing' }] });
    const sent = withChannelIds('Post in #marketing-leads', [leads]);
    const back = fromChannelIds(sent);
    expect(withChannelIds(back.text, back.picked)).toBe(sent);
  });
  it('draws a sent tag as #name in a bubble', () => {
    expect(taggedRuns('in <#C03|marketing>!')).toEqual([{ text: 'in ' }, { text: '#marketing', channel: { id: 'C03', name: 'marketing' } }, { text: '!' }]);
    expect(taggedRuns('no tags')).toEqual([{ text: 'no tags' }]);
  });
  it('reads the id out of a tag', () => {
    expect(taggedChannelId('<#C03|marketing>')).toBe('C03');
    expect(taggedChannelId(' <#G04> ')).toBe('G04');
    expect(taggedChannelId('#C9')).toBe('C9');
    expect(taggedChannelId('#marketing')).toBeNull();
    expect(taggedChannelId('Ana')).toBeNull();
  });
  it("counts a reply as landed however Slack hands its channel back", () => {
    const sent = 'Recap is in <#C03|marketing>';
    expect(sentCopies(['Recap is in #marketing'], sent)).toBe(1);
    expect(sentCopies(['Recap is in <#C03|>'], sent)).toBe(1);
    expect(sentCopies(['Recap is somewhere else'], sent)).toBe(0);
  });
});
