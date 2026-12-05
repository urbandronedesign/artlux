// The tracked-camera document: defaults, edits, and the message the engine gets. Pure — no React, no IPC.
//
// The persisted shapes are CORE (shared/protocol.ts: TrackedCamera, LensProfile, VpProjectData — CLAUDE.md "core
// stays core"); this file only builds and transforms them.

import { nextNumberedName } from '@artlux/sdk';
import type { TrackedCamera, VpProjectData } from '../../../shared/protocol';
import { normalizeStage } from './vpStage';

export const EMPTY_VP: VpProjectData = { cameras: [], lenses: [] };

/** The FreeD port VIVE Mars sends to by default in its own setup guide; any free UDP port works. */
export const DEFAULT_FREED_PORT = 40000;

/** Read the host's opaque record defensively: an older or hand-edited file may hold anything. */
export function normalizeVp(v: unknown): VpProjectData {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<VpProjectData>;
  return {
    cameras: Array.isArray(o.cameras) ? o.cameras.map(normalizeCamera) : [],
    lenses: Array.isArray(o.lenses) ? o.lenses : [],
    // VP4: the LTC input, kept only when it names a device (no key at all otherwise — an untouched project saves as before).
    ...(o.ltc && typeof o.ltc.device === 'string' && o.ltc.device
      ? { ltc: { device: o.ltc.device, channel: Math.max(0, Math.round(num(o.ltc.channel, 0))) } } : {}),
    // UX3: the Stages (vpStage.ts), kept only when there are some — an untouched project saves as before.
    ...(Array.isArray(o.stages) && o.stages.length ? { stages: o.stages.map((s, i) => normalizeStage(s ?? {}, i)) } : {}),
  };
}

/** VP4 §5.3 — the engine's `ltc` message body (engine/…/ltc.rs): the input and channel, device "" = off. */
export function ltcMessage(vp: VpProjectData): string {
  return JSON.stringify({ device: vp.ltc?.device ?? '', channel: vp.ltc?.channel ?? 0 });
}

const num = (x: unknown, d: number): number => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const v3 = (x: unknown, d: [number, number, number]): [number, number, number] =>
  Array.isArray(x) && x.length === 3 ? [num(x[0], d[0]), num(x[1], d[1]), num(x[2], d[2])] : d;
const q4 = (x: unknown): [number, number, number, number] =>
  Array.isArray(x) && x.length === 4 ? [num(x[0], 0), num(x[1], 0), num(x[2], 0), num(x[3], 1)] : [0, 0, 0, 1];

/** Fill every field a camera needs, so the editor and the engine never see a hole. */
export function normalizeCamera(c: Partial<TrackedCamera>): TrackedCamera {
  const d = newCamera(String(c.id ?? 'cam'), String(c.name ?? 'Camera'), DEFAULT_FREED_PORT);
  const src = c.source && typeof c.source === 'object' ? c.source : d.source;
  return {
    ...d, ...c,
    id: String(c.id ?? d.id), name: String(c.name ?? d.name),
    source: src.kind === 'fixed' ? { kind: 'fixed' }
      : src.kind === 'opentrackio'
      ? { kind: 'opentrackio', port: num(src.port, DEFAULT_FREED_PORT), multicast: src.multicast, sourceNumber: src.sourceNumber }
      : { kind: 'freed', port: num(src.port, DEFAULT_FREED_PORT), cameraId: typeof src.cameraId === 'number' ? src.cameraId : undefined },
    // VP3-3: a fraction, clamped to [0, 1] — 100 % already doubles the tangents; more is a typo, not a choice.
    overscan: Math.max(0, Math.min(1, num(c.overscan, 0))),
    axes: c.axes === 'freed-zup' || c.axes === 'unreal' || c.axes === 'custom' ? c.axes : 'mars',
    delayMs: num(c.delayMs, 0), predictMs: num(c.predictMs, 0),
    filter: {
      kind: c.filter?.kind === 'one-euro' ? 'one-euro' : 'none',
      minCutoff: num(c.filter?.minCutoff, d.filter.minCutoff), beta: num(c.filter?.beta, d.filter.beta),
    },
    nodal: { t: v3(c.nodal?.t, [0, 0, 0]), r: q4(c.nodal?.r) },
    stage: { t: v3(c.stage?.t, [0, 0, 0]), r: q4(c.stage?.r), scale: num(c.stage?.scale, 1) },
    lensProfileId: typeof c.lensProfileId === 'string' ? c.lensProfileId : null,
    sensor: {
      widthMm: num(c.sensor?.widthMm, d.sensor.widthMm), heightMm: num(c.sensor?.heightMm, d.sensor.heightMm),
      resolution: Array.isArray(c.sensor?.resolution) && c.sensor.resolution.length === 2
        ? [num(c.sensor.resolution[0], 1920), num(c.sensor.resolution[1], 1080)] : d.sensor.resolution,
    },
    fovDeg: num(c.fovDeg, d.fovDeg),
  };
}

