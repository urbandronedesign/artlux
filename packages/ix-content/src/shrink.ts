// Pictures made smaller, as the graphics card itself would do it, and written again: alone, or inside of a .glb. Only arithmetic: who calls it opens the pictures (make-fit.ts), so a test needs no browser.
import { fitted } from './fit.ts';
import type { Role } from './fit.ts';

/** Four numbers for each pixel. The colour is not multiplied with its transparency. */
export interface Pixels { width: number; height: number; data: Uint8Array | Uint8ClampedArray }
export interface Tools { open(bytes: Uint8Array): Promise<Pixels>; /** Only of a picture without transparency. */ jpeg(p: Pixels): Promise<Uint8Array> }
/** What a person may read. */
export class CannotFit extends Error {}

// ── the pixels ──────────────────────────────────────────────────────
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const colour = (l: number): number => Math.round((l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055) * 255);
export const isClear = (p: Pixels): boolean => { for (let i = 3; i < p.data.length; i += 4) if (p.data[i] !== 255) return true; return false; };
/** For each pixel of a row: which new one it falls into, and how much of it. The rest falls into the next one. */
function shares(from: number, to: number): { at: Int32Array; part: Float32Array } {
  const at = new Int32Array(from), part = new Float32Array(from), k = to / from;
  for (let i = 0; i < from; i++) { const a = i * k, b = (i + 1) * k, j = Math.min(to - 1, Math.floor(a + 1e-9)); at[i] = j; part[i] = b > j + 1 + 1e-9 && j + 1 < to ? (j + 1 - a) / (b - a) : 1; }
  return { at, part };
}
/** The mean of all that falls into a new pixel. Colours are light, so they are added as light, and one that is clear counts less: no dark border. Numbers are added as they are. Normals too, and are one long again. */
export function shrink(p: Pixels, width: number, height: number, role: Role): Pixels {
  const { data } = p, clear = role === 'colour' && isClear(p), n = clear ? 7 : 4, row = new Float32Array(width * n), below = new Float32Array(width * n), one = new Float32Array(width * n), x = shares(p.width, width), y = shares(p.height, height), out = new Uint8Array(width * height * 4), all = (p.width / width) * (p.height / height);
  const put = (Y: number) => {
    for (let X = 0; X < width; X++) {
      const i = X * n, o = (Y * width + X) * 4;
      if (role === 'normal') {
        let a = row[i]! / all / 127.5 - 1, b = row[i + 1]! / all / 127.5 - 1, c = row[i + 2]! / all / 127.5 - 1; const l = Math.hypot(a, b, c); if (l < 1e-4) { a = b = 0; c = 1; } else { a /= l; b /= l; c /= l; }
        out[o] = Math.round((a + 1) * 127.5); out[o + 1] = Math.round((b + 1) * 127.5); out[o + 2] = Math.round((c + 1) * 127.5); out[o + 3] = Math.round(row[i + 3]! / all);
      } else if (role === 'numbers') for (let k = 0; k < 4; k++) out[o + k] = Math.round(row[i + k]! / all);
      else {
        // Wholly clear: nobody sees its colour, but the card mixes it into its neighbours.
        const a = row[i + 3]!, seen = !clear || a > 0, by = clear ? (seen ? a : all) : all, at = seen ? i : i + 4;
        for (let k = 0; k < 3; k++) out[o + k] = colour(Math.min(1, row[at + k]! / by));
        out[o + 3] = clear ? Math.round(a / all * 255) : 255;
      }
    }
  };
  for (let Y = 0, i = 0; Y < p.height; Y++) {
    one.fill(0);
    for (let X = 0; X < p.width; X++, i += 4) {
      const at = x.at[X]! * n, w = x.part[X]!;
      for (let half = 0; half < (w < 1 ? 2 : 1); half++) {
        const o = at + half * n, k = half ? 1 - w : w;
        if (role !== 'colour') { one[o] = one[o]! + data[i]! * k; one[o + 1] = one[o + 1]! + data[i + 1]! * k; one[o + 2] = one[o + 2]! + data[i + 2]! * k; one[o + 3] = one[o + 3]! + data[i + 3]! * k; continue; }
        const r = LINEAR[data[i]!]!, g = LINEAR[data[i + 1]!]!, b = LINEAR[data[i + 2]!]!;
        if (!clear) { one[o] = one[o]! + r * k; one[o + 1] = one[o + 1]! + g * k; one[o + 2] = one[o + 2]! + b * k; continue; }
        const a = data[i + 3]! / 255 * k; one[o] = one[o]! + r * a; one[o + 1] = one[o + 1]! + g * a; one[o + 2] = one[o + 2]! + b * a; one[o + 3] = one[o + 3]! + a; one[o + 4] = one[o + 4]! + r * k; one[o + 5] = one[o + 5]! + g * k; one[o + 6] = one[o + 6]! + b * k;
      }
    }
    const w = y.part[Y]!, to = y.at[Y]!; for (let k = 0; k < row.length; k++) row[k] = row[k]! + one[k]! * w; if (w < 1) for (let k = 0; k < row.length; k++) below[k] = below[k]! + one[k]! * (1 - w);
    if (Y === p.height - 1 || y.at[Y + 1] !== to || w < 1) { put(to); row.set(below); below.fill(0); }
  }
  const r = { width, height, data: out }; if (clear) bleed(r); return r;
}
/** Clear pixels beside seen ones take their colour: otherwise the card would mix in what lay hidden there, mostly black. */
function bleed({ width, height, data }: Pixels): void {
  let edge = Uint8Array.from({ length: width * height }, (_, i) => (data[i * 4 + 3] ? 1 : 0));
  for (let n = 0; n < 4; n++) {
    const next = edge.slice(); let any = false;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = y * width + x; if (edge[i]) continue;
      let r = 0, g = 0, b = 0, k = 0;
      for (let v = Math.max(0, y - 1); v <= Math.min(height - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(width - 1, x + 1); u++) { const j = v * width + u; if (edge[j]) { r += LINEAR[data[j * 4]!]!; g += LINEAR[data[j * 4 + 1]!]!; b += LINEAR[data[j * 4 + 2]!]!; k++; } }
      if (k) { data[i * 4] = colour(r / k); data[i * 4 + 1] = colour(g / k); data[i * 4 + 2] = colour(b / k); next[i] = 1; any = true; }
    }
    if (!any) return; edge = next;
  }
}
/** A normal map says so itself: nearly each of its pixels is an arrow of length one that points out of the picture. For one whose wires do not tell. */
export function looksNormal({ data }: Pixels): boolean {
  let good = 0, n = 0, flat = 0; const step = 4 * Math.max(1, Math.floor(data.length / 4 / 20_000));
  for (let i = 0; i + 3 < data.length; i += step) { const x = data[i]! / 127.5 - 1, y = data[i + 1]! / 127.5 - 1, z = data[i + 2]! / 127.5 - 1; n++; if (z > 0 && Math.abs(Math.hypot(x, y, z) - 1) < 0.06) good++; if (Math.abs(x) < 0.02 && Math.abs(y) < 0.02) flat++; }
  return n > 0 && good / n > 0.97 && flat < n;
}

