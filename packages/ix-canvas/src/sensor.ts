// What the page *Sensor* says about dots. Pure: no screen, no clock.
import type { AreaMap, Edit, Id, PinsOf, Project, RoomArea, Value } from '@artlux/ix-contracts';
import { areaDefault, HANDS, HEARS_SENSOR, outputOrder, TRIGGER_ZONE, ZONE_SIZE } from '@artlux/ix-contracts';
import { graphs, nodeName } from '@artlux/ix-project';
import { layout } from './geometry.ts';
import { freshId, freshName, outputKind } from './model.ts';
import type { SensorSurface } from './room.ts';

export interface Dot { x: number; y: number }
/** Dots that are this near to one another, over any number of them, are one person: as the tracker joins them (packages/tracking). 0: each dot is one. Each person is in the middle of its dots. */
export function groups(dots: readonly Dot[], join: number): Dot[] {
  const root = dots.map((_, i) => i), top = (i: number): number => root[i] === i ? i : root[i] = top(root[i]!);
  if (join > 0) dots.forEach((a, i) => dots.forEach((b, j) => { if (j > i && Math.hypot(a.x - b.x, a.y - b.y) <= join) root[top(j)] = top(i); }));
  const by = new Map<number, Dot[]>();
  dots.forEach((d, i) => { const t = top(i); by.set(t, [...by.get(t) ?? [], d]); });
  return [...by.values()].map(l => ({ x: l.reduce((s, d) => s + d.x, 0) / l.length, y: l.reduce((s, d) => s + d.y, 0) / l.length }));
}
/** The two dots that are nearest to one another, in metres. Null: fewer than two. */
export function nearest(dots: readonly Dot[]): number | null {
  let near = Infinity;
  for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) near = Math.min(near, Math.hypot(dots[i]!.x - dots[j]!.x, dots[i]!.y - dots[j]!.y));
  return Number.isFinite(near) ? near : null;
}
const mm = (v: number) => Math.round(v * 1000) / 1000, size = (v: number) => String(mm(v));
/** The two tracked surfaces of the room, as the sender names them, and their size in metres while nothing is heard of it. */
export const FLOOR_SENDS = 'SOL', WALL_SENDS = 'MUR', ROOM_SIZE = { width: 5.825, height: 3.125 } as const;
/** The third surface that the tracking program may send: floor and wall as one plane, the floor the near half and the wall the far one, as ArtLux Show reads it. */
export const BOTH_SENDS = 'SOL_MUR';
/** For people. A name that the room does not know stays as it is. */
export const surfaceName = (s: string): string => (s === FLOOR_SENDS ? `Floor (${s})` : s === WALL_SENDS ? `Wall (${s})` : s === BOTH_SENDS ? `Floor and wall (${s})` : s);
/** The floor on the first screen and the wall on the second, by numbers, in the size that is heard. With one screen: only the floor. */
export function floorAndWall(screens: readonly Id[], heard: readonly Pick<SensorSurface, 'surface' | 'width' | 'height'>[]): RoomArea[] {
  const one = (name: string, from: string, kind: RoomArea['kind'], screen: Id | undefined): RoomArea => {
    const s = heard.find(x => x.surface === from && x.width > 0 && x.height > 0);
    return { ...areaDefault(screen ? [screen] : [], { surface: from, width: mm(s?.width ?? ROOM_SIZE.width), height: mm(s?.height ?? ROOM_SIZE.height) }), name, kind };
  };
  return [one('Floor', FLOOR_SENDS, 'people', screens[0]), ...screens.length > 1 ? [one('Wall', WALL_SENDS, 'touch', screens[1])] : []];
}
/** One area for one picture that is folded over two screens (ix-map/cut.ts, `folded`): as heard, else both halves in the usual size. By numbers and straight, so the far half,
 *  the wall, lies at the top of the picture. The floor's screen comes first, as with two pictures. */
