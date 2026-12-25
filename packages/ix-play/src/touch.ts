// What a hand can do on the table: which page each puck shows, and what can be touched. One rule for the app, for the simulated table and for Claude.
import { hasItems, itemsOf, itemValue, LIBRARY, WRITES } from '@artlux/ix-contracts';
import type { FrameResult, Hand, Id, Point, Project, PuckId, Run, RunId, TableSettings, TouchFrame, Value, ValueKind, Visit } from '@artlux/ix-contracts';
import { tableSettings } from '@artlux/ix-table';

/** A button, a dial or a widget that a visitor sees now, and what the app needs to draw it and to answer with a Hand. */
export interface Touchable {
  run: RunId; puck: PuckId; node: Id;
  /** What the visitor reads. Never the id. */
  name: string;
  /** `dial`: all that write a number. `items`: a menu, whatever it looks like. `pad`: writes a point. */
  kind: 'button' | 'dial' | 'items' | 'toggle' | 'pad';
  /** What it writes. Absent: none is chosen yet; a menu then only fires its events. */
  channel?: Id;
  /** What can be pressed on it, as the author wrote them, in their order. Each is the name of its event output. */
  items?: string[];
  /** A carousel: only the card in front can be tapped. The others come by turning the puck. */
  front?: string;
}
const own = <T>(r: Record<string, T> | undefined, k: string): T | undefined => (r && Object.hasOwn(r, k) ? r[k] : undefined);
const nodesOf = (project: Project, r: Run) => Object.entries((r.puck !== undefined && r.part.startsWith('puck:') && own(project.pucks, r.part.slice(5))?.graph.nodes) || {}).sort(([a], [b]) => (a < b ? -1 : 1));

/** The page around the puck of this run. Null: it has none, or the puck is not here. */
export function shownPage(project: Project, visit: Visit, values: FrameResult['values'], run: Run): string | null {
  const ui = run.puck !== undefined && visit.pucks[run.puck]?.here && nodesOf(project, run).find(([, n]) => n.use === 'artlux/puck-page@1'), shown = ui && own(values, `${run.id}/${ui[0]}`)?.['Puck UI'];
  return shown && typeof shown === 'object' && 'page' in shown ? shown.page : null;
}
const KIND: Partial<Record<ValueKind, Touchable['kind']>> = { number: 'dial', switch: 'toggle', point: 'pad' };
/** Not shown itself, or in a group that is not. A group counts only on the same page, as where it is drawn. */
function hides(nodes: ReturnType<typeof nodesOf>, values: FrameResult['values'], run: RunId, node: Id, page: string): boolean {
  let id: Id | undefined = node;
  // A project edited by hand may have a group in itself.
  for (let k = 0; id !== undefined && k < 10; k++) {
    if (own(values, `${run}/${id}`)?.Show === false) return true;
    const up: Value | undefined = nodes.find(([n]) => n === id)?.[1].set?.In;
    id = nodes.find(([n, x]) => n === up && x.use === 'artlux/group@1' && (x.set?.['On Page'] || page) === page)?.[0];
  }
  return false;
}
/** What *Show* hides or *Enabled* stops cannot be touched. `visit` and `values` must be of the same image: those of `PlayOut`. A button in a block is not here: see `blockButtons`. */
export function touchable(project: Project, visit: Visit, values: FrameResult['values']): Touchable[] {
  return Object.values(visit.runs).sort((a, b) => a.id - b.id).flatMap(r => {
    const page = shownPage(project, visit, values, r);
    return page === null ? [] : nodesOf(project, r).flatMap(([node, n]): Touchable[] => {
      const items = hasItems(n.use), writes = own(WRITES as Record<string, ValueKind>, n.use), kind = n.use === 'artlux/button@1' ? 'button' : items ? 'items' : writes ? KIND[writes]! : null, on = n.set?.['On Page'] || page, channel = n.set?.Channel, now = own(values, `${r.id}/${node}`);
      return kind && on === page && !hides(nodesOf(project, r), values, r.id, node, page) && now?.Enabled !== false ? [{ run: r.id, puck: r.puck!, node, name: (kind === 'button' && typeof now?.Text === 'string' && now.Text) || n.name || LIBRARY[n.use]!.name, kind, ...(kind !== 'button' && typeof channel === 'string' && channel !== '' && { channel }),
        ...(items && { items: itemsOf(n.set?.Items).items }), ...(n.use === 'artlux/carousel@1' && typeof now?.Chosen === 'string' && { front: now.Chosen }) }] : [];
    });
  });
}

