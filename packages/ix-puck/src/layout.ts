// What stands on the page of a puck, in mm around the middle of the puck, and which way the page faces. No page and no memory: the same
// project, page and table always give the same answer. "Up" on a page is away from the reader; the page is turned afterwards, as a whole.
import type { Colour, Graph, Id, Point, Project, PuckPose, Value } from '@artlux/ix-contracts';
import { LIBRARY } from '@artlux/ix-contracts';
import { isRing, rings, SMALLEST } from './arrange.ts';
import type { Table, Thing } from './element.ts';
import { MEASURES } from './measure.ts';
export { angleOf, arrange, BAND_MM, doubts, extent, FINGER_MM, isRing, LETTERS, origin, polar, PUCK_MM, reach, RING_GAP, RING_HALF, SMALLEST, touches, turned } from './arrange.ts';
export type { Box, Doubt } from './arrange.ts';
export type { Arc, Grouping, Measure, Measured, Measuring, Open, Sized, Table, Thing, Where } from './element.ts';

/** Everything that can stand on a page, by its node. */
export const KINDS: Record<string, string> = Object.fromEntries(Object.entries(MEASURES).map(([use, m]) => [use, m.kind]));
export const PAGE = 'artlux/puck-page@1';
export type Side = 'bottom' | 'top' | 'left' | 'right';
export const SIDES: Side[] = ['bottom', 'top', 'left', 'right'];

const own = <T>(o: Record<string, T> | undefined, k: string): T | undefined => (o && Object.hasOwn(o, k) ? o[k] : undefined);
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const WHITE: Colour = { r: 1, g: 1, b: 1 };
const point = (v: Value | undefined): Point => (v && typeof v === 'object' && 'x' in v ? v : { x: 0, y: 0 });
const tint = (v: Value | undefined): Colour => (v && typeof v === 'object' && 'r' in v ? v : WHITE);

/** What stands on this page, in the order of the canvas: from the top down, then from the left. So the order in the file changes nothing, and the author can change it. */
export function standing(graph: Graph, page: string): Id[] {
  return Object.entries(graph.nodes).filter(([, n]) => KINDS[n.use] && (!n.set?.['On Page'] || n.set['On Page'] === page))
    .sort(([a, m], [b, n]) => m.at[1] - n.at[1] || m.at[0] - n.at[0] || cmp(a, b)).map(([id]) => id);
}
/** The group this one stands in: only when it is on this page too, and not in itself. */
export function groupOf(graph: Graph, node: Id, on: readonly Id[]): Id | undefined {
  const up = (id: Id) => { const g = graph.nodes[id]?.set?.In; return typeof g === 'string' && g !== '' && graph.nodes[g]?.use === 'artlux/group@1' && on.includes(g) ? g : undefined; }, first = up(node);
  for (let g = first, k = 0; g !== undefined; g = up(g), k++) if (g === node || k > 8) return undefined;
  return first;
}
/** `now`: what arrives on the inputs of a node, from the running piece. Without it, what the author has written there. */
export function thingsOf(project: Project, graph: Graph, page: string, now: (node: Id) => Record<string, Value> | undefined = () => undefined): Thing[] {
  const all = measured(project, graph, page, now, 14), pills = all.filter(t => t.kind === 'button' && t.shape === 'Pill'), sizes = new Set(pills.map(t => t.letters));
  // One size of letters on a page looks made; three look like an accident. Buttons with a size of their own keep it.
  return rings(sizes.size < 2 || new Set(pills.map(t => t.h)).size > 1 ? all : measured(project, graph, page, now, Math.min(...sizes)));
}
function measured(project: Project, graph: Graph, page: string, now: (node: Id) => Record<string, Value> | undefined, large: number): Thing[] {
  const on = standing(graph, page), hidden = new Set<Id>();
  const all = on.map((id): Thing => {
    const node = graph.nodes[id]!, live = now(id), { kind, measure } = MEASURES[node.use]!, input = (pin: string): Value | undefined => { const v = live && own(live, pin), i = own(node.in, pin); return v ?? (i && 'value' in i ? i.value : undefined); };
    const written = input('Text'), text = typeof written === 'string' && written !== '' ? written : node.name || LIBRARY[node.use]!.name, at = point(node.set?.Place), placed = at.x !== 0 || at.y !== 0;
    if (input('Show') === false) hidden.add(id);
    const s = measure({ project, graph, id, node, set: name => own(node.set, name), input, text, large });
    // The widgets say it themselves; a Button and a Dial have no skin that does.
    const pale = (kind === 'button' || kind === 'dial') && input('Enabled') === false;
    return { node: id, use: node.use, kind, text, lines: [text], letters: SMALLEST, cut: false, colour: tint(input('Colour') ?? node.set?.Colour), shape: 'Pill', lit: input('Lit') === true, hidden: false, in: groupOf(graph, id, on), ...at, own: at, placed, ...s, ...(pale && { touch: false, pale }), ...(isRing(s) && { x: 0, y: 0, placed: false }) };
  });
  // A group that is not shown hides all that is in it.
  const gone = (id: Id | undefined): boolean => id !== undefined && (hidden.has(id) || gone(all.find(t => t.node === id)?.in));
  return all.map(t => (gone(t.node) ? { ...t, hidden: true } : t));
}

