// What 3D counts without a graphics card: copies, matrices, cameras, who shares a mesh, which thing a finger is on. What it looks like: test/three-d-real.cjs and test/look.cjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DRAW, MAX_COPIES, SHADER_MATERIAL, type Value } from '@artlux/ix-contracts';
import type { Ctx } from '../src/api.ts';
import { count, cut, num, slice } from '../src/core/copies.ts';
import { orbit, usualEye } from '../src/three-d/around.ts';
import { placed, sized, times, type Entity, type Eye, type Lamps, type Shape } from '../src/three-d/entity.ts';
import { threeD } from '../src/three-d/index.ts';
import { inPicture, middleOf, offAxis, point, Stage } from '../src/three-d/stage.ts';
import { modelParts } from '../src/three-d/parts.ts';

const at = (x: number, y = 0, z = 0, s = 1) => ({ kind: 'transform' as const, m: [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, y, z, 1] }), part = threeD(), close = (a: ArrayLike<number>, b: number[], what = '') => b.forEach((v, i) => assert.ok(Math.abs(a[i]! - v) < 1e-4, `${what} ${Array.from(a)} is not ${b}`));
/** A node without a core: names on wires are the things themselves. */
function node<T = Shape>(use: string, more: Record<string, unknown> = {}) {
  const m = part.makers.find(m => m.use === `artlux/${use}@1`)!, said: string[] = [], outs: string[] = [], all = (v: unknown) => (Array.isArray(v) ? v : v == null ? [] : [v]).filter(x => x != null);
  const ctx = { now: { t: 0, dt: 16, seed: 1 }, problem: (t: string) => { said.push(t); }, copies() {}, own: (x: unknown) => x, all, get: (v: unknown) => v ?? null, picture: () => null, file: () => null, out: (p: string, v: unknown) => outs.push(`${p} ${p === 'At' ? Object.values(v as object).join(' ') : v}`), emit: (p: string) => outs.push(p), wait() {} } as unknown as Ctx;
  const usual = Object.fromEntries([...DRAW[m.use]!.in, ...DRAW[m.use]!.set ?? []].map(p => [p.name, p.value])), input = { ...usual, ...more } as Record<string, Value>, state = m.make(ctx, input), set = (i: Record<string, unknown>) => { said.length = 0; m.update(ctx, state, { ...input, ...i } as Record<string, Value>); };
  set({}); return { it: m.gives(state) as T, set, said, outs };
}
const meshes = (s: Stage) => s.root.children as THREE.InstancedMesh[];

