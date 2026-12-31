// *TriggerZone*: the zones of ArtLux Show (plugins/lidar-tracking/src/zones.ts), for one place. The wait is one for the whole zone, so two people
// who hand over do not end it: a run begins when enough people are inside, a gap shorter than Out After does not end it, and Inside goes on when the
// run is In After old. It is empty from the moment it is watched, not only after a first visitor.
import { floorToPicture, TRIGGER_ZONE, ZONE_SIZE } from '@artlux/ix-contracts';
import type { NodeDef, Point, Value } from '@artlux/ix-contracts';
import type { Fire } from './clock.ts';
import { areaFor } from './where.ts';
import { hits } from './zone.ts';

/** `run`: since when enough have been there without a break longer than Out After. `seen`: when enough were there last. `inside` and `empty`: since
 *  when the zone is so, and one of the two is null. `told`: something has told of people once: before that nobody knows who came when. */
interface Memory { told: boolean; run: number | null; seen: number; inside: number | null; empty: number | null }
/** Numbers of a kept visit are compared with the clock: a memory of an older form, or none, is a new zone. */
const kept = (m: Memory | null): m is Memory => !!m && typeof m === 'object' && typeof m.seen === 'number' && (m.inside === null) !== (m.empty === null);
const OFF = { Inside: false, Count: 0, Stays: false, 'Long Empty': false, Empty: false, Time: 0, 'Empty Time': 0 };

export const TRIGGER_ZONE_CODE: Record<string, Pick<NodeDef<any>, 'create' | 'update' | 'live'>> = {
  [TRIGGER_ZONE]: { live: true, create: () => null, update: (ctx, i, m: Memory | null) => {
    // Off is not empty: all switches are off, so nothing fires for a zone that nobody asks. On again it is like a new one.
    if (i.Enabled === false) return { out: { ...OFF }, memory: null };
    const { area, problem: why, quiet } = areaFor(ctx, 'people'), t = ctx.t, rect = ctx.set.Shape !== 'Circle';
    const many = Array.isArray(i.At), at = (many ? (i.At as Value[])[0] : i.At) as unknown as Point | undefined, w = (i.Width as number) / 2, h = rect ? (i.Height as number) / 2 : w;
    const count = !at || !area?.heard ? 0 : area.people.filter(p => hits(p.at ?? floorToPicture(p, area.height), at, w, h, rect, 0)).length;
    const enough = count >= Math.max(1, Math.floor((i['People Needed'] as number) || 1)), heard = area?.heard === true, inMs = (i['In After'] as number) * 1000, outMs = (i['Out After'] as number) * 1000;
    const fire: Fire = [];
    let n: Memory;
    if (!kept(m) || ctx.resumed) n = { told: heard, run: enough ? t : null, seen: enough ? t : 0, inside: enough ? t : null, empty: enough ? null : t };
    // The first word of the sensor: who is there did not come now.
    else if (!m.told && heard && enough && m.inside === null) n = { told: true, run: t, seen: t, inside: t, empty: null };
    else {
      n = { ...m, told: m.told || heard };
      if (enough) { n.seen = t; n.run ??= t; } else if (n.run !== null && t - n.seen >= outMs - 1e-6) n.run = null;
      if (n.inside === null && n.run !== null && t - n.run >= inMs - 1e-6) { n.inside = t; n.empty = null; fire.push({ pin: 'Comes' }); }
      else if (n.inside !== null && n.run === null) { n.inside = null; n.empty = t; fire.push({ pin: 'Goes' }); }
    }
    const inside = n.inside !== null, time = n.inside === null ? 0 : (t - n.inside) / 1000, gone = n.empty === null ? 0 : (t - n.empty) / 1000;
    const problem = why ?? (many ? 'At is a list, and this is one place: it takes the first. For many places take HitZone' : undefined);
    return { out: { Inside: inside, Count: count, Stays: inside && time >= (i['Stay For'] as number) - 1e-9, 'Long Empty': !inside && gone >= (i['Empty For'] as number) - 1e-9, Empty: !inside, Time: time, 'Empty Time': gone },
      memory: n, fire, ...(problem !== undefined && { problem }), ...(quiet && { quiet }) };
  } },
};
