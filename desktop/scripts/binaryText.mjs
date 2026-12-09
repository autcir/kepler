// The text a binary file carries besides its pixels and samples, for the leak gate (leakcheck.mjs): PNG text and ICC
// chunks, JPEG APP and comment segments, GIF comments, plain text and application blocks, RIFF (WebP, WAV) metadata
// chunks, MP4/M4A/MOV/AVIF/HEIC boxes other than the media data and sample tables, free and skip boxes included, every
// font table but the glyph outlines and metrics (TTF, OTF, WOFF, WOFF2, with name tables decoded, plus WOFF metadata and
// private data), the images inside .icns and .ico files and the text in any other entry, PDF strings and the text in
// Flate-compressed PDF streams, and every entry of a zip or gzip file. It also reads anything stored after the end of a
// PNG, JPEG, GIF, RIFF or .ico, any XMP packet anywhere in the file, and any Exif block in MP4-style media data. A file it
// can't parse gives every run of printable text in the file instead.
//
// binaryKind names the formats it reads. The leak gate refuses any other binary, because a format nobody parses is one
// whose compressed or encoded text the gate can't see. It can't see what an image or video shows either, which is why
// the leak gate also makes a person review every binary.
import { brotliDecompressSync, gunzipSync, inflateRawSync, inflateSync } from 'node:zlib';

/** At most 64 MiB out of any one decompression, so a crafted file can't exhaust memory. */
const LIMIT = { maxOutputLength: 1 << 26 };

/** Runs of at least 4 printable characters decoded as UTF-8, and runs of plain ASCII stored as UTF-16 either way round. */
const runs = (buf) => [
  ...buf.toString('utf8').split(/[\x00-\x08\x0e-\x1f\x7f\ufffd]+/).filter((s) => s.trim().length >= 4),
  ...[0, 1].flatMap((skip) => buf.subarray(skip, buf.length - ((buf.length - skip) % 2)).toString('utf16le').match(/[ -~]{4,}/g) ?? []),
];
const tag = (buf, at) => buf.toString('latin1', at, at + 4);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const isImage = (data) => data.subarray(0, 8).equals(PNG) || (data[0] === 0xff && data[1] === 0xd8);

/** The format of a binary file, by its first bytes, when it is one binaryText reads; otherwise null. */
export function binaryKind(buf) {
  if (buf.length < 8) return null;
  if (buf.subarray(0, 8).equals(PNG)) return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (tag(buf, 0) === 'GIF8') return 'gif';
  if (tag(buf, 0) === 'RIFF') return 'riff';
  if (tag(buf, 0) === 'icns') return 'icns';
  if (buf.readUInt32BE(0) === 0x00000100 && buf.readUInt16LE(4) > 0) return 'ico';
  if (tag(buf, 0) === 'wOFF') return 'woff';
  if (tag(buf, 0) === 'wOF2') return 'woff2';
  if (['\0\x01\0\0', 'OTTO', 'true'].includes(tag(buf, 0))) return 'sfnt';
  if (['ftyp', 'moov', 'mdat', 'free', 'wide', 'skip'].includes(tag(buf, 4))) return 'isobmff';
  if (buf.toString('latin1', 0, 5) === '%PDF-') return 'pdf';
  if (tag(buf, 0) === 'PK\x03\x04' || tag(buf, 0) === 'PK\x05\x06') return 'zip';
  if (buf[0] === 0x1f && buf[1] === 0x8b) return 'gzip';
  return null;
}

/** Every piece of text a binary file carries outside its image or media data, one string per piece. */
export function binaryText(buf, depth = 0) {
  const out = [];
  try {
    parse(buf, out, depth);
  } catch {
    out.push(...runs(buf));
  }
  for (const [start, end] of [['<x:xmpmeta', '</x:xmpmeta>'], ['<?xpacket begin', '<?xpacket end']]) {
    for (let at = buf.indexOf(start); at >= 0; at = buf.indexOf(start, at + 1)) {
      const stop = buf.indexOf(end, at);
      out.push(...runs(buf.subarray(at, stop < 0 ? at + 65536 : stop + end.length)));
    }
  }
  return [...new Set(out)];
}

/** What a file inside another file (a zip entry, a gzip stream) says: its text, or its binary text, read the same way. */
function inner(data, out, depth) {
  if (depth >= 4) throw new Error('nested too deep');
  if (data.includes(0) || binaryKind(data)) out.push(...binaryText(data, depth + 1));
  else out.push(...data.toString('utf8').split('\n'));
}

