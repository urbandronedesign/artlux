// A ROOM OF SCREENS AND PROJECTORS, as arithmetic: does every part of every screen get light, how much, from how many machines,
// and does anything stand in the way (reportRig); which machine of the library can make a picture from a place (findSetups).
//
// Pure. The assistant's tools answer from it and scripts/plan-room.cjs builds rooms with it. It sees what is exactly known:
// flat screens (SceneItem kind 'plane') and the machines' own bodies. A mesh model is NOT seen, and the report says so.

import type { PlacedProjector, ProjectorLensSpec, ProjectorModelSpec, OutputEdge, Rig, RoomScreen, SceneItem } from './types.ts';
import { clampShift, resolveProjector, rotationOf, shiftLimits, throwLine, zoomFor } from './optics.ts';
import { beamOf, type Beam, type Lit, type V3 } from './light.ts';

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const axis = (m: number[], i: number): V3 => [m[i], m[3 + i], m[6 + i]];

interface Box { c: V3; x: V3; y: V3; z: V3; half: V3 }
/** Distance along a unit ray to a box, or null. */
function hitBox(b: Box, o: V3, d: V3): number | null {
  const r = sub(b.c, o); let near = 0, far = Infinity;
  for (const [i, a] of ([b.x, b.y, b.z] as const).entries()) {
    const e = dot(a, r), f = dot(a, d);
    if (Math.abs(f) < 1e-9) { if (Math.abs(e) > b.half[i]) return null; continue; }
    const t = [(e - b.half[i]) / f, (e + b.half[i]) / f].sort((p, q) => p - q);
    near = Math.max(near, t[0]); far = Math.min(far, t[1]);
    if (near > far) return null;
  }
  return near;
}
/** Two boxes apart along one of the 15 separating axes? `gap`: count them as touching when nearer than this. */
function apart(a: Box, b: Box, gap: number): boolean {
  const A = [a.x, a.y, a.z], B = [b.x, b.y, b.z], r = sub(b.c, a.c);
  const cross = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  for (const l of [...A, ...B, ...A.flatMap((p) => B.map((q) => cross(p, q)))]) {
    const n = Math.hypot(...l); if (n < 1e-6) continue;
    const reach = A.reduce((s, v, i) => s + a.half[i] * Math.abs(dot(v, l)), 0) + B.reduce((s, v, i) => s + b.half[i] * Math.abs(dot(v, l)), 0);
    if ((Math.abs(dot(r, l)) - reach) / n > gap) return true;
  }
  return false;
}

interface Screen { id: string; name: string; c: V3; x: V3; y: V3; n: V3; w: number; h: number }
const isMeshModel = (m: SceneItem): boolean => (m.kind ?? 'mesh') === 'mesh';
/** A scale of 0 would make a screen without a size. */
const modelScaleXYZ = (m: SceneItem): [number, number, number] => { const s = m.scale > 0 ? m.scale : 1; return m.scaleXYZ ? [m.scaleXYZ[0] || 1e-4, m.scaleXYZ[1] || 1e-4, m.scaleXYZ[2] || 1e-4] : [s, s, s]; };
function screenOf(m: SceneItem): Screen {
  const r = rotationOf(m.rotation), [sx, sy] = modelScaleXYZ(m);
  return { id: m.id, name: m.name ?? m.id, c: [m.position.x, m.position.y, m.position.z], x: axis(r, 0), y: axis(r, 1), n: axis(r, 2), w: (16 / 9) * sx, h: sy };
}
function hitScreen(s: Screen, o: V3, d: V3): number | null {
  const f = dot(s.n, d); if (Math.abs(f) < 1e-9) return null;
  const t = dot(s.n, sub(s.c, o)) / f; if (t <= 1e-6) return null;
  const p = sub([o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], s.c);
  return Math.abs(dot(p, s.x)) <= s.w / 2 + 1e-6 && Math.abs(dot(p, s.y)) <= s.h / 2 + 1e-6 ? t : null;
}

/** Body and lens barrel of a placed machine, as the 3D view draws them: built around the lens, rolled when it hangs. */
function bodyOf(model: ProjectorModelSpec, lens: ProjectorLensSpec, p: PlacedProjector): Box[] {
  const r = rotationOf(p.rotation), s = p.mount === 'ceiling' ? -1 : 1, x = axis(r, 0).map((v) => v * s) as V3, y = axis(r, 1).map((v) => v * s) as V3, z = axis(r, 2);
  const [w, h, d] = model.size ?? [0.5, 0.2, 0.5], [lx, ly] = model.lensAt ?? [0, h / 2], out = lens.out ?? 0.05, rad = Math.min(h * 0.32, 0.11);
  const at = (a: number, b: number, c: number): V3 => [0, 1, 2].map((i) => [p.position.x, p.position.y, p.position.z][i] + x[i] * a + y[i] * b + z[i] * c) as V3;
  return [{ c: at(-lx, h / 2 - ly, d / 2), x, y, z, half: [w / 2, h / 2, d / 2] }, { c: at(0, 0, -out / 2), x, y, z, half: [rad, rad, out / 2] }];
}

