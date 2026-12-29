// The SDF formulas on the processor: none says more than the true distance, the boxes hold, the joins reach no farther than `soft`, a ray goes through nothing.
// That the card says the same is in sdf-formulas.cjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Leaf, ShapeFormula, Tree, V4 } from '../src/sdf/api.ts';
import { SHAPES, SKINS, SPACES, joinDistance, last, shapeNamed, spaceNamed, valueNoise } from '../src/sdf/formulas/index.ts';
import { FAR, Field } from '../src/sdf/measure.ts';
import { NOUGHT, SHAPE_CASES, SKIN_CASES, SPACE_CASES, random, type Case } from './page/sdf-formulas-cases.ts';

type P = [number, number, number];
type F = (p: P) => number;
const r = random(11), between = (lo: number, hi: number) => lo + (hi - lo) * r(), place = (s: number): P => [between(-s, s), between(-s, s), between(-s, s)];
const gap = (p: P, q: P) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), of = (f: ShapeFormula, [a, b]: Case): F => p => f.ts(p[0], p[1], p[2], a, b);
function slope(f: F, p: P, h = 1e-6): P { return [0, 1, 2].map(i => { const u: P = [...p], v: P = [...p]; u[i]! += h; v[i]! -= h; return (f(u) - f(v)) / (2 * h); }) as P; }

/** The worst |f(p) - f(q)| / |p - q|: pairs along the steepest way, where a lie shows. */
function steepest(f: F, size: number, n: number, within = Infinity): number {
  let worst = 0;
  for (let i = 0; i < n; i++) {
    const p = place(size);
    if (Math.hypot(...p) > within) continue;
    const g = slope(f, p), l = Math.hypot(...g), step = 10 ** between(-4, -0.5), way = r() < 0.7 && l > 0 ? g : place(1), k = step / Math.hypot(...way);
    const q: P = [p[0] + way[0] * k, p[1] + way[1] * k, p[2] + way[2] * k];
    if (Math.hypot(...q) <= within) worst = Math.max(worst, Math.abs(f(q) - f(p)) / gap(p, q));
  }
  return worst;
}
/** Places on the surface, found by halving between a place inside and one outside. */
function surface(f: F, size: number, n: number): P[] {
  const out: P[] = [], inside: P[] = [];
  for (let i = 0; i < 300000 && inside.length < 4000; i++) { const p = place(size); if (f(p) < 0) inside.push(p); }
  if (!inside.length) return out;
  while (out.length < n) {
    let u = inside[(r() * inside.length) | 0]!, v = place(size);
    if (f(v) <= 0) continue;
    for (let k = 0; k < 30; k++) { const m: P = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, (u[2] + v[2]) / 2]; if (f(m) < 0) u = m; else v = m; }
    out.push(v);
  }
  return out;
}

const BOUND = ['ellipsoid', 'gyroid', 'moebius', 'helix'];
test('shapes: no NaN at the origin, on the axes and at size nought; kinds are fixed', () => {
  assert.deepEqual(SHAPES.map(f => f.kind), Array.from({ length: 20 }, (_, i) => i + 1));
  assert.deepEqual(SHAPES.map(f => f.name), ['sphere', 'box', 'cylinder', 'capsule', 'cone', 'torus', 'plane', 'ellipsoid', 'prism', 'pyramid', 'octahedron', 'link', 'frame', 'gyroid', 'moebius', 'tetrahedron', 'vesica', 'solidAngle', 'arc', 'helix']);
  assert.deepEqual(SPACES.map(f => `${f.kind} ${f.name}`), ['1 repeat', '2 ring', '3 mirror', '4 twist', '5 bend', '6 stretch', '7 fold']);
  assert.deepEqual(SKINS.map(f => `${f.kind} ${f.name}`), ['1 round', '2 shell', '3 noise', '4 ripples']);
  const places: P[] = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1], [1, 1, 1], [5, -5, 5]];
  for (const f of SHAPES) for (const c of [...SHAPE_CASES[f.name]!, NOUGHT]) for (const p of places) assert.ok(Number.isFinite(of(f, c)(p)), `${f.name} ${c[0]} at ${p}: ${of(f, c)(p)}`);
  for (const f of SPACES) for (const c of [...SPACE_CASES[f.name]!, NOUGHT]) for (const p of places) assert.ok(f.ts(...p, ...c).every(Number.isFinite), `${f.name} ${c[0]} at ${p}`);
  for (const f of SKINS) for (const c of [...SKIN_CASES[f.name]!, NOUGHT]) for (const p of places) assert.ok(Number.isFinite(f.ts(0.1, ...p, ...c)), `${f.name} at ${p}`);
});

