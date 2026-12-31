// *People* and *Hands*: who is on the floor, and whose hand is on the wall. Where they are is given by the caller (`FrameIn.people`), with the numbers
// that they have in this visit; here it becomes lists and events.
import { floorToPicture, HANDS, MOST_PEOPLE, PEOPLE } from '@artlux/ix-contracts';
import type { NodeCtx, NodeDef, NumberedArea, NumberedPerson, Point, Transform, Value } from '@artlux/ix-contracts';
import type { Fire } from './clock.ts';
import { made } from './convert.ts';
import { placed } from './placed.ts';
import { areaFor } from './where.ts';

/** Who was there in the last image, in metres, and how high the area is: so Units may change while they are there, and whoever went can be said where. */
interface Memory { people: { id: number; x: number; y: number; at?: Point }[]; height: number; /** Something has told of people once. Before that nobody knows who came when. */ told: boolean }
/** A thing that stands at a place and looks the way `direction` says (0 is up, clockwise): as *Transform (SRT)* `[2D]` with `At` and `Rotation`. */
export const standing = (at: Point, direction: number): Transform => placed(undefined, [1, 1, 1, 0, direction, 0, 0, 0, 0], at, true) as Transform;

/** What both nodes give: the lists of those in the area, and who came and went. `events`: what the node calls the two. */
function crowd(ctx: NodeCtx, m: Memory | null, kind: 'people' | 'touch', events: [comes: string, goes: string]) {
  const { area, problem: why, quiet } = areaFor(ctx, kind), heard = area?.heard === true, most = Math.min(MOST_PEOPLE, Math.max(1, Math.floor(ctx.set.Most as number || 1))), all: NumberedArea['people'] = heard ? area.people : [], who = all.slice(0, most), height = area?.height ?? m?.height ?? 1;
  const mm = ctx.set.Units === 'Millimetres', place = (p: Point & { at?: Point }, high = height): Point => (mm ? { x: p.x * 1000, y: p.y * 1000 } : p.at ? { ...p.at } : floorToPicture(p, high)), list = (of: 'number' | 'point' | 'transform', f: (p: NumberedPerson) => Value) => made(who.map(f), of);
  const fire: Fire = [];
  // The first word of the sensor, and the first after a restart: who is there did not come now, and who is not there yet did not go.
  if (m?.told && !ctx.resumed) {
    const before = new Set(m.people.map(p => p.id)), now = new Set(who.map(p => p.id));
    for (const p of m.people) if (!now.has(p.id)) fire.push({ pin: events[1], data: place(p, m.height) as unknown as Value });
    for (const p of who) if (!before.has(p.id)) fire.push({ pin: events[0], data: place(p) as unknown as Value });
  }
  const problem = why ?? (all.length > most ? `${all.length} ${kind === 'touch' ? 'hands' : 'people'} are there, it shows the first ${most}` : undefined);
  return {
    height, mm, place, list,
    out: { Count: who.length, Points: list('point', p => place(p) as unknown as Value), Ids: list('number', p => p.id), Duration: list('number', p => Math.max(0, ctx.t - p.since) / 1000), Running: heard },
    memory: { people: who.map(({ id, x, y, at }) => ({ id, x, y, ...(at && { at }) })), height, told: heard || m?.told === true },
    rest: { fire, ...(problem !== undefined && { problem }), ...(quiet && { quiet }) },
  };
}

export const PEOPLE_CODE: Record<string, Pick<NodeDef<any>, 'create' | 'update' | 'live'>> = {
  [PEOPLE]: { live: true, create: () => null, update: (ctx, _, m: Memory | null) => {
    const c = crowd(ctx, m, 'people', ['Entered', 'Left']);
    return { out: { ...c.out, Speed: c.list('number', p => p.speed), Direction: c.list('number', p => p.direction), Size: c.list('number', p => (p.size ?? 0) * (c.mm ? 1000 : 1000 / c.height)), Transforms: c.list('transform', p => standing(c.place(p), p.direction)) }, memory: c.memory, ...c.rest };
  } },
};
// Its place among the nodes of the category is in tracking.ts.
export const HANDS_CODE: Record<string, Pick<NodeDef<any>, 'create' | 'update' | 'live'>> = {
  [HANDS]: { live: true, create: () => null, update: (ctx, _, m: Memory | null) => { const c = crowd(ctx, m, 'touch', ['Comes', 'Goes']); return { out: c.out, memory: c.memory, ...c.rest }; } },
};