export interface MachineReport {
  id: string; name: string; model: string; lens: string; lumens: number | undefined;
  /** Metres, where the centre of the picture lands. */
  picture: [number, number]; throwDist: number;
  /** Share of the way to the limit of each shift, 0..1. */
  shiftUsed: [h: number, v: number];
  /** Screens that get its light, the most first. */
  lights: string[];
  /** Machines whose body stands in its light, and the share of the points of screens it loses there. */
  blockedBy: Array<{ name: string; share: number }>;
}
export interface ScreenReport {
  id: string; name: string; size: [number, number];
  /** Share of the screen that gets light. */
  covered: number;
  /** Two machines (ids) whose pictures lie on each other here, and the share of the screen where they do. */
  overlaps: Array<{ a: string; b: string; share: number }>;
  lux: { min: number; mean: number; max: number };
  /** The size of a pixel on it, its longer side, mm: the smallest and the largest. Even means nearly equal. */
  pixelMm: { min: number; max: number };
  /** How far a pixel is from a square, 1 = square: what a machine that looks at a slant does to a picture. */
  stretch: number;
  /** The most machines on one point. */
  layers: number;
  /** Upright screens: a person of 1.8 m this far from it, or farther, throws no shadow on it. Metres. */
  clearFrom: number | null;
}
export interface RigReport { machines: MachineReport[]; screens: ScreenReport[]; touching: Array<[string, string]>; /** Meshes that were not looked at. */ unseen: string[]; /** Their model is not in the project. */ unknown: string[] }

const PERSON = 1.8, CELL = 0.1;
/** A screen that gets less than this share of a machine's light only catches its edge: the spare around its real screen, which is masked. */
const EDGE = 0.05;
/** The longer and the shorter axis of one pixel of this beam on the plane through q, metres: how a small circle of the picture lands. */
function pixelOn(beam: Beam, chip: readonly [number, number], lit: Lit, q: V3, n: V3): [number, number] {
  const o = beam.from, top = dot(sub(q, o), n), land = (u: number, v: number): V3 => { const d = beam.ray(u, v), t = top / dot(d, n); return [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]; };
  const a = sub(land(lit.u + 1 / chip[0], lit.v), q), b = sub(land(lit.u, lit.v + 1 / chip[1]), q), e = dot(a, a), f = dot(a, b), g = dot(b, b), k = Math.hypot((e - g) / 2, f);
  return [Math.sqrt((e + g) / 2 + k), Math.sqrt(Math.max(1e-18, (e + g) / 2 - k))];
}
/** Nearer than this, two machines cannot be hung, cooled or reached. */
export const GAP = 0.1;

