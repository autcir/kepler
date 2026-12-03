// Slack emoji names to emoji, for reactions, :shortcodes: in message text and the reaction picker.
import { EMOJI_ROWS } from './emojiData';
import type { Key } from './i18n';

export interface EmojiEntry { names: string[]; char: string }

export const EMOJI: EmojiEntry[] = EMOJI_ROWS.split('\n').map((row) => {
  const [names = '', char = ''] = row.split('\t');
  return { names: names.split(' '), char };
});

const BY_NAME = new Map(EMOJI.flatMap((e) => e.names.map((n) => [n, e.char] as const)));
const TONES: Record<string, string> = { 'skin-tone-2': '\u{1F3FB}', 'skin-tone-3': '\u{1F3FC}', 'skin-tone-4': '\u{1F3FD}', 'skin-tone-5': '\u{1F3FE}', 'skin-tone-6': '\u{1F3FF}' };

/** The emoji for a Slack name such as "+1" or "wave::skin-tone-3", or undefined for custom emoji. */
export function emojiChar(name: string): string | undefined {
  const [base = '', tone] = name.split('::');
  const char = BY_NAME.get(base);
  if (!char || !tone || !TONES[tone]) return char;
  const parts = [...char];
  return parts[0] + TONES[tone] + parts.slice(1).join('').replace(/^\u{FE0F}/u, '');
}

/** Replaces :shortcodes: Slack knows with their emoji; unknown and custom ones stay as typed. */
/** Text split around :name: codes that are the workspace's custom emoji (names may hold any letter, such as "jä"); odd entries are the names. */
export const customParts = (text: string, custom: Record<string, string>): string[] =>
  text.split(/:([\p{L}\p{N}\p{M}_+'-]+):/gu).reduce<string[]>((out, part, i) => {
    if (i % 2 && !custom[part]) out[out.length - 1] += ':' + part + ':';
    else if (i % 2) out.push(part);
    else if (out.length % 2) out[out.length - 1] += part;
    else out.push(part);
    return out;
  }, []);

export const emojify = (text: string): string => text.replace(/:([a-z0-9_+'-]+(?:::skin-tone-[2-6])?):/g, (all, name: string) => emojiChar(name) ?? all);

/** What the reaction picker offers before you type. */
export const QUICK_REACTIONS = ['+1', 'heart', 'joy', 'eyes', 'raised_hands', 'tada', 'fire', 'white_check_mark'];

export interface PickerEmoji { name: string; char?: string; image?: string }

/** Picker matches across standard and custom emoji (name → image): the exact name, then names that start with the query, then ones with a word that does, then ones containing it. */
export function searchEmoji(query: string, custom: Record<string, string> = {}, limit = 64): PickerEmoji[] {
  const q = query.trim().toLowerCase().replace(/^:|:$/g, '');
  if (!q) return EMOJI.slice(0, limit).map((e) => ({ name: e.names[0]!, char: e.char }));
  const own = Object.keys(custom).sort();
  const out: PickerEmoji[] = [];
  for (const pass of [(n: string) => n === q, (n: string) => n.startsWith(q), (n: string) => n.split(/[_-]/).some((w) => w.startsWith(q)), (n: string) => n.includes(q)]) {
    for (const e of EMOJI) {
      if (out.length >= limit) return out;
      if (e.names.some(pass) && !out.some((o) => o.char === e.char)) out.push({ name: e.names[0]!, char: e.char });
    }
    for (const name of own) {
      if (out.length >= limit) return out;
      if (pass(name) && !out.some((o) => o.name === name)) out.push({ name, image: custom[name]! });
    }
  }
  return out;
}

/** What the picker shows before you type: quick reactions, the workspace's custom emoji, then the standard set; each heading is a message key. */
export function pickerSections(custom: Record<string, string> = {}): { label?: Key; items: PickerEmoji[] }[] {
  const own = Object.keys(custom).sort().map((name) => ({ name, image: custom[name]! }));
  return [
    { items: QUICK_REACTIONS.map((name) => ({ name, char: emojiChar(name) })) },
    ...(own.length ? [{ label: 'inbox.emoji.custom' as const, items: own }] : []),
    { label: 'inbox.emoji.all' as const, items: EMOJI.filter((e) => !QUICK_REACTIONS.includes(e.names[0]!)).map((e) => ({ name: e.names[0]!, char: e.char })) },
  ];
}
