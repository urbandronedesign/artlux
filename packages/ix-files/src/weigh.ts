// What the files of a project cost on the graphics card, read from the files alone: the plan of a glb and the first bytes of its pictures. No card is needed, so an assistant and a check can ask.
import { createHash } from 'node:crypto';
import { open, stat } from 'node:fs/promises';
import type { FileHandle } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { hasFile } from './look.ts';

/** The same shape as in ix-contracts, where the bytes are worked out (`cardSum`). */
interface PictureWeight { key: string; width: number; height: number; hdr?: true }
interface Weight { triangles?: number; pieces?: number; size?: number; moves?: true; pictures: PictureWeight[] }
const PICTURES = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.hdr'], MODELS = ['.glb', '.gltf'];
/** Larger ones are not read: nobody waits minutes for a hint. */
const MOST = { plan: 32 << 20, picture: 128 << 20, images: 500, /* boxes of one model that are moved to find its size */ boxes: 1_000_000 };

/** Width and height out of the bytes of a picture; null: not known. */
export function pictureSize(b: Buffer): { width: number; height: number } | null {
  const word = (from: number, to: number) => b.toString('latin1', from, to), ok = (width: number, height: number) => (width > 0 && height > 0 && width <= 65536 && height <= 65536 ? { width, height } : null);
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47) return ok(b.readUInt32BE(16), b.readUInt32BE(20));
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let p = 2; p + 9 <= b.length;) {
      if (b[p] !== 0xff) return null;
      const m = b[p + 1]!; if (m === 0xff) { p++; continue; }
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return ok(b.readUInt16BE(p + 7), b.readUInt16BE(p + 5));
      p += 2 + b.readUInt16BE(p + 2);
    }
    return null;
  }
  if (b.length >= 30 && word(0, 4) === 'RIFF' && word(8, 12) === 'WEBP') {
    const t = word(12, 16);
    if (t === 'VP8 ') return ok(b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff);
    if (t === 'VP8L') { const x = b.readUInt32LE(21); return ok((x & 0x3fff) + 1, (x >>> 14 & 0x3fff) + 1); }
    return ok(b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1);
  }
  if (word(0, 4) === 'GIF8' && b.length >= 10) return ok(b.readUInt16LE(6), b.readUInt16LE(8));
  if (/^ftypavi[fs]$/.test(word(4, 12))) { const i = b.subarray(0, 65536).indexOf('ispe'); return i > 0 && i + 16 <= b.length ? ok(b.readUInt32BE(i + 8), b.readUInt32BE(i + 12)) : null; }
  if (word(0, 2) === '#?') { const m = /\n-Y (\d+) \+X (\d+)\n/.exec(word(0, 4096)); return m && ok(Number(m[2]), Number(m[1])); }
  return null;
}
const read = async (f: FileHandle, at: number, n: number): Promise<Buffer> => { const b = Buffer.alloc(n), r = await f.read(b, 0, n, at); return b.subarray(0, r.bytesRead); };
/** `use`: a picture that is read as colours and as numbers lies on the card twice. */
function weighed(b: Buffer, use: string, hdr = false): PictureWeight | null { const s = pictureSize(b); return s && { key: `${createHash('sha1').update(b).digest('hex')}/${use}`, ...s, ...(hdr && { hdr: true as const }) }; }

