// PROJECTOR OPTICS — the ONE place a projector's spec sheet becomes geometry.
//
// Pure arithmetic: no three, no DOM, no Node. The 3D view draws from it, the calibration wizard seeds from it and
// scripts/test-projector-optics.cjs checks it against the maker's own distance tables. Convert lens shift, zoom or
// throw anywhere else and the drawing and the calibration start to disagree, which nobody sees until the wall.
//
// THE THROW LINE. A maker's table is a straight line: distance = a · width + b. `a` is the lens (the focal length in
// picture widths). `b` is there because the distance is measured from the body, not from the optical centre: the
// light converges `b` metres in front of the measuring point (negative: inside the body). The printed throw ratio is
// distance ÷ width at ONE picture size, so it mixes the two; that is why lenses are kept as [a, b] pairs.
//
// LENS SHIFT is a fraction of the FULL picture height / width, + = picture up / to the right as the projector looks.
// Some makers count from the half height (Barco), so 100 % there is 0.5 here: see shiftFromSheet.
//
// PLACEMENT. `position` is the measuring point: the front of the body, on the lens axis. At rotation 0 the projector
// looks along −Z with +Y up, like a three camera. Rotation is Euler XYZ in degrees, like every venue model.

import type { PlacedProjector, ProjectorLensSpec, ProjectorModelSpec } from './protocol';

const DEG = Math.PI / 180;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** The lens line at a zoom position: 0 = widest picture, 1 = longest throw. */
export function throwLine(lens: ProjectorLensSpec, zoom: number): { a: number; b: number } {
  const t = clamp(Number.isFinite(zoom) ? zoom : 0, 0, 1);
  return { a: lerp(lens.wide[0], lens.tele[0], t), b: lerp(lens.wide[1], lens.tele[1], t) };
}

/** Picture width (m, full chip) at a distance from the front of the body. 0 when the screen is inside the optics. */
export function widthAt(lens: ProjectorLensSpec, zoom: number, distance: number): number {
  const { a, b } = throwLine(lens, zoom);
  return Math.max(0, (distance - b) / a);
}

/** The zoom that makes a `width` picture at `distance`; null when this lens cannot. */
export function zoomFor(lens: ProjectorLensSpec, distance: number, width: number): number | null {
  const d0 = lens.wide[0] * width + lens.wide[1], d1 = lens.tele[0] * width + lens.tele[1];
  if (Math.abs(d1 - d0) < 1e-9) return Math.abs(distance - d0) < 0.005 ? 0 : null;
  const t = (distance - d0) / (d1 - d0);
  return t >= -1e-6 && t <= 1 + 1e-6 ? clamp(t, 0, 1) : null;
}

/** A shift as printed → ours. `half`: the maker calls half the picture height 100 %. */
export const shiftFromSheet = (percent: number, basis: 'full' | 'half'): number => percent / (basis === 'half' ? 200 : 100);

/** What this lens may shift. Hung upside down the body is rolled 180°, so a one-sided range changes sides. */
export function shiftLimits(lens: ProjectorLensSpec, mount: PlacedProjector['mount']): { h: [number, number]; v: [number, number] } {
  const turn = (r: [number, number]): [number, number] => (mount === 'ceiling' ? [0 - r[1], 0 - r[0]] : [r[0], r[1]]);
  return { h: turn(lens.shiftH), v: turn(lens.shiftV) };
}

export const clampShift = (lens: ProjectorLensSpec, mount: PlacedProjector['mount'], shift: [number, number]): [number, number] => {
  const { h, v } = shiftLimits(lens, mount);
  return [clamp(shift[0], h[0], h[1]), clamp(shift[1], v[0], v[1])];
};

/**
 * K (row-major 3×3) for a `raster`-sized signal. A signal of another shape than the chip is fitted inside it, which
 * is every projector's default: 1920×1080 on a 1920×1200 chip keeps the width and leaves 60 dark rows above and below,
 * and the shift, counted in CHIP heights, then moves the picture by more than that share of the signal's height.
 */
export function projectorK(model: ProjectorModelSpec, lens: ProjectorLensSpec, p: Pick<PlacedProjector, 'zoom' | 'shift'>, raster: [number, number]): number[] {
  const [cw, ch] = model.chip, [w, h] = raster;
  const perPx = Math.max(w / cw, h / ch);      // signal pixels per chip pixel
  const f = throwLine(lens, p.zoom).a * cw * perPx;
  // Picture right ⇒ the axis sits left of its centre; picture up ⇒ the axis sits below it (pixel y runs down).
  return [f, 0, w / 2 - p.shift[0] * cw * perPx, 0, f, h / 2 + p.shift[1] * ch * perPx, 0, 0, 1];
}