test('every node of the shelf 3D is drawn by somebody', () => { const here = new Set(part.makers.map(m => m.use)); assert.deepEqual(Object.keys(DRAW).filter(u => DRAW[u]!.category === '3D' && !here.has(u)), [SHADER_MATERIAL], 'this one stands with the shaders'); });
test('lists: the longest counts, shorter ones start again, an empty one draws nothing, too long is cut and said', () => {
  assert.equal(count({ a: 1, b: null }, ['a', 'b', 'c']), 1); assert.equal(count({ a: [1, 2], b: [1, 2, 3] }, ['a', 'b']), 3); assert.equal(count({ a: [], b: [1, 2] }, ['a', 'b']), 0); assert.equal(count({ a: Array(MAX_COPIES + 5).fill(1) }, ['a']), MAX_COPIES);
  assert.equal(cut({ a: [1] }, ['a']), null); assert.match(cut({ a: Array(MAX_COPIES + 5).fill(1) }, ['a'])!, /Only the first/); assert.equal(slice([1, 2, 3], 4, 0), 2); assert.equal(slice(undefined, 4, 7), 7); assert.equal(num([1, 'x' as never], 1, 5), 5); assert.equal(num(NaN, 0, 5), 5); assert.equal(num(true, 0, 5), 1);
  const b = node('box', { 'Size X': [10, 20, 30], Transform: [at(1), at(2)] }).it.parts[0]!; assert.equal(b.count, 3); close([b.m[0]!, b.m[12]!, b.m[16]!, b.m[28]!, b.m[32]!, b.m[44]!], [10, 1, 20, 2, 30, 1]);
  assert.equal(node('box', { Transform: [] }).it.copies, 0); assert.equal(node('box', { 'Size X': Array(MAX_COPIES + 1).fill(1) }).said.length, 1);
});
test('matrices as three.js multiplies them; numbers that are none do not pass', () => {
  const a = new THREE.Matrix4().compose(new THREE.Vector3(1, 2, 3), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 0.5, 0.7)), new THREE.Vector3(2, 3, 4)), b = new THREE.Matrix4().makeRotationY(1).setPosition(5, 6, 7), out = new Float32Array(32); times(out, 16, a.elements, 0, b.elements, 0); close(out.subarray(16), a.clone().multiply(b).elements);
  sized(out, 0, a.elements, 2, 3, 4); close(out, a.clone().scale(new THREE.Vector3(2, 3, 4)).elements); assert.equal(placed({ kind: 'transform', m: [Infinity, ...Array(15).fill(0)] }, 0), null); assert.equal(placed([at(1), at(2)] as never, 3)![12], 2); assert.equal(placed(null, 0), null);
});
test('an orbit turns clockwise seen from above and never tips over', () => { const o = new THREE.Vector3(); close(orbit(0, 0, 10, o).toArray(), [0, 0, 10]); close(orbit(0.25, 0, 10, o).toArray(), [-10, 0, 0]); assert.ok(orbit(0, 3, 10, o).y < 10.0001 && orbit(0, 3, 10, o).z > 0); const e = usualEye(); assert.ok(e.at.x > 0 && e.at.y > 0); close([e.at.length()], [1200]); });
test('lens shift: fractions of the picture, right and up; 0 is no shift at all, and a finger is on the line that is seen', () => {
  const c = node<Eye>('camera'); assert.deepEqual(c.it.shift, { x: 0, y: 0 }); c.set({ 'Shift X': 0.25, 'Shift Y': -9 }); assert.deepEqual(c.it.shift, { x: 0.25, y: -2 }); c.set({ 'Shift X': NaN, 'Shift Y': 'up' }); assert.deepEqual(c.it.shift, { x: 0, y: 0 }); assert.deepEqual(node<Eye>('orbit-camera').it.shift, { x: 0, y: 0 });
  const W = 1600, H = 900, places = [[0, 0, 0], [130, -80, -400], [-260, 210, 300]].map(p => new THREE.Vector3(...p as [number, number, number]));
  for (const flat of [false, true]) for (const roll of [0, 25]) {
    const cam = (shift: Eye['shift'] | null, part?: { x: number; y: number; scale: number }) => { const c = flat ? new THREE.OrthographicCamera(-800, 800, 450, -450, 1, 5000) : new THREE.PerspectiveCamera(40, W / H, 1, 5000); point(c, { ...usualEye(), roll }); offAxis(c, W, H, shift, part); c.updateProjectionMatrix(); return c; };
    const rest = cam(null), same = cam({ x: 0, y: 0 }), moved = cam({ x: 0.25, y: -0.2 }), near = cam({ x: 0.25, y: -0.2 }, { x: 40, y: 30, scale: 2 }); assert.deepEqual(same.projectionMatrix.elements, rest.projectionMatrix.elements); assert.equal(same.view?.enabled ?? false, false);
    for (const p of places) {
      const a = p.clone().project(rest), b = p.clone().project(moved), k = p.clone().project(near); close([b.x, b.y, b.z], [a.x - 0.5, a.y + 0.4, a.z]); close([k.x, k.y], [(b.x - 40 / 500 * H / W) * 2, (b.y + 30 / 500) * 2]);
      const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(b.x, b.y), moved); assert.ok(ray.ray.distanceToPoint(p) < 0.01);
    }
  }
  // What the shadows are made for: the middle of what is seen.
  const e: Eye = { ...usualEye(), roll: 10, shift: { x: 0.6, y: 0.3 } }, m = middleOf(e, W / H), cam = new THREE.PerspectiveCamera(e.angle, W / H, 1, 5000); point(cam, e); offAxis(cam, W, H, e.shift); cam.updateProjectionMatrix(); const mid = m.to.clone().project(cam); close([mid.x, mid.y], [0, 0]); const no = usualEye(); assert.equal(middleOf(no, 1), no);
});
test('a place in a picture: units from the middle, y down', () => close(inPicture({ x: 500, y: -500 }, 200, 100).toArray(), [0.5, 1]));