const rows = (v: unknown): Record<string, any>[] => (Array.isArray(v) ? v.map(x => (typeof x === 'object' && x !== null ? x : {})) : []);
const COLOURS = /^(baseColor|emissive|diffuse|sheenColor|specularColor|specularGlossiness)Texture$/;
/** Which pictures the materials really use, and how. One that no material names never reaches the card. */
function usedImages(plan: Record<string, unknown>): Map<number, Set<string>> {
  const textures = rows(plan.textures), out = new Map<number, Set<string>>();
  const walk = (v: unknown, deep: number): void => {
    if (typeof v !== 'object' || v === null || deep > 6) return;
    for (const [k, x] of Object.entries(v)) {
      const i = /Texture$/.test(k) ? (x as { index?: unknown } | null)?.index : undefined;
      if (typeof i !== 'number') { walk(x, deep + 1); continue; }
      const t = textures[i], from = t?.source ?? t?.extensions?.EXT_texture_webp?.source ?? t?.extensions?.EXT_texture_avif?.source;
      if (typeof from === 'number') out.set(from, (out.get(from) ?? new Set()).add(COLOURS.test(k) ? 'colour' : 'numbers'));
    }
  };
  rows(plan.materials).forEach(m => walk(m, 0));
  return out;
}
/** Of a plan: each mesh as often as it stands in the model. */
function trianglesOf(plan: Record<string, unknown>): number {
  const points = rows(plan.accessors), count = (i: unknown) => { const n = points[Number(i)]?.count; return Number.isSafeInteger(n) && n > 0 ? n as number : 0; };
  const sides = rows(plan.meshes).map(m => rows(m.primitives).reduce((k, p) => { const n = count(p.indices ?? p.attributes?.POSITION), how = p.mode ?? 4; return k + (how === 4 ? Math.floor(n / 3) : how === 5 || how === 6 ? Math.max(0, n - 2) : 0); }, 0));
  return rows(plan.nodes).reduce((k, n) => k + (sides[Number(n.mesh ?? -1)] ?? 0), 0);
}
/** The longest side in metres, as the drawing measures it (`setFromObject`): the box of each mesh, moved by its nodes. Bones move a mesh in another way: then nothing is said. */
function sizeOf(plan: Record<string, unknown>): number | null {
  const nodes = rows(plan.nodes), meshes = rows(plan.meshes), points = rows(plan.accessors), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]; let steps = 0, boxes = 0;
  /* Read once: one mesh may stand very often. */ const read = new Map<number, [number[], number[]][]>();
  const list = (v: unknown, n: number): number[] | null => (Array.isArray(v) && v.length === n && v.every(x => Number.isFinite(x)) ? v : null), MOST_OF: Record<number, number> = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
  const own = (x: Record<string, any>): number[] => {
    const m = list(x.matrix, 16); if (m) return m;
    const [a, b, c, d] = list(x.rotation, 4) ?? [0, 0, 0, 1], s = list(x.scale, 3) ?? [1, 1, 1], t = list(x.translation, 3) ?? [0, 0, 0], q = [a!, b!, c!, d!] as const, [i, j, k, w] = q;
    return [(1 - 2 * (j * j + k * k)) * s[0]!, 2 * (i * j + k * w) * s[0]!, 2 * (i * k - j * w) * s[0]!, 0, 2 * (i * j - k * w) * s[1]!, (1 - 2 * (i * i + k * k)) * s[1]!, 2 * (j * k + i * w) * s[1]!, 0, 2 * (i * k + j * w) * s[2]!, 2 * (j * k - i * w) * s[2]!, (1 - 2 * (i * i + j * j)) * s[2]!, 0, ...t, 1];
  };
  const times = (a: number[], b: number[]) => Array.from({ length: 16 }, (_, n) => [0, 1, 2, 3].reduce((v, k) => v + a[n % 4 + k * 4]! * b[(n >> 2) * 4 + k]!, 0));
  const walk = (at: unknown, up: number[] | null, deep: number): void => {
    const x = nodes[Number(at)]; if (!x || deep > 100 || ++steps > 100_000) return;
    const m = up ? times(up, own(x)) : own(x);
    const mesh = Number(x.mesh ?? -1);
    let all = read.get(mesh);
    if (!all) read.set(mesh, all = rows(meshes[mesh]?.primitives).flatMap(p => { const a = points[Number(p.attributes?.POSITION ?? -1)], lo = list(a?.min, 3), hi = list(a?.max, 3), by = a?.normalized ? MOST_OF[a.componentType] ?? 1 : 1; return lo && hi ? [[lo.map(v => v / by), hi.map(v => v / by)] as [number[], number[]]] : []; }));
    if ((boxes += all.length) > MOST.boxes) return;
    for (const [lo, hi] of all) {
      for (let c = 0; c < 8; c++) { const v = [0, 1, 2].map(k => (c >> k & 1 ? hi : lo)[k]!); for (let k = 0; k < 3; k++) { const y = m[k]! * v[0]! + m[4 + k]! * v[1]! + m[8 + k]! * v[2]! + m[12 + k]!; low[k] = Math.min(low[k]!, y); high[k] = Math.max(high[k]!, y); } }
    }
    if (Array.isArray(x.children)) for (const k of x.children) walk(k, m, deep + 1);
  };
  if (nodes.some(x => typeof x.skin === 'number')) return null;
  const roots = rows(plan.scenes)[Number(plan.scene ?? 0)]?.nodes; if (Array.isArray(roots)) for (const r of roots) walk(r, null, 0);
  const side = Math.max(...high.map((h, k) => h - low[k]!)); return boxes <= MOST.boxes && Number.isFinite(side) && side > 0 ? side : null;
}
async function model(f: FileHandle, size: number): Promise<Weight | null> {
  const b = await read(f, 0, 20), binary = b.length === 20 && b.toString('latin1', 0, 4) === 'glTF', n = binary ? b.readUInt32LE(12) : size, from = binary ? 20 : 0;
  if (n > MOST.plan || from + n > size) return null;
  const plan = JSON.parse(new TextDecoder().decode(await read(f, from, n))) as Record<string, unknown> | null;
  if (typeof plan !== 'object' || plan === null) return null;
  const images = rows(plan.images), views = rows(plan.bufferViews), data = from + n + 8, pictures: PictureWeight[] = [];
  for (const [i, uses] of [...usedImages(plan)].slice(0, MOST.images)) {
    const x = images[i], v = views[Number(x?.bufferView ?? -1)], at = Number(v?.byteOffset ?? 0), long = Number(v?.byteLength ?? 0), text = typeof x?.uri === 'string' && /^data:[^,]*;base64,/.exec(x.uri);
    const bytes = text ? Buffer.from(x!.uri.slice(text[0].length), 'base64') : binary && v && (v.buffer ?? 0) === 0 && at >= 0 && long > 0 && long <= MOST.picture && data + at + long <= size ? await read(f, data + at, long) : null;
    if (bytes) for (const use of uses) { const p = weighed(bytes, use); if (p && !pictures.some(q => q.key === p.key)) pictures.push(p); }
  }
  const meshes = rows(plan.meshes), nodes = rows(plan.nodes), count = meshes.map(m => rows(m.primitives).length), moves = nodes.some(x => typeof x.skin === 'number') || meshes.some(m => rows(m.primitives).some(p => rows(p.targets).length > 0)), whole = sizeOf(plan);
  return { triangles: trianglesOf(plan), pieces: nodes.reduce((k, x) => k + (count[Number(x.mesh ?? -1)] ?? 0), 0), ...(whole && { size: whole }), ...(moves && { moves: true as const }), pictures };
}

