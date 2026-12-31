// Slices: parts of one picture, each with a shape of its own. Pure. The rule under all of it: cutting moves no light. A new slice lies where its part lay, also through a bend.
import { inputOf, MAX_PIECES, PICTURE } from '@artlux/ix-contracts';
import type { Edit, Id, Mapping, Piece } from '@artlux/ix-contracts';
import { defaultCornerPin, defaultSoftEdge } from './show.js';
import { flat, onProjector } from './mapping.ts';
import type { Screen, Size, Spot } from './mapping.ts';
import { freeName, piecesOf, shift, write } from './pieces.ts';
import type { Change, Lay } from './pieces.ts';
import { areaOf, boxOf, boxTimes, cutLoops, inBox, insideOf, loopsOf, ofBox, piecesOfLoops, shapeOf } from './forms.ts';

/** x, y, width, height, 0 to 1. */
export type Part = [number, number, number, number];
export const WHOLE: Part = [0, 0, 1, 1];
const THIN = 1e-3, HAIR = 1e-9;
/** What a graphics card can hold. */
export const WIDEST = 8192;
export const partOf = (p: Pick<Piece, 'part'>): Part => p.part ?? WHOLE;
export const takesAll = (p: Pick<Piece, 'part'>) => !p.part || p.part.every((v, i) => Math.abs(v - WHOLE[i]!) < HAIR);
/** Inside the picture, and never thinner than a slice can be. */
export function fit([x, y, w, h]: Part): Part {
  const side = (a: number, b: number): [number, number] => { const l = Math.min(1, Math.max(THIN, b)); return [Math.min(1 - l, Math.max(0, a)), l]; }, [a, c] = side(x, w), [b, d] = side(y, h);
  return [a, b, c, d];
}
/** A part of a part, as a part of the whole. */
const within = (a: Part, b: Part): Part => [a[0] + b[0] * a[2], a[1] + b[1] * a[3], b[2] * a[2], b[3] * a[3]];
const corners = ([x, y, w, h]: Part): Spot[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const pin = ([tl, tr, br, bl]: Spot[]): Mapping['cornerPin'] => ({ tl: tl!, tr: tr!, br: br!, bl: bl! });
const spots = ({ tl, tr, br, bl }: Mapping['cornerPin']): Spot[] => [tl, tr, br, bl];

/** Of four points of a cubic curve, the four of its stretch from a to b (de Casteljau): the same curve, to the last digit, also beyond its ends. */
export function stretch(p: Spot[], a: number, b: number): Spot[] {
  const mix = (p: Spot, q: Spot, t: number): Spot => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const at = (r: number, s: number, t: number) => { const l = [r, s, t].reduce((l, k) => l.slice(1).map((q, i) => mix(l[i]!, q, k)), p); return l[0]!; };
  return [at(a, a, a), at(a, a, b), at(a, b, b), at(b, b, b)];
}
type Bend = Pick<Mapping, 'cornerPin' | 'warp'>;
/** The shape of a part of what is bent like this: every place of the picture stays where it was on the wall. */
export function bendOf(m: Bend, r: Part): Bend {
  const [x, y, w, h] = r;
  if (!m.warp) return { cornerPin: pin(corners(r).map(([u, v]) => onProjector(m as Mapping)(u, v))) };
  const n = m.warp.points, rows = [0, 1, 2, 3].map(j => stretch(n.slice(j * 4, j * 4 + 4), x, x + w)), columns = [0, 1, 2, 3].map(i => stretch(rows.map(l => l[i]!), y, y + h)), points = [0, 1, 2, 3].flatMap(j => columns.map(c => c[j]!));
  return { cornerPin: pin([points[0]!, points[3]!, points[15]!, points[12]!]), warp: { points } };
}
/** What of a shape lies inside a rectangle, in places of that rectangle. */
function clip(s: Spot[], [x, y, w, h]: Part): Spot[] {
  let out: Spot[] = s.map(([a, b]) => [(a - x) / w, (b - y) / h]);
  for (const i of [0, 1] as const) for (const [edge, sign] of [[0, 1], [1, -1]] as const) {
    const inside = (p: Spot) => (p[i] - edge) * sign >= 0, from = out; out = [];
    from.forEach((p, k) => {
      const q = from[(k + 1) % from.length]!; if (inside(p)) out.push(p);
      if (inside(p) !== inside(q)) { const t = (edge - p[i]) / (q[i] - p[i]), c: Spot = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; c[i] = edge; out.push(c); }
    });
  }
  return areaOf(out) > 1e-7 ? out.map(p => p.map(v => Math.min(1, Math.max(0, v))) as Spot) : [];
}
/** `r`, a part of what this piece takes, as a piece of its own that lies where it lay. A soft edge stays at the outer sides; a mask is cut along. */
export function cutFrom(p: Piece, r: Part, name: string): Piece {
  const { softEdge: e, projMask, warp: _w, cornerPin: _c, part: _p, hidden, ...rest } = p, [x, y, w, h] = r;
  // A fade that is wider than the slice cannot go on in the next one: it ends with this one.
  const fade = (on: boolean, how: number, side: number) => (on ? Math.min(1, how / side) : 0);
  const soft = e && { left: fade(x < HAIR, e.left, w), right: fade(x + w > 1 - HAIR, e.right, w), top: fade(y < HAIR, e.top, h), bottom: fade(y + h > 1 - HAIR, e.bottom, h), gamma: e.gamma };
  const polys = projMask?.polys.map(s => clip(s, r)).filter(s => s.length > 2 && !((boxTimes(s) ?? 1) % 2 === 0)) ?? [];
  // Only inside its shapes there was light, and none of them reaches here: this one stays dark.
  const dark = hidden || (!!projMask?.keep && projMask.polys.some(s => s.length > 2) && !polys.length);
  const all = projMask?.keep && polys.some(s => boxTimes(s) !== null);
  return { ...rest, name, input: inputOf(p), part: within(partOf(p), r), ...dark && { hidden: true as const }, ...bendOf(p, r), ...soft && { softEdge: soft }, ...polys.length && !all && { projMask: { ...projMask, polys } } } as Piece;
}

// ── which slices belong together ──
export const readsOf = (lay: Lay, input: string): Piece[] => piecesOf(lay).filter(p => inputOf(p) === input);
export const isSlice = (p: Piece) => !takesAll(p) || inputOf(p) !== p.name;
export const lieOf = (r: Part): Mapping['cornerPin'] => pin(corners(r));
const lie = (r: Part): Mapping['cornerPin'] => pin(corners(r));
const near = (a: Spot[], b: Spot[]) => a.every((p, i) => Math.hypot(p[0] - b[i]![0], p[1] - b[i]![1]) < 1e-6);
/** It still lies where its part lies in the picture: nobody has placed it yet. */
export const unplaced = (p: Piece) => !p.warp && near(spots(p.cornerPin), corners(partOf(p)));
/** It takes another part. Until somebody places it, it goes along, so that no light moves; then its shape on the wall stays. */
export const withPart = (p: Piece, part: Part): Piece => ({ ...p, part: fit(part), ...unplaced(p) && { cornerPin: lie(fit(part)) } });
/** Puts one in: over the one with its name, else in the place of `instead`, else in front of all. `open`: a hand still holds it, so it stays a slice also while it takes everything. */
export function putSlice(lay: Lay, slice: Piece, instead?: string, open?: boolean): Change {
  const all = piecesOf(lay), at = all.some(p => p.name === slice.name) ? slice.name : instead;
  return write(lay, all.some(p => p.name === at) ? all.map(p => (p.name === at ? slice : p)) : [...all, slice], undefined, open);
}
export const sliceName = (lay: Lay, input: string, gone?: string[]): string => nameFor(lay, input, gone);
const nameFor = (lay: Lay, input: string, gone: string[] = []) => freeName(lay, input === PICTURE ? 'Slice ' : `${input.slice(0, 34)}${/\d$/.test(input) ? '.' : ' '}`, 1, gone);
/** The one that is cut when one draws in this picture: it takes everything, so nothing smaller was meant. */
export const wholeOf = (lay: Lay, input: string, sel?: string): Piece | undefined => { const w = readsOf(lay, input).filter(p => takesAll(p) && !shapeOf(p)); return w.find(p => p.name === sel) ?? w.at(-1); };
/** A new slice of a picture. In the place of the one that takes everything, seen through its bend; null when there is no room for one more. `beside`: that one stays. */
export function newSlice(lay: Lay, input: string, part: Part, sel?: string, beside = false): { slice: Piece; instead?: string } | null {
  const from = wholeOf(lay, input, sel), stays = !from || beside; if (stays && piecesOf(lay).length >= MAX_PIECES) return null;
  const r = fit(part), name = !stays && isSlice(from) ? from.name : nameFor(lay, input);
  if (!from) return { slice: { name, input, part: r, cornerPin: lie(r) } };
  // Drawn by hand it is wanted, also where a mask left nothing.
  const { hidden: _, ...slice } = cutFrom(from, r, name); return { slice, ...!stays && { instead: from.name } };
}
/** Where the + puts one: in the middle, each a little further. */
export const freePart = (lay: Lay, input: string): Part => { const k = (readsOf(lay, input).filter(p => !takesAll(p)).length % 5) * 0.04; return [0.25 + k, 0.25 + k, 0.5, 0.5]; };
export const setPart = (lay: Lay, name: string, part: Part, open?: boolean): Change => write(lay, piecesOf(lay).map(p => (p.name === name ? withPart(p, part) : p)), undefined, open);
/** The same part once more, beside it and in front. */
export function duplicate(lay: Lay, name: string): (Change & { name: string }) | null {
  const all = piecesOf(lay), p = all.find(x => x.name === name); if (!p || all.length >= MAX_PIECES) return null;
  const next = nameFor(lay, inputOf(p)), m = { cornerPin: p.cornerPin, ...p.warp && { warp: p.warp } }, by = [0.04, -0.04].map(d => shift(m, [d, d])).find(x => x !== m), at = by ?? bendOf(m, [0.25, 0.25, 0.5, 0.5]);
  return { ...write(lay, [...all, { ...structuredClone(p), name: next, input: inputOf(p), ...at } as Piece]), name: next };
}
/** Another picture for it. Its name must not be that of a picture that others still read. */
export function setInput(lay: Lay, name: string, input: string): Change & { name: string } {
  const all = piecesOf(lay), to = all.some(p => p.name !== name && inputOf(p) === name) && input !== name ? nameFor(lay, input) : name;
  return { ...write(lay, all.map(p => (p.name === name ? { ...p, name: to, input } : p))), name: to };
}

// ── split ──
export interface Grid { columns: number; rows: number; /** Of the width and the height of one slice, 0 to 0.5. */ overlap: number }
/** Row by row, as parts of what is split. `size`: its pixels; the cuts lie between two of them, so that no pixel is halved. */
export function gridParts({ columns, rows, overlap }: Grid, size: Size): Part[] {
  const line = (n: number, px: number): [number, number][] => { const o = n > 1 ? Math.min(0.5, Math.max(0, overlap)) : 0, w = 1 / (n - (n - 1) * o), even = (v: number) => (px >= n * 4 ? Math.round(v * px) / px : v); return Array.from({ length: n }, (_, i) => { const a = i * w * (1 - o), from = i ? even(a) : 0; return [from, (i === n - 1 ? 1 : even(a + w)) - from]; }); };
  const across = line(columns, size.width); return line(rows, size.height).flatMap(([y, h]) => across.map(([x, w]): Part => [x, y, w, h]));
}
/** How many there would be on the projector. */
export const afterSplit = (lay: Lay, { columns, rows }: Grid) => piecesOf(lay).length - 1 + columns * rows;
export function split(lay: Lay, name: string, grid: Grid, size: Size): (Change & { name: string }) | null { const r = trySplit(lay, name, grid, size); return typeof r === 'string' ? null : r; }
/** A form in places of the picture, cut out of what `p` takes: the box around it, a mask where it is no box. */
export function formFrom(p: Piece, form: Spot[], name: string): Piece {
  const [x, y, w, h] = partOf(p), b = fit(boxOf(form)), local = inBox(form, b), { projMask: _, ...one } = cutFrom({ ...p, projMask: undefined }, [(b[0] - x) / w, (b[1] - y) / h, b[2] / w, b[3] / h], name);
  return boxTimes(local) === 1 ? one : { ...one, projMask: { polys: [local], keep: true } };
}
/** `size`: the pixels of the whole picture. The first one is taken then. Text: why not. */
export function trySplit(lay: Lay, name: string, grid: Grid, size: Size): (Change & { name: string }) | string {
  const all = piecesOf(lay), p = all.find(x => x.name === name), most = `${MAX_PIECES} slices at most`; if (!p || grid.columns * grid.rows < 2) return 'Choose a slice, and two parts or more'; if (afterSplit(lay, grid) > MAX_PIECES) return most;
  const [, , w, h] = partOf(p), input = inputOf(p), made: Piece[] = [], rest = { ...lay, pieces: all.filter(x => x !== p) }, own = shapeOf(p), called = () => nameFor(rest, input, [input, ...made.map(m => m.name)]);
  for (const r of gridParts(grid, { width: w * size.width, height: h * size.height })) {
    if (!own) { made.push(cutFrom(p, r, called())); continue; }
    // Of a shape only what lies in it: the box shrinks around what is left, an empty one is none, and what falls apart is several.
    const [x, y, c, d] = within(partOf(p), r); let loops = loopsOf(ofBox(own, partOf(p)));
    if (r[0] > HAIR) loops = cutLoops(loops, [x, 0], [x, 1], 1); if (r[0] + r[2] < 1 - HAIR) loops = cutLoops(loops, [x + c, 0], [x + c, 1], -1); if (r[1] > HAIR) loops = cutLoops(loops, [0, y], [1, y], -1); if (r[1] + r[3] < 1 - HAIR) loops = cutLoops(loops, [0, y + d], [1, y + d], 1);
    const forms = piecesOfLoops(loops, size); if (typeof forms === 'string') return forms;
    for (const f of forms) made.push(formFrom(p, f, called()));
  }
  if (!made.length) return 'Nothing is left of it'; if (all.length - 1 + made.length > MAX_PIECES) return most;
  // The one of the first row lies in front in the list; where they overlap all show the same.
  return { ...write(lay, all.flatMap(x => (x === p ? [...made].reverse() : [x]))), name: made[0]!.name };
}

// ── turn and flip: the four corners stay on the wall, the picture turns in them. An outline of its own is a part of the picture, so it turns along ──
const remap = (m: Mapping, from: (i: number, j: number, n: number) => [number, number]): Mapping => {
  const { tl, tr, br, bl } = m.cornerPin, two = [tl, tr, bl, br], c = [0, 1, 2, 3].map(k => { const [i, j] = from(k % 2, k >> 1, 1); return two[j * 2 + i]!; });
  return { ...m, cornerPin: { tl: c[0]!, tr: c[1]!, bl: c[2]!, br: c[3]! }, ...m.warp && { warp: { points: Array.from({ length: 16 }, (_, k) => { const [i, j] = from(k % 4, k >> 2, 3); return m.warp!.points[j * 4 + i]!; }) } } };
};
export const flip = (m: Mapping, across: boolean): Mapping => remap(m, (i, j, n) => (across ? [n - i, j] : [i, n - j]));
/** A quarter to the right. A straight rectangle turns around its middle and keeps its measures, when the light has room for it; any other shape stays where it is fitted. */
export function turn(m: Mapping, size: Size): Mapping {
  const next = remap(m, (i, j, n) => [n - j, i]), p = spots(m.cornerPin), xs = p.map(q => q[0]), ys = p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (m.warp || !p.every(q => (Math.abs(q[0] - x0) < 1e-6 || Math.abs(q[0] - x1) < 1e-6) && (Math.abs(q[1] - y0) < 1e-6 || Math.abs(q[1] - y1) < 1e-6))) return next;
  const w = (y1 - y0) * size.height / size.width, h = (x1 - x0) * size.width / size.height; if (w > 1 + HAIR || h > 1 + HAIR || !(x1 > x0) || !(y1 > y0)) return next;
  const a = Math.min(1 - w, Math.max(0, (x0 + x1 - w) / 2)), b = Math.min(1 - h, Math.max(0, (y0 + y1 - h) / 2)), go = (q: Spot): Spot => [a + (q[0] - x0) / (x1 - x0) * w, b + (q[1] - y0) / (y1 - y0) * h], c = next.cornerPin;
  return { ...next, cornerPin: { tl: go(c.tl), tr: go(c.tr), br: go(c.br), bl: go(c.bl) } };
}
/** Back to where its part lies in the picture. */
export const layBack = (m: Mapping, p: Piece): Mapping => { const { warp: _, ...rest } = m; return { ...rest, cornerPin: lie(partOf(p)) }; };

// ── the size of the picture ──
export const setPicture = (lay: Lay, size: Size | undefined, own: Size): Lay => { const { picture: _, ...rest } = lay, ok = (v: number) => Math.min(WIDEST, Math.max(16, Math.round(v))), to = size && { width: ok(size.width), height: ok(size.height) }; return to && (to.width !== own.width || to.height !== own.height) ? { ...rest, picture: to } : rest; };

// ── the hand: snapping ──
/** Which sides a hand pulls: -1 left or top, 1 right or bottom, 0 neither. Both 0: the whole. */
export type Pull = readonly [-1 | 0 | 1, -1 | 0 | 1];
/** The rectangle under the hand, and the lines it caught. `by`: how far it was drawn since `from`. `near`: how close a line must be, across and down; absent: free. */
export function pullPart(from: Part, [px, py]: Pull, by: Spot, size: Size, others: readonly Part[] = [], nearBy?: Spot): { part: Part; lines: [across: number | null, down: number | null] } {
  const lines: [number | null, number | null] = [null, null], out = [...from] as Part;
  for (const i of [0, 1] as const) {
    const pull = [px, py][i]!, n = i ? size.height : size.width, a = from[i], l = from[i + 2]!, d = by[i], marks = [0, 1, ...others.flatMap(o => [o[i]!, o[i]! + o[i + 2]!])], least = Math.min(l, Math.max(THIN, 1 / n)), even = (v: number) => (nearBy ? Math.round(v * n) / n : v);
    // A finger on a line: the nearest one that is close enough.
    const caught = (v: number, all: number[]) => all.reduce<number | null>((b, m) => (nearBy && Math.abs(m - v) <= nearBy[i] && (b === null || Math.abs(m - v) < Math.abs(b - v)) ? m : b), null);
    if (!px && !py) {
      const to = Math.min(1 - l, Math.max(0, a + d)), tries = ([[0, marks], [l / 2, [0.5]], [l, marks]] as [number, number[]][]).flatMap(([off, all]) => { const m = caught(to + off, all); return m === null ? [] : [{ m, at: m - off }]; }).filter(t => t.at >= -HAIR && t.at + l <= 1 + HAIR).sort((p, q) => Math.abs(p.at - to) - Math.abs(q.at - to))[0];
      if (d && tries) { out[i] = tries.at; lines[i] = tries.m; } else out[i] = d ? Math.min(1 - l, Math.max(0, even(to))) : a;
    } else if (pull && d) {
      const edge = pull < 0 ? a : a + l, m = caught(edge + d, [...marks, 0.5]), v = Math.min(1, Math.max(0, m ?? even(edge + d))), to = pull < 0 ? Math.min(v, a + l - least) : Math.max(v, a + least);
      if (m !== null && to === m) lines[i] = m; if (pull < 0) { out[i] = to; out[i + 2] = a + l - to; } else out[i + 2] = to - a;
    }
  }
  return { part: fit(out), lines };
}
/** Between two places of the picture, for one that is drawn. */
export function drawn(a: Spot, b: Spot, size: Size, others: readonly Part[] = [], nearBy?: Spot): { part: Part; lines: [number | null, number | null] } {
  const inside = (v: number) => Math.min(1, Math.max(0, v)), lines: [number | null, number | null] = [null, null];
  const side = (i: 0 | 1): [number, number] => {
    const n = i ? size.height : size.width, marks = [0, 0.5, 1, ...others.flatMap(o => [o[i]!, o[i]! + o[i + 2]!])], to = (v: number, says: boolean) => { const m = nearBy ? marks.filter(m => Math.abs(m - v) <= nearBy[i]).sort((p, q) => Math.abs(p - v) - Math.abs(q - v))[0] : undefined; if (m !== undefined) { if (says) lines[i] = m; return m; } return nearBy ? Math.round(v * n) / n : v; };
    const p = to(inside(a[i]), false), q = to(inside(b[i]), true); return [Math.min(p, q), Math.max(THIN, 1 / n, Math.abs(q - p))];
  };
  const [x, w] = side(0), [y, h] = side(1); return { part: fit([x, y, w, h]), lines };
}
/** The slices of this picture under a place, the smallest first. */
export const slicesAt = (lay: Lay, input: string, [x, y]: Spot): Piece[] => readsOf(lay, input).filter(p => { const [a, b, w, h] = partOf(p); const s = shapeOf(p); return s ? insideOf(ofBox(s, partOf(p)), [x, y]) : !takesAll(p) && x >= a && y >= b && x <= a + w && y <= b + h; }).sort((p, q) => partOf(p)[2] * partOf(p)[3] - partOf(q)[2] * partOf(q)[3]);

// ── one picture over several projectors ──
export interface Beam { id: Id; output: Screen; /** The pixels that are really lit. */ raster: Size }
export interface Spread { picture: Size; parts: { id: Id; part: Part }[]; edits: Edit[]; /** Each projector shows its own pixels, one for one. */ exact: boolean }
/** Side by side, in this order. Where two meet, both fade over the same places, so that together they are full light. */
export function spread(beams: readonly Beam[], overlap: number): Spread | null {
  if (beams.length < 2) return null;
  const least = Math.min(...beams.map(b => b.raster.width)), shared = Math.round(Math.min(0.5, Math.max(0, overlap)) * least), high = Math.max(...beams.map(b => b.raster.height));
  const wide = beams.reduce((a, b) => a + b.raster.width, 0) - shared * (beams.length - 1), k = Math.min(1, WIDEST / Math.max(wide, high)), picture = { width: Math.round(wide * k), height: Math.max(1, Math.round(high * k)) };
  let x = 0;
  const parts = beams.map(({ id, raster }) => { const part: Part = [x / wide, 0, raster.width / wide, 1]; x += raster.width - shared; return { id, part: fit(part) }; });
  const edits = beams.map(({ id, output, raster }, i): Edit => {
    const { mapping, pieces: _p, picture: _s, ...plain } = output, { gamma, colorGain, blackLift } = mapping ?? {}, how = shared / raster.width, own = output.pieces?.[0]?.softEdge?.gamma ?? mapping?.softEdge?.gamma ?? defaultSoftEdge().gamma;
    const machine = { ...gamma !== undefined && { gamma }, ...colorGain && { colorGain }, ...blackLift && { blackLift } };
    return { do: 'setOutput', id, output: { ...plain, ...Object.keys(machine).length && { mapping: { ...flat(), ...machine } }, picture,
      pieces: [{ name: 'Slice 1', input: PICTURE, part: parts[i]!.part, cornerPin: defaultCornerPin(), ...shared && { softEdge: { left: i ? how : 0, right: i < beams.length - 1 ? how : 0, top: 0, bottom: 0, gamma: own } } }] } };
  });
  return { picture, parts, edits, exact: k === 1 && beams.every(b => b.raster.height === high) };
}

// ── one picture, folded where floor and wall meet ──
/** The wall above the floor, as the tracking program sends both in one surface: the wall takes the upper part, the floor the lower one, and nothing fades, for the two never
 *  lie over each other. Both get the width of the wider one, each its height to it, so a screen of another size is not stretched. Kept of each screen: its colour, gamma
 *  and lift, and, when it is one object, its corners, curve and mask: that is how its projector was fitted, and fitting it again would be an evening's work. */
export function folded(wall: Beam, floor: Beam): Spread {
  const beams = [wall, floor], wide = Math.max(...beams.map(b => b.raster.width)), highs = beams.map(b => b.raster.height * wide / b.raster.width), high = highs[0]! + highs[1]!;
  const k = Math.min(1, WIDEST / Math.max(wide, high)), picture = { width: Math.round(wide * k), height: Math.max(1, Math.round(high * k)) }, cut = highs[0]! / high;
  const parts = beams.map(({ id }, i) => ({ id, part: fit(i ? [0, cut, 1, 1 - cut] : [0, 0, 1, cut]) }));
  const edits = beams.map(({ id, output }, i): Edit => {
    const { mapping, pieces, picture: _s, ...plain } = output, { gamma, colorGain, blackLift } = mapping ?? {}, one = pieces ? (pieces.length === 1 ? pieces[0] : undefined) : mapping;
    const machine = { ...gamma !== undefined && { gamma }, ...colorGain && { colorGain }, ...blackLift && { blackLift } };
    return { do: 'setOutput', id, output: { ...plain, ...Object.keys(machine).length && { mapping: { ...flat(), ...machine } }, picture,
      pieces: [{ name: 'Slice 1', input: PICTURE, part: parts[i]!.part, cornerPin: one?.cornerPin ?? defaultCornerPin(), ...one?.warp && { warp: one.warp }, ...one?.projMask && { projMask: one.projMask } }] } };
  });
  return { picture, parts, edits, exact: k === 1 && beams.every(b => b.raster.width === wide) };
}
