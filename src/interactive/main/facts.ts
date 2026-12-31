// What stands inside a file of the project, for whoever looks for one: its size in pixels, how long it is, how it was made. A few small reads at the places that say it, never the whole file: a film can be 100 GB.
import { open, readFile, stat } from 'node:fs/promises';
import type { FileHandle } from 'node:fs/promises';
import { basename } from 'node:path';
import { CSV_BYTES, notCsv, readCsv, tableLook, type TableLook } from '@artlux/ix-contracts';
import { MAX_SVG, readSvg, svgText } from '@artlux/ix-contracts/svg';
import { namesOfPlan } from '@artlux/ix-draw/names';

export interface Facts { width?: number; height?: number; ms?: number; fps?: number; inside?: string; parts?: string[] }
const CODECS: Record<string, string> = { avc1: 'H.264', avc3: 'H.264', hvc1: 'H.265', hev1: 'H.265', Hap1: 'HAP', Hap5: 'HAP Alpha', HapY: 'HAP Q', HapM: 'HAP Q Alpha', Hap7: 'HAP R', HapA: 'HAP Alpha only', mp4v: 'MPEG-4', av01: 'AV1', vp09: 'VP9', jpeg: 'Motion JPEG' };
/** More of them than this at one level: the file is broken, or made to keep us busy. */
const MOST_BOXES = 500;
interface Box { type: string; from: number; to: number }