const known = new Map<string, { stamp: string; w: Weight | null }>();
/** Of one file. Null: it is no picture and no model, or it cannot be read. Never throws: it is only a hint. */
export async function weighFile(path: string): Promise<Weight | null> {
  const is = extname(path).toLowerCase(); if (!PICTURES.includes(is) && !MODELS.includes(is)) return null;
  let f: FileHandle | null = null;
  try {
    const s = await stat(path), stamp = `${s.size}/${s.mtimeMs}`, was = known.get(path); if (was?.stamp === stamp) return was.w;
    f = await open(path, 'r'); let w: Weight | null;
    if (MODELS.includes(is)) w = await model(f, s.size); else { const p = s.size <= MOST.picture ? weighed(await read(f, 0, s.size), 'colour', is === '.hdr') : null; w = p && { pictures: [p] }; }
    if (known.size > 5000) known.clear();
    known.set(path, { stamp, w }); return w;
  } catch { return null; } finally { await f?.close().catch(() => {}); }
}
/** Of files of a project, as `assets/gull.glb`. No link is followed. */
export async function weighFiles(root: string, files: readonly string[]): Promise<Record<string, Weight>> {
  const out: Record<string, Weight> = {};
  for (const file of new Set(files)) { const w = /^assets\//i.test(file) && await hasFile(root, file) ? await weighFile(join(root, ...file.split('/'))) : null; if (w) out[file] = w; }
  return out;
}