test('shapes: never more than the true distance times `lies`, and the box holds them', () => {
  for (const f of SHAPES) for (const c of SHAPE_CASES[f.name]!) {
    const d = of(f, c), lies = f.lies(...c), at = `${f.name} [${c[0]}]`;
    assert.ok(steepest(d, 2.5, 20000) <= lies * (1 + 1e-6), `${at}: steeper than ${lies}: ${steepest(d, 2.5, 20000)}`);
    const box = f.box(...c);
    for (let i = 0; i < 20000; i++) { const p = place(4); if (p.some((v, k) => Math.abs(v) > box[k]! + 1e-9)) assert.ok(d(p) > 0, `${at}: outside its box at ${p}: ${d(p)}`); }
    if (f.name === 'plane') continue;
    const on = surface(d, Math.max(...box) * 1.05, 4000);
    if (!on.length) continue;
    for (let i = 0; i < 400; i++) {
      const p = place(2.5), near = on.reduce((m, q) => Math.min(m, gap(p, q)), Infinity);
      assert.ok(Math.abs(d(p)) <= lies * near + 1e-7, `${at}: says ${d(p)} at ${p}, the surface is ${near} away`);
    }
  }
});

test('the exact shapes: a step of the distance down the slope lands on the surface', () => {
  for (const f of SHAPES.filter(f => !BOUND.includes(f.name))) for (const c of SHAPE_CASES[f.name]!) {
    const d = of(f, c);
    let n = 0, missed = 0;
    for (let i = 0; i < 6000; i++) {
      const p = place(2.5), v = d(p), g = slope(d, p), l = Math.hypot(...g);
      if (v < 1e-3 || l === 0) continue;
      n++;
      if (Math.abs(d([p[0] - v * g[0] / l, p[1] - v * g[1] / l, p[2] - v * g[2] / l])) > 1e-4) missed++;
    }
    // A few places lie on a ridge where no single slope exists.
    assert.ok(missed <= n * 0.002, `${f.name} [${c[0]}]: ${missed} of ${n} are not exact`);
  }
});

test('the shapes that were derived here: inside is where it should be', () => {
  const inside: Record<string, (p: P, a: V4) => boolean> = {
    pyramid: ([x, y, z], [s, h]) => y > -h && Math.max(Math.abs(x), Math.abs(z)) < s * (h - y) / (2 * h),
    tetrahedron: ([x, y, z], [s]) => Math.max(-x - y - z, -x + y + z, x - y + z, x + y - z) < s,
    prism: ([x, y, z], [R, h, n]) => Math.abs(y) < h && Array.from({ length: n }, (_, i) => (2 * i + 1) * Math.PI / n).every(t => x * Math.sin(t) + z * Math.cos(t) < R * Math.cos(Math.PI / n)),
    vesica: ([x, y, z], [h, w]) => { const c = (h * h - w * w) / (2 * w); return Math.hypot(Math.hypot(x, z) + c, y) < c + w; },
  };
  for (const [name, is] of Object.entries(inside)) for (const c of SHAPE_CASES[name]!) {
    let n = 0;
    for (let i = 0; i < 40000; i++) { const p = place(1.4), v = of(shapeNamed(name), c)(p); if (Math.abs(v) < 1e-6) continue; assert.equal(v < 0, is(p, c[0]), `${name} [${c[0]}] at ${p}: ${v}`); if (v < 0) n++; }
    assert.ok(n > 10, `${name} [${c[0]}] has an inside`);
  }
});

