// Copies out of the picture are not drawn. The danger is one that is missing: so many eyes look by chance, every corner of every copy is counted by hand, and none that is seen may be left out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { matricesOf, type Job } from '../src/three-d/card.ts';
import { moveOf, roomOf, seatsOf, type Crowd } from '../src/three-d/crowd.ts';
import { begin, next } from '../src/three-d/scatter.ts';
import { thingOf } from '../src/three-d/crowd-touch.ts';
import { usualEye } from '../src/three-d/around.ts';
import { light, stamp, type Entity, type Lamps, type Part3, type Shape } from '../src/three-d/entity.ts';
import { ballOf, cellBalls, cellsOf, choose, CULL, eyesOf, piecesOf, type Cut } from '../src/three-d/seen.ts';
import { offAxis, Stage } from '../src/three-d/stage.ts';
import { ROW, rowOf } from '../src/three-d/swim.ts';

const dice = (() => { let k = 0; return (): number => { begin(77, k++); return next(); }; })(), turned = (e: THREE.Euler, x = 0, y = 0, z = 0) => ({ m: new THREE.Matrix4().makeRotationFromEuler(e).setPosition(x, y, z).toArray() as number[] }), OVER = new Float32Array(turned(new THREE.Euler(0.3, 1, 2), 40, 50, 60).m);
const crowdOf = (n: number, more: Partial<Crowd>): Crowd => { const m = new Float32Array(n * 16), q = new THREE.Matrix4(); for (let k = 0; k < n; k++) q.makeRotationFromEuler(new THREE.Euler(dice() * 7, dice() * 7, dice() * 7)).setPosition(dice() * 800 - 400, dice() * 200, dice() * 800 - 400).toArray(m, k * 16); return { seats: seatsOf(m, Uint32Array.from({ length: n }, (_, k) => k), null, 3, null, n), over: null, own: null, size: 1.2, turn: 0.3, offset: 9, most: 1.2, far: 9, vary: 0.5, spin: 1, upright: false, lift: 4, moves: [], ...more }; };
const between = (a: number, b: number): number => a + (b - a) * dice(), P = new THREE.Vector3(), M = new THREE.Matrix4();
/** An eye somewhere, near or far, straight or flat, sometimes with a lens that is pushed aside or a part of the picture. */
function eye(k: number): THREE.PerspectiveCamera | THREE.OrthographicCamera {
  const flat = k % 4 === 3, c = flat ? new THREE.OrthographicCamera(-300, 300, 170, -170, -5000, 9000) : new THREE.PerspectiveCamera(between(8, 80), 16 / 9, 1, 20_000);
  c.position.set(between(-900, 900), between(-300, 700), between(-900, 900)); c.lookAt(between(-400, 400), between(-100, 200), between(-400, 400)); c.rotateZ(between(-1, 1));
  if (k % 3 === 1) offAxis(c, 1600, 900, { x: between(-0.6, 0.6), y: between(-0.5, 0.5) }, k % 2 ? { x: between(-300, 300), y: between(-200, 200), scale: between(1, 6) } : undefined);
  c.updateProjectionMatrix(); c.updateMatrixWorld(); return c;
}
/** Is a corner of it in this picture? */
function shown(points: THREE.BufferAttribute, m: THREE.Matrix4, c: THREE.Camera, depth = true): boolean {
  const e = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).multiply(m).elements;
  for (let i = 0; i < points.count; i++) { const x = points.getX(i), y = points.getY(i), z = points.getZ(i), w = e[3]! * x + e[7]! * y + e[11]! * z + e[15]!, X = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, Y = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, Z = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!; if (w > 0 && Math.abs(X) < w && Math.abs(Y) < w && (!depth || Math.abs(Z) < w)) return true; }
  return false;
}
const shape = (geometry: THREE.BufferGeometry, material: THREE.Material, m: Float32Array, more: Partial<Part3> = {}, clear = false): Shape => { geometry.computeBoundingSphere(); return { is: 'shape', stamp: stamp(), copies: m.length / 16, shadow: true, parts: [{ geometry, surface: { material, ...(clear && { clear }) }, m, count: m.length / 16, ...more }] } as Shape; };
/** Turned, of three different sizes, some of them leaning (what a turned group with a flat size makes). */
const places = (n: number, wide = 600, size = 1): Float32Array => { const m = new Float32Array(n * 16), a = new THREE.Matrix4(); for (let k = 0; k < n; k++) { a.makeRotationFromEuler(new THREE.Euler(dice() * 7, dice() * 7, dice() * 7)).scale(P.set(between(0.2, 2), between(0.2, 2), between(0.2, 2)).multiplyScalar(size)); if (k % 2) a.premultiply(M.makeScale(1, 0.4, 1.7)); a.setPosition(between(-wide, wide), between(-100, 250), between(-wide, wide)).toArray(m, k * 16); } return m; };
const sun = (): Lamps => ({ is: 'lamps', stamp: stamp(), shadow: true, fine: true, blur: 0.3, picture: null, lamps: [{ kind: 'sun', at: new THREE.Vector3(500, 700, 200), to: new THREE.Vector3(), colour: light({ r: 1, g: 1, b: 1 }), intensity: 2, radius: 0, angle: 40, soft: 0 }] }) as unknown as Lamps;
const meshes = (s: Stage) => s.root.children as THREE.InstancedMesh[], pass = (m: THREE.InstancedMesh, shadow: boolean): number => { const deep = new THREE.MeshDepthMaterial(), f = () => ((shadow ? m.onBeforeShadow : m.onBeforeRender) as unknown as (...of: unknown[]) => void)(...[null, m, null, null, m.geometry, deep, null]), g = (shadow ? m.onAfterShadow : m.onAfterRender) as unknown as () => void; f(); const n = m.count; g(); return n; };
/** Which copies a mesh draws now, by their number. */
const drawn = (m: THREE.InstancedMesh, n: number): Set<number> => { const o = (m.userData.hung as { order: Uint32Array | null }).order; return new Set(Array.from({ length: n }, (_, i) => o ? o[i]! : i)); };

