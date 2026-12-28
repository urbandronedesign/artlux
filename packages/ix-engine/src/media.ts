// What a file of the project is, from its first bytes. The engine stops the WHOLE room when one file cannot be opened
// (runtime.rs draw_sources gives up the frame), so a file is looked at before the engine hears of it.
import { closeSync, fstatSync, openSync, readSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { LARGEST } from './translate.ts';
import type { Media, MediaOf } from './translate.ts';

type Known = Omit<Media, 'path' | 'version'>;
/** The proportions, for a strip that reads a line on it. */
const wide = (w: number, h: number) => w && h ? { wide: w / h } : {};
interface Box { type: string; from: number; to: number }
const HAP: Record<string, boolean> = { Hap1: false, HapY: false, Hap5: true, Hap7: true, HapA: true };
const MP4 = ['avc1', 'avc3', 'hvc1', 'hev1'], MAX_MOOV = 256 << 20;

function* boxes(b: Buffer, from = 0, to = b.length): Generator<Box> {
  for (let p = from; p + 8 <= to;) {
    let size = b.readUInt32BE(p), head = 8;
    if (size === 1 && p + 16 <= to) { size = Number(b.readBigUInt64BE(p + 8)); head = 16; } else if (size === 0) size = to - p;
    if (size < head || p + size > to) return;
    yield { type: b.toString('latin1', p + 4, p + 8), from: p + head, to: p + size };
    p += size;
  }
}
const child = (b: Buffer, of: Box | undefined, type: string): Box | undefined => { if (of) for (const x of boxes(b, of.from, of.to)) if (x.type === type) return x; return undefined; };

function film(fd: number, length: number): Known | string {
  const head = Buffer.alloc(16);
  // A film has a handful of boxes at the top.
  for (let at = 0, i = 0; at + 8 <= length && i < 10_000; i++) {
    if (readSync(fd, head, 0, 16, at) < 8) break;
    const type = head.toString('latin1', 4, 8);
    let size = head.readUInt32BE(0);
    if (size === 1) size = Number(head.readBigUInt64BE(8)); else if (size === 0) size = length - at;
    if (type === 'moof') return 'is a film in fragments: export it as a normal MP4';
    if (size < 8 || at + size > length) return 'is not complete';
    if (type !== 'moov') { at += size; continue; }
    if (size > MAX_MOOV) return 'is not a film that can be read';
    const b = Buffer.alloc(size);
    if (readSync(fd, b, 0, size, at) !== size) return 'is not complete';
    for (const trak of boxes(b, 8)) {
      const mdia = trak.type === 'trak' ? child(b, trak, 'mdia') : undefined, hdlr = child(b, mdia, 'hdlr');
      if (!hdlr || b.toString('latin1', hdlr.from + 8, hdlr.from + 12) !== 'vide') continue;
      const stbl = child(b, child(b, mdia, 'minf'), 'stbl'), stsd = child(b, stbl, 'stsd'), stts = child(b, stbl, 'stts'), mdhd = child(b, mdia, 'mdhd');
      if (!stsd || !stts || !mdhd) return 'is not a film that can be read';
      const codec = b.toString('latin1', stsd.from + 12, stsd.from + 16);
      // The entry: 8 bytes of head, 24 of other things, width, height; its boxes begin at 86.
      const entry = stsd.from + 8, w = b.readUInt16BE(entry + 32), h = b.readUInt16BE(entry + 34);
      if (Math.max(w, h) > LARGEST) return tooLarge(w, h);
      if (MP4.includes(codec) && !child(b, { type: codec, from: entry + 86, to: entry + b.readUInt32BE(entry) }, codec[0] === 'a' ? 'avcC' : 'hvcC')) return 'is a film without the settings of its codec';
      if (MP4.includes(codec)) return { kind: 'mp4', alpha: false, ...wide(w, h) };
      const alpha = Object.hasOwn(HAP, codec) ? HAP[codec]! : null;
      if (alpha === null) return `is a film of the kind "${codec}": the engine plays H.264, H.265 and HAP (not HAP Q Alpha)`;
      // As mov.rs counts: images ÷ time. The middle of the last image is the last safe moment.
      const scale = b.readUInt32BE(mdhd.from + (b[mdhd.from] === 1 ? 20 : 12));
      let n = 0, time = 0;
      for (let i = 0, p = stts.from + 8, m = b.readUInt32BE(stts.from + 4); i < m; i++, p += 8) { n += b.readUInt32BE(p); time += b.readUInt32BE(p) * b.readUInt32BE(p + 4); }
      return n && time && scale ? { kind: 'hap', alpha, lastMs: (n - 0.5) * time / n / scale * 1000, ...wide(w, h) } : 'has no images';
    }
    return 'has no picture track';
  }
  return 'is not a film or an image';
}

const tooLarge = (w: number, h: number) => `is ${w} × ${h}: the largest is ${LARGEST} pixels each way`;
/** Looks at the frame of an image file, not at its pixels: broken ones are nearly always cut off, or are something else. */
function image(fd: number, length: number, b: Buffer, n: number): Known | string | null {
  const sized = (w: number, h: number, alpha: boolean): Known | string => !w || !h ? 'is not complete' : Math.max(w, h) > LARGEST ? tooLarge(w, h) : { kind: 'image', alpha, ...wide(w, h) };
  const at = (p: number, m: number) => { const h = Buffer.alloc(m); return readSync(fd, h, 0, m, p) === m ? h : null; };
  if (n > 25 && b.readUInt32BE(0) === 0x89504e47) {
    let pixels = false;
    // Very many small pieces: enough is enough.
    for (let p = 8, i = 0; i < 1000; i++) {
      const h = at(p, 8), type = h?.toString('latin1', 4, 8) ?? '';
      if (!h || p + 12 + h.readUInt32BE(0) > length) return 'is not complete';
      if (!/^[A-Za-z]{4}$/.test(type)) return 'is a damaged image';
      if (type === 'IDAT') pixels = true;
      if (type === 'IEND') { if (!pixels) return 'is a damaged image'; break; }
      p += 12 + h.readUInt32BE(0);
    }
    return sized(b.readUInt32BE(16), b.readUInt32BE(20), b[25] !== 0 && b[25] !== 2);
  }
  if (n > 3 && b[0] === 0xff && b[1] === 0xd8) {
    // As for a PNG: a file from somebody else must not hold up the app.
    for (let p = 2, i = 0; i < 10_000; i++) {
      const h = at(p, 9), m = h?.[1] ?? 0;
      if (!h) return 'is not complete';
      if (h[0] !== 0xff) return 'is a damaged image';
      // Fill bytes, however many: read in one piece.
      if (m === 0xff) { const c = Buffer.alloc(65536), k = readSync(fd, c, 0, c.length, p); let f = 1; while (f < k && c[f] === 0xff) f++; p += f - 1; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return sized(h.readUInt16BE(7), h.readUInt16BE(5), false);
      p += 2 + h.readUInt16BE(2);
    }
    return 'is a damaged image';
  }
  if (n >= 30 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    if (b.readUInt32LE(4) + 8 > length) return 'is not complete';
    const type = b.toString('latin1', 12, 16);
    if (type === 'VP8 ') return sized(b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff, false);
    if (type === 'VP8L') { const x = b.readUInt32LE(21); return sized((x & 0x3fff) + 1, (x >>> 14 & 0x3fff) + 1, true); }
    return sized(b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1, true);
  }
  return null;
}

/** `path` is absolute. A text says why it cannot be shown, and goes after the name of the file. */
export function probe(path: string): Known | string {
  let fd = -1;
  try {
    fd = openSync(path, 'r');
    const b = Buffer.alloc(32), n = readSync(fd, b, 0, 32, 0);
    const length = fstatSync(fd).size;
    return image(fd, length, b, n) ?? film(fd, length);
  } catch (e) {
    /* The message of the system holds the whole path, and this text goes to others. */ const { code } = e as NodeJS.ErrnoException; return code === 'ENOENT' ? 'is missing' : `cannot be read (${code ?? 'it is damaged'})`;
  } finally { if (fd >= 0) closeSync(fd); }
}

/** The engine knows a file by the letters of its path and keeps what it read, so a replaced file needs another path: the same
 * place with `\.` and `\\.` in it, as the digits of the version. Short, and never the same twice. */
const spelled = (path: string, version: number) => version ? dirname(path) + [...version.toString(2)].map(d => (d === '1' ? sep + sep : sep) + '.').join('') + sep + basename(path) : path;

/** Files of one project folder. Asked for each film in every frame, so the answer is kept and the file looked at once a second:
 * a file that is replaced while the piece runs is seen. `mark` says that the engine could not open a file after all. */
export function mediaIn(folder: string, now: () => number): MediaOf & { mark(path: string, why: string): void } {
  const known = new Map<string, { at: number; stamp: string; next: string; version: number; is: Media | string }>();
  const stamp = (p: string) => { try { const s = statSync(p); return `${s.size}/${s.mtimeMs}/${s.ino}`; } catch { return ''; } };
  const media = (file: string): Media | string => {
    const path = resolve(folder, file), had = known.get(path), t = now();
    if (had && t - had.at < 1000) return had.is;
    // A project can come from somebody else: it reads nothing outside its own folder. (On macOS and Linux C:/x is no absolute path, but no file of a project either.)
    const inside = relative(resolve(folder), path);
    if (!inside || inside.startsWith('..') || isAbsolute(inside) || /^[a-z]:/i.test(file)) return `${file} is not in the project folder.`;
    const s = stamp(path);
    // A change counts when it is still the same a second later: a large file takes its time to be copied.
    if (had && (had.stamp === s || had.next !== s)) { had.at = t; had.next = s; return had.is; }
    const p = probe(path), version = had ? had.version + 1 : 0, is = typeof p === 'string' ? `${file} ${p}: black there.` : { path: spelled(path, version), ...p, version };
    // Held by another program: nothing about the file will change when it is let go.
    known.set(path, { at: t, stamp: typeof p === 'string' && p.startsWith('cannot be read') ? '?' : s, next: s, version, is });
    return is;
  };
  return Object.assign(media, { mark: (path: string, why: string) => { const p = resolve(path), s = stamp(p); known.set(p, { at: now(), stamp: s, next: s, version: known.get(p)?.version ?? 0, is: why }); } });
}
