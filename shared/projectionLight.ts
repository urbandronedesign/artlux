// WHAT A PROJECTOR PUTS ON A POINT: where in its picture the point lies, how much light it gets, how large a pixel is there.
//
// Pure, like projectorOptics.ts, and built on it. The 3D view, the planner (projectionPlan.ts) and the assistant's tools all ask
// here, so that a lux on the screen and a lux in a report are one number.
//
// LUX = lumens per square metre, for a full white picture. Every pixel of a flat-field projector carries the same share of the
// lumens, so the light is spread evenly over the plane 1 m from the optical centre, and a real surface gets it thinned by its
// distance and its angle:  E = lumens / A1 · cos(incidence) / (r² · cos³(ray to lens axis)).  The printed lumens are what a new
// machine gives in its brightest mode; the loss of a lens, of age and of real uniformity are not in it.

import type { PlacedProjector, ProjectorLensSpec, ProjectorModelSpec, SoftEdge } from './protocol';
import { opticalCentre, projectorK, rotationOf, throwLine } from './projectorOptics';

export type V3 = [number, number, number];
export interface Lit {
  /** Place in the picture, 0..1 from its left and top. */
  u: number; v: number;
  /** Lux with a white picture, its soft edge taken off. */
  lux: number;
  /** The size of one pixel of the chip on the surface, metres: the longer way. */
  pixel: number;
  /** Metres along the lens axis from the FRONT of the machine, as focus and throw are counted. */
  depth: number;
  /** Metres from the optical centre along the ray. */
  range: number;
}

const ramp = (d: number, w: number): number => (w <= 0 ? 1 : Math.min(1, Math.max(0, d / w)));
/** The share of the light at a place in the picture: the straight ramps of projector/blendGlsl.ts. */
export const edgeShare = (u: number, v: number, e?: Partial<SoftEdge> | null): number =>
  (e ? ramp(u, e.left ?? 0) * ramp(1 - u, e.right ?? 0) * ramp(v, e.top ?? 0) * ramp(1 - v, e.bottom ?? 0) : 1);