test('space: never more than `lies` within its reach, and the box holds what comes out', () => {
  const box = shapeNamed('box'), ball: F = p => Math.hypot(p[0] - 0.2, p[1] + 0.15, p[2] - 0.1) - 0.25, big: F = p => Math.hypot(p[0] - 0.4, p[1], p[2]) - 1.3;
  for (const f of SPACES) for (const c of SPACE_CASES[f.name]!) {
    const [a, b] = c, plain = (f.name === 'repeat' || f.name === 'ring') && a[3] === 1, at = `${f.name} [${a}] [${b}]`;
    // All the same way round is promised only for a shape that fits its cell and is the same mirrored.
    const small: F = p => box.ts(p[0], p[1], p[2], [0.25, 0.2, 0.15, 0.05], [0, 0, 0, 0]);
    for (const [what, shape] of plain ? [['small', small]] as const : [['small', small], ['ball', ball], ['big', big]] as const) for (const reach of [1, 4]) {
      const g: F = p => shape(f.ts(p[0], p[1], p[2], a, b) as P), lies = f.lies(a, b, reach), got = steepest(g, reach, 20000, reach);
      assert.ok(got <= lies * (1 + 1e-6), `${at} ${what} reach ${reach}: ${got} > ${lies}`);
      for (let i = 0; i < 3000; i++) { const p = place(reach); assert.ok(Math.hypot(...f.ts(...p, a, b)) <= Math.hypot(...p) + f.farther(a, b) + 1e-9, `${at}: farther than said`); }
    }
    const half: P = [0.4, 0.3, 0.2], out = f.box(half, a, b), inside: F = p => box.ts(...(f.ts(p[0], p[1], p[2], a, b) as P), [...half, 0], [0, 0, 0, 0]);
    for (let i = 0; i < 30000; i++) { const p = place(6); if (p.some((v, k) => Math.abs(v) > out[k]! + 1e-9)) assert.ok(inside(p) > 0, `${at}: outside the box at ${p}`); }
  }
});

test('skin: `lies` and `grows` hold; the noise stays in -1 to 1 and is never steeper than 3', () => {
  const ball: F = p => Math.hypot(...p) - 0.8;
  for (const f of SKINS) for (const c of SKIN_CASES[f.name]!) {
    const g: F = p => f.ts(ball(p), p[0], p[1], p[2], ...c), lies = f.lies(...c), got = steepest(g, 2, 30000);
    assert.ok(got <= lies * (1 + 1e-6), `${f.name} [${c[0]}]: ${got} > ${lies}`);
    for (let i = 0; i < 20000; i++) { const p = place(2); if (ball(p) > f.grows(...c) + 1e-9) assert.ok(g(p) > 0, `${f.name} [${c[0]}]: grew more than said`); }
  }
  const n: F = p => valueNoise(p[0], p[1], p[2], 3);
  let most = 0;
  for (let i = 0; i < 100000; i++) most = Math.max(most, Math.abs(n(place(40))));
  assert.ok(most <= 1 && most > 0.9, `${most}`);
  const steep = steepest(n, 8, 100000);
  assert.ok(steep <= 3 && steep > 1.5, `${steep}`);
});

test('joins: farther apart than `soft`, exactly the hard one; lower by soft/4 at most', () => {
  const hard = [(a: number, b: number) => Math.min(a, b), (a: number, b: number) => Math.max(a, -b), (a: number, b: number) => Math.max(a, b)];
  for (let i = 0; i < 200000; i++) {
    const a = between(-2, 2), b = between(-2, 2), k = i % 10 === 0 ? 0 : between(0, 1);
    for (const [mode, h] of hard.entries()) {
      const d = joinDistance(mode, a, b, k), share = last.share, apart = Math.abs(mode === 0 ? a - b : mode === 1 ? a + b : a - b);
      assert.ok(Math.abs(d - h(a, b)) <= k / 4 + 1e-12 && (mode === 0 ? d <= h(a, b) + 1e-12 : d >= h(a, b) - 1e-12));
      assert.ok(share >= 0 && share <= 1);
      if (apart >= k) { assert.equal(d, h(a, b), `${mode} ${a} ${b} ${k}`); assert.ok(share === 0 || share === 1); }
    }
  }
  assert.equal(joinDistance(0, FAR, 0.5, 0.3), 0.5);
  assert.equal(joinDistance(1, FAR, 0.5, 0.3), FAR);
});

