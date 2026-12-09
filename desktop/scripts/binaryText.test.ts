import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync, deflateSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { binaryKind, binaryText } from './binaryText.mjs';

const NAME = 'Zed Quokka';
const HIDDEN = 'Pixel Payload';
const u32 = (n: number) => Buffer.from([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const u16 = (n: number) => Buffer.from([n >>> 8, n & 255]);
const le32 = (n: number) => Buffer.from([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24]);
const chunk = (type: string, data: Buffer) => Buffer.concat([u32(data.length), Buffer.from(type, 'latin1'), data, u32(0)]);
const box = (type: string, ...body: Buffer[]) => {
  const data = Buffer.concat(body);
  return Buffer.concat([u32(8 + data.length), Buffer.from(type, 'latin1'), data]);
};
const png = (...chunks: Buffer[]) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', Buffer.alloc(13)), ...chunks, chunk('IDAT', Buffer.from(HIDDEN)), chunk('IEND', Buffer.alloc(0))]);
const has = (texts: string[], text: string) => texts.some((t) => t.includes(text));

describe('binaryText', () => {
  it('reads PNG text, compressed text, international text and ICC chunks, but not the pixels', () => {
    for (const c of [
      chunk('tEXt', Buffer.from('Author\0' + NAME, 'latin1')),
      chunk('zTXt', Buffer.concat([Buffer.from('Comment\0\0'), deflateSync(NAME)])),
      chunk('iTXt', Buffer.concat([Buffer.from('XML:com.adobe.xmp\0\x01\0en\0\0'), deflateSync(NAME)])),
      chunk('iTXt', Buffer.from('Title\0\0\0\0\0' + NAME)),
      chunk('iCCP', Buffer.concat([Buffer.from('ICC\0\0'), deflateSync(Buffer.from('desc ' + NAME))])),
      chunk('eXIf', Buffer.from('MM\0*' + NAME)),
    ]) {
      const texts = binaryText(png(c));
      expect(has(texts, NAME)).toBe(true);
      expect(has(texts, HIDDEN)).toBe(false);
    }
  });

  it('reads JPEG comments and APP segments, but not the scan', () => {
    const seg = (marker: number, text: string) => Buffer.concat([Buffer.from([0xff, marker]), u16(2 + Buffer.byteLength(text)), Buffer.from(text)]);
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe1, 'Exif\0\0MM\0*Artist ' + NAME), seg(0xfe, 'by ' + NAME), seg(0xda, 'scan'), Buffer.from(HIDDEN), Buffer.from([0xff, 0xd9])]);
    const texts = binaryText(jpeg);
    expect(texts.filter((t) => t.includes(NAME)).length).toBeGreaterThanOrEqual(2);
    expect(has(texts, HIDDEN)).toBe(false);
  });

  it('reads MP4 and M4A tags, but not the media data', () => {
    const mp4 = Buffer.concat([
      box('ftyp', Buffer.from('M4A isom')),
      box('moov', box('udta', box('meta', Buffer.alloc(4), box('hdlr', Buffer.alloc(20)), box('ilst', box('\xa9ART', box('data', Buffer.alloc(8), Buffer.from(NAME))))))),
      box('mdat', Buffer.from(HIDDEN)),
    ]);
    const texts = binaryText(mp4);
    expect(has(texts, NAME)).toBe(true);
    expect(has(texts, HIDDEN)).toBe(false);
  });

  it('reads GIF comments and WebP XMP, but not the image data', () => {
    const gif = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(7), Buffer.from([0x21, 0xfe, NAME.length]), Buffer.from(NAME), Buffer.from([0, 0x2c]), Buffer.alloc(9), Buffer.from([2, HIDDEN.length]), Buffer.from(HIDDEN), Buffer.from([0, 0x3b])]);
    expect(has(binaryText(gif), NAME)).toBe(true);
    expect(has(binaryText(gif), HIDDEN)).toBe(false);
    const xmp = Buffer.from('<rdf:li>' + NAME + '</rdf:li>');
    const body = Buffer.concat([Buffer.from('WEBP'), Buffer.from('VP8 '), le32(HIDDEN.length + 1), Buffer.from(HIDDEN + ' '), Buffer.from('XMP '), le32(xmp.length), xmp]);
    const webp = Buffer.concat([Buffer.from('RIFF'), le32(body.length), body]);
    expect(has(binaryText(webp), NAME)).toBe(true);
    expect(has(binaryText(webp), HIDDEN)).toBe(false);
  });

  it('reads the images inside .ico and .icns files', () => {
    const inner = png(chunk('tEXt', Buffer.from('Author\0' + NAME)));
    const ico = Buffer.concat([Buffer.from([0, 0, 1, 0, 1, 0]), Buffer.alloc(8), Buffer.from([inner.length & 255, (inner.length >> 8) & 255, (inner.length >> 16) & 255, 0]), Buffer.from([22, 0, 0, 0]), inner]);
    expect(has(binaryText(ico), NAME)).toBe(true);
    const entry = Buffer.concat([Buffer.from('ic07'), u32(8 + inner.length), inner]);
    expect(has(binaryText(Buffer.concat([Buffer.from('icns'), u32(8 + entry.length), entry])), NAME)).toBe(true);
  });

  it('reads font name tables, UTF-16 included, from TrueType and from the shipped WOFF2 fonts', () => {
    const utf16 = Buffer.from(NAME, 'utf16le').swap16();
    const name = Buffer.concat([u16(0), u16(1), u16(18), u16(3), u16(1), u16(0x409), u16(9), u16(utf16.length), u16(0), utf16]);
    const ttf = Buffer.concat([Buffer.from([0, 1, 0, 0]), u16(1), Buffer.alloc(6), Buffer.from('name'), u32(0), u32(28), u32(name.length), name]);
    expect(binaryText(ttf)).toContain(NAME);
    const inter = binaryText(readFileSync(join(import.meta.dirname, '../src/renderer/src/assets/fonts/InterVariable.woff2')));
    expect(inter).toContain('Inter Variable');
  });

  it('finds an XMP packet anywhere, and falls back to every printable run for a format it does not know', () => {
    expect(has(binaryText(Buffer.concat([Buffer.from([0, 1, 2, 3]), Buffer.from('<x:xmpmeta><dc:creator>' + NAME + '</dc:creator></x:xmpmeta>'), Buffer.alloc(4)])), NAME)).toBe(true);
    expect(has(binaryText(Buffer.concat([Buffer.from('%PDF-1.7\0'), Buffer.from('/Author (' + NAME + ')')])), NAME)).toBe(true);
    expect(has(binaryText(Buffer.concat([Buffer.from([0, 0, 0, 0]), Buffer.from(NAME, 'utf16le')])), NAME)).toBe(true);
  });
});

