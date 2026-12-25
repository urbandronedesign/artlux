// What a hand does to a mapping. Pure: each function gives a new one. Places count from 0 to 1 over the projector's picture.
import type { Mapping, Output } from '@artlux/ix-contracts';
import { BEZIER_CORNERS, applyH, defaultCornerPin, defaultSoftEdge, evalBezier, makeBezierWarp, squareToQuad, tessellateBezier } from './show.js';

export type Spot = [number, number];
export type Side = 'left' | 'right' | 'top' | 'bottom';
export type Size = { width: number; height: number };
export type Screen = Extract<Output, { kind: 'screen' }>;
export const SIDES: readonly Side[] = ['left', 'top', 'right', 'bottom'];
const PIN = ['tl', 'tr', 'br', 'bl'] as const, NAMES = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];
/** As Show draws it (ProjectorApp and projector.rs: RENDER_TESS). */
const CELLS = 24;
const clamp = (v: number, least: number, most: number) => Math.min(most, Math.max(least, v));

export const flat = (): Mapping => ({ cornerPin: defaultCornerPin() });
/** Without all that changes nothing; absent when nothing is left, so that a screen nobody maps is saved and sent as if mapping did not exist.
 * Exact: a tenth of a pixel is a change. A curve that is still straight stays, because the author chose to have its points. */
export function tidy(m: Mapping): Mapping | undefined {
  const { cornerPin, warp, softEdge: e, gamma, colorGain, blackLift, projMask, ...others } = m, still = defaultCornerPin();
  const out: Mapping = { ...others, cornerPin, ...warp && { warp }, ...e && (SIDES.some(s => e[s] > 0) || e.gamma !== defaultSoftEdge().gamma) && { softEdge: e }, ...gamma !== undefined && gamma !== 1 && { gamma },
    ...colorGain?.some(v => v !== 1) && { colorGain }, ...blackLift?.some(v => v !== 0) && { blackLift }, ...projMask?.polys.length && { projMask } };
  return Object.keys(out).length > 1 || PIN.some(k => cornerPin[k][0] !== still[k][0] || cornerPin[k][1] !== still[k][1]) ? out : undefined;
}
/** The points one can take: 4 corners from the top left round, or 16 row by row. */
export const points = (m: Mapping): Spot[] => m.warp ? m.warp.points : PIN.map(k => m.cornerPin[k]);
/** Which corner a point is, or -1. */
export const cornerOf = (m: Mapping, i: number) => m.warp ? BEZIER_CORNERS.indexOf(i) : i;
export const pointName = (m: Mapping, i: number) => NAMES[cornerOf(m, i)] ?? `Point ${i % 4 + 1}, ${Math.floor(i / 4) + 1}`;
export function movePoint(m: Mapping, i: number, to: Spot): Mapping {
  if (!to.every(Number.isFinite)) return m;
  // One that lies outside, from a file or another program, comes in step by step under the hand; it never jumps, and never goes further out.
  const was = points(m)[i] ?? [0, 0], within = (v: number, now: number) => clamp(v, Math.min(0, now), Math.max(1, now)), p: Spot = [within(to[0], was[0]), within(to[1], was[1])];
  return m.warp ? { ...m, warp: { points: m.warp.points.map((q, k) => k === i ? p : q) } } : { ...m, cornerPin: { ...m.cornerPin, [PIN[i]!]: p } };
}
/** In pixels of the projector. */
export const nudge = (m: Mapping, i: number, dx: number, dy: number, size: Size): Mapping => { const p = points(m)[i]; return p ? movePoint(m, i, [p[0] + dx / size.width, p[1] + dy / size.height]) : m; };
/** The 16 points begin where the corners are, so nothing jumps. */
export const toCurve = (m: Mapping): Mapping => m.warp ? m : { ...m, warp: makeBezierWarp(m.cornerPin) };
/** The four outer points stay; the curve between them is lost. */
export function toCorners(m: Mapping): Mapping {
  if (!m.warp) return m;
  const { warp, ...rest } = m, [tl, tr, br, bl] = BEZIER_CORNERS.map(i => warp.points[i]!) as [Spot, Spot, Spot, Spot];
  return { ...rest, cornerPin: { tl, tr, br, bl } };
}
/** The points where they stand on a straight picture, corners or curve as before. */
export const straight = (m: Mapping): Mapping => ({ ...m, cornerPin: defaultCornerPin(), ...m.warp && { warp: makeBezierWarp(defaultCornerPin()) } });
export const edges = (m: Mapping) => m.softEdge ?? defaultSoftEdge();
/** At most half: beyond, the two sides cross. As in Show's panel. */
export const setEdge = (m: Mapping, side: Side | 'gamma', v: number): Mapping => Number.isFinite(v) ? { ...m, softEdge: { ...edges(m), [side]: side === 'gamma' ? clamp(v, 0.1, 10) : clamp(v, 0, 0.5) } } : m;
export const setColour = (m: Mapping, what: 'colorGain' | 'blackLift', i: number, v: number): Mapping => {
  if (!Number.isFinite(v)) return m;
  const now = [...m[what] ?? (what === 'colorGain' ? [1, 1, 1] : [0, 0, 0])] as [number, number, number];
  now[i] = clamp(v, 0, what === 'colorGain' ? 2 : 0.3);
  return { ...m, [what]: now };
};