// ---- whole trees ----
const Z4: V4 = [0, 0, 0, 0];
function matrix(at: P, size: number, turnY: number, turnX: number): number[] {
  const c = Math.cos(turnY), s = Math.sin(turnY), u = Math.cos(turnX), v = Math.sin(turnX);
  return [c * size, 0, -s * size, 0, s * v * size, u * size, c * v * size, 0, s * u * size, -v * size, c * u * size, 0, at[0], at[1], at[2], 1];
}
const pick = <T>(l: readonly T[]): T => l[(r() * l.length) | 0]!;
const THIN: [string, V4, V4?][] = [['torus', [0.5, 0.01, 0, 0]], ['box', [0.5, 0.004, 0.4, 0]], ['helix', [0.4, 0.02, 0.3, 0.6]], ['moebius', [0.5, 0.2, 0.006, 3]], ['frame', [0.4, 0.4, 0.4, 0.02]]];
function leaf(id: number): Leaf {
  const thin = r() < 0.3 ? pick(THIN) : null, name = thin?.[0] ?? pick(SHAPES.filter(f => f.name !== 'plane')).name;
  const l: Leaf = { is: 'leaf', shape: name, a: thin?.[1] ?? pick(SHAPE_CASES[name]!)[0], m: matrix(place(0.8), between(0.3, 0.8), between(0, 6), between(0, 6)), join: pick(['melt', 'melt', 'melt', 'cut', 'intersect']), soft: r() < 0.5 ? 0 : between(0, 0.3), colour: [1, 1, 1], id };
  if (r() < 0.35) { const s = pick(SPACES); l.space = [{ op: s.name, a: pick(SPACE_CASES[s.name]!.filter(c => !((s.name === 'repeat' || s.name === 'ring') && c[0][3] === 1)))[0], b: pick(SPACE_CASES[s.name]!)[1] }]; }
  if (r() < 0.3) { const s = pick(SKINS), c = s.name === 'shell' ? [[0.004, 0, 0, 0], Z4] as Case : pick(SKIN_CASES[s.name]!); l.skin = [{ op: s.name, a: c[0] }]; }
  return l;
}
function tree(): Tree {
  let id = 0;
  const kids: Tree[] = [];
  for (let i = 0, n = 1 + ((r() * 4) | 0); i < n; i++) kids.push(r() < 0.2 ? { is: 'branch', kids: [leaf(id++), leaf(id++)], join: 'melt', soft: 0.1, m: matrix(place(0.5), between(0.7, 1.3), between(0, 6), 0), space: r() < 0.4 ? [{ op: 'twist', a: [between(-1, 1), 0, 0, 0] }] : [] } : leaf(id++));
  if (kids[0]!.join !== 'melt') kids[0]!.join = 'melt';
  return { is: 'branch', kids, join: 'melt', soft: 0 };
}