function parse(buf, out, depth) {
  const kind = binaryKind(buf);
  if (kind === 'png') return png(buf, out);
  if (kind === 'jpeg') return jpeg(buf, out);
  if (kind === 'gif') return gif(buf, out);
  if (kind === 'riff') return riff(buf, out, 12, Math.min(buf.length, 8 + buf.readUInt32LE(4)), true);
  if (kind === 'icns') return icns(buf, out);
  if (kind === 'ico') return ico(buf, out);
  if (kind === 'woff') return woff(buf, out);
  if (kind === 'woff2') return woff2(buf, out);
  if (kind === 'sfnt') return sfnt(buf, out);
  if (kind === 'isobmff') return boxes(buf, 0, buf.length, out);
  if (kind === 'pdf') return pdf(buf, out);
  if (kind === 'zip') return zip(buf, out, depth);
  if (kind === 'gzip') return inner(gunzipSync(buf, LIMIT), out, depth);
  out.push(...runs(buf));
}

function png(buf, out) {
  for (let at = 8; at + 8 <= buf.length; ) {
    const len = buf.readUInt32BE(at);
    const type = tag(buf, at + 4);
    const data = buf.subarray(at + 8, at + 8 + len);
    at += 12 + len;
    if (type === 'IDAT' || type === 'fdAT') continue;
    if (type === 'IEND') return out.push(...runs(buf.subarray(at)));
    const nul = data.indexOf(0);
    if (type === 'zTXt' || type === 'iCCP') out.push(data.toString('latin1', 0, nul), ...runs(inflateSync(data.subarray(nul + 2), LIMIT)));
    else if (type === 'iTXt') {
      const translated = data.indexOf(0, data.indexOf(0, nul + 3) + 1);
      const text = data.subarray(translated + 1);
      out.push(...runs(data.subarray(0, translated + 1)), ...runs(data[nul + 1] ? inflateSync(text, LIMIT) : text));
    } else out.push(...runs(data));
  }
}

/** A JPEG: every APP and comment segment, before and between scans, and anything after the end of the image. */
function jpeg(buf, out) {
  for (let at = 2; at + 4 <= buf.length; ) {
    if (buf[at] !== 0xff) throw new Error('not a JPEG marker');
    const marker = buf[at + 1];
    if (marker === 0xff) at++;
    else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) at += 2;
    else if (marker === 0xd9) return out.push(...runs(buf.subarray(at + 2)));
    else {
      const len = buf.readUInt16BE(at + 2);
      if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) out.push(...runs(buf.subarray(at + 4, at + 2 + len)));
      at += 2 + len;
      if (marker === 0xda) {
        while (at + 1 < buf.length && !(buf[at] === 0xff && buf[at + 1] !== 0 && (buf[at + 1] < 0xd0 || buf[at + 1] > 0xd7))) at++;
      }
    }
  }
}

/** A GIF: every extension block but graphic control, and anything after the trailer; never the image data. */
function gif(buf, out) {
  const subBlocks = (at, keep) => {
    while (buf[at]) {
      if (keep) out.push(...runs(buf.subarray(at + 1, at + 1 + buf[at])));
      at += 1 + buf[at];
    }
    return at + 1;
  };
  const table = (flags) => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
  for (let at = 13 + table(buf[10]); at < buf.length; ) {
    if (buf[at] === 0x3b) return out.push(...runs(buf.subarray(at + 1)));
    if (buf[at] === 0x21) at = subBlocks(at + 2, buf[at + 1] !== 0xf9);
    else if (buf[at] === 0x2c) at = subBlocks(at + 11 + table(buf[at + 9]), false);
    else throw new Error('not a GIF block');
  }
}

/** RIFF (WebP, WAV, AVI): every chunk but the image, audio and video data, the entries of each LIST, and what follows. */
function riff(buf, out, start, end, top = false) {
  const media = new Set(['data', 'VP8 ', 'VP8L', 'ALPH', 'ANMF', 'idx1']);
  for (let at = start; at + 8 <= end; ) {
    const id = tag(buf, at);
    const len = buf.readUInt32LE(at + 4);
    if (id === 'LIST') {
      if (tag(buf, at + 8) !== 'movi') riff(buf, out, at + 12, at + 8 + len);
    } else if (!media.has(id)) out.push(...runs(buf.subarray(at + 8, at + 8 + len)));
    at += 8 + len + (len & 1);
  }
  if (top) out.push(...runs(buf.subarray(end)));
}

