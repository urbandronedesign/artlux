// *Person*: whom of those who are there the node means, and what it keeps of them while they are away. The place of each is given by the numbering (ix-play), never by a node.
import { floorToPicture, MOST_PEOPLE, PERSON } from '@artlux/ix-contracts';
import type { NodeDef, NumberedPerson, Point, Value } from '@artlux/ix-contracts';
import { cosSin } from './circle.ts';
import type { Fire } from './clock.ts';
import { made } from './convert.ts';
import { areaFor } from './where.ts';

// T1: standing()
const standing = (at: Point, direction: number) => { const [c, s] = cosSin(direction); return { kind: 'transform' as const, m: [c + 0, 0, s + 0, 0, 0, 1, 0, 0, -s + 0, 0, c + 0, 0, at.x + 0, 0, at.y + 0, 1] }; };

/** One of the node: whom it looks for (`key`: the place or the number, with *Nearest* where it stands in the list), and what was last known of them. `id` 0: nobody has been there yet. */
interface Slot extends Point { key: number; here: boolean; id: number; direction: number; speed: number; duration: number; distance: number }
/** `there`: the numbers of all who were in the area, chosen or not: so an input that changes is not taken for somebody who comes or goes. `told`: something has told of people once. */
interface Memory { slots: Slot[]; there: number[]; told: boolean }
const nobody = (key: number): Slot => ({ key, here: false, id: 0, x: 0, y: 0, direction: 0, speed: 0, duration: 0, distance: 0 });
const isPoint = (v: unknown): v is Point => typeof (v as Point | null)?.x === 'number' && typeof (v as Point).y === 'number';
/** Another one must be so much nearer, or *Nearest* would hop between two who are equally near. */
const NEARER = 0.9;

export const PERSON_CODE: Record<string, Pick<NodeDef<any>, 'create' | 'update' | 'live'>> = {
  [PERSON]: { live: true, create: () => null, update: (ctx, i, kept: Memory | null) => {
    const m = Array.isArray(kept?.slots) && Array.isArray(kept.there) ? kept : null;
    const { area, problem } = areaFor(ctx, 'people'), heard = area?.heard === true, all = heard ? area.people : [];
    const choose = ctx.set.Choose === 'Number' || ctx.set.Choose === 'Nearest' ? ctx.set.Choose : 'Place', asked = choose === 'Place' ? i.Place : choose === 'Number' ? i.Number : i.At;
    const list = Array.isArray(asked), keys = (list ? asked as unknown[] : [asked]).slice(0, MOST_PEOPLE), reach = Number(i.Reach) || 0;
    const place = (p: NumberedPerson): Point => (p.at ? p.at : floorToPicture(p, area!.height));
    // Matched by what is asked for, not by where it stands in the list: when the list is Ids, all move up as somebody leaves.
    const before = new Map<number, Slot[]>(); for (const s of m?.slots ?? []) (before.get(s.key) ?? before.set(s.key, []).get(s.key)!).push(s);
    const there = new Set(m?.there ?? []), now = new Set(all.map(p => p.id)), fire: Fire = [], tell = m?.told === true && !ctx.resumed;
    const event = (pin: 'Comes' | 'Goes', s: Slot) => { if (tell) fire.push({ pin, data: { x: s.x, y: s.y } as unknown as Value }); };
    const slots = keys.map((v, k) => {
      const key = choose === 'Nearest' ? k : Math.floor(Number(v)), was = before.get(key)?.shift();
      let found: NumberedPerson | undefined, far = 0;
      if (choose === 'Nearest') {
        if (isPoint(v)) {
          const off = (p: NumberedPerson) => { const q = place(p); return Math.hypot(q.x - v.x, q.y - v.y); }, within = (d: number) => !reach || d <= reach;
          const held = was?.here ? all.find(p => p.id === was.id) : undefined;
          let best: NumberedPerson | undefined, least = Infinity; for (const p of all) { const d = off(p); if (d < least && within(d)) { best = p; least = d; } }
          const mine = held ? off(held) : Infinity;
          if (held && within(mine) && !(least < mine * NEARER)) { found = held; far = mine; } else if (best) { found = best; far = least; }
        }
      // Who has no place (told by hand, in a test) has the one that they have in the list.
      } else found = choose === 'Number' ? all.find(p => p.id === key) : all.find((p, n) => (p.place ?? n) === key);
      const s: Slot = found
        ? { key, here: true, id: found.id, ...place(found), direction: area!.touch ? 0 : found.direction, speed: found.speed, duration: Math.max(0, ctx.t - found.since) / 1000, distance: far }
        : { ...(was ?? nobody(key)), key, here: false };
      if (was) {
        if (was.here && !s.here) event('Goes', was);
        else if (!was.here && s.here) event('Comes', s);
        // One who left and one who took the place in the same image: two visits, as *People* says. From one who is still there to another, nothing fires.
        else if (choose === 'Place' && s.here && was.id !== s.id && !now.has(was.id)) { event('Goes', was); event('Comes', s); }
      } else if (s.here && !there.has(s.id)) event('Comes', s);
      return s;
    });
    // What is no longer asked for, such as a number that left Ids with its visitor.
    for (const l of before.values()) for (const s of l) if (s.here && !now.has(s.id)) event('Goes', s);
    const give = (kind: 'number' | 'switch' | 'point' | 'transform', f: (s: Slot) => Value): Value => (list ? made(slots.map(f), kind) : f(slots[0]!));
    return {
      out: {
        Here: give('switch', s => s.here), At: give('point', s => ({ x: s.x, y: s.y })), Transform: give('transform', s => standing(s, s.direction) as unknown as Value),
        Direction: give('number', s => s.direction), Speed: give('number', s => s.speed), Duration: give('number', s => s.duration), Number: give('number', s => s.id), Distance: give('number', s => s.distance),
      },
      memory: { slots, there: [...now], told: heard || m?.told === true }, fire, ...(problem !== undefined && { problem }),
    };
  } },
};