test('a whole tree: never more than `lies` inside its box, nothing outside it, and a ray goes through nothing', () => {
  let hits = 0, seen = 0, worstSteep = 0;
  for (let n = 0; n < 120; n++) {
    const t = tree(), field = new Field(t), { min, max } = field.box, f: F = p => field.distance(p[0], p[1], p[2]), why = () => `tree ${n}: ${JSON.stringify(t, (k, v) => (k === 'm' ? v.map((x: number) => +x.toFixed(3)) : v))}`;
    if (min[0] > max[0]) continue;
    const reach = Math.hypot(...[0, 1, 2].map(i => Math.max(Math.abs(min[i]!), Math.abs(max[i]!))));
    for (let i = 0; i < 1500; i++) {
      const p = [0, 1, 2].map(k => between(Math.max(min[k]!, -6), Math.min(max[k]!, 6))) as P, g = slope(f, p), l = Math.hypot(...g) || 1, q = p.map((v, k) => v + g[k]! / l * 1e-3) as P;
      // Reach is that of the box, but not more than the field was made for.
      if (gap(p, q) > 0 && Math.hypot(...q) <= Math.min(reach, 20)) worstSteep = Math.max(worstSteep, Math.abs(f(q) - f(p)) / gap(p, q) / field.lies);
      assert.ok(worstSteep <= 1 + 1e-6, `${why()} at ${p}: ${worstSteep} of lies ${field.lies}`);
      const out = place(Math.min(reach * 1.5, 12));
      if (out.some((v, k) => v < min[k]! - 1e-6 || v > max[k]! + 1e-6)) assert.ok(f(out) > 0, `${why()}: something outside the box at ${out}: ${f(out)}`);
    }
    for (let i = 0; i < 40; i++) {
      // From outside, towards a place in the box.
      const from = place(1).map(v => v * 1) as P, len = Math.hypot(...from) || 1, o = from.map(v => v / len * Math.min(reach, 6) * 1.2) as P;
      const to = [0, 1, 2].map(k => between(Math.max(min[k]!, -2), Math.min(max[k]!, 2))) as P, d = gap(o, to), way = to.map((v, k) => (v - o[k]!) / d) as P;
      if (f(o) <= 0) continue;
      let first = Infinity;
      for (let s = 0; s < 2 * d && first === Infinity; s += 0.002) if (f([o[0] + way[0] * s, o[1] + way[1] * s, o[2] + way[2] * s]) < 0) first = s;
      const hit = field.ray(o, way, 2 * d);
      if (first < Infinity) {
        seen++;
        assert.ok(hit && hit.distance <= first + 1e-3, `${why()} ray ${o} ${way}: inside at ${first}, the walk says ${hit?.distance}`);
        if (hit) { hits++; assert.ok(f(hit.at) < 0.01 && hit.id >= 0 && Math.abs(Math.hypot(...hit.normal) - 1) < 1e-6, `${why()}: a hit in the air ${JSON.stringify(hit)}`); }
      }
    }
  }
  assert.ok(seen > 1000, `only ${seen} rays met something`);
  console.log(`${seen} rays went into something, ${hits} hits; steepest ${worstSteep.toFixed(3)} of lies`);
});

test('a ray: the place, the way out, the thing; soft joins, sizes, an empty tree', () => {
  const ball = (x: number, id: number, more: Partial<Leaf> = {}): Leaf => ({ is: 'leaf', shape: 'sphere', a: [1, 0, 0, 0], m: matrix([x, 0, 0], 0.5, 0, 0), join: 'melt', soft: 0, colour: [1, 1, 1], id, ...more });
  const two = new Field({ is: 'branch', kids: [ball(-1, 7), ball(1, 9)], join: 'melt', soft: 0 }), h = two.ray([1, 0, 4], [0, 0, -2])!;
  assert.ok(Math.abs(h.distance - 3.5) < 1e-3 && h.id === 9 && Math.abs(h.at[2] - 0.5) < 1e-3 && h.normal[2] > 0.999, JSON.stringify(h));
  assert.equal(two.ray([0, 0, 4], [0, 0, -1]), null);
  assert.equal(two.ray([1, 0, 4], [0, 0, -1], 3), null);
  assert.equal(two.ray([1, 0, 0], [0, 0, -1])!.distance, 0);
  // A cut face is still the thing that was cut.
  const cut = new Field({ is: 'branch', kids: [ball(0, 1), ball(0.4, 2, { join: 'cut' })], join: 'melt', soft: 0 });
  assert.equal(cut.ray([3, 0, 0], [-1, 0, 0])!.id, 1);
  assert.equal(new Field({ is: 'branch', kids: [], join: 'melt', soft: 0 }).ray([0, 0, 4], [0, 0, -1]), null);
  // An endless repeat and a plane: endless boxes, and still a ray that ends.
  const many = new Field(ball(0, 3, { space: [{ op: 'repeat', a: [1.5, 0, 1.5, 1] }], m: matrix([0, 0, 0], 1, 0, 0), a: [0.3, 0, 0, 0] }));
  assert.ok(Math.abs(many.ray([30, 3, 30], [0, -1, 0])!.distance - 2.7) < 1e-3);
  assert.equal(spaceNamed('repeat').kind, 1);
});
