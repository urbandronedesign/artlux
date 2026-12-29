// The live pictures of what a node gives, before it goes to any screen (plans/artlux-interactive/draw.md §4). Here is what the app must give for them, and what can be known without a window. Pure.
import { AS_SCREEN, DRAW, libraryPins, makesPicture, RENDERER_3D, SHADER, SHADER_MATERIAL, THREE_CODE } from '@artlux/ix-contracts';
import type { Edit, GraphNode, Id, PinKind, PinsOf, Project, RunId, Transform, Value } from '@artlux/ix-contracts';
import { HEAD, freePlace, layout, NODE_W, ROW } from './geometry.ts';
import { freshId, graphAt, own } from './model.ts';

/** One output of one node that plays: a picture as it is; an entity, a material, a layer or a paint drawn alone. The app looks up what it gives now, in each image. */
export interface LookOf { run: RunId; node: Id; pin: string }
/** How large, in pixels of the canvas, and how often in a second. `fps` 0: nobody sees it now, nothing need be drawn; what was drawn may stay. */
export interface LookSize { width: number; height: number; fps: number }
/** One picture that is being looked at. */
export interface Look { size(s: LookSize): void; /** Nobody looks any more. The canvas may be gone already. */ close(): void }
/** As the inputs of an OrbitCamera, in their units: turns, units, degrees. The eye is at target + distance · (sin yaw · cos pitch, sin pitch, cos yaw · cos pitch). */
export interface Orbit { yaw: number; pitch: number; distance: number; target: [number, number, number]; angle: number }
/** The author's own view of a 3D Renderer. Without `camera` the one of the patch stays. */
export interface LookView { camera?: { /** Where the camera stands and looks: its own matrix in the world. */ matrix: Transform; angle: number; orbit: Orbit }; /** Axis and grid. */ helpers: boolean }
export interface LookStats { /** Images of this picture in the last second. */ fps: number; /** For one image, in ms. */ ms: number; copies?: number; triangles?: number; calls?: number; /** On the graphics card for the whole table, not for this picture alone. */ bytes?: number; /** A 3D picture that is drawn smaller now: how much of each side (0.7). Or why it stays full, where a smaller one would help. Absent: full. */ drawn?: number | string }
export interface Hold { move(at: { x: number; y: number }): void; up(at: { x: number; y: number } | null): void }
export interface LooksSide {
  /** Draws into this canvas until it is closed. The side sets its `width` and `height` itself, when it draws, so nothing flashes; it fills all of it, without bars. */
  look(of: LookOf, canvas: HTMLCanvasElement, size: LookSize): Look;
  /** `run/node`. Null: as the patch says. Only for who looks here, never for a picture that goes to an output. */
  view(key: string, view: LookView | null): void;
  stats(key: string): LookStats | null;
  /** A short click in a picture that is open beside the canvas or in a window. `x`, `y`: 0..1 of the picture, from its top left corner, whatever its bars, its pan and its zoom. Press and let go at once. Never asked while a 3D picture is seen from the author's own place. Absent: a click does nothing. */
  tap?(of: LookOf, at: { x: number; y: number }): void;
  /** A press in a flat picture that lasts: a finger that may pull something. `at` as in `tap`, but beside the picture it goes below 0 and over 1. Null: nothing in this picture can be touched, and the hand moves the picture. `up(null)`: the finger was lost. `finger`: another number for each one that is down at once. */
  hold?(of: LookOf, at: { x: number; y: number }, finger: number): Hold | null;
}

export const PREVIEW = 'artlux/preview@1';
/** Kinds that can be drawn alone when one points at their wire. */
export const DRAWN_ALONE: ReadonlySet<PinKind> = new Set<PinKind>(['picture', 'entity', 'points', 'material', 'layer', 'paint', 'sdf', 'land']);
/** Its code is written on a page, never in Details. */
export const hasCode = (use: string): boolean => use === THREE_CODE || use === SHADER || use === SHADER_MATERIAL;

