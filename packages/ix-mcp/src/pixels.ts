// What a picture looks like, in words and numbers: main colours, and where two pictures of the same place differ. Pure: bytes in, numbers out. Runs in the closed page that has the pixels.
// It says what it counted and gives no mark: a sketch has paper, shade and shaky lines, so no number here says how good a piece is.

/** Four bytes for each pixel, row after row. */
export interface Pixels { width: number; height: number; data: Uint8ClampedArray | Uint8Array }
export type Rgb = [number, number, number];
type Lab = [number, number, number];

const linear = Float64Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
/** OKLab: a distance in it is about what an eye sees. 0.02 is hardly seen, black to white is 1. */
export function lab(r: number, g: number, b: number): Lab {
  const R = linear[r]!, G = linear[g]!, B = linear[b]!, l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export const apart = (a: Lab, b: Lab): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const hex = (c: Rgb): string => `#${c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
export function rgbOf(text: string): Rgb | null {
  const t = text.trim().replace(/^#/, ''), l = /^[0-9a-f]{3}$/i.test(t) ? [...t].map(c => c + c).join('') : t;
  return /^[0-9a-f]{6}$/i.test(l) ? [0, 2, 4].map(i => parseInt(l.slice(i, i + 2), 16)) as Rgb : null;
}
/** One or two words, for who sees no pictures. */
export function wordOf(c: Rgb): string {
  const [L, a, b] = lab(...c), chroma = Math.hypot(a, b), turn = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360;
  if (chroma < 0.035) return L > 0.95 ? 'white' : L > 0.8 ? 'light grey' : L > 0.45 ? 'grey' : L > 0.24 ? 'dark grey' : 'black';
  const name = turn < 8 || turn >= 345 ? 'pink' : turn < 45 ? 'red' : turn < 78 ? 'orange' : turn < 118 ? 'yellow' : turn < 165 ? 'green' : turn < 215 ? 'turquoise' : turn < 285 ? 'blue' : turn < 345 ? 'violet' : 'red';
  if (name === 'orange' && L < 0.62) return L < 0.35 ? 'dark brown' : 'brown';
  return `${L > 0.86 && name !== 'yellow' ? 'light ' : L < 0.42 ? 'dark ' : ''}${name}`;
}
export const colourText = (c: Rgb): string => `${hex(c)} (${wordOf(c)})`;

export interface Main { colour: Rgb; /** 0..1 of what was looked at. */ share: number }
interface Pot { sum: Rgb; n: number; at: Lab }
/** The main colours of several pictures together, the most frequent first. Shades of one colour count as one. `mask`: 0: not looked at. */
export function palette(all: readonly Pixels[], most = 8, near = 0.07, mask?: Uint8Array): Main[] {
  const pots = new Map<number, { sum: Rgb; n: number }>(); let count = 0;
  for (const p of all) for (let i = 0, k = 0; i < p.data.length; i += 4, k++) {
    if (mask && !mask[k]) continue;
    const r = p.data[i]!, g = p.data[i + 1]!, b = p.data[i + 2]!, key = (r >> 3) << 10 | (g >> 3) << 5 | b >> 3, was = pots.get(key); count++;
    if (was) { was.n++; was.sum[0] += r; was.sum[1] += g; was.sum[2] += b; } else pots.set(key, { n: 1, sum: [r, g, b] });
  }
  const mid = (p: { sum: Rgb; n: number }): Rgb => [Math.round(p.sum[0] / p.n), Math.round(p.sum[1] / p.n), Math.round(p.sum[2] / p.n)], out: Pot[] = [];
  for (const p of [...pots.values()].sort((a, b) => b.n - a.n)) {
    const at = lab(...mid(p)); let best: Pot | null = null, d = near;
    for (const o of out) { const x = apart(o.at, at); if (x < d) { d = x; best = o; } }
    if (best) { best.n += p.n; for (let i = 0; i < 3; i++) best.sum[i]! += p.sum[i]!; } else if (out.length < 64) out.push({ sum: [...p.sum], n: p.n, at });
  }
  return out.sort((a, b) => b.n - a.n).slice(0, most).map(p => ({ colour: mid(p), share: p.n / Math.max(1, count) }));
}
/** For each pixel the number of the nearest of these colours. */
export function labels(p: Pixels, of: readonly Rgb[]): Uint8Array {
  const labs = of.map(c => lab(...c)), known = new Int16Array(1 << 18).fill(-1), out = new Uint8Array(p.width * p.height);
  for (let i = 0, k = 0; k < out.length; i += 4, k++) {
    const r = p.data[i]!, g = p.data[i + 1]!, b = p.data[i + 2]!, key = (r >> 2) << 12 | (g >> 2) << 6 | b >> 2;
    let n = known[key]!;
    if (n < 0) { const at = lab(r, g, b); let d = Infinity; n = 0; labs.forEach((l, j) => { const x = apart(l, at); if (x < d) { d = x; n = j; } }); known[key] = n; }
    out[k] = n;
  }
  return out;
}
export interface Area { n: number; x0: number; y0: number; x1: number; y1: number; first: number }
/** Areas that hang together, each of one `value`; 0 is no area. */
export function areas(value: Int32Array, w: number, h: number): { of: Int32Array; list: (Area & { value: number })[] } {
  const of = new Int32Array(w * h).fill(-1), list: (Area & { value: number })[] = [], left: number[] = [];
  for (let s = 0; s < of.length; s++) {
    if (!value[s] || of[s]! >= 0) continue;
    const a = { value: value[s]!, n: 0, x0: w, y0: h, x1: -1, y1: -1, first: s }, id = list.push(a) - 1; of[s] = id; left.push(s);
    while (left.length) {
      const k = left.pop()!, x = k % w, y = (k - x) / w; a.n++; if (x < a.x0) a.x0 = x; if (x > a.x1) a.x1 = x; if (y < a.y0) a.y0 = y; if (y > a.y1) a.y1 = y;
      for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) { const q = j * w + i; if (of[q]! < 0 && value[q] === a.value) { of[q] = id; left.push(q); } }
    }
  }
  return { of, list };
}

/** In parts of the picture, 0..1. */
export interface Spot { x: number; y: number; width: number; height: number }
export interface Differs extends Spot { share: number; sketch: Rgb; piece: Rgb; /** The same shape stands elsewhere in the piece: its middle in the sketch, and in the piece. */ moved?: { from: Spot; to: Spot } }
export interface Compared { /** 0..1 of what both show. */ share: number; list: Differs[]; more: number; sketch: Main[]; piece: Main[]; /** 1 where it differs. */ map: Uint8Array }
/** Clearly another colour, also for who looks at a scan. */
const CLEAR = 0.085;
/** Two pictures of the same place and size. `mask`: 0 where the sketch has nothing. */
export function compare(sketch: Pixels, piece: Pixels, mask?: Uint8Array, most = 6): Compared {
  const { width: w, height: h } = sketch, n = w * h, labOf = (p: Pixels) => { const out = new Float32Array(n * 3); for (let k = 0; k < n; k++) { const l = lab(p.data[k * 4]!, p.data[k * 4 + 1]!, p.data[k * 4 + 2]!); out[k * 3] = l[0]; out[k * 3 + 1] = l[1]; out[k * 3 + 2] = l[2]; } return out; };
  const a = labOf(sketch), b = labOf(piece), map = new Uint8Array(n); let seen = 0, off = 0;
  // Nothing alike in the nearest pixels either: an edge that lies one pixel further is no difference.
  const lost = (p: Float32Array, q: Float32Array, k: number, x: number, y: number): boolean => { for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) { const m = (j * w + i) * 3; if (Math.hypot(p[k * 3]! - q[m]!, p[k * 3 + 1]! - q[m + 1]!, p[k * 3 + 2]! - q[m + 2]!) < CLEAR) return false; } return true; };
  for (let k = 0; k < n; k++) { if (mask && !mask[k]) continue; seen++; const x = k % w, y = (k - x) / w; if (lost(a, b, k, x, y) || lost(b, a, k, x, y)) { map[k] = 1; off++; } }
  // By pairs of main colours, so that two faults that touch are two.
  const main = palette([sketch, piece], 12, 0.07, mask).map(m => m.colour), la = labels(sketch, main), lb = labels(piece, main), N = main.length, value = new Int32Array(n);
  for (let k = 0; k < n; k++) if (map[k]) value[k] = 1 + la[k]! * N + lb[k]!;
  const { of, list } = areas(value, w, h), big = list.map((x, id) => ({ ...x, id })).filter(x => x.n >= Math.max(5, n * 0.0002)).sort((x, y) => y.n - x.n);
  const spot = (x: Area): Spot => ({ x: (x.x0 + x.x1 + 1) / 2 / w, y: (x.y0 + x.y1 + 1) / 2 / h, width: (x.x1 - x.x0 + 1) / w, height: (x.y1 - x.y0 + 1) / h });
  const mid = (p: Pixels, id: number): Rgb => { const s: Rgb = [0, 0, 0]; let c = 0; for (let k = 0; k < n; k++) if (of[k] === id) { c++; for (let i = 0; i < 3; i++) s[i]! += p.data[k * 4 + i]!; } return s.map(v => Math.round(v / c)) as Rgb; };
  const whole = (l: Uint8Array) => { const v = new Int32Array(n); for (let k = 0; k < n; k++) v[k] = !mask || mask[k] ? l[k]! + 1 : 0; return areas(v, w, h); }, A = whole(la), B = whole(lb);
  const same = (x: Area, y: Area) => { const r = (p: number, q: number) => Math.min(p, q) / Math.max(p, q); return r(x.n, y.n) > 0.6 && r(x.x1 - x.x0 + 1, y.x1 - y.x0 + 1) > 0.65 && r(x.y1 - x.y0 + 1, y.y1 - y.y0 + 1) > 0.65; };
  const used = new Set<number>(), out: Differs[] = []; let all = 0;
  for (const x of big) {
    if (used.has(x.id)) continue;
    used.add(x.id);
    const s = Math.floor((x.value - 1) / N), p = (x.value - 1) % N;
    // The shape itself, in the picture that has it, and one alike in the other picture that is not there in this one.
    let moved: Differs['moved'];
    for (const [mine, other, l, there] of [[A, B, s, 'b'], [B, A, p, 'a']] as const) {
      const me = mine.list[mine.of[x.first]!]; if (moved || !me || me.n > n * 0.3 || me.value !== l + 1) continue;
      const twin = big.filter(y => !used.has(y.id) && ((there === 'b' ? (y.value - 1) % N : Math.floor((y.value - 1) / N)) === l)).map(y => ({ y, it: other.list[other.of[y.first]!]! })).find(t => t.it && same(me, t.it));
      if (twin) { /* All that is left or missing of these two is told with them. */ for (const y of big) { const v = [Math.floor((y.value - 1) / N), (y.value - 1) % N], [i, j] = there === 'b' ? [0, 1] : [1, 0]; if (v[i] === l && mine.of[y.first] === mine.of[x.first] || v[j] === l && other.of[y.first] === other.of[twin.y.first]) used.add(y.id); } const [from, to] = there === 'b' ? [me, twin.it] : [twin.it, me]; moved = { from: spot(from), to: spot(to) }; }
    }
    all++;
    if (out.length < most) out.push({ ...spot(x), share: x.n / Math.max(1, seen), sketch: mid(sketch, x.id), piece: mid(piece, x.id), ...(moved && { moved }) });
  }
  return { share: off / Math.max(1, seen), list: out, more: all - out.length, sketch: palette([sketch], 6, 0.07, mask), piece: palette([piece], 6, 0.07, mask), map };
}
/** 1 where a line of the drawing would be: beside a clear step of the colour. */
export function edges(p: Pixels, step = 0.09): Uint8Array {
  const { width: w, height: h } = p, out = new Uint8Array(w * h), L = Array.from({ length: w * h }, (_, k) => lab(p.data[k * 4]!, p.data[k * 4 + 1]!, p.data[k * 4 + 2]!));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; if (x + 2 < w && apart(L[k]!, L[k + 2]!) > step || y + 2 < h && apart(L[k]!, L[k + 2 * w]!) > step) out[k] = 1; }
  return out;
}
