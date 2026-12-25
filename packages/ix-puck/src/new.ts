// The one door for a new thing: a click in the palette, or a drop on the page. `word` is what the palette carries: `button`, `dial`, `group:Row`, `radial-menu`, `starter:quiz`, `mine:{…}`…
import type { Edit, Id, Part, Point, Project } from '@artlux/ix-contracts';
import { isRing, origin } from './arrange.ts';
import { addGroup, addThing, move, round } from './design.ts';
import type { NewThing } from './design.ts';
import type { Grouping, Thing } from './element.ts';
import { thingsOf } from './layout.ts';
import { addKept, addWidget, isKept, isWidget, settle } from './widgets/add.ts';
import type { Said } from './widgets/add.ts';
import { addStarter } from './widgets/starters.ts';

export const DRAG = 'application/x-artlux-widget';
export interface Put { things: readonly Thing[]; chosen: readonly Id[]; /** The chosen group: a click goes into it. */ into: Id | null; /** Where it was dropped, mm. */ at?: Point | undefined }
const read = (s: string): unknown => { try { return JSON.parse(s); } catch { return null; } };
/** What of it takes the place where it was dropped: all of it when it is one thing or one group. */
const own = (...a: Parameters<typeof addKept>): { edits: Edit[]; id: Id } & Said => { const r = addKept(...a); return { edits: r.edits, id: r.ids[0] ?? '', note: r.note }; };
const ROUND = ['Ring', 'Arc'], PLAIN = ['button', 'dial', 'slider', 'label', 'picture'];
/** `note`: what the author should be told when it is added. */
export function create(project: Project, part: Part, page: string, word: string, { things, chosen, into, at }: Put): { edits: Edit[]; id: Id } & Said | null {
  if (word.startsWith('starter:')) { const s = addStarter(project, part, page, word.slice(8)); return s && { edits: s.edits, id: s.ids[0]! }; }
  const mine = word.startsWith('mine:') ? read(word.slice(5)) : null;
  const layout = word.startsWith('group:') ? word.slice(6) as Grouping['layout'] : null;
  if (!layout && !PLAIN.includes(word) && !isWidget(word) && !isKept(mine)) return null;
  // Dropped into a group, it stands in it. The innermost one: it comes last.
  const inside = (t: Thing) => !!t.group && !ROUND.includes(t.group.layout) && !!at && Math.abs(at.x - t.x) <= t.w / 2 + 4 && Math.abs(at.y - t.y) <= t.h / 2 + 4, group = at ? things.filter(inside).at(-1) : things.find(t => t.node === into);
  // Several are chosen: a click on a group goes around them.
  if (layout && !at && chosen.length > 1) return addGroup(part, page, layout, things, chosen);
  const r: { edits: Edit[]; id: Id } & Said = layout ? addGroup(part, page, layout, things, []) : isKept(mine) ? own(project, part, page, mine, group?.node) : isWidget(word) ? addWidget(project, part, page, word, group?.node) : addThing(project, part, page, word as NewThing, group?.node), made = r.edits.find(e => e.do === 'addNode' && e.id === r.id);
  if (made?.do !== 'addNode' || !r.id) return r;
  // A Dial is of the four first ones, but a ring like the others: it finds its place as they do.
  if (word === 'dial') { const { Size: _, ...bare } = made.node.set ?? {}, s = settle(project, part.graph, r.id, { ...made.node, set: bare }); made.node = s.node; r.note = s.note; }
  const set = { ...made.node.set }, around = isRing(thingsOf(project, { nodes: { [r.id]: made.node }, wires: [] }, page)[0] ?? {}), stands = !around && !ROUND.includes(set.Layout as string);
  if (layout && group && stands) set.In = group.node;
  if (at && stands && (!group || group.group!.layout === 'Free')) {
    const o = origin(things, group?.node);
    set.Place = { x: round(at.x - o.x) || 0.1, y: round(at.y - o.y) };
    // The others stay where one sees them, as with a first drag.
    r.edits.unshift(...move(part.id, things, [], 0, 0));
  }
  made.node = { ...made.node, set };
  return r;
}