/** Does this node have a live picture? `open`: shown at first. A filter would only repeat what stands beside it. */
export function lookOf(n: Pick<GraphNode, 'use' | 'set'>): { pin: string; ratio: number; open: boolean } | null {
  // A shape that melts is known by what came out of it so far: each node can show it, when somebody opens it.
  if (DRAW[n.use]?.out[0]?.kind === 'sdf') return { pin: 'SDF', ratio: 1, open: false };
  if (n.use === THREE_CODE ? n.set?.Space === 'Table' : n.use !== PREVIEW && !makesPicture(n.use)) return null;
  const asScreen = n.set?.Size === AS_SCREEN; // Which one, only the running picture knows: until then the usual shape.
  const side = (v: unknown, or: number) => (typeof v === 'number' && v > 0 ? v : or), d = DRAW[n.use];
  return { pin: 'Picture', ratio: asScreen ? 16 / 9 : side(n.set?.Width, 1920) / side(n.set?.Height, 1080), open: !d || d.group === 'Renderer' || d.group === 'Yours' };
}
/** Its height on a node: true to its shape, but a tower would hide the canvas. */
export const lookHeight = (ratio: number): number => Math.round(Math.min(NODE_W * 1.2, Math.max(40, (NODE_W - 2) / ratio)));
/** What the value itself says of its shape. */
export const ratioNow = (v: Value | undefined): number | undefined => (v && typeof v === 'object' && 'kind' in v && v.kind === 'scene' && v.width && v.height ? v.width / v.height : undefined);
export const sizeText = (v: Value | undefined): string => (v && typeof v === 'object' && 'kind' in v && v.kind === 'scene' && v.width && v.height ? `${v.width} × ${v.height}` : '');

// ── a tap ──
/** Less than this, in pixels and in ms, is a tap; more is a hand that moves the picture. */
export const TAP = { far: 5, ms: 300 };
/** The same, also beside it: for a finger that is down already. */
export const placeIn = (drawn: { left: number; top: number; width: number; height: number }, x: number, y: number): { x: number; y: number } => ({ x: (x - drawn.left) / drawn.width, y: (y - drawn.top) / drawn.height });
/** Where in the picture: 0..1 from its top left corner. `drawn`: the picture as it stands on the screen now, moved and zoomed. Null: beside it. */
export function spotIn(drawn: { left: number; top: number; width: number; height: number }, x: number, y: number): { x: number; y: number } | null {
  const at = placeIn(drawn, x, y);
  return drawn.width > 0 && drawn.height > 0 && at.x >= 0 && at.x <= 1 && at.y >= 0 && at.y <= 1 ? at : null;
}