/** A fresh camera: Mars axes, no delay, no filter, identity offsets, a Super 35 sensor and a 50° lens. */
export function newCamera(id: string, name: string, port: number): TrackedCamera {
  return {
    id, name,
    source: { kind: 'freed', port },
    axes: 'mars',
    delayMs: 0, predictMs: 0,
    filter: { kind: 'none', minCutoff: 1, beta: 0.007 },
    nodal: { t: [0, 0, 0], r: [0, 0, 0, 1] },
    stage: { t: [0, 0, 0], r: [0, 0, 0, 1], scale: 1 },
    lensProfileId: null,
    sensor: { widthMm: 24.89, heightMm: 18.66, resolution: [1920, 1080] },
    fovDeg: 50,
  };
}

/** The next free port and a unique name, so "Add camera" twice makes two cameras that do not collide. */
export function addCamera(vp: VpProjectData): VpProjectData {
  const used = new Set(vp.cameras.map((c) => portOf(c)));
  let port = DEFAULT_FREED_PORT;
  while (used.has(port)) port++;
  const id = `cam-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4)}`;
  return { ...vp, cameras: [...vp.cameras, newCamera(id, nextNumberedName('Camera', vp.cameras), port)] };
}

/** UX1: the VP document a "New VP Project" starts from — one tracked camera with the defaults (port 40000, Mars axes). */
export const newVpDocument = (): VpProjectData => addCamera(EMPTY_VP);

/** The UDP port a camera listens on, or undefined (VP3-3: a FIXED camera has no tracker). */
export const portOf = (c: TrackedCamera): number | undefined => (c.source.kind === 'fixed' ? undefined : c.source.port);
export const isFixed = (c: TrackedCamera): boolean => c.source.kind === 'fixed';

export function patchCamera(vp: VpProjectData, id: string, patch: Partial<TrackedCamera>): VpProjectData {
  return { ...vp, cameras: vp.cameras.map((c) => (c.id === id ? { ...c, ...patch } : c)) };
}

export function removeCamera(vp: VpProjectData, id: string): VpProjectData {
  return { ...vp, cameras: vp.cameras.filter((c) => c.id !== id) };
}

/**
 * THE ENGINE'S `vp` MESSAGE (the contract engine/…/trackin.rs reads): the whole set, every time it changes. Only
 * FreeD sources are sent in VP1 — OpenTrackIO is stored but the engine has no reader for it yet. VP3-1 adds each camera's
 * lens (fovDeg, aspect, near, far) for projected mapping from the camera.
 */
export function engineMessage(vp: VpProjectData, frozen?: ReadonlyMap<string, { pos: [number, number, number]; quat: [number, number, number, number] }>): string {
  // VP3-3: a FIXED camera ("stage eye") is sent too — `fixed: true` and no port: the engine places it by its stage
  // offset alone and never listens for it.
  // UX6: a FROZEN camera (Shoot mode, vpStore) is sent the same way — fixed, its stage the pose it held when frozen and
  // no nodal (that pose is already the lens's): the engine draws it there until it is unfrozen, and needs no new message.
  const cams = vp.cameras.map((c) => {
    const f = frozen?.get(c.id);
    return f && c.source.kind !== 'fixed'
      ? { ...c, source: { kind: 'fixed' as const }, stage: { t: f.pos, r: f.quat, scale: 1 }, nodal: { t: [0, 0, 0] as [number, number, number], r: [0, 0, 0, 1] as [number, number, number, number] } }
      : c;
  });
  const cameras = cams.filter((c) => c.source.kind === 'freed' || c.source.kind === 'fixed').map((c) => ({
    id: c.id,
    ...(c.source.kind === 'freed' ? { port: c.source.port } : { fixed: true }),
    cameraId: c.source.kind === 'freed' && typeof c.source.cameraId === 'number' ? c.source.cameraId : null,
    axes: c.axes,
    ...(c.axes === 'custom' ? { custom: c.custom ?? { pos: ['x', 'z', '-y'], rot: [1, 1, 1] } } : {}),
    delayMs: c.delayMs,
    predictMs: c.predictMs,
    filter: c.filter,
    nodal: c.nodal,
    stage: c.stage,
    // VP3-1: the lens the engine projects a followed model through (`proj.follow`) — horizontal FOV, sensor aspect,
    // and the clip range. Must match the renderer's placeholder (src/renderer/services/vpProjection.ts VP_NEAR/FAR),
    // so the engine's view and the editor's agree the moment the tracker speaks.
    fovDeg: c.fovDeg,
    aspect: c.sensor.widthMm > 0 && c.sensor.heightMm > 0 ? c.sensor.widthMm / c.sensor.heightMm : 16 / 9,
    near: 0.05,
    far: 250,
    // VP3-3: the inner frustum widened by this fraction on both tangents (vpProjection.vpViewProj applies the same).
    overscan: c.overscan ?? 0,
  }));
  return JSON.stringify({ cameras });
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

/** Vertical FOV from the horizontal one and the sensor's aspect (the frustum drawn in the 3D view). */
export function verticalFovDeg(c: TrackedCamera): number {
  const aspect = c.sensor.widthMm > 0 && c.sensor.heightMm > 0 ? c.sensor.widthMm / c.sensor.heightMm : 16 / 9;
  const h = Math.max(1, Math.min(170, c.fovDeg)) * D2R;
  return (2 * Math.atan(Math.tan(h / 2) / aspect)) / D2R;
}