async function read(f: FileHandle, at: number, n: number): Promise<Buffer> { const b = Buffer.alloc(n), r = await f.read(b, 0, n, at); return b.subarray(0, r.bytesRead); }
export async function boxes(f: FileHandle, from: number, to: number, want: readonly string[]): Promise<Box[]> {
  const all: Box[] = [];
  for (let p = from, i = 0; p + 8 <= to && i < MOST_BOXES; i++) {
    const b = await read(f, p, 16);
    if (b.length < 8) break;
    let size = b.readUInt32BE(0), head = 8;
    if (size === 1 && b.length === 16) { size = Number(b.readBigUInt64BE(8)); head = 16; } else if (size === 0) size = to - p;
    if (size < head || p + size > to) break;
    const type = b.toString('latin1', 4, 8);
    if (want.includes(type)) { all.push({ type, from: p + head, to: p + size }); if (want.length === 1 && type !== 'trak') break; }
    p += size;
  }
  return all;
}
async function film(f: FileHandle, length: number): Promise<Facts> {
  const [moov] = await boxes(f, 0, length, ['moov']);
  if (!moov) return {};
  for (const trak of await boxes(f, moov.from, moov.to, ['trak'])) {
    const [mdia] = await boxes(f, trak.from, trak.to, ['mdia']);
    if (!mdia) continue;
    const in1 = await boxes(f, mdia.from, mdia.to, ['hdlr', 'mdhd', 'minf']), of = (l: Box[], t: string) => l.find(b => b.type === t), hdlr = of(in1, 'hdlr'), mdhd = of(in1, 'mdhd'), minf = of(in1, 'minf');
    if (!hdlr || !mdhd || !minf || (await read(f, hdlr.from + 8, 4)).toString('latin1') !== 'vide') continue;
    const [stbl] = await boxes(f, minf.from, minf.to, ['stbl']);
    if (!stbl) continue;
    const in2 = await boxes(f, stbl.from, stbl.to, ['stsd', 'stsz', 'stz2']), stsd = of(in2, 'stsd'), sizes = of(in2, 'stsz') ?? of(in2, 'stz2');
    if (!stsd) continue;
    const s = await read(f, stsd.from, 44), t = await read(f, mdhd.from, 32), n = sizes ? await read(f, sizes.from, 12) : Buffer.alloc(0);
    if (s.length < 44 || t.length < 20) return {};
    const type = s.toString('latin1', 12, 16), long = t[0] === 1, scale = t.readUInt32BE(long ? 20 : 12), time = long && t.length === 32 ? Number(t.readBigUInt64BE(24)) : t.readUInt32BE(16), ms = scale ? time / scale * 1000 : 0, images = n.length === 12 ? n.readUInt32BE(8) : 0;
    return { width: s.readUInt16BE(40), height: s.readUInt16BE(42), inside: CODECS[type] ?? (/^ap(c[a-z]|4[hx])$/.test(type) ? 'ProRes' : type.trim()), ...(ms > 0 && { ms }), ...(ms > 0 && images > 1 && { fps: Math.round(images / ms * 1e5) / 100 }) };
  }
  return {};
}
async function jpeg(f: FileHandle, length: number): Promise<Facts> {
  for (let p = 2, i = 0; p + 9 <= length && i < MOST_BOXES; i++) {
    const b = await read(f, p, 9), m = b[1] ?? 0;
    if (b.length < 9 || b[0] !== 0xff) break;
    if (m === 0xff) { p++; continue; }
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { width: b.readUInt16BE(7), height: b.readUInt16BE(5), inside: 'JPEG' };
    p += 2 + b.readUInt16BE(2);
  }
  return { inside: 'JPEG' };
}
/** A panorama with real light. `wrong`: why *SkyboxLight* cannot show it, in the same words (packages/ix-draw/src/core/hdr.ts). */
export async function skyOf(path: string): Promise<Facts & { wrong?: string }> {
  // Gone or held by another program since the folder was walked: nothing is known of it. A throw here ended the reading of all files, and the list failed from then on.
  const b = Buffer.alloc(4096);
  try { const f = await open(path); try { await f.read(b, 0, 4096, 0); } finally { await f.close(); } } catch { return {}; }
  const s = b.toString('latin1'), size = /\n-Y (\d+) \+X (\d+)\n/.exec(s);
  return s.startsWith('#?') && size ? { inside: 'HDR', width: Number(size[2]), height: Number(size[1]) } : { inside: 'HDR', wrong: 'This is no sky. Save it as a Radiance .hdr file.' };
}
/** A sheet: how large it is, its columns and its first rows. `wrong`: a whole sentence, also for a file of Excel. */
export async function tableOf(path: string): Promise<Facts & { table?: TableLook; wrong?: string }> {
  try {
    const file = basename(path), no = notCsv(file), { size } = await stat(path); if (no) return { inside: 'No table', wrong: no };
    // Nobody waits for a file of 2 GB to hear that it is too large.
    const t = size > CSV_BYTES ? readCsv({ length: size } as Uint8Array, file) : readCsv(await readFile(path), file); if ('wrong' in t) return { inside: 'CSV', wrong: t.wrong };
    const count = t.rows.length, wide = t.names.length;
    return { inside: `CSV, ${count.toLocaleString('en')} ${count === 1 ? 'row' : 'rows'}, ${wide} ${wide === 1 ? 'column' : 'columns'}`, table: tableLook(t) };
  } catch { return {}; }
}
/** Larger ones are drawn as well, but their names are not read here: that would stop the app for too long. */
const MOST_DRAWING = 2 << 20;
/** An SVG drawing. `wrong`: why *SVGFile* cannot show it, in the same words. */
export async function svgOf(path: string): Promise<Facts & { wrong?: string }> {
  try {
    const { size } = await stat(path); if (size > MAX_SVG) return { inside: 'SVG', wrong: `This drawing is too large: ${(size / 1048576).toFixed(1)} MB, ${MAX_SVG >> 20} MB at most.` };
    const b = await readFile(path); if (size > MOST_DRAWING) return svg(b.subarray(0, 4096));
    try { const a = readSvg(svgText(b)); return { inside: `SVG, ${a.shapes.toLocaleString('en')} ${a.shapes === 1 ? 'shape' : 'shapes'}`, width: Math.round(a.width), height: Math.round(a.height), ...(a.names.length && { parts: a.names.slice(0, 500) }) }; } catch (e) { return { inside: 'SVG', wrong: e instanceof Error ? e.message : String(e) }; }
  } catch { return {}; }
}
function svg(b: Buffer): Facts {
  const tag = /<svg\b[^>]*>/i.exec(b.toString('utf8'))?.[0] ?? '', px = (k: string) => Number(new RegExp(`\\s${k}\\s*=\\s*["']\\s*([\\d.]+)(?:px)?\\s*["']`, 'i').exec(tag)?.[1]), box = /viewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(tag), w = px('width') || Number(box?.[1]), h = px('height') || Number(box?.[2]);
  return { inside: 'SVG', ...(w > 0 && h > 0 && { width: Math.round(w), height: Math.round(h) }) };
}
/** Of a glb: it is only the plan of the model, its points come after it. One that is larger is not read here, and its node says what is wrong. */
const MOST_PLAN = 32 << 20;
interface Plan { asset?: { version?: unknown }; extensionsRequired?: unknown; buffers?: unknown; images?: unknown; meshes?: unknown; nodes?: unknown; accessors?: unknown; animations?: unknown }
const list = (v: unknown): Record<string, any>[] => (Array.isArray(v) ? v.map(x => (typeof x === 'object' && x !== null ? x : {})) : []);
/** A 3D model (glb, or a gltf that holds everything). `wrong`: why *Model* cannot show it, in the same words (packages/ix-draw/src/core/files.ts). */
export async function modelOf(path: string): Promise<Facts & { wrong?: string }> {
  const no = { wrong: 'This is no 3D model. Save it as glb.' }, cut = { wrong: 'This model is not complete. Copy it again.' };
  let f: FileHandle | null = null, binary = false, plan: Plan;
  try {
    f = await open(path, 'r');
    const { size } = await f.stat(), b = await read(f, 0, 20);
    binary = b.toString('latin1', 0, 4) === 'glTF';
    if (binary && (b.length < 20 || b.readUInt32LE(8) > size)) return cut;
    const n = binary ? b.readUInt32LE(12) : size;
    if (binary && n > size - 20) return cut;
    if (n > MOST_PLAN) return { inside: binary ? 'GLB' : 'glTF' };
    const text = await read(f, binary ? 20 : 0, n);
    try { plan = JSON.parse(new TextDecoder().decode(text)); } catch { return no; }
  } catch { return {}; } finally { await f?.close().catch(() => {}); }
  // Any JSON may be called .gltf.
  if (typeof plan !== 'object' || plan === null || !(parseFloat(String(plan.asset?.version)) >= 2)) return no;
  const needs = Array.isArray(plan.extensionsRequired) ? plan.extensionsRequired : [], beside = [...list(plan.buffers), ...list(plan.images)].some(x => typeof x.uri === 'string' && x.uri && !x.uri.startsWith('data:'));
  const points = list(plan.accessors), count = (i: unknown) => { const n = points[Number(i)]?.count; return Number.isSafeInteger(n) && n > 0 ? n as number : 0; };
  const sides = list(plan.meshes).map(m => list(m.primitives).reduce((k, p) => { const n = count(p.indices ?? p.attributes?.POSITION), how = p.mode ?? 4; return k + (how === 4 ? Math.floor(n / 3) : how === 5 || how === 6 ? Math.max(0, n - 2) : 0); }, 0)), all = list(plan.nodes).reduce((k, n) => k + (sides[Number(n.mesh ?? -1)] ?? 0), 0);
  const parts = namesOfPlan(plan);
  let ms = 0;
  for (const a of list(plan.animations)) for (const s of list(a.samplers)) { const t = points[Number(s.input)]?.max?.[0]; if (typeof t === 'number' && t * 1000 > ms && t < 1e6) ms = t * 1000; }
  const wrong = needs.includes('KHR_draco_mesh_compression') ? 'This model is compressed (Draco). Save it as glb without compression.' : needs.includes('KHR_texture_basisu') ? 'The pictures of this model are compressed (KTX2). Save it as glb with PNG or JPEG pictures.' : beside ? 'This model needs other files beside it. Save it as one glb file.' : '';
  return { inside: `${binary ? 'GLB' : 'glTF'}${all ? `, ${all.toLocaleString('en')} ${all === 1 ? 'triangle' : 'triangles'}` : ''}`, ...(ms && { ms }), ...(parts.length && { parts }), ...(wrong && { wrong }) };
}
/** Never throws: what cannot be read says nothing, and `probe` says why. */
export async function factsOf(path: string): Promise<Facts> {
  let f: FileHandle | null = null;
  try {
    f = await open(path, 'r');
    const { size } = await f.stat(), b = await read(f, 0, 32), word = (from: number, to: number) => b.toString('latin1', from, to);
    if (b.length >= 26 && b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), inside: b[25] === 4 || b[25] === 6 ? 'PNG with transparency' : 'PNG' };
    if (b[0] === 0xff && b[1] === 0xd8) return await jpeg(f, size);
    if (b.length >= 30 && word(0, 4) === 'RIFF' && word(8, 12) === 'WEBP') {
      const type = word(12, 16), clear = (is: boolean) => (is ? 'WebP with transparency' : 'WebP');
      if (type === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff, inside: 'WebP' };
      if (type === 'VP8L') { const x = b.readUInt32LE(21); return { width: (x & 0x3fff) + 1, height: (x >>> 14 & 0x3fff) + 1, inside: clear(!!(x >>> 28 & 1)) }; }
      return { width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1, inside: clear(!!(b[20]! & 0x10)) };
    }
    if (word(0, 4) === 'GIF8') return { width: b.readUInt16LE(6), height: b.readUInt16LE(8), inside: 'GIF' };
    if (word(4, 12) === 'ftypavif' || word(4, 12) === 'ftypavis') return { inside: 'AVIF' };
    return await film(f, size);
  } catch { return {}; } finally { await f?.close().catch(() => {}); }
}