/** A button of a block, or of the piece itself: it lies on the table, around no puck. */
export interface BlockButton { run: RunId; node: Id; name: string }
/**
 * The buttons that lie on the table now: each copy of a block that plays has its own. What *Show* hides is not here, nor what stands in a block
 * inside a puck UI: nothing shows that. None without a *Table*.
 */
export function blockButtons(project: Project, visit: Visit, values: FrameResult['values']): BlockButton[] {
  if (!Object.values(project.root.nodes).some(n => n.use === 'artlux/table@1')) return [];
  const ofPuck = (r: Run | undefined): boolean => { for (let k = 0; r && k < 100; k++) { if (r.puck !== undefined || r.part.startsWith('puck:')) return true; r = r.parent === null ? undefined : visit.runs[r.parent]; } return false; };
  return Object.values(visit.runs).sort((a, b) => a.id - b.id).flatMap(r => {
    const graph = r.part === 'root' ? project.root : r.part.startsWith('block:') ? own(project.blocks, r.part.slice(6))?.graph : undefined;
    return !graph || ofPuck(r) ? [] : Object.entries(graph.nodes).sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([node, n]): BlockButton[] => {
      const now = own(values, `${r.id}/${node}`);
      return n.use === 'artlux/button@1' && now && now.Show !== false ? [{ run: r.id, node, name: (typeof now.Text === 'string' && now.Text) || n.name || LIBRARY[n.use]!.name }] : [];
    });
  });
}

/**
 * What a hand does on it, for the app and for a simulated visit alike. `item`: that one is tapped. `to`: it is brought to this value (a dial, a pad), to true or
 * false (a toggle), or to this item (a carousel that is turned). A text: it is not possible, and why.
 */
export function handsOf(project: Project, thing: Touchable, does: { item?: string; to?: Value }): (Hand extends infer H ? (H extends unknown ? Omit<H, 't'> : never) : never)[] | string {
  const { run, node, puck, kind, items = [] } = thing, c = thing.channel === undefined ? undefined : own(project.channels, thing.channel), press = (pin: string) => ({ kind: 'press' as const, run, node, pin }), turn = (value: Value) => ({ kind: 'turn' as const, channel: thing.channel!, value, puck });
  if (kind === 'button') return [press('Pressed')];
  if (kind === 'items') {
    const item = does.item ?? does.to, list = items.map(i => `"${i}"`).join(', ');
    if (typeof item !== 'string' || !items.includes(item)) return `${typeof item === 'string' ? `there is no item "${item}"` : 'say which item'}: ${list}`;
    if (does.item !== undefined && thing.front !== undefined && thing.front !== item) return `"${thing.front}" is in front: turn it to "${item}" first`;
    if (does.item === undefined && !c) return 'it writes no channel: only the puck turns it';
    return [...(does.item !== undefined ? [press(item)] : []), ...(c ? [turn(itemValue(items, item, c.kind))] : [])];
  }
  if (!c) return 'it writes no channel yet: set its setting "Channel"';
  const to = kind === 'toggle' && does.to === undefined ? null : does.to, point = (v: Value | undefined): v is Point => typeof v === 'object' && v !== null && 'x' in v && 'y' in v && typeof v.x === 'number' && typeof v.y === 'number';
  if (kind === 'toggle' ? typeof to !== 'boolean' : kind === 'pad' ? !point(to) : typeof to !== 'number') return `it needs ${kind === 'toggle' ? 'true or false' : kind === 'pad' ? 'a point, as {"x": 0.5, "y": 0.5}' : 'a number'}`;
  return [turn(to!)];
}

/** The simulated table: the printed pucks 1 and 2, as on the real one. Its wait is no multiple of a frame, so it ends in the same image at 30 and at 60 images per second. */
export const TEST_TABLE: TableSettings = { ...tableSettings(), keepMs: 990 };
/** The three feet of one of them, as the table would report them. `x`, `y`: the middle of its disc in mm; degrees, clockwise, 0 = its front to the top. */
export function testFeet(puck: PuckId, x: number, y: number, angle = 0, table = TEST_TABLE): TouchFrame['points'] {
  const r = angle * Math.PI / 180, cos = Math.cos(r), sin = Math.sin(r);
  return table.pucks.find(s => s.puck === puck)!.feet.map((f, i) => ({ id: puck * 100 + i, x: x + f.x * cos - f.y * sin, y: y + f.x * sin + f.y * cos }));
}
