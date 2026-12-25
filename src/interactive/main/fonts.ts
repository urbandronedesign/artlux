// What stands inside a font file, and one font of this PC brought into the project. Plain functions on bytes: the window hands them over (renderer/fonts.ts), and nothing in them is run.
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import type { Brought, PcFont } from '../preload/bridge.ts';
import type { Facts } from './facts.ts';

export const FONTS = 'assets/fonts';
/** The largest ones hold all signs of Chinese and Japanese: about 40 MB. */
const MOST = 100 << 20, MOST_TABLES = 512, MOST_FACES = 256;
/** In the words of the node that reads it (packages/ix-draw/src/core/files.ts). */
const NO = 'This is no font. TTF, OTF, WOFF and WOFF2 work.', CUT = 'This font is not complete. Copy it again.', LARGE = 'This font is too large.';
interface Table { tag: string; from: number; size: number; /** WOFF: how long it is when it is unpacked. */ whole?: number }
class Wrong extends Error {}
/** The browser has the last word: some fonts look whole and it refuses them all the same, and on the wall that would be found too late. The app gives the way to ask it; without one, or without an answer, a font counts as good. */
let browser: ((font: Uint8Array) => Promise<boolean>) | null = null;
export const askBrowser = (f: typeof browser): void => { browser = f; };

const need = (b: Buffer, from: number, n: number) => { if (from + n > b.length) throw new Wrong(CUT); };
/** Where the parts of one font lie. `at`: of a collection, where that one begins. */
function tables(b: Buffer, at = 0): Table[] {
  need(b, at, 12);
  const woff = b.toString('latin1', at, at + 4) === 'wOFF', n = b.readUInt16BE(at + (woff ? 12 : 4)), step = woff ? 20 : 16, first = at + (woff ? 44 : 12);
  if (!n || n > MOST_TABLES) throw new Wrong(NO);
  need(b, first, n * step);
  const all = Array.from({ length: n }, (_, i): Table => { const p = first + i * step, tag = b.toString('latin1', p, p + 4); return woff ? { tag, from: b.readUInt32BE(p + 4), size: b.readUInt32BE(p + 8), whole: b.readUInt32BE(p + 12) } : { tag, from: b.readUInt32BE(p + 8), size: b.readUInt32BE(p + 12) }; });
  for (const t of all) need(b, t.from, t.size);
  if (!['cmap', 'head'].every(x => all.some(t => t.tag === x))) throw new Wrong(NO);
  return all;
}
const inside = (b: Buffer, all: Table[], tag: string): Buffer => {
  const t = all.find(x => x.tag === tag);
  if (!t) return Buffer.alloc(0);
  const raw = b.subarray(t.from, t.from + t.size);
  return t.whole !== undefined && t.whole !== t.size ? inflateSync(raw, { maxOutputLength: 1 << 20 }) : raw;
};
/** By number: 1 and 16 the family, 2 and 17 the style, 6 the name that is the same in all languages. English first. */
function names(t: Buffer): Map<number, string> {
  const out = new Map<number, string>(), best = new Map<number, number>();
  if (t.length < 6) return out;
  const n = t.readUInt16BE(2), store = t.readUInt16BE(4);
  for (let i = 0, p = 6; i < n && p + 12 <= t.length; i++, p += 12) {
    const platform = t.readUInt16BE(p), language = t.readUInt16BE(p + 4), id = t.readUInt16BE(p + 6), size = t.readUInt16BE(p + 8), from = store + t.readUInt16BE(p + 10), rank = platform === 3 ? (language === 0x409 ? 3 : 1) : platform === 1 && language === 0 ? 2 : 0;
    if (id > 17 || !size || from + size > t.length || rank <= (best.get(id) ?? -1)) continue;
    const raw = t.subarray(from, from + size), text = platform === 1 ? raw.toString('latin1') : Buffer.from(raw.subarray(0, size & ~1)).swap16().toString('utf16le');
    if (text.trim()) { out.set(id, text.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 80)); best.set(id, rank); }
  }
  return out;
}
const kindOf = (b: Buffer) => { const w = b.toString('latin1', 0, 4); return w === 'OTTO' ? 'OTF' : w === '\0\x01\0\0' || w === 'true' ? 'TTF' : w === 'ttcf' ? 'TTC' : w === 'wOFF' ? 'WOFF' : w === 'wOF2' ? 'WOFF2' : null; };
/** Where each font of a collection begins. */
function faces(b: Buffer): number[] { need(b, 0, 12); const n = b.readUInt32BE(8); if (!n || n > MOST_FACES) throw new Wrong(NO); need(b, 12, n * 4); return Array.from({ length: n }, (_, i) => b.readUInt32BE(12 + i * 4)); }