// ── written as PNG ──────────────────────────────────────────────────
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
const zip = async (b: Uint8Array<ArrayBuffer>): Promise<Uint8Array> => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
const joined = (l: readonly Uint8Array[]): Uint8Array<ArrayBuffer> => { const out = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of l) { out.set(x, at); at += x.length; } return out; };
/** Written here and not by a canvas: that multiplies the colour with its transparency, and what is clear comes back black. */
export async function toPng(p: Pixels): Promise<Uint8Array> {
  const { width, height, data } = p, n = isClear(p) ? 4 : 3, wide = width * n, lines = new Uint8Array((wide + 1) * height), was = new Uint8Array(wide), now = new Uint8Array(wide), tries = Array.from({ length: 5 }, () => new Uint8Array(wide));
  for (let y = 0; y < height; y++) {
    for (let x = 0, i = y * width * 4, o = 0; x < width; x++, i += 4) for (let k = 0; k < n; k++) now[o++] = data[i + k]!;
    const sums = [0, 0, 0, 0, 0];
    for (let i = 0; i < wide; i++) {
      const v = now[i]!, a = i < n ? 0 : now[i - n]!, b = was[i]!, c = i < n ? 0 : was[i - n]!, pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c), best = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      for (let f = 0; f < 5; f++) { const d = v - (f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? a + b >> 1 : best) & 255; tries[f]![i] = d; sums[f] = sums[f]! + (d < 128 ? d : 256 - d); }
    }
    const f = sums.indexOf(Math.min(...sums)), at = y * (wide + 1); lines[at] = f; lines.set(tries[f]!, at + 1); was.set(now);
  }
  const chunk = (name: string, d: Uint8Array) => { const b = new Uint8Array(d.length + 12), v = new DataView(b.buffer); v.setUint32(0, d.length); for (let i = 0; i < 4; i++) b[4 + i] = name.charCodeAt(i); b.set(d, 8); let c = 0xffffffff; for (let i = 4; i < d.length + 8; i++) c = CRC[(c ^ b[i]!) & 255]! ^ c >>> 8; v.setUint32(d.length + 8, (c ^ 0xffffffff) >>> 0); return b; };
  const head = new Uint8Array(13), v = new DataView(head.buffer); v.setUint32(0, width); v.setUint32(4, height); head[8] = 8; head[9] = n === 4 ? 6 : 2;
  return joined([Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10), chunk('IHDR', head), chunk('IDAT', await zip(lines)), chunk('IEND', new Uint8Array(0))]);
}