/** Where a place of the picture lands on the projector. */
export function onProjector(m: Mapping): (u: number, v: number) => Spot {
  const w = m.warp;
  if (w) return (u, v) => evalBezier(w, u, v);
  const h = squareToQuad(m.cornerPin);
  // Four corners on one line have no such place: then nothing is drawn, instead of a line to nowhere.
  return (u, v) => { const p = applyH(h, u, v); return p.every(Number.isFinite) ? p : m.cornerPin.tl; };
}
/** The lines that show the bend, as places on the projector: `n` cells each way. */
export function gridLines(m: Mapping, n = 4): Spot[][] {
  const at = onProjector(m), steps = m.warp ? CELLS : 1, line = (f: (t: number) => Spot) => Array.from({ length: steps + 1 }, (_, i) => f(i / steps));
  return Array.from({ length: n + 1 }, (_, i) => i / n).flatMap(a => [line(t => at(t, a)), line(t => at(a, t))]);
}
const across = (side: Side) => side === 'left' || side === 'right';
const inside = (side: Side, how: number) => side === 'right' || side === 'bottom' ? 1 - how : how;
/** The line where a fade ends, from side to side. */
export function edgeLine(m: Mapping, side: Side, how = edges(m)[side]): Spot[] {
  const at = onProjector(m), a = inside(side, how), n = m.warp ? CELLS : 1;
  return Array.from({ length: n + 1 }, (_, i) => across(side) ? at(a, i / n) : at(i / n, a));
}
/** The outline of a fade, all round. */
export function band(m: Mapping, side: Side, how = edges(m)[side]): Spot[] {
  const at = onProjector(m), a = inside(side, 0), b = inside(side, how), n = m.warp ? CELLS : 1, end = (t: number) => Array.from({ length: n + 1 }, (_, i) => { const k = a + (b - a) * (t ? i : n - i) / n; return across(side) ? at(k, t) : at(t, k); });
  return [...edgeLine(m, side, 0), ...end(1), ...edgeLine(m, side, how).reverse(), ...end(0)];
}
/** How wide the fade must be for its line to pass under the hand: the nearest place on the middle line of the picture. */
export function edgeAt(m: Mapping, side: Side, to: Spot): number {
  const at = onProjector(m);
  let best = 0, least = Infinity;
  for (let i = 0; i <= 1000; i++) { const how = i / 2000, p = across(side) ? at(inside(side, how), 0.5) : at(0.5, inside(side, how)), d = Math.hypot(p[0] - to[0], p[1] - to[1]); if (d < least) { least = d; best = how; } }
  return best;
}
/** What Show's ProjectorGL draws for it. */
export const mesh = (m: Mapping) => m.warp ? tessellateBezier(m.warp, CELLS) : null;

/** The settings of a projector of ArtLux Show, and back. What Show knows besides (its surface, monitor, calibration, NVIDIA warp) stays as it is there. */
export type ShowOutput = Mapping;
export const fromShow = ({ cornerPin, warp, softEdge, gamma, colorGain, blackLift, projMask }: ShowOutput): Mapping => structuredClone({ cornerPin, ...warp !== undefined && { warp }, ...softEdge && { softEdge }, ...gamma !== undefined && { gamma }, ...colorGain && { colorGain }, ...blackLift && { blackLift }, ...projMask && { projMask } });
export function toShow<T extends ShowOutput>(old: T, m: Mapping | undefined): T {
  const { cornerPin: _c, warp: _w, softEdge: _s, gamma: _g, colorGain: _r, blackLift: _b, projMask: _m, ...rest } = old;
  return { ...rest, warp: null, softEdge: defaultSoftEdge(), gamma: 1, ...structuredClone(m ?? flat()) } as unknown as T;
}
