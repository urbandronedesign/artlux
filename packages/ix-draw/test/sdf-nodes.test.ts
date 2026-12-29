// The nodes of the wire `sdf` without a graphics card: each has what the contract says, gives a tree that can be asked, and copies, joins and skins mean what their words say.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRAW, SDF_KINDS, SDF_NODES, type Value } from '@artlux/ix-contracts';
import type { Ctx } from '../src/api.ts';
import type { Tree } from '../src/sdf/api.ts';
import { List } from '../src/sdf/list.ts';
import { Field } from '../src/sdf/measure.ts';
import { SdfNodes, type SdfPiece } from '../src/sdf/nodes.ts';
import { place } from './page/sdf-trees.ts';

const nodes = new SdfNodes(), makers = [...nodes.makers, nodes.thing];
/** What this node gives. A pin gets pieces themselves, instead of their names. */
function give(use: string, more: Record<string, unknown> = {}, said: string[] = []): SdfPiece {
  const m = makers.find(m => m.use === `artlux/sdf-${use}@1`)!, i = Object.fromEntries(DRAW[m.use]!.in.map(p => [p.name, p.value])) as Record<string, Value>; for (const k of Object.keys(more)) assert.ok(k in i, `${use} has no pin ${k}`);
  const ctx = { get: (v: unknown) => v ?? null, all: (v: unknown) => [v ?? []].flat(), problem: (t: string) => { said.push(t); } } as unknown as Ctx, s = m.make(ctx, i); m.update(ctx, s, { ...i, ...more } as Record<string, Value>); return m.gives(s) as SdfPiece;
}
const whole = (p: SdfPiece): Tree => ({ is: 'branch', kids: p.kids, join: 'melt', soft: 0 }), field = (p: SdfPiece) => new Field(whole(p), 1e4), at = (x: number, y: number, z: number, size = 1) => ({ kind: 'transform', m: place([x, y, z], size) }), near = (a: number, b: number, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const PIECES = Object.entries(SDF_NODES).filter(([, d]) => d.out[0]!.kind === 'sdf').map(([u]) => u.slice(11, -2)), SHAPES = PIECES.filter(u => SDF_NODES[`artlux/sdf-${u}@1`]!.group === 'Shapes');

test('each node of the contract has its maker, and each maker its node', () => { assert.deepEqual(makers.map(m => m.use).sort(), Object.keys(SDF_NODES).sort()); });
test('each gives a shape with its first values, which the list takes without a word', () => {
  const ball = give('sphere'), l = new List();
  for (const u of PIECES) { const said: string[] = [], p = give(u, SHAPES.includes(u) ? {} : u === 'cut' ? { SDF: ball, Cutters: [give('box', { Transform: at(80, 0, 0) })] } : u === 'melt' || u === 'intersect' ? { SDFs: [ball, give('box')] } : { SDF: ball }, said); l.write(whole(p)); assert.ok(l.shapes > 0, u); assert.deepEqual([...said, ...l.said], [], u); assert.ok(Number.isFinite(field(p).distance(10, 20, 30)), u); }
  for (const Kind of SDF_KINDS) { const f = field(give('shape', { Kind })); let inside = 0; for (let x = -100; x <= 100; x += 5) for (let y = -150; y <= 150; y += 5) for (let z = -100; z <= 100; z += 5) if (f.distance(x, y, z) < 0) inside++; assert.ok(inside > 20, `${Kind}: nothing in it`); assert.ok(f.box.max[0] <= 140 && f.box.max[1] <= 151, `${Kind} is larger than it says: ${f.box.max}`); }
});
test('without a wire they give nothing, and nothing fails; size 0 is nothing', () => {
  for (const u of PIECES) if (!SHAPES.includes(u)) assert.deepEqual(give(u).kids, [], u);
  assert.deepEqual([give('sphere', { Radius: 0 }), give('box', { 'Size Y': 0 }), give('sphere', { Radius: [] })].map(p => p.kids.length), [0, 0, 0]);
  assert.equal(give('cut', { SDF: give('box') }).kids.length, 1);
});
test('values that a graph can send and nobody wants give no fault', () => {
  for (const u of PIECES) for (const bad of [NaN, Infinity, -5, 1e9, 'x', null, [3, 'x', -1]]) { const d = SDF_NODES[`artlux/sdf-${u}@1`]!, i = Object.fromEntries(d.in.filter(p => p.kind === 'number').map(p => [p.name, bad])), k = d.in[0]!.name; const p = give(u, { ...i, ...(!SHAPES.includes(u) && { [k]: d.in[0]!.many ? [give('sphere')] : give('sphere') }), ...(u === 'cut' && { Cutters: [give('box')] }) }), l = new List(); l.write(whole(p)); assert.ok(l.data.every(v => Number.isFinite(v)), `${u} with ${bad}`); assert.ok(Number.isFinite(l.half.x + l.half.y + l.half.z), `${u} with ${bad}`); }
});
test('a list makes copies: they lie beside each other, and a Melt lets each run into the next', () => {
  const row = give('sphere', { Radius: 50, Transform: [at(-60, 0, 0), at(60, 0, 0)] }); assert.equal(row.kids.length, 2);
  near(field(row).distance(0, 0, 0), 10); assert.ok(field(give('melt', { SDFs: [row], Softness: 80 })).distance(0, 0, 0) < 0, 'they melt over the gap');
  const cut = give('cut', { SDF: give('box', { 'Size X': 400 }), Cutters: [row], Softness: 0 }), f = field(cut); assert.ok(f.distance(-60, 0, 0) > 0 && f.distance(60, 0, 0) > 0 && f.distance(0, 0, 0) < 0, 'each copy cuts');
  const moved = give('transform', { SDF: row, Transform: [at(0, 0, 0), at(0, 300, 0, 2)] }); assert.equal(moved.kids.length, 4); near(field(moved).distance(120, 300, 0), -100);
});
test('Intersect leaves what is in all of them; one that is empty leaves nothing', () => {
  const f = field(give('intersect', { SDFs: [give('sphere', { Transform: at(-40, 0, 0) }), give('sphere', { Transform: at(40, 0, 0) })], Softness: 0 })); assert.ok(f.distance(0, 0, 0) < 0 && f.distance(-80, 0, 0) > 0 && f.distance(80, 0, 0) > 0);
  assert.equal(give('intersect', { SDFs: [give('sphere'), give('sphere', { Radius: 0 })] }).kids.length, 0);
});
test('a Torus stands as the one of the shelf 3D; Bend space and Skin do what they say', () => {
  const t = field(give('torus')); near(t.distance(0, 100, 0), -25); near(t.distance(0, 0, 100), Math.hypot(100, 100) - 25); near(field(give('torus', { Transform: at(0, 50, 0, 2) })).distance(200, 50, 0), -50);
  const ball = give('sphere', { Radius: 40 }), r = field(give('repeat', { SDF: ball, 'Count X': 3 })); for (const x of [-250, 0, 250]) near(r.distance(x, 0, 0), -40); assert.ok(r.distance(500, 0, 0) > 200);
  const ring = field(give('ring', { SDF: ball, Count: 4, Radius: 300 })); for (const [x, z] of [[300, 0], [0, 300], [-300, 0]] as const) near(ring.distance(x, 0, z), -40, 0.01);
  const m = field(give('mirror', { SDF: give('sphere', { Radius: 40, Transform: at(100, 0, 0) }) })); near(m.distance(-100, 0, 0), -40); near(m.distance(100, 0, 0), -40);
  const s = field(give('stretch', { SDF: ball, Y: 100 })); near(s.distance(0, 90, 0), 0); near(field(give('round', { SDF: ball, Radius: 10 })).distance(50, 0, 0), 0);
  // The skin is as thick as it says, however the shape is sized.
  const big = give('sphere', { Radius: 40, Transform: at(0, 0, 0, 3) }), shell = field(give('shell', { SDF: big, Thickness: 10 })); near(shell.distance(0, 0, 0), 115); near(shell.distance(120, 0, 0), -5); near(field(give('round', { SDF: big, Radius: 10 })).distance(130, 0, 0), 0);
});
test('256 is the most, and the node says so', () => { const said: string[] = [], l = new List(); l.write(whole(give('sphere', { Transform: Array.from({ length: 300 }, (_, k) => at(k * 10, 0, 0)) }, said))); assert.equal(l.shapes, 256); assert.match(l.said.join(), /at most 256/); });
test('copies of copies stop at what one thing can take: no list makes the next one slow, and the node says so', () => {
  const row = (n: number, step: number) => Array.from({ length: n }, (_, k) => at(k * step, 0, 0)), long = row(10_000, 10), l = new List(), leaves = (t: Tree): number => t.is === 'leaf' ? 1 : t.kids.reduce((n, k) => n + leaves(k), 0), all = (p: SdfPiece) => p.kids.reduce((n, k) => n + leaves(k), 0);
  const said: string[] = [], balls = give('sphere', { Transform: long }, said); assert.equal(all(balls), 257); assert.match(said.join(), /at most 256/);
  // Every node that takes many, behind each other, each with the longest list there is.
  let p = balls; const slow: number[] = [];
  for (let round = 0; round < 4; round++) for (const u of ['transform', 'melt', 'cut', 'intersect', 'round', 'displace', 'transform'] as const) {
    const words: string[] = [], a = performance.now(), many = Array.from({ length: 20 }, () => p); p = give(u, u === 'transform' ? { SDF: p, Transform: long } : u === 'cut' ? { SDF: p, Cutters: many } : u === 'melt' || u === 'intersect' ? { SDFs: many } : { SDF: p }, words); slow.push(performance.now() - a);
    assert.ok(all(p) <= 257, `${u}: ${all(p)}`); if (u !== 'round' && u !== 'displace') assert.match(words.join(), /at most 256/, u);
  }
  const a = performance.now(); l.write(whole(p)); slow.push(performance.now() - a); slow.sort((x, y) => x - y); assert.ok(slow[slow.length >> 1]! < 5 && slow.at(-1)! < 60, `ms: ${slow.map(x => x.toFixed(1)).join(' ')}`);
  // Exactly 256 are all there, without a word, also when 10,000 of size 0 stand before them; and what is kept is the first of all.
  const none: string[] = [], full = give('sphere', { Transform: [...Array.from({ length: 5000 }, () => at(0, 0, 0, 0)), ...row(256, 10)] }, none); l.write(whole(full)); assert.equal(l.shapes, 256); assert.deepEqual([...none, ...l.said], []);
  const kept = give('transform', { SDF: give('sphere', { Transform: row(100, 1) }), Transform: [at(0, 0, 0), at(0, 1000, 0), at(0, 2000, 0)] }); l.write(whole(kept)); assert.equal(l.shapes, 256); assert.equal(all(kept), 257); assert.ok(field(kept).distance(50, 2000, 0) < 0 && field(kept).distance(99, 2160, 0) > 0);
});
test('common shapes side by side are a plain list, for the quick shader; a bend, a skin, a group or a rare shape is not', () => {
  const l = new List(), plain = (p: SdfPiece) => { l.write(whole(p)); return l.plain; }, ball = give('sphere'), box = give('box', { Transform: at(80, 0, 0) });
  for (const u of ['sphere', 'box', 'cylinder', 'capsule', 'cone', 'torus', 'plane']) assert.ok(plain(give(u)), u);
  assert.ok(plain(give('melt', { SDFs: [ball, box] })) && plain(give('cut', { SDF: ball, Cutters: [box] })) && plain(give('transform', { SDF: ball, Transform: at(0, 50, 0, 2) })));
  for (const [u, p] of Object.entries({ shape: give('shape'), twist: give('twist', { SDF: box }), ring: give('ring', { SDF: ball }), round: give('round', { SDF: ball }), group: give('melt', { SDFs: [ball, give('cut', { SDF: box, Cutters: [ball] })] }) })) assert.ok(!plain(p), u);
  assert.ok(plain(ball), 'and back');
});