/** `wrong`: why no node can use it. Never throws. */
export async function fontOf(path: string): Promise<Facts & { wrong?: string }> {
  try {
    if ((await stat(path)).size > MOST) return { wrong: LARGE };
    const b = await readFile(path), kind = kindOf(b);
    if (!kind) return { wrong: NO };
    if (kind === 'WOFF2') { need(b, 0, 48); if (b.readUInt32BE(8) !== b.length) return { wrong: CUT }; return await browser?.(b) === false ? { wrong: NO } : { inside: kind }; }
    if (kind === 'WOFF') { need(b, 0, 44); need(b, 0, b.readUInt32BE(8)); }
    // Of a collection the browser takes the first.
    const all = (kind === 'TTC' ? faces(b) : [0]).map(at => tables(b, at)), n = names(inside(b, all[0]!, 'name')), family = n.get(16) ?? n.get(1), style = n.get(17) ?? n.get(2);
    if (await browser?.(b) === false) return { wrong: NO };
    return { inside: `${kind}${family ? `, ${family}${style && !/^regular$/i.test(style) ? ` ${style}` : ''}` : ''}` };
  } catch (e) { return e instanceof Wrong ? { wrong: e.message } : (e as NodeJS.ErrnoException)?.code?.startsWith('Z_') || e instanceof RangeError ? { wrong: CUT } : {}; }
}

/** One font out of a collection (.ttc), as a file of its own: the browser would always take the first of them. */
function single(b: Buffer, postscript: string): Buffer {
  const all = faces(b).map(at => ({ at, t: tables(b, at) })), f = all.find(x => names(inside(b, x.t, 'name')).get(6) === postscript);
  if (!f) throw new Wrong(`"${postscript}" is not in the file that this PC has for it.`);
  // The signature is of the whole collection.
  const list = f.t.filter(t => t.tag !== 'DSIG').sort((x, y) => (x.tag < y.tag ? -1 : 1)), n = list.length, deep = 31 - Math.clz32(n), head = Buffer.alloc(12 + 16 * n), parts: Buffer[] = [head];
  b.copy(head, 0, f.at, f.at + 4);
  [n, 16 << deep, deep, 16 * n - (16 << deep)].forEach((v, i) => head.writeUInt16BE(v, 4 + 2 * i));
  let at = head.length;
  list.forEach((t, i) => {
    const p = 12 + 16 * i, data = b.subarray(t.from, t.from + t.size), pad = Buffer.alloc((4 - (t.size & 3)) & 3);
    let sum = 0;
    for (let k = 0; k < t.size; k += 4) sum = (sum + (k + 4 <= t.size ? data.readUInt32BE(k) : Buffer.concat([data.subarray(k), pad]).readUInt32BE(0))) >>> 0;
    head.write(t.tag, p, 'latin1'); head.writeUInt32BE(sum, p + 4); head.writeUInt32BE(at, p + 8); head.writeUInt32BE(t.size, p + 12);
    parts.push(data, pad); at += t.size + pad.length;
  });
  return Buffer.concat(parts);
}
/** What the window read of this PC, as the file for the project. `varies`: one file that holds all its weights. */
export function fontFile(given: Uint8Array, postscript: string): { ok: true; bytes: Buffer; end: string; varies: boolean } | { ok: false; reason: string } {
  try {
    let b: Buffer = Buffer.from(given.buffer, given.byteOffset, given.byteLength);
    if (b.length > MOST) throw new Wrong(LARGE);
    if (kindOf(b) === 'TTC') b = single(b, postscript);
    const kind = kindOf(b);
    if (kind !== 'TTF' && kind !== 'OTF') throw new Wrong(NO);
    const t = tables(b), os2 = inside(b, t, 'OS/2');
    // 2 and nothing milder: "must not be embedded or passed on without the owner's leave".
    if (os2.length >= 10 && (os2.readUInt16BE(8) & 0xf) === 2) return { ok: false, reason: 'Its maker does not allow a copy of this font. Choose another one, or ask its maker.' };
    return { ok: true, bytes: b, end: kind.toLowerCase(), varies: t.some(x => x.tag === 'fvar') };
  } catch (e) { return { ok: false, reason: e instanceof Wrong ? e.message : NO }; }
}
/** Through the same door as every other file (`bring`), so it is checked, never written over, and taken once. */
export async function bringPcFont(font: unknown, bring: (path: string) => Promise<Brought>): Promise<Brought & { varies?: boolean }> {
  const f = font as Partial<PcFont> | null;
  if (typeof f?.name !== 'string' || typeof f.postscript !== 'string' || !(f.bytes instanceof Uint8Array)) return { ok: false, reason: NO };
  const r = fontFile(f.bytes, f.postscript);
  if (!r.ok) return r;
  const dir = await mkdtemp(join(tmpdir(), 'artlux-font-'));
  try {
    const path = join(dir, `${f.name.replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Font'}.${r.end}`);
    await writeFile(path, r.bytes);
    const b = await bring(path);
    return b.ok ? { ...b, varies: r.varies } : b;
  } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}); }
}
