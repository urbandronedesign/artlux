#!/usr/bin/env node
// G1-3 (plans/engine-g-gaussian-splats.md) — THE SCAN'S PLACEMENT MATHS (src/renderer/services/splatPlace.ts), run as it
// is (Node runs the TypeScript) against known answers, and its Euler angles against three's own:
//   · a synthetic room (floor, ceiling, four walls, clutter, floaters) TURNED and RAISED at random: the floor is found
//     (not the ceiling, not a wall), its normal within 1°, and levelPose puts it level at y = 0;
//   · three points and a known similarity (turn, scale, move): recovered exactly; with millimetre click noise, close;
//   · eulerXYZ = three's Euler.setFromRotationMatrix('XYZ') on random rotations.
//   node scripts/test-splat-place.cjs
const path = require('node:path');
const P = require('../src/renderer/services/splatPlace.ts');

const failures = [];
const note = (ok, label, detail) => { console.log(`   ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`); if (!ok) failures.push(label); };
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const randQuat = () => { const q = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]; const l = Math.hypot(...q); return q.map((v) => v / l); };
const deg = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180 / Math.PI;

(async () => {
  const THREE = await import('three');

  // A room 12 × 4 × 9 m: the floor densest (a scan sees most of it), walls, a lower-density ceiling, boxes, floaters.
  const room = [];
  const add = (x, y, z) => room.push(x, y, z);
  for (let i = 0; i < 60000; i++) add(rnd() * 12 - 6, 0, rnd() * 9 - 4.5);
  for (let i = 0; i < 15000; i++) add(rnd() * 12 - 6, 4, rnd() * 9 - 4.5);
  for (let i = 0; i < 40000; i++) { const w = i % 4, u = rnd(), v = rnd() * 4; if (w === 0) add(-6, v, u * 9 - 4.5); else if (w === 1) add(6, v, u * 9 - 4.5); else if (w === 2) add(u * 12 - 6, v, -4.5); else add(u * 12 - 6, v, 4.5); }
  for (let i = 0; i < 20000; i++) add(rnd() * 2 - 3, rnd() * 1.2, rnd() * 2 - 1);
  for (let i = 0; i < 3000; i++) add(rnd() * 60 - 30, rnd() * 30 - 5, rnd() * 60 - 30);

  // 'Z-up': a Nerfstudio-style capture — the room's up along +Z (90° about X), so a WALL faces +Y: the floor must still win
  // on its size (the owner's atelier came in on its side when the up-prior out-voted it).
  for (const [k, tilt] of [[0, 'gravity-aligned'], [1, 'tilted 25°'], [2, 'turned at random'], [3, 'Z-up (Nerfstudio)']].entries()) {
    const q = tilt[1] === 'gravity-aligned' ? [Math.cos(0.3), 0, Math.sin(0.3), 0] : tilt[1] === 'tilted 25°' ? [Math.cos(0.218), Math.sin(0.218), 0, 0] : tilt[1] === 'Z-up (Nerfstudio)' ? [Math.SQRT1_2, Math.SQRT1_2, 0, 0] : randQuat();
    const R = P.quatToM3(q);
    const lift = [1.3, -2.7, 0.4];
    const pts = new Float32Array(room.length);
    for (let i = 0; i < room.length; i += 3) { const p = P.m3v(R, [room[i], room[i + 1], room[i + 2]]); pts[i] = p[0] + lift[0]; pts[i + 1] = p[1] + lift[1]; pts[i + 2] = p[2] + lift[2]; }
    const f = P.findFloor(pts, 1 + k);
    const want = P.m3v(R, [0, 1, 0]);
    const err = f ? deg(f.normal, want) : 180;
    // The random turn may put the room upside down — then "up" is no prior, and the floor must still win on its own.
    note(!!f && err < 1, `${tilt[1]}: the floor found (not the ceiling or a wall)`, f ? `normal ${err.toFixed(2)}° off, ${(f.share * 100).toFixed(0)} % of the scan on it` : 'none');
    if (f) {
      const pose = P.levelPose(f, 1, { x: 0, z: 0 });
      const e = new THREE.Euler(...pose.rotation.map((d) => d * Math.PI / 180), 'XYZ');
      const m = new THREE.Matrix4().makeRotationFromEuler(e).setPosition(...pose.position);
      // A point on the floor, and the room's centre 2 m up it, after the model transform.
      const onFloor = new THREE.Vector3(...P.m3v(R, [2, 0, 1])).add(new THREE.Vector3(...lift)).applyMatrix4(m);
      const up = new THREE.Vector3(...P.m3v(R, [2, 2, 1])).add(new THREE.Vector3(...lift)).applyMatrix4(m);
      note(Math.abs(onFloor.y) < 0.03 && Math.abs(up.y - 2) < 0.03, `${tilt[1]}: levelled — the floor at y 0, the room 2 m above it`, `floor ${onFloor.y.toFixed(3)}, +2 m → ${up.y.toFixed(3)}`);
    }
  }

  // G1-3b: three points CLICKED on the floor of a tilted room — the plane through them, up into the room, levelled.
  {
    const q = [Math.cos(0.218), Math.sin(0.218), 0, 0];
    const R = P.quatToM3(q), lift = [0.5, 1.2, -0.3];
    const T = (p) => { const r = P.m3v(R, p); return [r[0] + lift[0], r[1] + lift[1], r[2] + lift[2]]; };
    const pts = new Float32Array(room.length);
    for (let i = 0; i < room.length; i += 3) { const p = T([room[i], room[i + 1], room[i + 2]]); pts[i] = p[0]; pts[i + 1] = p[1]; pts[i + 2] = p[2]; }
    const f = P.floorFromPoints(T([-3, 0, 2]), T([4, 0, 1]), T([0, 0, -3]), pts);
    const err = f ? deg(f.normal, P.m3v(R, [0, 1, 0])) : 180;
    note(!!f && err < 1e-3, 'three floor clicks: the plane through them, facing into the room', `${err.toExponential(1)}° off`);
    const fl = P.floorFromPoints(T([-3, 0, 2]), T([4, 0, 1]), T([0, 0, -3]), pts, true);
    note(!!fl && deg(fl.normal, P.m3v(R, [0, -1, 0])) < 1e-3, 'Flip turns it over');
    // Clicked the other way round (clockwise from above): the same floor, still up.
    const fr = P.floorFromPoints(T([0, 0, -3]), T([4, 0, 1]), T([-3, 0, 2]), pts);
    note(!!fr && deg(fr.normal, P.m3v(R, [0, 1, 0])) < 1e-3, 'the click order does not decide which side is up');
    // A floor that is MOST of the scan (its points on the plane, jittered either side by rounding) — still up into the room.
    const dense = [];
    for (let i = 0; i < 40000; i++) dense.push(...T([rnd() * 12 - 6, (rnd() - 0.6) * 1e-4, rnd() * 9 - 4.5]));
    for (let i = 0; i < 8000; i++) dense.push(...T([rnd() * 12 - 6, rnd() * 4, -4.5]));
    const fd = P.floorFromPoints(T([-3, 0, 2]), T([4, 0, 1]), T([0, 0, -3]), new Float32Array(dense));
    note(!!fd && deg(fd.normal, P.m3v(R, [0, 1, 0])) < 1e-3, 'a floor that is most of the scan is still up into the room');
    // A Z-up scan, picked 2° off: snapped to the axis — an exact quarter turn.
    const fz = P.floorFromPoints([0, 0, 0], [1, 0, 0.035], [0, 1, 0]);
    note(!!fz && fz.normal[2] === 1 && fz.normal[0] === 0 && fz.normal[1] === 0, 'a normal within 3° of a scan axis snaps to it', fz ? fz.normal.join(', ') : 'none');
    note(P.floorFromPoints([0, 0, 0], [1, 0, 0], [2, 0, 0]) === null, 'three points on a line are refused');
  }

  // Three picked pairs and a known similarity.
  const Rk = P.quatToM3(randQuat()), sk = 0.37, tk = [4, -1, 2.5];
  const src = [[0.3, 1.2, -2], [4.1, 0.2, 0.9], [-1.5, 2.2, 3.3], [2, 3, 1]];
  const dst = src.map((p) => { const r = P.m3v(Rk, p); return [sk * r[0] + tk[0], sk * r[1] + tk[1], sk * r[2] + tk[2]]; });
  const s3 = P.similarity(src.slice(0, 3), dst.slice(0, 3));
  note(!!s3 && Math.abs(s3.scale - sk) < 1e-6 && s3.rms < 1e-6, 'three pairs give the similarity exactly', s3 ? `scale ${s3.scale.toFixed(6)}, rms ${s3.rms.toExponential(1)}` : 'none');
  const noisy = dst.map((p) => p.map((v) => v + (rnd() - 0.5) * 0.004));
  const s4 = P.similarity(src, noisy);
  note(!!s4 && Math.abs(s4.scale - sk) < 0.003 && s4.rms < 0.004, 'with millimetre click noise, close', s4 ? `scale ${s4.scale.toFixed(4)}, rms ${(s4.rms * 1000).toFixed(1)} mm` : 'none');
  note(P.similarity(src.slice(0, 2), dst.slice(0, 2)) === null, 'two pairs are refused (a turn about their line is free)');

  // Euler: ours = three's.
  let worst = 0;
  for (let i = 0; i < 200; i++) {
    const q = randQuat();
    const ours = P.eulerXYZ(P.quatToM3(q));
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(q[1], q[2], q[3], q[0]), 'XYZ');
    worst = Math.max(worst, ...[e.x, e.y, e.z].map((v, k) => Math.abs(v * 180 / Math.PI - ours[k])));
  }
  note(worst < 1e-6, 'eulerXYZ is three\'s Euler XYZ', `worst ${worst.toExponential(1)}°`);

  console.log(failures.length ? `\nFAILED: ${failures.join('; ')}` : '\nall placement checks passed');
  process.exit(failures.length ? 1 : 0);
})();