export function reportRig(models: SceneItem[], rig: Rig, outputs: OutputEdge[] = []): RigReport {
  const shown = models.filter((m) => m.visible !== false && !m.vpWorld), screens = shown.filter((m) => m.kind === 'plane').map(screenOf);
  const unknown: string[] = [], all = rig.projectors.filter((p) => p.visible).flatMap((p) => {
    const r = resolveProjector(rig.models, p); if (!r) { unknown.push(p.name); return []; }
    return [{ p, ...r, beam: beamOf(r.model, r.lens, p, outputs.find((o) => o.surfaceId === p.outputId)?.softEdge), body: bodyOf(r.model, r.lens, p), mine: new Set<string>(), on: new Map<string, number>(), lost: new Map<string, number>(), seen: 0 }];
  });
  for (const m of all) {   // which screens a machine is FOR, from a coarse look through its picture
    const hits = new Map<string, number>();
    for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) {
      const d = m.beam.ray((i + 0.5) / 24, (j + 0.5) / 24), [s] = screens.map((t) => [t, hitScreen(t, m.beam.from, d) ?? Infinity] as const).sort((a, b) => a[1] - b[1])[0] ?? [];
      if (s && hitScreen(s, m.beam.from, d) != null) hits.set(s.id, (hits.get(s.id) ?? 0) + 1);
    }
    for (const [id, n] of hits) if (n >= 576 * EDGE) m.mine.add(id);
  }
  const out: ScreenReport[] = screens.map((s) => {
    const nx = Math.min(200, Math.max(2, Math.round(s.w / CELL))), ny = Math.min(200, Math.max(2, Math.round(s.h / CELL))), lux: number[] = [], both = new Map<string, { a: string; b: string; n: number }>();
    let small = Infinity, pixel = 0, stretch = 1, layers = 0, clear = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      // From edge to edge, 1 mm inside: a dark line in a corner is what people see first.
      const a = (i / (nx - 1) - 0.5) * (s.w - 0.002), b = (j / (ny - 1) - 0.5) * (s.h - 0.002), q = [0, 1, 2].map((k) => s.c[k] + s.x[k] * a + s.y[k] * b) as V3;
      let sum = 0, n = 0; const here: string[] = [];
      for (const m of all) {
        if (!m.mine.has(s.id)) continue;
        const lit = m.beam.at(q, s.n); if (!lit) continue;
        const o = m.beam.from, d = sub(q, o).map((v) => v / lit.range) as V3;
        if (screens.some((t) => t !== s && (hitScreen(t, o, d) ?? Infinity) < lit.range - 1e-3)) continue;
        m.seen++;
        const wall = all.find((x) => x !== m && x.body.some((box) => (hitBox(box, o, d) ?? Infinity) < lit.range - 1e-3));
        if (wall) { m.lost.set(wall.p.name, (m.lost.get(wall.p.name) ?? 0) + 1); continue; }
        m.on.set(s.name, (m.on.get(s.name) ?? 0) + 1);
        for (const a of here) { const k = `${a} ${m.p.id}`, e = both.get(k) ?? { a, b: m.p.id, n: 0 }; e.n++; both.set(k, e); }
        here.push(m.p.id); sum += lit.lux; n++;
        if (lit.lux > 0) { const [long, short] = pixelOn(m.beam, m.model.chip, lit, q, s.n); small = Math.min(small, long); pixel = Math.max(pixel, long); stretch = Math.max(stretch, long / short); }
        if (o[1] > PERSON && q[1] < PERSON && Math.abs(s.n[1]) < 0.3) clear = Math.max(clear, Math.abs(dot(s.n, d)) * lit.range * (PERSON - q[1]) / (o[1] - q[1]));
      }
      lux.push(sum); layers = Math.max(layers, n);
    }
    return {
      id: s.id, name: s.name, size: [s.w, s.h], covered: lux.filter((v) => v > 0).length / lux.length, overlaps: [...both.values()].map(({ a, b, n }) => ({ a, b, share: n / lux.length })).filter((o) => o.share > 0.005).sort((x, y) => y.share - x.share), pixelMm: { min: pixel ? small * 1000 : 0, max: pixel * 1000 }, stretch, layers,
      lux: { min: lux.reduce((a, b) => Math.min(a, b), Infinity), mean: lux.reduce((a, b) => a + b, 0) / lux.length, max: lux.reduce((a, b) => Math.max(a, b), 0) }, clearFrom: Math.abs(s.n[1]) < 0.3 && clear > 0 ? clear : null,
    };
  });
  const touching: Array<[string, string]> = [];
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (a.body.some((x) => b.body.some((y) => !apart(x, y, GAP)))) touching.push([a.p.name, b.p.name]); }));
  return {
    screens: out, touching, unknown, unseen: shown.filter(isMeshModel).map((m) => m.name ?? m.id),
    machines: all.map(({ p, model, lens, on, lost, seen }) => {
      const t = throwLine(lens, p.zoom), w = (p.throwDist - t.b) / t.a, lim = shiftLimits(lens, p.mount), used = (v: number, [lo, hi]: [number, number]) => (Math.abs(v) < 1e-6 ? 0 : v > 0 ? (hi > 0 ? v / hi : 2) : lo < 0 ? v / lo : 2);
      return {
        id: p.id, name: p.name, model: `${model.maker} ${model.name}`, lens: lens.name, lumens: model.lumens, picture: [w, (w * model.chip[1]) / model.chip[0]], throwDist: p.throwDist, shiftUsed: [used(p.shift[0], lim.h), used(p.shift[1], lim.v)],
        lights: [...on].sort((a, b) => b[1] - a[1]).map(([n]) => n), blockedBy: [...lost].map(([name, n]) => ({ name, share: n / Math.max(1, seen) })).filter((x) => x.share > 0.0005),
      };
    }),
  };
}

// ── which machine ────────────────────────────────────────────────────────────────────────────────────

