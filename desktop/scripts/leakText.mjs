// The ways the leak gate reads one line of text (leakcheck.mjs, ossHistory.mjs), so a denylisted name can't slip past
// it spelled another way. A line is read as written and also:
//   - unescaped: HTML entities, JavaScript and CSS escapes and percent-encoding decoded, up to three layers deep;
//   - folded: NFKC, so fullwidth and other compatibility forms read as plain letters, with combining marks written as
//     their own characters, zero-width and other invisible characters gone, and the common Cyrillic, Greek, Armenian
//     and small-capital lookalikes of Latin letters mapped to them;
//   - spaced: folded, with _ . - + and similar separators between two letters read as a space, so a rule for "Ana Lumen"
//     sees Ana_Lumen;
//   - joined: folded, with those separators between letters, string concatenations ('ana' + 'lumen') and letters
//     spelled out one at a time (a.n.a, a n a) closed up. A match there counts only when it spans a join and starts
//     and ends where words did.
// Each run of base64 or hex in the line is decoded too, and read the same way when it decodes to text. A decoded image
// or other binary the gate knows is read through binaryText.mjs, as is anything after "base64," in a data: URI.
//
// It doesn't join a name split across lines, or spelled in leetspeak or in a lookalike outside the table below. The
// binary review (private/leakcheck/binaries.json) and the people who write the code still cover what no scan can see.
import { binaryKind, binaryText } from './binaryText.mjs';

const ENTITY = /&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos|nbsp));/gi;
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const codePoint = (n) => (n <= 0x10ffff ? String.fromCodePoint(n) : '');
const percent = (run) => {
  try {
    return decodeURIComponent(run);
  } catch {
    return Buffer.from(run.replace(/%/g, ''), 'hex').toString('latin1');
  }
};
const unescapeOnce = (text) =>
  text
    .replace(ENTITY, (_, dec, hex, name) => (name ? NAMED[name.toLowerCase()] : codePoint(dec ? Number(dec) : parseInt(hex, 16))))
    .replace(/\\u\{([0-9a-f]{1,6})\}/gi, (_, hex) => codePoint(parseInt(hex, 16)))
    .replace(/\\u([0-9a-f]{4})|\\x([0-9a-f]{2})/gi, (_, u, x) => String.fromCharCode(parseInt(u ?? x, 16)))
    .replace(/\\([0-9a-f]{1,6})\s?/gi, (_, hex) => codePoint(parseInt(hex, 16)))
    .replace(/(?:%[0-9a-f]{2})+/gi, percent);

/** The line with every escape decoded, again and again, so a doubly encoded name decodes too. */
export function unescape(text) {
  let out = text;
  for (let i = 0; i < 3; i++) {
    const next = unescapeOnce(out);
    if (next === out) break;
    out = next;
  }
  return out;
}

const LOOKALIKES = {
  а: 'a', в: 'B', е: 'e', ё: 'e', к: 'k', м: 'M', н: 'H', о: 'o', р: 'p', с: 'c', т: 'T', у: 'y', х: 'x', ѕ: 's', і: 'i', ї: 'i', ј: 'j', ӏ: 'l', ԁ: 'd', ԛ: 'q', ԝ: 'w', ү: 'y', һ: 'h',
  А: 'A', В: 'B', Е: 'E', Ё: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X', Ѕ: 'S', І: 'I', Ї: 'I', Ј: 'J', Ӏ: 'I', Ү: 'Y', Һ: 'H', Ԁ: 'D', Ԛ: 'Q', Ԝ: 'W',
  α: 'a', ε: 'e', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ω: 'w',
  Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X',
  օ: 'o', ս: 'u', ց: 'g', հ: 'h', ո: 'n', Օ: 'O', Ս: 'U',
  ı: 'i', ȷ: 'j', ɑ: 'a', ɡ: 'g', ɩ: 'i',
  ᴀ: 'a', ʙ: 'b', ᴄ: 'c', ᴅ: 'd', ᴇ: 'e', ꜰ: 'f', ɢ: 'g', ʜ: 'h', ɪ: 'i', ᴊ: 'j', ᴋ: 'k', ʟ: 'l', ᴍ: 'm', ɴ: 'n', ᴏ: 'o', ᴘ: 'p', ʀ: 'r', ꜱ: 's', ᴛ: 't', ᴜ: 'u', ᴠ: 'v', ᴡ: 'w', ʏ: 'y', ᴢ: 'z',
};
const LOOKALIKE = new RegExp('[' + Object.keys(LOOKALIKES).join('') + ']', 'g');
// Format characters (zero-width spaces and joiners, bidi controls, soft hyphens, tags), combining marks and variation
// selectors, plus the invisible fillers and blanks that are in neither class.
const INVISIBLE = /[\p{Cf}\p{M}\u034f\u115f\u1160\u17b4\u17b5\u180b-\u180f\u2800\u3164\uffa0]/gu;