export function foldedArea(screens: readonly [floor: Id, wall: Id], heard: readonly Pick<SensorSurface, 'surface' | 'width' | 'height'>[]): RoomArea {
  const s = heard.find(x => x.surface === BOTH_SENDS && x.width > 0 && x.height > 0);
  return { ...areaDefault([...screens], { surface: BOTH_SENDS, width: mm(s?.width ?? ROOM_SIZE.width), height: mm(s?.height ?? 2 * ROOM_SIZE.height) }), name: 'Floor and wall' };
}
/** Why it cannot come from what is heard, or null. While nothing is heard nobody can know, and it can be laid at the desk. */
export const noFold = (heard: readonly Pick<SensorSurface, 'surface'>[]): string | null => (heard.length && !heard.some(s => s.surface === BOTH_SENDS) ? `Your tracking program does not send ${BOTH_SENDS}. Take two pictures.` : null);
/** One line for a surface: its size, how many dots make how many people, and the nearest pair against the radius, which says how to set it. */
export function surfaceLine(s: SensorSurface, join: number, hands = false): string {
  const n = s.dots.length, people = groups(s.dots, hands ? 0 : join).length, pair = nearest(s.dots);
  const head = `${size(s.width)} × ${size(s.height)} m · ${n} ${n === 1 ? 'dot' : 'dots'} → ${people} ${hands ? (people === 1 ? 'hand' : 'hands') : people === 1 ? 'person' : 'people'}`;
  if (hands) return head;
  return `${head}${pair === null ? '' : ` · nearest pair ${pair.toFixed(2)} m, ${join > 0 ? `joined below ${join.toFixed(2)} m` : 'nothing is joined'}`}`;
}

// ── areas ──
/** The screens that one picture lies on, several: those whose node Screen gets its Picture from the same wire, as a spread does. */
export function oneOfAPicture(p: Project): Id[][] {
  const by = new Map<string, Set<Id>>();
  for (const { path, graph } of graphs(p)) for (const [id, node] of Object.entries(graph.nodes)) {
    const output = node.set?.Output, from = graph.wires.find(w => w.to[0] === id && w.to[1] === 'Picture')?.from;
    if (outputKind(node.use) !== 'screen' || typeof output !== 'string' || p.room.outputs[output]?.kind !== 'screen' || !from) continue;
    const key = `${path} ${from.join(' ')}`; let s = by.get(key); if (!s) by.set(key, s = new Set()); s.add(output);
  }
  const order = outputOrder(p.room.outputs);
  return [...by.values()].filter(s => s.size > 1).map(s => order.filter(id => s.has(id)));
}
/** Where a picture that lies on several screens is cut, 0 to 1 of its width: the edges of the parts that are inside it. */
export function seams(p: Project, screens: readonly Id[]): number[] {
  const at = screens.flatMap(id => { const o = p.room.outputs[id]; return o?.kind === 'screen' && screens.length > 1 ? (o.pieces ?? []).flatMap(x => x.part ? [x.part[0], x.part[0] + x.part[2]] : []) : []; });
  return [...new Set(at.filter(v => v > 0.001 && v < 0.999).map(v => Math.round(v * 1e4) / 1e4))].sort((a, b) => a - b);
}

/** Where it is folded or stacked, 0 to 1 of its height: the upper and lower edges of the parts inside it. */
export function folds(p: Project, screens: readonly Id[]): number[] {
  const at = screens.flatMap(id => { const o = p.room.outputs[id]; return o?.kind === 'screen' && screens.length > 1 ? (o.pieces ?? []).flatMap(x => x.part ? [x.part[1], x.part[1] + x.part[3]] : []) : []; });
  return [...new Set(at.filter(v => v > 0.001 && v < 0.999).map(v => Math.round(v * 1e4) / 1e4))].sort((a, b) => a - b);
}