const jpegIs = (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8;
/** One picture. `is`: null when it is small enough already. */
export async function fitPicture(bytes: Uint8Array, size: number, role: Role, tools: Tools, guess = true): Promise<{ is: Uint8Array; type: 'image/jpeg' | 'image/png' } | null> {
  const p = await tools.open(bytes).catch(() => { throw new CannotFit('The picture cannot be read. Nothing was changed.'); }), to = fitted(p, size); if (to.width === p.width && to.height === p.height) return null;
  const small = shrink(p, to.width, to.height, guess && role === 'colour' && looksNormal(p) ? 'normal' : role);
  return jpegIs(bytes) && role === 'colour' ? { is: await tools.jpeg(small), type: 'image/jpeg' } : { is: await toPng(small), type: 'image/png' };
}

// ── inside of a model ───────────────────────────────────────────────
type Row = Record<string, any>;
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.map(x => (typeof x === 'object' && x !== null ? x : {})) : []);
const COLOURS = /^(baseColor|emissive|diffuse|sheenColor|specularColor|specularGlossiness)Texture$/, WEBP = 'EXT_texture_webp';
/** Which pictures the materials use, and how: a normal map that is also read as something else stays one. */
function rolesOf(plan: Row): Map<number, Role> {
  const out = new Map<number, Role>(), textures = rows(plan.textures), rank = { colour: 0, numbers: 1, normal: 2 };
  const walk = (v: unknown, deep: number): void => { if (typeof v !== 'object' || v === null || deep > 6) return; for (const [k, x] of Object.entries(v as Row)) { const i: unknown = /Texture$/.test(k) ? x?.index : undefined; if (typeof i !== 'number') { walk(x, deep + 1); continue; } const at: unknown = textures[i]?.extensions?.[WEBP]?.source ?? textures[i]?.source, role: Role = COLOURS.test(k) ? 'colour' : /normalTexture$/i.test(k) ? 'normal' : 'numbers'; if (typeof at === 'number' && rank[role] >= rank[out.get(at) ?? 'colour']) out.set(at, role); } };
  rows(plan.materials).forEach(m => walk(m, 0)); return out;
}
const mark = (b: Uint8Array): string => { let h = 0x811c9dc5, q = 0x9e3779b9; for (let i = 0; i < b.length; i++) { h = Math.imul(h ^ b[i]!, 0x01000193); q = Math.imul(q + b[i]!, 0x85ebca6b); q ^= q >>> 13; } return `${b.length} ${h} ${q}`; };
/** All pictures of a .glb, each made smaller once. Shapes, bones, movements and all that this app does not know go over as they are, byte by byte. */
export async function fitModel(bytes: Uint8Array, size: number, tools: Tools, step: (done: number, total: number) => void = () => {}): Promise<Uint8Array | null> {
  const cut = () => new CannotFit('This model is not complete. Copy it again.'), v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); if (bytes.length < 20 || v.getUint32(0, true) !== 0x46546c67) throw new CannotFit('This is no .glb model.');
  const n = v.getUint32(12, true); if (v.getUint32(4, true) !== 2 || v.getUint32(16, true) !== 0x4e4f534a || 20 + n > bytes.length) throw cut();
  let plan: Row; try { plan = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + n))); } catch { throw cut(); } if (typeof plan !== 'object' || plan === null) throw cut();
  const long = 28 + n <= bytes.length ? v.getUint32(20 + n, true) : 0, bin = bytes.subarray(28 + n, 28 + n + long), images = rows(plan.images), views = rows(plan.bufferViews); if (bin.length < long) throw cut();
  if (typeof rows(plan.buffers)[0]?.uri === 'string') throw new CannotFit('Save this model as one .glb file first.');
  // Every place of the body that somebody names, also the packed ones of meshopt.
  const places = views.flatMap(x => [x, x.extensions?.EXT_meshopt_compression, x.extensions?.KHR_meshopt_compression].filter((s): s is Row => !!s)).filter(s => (s.buffer ?? 0) === 0);
  const body = new Map<Row, Uint8Array>(); for (const s of places) { const at = Number(s.byteOffset ?? 0), l = Number(s.byteLength ?? 0); if (!(at >= 0 && l >= 0 && at + l <= bin.length)) throw cut(); body.set(s, bin.subarray(at, at + l)); }
  const all = [...rolesOf(plan)], done = new Map<string, Awaited<ReturnType<typeof fitPicture>>>(), shared = new Map<number, number>(); for (const x of images) if (typeof x.bufferView === 'number') shared.set(x.bufferView, (shared.get(x.bufferView) ?? 0) + 1);
  let changed = 0;
  for (const [k, [i, role]] of all.entries()) {
    step(k, all.length); const x = images[i], view = x && typeof x.bufferView === 'number' ? views[x.bufferView] : undefined, text = typeof x?.uri === 'string' ? /^data:[^,]*;base64,/.exec(x.uri) : null, own = view ? body.get(view) : text ? Uint8Array.from(atob(x!.uri.slice(text[0].length)), c => c.charCodeAt(0)) : undefined;
    if (!x || !own) continue; if (/ktx2|basis/i.test(String(x.mimeType))) throw new CannotFit('The pictures of this model are compressed (KTX2). Save it as glb with PNG or JPEG pictures.');
    const key = `${mark(own)} ${role}`; if (!done.has(key)) done.set(key, await fitPicture(own, size, role, tools, false)); const r = done.get(key); if (!r) continue;
    changed++;
    if (view && shared.get(x.bufferView) === 1) body.set(view, r.is); else { const fresh: Row = { buffer: 0, byteLength: r.is.length }; if (view) shared.set(x.bufferView, shared.get(x.bufferView)! - 1); x.bufferView = views.length; views.push(fresh); body.set(fresh, r.is); delete x.uri; }
    x.mimeType = r.type;
    // It was WebP, and is a PNG now, which needs no word more.
    for (const t of rows(plan.textures)) if (t.extensions?.[WEBP]?.source === i) { t.source = i; delete t.extensions[WEBP]; if (!Object.keys(t.extensions).length) delete t.extensions; }
  }
  step(all.length, all.length); if (!changed) return null;
  if (!rows(plan.textures).some(t => t.extensions?.[WEBP])) for (const k of ['extensionsUsed', 'extensionsRequired']) if (Array.isArray(plan[k])) { plan[k] = plan[k].filter((e: unknown) => e !== WEBP); if (!plan[k].length) delete plan[k]; }
  const parts: Uint8Array[] = []; let at = 0; const put = (b: Uint8Array, by: number, fill = 0) => { parts.push(b); at += b.length; const rest = (by - at % by) % by; if (rest) { parts.push(new Uint8Array(rest).fill(fill)); at += rest; } };
  for (const [s, b] of body) { s.byteOffset = at; s.byteLength = b.length; put(b, 16); }
  const whole = joined(parts); plan.bufferViews = views; plan.images = images; plan.buffers = rows(plan.buffers).length ? rows(plan.buffers) : [{}]; plan.buffers[0].byteLength = whole.length;
  let json = new TextEncoder().encode(JSON.stringify(plan)); const fill = (4 - json.length % 4) % 4; if (fill) json = joined([json, new Uint8Array(fill).fill(32)]);
  const head = new Uint8Array(20), a = new DataView(head.buffer), mid = new Uint8Array(8), b = new DataView(mid.buffer); a.setUint32(0, 0x46546c67, true); a.setUint32(4, 2, true); a.setUint32(8, 28 + json.length + whole.length, true); a.setUint32(12, json.length, true); a.setUint32(16, 0x4e4f534a, true); b.setUint32(0, whole.length, true); b.setUint32(4, 0x004e4942, true);
  return joined([head, json, mid, whole]);
}