export interface Wish {
  /** The screen, metres. */
  width: number; height: number;
  /** From the FRONT of the machine to the screen, metres. */
  nearest: number; farthest: number;
  /** The lens above (+) or below (−) the middle of the screen, metres. 0: straight on, as over a floor. */
  lensAbove?: number;
  /** How much more than the screen the pictures cover on each side, metres: room to align. */
  spare?: number;
  /** The least overlap of neighbours, share of one picture. */
  overlap?: number;
  minLux?: number; maxPixelMm?: number; maxMachines?: number;
  /** In a corner: no picture higher than the screen, because the rest would fall on the floor. */
  tight?: boolean;
}
export interface Setup {
  model: ProjectorModelSpec; lens: ProjectorLensSpec; cols: number; rows: number;
  /** One picture, metres, and how much of it neighbours share. */
  picture: [number, number]; overlap: [number, number];
  distance: number; zoom: number; shiftV: number;
  /** One machine alone, straight on, on a white picture. */
  lux: number; pixelMm: number;
}

/** Every machine and lens that can do it, fewest machines first, then the least lumens that are enough. Nearest place, so the shortest shadows. */
export function findSetups(models: readonly ProjectorModelSpec[], w: Wish): Setup[] {
  const spare = w.spare ?? 0.03, least = w.overlap ?? 0.12, W = w.width + 2 * spare, H = w.height + 2 * spare, out: Setup[] = [];
  const most = w.maxMachines ?? 8;
  for (const model of models) for (const lens of model.lenses) {
    const shape = model.chip[0] / model.chip[1], lim = shiftLimits(lens, 'ceiling'), table = shiftLimits(lens, 'table');
    const done: Array<[number, number]> = [];
    for (let cols = 1; cols <= most; cols++) for (let rows = 1; cols * rows <= most; rows++) {
      if (done.some(([c, r]) => cols >= c && rows >= r)) continue;   // fewer of the same do it already
      const need = Math.max(W / (cols - (cols - 1) * least), (H / (rows - (rows - 1) * least)) * shape);
      if (w.tight && (rows > 1 || need / shape > H * 1.03)) continue;
      // A little larger is allowed when the lens cannot come near enough for the smallest picture.
      for (const size of w.tight ? [1, 1.03] : [1, 1.05, 1.1, 1.2]) {
        const pw = need * size, ph = pw / shape, lo = lens.wide[0] * pw + lens.wide[1], hi = lens.tele[0] * pw + lens.tele[1];
        const distance = Math.max(lo, w.nearest); if (distance > Math.min(hi, w.farthest)) continue;
        const zoom = zoomFor(lens, distance, pw); if (zoom == null) continue;
        const shiftV = rows === 1 ? 0 - (w.lensAbove ?? 0) / ph : 0;
        if (rows > 1 && w.lensAbove) continue;   // one height cannot serve two rows
        if (!(shiftV >= lim.v[0] * 0.98 && shiftV <= lim.v[1] * 0.98) && !(shiftV >= table.v[0] * 0.98 && shiftV <= table.v[1] * 0.98)) continue;
        const lux = (model.lumens ?? 0) / (pw * ph), pixelMm = (pw / model.chip[0]) * 1000;
        if (lux < (w.minLux ?? 0) || pixelMm > (w.maxPixelMm ?? Infinity)) continue;
        out.push({ model, lens, cols, rows, picture: [pw, ph], overlap: [cols > 1 ? (cols - W / pw) / (cols - 1) : 0, rows > 1 ? (rows - H / ph) / (rows - 1) : 0], distance, zoom, shiftV, lux, pixelMm });
        done.push([cols, rows]);
        break;
      }
    }
  }
  return out.sort((a, b) => a.cols * a.rows - b.cols * b.rows || (a.model.lumens ?? 0) - (b.model.lumens ?? 0) || a.distance - b.distance);
}

// ── a room ───────────────────────────────────────────────────────────────────────────────────────────

export interface Room { width: number; depth: number; height: number; /** Picture on the floor too. */ floor?: boolean }
/** One screen of the room and the grid of machines on it. `yaw`: which way they look; null: down. */
interface Side { key: string; name: string; yaw: number | null; w: number; h: number; away: number }
export interface Tile { id: string; name: string; side: string; /** Its part of the side's picture, 0..1 from the left and top. */ rect: Rect; edge: { left: number; right: number; top: number; bottom: number } }
export interface Rect { x: number; y: number; w: number; h: number }
/** The picture of one side with the spare around it, metres, and its place in the film. */
export interface SidePicture { side: string; name: string; w: number; h: number; screen: [number, number]; cols: number; rows: number; overlap: [number, number]; map: Rect }
export interface RoomPlan {
  models: RoomScreen[]; projectors: PlacedProjector[]; machines: ProjectorModelSpec[]; tiles: Tile[]; pictures: SidePicture[];
  /** The film: the room unfolded, every side at ONE scale, so nothing is stretched and a metre is a metre everywhere. Metres. */
  film: [number, number];
  /** Free height the hung machines need, metres above the floor. */
  ceiling: number;
}
const turned = (yaw: number, x: number, z: number): [number, number] => { const c = Math.cos(yaw * Math.PI / 180), s = Math.sin(yaw * Math.PI / 180); return [c * x + s * z, -s * x + c * z]; };
const mm = (v: number): number => Math.round(v * 1000) / 1000 + 0;
/** How many of one picture, side by side, reach over `need` with at least the overlap. */
const tiles = (need: number, one: number, least: number): number => { let n = 1; while (one * (n - (n - 1) * least) < need - 1e-6) n++; return n; };
/** Grids of the sides with ONE setting for all: the same machine, lens, zoom and distance. */
export const gridFor = (s: Setup, w: number, h: number, spare = 0.03, least = 0.12): [number, number] => [tiles(w + 2 * spare, s.picture[0], least), tiles(h + 2 * spare, s.picture[1], least)];