/** ISO base media boxes (MP4, M4A, MOV, AVIF, HEIC): every box but the media data and the sample tables. */
function boxes(buf, start, end, out) {
  const containers = new Set(['moov', 'trak', 'mdia', 'minf', 'dinf', 'stbl', 'udta', 'edts', 'mvex', 'moof', 'traf', 'ilst', 'iprp', 'ipco', 'meta']);
  const media = new Set(['mdat', 'stts', 'stsc', 'stsz', 'stz2', 'stco', 'co64', 'stss', 'ctts', 'sdtp', 'sbgp', 'sgpd', 'saiz', 'saio', 'idat']);
  for (let at = start; at + 8 <= end; ) {
    let size = buf.readUInt32BE(at);
    const type = tag(buf, at + 4);
    let head = 8;
    if (size === 1) {
      size = Number(buf.readBigUInt64BE(at + 8));
      head = 16;
    } else if (size === 0) size = end - at;
    if (size < head || at + size > end) throw new Error('bad box');
    let body = at + head;
    if (type === 'meta' && tag(buf, body + 4) !== 'hdlr') body += 4;
    if (containers.has(type)) boxes(buf, body, at + size, out);
    else if (!media.has(type)) out.push(...runs(buf.subarray(body, at + size)));
    else if (type === 'mdat' || type === 'idat') exif(buf.subarray(body, at + size), out);
    at += size;
  }
}

/** An Exif block stored as an item in media data (AVIF, HEIC): the text in the 64 KiB after its header. */
function exif(buf, out) {
  for (let at = buf.indexOf('Exif\0\0'); at >= 0; at = buf.indexOf('Exif\0\0', at + 1)) out.push(...runs(buf.subarray(at, at + 65536)));
}

/** An .icns: the images inside it read as images, and every other entry as text. */
function icns(buf, out) {
  for (let at = 8; at + 8 <= buf.length; ) {
    const len = buf.readUInt32BE(at + 4);
    if (len < 8) throw new Error('bad icns entry');
    const data = buf.subarray(at + 8, at + len);
    out.push(...(isImage(data) ? binaryText(data) : runs(data)));
    at += len;
  }
}

/** An .ico: PNG entries read as images, bitmap entries as text, and anything outside the entries. */
function ico(buf, out) {
  const count = buf.readUInt16LE(4);
  let end = 6 + count * 16;
  for (let i = 0; i < count; i++) {
    const size = buf.readUInt32LE(6 + i * 16 + 8);
    const offset = buf.readUInt32LE(6 + i * 16 + 12);
    const data = buf.subarray(offset, offset + size);
    out.push(...(isImage(data) ? binaryText(data) : runs(data)));
    end = Math.max(end, offset + size);
  }
  out.push(...runs(buf.subarray(end)));
}

/** Tables that hold only glyph outlines, metrics and bitmaps, which the gate skips in a font. Every other table is read. */
const GLYPHS = new Set(['glyf', 'loca', 'gvar', 'hmtx', 'vmtx', 'hdmx', 'CBDT', 'EBDT', 'sbix', 'CFF2']);
/** One font table: its strings decoded when it is the name table, otherwise its printable runs unless it holds glyphs. */
function table(id, data, out) {
  if (id === 'name') names(data, out);
  else if (!GLYPHS.has(id)) out.push(...runs(data));
}

/** A TrueType or OpenType font: every table but the glyphs, and anything outside the tables. */
function sfnt(buf, out) {
  let end = 12 + buf.readUInt16BE(4) * 16;
  for (let i = 0; i < buf.readUInt16BE(4); i++) {
    const rec = 12 + i * 16;
    const offset = buf.readUInt32BE(rec + 8);
    const length = buf.readUInt32BE(rec + 12);
    table(tag(buf, rec), buf.subarray(offset, offset + length), out);
    end = Math.max(end, offset + length);
  }
  out.push(...runs(buf.subarray(end)));
}

function names(table, out) {
  const strings = table.readUInt16BE(4);
  for (let i = 0; i < table.readUInt16BE(2); i++) {
    const rec = 6 + i * 12;
    const start = strings + table.readUInt16BE(rec + 10);
    const raw = table.subarray(start, start + table.readUInt16BE(rec + 8));
    out.push(table.readUInt16BE(rec) === 1 ? raw.toString('latin1') : Buffer.from(raw).swap16().toString('utf16le'));
  }
}

/** A WOFF font: every table but the glyphs, decompressed, its metadata and its private data. */
function woff(buf, out) {
  for (let i = 0; i < buf.readUInt16BE(12); i++) {
    const rec = 44 + i * 20;
    const [offset, length, original] = [buf.readUInt32BE(rec + 4), buf.readUInt32BE(rec + 8), buf.readUInt32BE(rec + 12)];
    const data = buf.subarray(offset, offset + length);
    table(tag(buf, rec), length < original ? inflateSync(data, LIMIT) : data, out);
  }
  const meta = buf.readUInt32BE(24);
  if (meta) out.push(...runs(inflateSync(buf.subarray(meta, meta + buf.readUInt32BE(28)), LIMIT)));
  const priv = buf.readUInt32BE(36);
  if (priv) out.push(...runs(buf.subarray(priv, priv + buf.readUInt32BE(40))));
}