// ── zones: the nodes HitZone and TriggerZone of this area ──
export interface ZoneNode { path: string; node: Id; name: string; circle: boolean; /** The setting of each, when it is a plain value of the node. Null: a wire or a channel gives it. */ at: Value | null; width: Value | null; height: Value | null; /** Who gives a wired one. */ from: string | null; /** The input that holds the middle. */ pin: 'Zone At' | 'At'; /** A TriggerZone: one place, filled while its Inside is on. */ trigger?: true }
const HIT = 'artlux/hit-zone@1';
/** `floor`: the area that an empty *Where* means, `wall`: the one that it means for hands. A HitZone stands where the node that hears the sensor
 *  does, and only the wire straight from that node's *Points* to its own is followed. A TriggerZone says its area itself. */
export function zoneNodes(p: Project, area: string, floor: boolean, wall = false): ZoneNode[] {
  return graphs(p).flatMap(({ path, graph }) => Object.entries(graph.nodes).flatMap(([node, n]): ZoneNode[] => {
    const into = (pin: string) => graph.wires.find(w => w.to[0] === node && w.to[1] === pin)?.from, trigger = n.use === TRIGGER_ZONE, points = n.use === HIT ? into('Points') : undefined;
    const who = trigger ? n : points?.[1] === 'Points' ? graph.nodes[points[0]] : undefined;
    if (!who || !HEARS_SENSOR.has(who.use)) return [];
    const where = String(who.set?.Where ?? '').trim(), millimetres = who.set?.Units === 'Millimetres';
    if (millimetres || (where === '' ? !(who.use === HANDS ? wall : floor) : where !== area)) return [];
    let from: string | null = null;
    const plain = (pin: string, start: Value): Value | null => {
      const wire = into(pin), set = n.in?.[pin];
      if (wire) { from = nodeName(p, graph.nodes[wire[0]]!, wire[0]); return null; }
      if (set && !('value' in set)) { from = 'a channel'; return null; }
      return set ? set.value as Value : start;
    };
    const pin = trigger ? 'At' as const : 'Zone At' as const, size = trigger ? ZONE_SIZE : 200;
    return [{ path, node, name: nodeName(p, n, node), circle: trigger ? n.set?.Shape === 'Circle' : n.set?.Shape !== 'Rectangle', at: plain(pin, { x: 0, y: 0 }), width: plain('Width', size), height: plain('Height', size), from, pin, ...(trigger && { trigger }) }];
  }));
}
/** A new TriggerZone on the canvas, on the area that is looked at, in the middle of its picture. `empty`: an empty *Where* means this area. */
export function newZone(p: Project, area: string, empty: boolean, pins?: PinsOf): Edit {
  // Under all that stands on the canvas, at its left edge: on nothing, and where one looks for what came last.
  const boxes = [...layout(p, 'root', p.root, undefined, pins).values()], at: [number, number] = boxes.length ? [Math.min(...boxes.map(b => b.x)), Math.ceil((Math.max(...boxes.map(b => b.y + b.h)) + 24) / 8) * 8] : [0, 0];
  const names = Object.entries(p.root.nodes).map(([id, n]) => nodeName(p, n, id));
  return { do: 'addNode', graph: 'root', id: freshId(p.root.nodes, 'zone'), node: { use: TRIGGER_ZONE, at, name: freshName(names, 'Zone'), ...(!empty && { set: { Where: area } }) } };
}
export interface Zone { at: { x: number; y: number }; w: number; h: number }
const isPoint = (v: unknown): v is { x: number; y: number } => !!v && typeof v === 'object' && Number.isFinite((v as { x: number }).x) && Number.isFinite((v as { y: number }).y);
const nth = (v: unknown, i: number): number => { const x = Array.isArray(v) ? v[i] ?? v.at(-1) : v; return typeof x === 'number' && x > 0 ? x : 200; };
/** The places of one node: a list on *Zone At* makes many. A TriggerZone is one place and takes the first. */
export function zonesOf(node: Pick<ZoneNode, 'circle' | 'trigger'>, at: unknown, width: unknown, height: unknown): Zone[] {
  return (Array.isArray(at) ? node.trigger ? at.slice(0, 1) : at : [at]).flatMap((c, i) => isPoint(c) ? [{ at: { x: c.x, y: c.y }, w: nth(width, i), h: node.circle ? nth(width, i) : nth(height, i) }] : []);
}
export type Grab = 'move' | 'size';
/** What a place of the picture takes hold of: its edge sizes it, its inside moves it. `near`: in units of the picture. */
export function grabs(z: Zone, circle: boolean, p: { x: number; y: number }, near: number): Grab | null {
  const dx = Math.abs(p.x - z.at.x), dy = Math.abs(p.y - z.at.y), out = circle ? Math.hypot(dx, dy) - z.w / 2 : Math.max(dx - z.w / 2, dy - z.h / 2);
  return Math.abs(out) <= near ? 'size' : out < 0 ? 'move' : null;
}
/** The zone after a pull from `a` to `b`. */
export function pulled(z: Zone, circle: boolean, grab: Grab, a: { x: number; y: number }, b: { x: number; y: number }): Zone {
  const whole = Math.round, least = 10;
  if (grab === 'move') return { ...z, at: { x: whole(z.at.x + b.x - a.x), y: whole(z.at.y + b.y - a.y) } };
  if (circle) { const w = Math.max(least, whole(2 * Math.hypot(b.x - z.at.x, b.y - z.at.y))); return { ...z, w, h: w }; }
  // Only the sides that were taken hold of: pulled by the middle of its right side, a rectangle keeps its height. A corner takes both.
  const side = (len: number, c: number, from: number, to: number) => (Math.abs(from - c) < 0.4 * len ? len : Math.max(least, whole(len + 2 * (Math.abs(to - c) - Math.abs(from - c)))));
  return { ...z, w: side(z.w, z.at.x, a.x, b.x), h: side(z.h, z.at.y, a.y, b.y) };
}
/** The settings of the node after the zone `i` was changed: in a list only its own place. A single width for many zones is that of all. */
export function written(node: ZoneNode, i: number, z: Zone): Record<string, Value> {
  const one = (was: Value, v: Value, of: number): Value => Array.isArray(was) ? Object.assign([...was], { [Math.min(i, of - 1)]: v }) as Value : v;
  const at = node.at as Value, out: Record<string, Value> = {};
  if (node.at !== null) out[node.pin] = one(at, z.at, Array.isArray(at) ? at.length : 1);
  if (node.width !== null) out.Width = one(node.width, z.w, Array.isArray(node.width) ? node.width.length : 1);
  if (!node.circle && node.height !== null) out.Height = one(node.height, z.h, Array.isArray(node.height) ? node.height.length : 1);
  return out;
}