/** What can light the whole room with one setting, fewest machines first. The two rows over the middle hang back to back, each on its
 *  own half with room for its cables; the machines over the floor look down from just as far as the others look out. */
export function findRoomSetups(models: readonly ProjectorModelSpec[], room: Room, lensHeight: number, wish: Pick<Wish, 'minLux' | 'maxPixelMm'> = {}): Array<{ setup: Setup; total: number }> {
  const side = Math.min(room.width, room.depth), count = (s: Setup, w: number, h: number) => gridFor(s, w, h).reduce((a, b) => a * b, 1);
  return findSetups(models, { width: side, height: room.height, nearest: room.floor === false ? 1 : lensHeight, farthest: side / 2 - 0.65, lensAbove: lensHeight - room.height / 2, maxMachines: 4, tight: true, ...wish })
    .map((setup) => ({ setup, total: 2 * count(setup, room.width, room.height) + 2 * count(setup, room.depth, room.height) + (room.floor === false ? 0 : count(setup, room.width, room.depth)) }))
    .sort((a, b) => a.total - b.total || (a.setup.model.lumens ?? 0) - (b.setup.model.lumens ?? 0));
}

/** Four walls with machines hung over the middle of the room, each row facing its own wall, and the floor from straight above.
 *  EVERY machine has the setting `s` and looks square at its surface: the pixel is the same size on all of them, and no picture is
 *  a trapezium. Height comes from lens shift, which moves a picture without bending it, never from a tilt. */