/** The four-letter tags of WOFF2's known tables, by the index its table directory stores (WOFF2 spec, 5.1). */
const WOFF2_TAGS = 'cmap head hhea hmtx maxp name OS/2 post cvt  fpgm glyf loca prep CFF  VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG  sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill'.match(/.{4}\s?/g).map((t) => t.slice(0, 4));

/** A WOFF2 font: every table but the glyphs, from the one Brotli stream all its tables share, its metadata and its private data. */
function woff2(buf, out) {
  if (tag(buf, 4) === 'ttcf') throw new Error('a font collection is read as plain text');
  let at = 48;
  const base128 = () => {
    let n = 0;
    for (let i = 0; i < 5; i++) {
      const b = buf[at++];
      n = n * 128 + (b & 0x7f);
      if (!(b & 0x80)) return n;
    }
    throw new Error('bad UIntBase128');
  };
  const tables = [];
  let offset = 0;
  for (let i = 0; i < buf.readUInt16BE(12); i++) {
    const flags = buf[at++];
    const known = flags & 0x3f;
    const id = known === 63 ? tag(buf, (at += 4) - 4) : WOFF2_TAGS[known];
    const transformed = known === 10 || known === 11 ? flags >> 6 === 0 : flags >> 6 !== 0;
    let length = base128();
    if (transformed) length = base128();
    tables.push([id, offset, length]);
    offset += length;
  }
  const data = brotliDecompressSync(buf.subarray(at, at + buf.readUInt32BE(20)), LIMIT);
  for (const [id, start, length] of tables) table(id, data.subarray(start, start + length), out);
  const meta = buf.readUInt32BE(28);
  if (meta) out.push(...runs(brotliDecompressSync(buf.subarray(meta, meta + buf.readUInt32BE(32)), LIMIT)));
  const priv = buf.readUInt32BE(40);
  if (priv) out.push(...runs(buf.subarray(priv, priv + buf.readUInt32BE(44))));
}

/** A PDF: its printable runs, its hex and literal strings decoded, and the same for every Flate-compressed stream. */
function pdf(buf, out) {
  const strings = (data) => {
    out.push(...runs(data));
    const text = data.toString('latin1');
    for (const m of text.matchAll(/<([0-9a-f\s]{8,})>/gi)) {
      const bytes = Buffer.from(m[1].replace(/\s/g, ''), 'hex');
      out.push(...(bytes[0] === 0xfe && bytes[1] === 0xff ? [Buffer.from(bytes.subarray(2)).swap16().toString('utf16le')] : runs(bytes)));
    }
    for (const m of text.matchAll(/\(((?:\\.|[^\\()])*)\)/gs)) {
      const raw = Buffer.from(m[1].replace(/\\([0-7]{1,3}|.)/gs, (_, e) => (/^[0-7]/.test(e) ? String.fromCharCode(parseInt(e, 8)) : ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[e] ?? e))), 'latin1');
      out.push(raw[0] === 0xfe && raw[1] === 0xff ? Buffer.from(raw.subarray(2, raw.length - (raw.length % 2))).swap16().toString('utf16le') : raw.toString('latin1'));
    }
  };
  strings(buf);
  for (let at = buf.indexOf('stream'); at >= 0; at = buf.indexOf('stream', at + 6)) {
    if (buf.toString('latin1', at - 3, at) === 'end') continue;
    let start = at + 6;
    if (buf[start] === 0x0d) start++;
    if (buf[start] === 0x0a) start++;
    const stop = buf.indexOf('endstream', start);
    if (stop < 0) break;
    try {
      strings(inflateSync(buf.subarray(start, stop), LIMIT));
    } catch {
      // Not Flate, or not complete: its raw bytes were read above.
    }
    at = stop;
  }
}

/** A zip (and .docx, .xlsx, .jar and the like): every entry's name and contents, and the archive's printable runs. */
function zip(buf, out, depth) {
  out.push(...runs(buf));
  for (let at = buf.indexOf('PK\x03\x04'); at >= 0 && at + 30 <= buf.length; at = buf.indexOf('PK\x03\x04', at + 4)) {
    const method = buf.readUInt16LE(at + 8);
    let size = buf.readUInt32LE(at + 18);
    const nameLength = buf.readUInt16LE(at + 26);
    const start = at + 30 + nameLength + buf.readUInt16LE(at + 28);
    out.push(buf.toString('utf8', at + 30, at + 30 + nameLength));
    if (buf.readUInt16LE(at + 6) & 0x08 || !size) {
      const next = buf.indexOf('PK', start);
      size = (next < 0 ? buf.length : next) - start;
    }
    const data = buf.subarray(start, start + size);
    if (method === 0) inner(data, out, depth);
    else if (method === 8) inner(inflateRawSync(data, LIMIT), out, depth);
    else throw new Error('a zip entry compressed in a way the gate can not read');
  }
}