// ── the mouse in a 3D picture ──
export const START_VIEW: Orbit = { yaw: -0.07, pitch: 0.05, distance: 1200, target: [0, 0, 0], angle: 45 };
const TURN = 2 * Math.PI, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Right, up and back of the camera. */
function axes({ yaw, pitch }: Orbit) {
  const [sy, cy, sp, cp] = [Math.sin(yaw * TURN), Math.cos(yaw * TURN), Math.sin(pitch * TURN), Math.cos(pitch * TURN)];
  return { x: [cy, 0, -sy], y: [-sy * sp, cp, -cy * sp], z: [sy * cp, sp, cy * cp] } as const;
}
export const eyeOf = (o: Orbit): [number, number, number] => { const { z } = axes(o); return [0, 1, 2].map(i => o.target[i]! + z[i]! * o.distance) as [number, number, number]; };
export function matrixOf(o: Orbit): Transform { const { x, y, z } = axes(o), e = eyeOf(o); return { kind: 'transform', m: [...x, 0, ...y, 0, ...z, 0, ...e, 1] }; }
/** Pixels of the hand; `high`: the height of the picture on the screen. The thing goes with the hand. */
export const turnedBy = (o: Orbit, dx: number, dy: number, high: number): Orbit => ({ ...o, yaw: o.yaw - (dx / high) * 0.5, pitch: clamp(o.pitch + (dy / high) * 0.5, -0.249, 0.249) });
export function movedBy(o: Orbit, dx: number, dy: number, high: number): Orbit {
  const k = (2 * o.distance * Math.tan((o.angle / 360) * Math.PI)) / high, { x, y } = axes(o);
  return { ...o, target: o.target.map((v, i) => v - x[i]! * dx * k + y[i]! * dy * k) as Orbit['target'] };
}
export const nearer = (o: Orbit, wheel: number): Orbit => ({ ...o, distance: clamp(o.distance * Math.exp(wheel * 0.0012), 1, 1e6) });
/** From where a camera of the patch stands, so that the first touch does not jump. */
export function orbitFrom(use: string, v: Record<string, Value | undefined>, ratio = 16 / 9): Orbit {
  const n = (name: string, or: number) => { const x = v[name]; return typeof x === 'number' && Number.isFinite(x) ? x : or; }, target: Orbit['target'] = [n('Target X', 0), n('Target Y', 0), n('Target Z', 0)], angle = n('Angle', 45);
  if (use === ORBIT) return { yaw: n('Yaw', 0), pitch: clamp(n('Pitch', 0.05), -0.249, 0.249), distance: Math.max(1, n('Distance', 1200)), target, angle };
  const from = (to: Orbit['target']): Orbit => { const d = [n('X', 0) - to[0], n('Y', 300) - to[1], n('Z', 1200) - to[2]] as const, distance = Math.max(1, Math.hypot(...d)); return { yaw: Math.atan2(d[0], d[2]) / TURN, pitch: clamp(Math.asin(clamp(d[1] / distance, -1, 1)) / TURN, -0.249, 0.249), distance, target: to, angle }; };
  const o = from(target), sx = clamp(n('Shift X', 0), -2, 2), sy = clamp(n('Shift Y', 0), -2, 2); if (!sx && !sy) return o;
  // An orbit has no shift: it turns to what the middle of the shifted picture shows.
  const { x, y } = axes(o), high = 2 * o.distance * Math.tan((angle / 360) * Math.PI);
  return from(target.map((t, i) => t + x[i]! * sx * high * ratio + y[i]! * sy * high) as Orbit['target']);
}
export const ORBIT = 'artlux/orbit-camera@1', CAMERA = 'artlux/camera@1';

const short = (v: number, digits: number) => +v.toFixed(digits);
/** *Keep this view*: an OrbitCamera on the wire Camera. One that stands there already for this picture alone, with its own numbers, gets the new ones. */
export function keepView(p: Project, path: string, node: Id, o: Orbit, pins: PinsOf = libraryPins): { edits: Edit[]; id: Id } | null {
  const g = graphAt(p, path), n = own(g?.nodes, node);
  if (!g || n?.use !== RENDERER_3D) return null;
  const values: [string, number, number?][] = [['Yaw', short(o.yaw, 4)], ['Pitch', short(o.pitch, 4)], ['Distance', short(o.distance, 1)], ['Target X', short(o.target[0], 1), 0], ['Target Y', short(o.target[1], 1), 0], ['Target Z', short(o.target[2], 1), 0], ['Angle', short(o.angle, 1), 45]];
  const wire = g.wires.find(w => w.to[0] === node && w.to[1] === 'Camera'), old = wire && own(g.nodes, wire.from[0]);
  if (wire && old?.use === ORBIT && !g.wires.some(w => w.to[0] === wire.from[0] || (w.from[0] === wire.from[0] && w !== wire)) && !Object.values(old.in ?? {}).some(v => 'channel' in v))
    return { id: wire.from[0], edits: values.map(([name, value]) => ({ do: 'setInput', graph: path, id: wire.from[0], name, input: { value } })) };
  const set = Object.fromEntries(values.filter(([, v, usual]) => v !== usual).map(([name, value]) => [name, { value }])), id = freshId(g.nodes, 'orbitCamera'), boxes = [...layout(p, path, g, undefined, pins).values()], me = boxes.find(b => b.id === node)!;
  return { id, edits: [{ do: 'addNode', graph: path, id, node: { use: ORBIT, at: freePlace(boxes, me.x - NODE_W - 48, me.y + ROW, NODE_W, HEAD + 5 * ROW), in: set } }, ...(wire ? [{ do: 'disconnect', graph: path, from: wire.from, to: wire.to } as Edit] : []), { do: 'connect', graph: path, from: [id, 'Camera'], to: [node, 'Camera'] }] };
}