export function planRoom(room: Room, s: Setup, lensHeight: number, spare = 0.03): RoomPlan {
  const sides: Side[] = [
    { key: 'north', name: 'North', yaw: 0, w: room.width, h: room.height, away: room.depth / 2 },
    { key: 'east', name: 'East', yaw: -90, w: room.depth, h: room.height, away: room.width / 2 },
    { key: 'south', name: 'South', yaw: 180, w: room.width, h: room.height, away: room.depth / 2 },
    { key: 'west', name: 'West', yaw: 90, w: room.depth, h: room.height, away: room.width / 2 },
    ...(room.floor !== false ? [{ key: 'floor', name: 'Floor', yaw: null, w: room.width, h: room.depth, away: 0 } as Side] : []),
  ];
  const { model, lens, picture: [pw, ph], distance } = s, zoom = Math.round(s.zoom * 1e6) / 1e6;
  const plan: RoomPlan = { models: [], projectors: [], machines: [model], tiles: [], pictures: [], film: [0, 0], ceiling: 0 };
  for (const side of sides) {
    const [cols, rows] = gridFor(s, side.w, side.h, spare), tw = side.w + 2 * spare, th = side.h + 2 * spare, down = side.yaw == null;
    const [mx, mz] = down ? [0, 0] : turned(side.yaw!, 0, -side.away);
    plan.models.push({
      id: `scr_${side.key}`, name: down ? side.name : `${side.name} wall`, kind: 'plane', path: '', position: { x: mm(mx), y: down ? 0 : side.h / 2, z: mm(mz) },
      rotation: { x: down ? -90 : 0, y: side.yaw ?? 0, z: 0 }, scale: 1, scaleXYZ: [side.w / (16 / 9), side.h, 1], visible: true,
    });
    const ov: [number, number] = [cols > 1 ? (cols * pw - tw) / ((cols - 1) * pw) : 0, rows > 1 ? (rows * ph - th) / ((rows - 1) * ph) : 0];
    const fw = cols > 1 ? tw : pw, fh = rows > 1 ? th : ph;
    plan.pictures.push({ side: side.key, name: side.name, w: fw, h: fh, screen: [side.w, side.h], cols, rows, overlap: ov, map: { x: 0, y: 0, w: 1, h: 1 } });
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const id = `${side.key}_${rows > 1 ? `${r + 1}_` : ''}${c + 1}`, name = `${side.name} ${rows > 1 ? `${r + 1}-` : ''}${c + 1}`;
      const along = -fw / 2 + pw / 2 + c * pw * (1 - ov[0]), up = fh / 2 - ph / 2 - r * ph * (1 - ov[1]);
      const [x, z] = down ? [along, -up] : turned(side.yaw!, along, -side.away + distance);
      plan.projectors.push({
        id: `prj_${id}`, name, modelId: model.id, lensId: lens.id, outputId: `srf_${id}`, mount: 'ceiling', visible: true, zoom, throwDist: mm(distance),
        position: { x: mm(x), y: mm(down ? distance : lensHeight), z: mm(z) }, rotation: { x: down ? -90 : 0, y: side.yaw ?? 0, z: 0 },
        shift: [0, down ? 0 : Math.round(((side.h / 2 + up - lensHeight) / ph) * 1e5) / 1e5],
      });
      plan.tiles.push({
        id: `srf_${id}`, name, side: side.key, rect: { x: (along - pw / 2) / fw + 0.5, y: 0.5 - (up + ph / 2) / fh, w: pw / fw, h: ph / fh },
        edge: { left: c ? ov[0] : 0, right: c < cols - 1 ? ov[0] : 0, top: r ? ov[1] : 0, bottom: r < rows - 1 ? ov[1] : 0 },
      });
    }
  }
  // The film: the floor, and beside it the walls two by two.
  const pic = (k: string) => plan.pictures.find((f) => f.side === k)!, fl = plan.pictures.find((f) => f.side === 'floor'), x0 = fl ? fl.w : 0;
  const put = (k: string, x: number, y: number) => { const f = pic(k); f.map = { x, y, w: f.w, h: f.h }; };
  if (fl) put('floor', 0, 0);
  const col = Math.max(pic('north').w, pic('south').w), row = Math.max(pic('north').h, pic('east').h);
  put('north', x0, 0); put('east', x0 + col, 0); put('south', x0, row); put('west', x0 + col, row);
  plan.film = [Math.max(...plan.pictures.map((f) => f.map.x + f.map.w)), Math.max(...plan.pictures.map((f) => f.map.y + f.map.h))];
  for (const f of plan.pictures) f.map = { x: f.map.x / plan.film[0], y: f.map.y / plan.film[1], w: f.map.w / plan.film[0], h: f.map.h / plan.film[1] };

  // A machine over the floor that hangs inside one of a wall slides out along its row, and its lens shifts the picture back.
  const boxes = (p: PlacedProjector) => bodyOf(model, lens, p);
  const clash = (p: PlacedProjector) => plan.projectors.some((o) => o !== p && boxes(p).some((a) => boxes(o).some((b) => !apart(a, b, GAP * 1.5))));
  for (const p of plan.projectors.filter((o) => o.rotation.x === -90)) {
    const home = p.position.x, out = home < 0 ? -1 : 1;
    for (let step = 1; step <= 30 && clash(p); step++) {
      const shift: [number, number] = [Math.round((-out * 0.1 * step / pw) * 1e5) / 1e5, 0];
      if (Math.abs(clampShift(lens, p.mount, shift)[0] - shift[0]) > 1e-9) break;   // the lens cannot follow: reportRig tells of the clash
      p.position = { ...p.position, x: mm(home + out * 0.1 * step) }; p.shift = shift;
    }
  }
  plan.ceiling = Math.max(...plan.projectors.flatMap((p) => boxes(p).map((b) => b.c[1] + Math.abs(b.x[1]) * b.half[0] + Math.abs(b.y[1]) * b.half[1] + Math.abs(b.z[1]) * b.half[2])));
  return plan;
}
/** The part of the film that a tile plays. */
export const filmRect = (plan: RoomPlan, t: Tile): Rect => { const m = plan.pictures.find((f) => f.side === t.side)!.map; return { x: m.x + t.rect.x * m.w, y: m.y + t.rect.y * m.h, w: t.rect.w * m.w, h: t.rect.h * m.h }; };

