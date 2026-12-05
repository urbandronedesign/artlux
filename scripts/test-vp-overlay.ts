// UX4 — the inner-frustum border's geometry (plugins/virtual-production/src/vpOverlay.ts), on exact numbers:
//   1. a camera square-on to a big wall: the picture edge is the footprint rectangle the projection predicts, the frame
//      line is that rectangle ÷ (1 + overscan), the feather line ÷ (1 − soft)·…, and the band's area is the difference;
//   2. every border point sits at the ndc of its level (|ndc| = k on the overscanned matrix) — the border IS the
//      projected picture's edge, which is what test:vp-overlay-e2e then checks in pixels;
//   3. tessellation does not change it: a 12 × 9 subdivided wall gives the same lengths (interior edges never drawn);
//   4. a wall the picture misses gives nothing; a wall crossing the near plane is cut, not mirrored;
//   5. a wall smaller than the picture: only the sides that land on it are drawn;
//   6. "Set stage origin from tracker now" (vpPlace.stageFromPose): the camera's spot becomes x = z = 0 at the same
//      height, its heading straight ahead (−Z), tilt and roll untouched — through the engine's own placement formula.
//
//   npm run test:vp-overlay
import type { TrackedCamera } from '../shared/protocol';
import { vpViewProj, vpHideInner, resolveVpProjectedScene } from '../src/renderer/services/vpProjection';
import type { Scene3D, SceneModel } from '../shared/protocol';
import { stageFromPose } from '../plugins/virtual-production/src/vpPlace';
import { addScreenOverlay, clearOverlay, makeOverlayOut, overlayLevels, type OverlayOut } from '../plugins/virtual-production/src/vpOverlay';