test('same form and same material share one mesh; only what changed is written', () => {
  const s = new Stage(), boxes = [1, 2, 3].map(k => node('box', { Transform: at(k * 300), 'Size Y': k * 50 })), red = node<never>('pbr-material').it, other = node('box', { Material: red }), clear = node<never>('pbr-material', { Opacity: 0.5 }).it, glass = node('box', { Material: clear }), all = () => [...boxes.map(b => b.it), other.it, glass.it];
  s.hang(all()); assert.equal(meshes(s).length, 3); const m = meshes(s).find(x => x.count === 3)!; close([m.instanceMatrix.array[12]!, m.instanceMatrix.array[28]!, m.instanceMatrix.array[44]!], [300, 600, 900]);
  const v = m.instanceMatrix.version; s.hang(all()); assert.equal(m.instanceMatrix.version, v, 'nothing changed');
  const drawn = () => m.instanceMatrix.clearUpdateRanges(); /* As three.js does when it has sent them. */ drawn(); boxes[1]!.set({ Transform: at(-5) }); s.hang(all()); assert.deepEqual(m.instanceMatrix.updateRanges, [{ start: 16, count: 16 }]); boxes[0]!.set({ Transform: at(301) }); s.hang(all()); assert.deepEqual(m.instanceMatrix.updateRanges, [{ start: 16, count: 16 }, { start: 0, count: 16 }], 'out of the picture nothing is sent: the first change still waits'); boxes[0]!.set({ Transform: at(300) }); s.hang(all()); close([m.instanceMatrix.array[28]!], [-5]);
  s.hang([boxes[2]!.it, boxes[0]!.it]); assert.equal(meshes(s).length, 1); assert.equal(m.count, 2); close([m.instanceMatrix.array[12]!, m.instanceMatrix.array[28]!], [900, 300]);
  assert.ok(Math.abs(s.bounds.center.x - 600) < 1); s.hang([]); assert.equal(meshes(s).length, 0); assert.equal(s.bounds.radius, 0); s.dispose();
});
test('the number of a thing under a finger: wires after each other, copies of groups around them', () => {
  const box = node('box', { Transform: [at(0), at(100), at(200)], 'Size X': 50 }), ball = node('sphere', { Radius: 10 }), inner = node<Entity>('group-3d', { Entities: [ball.it], Transform: [at(0), at(1)] }), outer = node<Entity>('group-3d', { Entities: [box.it, inner.it], Transform: [at(0), at(0, 500)] }), t = node<Entity>('touch-3d', { Entities: [node('capsule').it, outer.it] }), s = new Stage(true);
  s.hang([t.it]); const of = (type: string) => meshes(s).find(m => m.geometry.type.startsWith(type))!, which = (type: string) => Array.from({ length: of(type).count }, (_, i) => s.hit(of(type), i)!.holds[0]!.which);
  assert.deepEqual(which('Box'), [1, 2, 3, 6, 7, 8]); assert.deepEqual(which('Sphere'), [4, 5, 9, 10]); assert.deepEqual(which('Capsule'), [0]);
  t.set({ Entities: [box.it], Enabled: false }); s.hang([t.it]); assert.equal(s.hit(meshes(s)[0]!, 0), null);
  // Two Touchables with boxes of one form: one mesh, each knows its own.
  const a = node<Entity>('touch-3d', { Entities: [box.it] }), b = node<Entity>('touch-3d', { Entities: [node('box').it] }); s.hang([a.it, b.it]); assert.equal(meshes(s).length, 1); assert.equal(s.hit(meshes(s)[0]!, 2)!.holds[0]!.which, 2); assert.equal(s.hit(meshes(s)[0]!, 3)!.holds[0]!.which, 0); assert.notEqual(s.hit(meshes(s)[0]!, 3)!.holds[0]!.fingers, s.hit(meshes(s)[0]!, 0)!.holds[0]!.fingers);
  s.dispose();
});
test('lights: in a scene, not on the table; four shadows at most; a wrong number is no light', () => {
  const l = node<Lamps>('spot-light', { X: [0, 100, 200, 300, 400, 500], Intensity: [1, NaN] }), s = new Stage(), t = new Stage(true); s.hang([l.it]); assert.equal(s.lamps.length, 6); assert.equal(s.lamps.filter(x => x.light.castShadow).length, 4); assert.equal(s.said.length > 0, true); assert.ok(s.lamps.every(x => Number.isFinite(x.light.intensity)));
  t.hang([l.it, node<Entity>('fog').it]); assert.equal(t.lamps.length, 0); assert.equal(t.said.length, 2); s.dispose(); t.dispose();
});
test('what only shows the author where something will be is not on an output', () => { const s = new Stage(), q = node('quad'); s.hang([q.it]); assert.equal(meshes(s)[0]!.visible, false); s.hints = true; s.hang([q.it]); assert.equal(meshes(s)[0]!.visible, true); s.dispose(); });
test('things that hang in themselves come to an end', () => { const g = node<Entity>('group-3d'), s = new Stage(); (g.it as { kids: Entity[] }).kids = [g.it, node('box').it]; s.hang([g.it]); assert.ok(meshes(s).length < 3); s.dispose(); });
test('many different forms of one node are at most 64 calls, and every copy keeps its whole size', () => {
  let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647, l = (from: number, to: number) => Array.from({ length: 1000 }, () => from + r() * (to - from));
  for (const [use, more] of [['box', { 'Size X': l(20, 120), 'Size Y': l(20, 120), 'Size Z': l(20, 120), Round: l(1, 40) }], ['torus', { Radius: l(20, 200), Thickness: l(1, 300), Part: l(0.01, 1) }], ['cylinder', { Radius: l(1, 100), Top: l(0, 100) }], ['capsule', { Radius: l(1, 100), Length: l(0, 900) }]] as [string, Record<string, number[]>][]) {
    const { parts } = node(use, more).it; assert.ok(parts.length > 8 && parts.length <= 64, `${use}: ${parts.length}`); assert.equal(parts.reduce((n, p) => n + p.count, 0), 1000);
    const box = new THREE.Box3(), M = new THREE.Matrix4(); let worst = 0;
    for (const p of parts) for (let k = 0; k < p.count; k++) {
      const c = p.ids![k]!, v = (n: string) => more[n]![c]!, size = box.setFromBufferAttribute(p.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(M.fromArray(p.m, k * 16)).getSize(new THREE.Vector3());
      const want = use === 'box' ? [v('Size X'), v('Size Y'), v('Size Z')] : use === 'capsule' ? [2 * v('Radius'), v('Length') + 2 * v('Radius')] : use === 'cylinder' ? [2 * Math.max(v('Radius'), v('Top'))] : v('Part') > 0.75 ? [2 * v('Radius') + v('Thickness')] : [];
      want.forEach((w, i) => { worst = Math.max(worst, Math.abs(size.getComponent(i) / w - 1)); });
    }
    assert.ok(worst < 0.01, `${use}: ${worst}`);
  }
  assert.equal(node('box', { 'Size X': [100, 200], Round: 20 }).it.parts.length, 2);
});
test('nothing, a broken number and a null in a list are what the contract says, on every pin', () => {
  const plain = (x: unknown): string => JSON.stringify(x, (k, v) => k === 'stamp' || k === 'uuid' || k === 'id' || k === 'metadata' || k === 'geometry' || k === 'version' ? undefined : v instanceof Float32Array ? [...v] : v && (v as THREE.Material).isMaterial ? Object.fromEntries(['color', 'emissive', 'emissiveIntensity', 'metalness', 'roughness', 'opacity', 'ior', 'thickness', 'transparent', 'wireframe', 'side'].map(p => [p, (v as unknown as Record<string, unknown>)[p]])) : (v as { ground?: true } | null)?.ground ? 'the thing itself' : v);
  for (const [use, d] of Object.entries(DRAW)) if (d.category === '3D' && use !== SHADER_MATERIAL && !/renderer|model|text/.test(use)) {
    const x = node<unknown>(use.slice(7, -2)), was = plain(x.it);
    for (const p of d.in) if (['number', 'colour', 'transform', 'choice', 'switch'].includes(p.kind)) for (const bad of [undefined, null, NaN, 'x', { r: NaN, g: 1, b: null }]) { if (typeof bad === 'string' && p.kind === 'switch' || p.kind === 'transform' && use.includes('group') || p.value === null && bad === undefined) continue; x.set({ [p.name]: bad }); assert.equal(plain(x.it), was, `${use} ${p.name} ${JSON.stringify(bad)}`); }
    for (const p of d.in) if (p.kind === 'colour' && p.also?.includes('list')) { x.set({ [p.name]: [p.value, p.value] }); const good = plain(x.it); x.set({ [p.name]: [null, { r: 1 }] }); assert.equal(plain(x.it), good, `${use} ${p.name}: null in a list`); }
  }
});
test('an empty list on a material draws nothing with it, on a light it is no light; opacity 0 can still be touched', () => {
  for (const [use, pins] of [['pbr-material', ['Colour', 'Opacity', 'Metalness', 'Roughness', 'Glow', 'Glow Amount']], ['colour-material', ['Colour', 'Opacity']], ['glass-material', ['Colour', 'Roughness']]] as const) for (const p of pins) {
    const m = node<{ material: THREE.Material }>(use, { [p]: [] }), s = new Stage(); s.hang([node('box', { Material: m.it }).it]); assert.equal(meshes(s).length, 0, `${use} ${p}`); assert.deepEqual(m.said, []);
    m.set({ [p]: DRAW[`artlux/${use}@1`]!.in.find(q => q.name === p)!.value }); s.hang([node('box', { Material: m.it }).it]); assert.equal(meshes(s).length, 1); s.dispose();
  }
  for (const use of ['point-light', 'spot-light', 'directional-light']) for (const p of ['Colour', 'Intensity', 'X']) assert.equal(node<Lamps>(use, { [p]: [] }).it.lamps.length, 0);
  const s = new Stage(), t = node<Entity>('touch-3d', { Entities: [node('box', { Material: node('pbr-material', { Opacity: 0 }).it }).it] }), c = new THREE.PerspectiveCamera(); c.position.set(0, 0, 900); c.updateMatrixWorld();
  s.hang([t.it]); assert.equal(s.under(new THREE.Vector2(0, 0), c)?.holds.length, 1); s.dispose();
});
test('on the table each node says what it is about; a picture of a node says a thing once', () => {
  const box = node('box').it, lamp = node<Entity>('point-light').it, fog = node<Entity>('fog').it, in2 = node<Entity>('group-3d', { Entities: [lamp] }).it, said = (l: Entity[]) => { const out: [unknown, string][] = []; part.hang!(l, 'k', { t: 0, dt: 0, seed: 0 }, (of, t) => { out.push([of, t]); }); return out; };
  const all = said([box, in2, fog]); assert.deepEqual(all.map(x => x[0]), [lamp, fog]); assert.match(all[0]![1], /light/); assert.deepEqual(said([box, in2, fog]), all, 'as long as it is so'); assert.deepEqual(said([box]), []);
});
test('At in 3D, as in 2D: it goes with the finger of Which, also beside the thing; on the table in its mm', () => {
  const two = node<Entity>('touch-3d', { Entities: [node('box', { Transform: [at(-300), at(300)] }).it] }), now = { t: 0, dt: 0, seed: 0 }, o = part.hang!([two.it], 'at', now, () => {})[0]!.children[0] as THREE.InstancedMesh, say = (kind: 'down' | 'move' | 'up' | 'cancel', i: number, x: number, finger = 1) => { const was = two.outs.length; part.touch!(o, i, kind, finger, now, { x, y: 5 }); return two.outs.slice(was).join(', '); };
  assert.equal(say('down', 0, -300), 'Which 0, Down true, At -300 5'); assert.equal(say('move', 0, 90), 'At 90 5'); assert.equal(say('down', 1, 310, 2), 'Which 1, Down true, At 310 5'); assert.equal(say('move', 0, 95), '', 'the first one is not asked any more'); assert.equal(say('move', 1, 320, 2), 'At 320 5');
  assert.equal(say('up', 1, 330, 2), 'At 330 5, Down true', 'who pulled taps nothing'); say('down', 1, 310, 2); assert.equal(say('up', 1, 314, 2), 'At 314 5, Down true, Which 1, Tapped', 'a hand shakes'); assert.equal(say('move', 0, 99), '', 'nobody takes it over with a jump'); assert.equal(say('cancel', 0, 99), 'Down false'); say('down', 0, 1); assert.equal(say('cancel', 0, 2), 'Down false', 'the place of a lost finger is no place'); assert.equal(say('move', 0, 3), '');
});
test('a finger that comes down twice lets the first thing go', () => {
  const boxes = [-300, 300].map(x => node<Entity>('touch-3d', { Entities: [node('box', { Transform: at(x) }).it] })), root = part.hang!(boxes.map(b => b.it), 'two', { t: 0, dt: 0, seed: 0 }, () => {})[0]!, l = root.children as THREE.InstancedMesh[], now = { t: 0, dt: 0, seed: 0 };
  part.touch!(l[0]!, 0, 'down', 1, now); part.touch!(l[0]!, 1, 'down', 1, now); assert.deepEqual(boxes[0]!.outs, ['Which 0', 'Down true', 'Down false']); part.touch!(l[0]!, 1, 'up', 1, now); assert.deepEqual(boxes[1]!.outs.slice(-3), ['Down false', 'Which 0', 'Tapped']);
});
test('ModelParts: a model that is changed again and again leaves no materials behind', () => {
  const live = new Set<THREE.Material>(), owned = new Set<unknown>(), make = modelParts({} as never);
  const ctx = { own: <T>(t: T) => { owned.add(t); live.add(t as THREE.Material); (t as THREE.Material).addEventListener('dispose', () => live.delete(t as THREE.Material)); return t; }, drop: (t: THREE.Material) => { owned.delete(t); t.dispose(); }, all: <T>(v: unknown) => v as T, get: () => null, out() {}, problem() {}, hand: 1, now: { t: 0, dt: 0 } } as unknown as Ctx;
  const s = make.make(ctx, {}), geometry = new THREE.BoxGeometry(); geometry.computeBoundingSphere();
  // Each file that is loaded brings its own surfaces.
  for (let k = 0; k < 500; k++) make.update(ctx, s, { Entities: [{ is: 'shape', stamp: k, copies: 1, shadow: true, parts: [{ geometry, surface: { material: new THREE.MeshStandardMaterial() }, m: new Float32Array(new THREE.Matrix4().elements), count: 1, names: ['Wheel'] }] }] as never, '#part': 'Wheel', '#which': -1 });
  assert.ok(live.size <= 130 && owned.size === live.size, `${live.size} materials are held`);
});