/** What is wrong with a planned room, in words; none: it can be built. */
export function planFaults(plan: RoomPlan, rep: RigReport): string[] {
  const px = rep.screens.map((s) => s.pixelMm), uneven = Math.max(...px.map((v) => v.max)) / Math.min(...px.map((v) => v.min));
  return [
    ...rep.touching.map(([a, b]) => `"${a}" and "${b}" are too near each other`),
    ...rep.machines.flatMap((m) => m.blockedBy.map((b) => `"${b.name}" stands in the light of "${m.name}"`)),
    ...rep.machines.filter((m) => Math.max(...m.shiftUsed) > 1.001).map((m) => `"${m.name}" needs more shift than its lens has`),
    ...rep.screens.filter((s) => s.covered < 0.999).map((s) => `"${s.name}" is not lit everywhere`),
    ...rep.screens.filter((s) => s.stretch > 1.02).map((s) => `the picture on "${s.name}" is distorted`),
    ...(uneven > 1.05 ? [`the pixels are uneven, 1 to ${uneven.toFixed(2)}`] : []),
  ];
}
export interface RoomResult { setup: Setup; total: number; plan: RoomPlan; report: RigReport; faults: string[] }
/** Places the candidates in turn and takes the first that can be built; without one, the one with the fewest faults. Null: no candidate. */
export function bestRoom(models: readonly ProjectorModelSpec[], room: Room, lensHeight: number, wish: Pick<Wish, 'minLux' | 'maxPixelMm'> = {}): (RoomResult & { others: Array<{ setup: Setup; total: number }> }) | null {
  const others = findRoomSetups(models, room, lensHeight, wish); let best: RoomResult | null = null;
  for (const { setup, total } of others.slice(0, 12)) {
    const plan = planRoom(room, setup, lensHeight), report = reportRig(plan.models, { projectors: plan.projectors, models: plan.machines }, plan.tiles.map((t) => ({ surfaceId: t.id, softEdge: t.edge })));
    const faults = planFaults(plan, report);
    if (!best || faults.length < best.faults.length) best = { setup, total, plan, report, faults };
    if (!faults.length) break;
  }
  return best && { ...best, others };
}

// ── from where the machines stand, back to the picture each one shows ──
/** One machine's part of the picture on a screen. */
export interface PicturePart { projector: string; /** Of the picture of all machines on this screen together, 0..1 from its left and top. */ rect: Rect; edge: { left: number; right: number; top: number; bottom: number } }
export interface ScreenPicture { screen: string; name: string; /** Metres: all its pictures together. */ size: [number, number]; parts: PicturePart[] }
/** Which machines light which screen, which part of one common picture each must show, and how wide each soft edge is.
 *  `alone`: a machine that looks at a slant, from behind, or past every flat screen. Its picture is no upright rectangle there, so nothing can be cut for it. */
export function pictureLayout(models: SceneItem[], rig: Rig): { screens: ScreenPicture[]; alone: string[] } {
  const screens = models.filter((m) => m.visible !== false && !m.vpWorld && m.kind === 'plane').map(screenOf), alone: string[] = [];
  const at = new Map<string, Array<{ id: string; l: number; r: number; t: number; b: number }>>();
  for (const p of rig.projectors.filter((q) => q.visible)) {
    const r = resolveProjector(rig.models, p), beam = r && beamOf(r.model, r.lens, p), hits = new Map<Screen, number>();
    if (beam) for (let i = 0; i < 100; i++) {
      const d = beam.ray(((i % 10) + 0.5) / 10, (Math.floor(i / 10) + 0.5) / 10);
      const first = screens.map((s) => ({ s, t: hitScreen(s, beam.from, d) ?? Infinity })).sort((a, b) => a.t - b.t)[0];
      if (first && first.t < Infinity) hits.set(first.s, (hits.get(first.s) ?? 0) + 1);
    }
    const s = [...hits].sort((a, b) => b[1] - a[1])[0]?.[0];
    const land = (u: number, v: number): [number, number] | null => {
      const d = beam!.ray(u, v), f = dot(s!.n, d), t = dot(s!.n, sub(s!.c, beam!.from)) / f; if (!(t > 0) || !Number.isFinite(t)) return null;
      const q = sub([beam!.from[0] + d[0] * t, beam!.from[1] + d[1] * t, beam!.from[2] + d[2] * t], s!.c); return [dot(q, s!.x), dot(q, s!.y)];
    };
    const c = s ? [land(0, 0), land(1, 0), land(1, 1), land(0, 1)] : [null];
    if (c.some((q) => !q)) { alone.push(p.id); continue; }
    const [a, b, e, f] = c as Array<[number, number]>, w = (b[0] + e[0] - a[0] - f[0]) / 2, h = (a[1] + b[1] - e[1] - f[1]) / 2, off = Math.max(...[b[0] - e[0], a[0] - f[0], a[1] - b[1], f[1] - e[1]].map(Math.abs));
    if (w <= 0 || h <= 0 || off > 0.02 * Math.min(w, h)) { alone.push(p.id); continue; }
    at.set(s!.id, [...(at.get(s!.id) ?? []), { id: p.id, l: (a[0] + f[0]) / 2, r: (b[0] + e[0]) / 2, t: (a[1] + b[1]) / 2, b: (e[1] + f[1]) / 2 }]);
  }
  return { alone, screens: screens.filter((s) => at.has(s.id)).map((s) => {
    const all = at.get(s.id)!, l = Math.min(...all.map((q) => q.l)), r = Math.max(...all.map((q) => q.r)), t = Math.max(...all.map((q) => q.t)), b = Math.min(...all.map((q) => q.b));
    return { screen: s.id, name: s.name, size: [r - l, t - b] as [number, number], parts: all.map((q) => {
      const w = q.r - q.l, h = q.t - q.b, edge = { left: 0, right: 0, top: 0, bottom: 0 };
      for (const o of all) {
        if (o === q) continue;
        const x = Math.min(q.r, o.r) - Math.max(q.l, o.l), y = Math.min(q.t, o.t) - Math.max(q.b, o.b), dx = o.l + o.r - q.l - q.r, dy = o.t + o.b - q.t - q.b;
        if (x <= 0 || y <= 0) continue;
        // A neighbour shares most of one side. Who shares most of BOTH stands on the same picture to make it brighter: no edge between them.
        if (y > h / 2 && x < w * 0.6) { const k = dx < 0 ? 'left' : 'right'; edge[k] = Math.max(edge[k], x / w); }
        else if (x > w / 2 && y < h * 0.6) { const k = dy > 0 ? 'top' : 'bottom'; edge[k] = Math.max(edge[k], y / h); }
      }
      return { projector: q.id, rect: { x: (q.l - l) / (r - l), y: (t - q.t) / (t - b), w: w / (r - l), h: h / (t - b) }, edge };
    }) };
  }) };
}
/** The part of a picture with this width : height that fills `size` without being stretched; the rest is left out, evenly on both sides. */
export function coverOf(aspect: number, size: readonly [number, number]): Rect {
  const want = size[0] / size[1];
  return aspect > want ? { x: (1 - want / aspect) / 2, y: 0, w: want / aspect, h: 1 } : { x: 0, y: (1 - aspect / want) / 2, w: 1, h: aspect / want };
}
export const within = (o: Rect, r: Rect): Rect => ({ x: o.x + r.x * o.w, y: o.y + r.y * o.h, w: r.w * o.w, h: r.h * o.h });