/** A placed projector made ready for many points. */
export function beamOf(model: ProjectorModelSpec, lens: ProjectorLensSpec, p: PlacedProjector, edge?: Partial<SoftEdge> | null) {
  const [cw, ch] = model.chip, K = projectorK(model, lens, p, model.chip), m = rotationOf(p.rotation);
  const from = opticalCentre(lens, p), { b } = throwLine(lens, p.zoom);
  const perMetre = (model.lumens ?? 0) / ((cw / K[0]) * (ch / K[4]));   // lumens on each square metre of the plane at 1 m
  return {
    from,
    /** Lumens on each square metre of the plane 1 m from the optical centre, white picture. 0: the sheet gives no lumens. */
    perMetre,
    /** The ray through a place in the picture, from the optical centre. */
    ray(u: number, v: number): V3 {
      const x = (u * cw - K[2]) / K[0], y = -(v * ch - K[5]) / K[4], n = Math.hypot(x, y, 1);
      return [0, 1, 2].map((r) => (m[r * 3] * x + m[r * 3 + 1] * y - m[r * 3 + 2]) / n) as V3;
    },
    /** `n`: the surface's normal, either side. Null: the point is behind the lens or outside the picture. */
    at(q: V3, n: V3): Lit | null {
      const d: V3 = [q[0] - from[0], q[1] - from[1], q[2] - from[2]];
      const z = -(m[2] * d[0] + m[5] * d[1] + m[8] * d[2]);
      if (z < 1e-4) return null;
      const u = ((m[0] * d[0] + m[3] * d[1] + m[6] * d[2]) / z * K[0] + K[2]) / cw, v = (-(m[1] * d[0] + m[4] * d[1] + m[7] * d[2]) / z * K[4] + K[5]) / ch;
      if (u < 0 || u > 1 || v < 0 || v > 1) return null;
      const r = Math.hypot(...d), face = Math.abs(d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / r, axis = z / r;
      return { u, v, lux: (perMetre * face) / (r * r * axis ** 3) * edgeShare(u, v, edge), pixel: face < 1e-3 ? Infinity : (r / K[0]) * axis * Math.max(1, axis / face), depth: z + b, range: r };
    },
  };
}
export type Beam = ReturnType<typeof beamOf>;

/** What a matte surface sends back: cd/m² (nits) from lux and the share of light it reflects. */
export const luminance = (lux: number, reflectance: number): number => (lux * reflectance) / Math.PI;

// ── FOCUS ──
// A point drawn off the sharp distance becomes a disc: its width there is the lens's opening (focal length ÷ F-number), times
// how far off it is, over the sharp distance. Distances count from the optical centre. The chip's pixel is the yardstick: a
// disc smaller than one is not seen. A real lens is also softer in its corners, which no sheet says and is not in here.

/** The width of the lens's opening, metres. Null: the sheet gives no F-number, or neither focal length nor chip size. */
export function opening(model: ProjectorModelSpec, lens: ProjectorLensSpec, zoom: number): number | null {
  const mix = (r: [number, number]) => r[0] + (r[1] - r[0]) * Math.min(1, Math.max(0, zoom));
  const mm = lens.focal ? mix(lens.focal) : model.chipInch ? throwLine(lens, zoom).a * model.chipInch * 25.4 * model.chip[0] / Math.hypot(...model.chip) : 0;
  return mm > 0 && lens.fNumber && lens.fNumber[0] > 0 ? mm / 1000 / mix(lens.fNumber) : null;
}

/** How sharp a placed projector is. `near`/`far`: metres from its front between which the disc stays under one pixel. */
export function focusOf(model: ProjectorModelSpec, lens: ProjectorLensSpec, p: PlacedProjector): { blur(depth: number): number; near: number; far: number } | null {
  const a = opening(model, lens, p.zoom), { a: widths, b } = throwLine(lens, p.zoom), at = (p.focus ?? p.throwDist) - b;
  if (!a || at <= 0) return null;
  const px = 1 / (widths * model.chip[0]);   // a pixel's width per metre
  return { blur: (depth) => (a * Math.abs(depth - b - at)) / at, near: a / (a / at + px) + b, far: a / at > px ? a / (a / at - px) + b : Infinity };
}

/**
 * World → picture as one matrix (column-major), for the 3D view's shaders: x and y run −1..1 over the picture, w is the metres
 * along the lens axis from the optical centre. Nothing nearer than `near` counts: the machine must not stand in its own light.
 * `gpu`: WebGPU's depth starts at 0, WebGL's at −1.
 */
export function beamMatrix(model: ProjectorModelSpec, lens: ProjectorLensSpec, p: PlacedProjector, gpu: boolean): number[] {
  const [cw, ch] = model.chip, K = projectorK(model, lens, p, model.chip), m = rotationOf(p.rotation), C = opticalCentre(lens, p);
  const far = 250, near = Math.max(0.02, (lens.out ?? 0.05) - throwLine(lens, p.zoom).b + 0.02);
  const right = [m[0], m[3], m[6]], up = [m[1], m[4], m[7]], ahead = [-m[2], -m[5], -m[8]];
  const sx = (2 * K[0]) / cw, cx = (2 * K[2]) / cw - 1, sy = (2 * K[4]) / ch, cy = 1 - (2 * K[5]) / ch;
  const zs = gpu ? far / (far - near) : (far + near) / (far - near), zo = gpu ? zs * near : (2 * far * near) / (far - near);
  const rows = [right.map((r, i) => r * sx + ahead[i] * cx), up.map((r, i) => r * sy + ahead[i] * cy), ahead.map((a) => a * zs), ahead];
  const last = rows.map((r, i) => -(r[0] * C[0] + r[1] * C[1] + r[2] * C[2]) - (i === 2 ? zo : 0));
  return [0, 1, 2].flatMap((c) => rows.map((r) => r[c])).concat(last);
}

/** The soft edge set by hand, in words: "left 20%, top 5%"; '' when there is none. */
export const softEdgeWords = (e: Partial<Record<'left' | 'right' | 'top' | 'bottom', number>> | null | undefined): string =>
  (['left', 'right', 'top', 'bottom'] as const).filter((k) => (e?.[k] ?? 0) > 0).map((k) => `${k} ${Math.round(e![k]! * 100)}%`).join(', ');