// ── which way a page faces ──────────────────────────────────────────
/** It travels with the project. The sides one switches off beside the simulated table stay on that PC. */
const NOT_NORTH = 'Nearest side, not north';
export type Faces = 'Nearest side' | typeof NOT_NORTH | keyof typeof COMPASS | 'As placed' | 'Turns with the puck';
/** For a reader who stands at that side. */
const TOWARDS: Record<Side, number> = { bottom: 0, left: 90, top: 180, right: 270 };
/** Always the same side, as on a map. */
const COMPASS = { South: 'bottom', West: 'left', North: 'top', East: 'right' } as const satisfies Record<string, Side>;
export function nearestSide(at: Point, table: Table, sides: readonly Side[] = SIDES): Side {
  const away: Record<Side, number> = { bottom: table.h - at.y, top: at.y, left: at.x, right: table.w - at.x };
  return SIDES.filter(s => sides.includes(s)).reduce<Side>((a, b) => (away[b] < away[a] ? b : a), SIDES.find(s => sides.includes(s)) ?? 'bottom');
}
/** Where a reader of this page may stand. */
export const sidesFor = (faces: Faces, sides: readonly Side[] = SIDES): readonly Side[] => (faces === NOT_NORTH ? sides.filter(s => s !== 'top') : sides);
/** `side`: chosen when the puck landed; it does not change while the puck slides. */
export const pageAngle = (faces: Faces, pose: Pick<PuckPose, 'angle' | 'turned'>, side: Side): number => (faces === 'Turns with the puck' ? pose.angle : faces === 'As placed' ? pose.angle - pose.turned : TOWARDS[faces === 'Nearest side' || faces === NOT_NORTH ? side : COMPASS[faces]]);
export const facesOf = (v: Value | undefined): Faces => (v === NOT_NORTH || v === 'As placed' || v === 'Turns with the puck' || typeof v === 'string' && Object.hasOwn(COMPASS, v) ? v as Faces : 'Nearest side');
export const pageNode = (graph: Graph): Id | undefined => Object.keys(graph.nodes).sort(cmp).find(id => graph.nodes[id]!.use === PAGE);
/** A dial that the puck turns must stay readable while it is turned: then the page never turns with the puck. */
export const facesOn = (graph: Graph): Faces => { const f = facesOf(graph.nodes[pageNode(graph) ?? '']?.set?.Faces); return f === 'Turns with the puck' && Object.values(graph.nodes).some(n => n.use === 'artlux/dial@1' && n.set?.['Turned By'] === 'The puck') ? 'As placed' : f; };
export const pageColour = (graph: Graph): Colour => { const id = pageNode(graph); return tint(id === undefined ? undefined : graph.nodes[id]!.set?.Colour); };
/** How far the glass under the page reaches, in mm. 0: there is none. `now`: what arrives there in the running piece. */
export const pageGlass = (graph: Graph, now?: Value): number => { const id = pageNode(graph), i = id === undefined ? undefined : graph.nodes[id]!.in?.Glass, v = now ?? (i && 'value' in i ? i.value : undefined); return typeof v === 'number' ? Math.min(400, Math.max(0, v)) : 0; };
/** *Line*, *Solid*…: how everything on the page is drawn. */
export const pageStyle = (graph: Graph): string => { const id = pageNode(graph), s = id === undefined ? undefined : graph.nodes[id]!.set?.Style; return typeof s === 'string' && s ? s : 'Line'; };
