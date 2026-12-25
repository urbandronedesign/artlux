// Several objects under one projector. Pure. They stand from back to front; one alone is written as a plain mapping, so that a screen that had two is again what it was before.
import { badPieceName, inputOf, MAX_PIECES, PICTURE } from '@artlux/ix-contracts';
import type { Edit, Id, Mapping, Mask, Piece } from '@artlux/ix-contracts';
import { applyH, squareToQuad } from './show.js';
import { flat, mesh, onProjector, points, tidy } from './mapping.ts';
import type { Screen, Spot } from './mapping.ts';
import { insideOf, shapeOf } from './forms.ts';

/** Null: the corners lie on one line, and nothing can be found back. */
function invert(m: number[]): number[] | null {
  const [a, b, c, d, e, f, g, h, i] = m as [number, number, number, number, number, number, number, number, number], det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return Math.abs(det) > 1e-12 ? [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map(v => v / det) : null;
}
export type Lay = Pick<Screen, 'mapping' | 'pieces' | 'picture'>;
/** What a hand made of it. `renamed`: an INPUT that has another name now, so that its wire goes with it. */
export interface Change extends Lay { renamed?: [from: string, to: string] }
const machine = ({ gamma, colorGain, blackLift }: Partial<Mapping>) => ({ ...gamma !== undefined && { gamma }, ...colorGain && { colorGain }, ...blackLift && { blackLift } });
const shape = ({ cornerPin, warp, softEdge, projMask }: Mapping) => ({ cornerPin, ...warp && { warp }, ...softEdge && { softEdge }, ...projMask && { projMask } });

export const piecesOf = ({ mapping, pieces }: Lay): Piece[] => pieces ?? [{ name: PICTURE, ...shape(mapping ?? flat()) }];
/** One piece as the editor bends it: with the light of the machine, which all share. */
export const asMapping = (lay: Lay, name: string): Mapping => { const p = piecesOf(lay).find(x => x.name === name); return { ...p ? shape(p) : flat(), ...machine(lay.mapping ?? {}) }; };
const whole = (p: Piece) => !p.part || p.part.every((v, i) => Math.abs(v - (i > 1 ? 1 : 0)) < 1e-9);
/** `light`: that of the machine. `open`: a hand still holds the only one, so it stays in the list whatever it takes. */
export function write(lay: Lay, pieces: Piece[], light: Partial<Mapping> = lay.mapping ?? {}, open = false): Change {
  const [one] = pieces;
  // A hidden one stays in the list: written plain it would be lit again. A size is for cutting: without a slice it goes, except on a screen that had none yet.
  if (pieces.length === 1 && !one!.hidden && whole(one!) && !open) { const mapping = tidy({ ...shape(one!), ...machine(light) }), was = inputOf(one!); return { ...mapping && { mapping }, ...!lay.pieces && lay.picture && { picture: lay.picture }, ...was !== PICTURE && { renamed: [was, PICTURE] as [string, string] } }; }
  const mapping = tidy({ ...flat(), ...machine(light) });
  return { ...mapping && { mapping }, ...lay.picture && { picture: lay.picture }, pieces: pieces.map(p => { const { cornerPin, ...rest } = tidy({ ...shape(p) }) ?? flat(); return { name: p.name, ...p.input !== undefined && p.input !== p.name && { input: p.input }, ...!whole(p) && { part: p.part }, ...p.hidden && { hidden: true as const }, cornerPin, ...rest } as Piece; }) };
}
export const setPiece = (lay: Lay, name: string, m: Mapping): Change => write(lay, piecesOf(lay).map(p => { if (p.name !== name) return p; const { cornerPin: _c, warp: _w, softEdge: _s, projMask: _m, ...rest } = p; return { ...rest, ...shape(m) }; }), m);
/** One that no object and no input has: the wire of a picture must never be taken for that of another. */
export function freeName(lay: Lay, before: string, from: number, gone: readonly string[] = []): string { const all = [...piecesOf(lay).flatMap(p => [p.name, inputOf(p)]), ...gone]; let n = from; while (all.includes(`${before}${n}`)) n++; return `${before}${n}`; }
/** In front of the others, in the middle, and small enough that one sees what it lies on. The name is free. */
export function addPiece(lay: Lay): (Change & { name: string }) | null {
  const all = piecesOf(lay); if (all.length >= MAX_PIECES) return null;
  const at = 0.35 + (all.length - 1) % 5 * 0.04, to = at + 0.3, name = freeName(lay, `${PICTURE} `, new Set(all.map(inputOf)).size + 1);
  return { ...write(lay, [...all, { name, cornerPin: { tl: [at, at], tr: [to, at], br: [to, to], bl: [at, to] } }]), name };
}
/** The last slice gives the plain picture back; the last object stays (null). */
export function removePiece(lay: Lay, name: string): Change | null {
  const all = piecesOf(lay), rest = all.filter(p => p.name !== name), last = all[0]!; if (rest.length) return write(lay, rest);
  return lay.pieces && last.name === name && (!whole(last) || inputOf(last) !== name) ? write(lay, [{ name: inputOf(last), ...flat() }]) : null;
}
export const hidePiece = (lay: Lay, name: string): Change => write(lay, piecesOf(lay).map(({ hidden, ...p }) => ({ ...p, ...(p.name === name ? !hidden : hidden) && { hidden: true as const } })));
/** `to`: its new place, counted from the front as in the list. */
export function orderPiece(lay: Lay, name: string, to: number): Change { const all = piecesOf(lay), front = all.filter(p => p.name !== name).reverse(); front.splice(Math.max(0, Math.min(front.length, to)), 0, all.find(p => p.name === name)!); return write(lay, front.reverse()); }
/** A text: why not. An object that reads the input with its own name takes the wire along; a slice, and one whose picture others read too, leaves it where it is. */
export function renamePiece(lay: Lay, from: string, name: string): Change | string {
  const to = name.replace(/\s+/g, ' ').trim(), all = piecesOf(lay), bad = badPieceName(to), p = all.find(x => x.name === from);
  if (bad || !p) return bad ?? `There is no "${from}"`;
  if (from !== to && all.some(x => x.name === to || (inputOf(x) === to && x !== p))) return `There is already "${to}"`;
  const reads = inputOf(p), goes = from !== to && reads === from && !all.some(x => x !== p && inputOf(x) === from);
  // One alone and lit keeps its name only while it is a slice.
  return { ...write(lay, all.map(x => (x === p ? { ...p, name: to, input: goes ? to : reads } : x))), ...goes && { renamed: [from, to] as [string, string] } };
}
/** As edits of the project: one undo, and every wire stays with its picture. */
export function editsFor(id: Id, o: Screen, { mapping, pieces, picture, renamed }: Change): Edit[] {
  const { mapping: _m, pieces: had, picture: _p, ...plain } = o, put = (l: Lay): Edit => ({ do: 'setOutput', id, output: { ...plain, ...l.mapping && { mapping: l.mapping }, ...l.pieces && { pieces: l.pieces }, ...l.picture && { picture: l.picture } } }), now = put({ mapping, pieces, picture });
  if (!renamed || !had) return [now];
  const [from, to] = renamed, stay: Lay = { mapping: o.mapping, pieces: [{ name: from, cornerPin: flat().cornerPin }], picture: o.picture };
  // Back to one plain picture: first only its input is left, with its wire; then that gets the name of the plain one.
  if (!pieces) return [...had.length > 1 || had[0]!.name !== from ? [put(stay)] : [], { do: 'renamePiece', output: id, from, to }, now];
  return [{ do: 'renamePiece', output: id, from, to }, now];
}

/** All points together, and never over the edge: the shape stays what it is. */
export function shift(m: Mapping, [dx, dy]: Spot): Mapping {
  const all = points(m), room = (i: 0 | 1, d: number) => { const v = all.map(p => p[i]); return Math.min(Math.max(0, 1 - Math.max(...v)), Math.max(Math.min(0, -Math.min(...v)), d)); }, x = room(0, dx), y = room(1, dy);
  if (!Number.isFinite(x + y) || (!x && !y)) return m;
  const go = (p: Spot): Spot => [p[0] + x, p[1] + y], { tl, tr, br, bl } = m.cornerPin;
  return m.warp ? { ...m, warp: { points: m.warp.points.map(go) } } : { ...m, cornerPin: { tl: go(tl), tr: go(tr), br: go(br), bl: go(bl) } };
}
/** From a place on the projector back to the place in the picture; null beside it. */
export function onPicture(m: Pick<Mapping, 'cornerPin' | 'warp'>): (x: number, y: number, beside?: boolean) => Spot | null {
  const t = mesh(m as Mapping);
  if (!t) {
    const h = invert(squareToQuad(m.cornerPin));
    return (x, y, beside) => { if (!h) return null; const p = applyH(h, x, y); return p.every(Number.isFinite) && (beside || p.every(v => v >= 0 && v <= 1)) ? p : null; };
  }
  const n = t.cols + 1, at = (i: number, j: number) => t.points[j * n + i]!;
  return (x, y, beside) => {
    let near: Spot | null = null, least = Infinity;
    // The last one found lies on top, as it is drawn.
    let found: Spot | null = null;
    for (let j = 0; j < t.rows; j++) for (let i = 0; i < t.cols; i++) for (const up of [true, false]) {
      const a = up ? at(i, j) : at(i + 1, j + 1), b = up ? at(i + 1, j) : at(i, j + 1), c = up ? at(i, j + 1) : at(i + 1, j), d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (Math.abs(d) < 1e-14) continue;
      const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d, p: Spot = up ? [(i + u) / t.cols, (j + v) / t.rows] : [(i + 1 - u) / t.cols, (j + 1 - v) / t.rows];
      if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9) found = p;
      else if (beside) { const far = Math.hypot(a[0] - x, a[1] - y); if (far < least) { least = far; near = p; } }
    }
    return found ?? near;
  };
}
/** The one in front under this place. */
export const pieceAt = (lay: Lay, [x, y]: Spot): string | null => piecesOf(lay).findLast(p => { const at = p.hidden ? null : onPicture(p)(x, y), s = at && shapeOf(p); return !!at && (!s || insideOf(s, at)); })?.name ?? null;

