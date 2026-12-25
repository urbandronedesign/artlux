// What can be measured in a picture. Nothing here knows what is beautiful.
import { createRequire } from 'node:module';
const { PNG } = createRequire(import.meta.url)('pngjs') as { PNG: { sync: { read(b: Buffer): { width: number; height: number; data: Buffer } } } };

export type Hue = 'red' | 'orange' | 'yellow' | 'green' | 'cyan' | 'blue' | 'purple' | 'pink' | 'white' | 'dark' | 'grey' | 'warm' | 'cold';
/** 0 to 255 each. Wide on purpose: a lit red ball is dark red on one side and pink where the light falls. */
export function isHue(r: number, g: number, b: number, hue: Hue): boolean {
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, s = hi ? d / hi : 0, h = d === 0 ? 0 : ((hi === r ? (g - b) / d + 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6) * 60, full = hi > 45 && s > 0.3;
  switch (hue) {
    case 'red': return full && (h < 18 || h > 342); case 'orange': return full && h >= 12 && h < 46; case 'yellow': return full && h >= 38 && h < 72; case 'green': return full && h >= 72 && h < 170; case 'cyan': return full && h >= 160 && h < 205;
    case 'blue': return full && h >= 195 && h < 262; case 'purple': return full && h >= 250 && h < 318; case 'pink': return hi > 90 && s > 0.15 && h >= 300 && h <= 352; case 'white': return lo > 165 && s < 0.22; case 'grey': return hi > 40 && s < 0.18; case 'dark': return hi < 60;
    case 'warm': return hi > 45 && s > 0.2 && (h < 72 || h > 335); case 'cold': return hi > 25 && s > 0.2 && h >= 160 && h < 275;
  }
}
export const hueOf = (c: readonly number[], hue: Hue): boolean => isHue(c[0]! * 255, c[1]! * 255, c[2]! * 255, hue);
export interface Box { x: number; y: number; w: number; h: number; share: number }
export class Pixels {
  readonly width: number; readonly height: number; readonly data: Uint8Array; readonly png: Buffer;
  constructor(png: Buffer) { const p = PNG.sync.read(png); this.width = p.width; this.height = p.height; this.data = p.data; this.png = png; }
  at(x: number, y: number): [number, number, number] { const i = (Math.min(this.height - 1, Math.max(0, Math.round(y * (this.height - 1)))) * this.width + Math.min(this.width - 1, Math.max(0, Math.round(x * (this.width - 1))))) * 4; return [this.data[i]!, this.data[i + 1]!, this.data[i + 2]!]; }
  /** The part of the picture for which this is true, 0 to 1. `in`: only this part of it, x, y, w, h. */
  share(is: Hue | ((r: number, g: number, b: number) => boolean), [x0, y0, w, h]: readonly number[] = [0, 0, 1, 1]): number { return this.box(is, [x0!, y0!, w!, h!]).share; }
  /** Where it is, without the last 2 % on each side: one lost pixel is no edge. */
  box(is: Hue | ((r: number, g: number, b: number) => boolean), [x0, y0, w, h]: readonly number[] = [0, 0, 1, 1]): Box {
    const f = typeof is === 'string' ? (r: number, g: number, b: number) => isHue(r, g, b, is) : is, X0 = Math.round(x0! * this.width), Y0 = Math.round(y0! * this.height), X1 = Math.round((x0! + w!) * this.width), Y1 = Math.round((y0! + h!) * this.height), cols = new Uint32Array(this.width), rows = new Uint32Array(this.height); let n = 0;
    for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) { const i = (y * this.width + x) * 4; if (f(this.data[i]!, this.data[i + 1]!, this.data[i + 2]!)) { n++; cols[x]!++; rows[y]!++; } }
    const ends = (l: Uint32Array): [number, number] => { let a = 0, s = 0; while (a < l.length && (s += l[a]!) <= n * 0.02) a++; let b = l.length - 1; s = 0; while (b > a && (s += l[b]!) <= n * 0.02) b--; return [a, b]; };
    if (!n) return { x: 0, y: 0, w: 0, h: 0, share: 0 }; const [a, b] = ends(cols), [c, d] = ends(rows);
    return { x: a / this.width, y: c / this.height, w: (b - a + 1) / this.width, h: (d - c + 1) / this.height, share: n / Math.max(1, (X1 - X0) * (Y1 - Y0)) };
  }
  /** The part of the picture that is another one by now. */
  differs(o: Pixels, by = 24): number { let n = 0; for (let i = 0; i < this.data.length; i += 4) if (Math.max(Math.abs(this.data[i]! - o.data[i]!), Math.abs(this.data[i + 1]! - o.data[i + 1]!), Math.abs(this.data[i + 2]! - o.data[i + 2]!)) > by) n++; return n / (this.data.length / 4); }
  mean(): [number, number, number] { const s = [0, 0, 0]; for (let i = 0; i < this.data.length; i += 4) for (let k = 0; k < 3; k++) s[k]! += this.data[i + k]!; return s.map(x => x / (this.data.length / 4)) as [number, number, number]; }
  /** Black, or one colour from edge to edge. */
  get empty(): boolean { const lo = [255, 255, 255], hi = [0, 0, 0]; let odd = 0; const m = this.mean(); for (let i = 0; i < this.data.length; i += 4) { let far = 0; for (let k = 0; k < 3; k++) { const v = this.data[i + k]!; lo[k] = Math.min(lo[k]!, v); hi[k] = Math.max(hi[k]!, v); far = Math.max(far, Math.abs(v - m[k]!)); } if (far > 14) odd++; } return odd < this.data.length / 4 * 0.0015; }
  /** Of a light thing on a dark ground, or the other way round: how many separate spots it has. */
  spots(is: (r: number, g: number, b: number) => boolean, least = 2): number { const seen = new Uint8Array(this.width * this.height); let n = 0; for (let s = 0; s < seen.length; s++) { if (seen[s] || !is(this.data[s * 4]!, this.data[s * 4 + 1]!, this.data[s * 4 + 2]!)) continue; const todo = [s]; seen[s] = 1; let size = 0; while (todo.length) { const i = todo.pop()!; size++; const x = i % this.width; for (const j of [x ? i - 1 : -1, x < this.width - 1 ? i + 1 : -1, i - this.width, i + this.width]) if (j >= 0 && j < seen.length && !seen[j] && is(this.data[j * 4]!, this.data[j * 4 + 1]!, this.data[j * 4 + 2]!)) { seen[j] = 1; todo.push(j); } } if (size >= least) n++; } return n; }
  /** The spots that are not the ground (the colour there is most of), the largest first: middle and size, 0 to 1. */
  blobs(least = 0.0005, by = 40): { x: number; y: number; share: number; colour: [number, number, number] }[] {
    const count = new Map<number, number>(), key = (i: number) => (this.data[i]! >> 4) << 8 | (this.data[i + 1]! >> 4) << 4 | this.data[i + 2]! >> 4; for (let i = 0; i < this.data.length; i += 4) count.set(key(i), (count.get(key(i)) ?? 0) + 1);
    const g = [...count].reduce((a, b) => (b[1] > a[1] ? b : a))[0], ground = [(g >> 8) * 16 + 8, (g >> 4 & 15) * 16 + 8, (g & 15) * 16 + 8], all = this.width * this.height, seen = new Uint8Array(all), out: ReturnType<Pixels['blobs']> = [];
    const is = (i: number) => Math.max(Math.abs(this.data[i * 4]! - ground[0]!), Math.abs(this.data[i * 4 + 1]! - ground[1]!), Math.abs(this.data[i * 4 + 2]! - ground[2]!)) > by;
    for (let s = 0; s < all; s++) { if (seen[s] || !is(s)) continue; const todo = [s]; seen[s] = 1; let n = 0, X = 0, Y = 0; const c = [0, 0, 0]; while (todo.length) { const i = todo.pop()!, x = i % this.width; n++; X += x; Y += (i - x) / this.width; for (let k = 0; k < 3; k++) c[k]! += this.data[i * 4 + k]!; for (const j of [x ? i - 1 : -1, x < this.width - 1 ? i + 1 : -1, i - this.width, i + this.width]) if (j >= 0 && j < all && !seen[j] && is(j)) { seen[j] = 1; todo.push(j); } }
      if (n / all >= least) out.push({ x: X / n / this.width, y: Y / n / this.height, share: n / all, colour: c.map(v => v / n) as [number, number, number] }); }
    return out.sort((a, b) => b.share - a.share);
  }
  /** The longest line of such pixels in one row, as a part of the width. */
  run(is: Hue | ((r: number, g: number, b: number) => boolean), [y0, y1]: readonly number[] = [0, 1]): number { const f = typeof is === 'string' ? (r: number, g: number, b: number) => isHue(r, g, b, is) : is; let best = 0; for (let y = Math.round(y0! * this.height); y < Math.round(y1! * this.height); y++) { let n = 0; for (let x = 0; x < this.width; x++) { const i = (y * this.width + x) * 4; n = f(this.data[i]!, this.data[i + 1]!, this.data[i + 2]!) ? n + 1 : 0; best = Math.max(best, n); } } return best / this.width; }
  /** How far the picture has moved to become the later one, in pixels: x to the right, y down. For small steps of time. `far`: how far it looks. `loose`: what stands still, such as a word, does not count. */
  moved(later: Pixels, far = 16, loose = false): { x: number; y: number; sure: number } {
    const grey = (p: Pixels) => { const g = new Float32Array(p.width * p.height); for (let i = 0; i < g.length; i++) g[i] = Math.max(p.data[i * 4]!, p.data[i * 4 + 1]!, p.data[i * 4 + 2]!); return g; }, a = grey(this), b = grey(later); if (loose) for (let i = 0; i < a.length; i++) if (Math.abs(a[i]! - b[i]!) < 12) a[i] = b[i] = 0; const W = this.width, H = this.height; let best = Infinity, still = 0, at = { x: 0, y: 0 };
    for (let dy = -far; dy <= far; dy++) for (let dx = -far; dx <= far; dx++) { let s = 0, n = 0; for (let y = far; y < H - far; y += 2) for (let x = far; x < W - far; x += 2) { s += Math.abs(a[y * W + x]! - b[(y + dy) * W + x + dx]!); n++; } s /= n; if (!dx && !dy) still = s; if (s < best) { best = s; at = { x: dx, y: dy }; } }
    return { ...at, sure: still ? 1 - best / still : 0 };
  }
}