// ── the floor in the picture ──
export type Line = [[number, number], [number, number]];
/** Lines on every whole metre of the floor that the picture covers, as places of the picture (0 to 1). `back`, `to`: of the area. */
export function gridLines(map: Pick<AreaMap, 'to' | 'back'>, size: { width: number; height: number }): { lines: Line[]; labels: { at: [number, number]; text: string }[] } {
  const h = 1000, w = h * size.width / size.height, unit = ([x, y]: [number, number]): [number, number] => [x / w + 0.5, y / h + 0.5];
  const corners = ([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]] as [number, number][]).map(p => map.back(p)), xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
  const range = (v: number[]) => { const a = Math.ceil(Math.max(-50, Math.min(...v))), b = Math.floor(Math.min(50, Math.max(...v))); return Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i); };
  const lines: Line[] = [], labels: { at: [number, number]; text: string }[] = [];
  // A line of the floor is a line in the picture: its two ends say it, and the picture cuts off what is outside.
  for (const x of range(xs)) lines.push([unit(map.to(x, Math.min(...ys))), unit(map.to(x, Math.max(...ys)))]);
  for (const y of range(ys)) lines.push([unit(map.to(Math.min(...xs), y)), unit(map.to(Math.max(...xs), y))]);
  for (const x of range(xs)) for (const y of range(ys)) { const [u, v] = unit(map.to(x, y)); if (u > 0.02 && u < 0.98 && v > 0.02 && v < 0.98 && labels.length < 100) labels.push({ at: [u, v], text: `${x} ${y}` }); }
  return { lines, labels };
}
