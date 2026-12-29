// Where new things stand, so that nobody who writes a scene has to invent a coordinate: left to right along the wires, on nothing else.
// Used by the text form of a scene and by the MCP server. Sizes are estimates on the safe side of what ix-canvas draws; nothing here has to be exact.
import { groupsOf, libraryPins, makesPicture, REGION_EDGE, REGION_HEAD, REGION_PAD, THREE_CODE } from '@artlux/ix-contracts';
import type { Graph, Id, Part, Pins, Project, State } from '@artlux/ix-contracts';
import { pinsOfNode } from './pins.ts';
import { regionOf } from './region-of.ts';

export type XY = [number, number];
export interface Box { x: number; y: number; w: number; h: number }
/** `at` absent: to be placed. `gap`: free room wanted on its left. */
export interface PlaceItem { id: Id; w: number; h: number; at?: XY; before: Id[]; gap: number }

const GRID = 8;
export const gridUp = (v: number): number => Math.ceil(v / GRID) * GRID;
export const over = (a: Box, b: Box, m = 0): boolean => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;

export function placeItems(items: PlaceItem[], gapY: number, start?: Id): Map<Id, XY> {
  const by = new Map(items.map(i => [i.id, i])), done = new Map<Id, Box>(), after = new Map<Id, PlaceItem[]>(), out = new Map<Id, XY>();
  const link = items.flatMap(i => [...new Set(i.before)].filter(b => b !== i.id && by.has(b)).map(b => [b, i] as const)), left = new Map<Id, number>();
  for (const [b, i] of link) { const l = after.get(b); if (l) l.push(i); else after.set(b, [i]); if (!i.at && !by.get(b)!.at) left.set(i.id, (left.get(i.id) ?? 0) + 1); }
  for (const i of items) if (i.at) done.set(i.id, { x: i.at[0], y: i.at[1], w: i.w, h: i.h });
  const waiting = new Set(items.filter(i => !i.at).map(i => i.id));
  while (waiting.size) {
    const list = [...waiting], next = list.find(i => !left.get(i))
      // In a ring: where it begins, else what follows something that has its place.
      ?? list.find(i => i === start) ?? list.find(i => by.get(i)!.before.some(b => done.has(b))) ?? list[0]!;
    waiting.delete(next);
    const me = by.get(next)!, from = me.before.flatMap(b => (b !== next && done.get(b)) || []), to = (after.get(next) ?? []).flatMap(i => { const b = done.get(i.id); return b ? [{ ...b, gap: i.gap }] : []; }), all = [...done.values()];
    const box: Box = { x: 0, y: 0, w: me.w, h: me.h };
    if (from.length) { box.x = gridUp(Math.max(...from.map(b => b.x + b.w)) + me.gap); box.y = Math.min(...from.map(b => b.y)); }
    else if (to.length) { box.x = -gridUp(-Math.min(...to.map(b => b.x - b.gap - me.w))); box.y = Math.min(...to.map(b => b.y)); }
    else if (all.length) { box.x = Math.min(...all.map(b => b.x)); box.y = Math.min(...all.map(b => b.y)); }
    // Down until it is free: each turn passes one box, so it ends.
    for (let hit; (hit = all.find(b => over(box, b, gapY - 1)));) box.y = gridUp(hit.y + hit.h + gapY);
    done.set(next, box);
    out.set(next, [box.x, box.y]);
    for (const i of after.get(next) ?? []) left.set(i.id, (left.get(i.id) ?? 0) - 1);
  }
  return out;
}

export const stateWidth = (s: State): number => gridUp(Math.max(96, s.name.length * 8.2 + 88, (s.play ? s.play.length * 7 : 0) + 60));
/** Its live picture, on the nodes that show one. */
const LOOK = 104;
/** A group is closed at first: one line for all its pins. */
const inGroups = (pins: Pins): number => [pins.in, pins.out].reduce((n, l) => groupsOf(l).reduce((m, g) => m + g.pins.filter(x => !x.optional).length - 1, n), 0);
export function nodeSize(p: Project, path: string, g: Graph, id: Id): { w: number; h: number } {
  const n = g.nodes[id]!, pins = pinsOfNode(p, path, id, libraryPins) ?? { in: [], out: [] };
  // What is seldom used is shown only when a wire arrives.
  const rows = pins.in.filter(x => !x.optional || g.wires.some(w => w.to[0] === id && w.to[1] === x.name)).length + pins.out.length - inGroups(pins) + (pins.set ?? []).filter(x => !x.optional).length;
  const frame = regionOf(p, n.use);
  if (frame) { const r = roomInside(p, frame); return { w: r.w + 2 * REGION_EDGE, h: REGION_HEAD + Math.max(r.h, 24 * Math.max(pins.in.length, pins.out.length)) }; }
  if (!n.machine) return { w: 168, h: 24 + 24 * rows + (makesPicture(n.use) || n.use === THREE_CODE || n.use === 'artlux/preview@1' ? LOOK : 0) };
  const long = (l: { name: string }[]) => Math.max(0, ...l.map(x => x.name.length)) * 7.4, s = Object.values(n.machine.states);
  const w = s.length ? Math.max(...s.map(x => x.at[0] + stateWidth(x))) - Math.min(...s.map(x => x.at[0])) + 120 : 240, h = s.length ? Math.max(...s.map(x => x.at[1])) - Math.min(...s.map(x => x.at[1])) + 160 : 112;
  return { w: gridUp(Math.max(w, 320, long(pins.in) + long(pins.out) + 160)), h: gridUp(24 + 24 * Math.max(pins.in.length, pins.out.length) + h) };
}
/** The room inside: what the author dragged, and never less than what stands there. `min`: left and top of it, below 0 only in a file written by hand. */
export function roomInside(project: Project, part: Part, sizeOf?: (id: Id) => { w: number; h: number }): { x: number; y: number; w: number; h: number } {
  const path = `block:${part.id}`, g = part.graph; let x = 0, y = 0, r = part.region!.size[0], b = part.region!.size[1];
  for (const id of Object.keys(g.nodes)) { const n = g.nodes[id]!; if (n.use === 'in' || n.use === 'out') continue; const s = sizeOf?.(id) ?? nodeSize(project, path, g, id); x = Math.min(x, n.at[0]); y = Math.min(y, n.at[1]); r = Math.max(r, n.at[0] + s.w + REGION_PAD); b = Math.max(b, n.at[1] + s.h + REGION_PAD); }
  return { x, y, w: r - x, h: b - y };
}
