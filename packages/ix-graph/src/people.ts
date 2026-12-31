// *People*: who is on the floor. Where they are is given by the caller (`FrameIn.people`), with the numbers that they have in this visit; here it becomes lists and events.
import { floorToPicture, MOST_PEOPLE, PEOPLE } from '@artlux/ix-contracts';
import type { NodeDef, NumberedPerson, Point, Value } from '@artlux/ix-contracts';
import type { Fire } from './clock.ts';
import { made } from './convert.ts';

/** Who was there in the last image, in metres, and how high the area is: so Units may change while they are there, and *Left* can say where. */
interface Memory { people: { id: number; x: number; y: number }[]; height: number; /** Something has told of people once. Before that nobody knows who came when. */ told: boolean }
export const PEOPLE_CODE: Record<string, Pick<NodeDef<any>, 'create' | 'update' | 'live'>> = {
  [PEOPLE]: { live: true, create: () => null, update: (ctx, _, m: Memory | null) => {
    const area = Object.values(ctx.people ?? {})[0], heard = area?.heard === true, most = Math.min(MOST_PEOPLE, Math.max(1, Math.floor(ctx.set.Most as number || 1))), all = heard ? area.people : [], who = all.slice(0, most), height = area?.height ?? m?.height ?? 1;
    const place = (p: Point, high = height): Point => (ctx.set.Units === 'Millimetres' ? { x: p.x * 1000, y: p.y * 1000 } : floorToPicture(p, high)), list = (kind: 'number' | 'point', f: (p: NumberedPerson) => Value) => made(who.map(f), kind);
    const fire: Fire = [];
    // The first word of the sensor, and the first after a restart: who is there did not come now, and who is not there yet did not go.
    if (m?.told && !ctx.resumed) {
      const before = new Set(m.people.map(p => p.id)), now = new Set(who.map(p => p.id));
      for (const p of m.people) if (!now.has(p.id)) fire.push({ pin: 'Left', data: place(p, m.height) as unknown as Value });
      for (const p of who) if (!before.has(p.id)) fire.push({ pin: 'Entered', data: place(p) as unknown as Value });
    }
    const problem = !ctx.people ? undefined : !area ? 'no sensor yet: on the page Controls, People, simulated people can walk' : !heard ? 'the sensor is silent, so nobody is there' : all.length > most ? `${all.length} people are there, it shows the first ${most}` : undefined;
    return { out: { Count: who.length, Points: list('point', p => place(p) as unknown as Value), Ids: list('number', p => p.id), Speed: list('number', p => p.speed), Direction: list('number', p => p.direction), Duration: list('number', p => Math.max(0, ctx.t - p.since) / 1000), Running: heard },
      memory: { people: who.map(({ id, x, y }) => ({ id, x, y })), height, told: heard || m?.told === true }, fire, ...(problem !== undefined && { problem }) };
  } },
};