test('no copy that is seen is left out, and none whose shadow is seen; most of the others are', () => {
  const g = new THREE.TorusKnotGeometry(20, 6, 64, 8).translate(8, 30, 0), n = 400, list = places(n), one = new THREE.MeshStandardMaterial(), glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.5 }), all: Shape[] = [shape(g, one, list), shape(g, one, places(100)), shape(g, glass, places(n), {}, true), shape(g, new THREE.MeshStandardMaterial(), places(n), { faces: true })], s = new Stage(), p = g.attributes.position as THREE.BufferAttribute; let part = 0, whole = 0, thrown = 0, writes = 0, need = 0;
  const e = usualEye();
  for (let k = 0; k < 160; k++) {
    if (k % 20 === 19) { all[0]!.parts[0]!.m = places(n); all[0]!.stamp = stamp(); } // They move too.
    const c = eye(k); s.hang([...all, SUN]); e.at.copy(c.position); c.getWorldDirection(e.to).multiplyScalar(600).add(c.position); s.shadows(e); const versions = meshes(s).map(m => m.instanceMatrix.version); s.arrange(c, null); meshes(s).forEach((m, i) => { writes += +(m.instanceMatrix.version !== versions[i]); });
    const lamp = s.lamps[0]!.light.shadow.camera;
    for (const m of meshes(s)) {
      const hung = m.userData.hung as { members: { m: Float32Array; from: number; n: number }[]; order: Uint32Array | null }, total = hung.members.reduce((t, x) => t + x.n, 0); assert.equal(m.count, total, 'a finger finds all of them');
      const seen = pass(m, false), cast = pass(m, true), now = drawn(m, seen), dark = drawn(m, cast), at = (i: number): Float32Array => { const x = hung.members.find(x => i < x.from + x.n)!; return x.m.subarray((i - x.from) * 16, (i - x.from) * 16 + 16); }; part += seen; whole += total; if (m.castShadow) thrown += cast; assert.ok(cast >= seen);
      for (let i = 0; i < total; i++) { M.fromArray(at(i)); const is = shown(p, M, c); need += +is; if (!now.has(i)) assert.ok(!is, `eye ${k}: copy ${i} is seen and not drawn`); if (m.castShadow && !dark.has(i)) assert.ok(!shown(p, M, lamp, false), `eye ${k}: the shadow of copy ${i} is missing`); }
      for (let i = 0; i < total; i++) { const from = at(hung.order ? hung.order[i]! : i); for (let q = 0; q < 16; q++) assert.equal(m.instanceMatrix.array[i * 16 + q], from[q]); }
      // Clear ones are drawn from back to front, also after some were taken out.
      if ((m.material as THREE.Material).transparent) { const way = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 2); let last = -Infinity; for (let i = 0; i < seen; i++) { const d = P.fromArray(m.instanceMatrix.array, i * 16 + 12).dot(way); assert.ok(d >= last - 0.01); last = d; } }
    }
  }
  console.log(`# copies: ${need} are seen, ${part} drawn, of ${whole}`); assert.ok(part - need < (whole - need) * 0.4); assert.ok(thrown > 0); assert.ok(writes > 0); s.dispose();
});
const SUN = sun();
test('an eye that moves a little writes nothing again, and in a flight each image is right', () => {
  const g = new THREE.SphereGeometry(12, 32, 16), n = 500, m = places(n), s = new Stage(), c = new THREE.PerspectiveCamera(30, 16 / 9, 1, 9000), p = g.attributes.position as THREE.BufferAttribute, all: Entity[] = [shape(g, new THREE.MeshStandardMaterial(), m)]; let writes = 0;
  for (let k = 0; k < 300; k++) {
    // Slowly, then fast, then in jumps.
    const a = k < 100 ? k * 0.0005 : k < 200 ? k * 0.02 : k * 0.7; c.position.set(Math.cos(a) * 700, 100 + k * 0.1, Math.sin(a) * 700); c.lookAt(0, 50, 0); c.updateProjectionMatrix(); c.updateMatrixWorld(); s.hang(all); const x = meshes(s)[0]!, v = x.instanceMatrix.version; s.arrange(c, null); if (k && k < 100) writes += +(x.instanceMatrix.version !== v);
    const now = drawn(x, pass(x, false)); for (let i = 0; i < n; i++) if (!now.has(i)) assert.ok(!shown(p, M.fromArray(m, i * 16), c), `image ${k}, copy ${i}`);
  }
  assert.ok(writes < 12, `written ${writes} times in 100 images of a slow way`); s.dispose();
});
test('what stays as it is: switched off, a small mesh, code of an author, all at once', () => {
  const g = new THREE.SphereGeometry(12, 32, 16), m = places(300), c = eye(0), s = new Stage(), look = (x: Shape, all = false) => { s.hang([x]); if (all) s.arrange(c); else s.arrange(c, null); const q = meshes(s)[0]!; return [pass(q, false), pass(q, true), q.count]; }, plain = shape(g, new THREE.MeshStandardMaterial(), m);
  c.position.set(0, 60, 300); c.lookAt(900, 60, 300); c.updateMatrixWorld(); const some = look(plain); assert.ok(some[0]! < 200, `${some}`); assert.equal(some[1], some[0], 'no lamp, no shadow'); assert.equal(some[2], 300);
  assert.deepEqual(look(plain, true), [300, 300, 300], 'to make ready all are drawn'); assert.ok(look(plain)[0]! < 200, 'and then it chooses again'); CULL.use = false; assert.deepEqual(look(plain), [300, 300, 300]); CULL.use = true;
  assert.deepEqual(look(shape(new THREE.BoxGeometry(5, 5, 5), new THREE.MeshStandardMaterial(), m)), [300, 300, 300]);
  const own = new THREE.MeshStandardMaterial(); own.onBeforeCompile = () => {}; assert.deepEqual(look(shape(g, own, m)), [300, 300, 300]);
  const q = meshes(s)[0]!; assert.equal(q.count, 300); s.dispose();
});
test('a crowd in cells: no copy that is seen is left out, whatever moves, around and inside; its pieces are each copy once', () => {
  const g = new THREE.CylinderGeometry(3, 5, 40, 8).translate(2, 20, 0); g.computeBoundingSphere(); const p = g.attributes.position as THREE.BufferAttribute, parts = (k: number) => ({ m: new Float32Array([...new THREE.Matrix4().makeScale(k, k, k).multiply(M.fromArray(turned(new THREE.Euler(0, 0, 1), 5, 6, 7).m)).elements, ...new THREE.Matrix4().makeScale(0.5 * k, 2 * k, k).elements]), count: 2 }), outer = { m: new Float32Array([...new THREE.Matrix4().makeScale(0.5, 0.8, 0.5).setPosition(-500, 0, 0).elements, ...turned(new THREE.Euler(0.3, 1, 0), 500).m]), count: 2 }, n = 3000; for (const moves of [[], [1, 2, 3, 4].map(k => moveOf(k, 25, 150, 20, 1.3))]) for (const around of [null, outer]) {
    let part = 0, whole = 0, need = 0; const inner = parts(moves.length ? 1 : 0.2);
    const crowd = crowdOf(n, { over: OVER, moves }), job: Job = { crowd, outer: around, inner, look: null, order: null }, all = matricesOf(job), cells = cellsOf(crowd.seats.a, n), { balls, counts } = cellBalls(cells, crowd.over, around, roomOf(crowd, thingOf(inner, g.boundingSphere!))), lamp = new THREE.DirectionalLight(); assert.equal(new Set(cells.order).size, n); lamp.castShadow = true; lamp.position.set(300, 900, 100); Object.assign(lamp.shadow.camera, { left: -250, right: 250, top: 250, bottom: -250, near: 0, far: 5000 }); lamp.shadow.camera.updateProjectionMatrix(); let cut: Cut | null = null;
    for (let k = 0; k < 12; k++) {
      const c = eye(k), got = choose(balls, counts.length, counts, eyesOf(c, [lamp]), true, cut); if (got === null) cut = null; else if (got !== 'same') cut = got;
      const has = cut?.has ?? new Uint8Array(counts.length).fill(2), l = piecesOf(has, cells, inner.count), seen = new Set<number>(), dark = new Set<number>(); let at = 0; const most = cut ? cut.seen * inner.count : Infinity;
      for (let q = 0; q < l.length; q += 3) for (let i = 0; i < l[q + 2]!; i++, at++) { const copy = l[q]! * n + cells.order[l[q + 1]! + i]!; assert.ok(!dark.has(copy)); dark.add(copy); if (at < most) seen.add(copy); }
      if (cut) assert.equal(at, (cut.seen + cut.thrown) * inner.count); part += seen.size; whole += all.length / 16;
      for (let i = 0; i < all.length / 16; i++) { M.fromArray(all, i * 16); const is = shown(p, M, c); need += +is; if (!seen.has(i)) assert.ok(!is, `eye ${k}: copy ${i}`); if (!dark.has(i)) assert.ok(!shown(p, M, lamp.shadow.camera, false), `eye ${k}: shadow of ${i}`); }
    }
    // What moves far may be anywhere around its cell: then fewer cells can be left out.
    console.log(`# crowd, ${moves.length} movements: ${need} are seen, ${part} drawn, of ${whole}`); assert.ok(part - need < (whole - need) * (moves.length ? 0.95 : 0.65));
  }
});
test('the ball around a thing with bones and forms holds every point of every pose', () => {
  const g = new THREE.CylinderGeometry(6, 9, 100, 10, 20).translate(4, 50, 0), p = g.attributes.position as THREE.BufferAttribute, si: number[] = [], sw: number[] = []; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / 100 * 2.999, b = Math.floor(t), f = t - b; si.push(b, Math.min(3, b + 1), 0, 0); sw.push(1 - f, f, 0, 0); }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); const swell = p.clone(); for (let i = 0; i < p.count; i++) swell.setXYZ(i, p.getX(i) * 0.8, 0, 12); g.morphAttributes.position = [swell]; g.morphTargetsRelative = true; g.computeBoundingSphere();
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial()), bones = [0, 1, 2, 3].map(() => new THREE.Bone()); bones.forEach((b, i) => { if (i) { bones[i - 1]!.add(b); b.position.y = 33; } }); mesh.add(bones[0]!); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); mesh.updateMorphTargets();
  const part = { geometry: g, skin: mesh, forms: mesh } as unknown as Part3, ball = new THREE.Sphere(); let tight = 0;
  for (let k = 0; k < 200; k++) {
    for (const b of bones) { b.rotation.set(between(-2, 2), between(-2, 2), between(-2, 2)); b.scale.setScalar(k % 3 ? 1 : between(0.5, 1.5)); } mesh.morphTargetInfluences![0] = k % 2 ? between(-0.5, 1.5) : 0; mesh.updateMatrixWorld(true); mesh.skeleton.update(); assert.ok(ballOf(part, ball)); let far = 0;
    for (let i = 0; i < p.count; i++) { mesh.getVertexPosition(i, P).applyMatrix4(mesh.matrixWorld); far = Math.max(far, P.distanceTo(ball.center)); } assert.ok(far <= ball.radius * 1.0001, `pose ${k}: ${far} of ${ball.radius}`); tight += far / ball.radius;
  }
  assert.ok(tight / 200 > 0.4, `not much too large: ${tight / 200}`); sw[0] = 0.2; g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); const other = g.clone(); assert.equal(ballOf({ ...part, geometry: other } as Part3, ball), null, 'who knows where such a point goes');
});
test('what moves in itself can be left out, and stays under a finger as it was', () => {
  const g = new THREE.SphereGeometry(20, 16, 12), up = g.attributes.position!.clone(); for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 400, 0); g.morphAttributes.position = [up as THREE.BufferAttribute]; g.morphTargetsRelative = true; const mesh = new THREE.Mesh(g); mesh.updateMorphTargets(); const s = new Stage(), e = shape(g, new THREE.MeshStandardMaterial(), new Float32Array(new THREE.Matrix4().elements), { forms: mesh });
  s.hang([e]); const m = meshes(s)[0]!, bounds = s.bounds.clone(); assert.equal(m.frustumCulled, true); assert.ok(m.boundingSphere!.radius < 25); mesh.morphTargetInfluences![0] = 1; e.stamp = stamp(); s.hang([e]); assert.ok(m.boundingSphere!.containsPoint(P.set(0, 420, 0))); assert.ok(s.bounds.equals(bounds), 'the scene does not breathe with it');
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 0, 500), new THREE.Vector3(0, 0, -1)); s.scene.updateMatrixWorld(); assert.equal(ray.intersectObject(m).length > 0, true); assert.ok(m.boundingSphere!.containsPoint(P.set(0, 420, 0))); s.dispose();
});
test('what swims: the ball holds its bend', () => {
  // ixSwim of swim.ts, once more by hand.
  const swim = (p: THREE.Vector3, r: Float32Array, o: number): THREE.Vector3 => {
    const B = new THREE.Vector3().fromArray(r, o + 4), q = B.length(); if (!q) return p; const l = 1 / q, h = B.clone().multiplyScalar(l), s = new THREE.Vector3().fromArray(r, o + 8), d = p.clone().sub(new THREE.Vector3().fromArray(r, o)), x = Math.min(0.6, Math.max(-0.6, d.dot(B))), z = d.dot(s), wave = r[o + 3]!, eel = Math.floor(wave / 2) % 2 ? 1 : 0;
    const f = Math.max(x - 0.1, 0), b = Math.min(x - 0.1, 0), e = wave * 0.5 % 1 >= 0.5 ? 1 : 0, k = e ? 1.6 : 1.25, wide = e ? 0.065 - 0.07 * x : 0.01 + 0.25 * b * b + 0.0625 * f * f, grows = e ? -0.07 : 0.5 * b + 0.125 * f, a = 2 * Math.PI * (wave + k * x), side = r[o + 7]! * wide * Math.sin(a) + r[o + 11]! * x * x, slope = r[o + 7]! * (grows * Math.sin(a) + wide * 2 * Math.PI * k * Math.cos(a)) + 2 * r[o + 11]! * x, c = 1 / Math.hypot(1, slope); void eel; return p.addScaledVector(s, side * l + z * (c - 1)).addScaledVector(h, -z * slope * c);
  };
  const g = new THREE.CapsuleGeometry(8, 84, 6, 12).rotateZ(Math.PI / 2), n = 60, m = places(n, 400, 0.6), rows = new Float32Array(n * ROW), told = new Float32Array(n * 4); for (let i = 0; i < n; i++) { told.set([between(0, 4), between(0, 1.5), between(-0.6, 0.6), 100], i * 4); rowOf(rows, i * ROW, m, i * 16, told, i * 4); }
  g.computeBoundingSphere(); const s = new Stage(), geometry = g, crowd = { is: 'copies', stamp: stamp(), size: n, sets: [{ m, count: n, ids: Uint32Array.from({ length: n }, (_, i) => i), tint: null, swim: rows, crowd: null, kids: [shape(geometry, new THREE.MeshStandardMaterial(), new Float32Array(new THREE.Matrix4().elements))] }] } as unknown as Entity;
  CULL.from = 0; try { s.hang([crowd]); s.arrange(eye(0), null); const q = meshes(s)[0]!, balls = (q.userData.hung as { balls: Float32Array }).balls, at = g.attributes.position as THREE.BufferAttribute; assert.equal(balls.length, n * 4);
    for (let i = 0; i < n; i++) for (let v = 0; v < at.count; v++) { P.fromBufferAttribute(at, v).applyMatrix4(M.fromArray(m, i * 16)); swim(P, rows, i * ROW); const d = Math.hypot(P.x - balls[i * 4]!, P.y - balls[i * 4 + 1]!, P.z - balls[i * 4 + 2]!); assert.ok(d <= balls[i * 4 + 3]!, `${i}: ${d} of ${balls[i * 4 + 3]}`); assert.ok(q.boundingSphere!.distanceToPoint(P) < 0.01); }
  } finally { CULL.from = 20_000; } s.dispose();
});
test('the choice costs little', () => {
  const s = new Stage(), g = new THREE.SphereGeometry(4, 32, 24), all = Array.from({ length: 40 }, () => shape(g, new THREE.MeshStandardMaterial(), places(165))), took: number[] = []; s.hang(all);
  for (let k = 0; k < 200; k++) { const c = new THREE.PerspectiveCamera(30, 16 / 9, 1, 9000); c.position.set(Math.cos(k * 0.01) * 500, 50, Math.sin(k * 0.01) * 500); c.lookAt(0, 50, 0); c.updateProjectionMatrix(); c.updateMatrixWorld(); const t = performance.now(); s.arrange(c, null); took.push(performance.now() - t); }
  took.sort((a, b) => a - b); console.log(`# 40 meshes of 165 copies while the eye moves: ${took[100]!.toFixed(3)} ms, the slowest of twenty ${took[190]!.toFixed(3)}`); /* The fastest tenth: a busy PC only makes a time longer, and slow code makes all of them long. */ assert.ok(took[20]! < 2, `${took[20]}`); s.dispose();
});