/** Distance along a ray to the nearest flat screen. What services/venueRay.ts answers from the 3D view, for a screen that is not drawn yet. */
export const screenRay = (models: SceneItem[]) => {
  const screens = models.filter((m) => m.visible !== false && !m.vpWorld && m.kind === 'plane').map(screenOf);
  return (o: V3, d: V3): number | null => { const t = Math.min(Infinity, ...screens.map((s) => hitScreen(s, o, d) ?? Infinity)); return t < Infinity ? t : null; };
};
/** A machine that looks square at a flat screen with its picture on the middle of it. `up`: the lens above (+) the middle, metres along the
 *  screen; lens shift brings the picture back, never a tilt. `along`: the picture that far to the right of the middle. */
export function faceScreen(m: SceneItem, distance: number, picture: [number, number], up = 0, along = 0, pictureUp = 0): Pick<PlacedProjector, 'position' | 'rotation' | 'shift'> {
  const s = screenOf(m), at = [0, 1, 2].map((i) => mm(s.c[i] + s.n[i] * distance + s.x[i] * along + s.y[i] * up));
  return { position: { x: at[0], y: at[1], z: at[2] }, rotation: { ...m.rotation }, shift: [0, Math.round(((pictureUp - up) / picture[1]) * 1e5) / 1e5 + 0] };
}
export const screenSize = (m: SceneItem): [number, number] => { const s = screenOf(m); return [s.w, s.h]; };
/** A grid of one setting that fills a flat screen. */
export function fillScreen(m: SceneItem, s: Setup, up = 0): Array<Pick<PlacedProjector, 'position' | 'rotation' | 'shift' | 'zoom' | 'throwDist' | 'mount'>> {
  const [w, h] = screenSize(m), [cols, rows] = gridFor(s, w, h), [pw, ph] = s.picture, step = (n: number, need: number, one: number) => (n > 1 ? (need + 0.06 - one) / (n - 1) : 0), dx = step(cols, w, pw), dy = step(rows, h, ph);
  return Array.from({ length: rows * cols }, (_, i) => {
    const c = i % cols, r = Math.floor(i / cols), along = (c - (cols - 1) / 2) * dx, pictureUp = ((rows - 1) / 2 - r) * dy, place = faceScreen(m, s.distance, s.picture, rows > 1 ? pictureUp : up, along, pictureUp);
    const hangs = Math.abs(clampShift(s.lens, 'ceiling', place.shift)[1] - place.shift[1]) < 1e-6;
    return { ...place, zoom: s.zoom, throwDist: mm(s.distance), mount: hangs ? 'ceiling' as const : 'table' as const };
  });
}
