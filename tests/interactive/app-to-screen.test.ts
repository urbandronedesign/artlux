// The graph counts where a place is in the picture; here it is held against the camera that draws the picture, and against a flock that swims on meanwhile.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { Order, Project, Value, Visit } from '@artlux/ix-contracts';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DRAW } from '@artlux/ix-contracts';
import { evaluateFrame, GIVEN, registry, startFrame } from '@artlux/ix-graph';
import { lensOf, onScreen } from '../../packages/ix-graph/src/screen.ts';
import { around, usualEye } from '../../packages/ix-draw/src/three-d/around.ts';
import type { Eye } from '../../packages/ix-draw/src/three-d/entity.ts';
import { Flock, TOLD } from '../../packages/ix-draw/src/three-d/flock.ts';
import { offAxis, point } from '../../packages/ix-draw/src/three-d/stage.ts';
import { forWire, MOST_CLOUDS, MOST_TOLD, type Ctx } from '../../packages/ix-draw/src/api.ts';
import { follow, toScreen } from '../../packages/ix-draw/src/three-d/to-screen.ts';
import { goodGave } from '../../packages/ix-scene/src/link-parts.ts';
import { budget } from '../../packages/ix-scene/src/file.ts';

let s = 7; const chance = () => { s = Math.imul(s, 1103515245) + 12345 | 0; return (s >>> 1) / 2 ** 31; }, some = (a: number, b: number) => a + (b - a) * chance();
/** As `aim` in three-d/index.ts. */
function real(eye: Eye, w: number, h: number): THREE.Camera {
  const far = 1e6; let c: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  if (eye.flat) { const half = eye.at.distanceTo(eye.to) * Math.tan(eye.angle * Math.PI / 360); c = new THREE.OrthographicCamera(-half * w / h, half * w / h, half, -half, -far, far); } else c = new THREE.PerspectiveCamera(eye.angle, w / h, 1, far);
  point(c, eye); offAxis(c, w, h, eye.shift); c.updateProjectionMatrix(); return c;
}
test('the same as the camera of the Renderer: any place, angle, roll, shift, flat or not, any shape of picture', () => {
  let seen = 0, looked = 0;
  for (let k = 0; k < 4000; k++) {
    const orbit = k % 2 === 1, use = `artlux/${orbit ? 'orbit-camera' : 'camera'}@1`, above = k % 20 === 0, i: Record<string, Value> = orbit ? { Yaw: some(-2, 2), Pitch: some(-0.3, 0.3), Distance: some(50, 3000), 'Target X': some(-500, 500), 'Target Y': some(-500, 500), 'Target Z': some(-500, 500), Angle: some(5, 140) }
      : { X: some(-2000, 2000), Y: some(-2000, 2000), Z: some(-2000, 2000), 'Target X': some(-500, 500), 'Target Y': some(-500, 500), 'Target Z': some(-500, 500), Angle: some(5, 140), Flat: chance() < 0.3, Roll: chance() < 0.5 ? 0 : some(-200, 200), 'Shift X': some(-1, 1), 'Shift Y': some(-1, 1) };
    if (above && !orbit) Object.assign(i, { 'Target X': i.X, 'Target Z': i.Z });
    const m = around.find(m => m.use === use)!, eye = m.make(null!, i) as Eye; m.update(null!, eye, i); const h = Math.round(some(200, 2000)), w = Math.round(some(200, 3000)), c = real(eye, w, h), l = lensOf({ use, in: i });
    for (let j = 0; j < 4; j++) {
      const p = new THREE.Vector3(some(-800, 800), some(-800, 800), some(-800, 800)), z = -p.clone().applyMatrix4(c.matrixWorldInverse).z, q = p.clone().project(c), r = onScreen(l, p.toArray(), w / h); if (!eye.flat && z < 1) { if (z < 0) assert.equal(r.seen, false); continue; }
      const x = q.x * 500 * w / h, y = -q.y * 500; if (Math.abs(x) > 5e4 || Math.abs(y) > 5e4) continue; const d = Math.hypot(r.x - x, r.y - y); assert.ok(d < 1e-3 * Math.max(1, Math.hypot(x, y) / 100), `${use} ${JSON.stringify(i)}: ${r.x} ${r.y} is not ${x} ${y}`); looked++;
      if (Math.abs(Math.abs(q.x) - 1) > 1e-6 && Math.abs(Math.abs(q.y) - 1) > 1e-6) assert.equal(r.seen, Math.abs(q.x) < 1 && Math.abs(q.y) < 1); seen += +r.seen;
      // Scale: a short stick across the look, there.
      const e = p.clone().add(new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 0).multiplyScalar(0.01)).project(c), long = (e.x - q.x) * 500 * w / h; const g = p.clone().add(new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 1).multiplyScalar(0.01)).project(c), high = (g.y - q.y) * 500; assert.ok(Math.abs(Math.hypot(long, 0) / 0.01 - r.scale) < 0.02 * r.scale + 1e-3 && Math.abs(high / 0.01 - r.scale) < 0.02 * r.scale + 1e-3, `Scale ${r.scale}, seen ${long / 0.01} ${high / 0.01}`);
    }
  }
  assert.ok(looked > 5000 && seen > 1000, `${looked} ${seen}`);
  const u = usualEye(), a = lensOf(null); assert.ok(Math.hypot(a.at[0] - u.at.x, a.at[1] - u.at.y, a.at[2] - u.at.z) < 1e-6, 'without a camera: the one that the Renderer takes');
});
test('a ring stays on its fish though the graph hears of it one image later; and on the same fish when others go', () => {
  const f = new Flock(), w = { count: 60, length: 60, speed: 200, space: [0, 0, 0, 1200, 500, 600] as const, together: 0.5, apart: 0.5, same: 0.5, spread: 0.2, seed: 1, come: [], flee: [], reach: 250, rocks: [], others: new Float32Array(0) }, row = { all: [], at: NaN } as Parameters<typeof follow>[0]; const off: number[] = [], late: number[] = []; let before: { x: number; y: number; z: number; v: number[]; here: boolean }[] = [];
  const now = () => { const t = new Float64Array(f.n * TOLD); f.give(w as never, t); const ids: number[] = [], m: number[] = []; for (let k = 0; k < f.n; k++) if (t[k * TOLD + 8]! > 1e-3) { ids.push(k); m.push(...Array(12).fill(0), t[k * TOLD]!, t[k * TOLD + 1]!, t[k * TOLD + 2]!, 1); } return { count: ids.length, m: Float32Array.from(m), ids: Uint32Array.from(ids) }; };
  for (let k = 0; k < 600; k++) {
    f.go(w as never, 1 / 60); const p = now();
    if (k > 60) row.all.forEach((o, j) => { const b = before[j]!, i = p.ids.indexOf(o.id) * 16; off.push(Math.hypot(b.x + b.v[0]! / 60 - p.m[i + 12]!, b.y + b.v[1]! / 60 - p.m[i + 13]!, b.z + b.v[2]! / 60 - p.m[i + 14]!)); late.push(Math.hypot(b.x - p.m[i + 12]!, b.y - p.m[i + 13]!, b.z - p.m[i + 14]!)); });
    follow(row, p, 12, k * 1000 / 60); before = row.all.map(o => ({ ...o, v: [...o.v] }));
  }
  // One that turns away from another in this very image cannot be foreseen: that is a hundredth of them, and some units.
  const share = (l: number[], q: number) => l.sort((a, b) => a - b)[Math.floor((l.length - 1) * q)]!; assert.equal(row.all.length, 12); assert.ok(share(off, 0.5) < 0.05 && share(off, 0.99) < 1.2 && share(off, 1) < 5, `off by ${[0.5, 0.99, 1].map(q => share(off, q))}`); assert.ok(share(late, 0.5) > 2, `without the speed ${share(late, 0.5)}`);
  const ids = row.all.map(o => o.id), p = now(), keep = [...p.ids.keys()].filter(k => ![2, 5].includes(p.ids[k]!)), less = { count: keep.length, ids: Uint32Array.from(keep, k => p.ids[k]!), m: Float32Array.from(keep.flatMap(k => [...p.m.slice(k * 16, k * 16 + 16)])) }; follow(row, less, 12, 1e4); const after = row.all.map(o => o.id);
  assert.deepEqual(after.filter((_, k) => ![2, 5].includes(ids[k]!)), ids.filter(i => ![2, 5].includes(i)), 'the others keep their place'); assert.equal(new Set(after).size, 12, 'and two new ones take the free ones');
});

