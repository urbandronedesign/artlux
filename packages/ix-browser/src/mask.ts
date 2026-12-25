// A mask as one byte for each point: how much of it is lit. A port of pieces.rs `coverage` and `size_on`, line for line, so that its edge lies where the native engine puts it. Pure.
import { tessellateBezier } from './show.js';
import type { Mask, Pin, Spot } from './wire.ts';

/** Heights at which a row is read; along the row the edges are exact. */
const LINES = 8;

/** `w` × `h`, the top row first. By hand: a shape that crosses itself is even-odd, several are ONE area without a seam. */
export function coverage(m: Mask, w: number, h: number): Uint8Array<ArrayBuffer> {
  const of = (a: number) => { const v = Math.floor(a * 255 + 0.5); return m.keep ? v : 255 - v; }, out = new Uint8Array(w * h).fill(of(0)), far = (v: number) => Math.min(1e6, Math.max(-1e6, v));
  const shapes = m.polys.map(p => {
    const at = p.map(([x, y]) => [far(x) * w, far(y) * h * LINES] as const);
    return at.flatMap((p0, i) => {
      const p1 = at[(i + 1) % at.length]!, [a, b] = p0[1] <= p1[1] ? [p0, p1] : [p1, p0];
      if (b[1] <= a[1]) return [];
      const slope = (b[0] - a[0]) / (b[1] - a[1]);
      return [{ from: a[1], to: b[1], x: a[0] - slope * a[1], slope }];
    }).sort((a, b) => a.from - b.from);
  });
  const next = shapes.map(() => 0), live: number[][] = shapes.map(() => []), part = new Float32Array(w + 2), step = new Int32Array(w + 2), f = Math.fround;
  const lay = (a: number, b: number) => {
    const i = Math.floor(a), j = Math.floor(b);
    if (i === j) { part[i]! += f(b - a); return; }
    part[i]! += f(i + 1 - a); part[j]! += f(b - j); step[i + 1]! += 1; step[j]! -= 1;
  };
  for (let y = 0; y < h; y++) {
    let any = false;
    for (let l = 0; l < LINES; l++) {
      const at = y * LINES + l + 0.5, runs: [number, number][] = [];
      shapes.forEach((edges, s) => {
        while (next[s]! < edges.length && edges[next[s]!]!.from <= at) live[s]!.push(next[s]!++);
        live[s] = live[s]!.filter(i => edges[i]!.to > at);
        const cross = live[s]!.map(i => Math.min(w, Math.max(0, edges[i]!.x + edges[i]!.slope * at))).sort((a, b) => a - b);
        for (let i = 0; i + 1 < cross.length; i += 2) if (cross[i + 1]! > cross[i]!) runs.push([cross[i]!, cross[i + 1]!]);
      });
      if (!runs.length) continue;
      any = true;
      runs.sort((a, b) => a[0] - b[0]);
      let run = runs[0]!;
      for (const r of runs.slice(1)) { if (r[0] <= run[1]) run = [run[0], Math.max(run[1], r[1])]; else { lay(...run); run = r; } }
      lay(...run);
    }
    if (!any) continue;
    let full = 0;
    for (let x = 0; x < w; x++) { full += step[x]!; out[y * w + x] = of(Math.min(1, f(f(full + part[x]!) / LINES))); }
    part.fill(0); step.fill(0);
  }
  return out;
}

/** How large the picture stands on the projector, for its mask: about one point a pixel, in steps of 64, so that a corner that is dragged does not make it new each time. Never more than the longer side of the projector. */
export function sizeOn(pin: Pin, bezier: readonly Spot[] | null, w: number, h: number): [number, number] {
  const far = (a: Spot, b: Spot) => Math.hypot((a[0] - b[0]) * w, (a[1] - b[1]) * h), N = 8;
  let x: number, y: number;
  if (bezier) {
    const p = tessellateBezier({ points: bezier as Spot[] }, N).points, line = (at: (i: number) => number) => { let n = 0; for (let i = 0; i < N; i++) n += far(p[at(i)]!, p[at(i + 1)]!); return n; }, all = Array.from({ length: N + 1 }, (_, i) => i);
    x = Math.max(...all.map(j => line(i => j * (N + 1) + i))); y = Math.max(...all.map(i => line(j => j * (N + 1) + i)));
  } else { x = Math.max(far(pin.tl, pin.tr), far(pin.bl, pin.br)); y = Math.max(far(pin.tl, pin.bl), far(pin.tr, pin.br)); }
  const most = Math.min(128, Math.max(1, Math.ceil(Math.max(w, h) / 64))), round = (v: number) => Math.min(most, Math.max(1, Math.ceil(v / 64))) * 64;
  return [round(x), round(y)];
}