describe('binaryText, past the end and inside containers', () => {
  const seg = (marker: number, text: string) => Buffer.concat([Buffer.from([0xff, marker]), u16(2 + Buffer.byteLength(text)), Buffer.from(text)]);
  const gif = (...blocks: Buffer[]) => Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(7), ...blocks, Buffer.from([0x2c]), Buffer.alloc(9), Buffer.from([2, HIDDEN.length]), Buffer.from(HIDDEN), Buffer.from([0, 0x3b])]);
  const ico = (entry: Buffer) => Buffer.concat([Buffer.from([0, 0, 1, 0, 1, 0]), Buffer.alloc(8), le32(entry.length), le32(22), entry]);

  it('reads anything stored after the end of a PNG, JPEG, GIF, RIFF or .ico', () => {
    expect(has(binaryText(Buffer.concat([png(), Buffer.from(NAME)])), NAME)).toBe(true);
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xda, 'scan'), Buffer.from(HIDDEN), Buffer.from([0xff, 0xd9]), Buffer.from(NAME)]);
    expect(has(binaryText(jpeg), NAME)).toBe(true);
    expect(has(binaryText(jpeg), HIDDEN)).toBe(false);
    expect(has(binaryText(Buffer.concat([gif(), Buffer.from(NAME)])), NAME)).toBe(true);
    const body = Buffer.concat([Buffer.from('WEBP'), Buffer.from('VP8 '), le32(HIDDEN.length + 1), Buffer.from(HIDDEN + ' ')]);
    expect(has(binaryText(Buffer.concat([Buffer.from('RIFF'), le32(body.length), body, Buffer.from(NAME)])), NAME)).toBe(true);
    expect(has(binaryText(Buffer.concat([ico(png()), Buffer.from(NAME)])), NAME)).toBe(true);
  });

  it('reads JPEG segments between scans, GIF plain text blocks, MP4 free boxes and the bitmaps in an .ico', () => {
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xda, 'scan'), Buffer.from(HIDDEN), seg(0xfe, 'by ' + NAME), seg(0xda, 'scan'), Buffer.from(HIDDEN), Buffer.from([0xff, 0xd9])]);
    expect(has(binaryText(jpeg), NAME)).toBe(true);
    expect(has(binaryText(jpeg), HIDDEN)).toBe(false);
    const text = gif(Buffer.from([0x21, 0x01, 12]), Buffer.alloc(12), Buffer.from([NAME.length]), Buffer.from(NAME), Buffer.from([0]));
    expect(has(binaryText(text), NAME)).toBe(true);
    expect(has(binaryText(text), HIDDEN)).toBe(false);
    expect(has(binaryText(Buffer.concat([box('ftyp', Buffer.from('isom')), box('free', Buffer.from(NAME)), box('mdat', Buffer.from(HIDDEN))])), NAME)).toBe(true);
    expect(has(binaryText(ico(Buffer.concat([le32(40), Buffer.alloc(36), Buffer.from(NAME)]))), NAME)).toBe(true);
  });

  it('reads every font table but the glyphs, and the private data of a WOFF', () => {
    const tables = [['glyf', Buffer.from(HIDDEN)], ['meta', Buffer.from(NAME)]] as const;
    let offset = 12 + tables.length * 16;
    const dir = tables.map(([id, data]) => {
      const rec = Buffer.concat([Buffer.from(id), u32(0), u32(offset), u32(data.length)]);
      offset += data.length;
      return rec;
    });
    const ttf = Buffer.concat([Buffer.from([0, 1, 0, 0]), u16(tables.length), Buffer.alloc(6), ...dir, ...tables.map(([, d]) => d)]);
    expect(has(binaryText(ttf), NAME)).toBe(true);
    expect(has(binaryText(ttf), HIDDEN)).toBe(false);
    const header = Buffer.alloc(44);
    header.write('wOFF', 0, 'latin1');
    header.writeUInt32BE(44, 36);
    header.writeUInt32BE(NAME.length, 40);
    expect(has(binaryText(Buffer.concat([header, Buffer.from(NAME)])), NAME)).toBe(true);
  });

  it('reads PDF strings in every encoding, and the text of Flate-compressed streams', () => {
    const stream = (text: string) => Buffer.concat([Buffer.from('1 0 obj << /Filter /FlateDecode >>\nstream\n'), deflateSync(text), Buffer.from('\nendstream\nendobj\n')]);
    const utf16 = Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(NAME, 'utf16le').swap16()]).toString('hex');
    for (const pdf of [stream('BT (' + NAME + ') Tj ET'), Buffer.from('<< /Author <' + utf16 + '> >>'), Buffer.from('<< /Title (Zed\\040Quokka) >>')]) {
      expect(has(binaryText(Buffer.concat([Buffer.from('%PDF-1.7\n%\xe2\xe3\n', 'latin1'), pdf])), NAME)).toBe(true);
    }
  });

  it('reads every entry of a zip or gzip file, stored or deflated', () => {
    const entry = (name: string, data: Buffer, method: number) => {
      const head = Buffer.alloc(30);
      head.write('PK\x03\x04', 0, 'latin1');
      head.writeUInt16LE(method, 8);
      head.writeUInt32LE(data.length, 18);
      head.writeUInt16LE(name.length, 26);
      return Buffer.concat([head, Buffer.from(name), data]);
    };
    const zip = Buffer.concat([entry('notes.txt', deflateRawSync('by ' + NAME), 8), entry('shot.png', png(chunk('tEXt', Buffer.from('Author\0' + NAME))), 0)]);
    expect(binaryText(zip).filter((t) => t.includes(NAME)).length).toBeGreaterThanOrEqual(2);
    expect(has(binaryText(gzipSync('by ' + NAME)), NAME)).toBe(true);
  });

  it('names the formats it reads, and nothing else', () => {
    expect(binaryKind(png())).toBe('png');
    expect(binaryKind(Buffer.from('%PDF-1.7\n'))).toBe('pdf');
    expect(binaryKind(gzipSync('x'))).toBe('gzip');
    expect(binaryKind(Buffer.from([0, 1, 2, 3, 4, 5, 6, 7, 8]))).toBeNull();
    expect(binaryKind(Buffer.from('SQLite format 3\0'))).toBeNull();
  });
});