const ref = (node: string): Value => ({ kind: 'ref', of: 'points', run: 0, node }) as unknown as Value, piece = (nodes: Record<string, object>, wires: object[] = []): Project => ({ format: 1, name: 'P', root: { nodes: Object.fromEntries(Object.entries(nodes).map(([k, n]) => [k, { at: [0, 0], ...n }])), wires }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } }) as unknown as Project;
const visit = { format: 1, now: 0, visit: 1, nextRun: 100, runs: { 0: { id: 0, part: 'root', node: null, parent: null, since: 0 } }, machines: {}, channels: {}, pucks: {} } as unknown as Visit;
const shoal = piece({ f: { use: 'artlux/flock@1' }, s: { use: 'artlux/world-to-screen@1', in: { Count: { value: MOST_TOLD } } } }, [{ from: ['f', 'Points'], to: ['s', 'Points'] }]), pass = (values: unknown, node = 's', p = shoal, left = budget()) => goodGave(p, visit, { run: 0, node, values }, left);
/** What the page really sends for clouds of so many points each. */
const sent = (clouds: number, count: number, t = 100): Value => { let said: Value = null; const m = new Float32Array(count * 16); for (let k = 0; k < count; k++) m.set([k * 10, 20, -30], k * 16 + 12);
  const node = toScreen.make(null!, {}); toScreen.update({ now: { t, dt: 16, seed: 1 }, get: () => ({ is: 'points', count, m, ids: Uint32Array.from({ length: count }, (_, k) => k) }), out: (_: string, v: Value) => { said = v; } } as unknown as Ctx, node, { Count: MOST_TOLD, Points: Array.from({ length: clouds }, (_, k) => ref(k ? `f${k}` : 'f')) as unknown as Value }); return said; };