// ── masks: shapes in places of the picture ──
const maskOf = (m: Mapping): Mask => m.projMask ?? { polys: [], keep: true };
const inPicture = (p: Spot): Spot => [Math.min(1, Math.max(0, p[0])), Math.min(1, Math.max(0, p[1]))];
/** Fewer than three points are no shape. */
const withPolys = (m: Mapping, polys: Spot[][]): Mapping => { const { projMask: _, ...rest } = m, left = polys.filter(p => p.length > 2); return left.length ? { ...rest, projMask: { ...maskOf(m), polys: left } } : rest; };
/** A new shape. `keep` counts for the first one: only what is inside is lit. */
export const addShape = (m: Mapping, spots: Spot[], keep = true): Mapping => { const next = withPolys(m, [...maskOf(m).polys, spots.map(inPicture)]); return m.projMask ? next : keepInside(next, keep); };
/** One more point at the end of a shape. */
export const addSpot = (m: Mapping, shape: number, p: Spot): Mapping => withPolys(m, maskOf(m).polys.map((s, k) => (k === shape ? [...s, inPicture(p)] : s)));
export const withoutMask = (m: Mapping): Mapping => withPolys(m, []);
export const moveSpot = (m: Mapping, shape: number, i: number, p: Spot): Mapping => (p.every(Number.isFinite) ? withPolys(m, maskOf(m).polys.map((s, k) => (k === shape ? s.map((q, n) => (n === i ? inPicture(p) : q)) : s))) : m);
export const removeSpot = (m: Mapping, shape: number, i: number): Mapping => withPolys(m, maskOf(m).polys.map((s, k) => (k === shape ? s.filter((_, n) => n !== i) : s)));
export const keepInside = (m: Mapping, keep: boolean): Mapping => { const { polys } = maskOf(m); return polys.length ? { ...m, projMask: { polys, ...keep && { keep: true as const } } } : m; };
/** A shape as it lies on the projector: with a bend its sides are bent too. */
export const shapeLine = (m: Pick<Mapping, 'cornerPin' | 'warp'>, s: Spot[]): Spot[] => { const at = onProjector(m as Mapping), n = !m.warp ? 1 : s.length > 32 ? 2 : 12; return s.flatMap((p, i) => { const q = s[(i + 1) % s.length]!; return Array.from({ length: n }, (_, k) => at(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n)); }); };