/** Body → world, row-major 3×3, of an Euler XYZ rotation in degrees (the same matrix three builds). */
export function rotationOf(deg: { x: number; y: number; z: number }): number[] {
  const a = Math.cos(deg.x * DEG), b = Math.sin(deg.x * DEG);
  const c = Math.cos(deg.y * DEG), d = Math.sin(deg.y * DEG);
  const e = Math.cos(deg.z * DEG), f = Math.sin(deg.z * DEG);
  return [c * e, -c * f, d, a * f + b * e * d, a * e - b * f * d, -b * c, b * f - a * e * d, b * e + a * f * d, a * c];
}

/** Where the light converges: on the lens axis, `b` in front of the measuring point. */
export function opticalCentre(lens: ProjectorLensSpec, p: Pick<PlacedProjector, 'zoom' | 'position' | 'rotation'>): [number, number, number] {
  const m = rotationOf(p.rotation), { b } = throwLine(lens, p.zoom);
  return [p.position.x - m[2] * b, p.position.y - m[5] * b, p.position.z - m[8] * b];
}

/** The placement as an OpenCV pose (world → camera: x right, y down, z forward), as every solve stores it. */
export function placedPose(lens: ProjectorLensSpec, p: Pick<PlacedProjector, 'zoom' | 'position' | 'rotation'>): { rotation: number[]; translation: [number, number, number] } {
  const m = rotationOf(p.rotation), C = opticalCentre(lens, p);
  const R = [m[0], m[3], m[6], -m[1], -m[4], -m[7], -m[2], -m[5], -m[8]].map((x) => x + 0); // + 0: no −0 in the file
  const t = [0, 1, 2].map((r) => 0 - (R[r * 3] * C[0] + R[r * 3 + 1] * C[1] + R[r * 3 + 2] * C[2])) as [number, number, number];
  return { rotation: R, translation: t };
}

/** The ray through the centre of the PICTURE (not the lens axis: shift moves them apart), from the optical centre. */
export function pictureRay(model: ProjectorModelSpec, lens: ProjectorLensSpec, p: PlacedProjector): { origin: [number, number, number]; dir: [number, number, number]; /** axis metres per metre of ray */ axial: number } {
  const K = projectorK(model, lens, p, model.chip), m = rotationOf(p.rotation);
  const x = (model.chip[0] / 2 - K[2]) / K[0], y = (model.chip[1] / 2 - K[5]) / K[4], n = Math.hypot(x, y, 1);
  const v = [x / n, -y / n, -1 / n]; // in the body's axes: −Z forward, +Y up
  return {
    origin: opticalCentre(lens, p), axial: 1 / n,
    dir: [0, 1, 2].map((r) => m[r * 3] * v[0] + m[r * 3 + 1] * v[1] + m[r * 3 + 2] * v[2]) as [number, number, number],
  };
}

/** The model and lens a placed projector uses. Null when the project does not carry them (a hand-edited file). */
export function resolveProjector(models: ProjectorModelSpec[], p: Pick<PlacedProjector, 'modelId' | 'lensId'>): { model: ProjectorModelSpec; lens: ProjectorLensSpec } | null {
  const model = models.find((m) => m.id === p.modelId);
  const lens = model?.lenses.find((l) => l.id === p.lensId) ?? model?.lenses[0];
  return model && lens ? { model, lens } : null;
}

/** Why a typed model cannot be used, in words for the form; empty when it can. */
export function modelProblems(m: ProjectorModelSpec): string[] {
  const out: string[] = [];
  const good = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (!m.name?.trim()) out.push('Give the projector a name.');
  if (!Array.isArray(m.chip) || !m.chip.every((v) => good(v) && v >= 320 && v <= 16384)) out.push('Resolution must be between 320 and 16384 pixels.');
  if (!m.lenses?.length) out.push('Add at least one lens.');
  for (const l of m.lenses ?? []) {
    const n = l.name?.trim() || 'Lens';
    if (![...l.wide, ...l.tele].every(good) || !(l.wide[0] > 0.05) || l.tele[0] > 50) out.push(`${n}: the throw ratio must be between 0.05 and 50.`);
    else if (l.tele[0] < l.wide[0]) out.push(`${n}: the longest throw is shorter than the shortest.`);
    for (const r of [l.shiftV, l.shiftH]) if (!r.every(good) || r[0] > r[1] || r[0] < -2 || r[1] > 2) { out.push(`${n}: check the lens shift.`); break; }
  }
  return out;
}