test('the whole way: what the page says of a flock goes through the door of the app and is a place in the picture', () => {
  const said = sent(1, 3), values = pass(JSON.parse(JSON.stringify({ '#places': said }))); assert.ok(values, 'it came through'); const f = evaluateFrame(shoal, registry, visit, startFrame(), { t: 100, orders: [{ kind: 'gave', run: 0, node: 's', values }] as unknown as Order[], pucks: [], touches: [] });
  const at = (f.values['0/s'] as unknown as { At: { x: number; y: number }[] }).At, l = lensOf(null); assert.equal(at.length, 3); at.forEach((p, k) => { const q = onScreen(l, [k * 10, 20, -30], 16 / 9); assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 1e-6); }); assert.deepEqual(f.problems, []);
  assert.ok(pass({ '#places': sent(MOST_CLOUDS + 5, MOST_TOLD + 5) }), 'the most that a page says is not too much'); assert.deepEqual(pass({ '#places': [] }), { '#places': [] }, 'none is there any more');
});
test('the door lets through only what the page of ours would say, only from this node, and one fault stops all of it', () => {
  const row = (...more: unknown[]) => ['0/f', 100, ...more], fish = [1, 2, 3, 0, 0, 0, 1], good = row(...fish); assert.ok(pass({ '#places': [good] }));
  const bad: Record<string, unknown> = { 'no list': { 0: good }, 'a text': '0/f', 'a row that is none': [good, 5], 'a row without a moment': [['0/f']], 'no name': [[5, 100, ...fish]], 'another name': [['f', 100, ...fish]], 'a long name': [[`0/${'f'.repeat(400)}`, 100, ...fish]], 'a moment that is a text': [['0/f', '100', ...fish]], 'half a fish': [row(1, 2, 3)], 'a place that is a text': [row('1', 2, 3, 0, 0, 0, 1)],
    'no number': [row(NaN, 2, 3, 0, 0, 0, 1)], 'without an end': [row(1, 2, 3, Infinity, 0, 0, 1)], 'too large': [row(1e300, 2, 3, 0, 0, 0, 1)], 'half there': [row(1, 2, 3, 0, 0, 0, 0.5)], 'a list in a place': [row([1], 2, 3, 0, 0, 0, 1)], 'an object': [row({ valueOf: () => 1 }, 2, 3, 0, 0, 0, 1)], 'a hole': [Object.assign(row(...fish), { length: 2 + 14 })], 'one good, one bad': [good, row(1, 2, 3, 0, 0, 0, 2)],
    'too many fish': [row(...Array.from({ length: MOST_TOLD + 1 }, () => fish).flat())], 'too many shoals': Array.from({ length: MOST_CLOUDS + 1 }, () => good) };
  for (const [what, v] of Object.entries(bad)) assert.equal(pass({ '#places': v }), null, what);
  assert.equal(pass({ '#other': [good] }), null, 'no other name'); assert.equal(pass({ '#places': [good] }, 's', shoal, budget(5)), null, 'no more than an image may bring');
  assert.equal(pass({ '#places': [good] }, 'f'), null, 'no other node'); const own = piece({ s: { use: 'artlux/three@1', set: { Pins: '{"inputs":[],"outputs":[{"name":"At","kind":"number","value":0}],"events":[]}' } } }); assert.deepEqual(pass({ '#places': [good], At: 2 }, 's', own), { At: 2 }, 'nor code of an author');
});

