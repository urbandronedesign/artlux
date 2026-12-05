// UX4 — placement maths for the 3D view's VP tools, pure (no imports but types) so test:vp-overlay runs it under node.

import type { TrackedCamera } from '../../../shared/protocol';

// ── UX4 §6: "SET STAGE ORIGIN FROM TRACKER NOW" (the ArtLux analogue of Mars's Recenter) ─────────────────────
// The engine places a camera as world = stage ∘ tracker ∘ nodal (trackin.rs `place`):
//     pos = S.t + S.s · S.r·(tp + tq·n.t)        quat = S.r · tq · n.r
// so from the pose it REPORTS (pos W, quat Q) and the stage in use, the lens in the tracker's frame is
//     p = S.r⁻¹·(W − S.t) / S.s                  q = S.r⁻¹ · Q
// A new stage that puts THAT spot at the scene origin (x = z = 0) and turns its heading to straight ahead (−Z):
//     S'.r = a turn about Y by −heading(q)        S'.t = (0, W.y, 0) − S.s · S'.r·p   (y: the height stays the same)
// Only the heading is taken: the tracker's own floor calibration owns up / tilt / roll, and a stage rotation with tilt in
// it would tip the whole tracked space. The camera must be HELD STILL — the pose reported is the delayed one.
type Q4 = [number, number, number, number];
type V3 = [number, number, number];
const qmul = (a: Q4, b: Q4): Q4 => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qinv = (q: Q4): Q4 => { const n = q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3] || 1; return [-q[0] / n, -q[1] / n, -q[2] / n, q[3] / n]; };
const qrot = (q: Q4, v: V3): V3 => { const r = qmul(qmul(q, [v[0], v[1], v[2], 0]), qinv(q)); return [r[0], r[1], r[2]]; };

export function stageFromPose(cam: TrackedCamera, pos: V3, quat: Q4): TrackedCamera['stage'] {
  const S = cam.stage, s = S.scale > 0 ? S.scale : 1;
  const ri = qinv(S.r);
  const d = qrot(ri, [pos[0] - S.t[0], pos[1] - S.t[1], pos[2] - S.t[2]]);
  const p: V3 = [d[0] / s, d[1] / s, d[2] / s];
  const q = qmul(ri, quat);
  const f = qrot(q, [0, 0, -1]);                       // where the lens looks, in the tracker's frame
  const heading = Math.hypot(f[0], f[2]) > 1e-6 ? Math.atan2(-f[0], -f[2]) : 0;   // straight up / down: no heading
  const r: Q4 = [0, Math.sin(-heading / 2), 0, Math.cos(-heading / 2)];
  const rp = qrot(r, p);
  const round = (x: number, k: number): number => Math.round(x * k) / k;
  return {
    t: [round(-s * rp[0], 1e4), round(pos[1] - s * rp[1], 1e4), round(-s * rp[2], 1e4)],
    r: r.map((x) => round(x, 1e7)) as Q4,
    scale: S.scale,
  };
}

// ── Rotations as the operator types them ──────────────────────────────────────────────────────────
// Stored as quaternions [x,y,z,w] (the engine's and OpenTrackIO's form); edited as pan / tilt / roll in degrees
// about the scene's Y-up axes, applied in YXZ order (pan about Y, then tilt about X, then roll about Z) — the
// camera-operator order, and three.js' 'YXZ' Euler, so the editor's 3D view agrees with what is typed.
// SIGNS ARE THE OPERATOR'S, NOT THREE.JS': positive pan turns RIGHT and positive roll is CLOCKWISE seen from behind
// the camera — FreeD's and the engine's convention (trackin.rs: q = Ry(−pan)·Rx(tilt)·Rz(−roll)). three.js' Y and Z
// rotations are the other way round, so pan and roll are negated at this boundary and nowhere else. Found by
// test:vp-e2e (2026-12-04): a FreeD pan of +30° read "−30" in the inspector while the 3D frustum turned correctly.
const D2R = Math.PI / 180;

export function quatFromPanTiltRoll(panDeg: number, tiltDeg: number, rollDeg: number): [number, number, number, number] {
  const [y, x, z] = [-panDeg * D2R / 2, tiltDeg * D2R / 2, -rollDeg * D2R / 2];
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  // YXZ: q = qy · qx · qz
  return [
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz - sx * sy * cz,
    cx * cy * cz + sx * sy * sz,
  ];
}

export function panTiltRollFromQuat(q: [number, number, number, number]): [number, number, number] {
  const [x, y, z, w] = q;
  // Rotation matrix terms needed for YXZ extraction (three.js Euler.setFromRotationMatrix, order 'YXZ').
  const m13 = 2 * (x * z + w * y), m33 = 1 - 2 * (x * x + y * y);
  const m21 = 2 * (x * y + w * z), m22 = 1 - 2 * (x * x + z * z), m23 = 2 * (y * z - w * x);
  const tilt = Math.asin(Math.max(-1, Math.min(1, -m23)));
  let pan: number, roll: number;
  if (Math.abs(m23) < 0.9999999) { pan = Math.atan2(m13, m33); roll = Math.atan2(m21, m22); }
  else { const m31 = 2 * (x * z - w * y), m11 = 1 - 2 * (y * y + z * z); pan = Math.atan2(-m31, m11); roll = 0; }
  return [-pan / D2R, tilt / D2R, -roll / D2R];   // operator signs (see above)
}
