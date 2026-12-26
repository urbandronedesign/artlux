// An SVG path as a shape with a front, a back and sides. What counts as inside is what a drawing program fills: by how often the lines turn around a place.
import * as THREE from 'three';
import { flatten, MAX_PATH, svg } from '@artlux/ix-contracts/path';
import { turns } from '../two-d/shape.ts';

type Line = number[];
export interface Sheet { /** Each with its holes. y goes up. */ faces: { outer: Line; holes: Line[] }[]; x: number; y: number; w: number; h: number; wrong?: string }
const MOST = 60_000, NOTHING = { faces: [], x: 0, y: 0, w: 0, h: 0 }, area = (p: Line): number => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j]! * p[i + 1]! - p[i]! * p[j + 1]!; return a / 2; };

export function sheetOf(text: string): Sheet {
  if (!text.trim()) return { ...NOTHING, wrong: 'There is no path. Paste the text of an SVG path into SVG Path, as in "M0 0 L100 0 L50 80 Z".' };
  const { outline, wrong } = svg(text, MAX_PATH); if (wrong) return { ...NOTHING, wrong };
  let lines = outline.map(flatten), x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, many = 0;
  for (const p of lines) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]!); x1 = Math.max(x1, p[i]!); y0 = Math.min(y0, p[i + 1]!); y1 = Math.max(y1, p[i + 1]!); }
  const long = Math.max(x1 - x0, y1 - y0); if (!(long > 0) || !Number.isFinite(long)) return { ...NOTHING, wrong: 'This path is only one place. Nothing can be seen of it.' };
  // Around the middle, so that a path far away from 0 stays exact on the card. Places that nobody could tell apart are one.
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, step = long / 4000;
  lines = lines.map(p => {
    const out: Line = []; for (let i = 0; i < p.length; i += 2) { const x = p[i]! - cx, y = cy - p[i + 1]!, n = out.length; if (!n || Math.hypot(x - out[n - 2]!, y - out[n - 1]!) > step) out.push(x, y); }
    while (out.length > 2 && Math.hypot(out[0]! - out.at(-2)!, out[1]! - out.at(-1)!) <= step) out.length -= 2;
    many += out.length / 2; return out;
  }).filter(p => p.length >= 6 && Math.abs(area(p)) > long * long * 1e-7);
  if (!lines.length) return { ...NOTHING, wrong: 'This path is a line without an inside, so there is nothing to see. Close it around something, or take a Curve.' };
  if (many > MOST) return { ...NOTHING, wrong: `This path is too fine for a 3D shape: ${Math.round(many)} places, ${MOST} at most. Simplify it in the drawing program.` };
  const boxes = lines.map(p => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]!); c = Math.max(c, p[i]!); b = Math.min(b, p[i + 1]!); d = Math.max(d, p[i + 1]!); } return [a, b, c, d] as const; });
  const outers: { p: Line; k: number; size: number }[] = [], holes: { p: Line; x: number; y: number; size: number }[] = [];
  lines.forEach((p, k) => {
    // A place just inside of its longest side. The others say whether it was filled without this line.
    let best = 0, l = -1; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const d = Math.hypot(p[i]! - p[j]!, p[i + 1]! - p[j + 1]!); if (d > l) { l = d; best = i; } }
    const j = (best + p.length - 2) % p.length, ax = p[j]!, ay = p[j + 1]!, bx = p[best]!, by = p[best + 1]!, a = area(p), s = Math.sign(a) * Math.min(step, l / 4) / l, x = (ax + bx) / 2 - (by - ay) * s, y = (ay + by) / 2 + (bx - ax) * s;
    let others = 0; lines.forEach((q, i) => { const b = boxes[i]!; if (i !== k && x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) others += turns([q], x, y); });
    const own = turns([p], x, y) || Math.sign(a), size = Math.abs(a);
    if (!others && others + own) outers.push({ p, k, size }); else if (others && !(others + own)) holes.push({ p, x, y, size });
  });
  const faces = outers.map(o => ({ outer: o.p, holes: [] as Line[] }));
  for (const h of holes) { let at = -1; outers.forEach((o, i) => { if (o.size >= h.size && (at < 0 || o.size < outers[at]!.size) && turns([o.p], h.x, h.y)) at = i; }); if (at >= 0) faces[at]!.holes.push(h.p); }
  return { faces, x: cx, y: -cy, w: x1 - x0, h: y1 - y0 };
}

/** One unit thick when `thick`: the matrix of each copy stretches it. Its sides are round where the line is. `centre`: around its own middle, else where the path says. */
export function solid(s: Sheet, thick: boolean, centre: boolean): THREE.BufferGeometry {
  const p: number[] = [], n: number[] = [], uv: number[] = [], index: number[] = [], dx = centre ? 0 : s.x, dy = centre ? 0 : s.y, z = thick ? 0.5 : 0; let crossed = false;
  const add = (x: number, y: number, at: number, nx: number, ny: number, nz: number): number => { p.push(x + dx, y + dy, at); n.push(nx, ny, nz); uv.push(s.w ? x / s.w + 0.5 : 0.5, s.h ? y / s.h + 0.5 : 0.5); return p.length / 3 - 1; };
  for (const { outer, holes } of s.faces) {
    // Outside against the clock, holes with it.
    const all = [outer, ...holes].map((l, i) => { const v: THREE.Vector2[] = []; for (let k = 0; k < l.length; k += 2) v.push(new THREE.Vector2(l[k]!, l[k + 1]!)); return area(l) > 0 === !i ? v : v.reverse(); }), flat = all.flat();
    const tri = THREE.ShapeUtils.triangulateShape(all[0]!, all.slice(1)), front = p.length / 3;
    let is = 0; for (const [a, b, c] of tri as [number, number, number][]) { const A = flat[a]!, B = flat[b]!, C = flat[c]!; is += Math.abs((B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y)) / 2; }
    const want = Math.abs(area(outer)) - holes.reduce((q, h) => q + Math.abs(area(h)), 0); if (Math.abs(is - want) > want * 0.01) crossed = true;
    for (const v of flat) add(v.x, v.y, z, 0, 0, 1);
    for (const t of tri) index.push(front + t[0]!, front + t[1]!, front + t[2]!);
    if (!thick) continue;
    const back = p.length / 3; for (const v of flat) add(v.x, v.y, -z, 0, 0, -1);
    for (const t of tri) index.push(back + t[2]!, back + t[1]!, back + t[0]!);
    for (const l of all) {
      const m = l.length, out = l.map((a, i) => { const b = l[(i + 1) % m]!, d = Math.hypot(b.x - a.x, b.y - a.y) || 1; return [(b.y - a.y) / d, (a.x - b.x) / d] as const; });
      // Two pieces that meet almost straight are one round side.
      const soft = (i: number, j: number): readonly [number, number] => { const a = out[i]!, b = out[j]!; if (a[0] * b[0] + a[1] * b[1] < 0.8) return a; const x = a[0] + b[0], y = a[1] + b[1], d = Math.hypot(x, y); return [x / d, y / d]; };
      for (let i = 0; i < m; i++) { const a = l[i]!, b = l[(i + 1) % m]!, q = soft(i, (i + m - 1) % m), r = soft(i, (i + 1) % m), k = add(a.x, a.y, z, q[0], q[1], 0); add(a.x, a.y, -z, q[0], q[1], 0); add(b.x, b.y, z, r[0], r[1], 0); add(b.x, b.y, -z, r[0], r[1], 0); index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.userData.crossed = crossed;
  return g;
}