/** One image of a piece with this node alone, after the page has given it that. */
const heard = (use: string, values: Record<string, unknown>): Record<string, Value> | null => { const p = piece({ s: { use } }), through = pass(JSON.parse(JSON.stringify(values)), 's', p); return through && evaluateFrame(p, registry, visit, startFrame(), { t: 100, orders: [{ kind: 'gave', run: 0, node: 's', values: through }] as unknown as Order[], pucks: [], touches: [] }).values['0/s'] as unknown as Record<string, Value>; };
test('the names of the parts of a model and of a drawing come into the graph, whole or not at all', () => {
  for (const [use, name] of [['artlux/model-parts@1', 'Parts'], ['artlux/svg-file@1', 'Names']] as const) {
    assert.deepEqual(heard(use, { [name]: ['Hull', 'Sail'] })?.[name], ['Hull', 'Sail'], use); assert.deepEqual(heard(use, { [name]: [] })?.[name], [], `${use}: none`);
    const most = forWire([...Array.from({ length: 900 }, (_, k) => `Part ${k}`), 'x'.repeat(5000)]); assert.equal((heard(use, { [name]: most })![name] as unknown as string[]).length, 500, 'the most that a page says');
    for (const [what, v] of Object.entries({ 'no list': 'Hull', 'a number in it': ['Hull', 5], 'a list in it': ['Hull', ['Sail']], nothing: ['Hull', null], 'a hole': Object.assign(['Hull'], { length: 3 }), 'too many': Array(1001).fill('Hull'), 'too long': ['x'.repeat(1001)] })) assert.equal(pass({ [name]: v }, 's', piece({ s: { use } })), null, `${use}: ${what}`);
    assert.equal(heard(use, { [`${name} 2`]: ['Hull'] }), null, 'no output of it');
  }
  const m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 7, 1], touch = 'artlux/touch-places@1'; assert.deepEqual(heard(touch, { Places: [{ kind: 'transform', m }] })!.Places, [{ kind: 'transform', m }]); for (const bad of [[5], [{ kind: 'transform', m: m.slice(1) }], [{ kind: 'transform', m: [...m.slice(1), 'x'] }]]) assert.equal(pass({ Places: bad }, 's', piece({ s: { use: touch } })), null);
});
test('whatever an output of a node of the page is declared as, a value of that kind comes through, alone or as a list, and into the graph', () => {
  const one: Record<string, Value> = { number: 1, switch: true, text: 'a', colour: { r: 1, g: 0, b: 0 }, point: { x: 1, y: 2 }, list: [1, 'a'], transform: { kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 7, 1] } as unknown as Value };
  /** These the graph says itself, out of what the page tells and out of its inputs. A new node that is not here has to give what its page said. */
  const itself = new Set(Object.entries({ 'renderer-3d': 'Width Height', 'model-parts': 'Part Text X Y Z Size Which Answer', 'flock': 'Restarts', 'particle-system': 'Bursts', 'sea-3d': 'Afloat', 'world-to-screen': 'At Seen Scale Distance', 'renderer-2d': 'Width Height', 'shader': 'Width Height', 'video-in': 'Size Running' }).flatMap(([use, pins]) => pins.split(' ').map(p => `artlux/${use}@1 ${p}`))); let looked = 0;
  for (const [use, d] of Object.entries(DRAW)) for (const p of d.out) {
    if (p.kind === 'event' || !(p.kind in one) && p.kind !== 'choice') continue; looked++;
    const v = p.kind === 'choice' ? p.choices![0]! : one[p.kind]!, say = p.many ? [v, v] as unknown as Value : v, name = `${use} ${p.name}`; assert.ok(GIVEN.has(use) || p.kind === 'transform', `${name}: the graph does not listen to this node`);
    const got = heard(use, { [p.name]: say }); assert.ok(got, `${name}: lost at the door`); if (itself.has(name)) continue; assert.deepEqual(got[p.name], say, `${name}: lost in the graph`);
  }
  assert.ok(looked > 30, `${looked}`);
});
test('nothing that our page says has a name that nobody lets in', () => {
  const src = fileURLToPath(new URL('../../packages/ix-draw/src/', import.meta.url)), known = new Set([...Object.values(DRAW).flatMap(d => d.out.map(p => p.name)), '#places']), said = new Set<string>();
  for (const f of readdirSync(src, { recursive: true, encoding: 'utf8' })) if (f.endsWith('.ts')) for (const m of readFileSync(src + f, 'utf8').matchAll(/\bout\('([^']+)'/g)) said.add(m[1]!);
  assert.ok(said.size > 10, `${said.size}`); assert.deepEqual([...said].filter(n => !known.has(n)), []);
});