/**
 * The line in NFKC, with no invisible characters or combining marks, and Latin letters for their lookalikes. A mark
 * written as its own character goes, so a name with marks stacked on it reads as the name, but a letter that is one
 * character with its accent stays as it is: the Spanish for camera is not a person's surname.
 */
export function fold(text) {
  return text.replace(INVISIBLE, '').normalize('NFKC').replace(LOOKALIKE, (c) => LOOKALIKES[c]);
}

const BETWEEN = /(?<=\p{L})[_.+\-\u00b7\u2010-\u2015\u2027]+(?=\p{L})/gu;
const JOIN = /(?<spelled>(?<![\p{L}\p{N}])\p{L}(?:[^\p{L}\p{N}\n]{1,3}\p{L}(?![\p{L}\p{N}])){3,})|(['"\x60])\s*\+\s*\2|\$\{\s*(['"\x60])\3\s*\}|(?<=\p{L})[_.+\-\u00b7\u2010-\u2015\u2027]+(?=\p{L})/gu;
const WORD = /[\p{L}\p{N}]/u;

/**
 * The line closed up: separators between letters, string concatenations and letters spelled out one at a time
 * removed. joins holds each place in the text where something was removed.
 */
function join(text) {
  let out = '';
  let last = 0;
  const joins = new Set();
  for (const m of text.matchAll(JOIN)) {
    out += text.slice(last, m.index);
    if (m.groups.spelled) {
      const letters = [...m.groups.spelled.replace(/[^\p{L}]/gu, '')];
      letters.forEach((l, i) => {
        if (i) joins.add(out.length);
        out += l;
      });
    } else joins.add(out.length);
    last = m.index + m[0].length;
  }
  return { text: out + text.slice(last), joins };
}

/**
 * The ways one piece of text is read: as written, unescaped, folded and spaced (plain), and closed up (joined). A match
 * in the joined reading counts only when it spans a join and starts and ends where words did, so a rule for bcd never
 * flags ab-cd.
 */
function reading(text) {
  const unescaped = unescape(text);
  const folded = fold(unescaped);
  return { plain: [...new Set([text, unescaped, folded, folded.replace(BETWEEN, ' ')])], joined: folded === text && !/[_.+\-'"\x60$\s]/.test(text) ? null : join(folded) };
}

const BASE64 = /[A-Za-z0-9+/_-]{8,}={0,2}/g;
const HEX = /(?<![0-9a-f])(?:[0-9a-f]{2}){4,}(?![0-9a-f])/gi;
/** Bytes as text when nearly all of it is printable, so random bytes are never read as words. */
const asText = (bytes) => {
  const s = bytes.toString('utf8');
  if (s.length < 4) return null;
  const printable = s.match(/[\p{L}\p{N}\p{P}\p{S}\p{Zs}\t]/gu)?.length ?? 0;
  return printable / s.length >= 0.9 ? s : null;
};

/** The texts encoded in a line: each base64 or hex run that decodes to text, or to a binary the gate can read. */
export function payloads(text) {
  const out = [];
  for (const m of text.matchAll(BASE64)) {
    const dataUri = text.slice(Math.max(0, m.index - 7), m.index) === 'base64,';
    for (let skip = 0; skip < (dataUri ? 1 : 4); skip++) {
      const bytes = Buffer.from(m[0].slice(skip), 'base64');
      if (dataUri || binaryKind(bytes)) {
        out.push(...binaryText(bytes));
        break;
      }
      const decoded = asText(bytes);
      if (decoded) out.push(decoded);
    }
  }
  for (const m of text.matchAll(HEX)) {
    const decoded = asText(Buffer.from(m[0], 'hex'));
    if (decoded) out.push(decoded);
  }
  return out;
}

/**
 * How many times each denylist rule ({ id, re, allow, skip }, re global) flags one line of a file, or one piece of a
 * binary's text: the most any one reading of the line has, plus the same for each payload encoded in it.
 */
export function countHits(rules, file, text) {
  const found = {};
  for (const { plain, joined } of [reading(text), ...payloads(text).map(reading)]) {
    for (const rule of rules) {
      if (file && rule.skip.has(file)) continue;
      let most = 0;
      for (const t of plain) {
        let n = 0;
        for (const m of t.matchAll(rule.re)) if (!rule.allow?.test(m[0])) n++;
        most = Math.max(most, n);
      }
      if (joined) {
        const { text: t, joins } = joined;
        const edge = (at) => at === 0 || at === t.length || joins.has(at) || !WORD.test(t[at - 1]) || !WORD.test(t[at]);
        let n = 0;
        for (const m of t.matchAll(rule.re)) {
          const end = m.index + m[0].length;
          const spans = [...joins].some((j) => j > m.index && j < end);
          if (spans && edge(m.index) && edge(end) && !rule.allow?.test(m[0])) n++;
        }
        most = Math.max(most, n);
      }
      if (most) found[rule.id] = (found[rule.id] ?? 0) + most;
    }
  }
  return found;
}