let fails = 0;
const check = (ok: boolean, what: string, detail = ''): void => { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`); };
const near = (a: number, b: number, tol: number): boolean => Math.abs(a - b) <= tol;

const cam = (over: Partial<TrackedCamera> = {}): TrackedCamera => ({
  id: 'c', name: 'C', source: { kind: 'freed', port: 40000 }, axes: 'mars', delayMs: 0, predictMs: 0,
  filter: { kind: 'none', minCutoff: 1, beta: 0.007 }, nodal: { t: [0, 0, 0], r: [0, 0, 0, 1] },
  stage: { t: [0, 0, 3], r: [0, 0, 0, 1], scale: 1 }, lensProfileId: null,
  sensor: { widthMm: 16, heightMm: 9, resolution: [1920, 1080] }, fovDeg: 30, overscan: 0.2, ...over,
});

/** A w × h wall in the z = 0 plane, centred at (cx, cy), cut into nx × ny quads (two triangles each). */
function wall(w: number, h: number, nx = 1, ny = 1, cx = 0, cy = 0, z = 0): { tris: Float32Array; n: number } {
  const tris = new Float32Array(nx * ny * 2 * 9);
  let n = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x0 = cx - w / 2 + (w * i) / nx, x1 = cx - w / 2 + (w * (i + 1)) / nx;
    const y0 = cy - h / 2 + (h * j) / ny, y1 = cy - h / 2 + (h * (j + 1)) / ny;
    tris.set([x0, y0, z, x1, y0, z, x1, y1, z], n++ * 9);
    tris.set([x0, y0, z, x1, y1, z, x0, y1, z], n++ * 9);
  }
  return { tris, n };
}
const length = (arr: Float32Array, n: number): number => {
  let s = 0;
  for (let i = 0; i < n; i++) { const k = i * 6; s += Math.hypot(arr[k + 3] - arr[k], arr[k + 4] - arr[k + 1], arr[k + 5] - arr[k + 2]); }
  return s;
};
const area = (o: OverlayOut): number => {
  let s = 0;
  for (let i = 0; i < o.nBand; i++) {
    const k = i * 9, b = o.band;
    const ux = b[k + 3] - b[k], uy = b[k + 4] - b[k + 1], uz = b[k + 5] - b[k + 2];
    const vx = b[k + 6] - b[k], vy = b[k + 7] - b[k + 1], vz = b[k + 8] - b[k + 2];
    s += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  return s;
};
/** ndc of a world point through the column-major matrix. */
const ndc = (m: number[], x: number, y: number, z: number): [number, number] => {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w];
};
const levelOf = (m: number[], arr: Float32Array, n: number): { min: number; max: number } => {
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < n * 2; i++) {
    const [x, y] = ndc(m, arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]);
    const k = Math.max(Math.abs(x), Math.abs(y));
    min = Math.min(min, k); max = Math.max(max, k);
  }
  return { min, max };
};

const run = (c: TrackedCamera, soft: number, w: { tris: Float32Array; n: number }): { o: OverlayOut; m: number[] } => {
  const { view, eye } = vpViewProj(c);
  const o = makeOverlayOut(8192, 16384);
  clearOverlay(o);
  addScreenOverlay(w.tris, w.n, view, eye, overlayLevels(c.overscan ?? 0, soft), o);
  return { o, m: view };
};

// The footprint at distance 3 m: half-width = 3·tan(15°)·(1 + overscan), half-height = half-width ÷ aspect (16:9).
const c = cam();
const hw = 3 * Math.tan((15 * Math.PI) / 180) * 1.2, hh = hw / (16 / 9);
const LIFT = 1 - 0.004;   // vpOverlay lifts each point 0.4 % toward the eye — the same ray, so the same ndc

console.log('1. square-on: the predicted rectangles');
let r = run(c, 0.1, wall(4, 3));
check(near(length(r.o.picture, r.o.nPicture), 4 * (hw + hh) * LIFT, 1e-4), `picture edge = the overscanned footprint's perimeter (${(4 * (hw + hh)).toFixed(4)} m)`, length(r.o.picture, r.o.nPicture).toFixed(4));
check(near(length(r.o.frame, r.o.nFrame), (4 * (hw + hh) * LIFT) / 1.2, 1e-4), 'camera frame = that ÷ 1.2 (overscan 20 %)', length(r.o.frame, r.o.nFrame).toFixed(4));
check(near(length(r.o.feather, r.o.nFeather), 4 * (hw + hh) * LIFT * 0.9, 1e-4), 'feather start = that × 0.9 (soft 0.1)', length(r.o.feather, r.o.nFeather).toFixed(4));
const bandWant = 4 * hw * hh * (1 - 1 / 1.44) * LIFT * LIFT;
check(near(area(r.o), bandWant, 1e-4), `overscan band area = picture − frame (${bandWant.toFixed(4)} m²)`, area(r.o).toFixed(4));

console.log('2. every border point is at its level\'s ndc');
const lp = levelOf(r.m, r.o.picture, r.o.nPicture), lf = levelOf(r.m, r.o.frame, r.o.nFrame), lt = levelOf(r.m, r.o.feather, r.o.nFeather);
check(near(lp.min, 1, 1e-5) && near(lp.max, 1, 1e-5), 'picture edge: |ndc| = 1', `${lp.min.toFixed(6)}…${lp.max.toFixed(6)}`);
check(near(lf.min, 1 / 1.2, 1e-5) && near(lf.max, 1 / 1.2, 1e-5), 'frame: |ndc| = 1/1.2', `${lf.min.toFixed(6)}…${lf.max.toFixed(6)}`);
check(near(lt.min, 0.9, 1e-5) && near(lt.max, 0.9, 1e-5), 'feather: |ndc| = 0.9', `${lt.min.toFixed(6)}…${lt.max.toFixed(6)}`);
// A turned, tilted camera off-centre: the same identity must hold.
const q = (() => { const a = 0.2, b = -0.15; const cy = Math.cos(a / 2), sy = Math.sin(a / 2), cx = Math.cos(b / 2), sx = Math.sin(b / 2); return [sx * cy, cx * sy, -sx * sy, cx * cy] as [number, number, number, number]; })();
const turned = run(cam({ stage: { t: [0.4, 0.3, 2.5], r: q, scale: 1 } }), 0, wall(6, 5, 7, 5));
const lq = levelOf(turned.m, turned.o.picture, turned.o.nPicture);
check(turned.o.nPicture > 0 && near(lq.min, 1, 1e-4) && near(lq.max, 1, 1e-4), 'a turned + tilted camera on a 7×5 mesh: still |ndc| = 1', `${turned.o.nPicture} segments, ${lq.min.toFixed(6)}…${lq.max.toFixed(6)}`);
check(turned.o.nFeather === 0, 'soft 0 → no feather line');

console.log('3. tessellation does not change it');
const dense = run(c, 0.1, wall(4, 3, 12, 9));
check(near(length(dense.o.picture, dense.o.nPicture), length(r.o.picture, r.o.nPicture), 1e-4), 'picture edge: same length on 12 × 9 quads', `${dense.o.nPicture} segments`);
check(near(area(dense.o), area(r.o), 1e-4), 'band: same area');

console.log('4. misses and the near plane');
const miss = run(c, 0.1, wall(1, 1, 1, 1, 10, 0));
check(miss.o.nPicture + miss.o.nFrame + miss.o.nBand === 0, 'a wall the picture misses gives nothing');
const behind = run(c, 0, wall(4, 3, 1, 1, 0, 0, 6));   // the wall is BEHIND the camera (z = 6, camera at z = 3 looking −z)
check(behind.o.nPicture + behind.o.nBand === 0, 'a wall behind the camera gives nothing (not a mirrored border)');
// A floor running from behind the camera to far in front: cut at the near plane, and the border on it at |ndc| = 1.
const floor = new Float32Array([-5, -1, 10, 5, -1, 10, 5, -1, -20, -5, -1, 10, 5, -1, -20, -5, -1, -20]);
const fl = run(cam({ overscan: 0 }), 0, { tris: floor, n: 2 });
const lfl = levelOf(fl.m, fl.o.picture, fl.o.nPicture);
check(fl.o.nPicture > 0 && near(lfl.max, 1, 1e-4), 'a floor through the near plane: border drawn, |ndc| ≤ 1', `${fl.o.nPicture} segments, max ${lfl.max.toFixed(6)}`);

console.log('5. a wall narrower than the picture');
const narrow = run(c, 0, wall(1, 3));
check(near(length(narrow.o.picture, narrow.o.nPicture), 2 * 1 * LIFT, 1e-4), 'only the top and bottom edges land on it (2 × 1 m)', length(narrow.o.picture, narrow.o.nPicture).toFixed(4));

console.log('6. set stage origin from tracker now');
type Q = [number, number, number, number]; type V = [number, number, number];
const qm = (a: Q, b: Q): Q => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qr = (q: Q, v: V): V => { const r = qm(qm(q, [v[0], v[1], v[2], 0]), [-q[0], -q[1], -q[2], q[3]]); return [r[0], r[1], r[2]]; };
const axis = (x: number, y: number, z: number, a: number): Q => { const n = Math.hypot(x, y, z); const s2 = Math.sin(a / 2) / n; return [x * s2, y * s2, z * s2, Math.cos(a / 2)]; };
/** trackin.rs `place`: world = stage ∘ tracker ∘ nodal. */
const place = (c: TrackedCamera, tp: V, tq: Q): { pos: V; quat: Q } => {
  const o = qr(tq, c.nodal.t); const p: V = [tp[0] + o[0], tp[1] + o[1], tp[2] + o[2]];
  const w = qr(c.stage.r, p);
  return { pos: [c.stage.t[0] + c.stage.scale * w[0], c.stage.t[1] + c.stage.scale * w[1], c.stage.t[2] + c.stage.scale * w[2]], quat: qm(c.stage.r, qm(tq, c.nodal.r)) };
};
const pc = cam({ stage: { t: [3, 0.2, -1], r: axis(0, 1, 0, 0.7), scale: 1 }, nodal: { t: [0.02, 0.1, -0.15], r: [0, 0, 0, 1] } });
const tp: V = [1.3, 1.6, 2.2], tq = qm(axis(0, 1, 0, -2.1), qm(axis(1, 0, 0, -0.25), axis(0, 0, 1, 0.05)));   // pan, tilt, roll
const before = place(pc, tp, tq);
const ns = stageFromPose(pc, before.pos, before.quat);
const after = place({ ...pc, stage: ns }, tp, tq);
const fwd = qr(after.quat, [0, 0, -1]);
check(near(after.pos[0], 0, 1e-3) && near(after.pos[2], 0, 1e-3), 'the lens is now at x = z = 0', after.pos.map((v) => v.toFixed(4)).join(', '));
check(near(after.pos[1], before.pos[1], 1e-3), 'at the same height', `${before.pos[1].toFixed(4)} → ${after.pos[1].toFixed(4)}`);
check(near(Math.atan2(-fwd[0], -fwd[2]), 0, 1e-5), 'heading straight ahead (−Z)', fwd.map((v) => v.toFixed(4)).join(', '));
const fb = qr(before.quat, [0, 0, -1]);
check(near(fwd[1], fb[1], 1e-5), 'tilt unchanged (the forward vector keeps its height)', `${fb[1].toFixed(5)} → ${fwd[1].toFixed(5)}`);
const ub = qr(before.quat, [0, 1, 0]), ua = qr(after.quat, [0, 1, 0]);
check(near(ub[1], ua[1], 1e-5), 'roll unchanged (the up vector keeps its height)');
const moved = place({ ...pc, stage: ns }, [tp[0] + 0.5, tp[1], tp[2]], tq);
check(near(Math.hypot(moved.pos[0] - after.pos[0], moved.pos[2] - after.pos[2]), 0.5, 1e-3), 'and the tracked space keeps its scale (0.5 m in the tracker = 0.5 m in the scene)');

console.log('7. UX6: Hide inner (vpHideInner)');
{
  const m = (id: string, extra: Partial<SceneModel>): SceneModel => ({ id, name: id, path: `${id}.glb`, position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true, ...extra });
  const scene = { models: [
    m('wallA', { surfaceId: 'in', uvMode: 'projected', uvProjFrom: 'vp:c', uvProjSoft: 0.1, uvProjUnder: { surfaceId: 'out', from: 'vp:eye' } }),
    m('wallB', { surfaceId: 'in', uvMode: 'projected', uvProjFrom: 'vp:c', uvProjUnder: { surfaceId: 'bg' } }),
    m('wallC', { surfaceId: 'in', uvMode: 'projected', uvProjFrom: 'vp:c' }),
    m('other', { surfaceId: 'x', uvMode: 'projected', uvProjFrom: 'vp:d', uvProjUnder: { surfaceId: 'out', from: 'vp:eye' } }),
  ] } as unknown as Scene3D;
  check(vpHideInner(scene, new Set()) === scene, 'nothing hidden: the very scene comes back');
  const h = vpHideInner(scene, new Set(['c']));
  const [a, b, cc, o] = h.models!;
  check(a.surfaceId === 'out' && a.uvProjFrom === 'vp:eye' && a.uvMode === 'projected' && !a.uvProjUnder && a.uvProjSoft === 0, 'a stage-eye outside view becomes the screen’s only source, projected from the eye');
  check(b.surfaceId === 'bg' && b.uvMode === undefined && !b.uvProjFrom && !b.uvProjUnder, 'a surface outside view becomes the screen’s source through its own UVs');
  check(cc === scene.models![2], 'a screen with no outside view is left as it is');
  check(o === scene.models![3], 'a screen of another camera is untouched');
  const vp = { cameras: [cam({ id: 'eye', source: { kind: 'fixed' }, stage: { t: [0, 1, 5], r: [0, 0, 0, 1], scale: 1 } }), cam({ id: 'c' })], lenses: [] };
  const r = resolveVpProjectedScene(h, vp as never);
  check(Array.isArray(r.models![0].uvProjEye) && r.models![0].uvProjEye![2] === 5, 'and the promoted projection is then aimed from the eye like any other');
}

console.log(fails ? `\n${fails} FAILED` : '\nall ok');
process.exit(fails ? 1 : 0);
