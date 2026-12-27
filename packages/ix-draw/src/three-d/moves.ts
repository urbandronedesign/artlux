// MovePoints: points that move while they stay the same points. It only says how; the sums are in crowd.ts, for the card and for the processor.
import { isRef, type Point, type Value } from '@artlux/ix-contracts';
import type { Ctx, Maker } from '../api.ts';
import { num } from '../core/copies.ts';
import { awayOf, LEAN, MOST_MOVES, MOVES, moveOf } from './crowd.ts';
import { placed } from './entity.ts';
import { found, isPoints, known, moving, pointsOf, type Points } from './points.ts';
import { MOST_IN_ROW, MOST_SPOTS, Trails, type Place } from './spots.ts';

interface State { points: Points | null; /** The last moment, how quick it was then, and what keeps the movement where it is when Speed changes. */ time: number; speed: number; shift: number; trails: Trails; /** When the trails were counted. */ at: number }
/** At Speed 1 a wave passes in four seconds. */
const EVERY = 0.25;
/** All that is wired to Places, one after the other. Places from a 3D scene bring the number of their finger; flat ones lie on the table and have none. */
export function placesOf(ctx: Ctx, v: Value | undefined, strength: Value | undefined): Place[] {
  const out: Place[] = []; let nth = 0; const say = (x: number, y: number, z: number, more: Partial<Place>) => out.push({ x, y, z, strength: num(strength, nth++, 1), ...more });
  for (const x of Array.isArray(v) ? v : v == null ? [] : [v]) {
    const p = isRef(x) ? known(ctx, x, 'A list of places') : x;
    if (isPoints(p)) { const who = isRef(x) ? `${x.run}/${x.node}` : ''; for (let k = 0; k < Math.min(p.count, 64); k++) say(p.m[k * 16 + 12]!, p.m[k * 16 + 13]!, p.m[k * 16 + 14]!, who ? { id: `${who}:${p.ids[k]}` } : {}); continue; }
    const t = placed(x as Value, 0), q = x as Point | null; if (t) { if (found(t)) say(t[12]!, t[13]!, t[14]!, {}); else nth++; } else if (typeof q === 'object' && q !== null && Number.isFinite(q.x) && Number.isFinite(q.y)) say(q.x, 0, q.y, { flat: true });
    if (out.length > 256) break;
  }
  return out;
}
export const movePoints: Maker<State> = {
  use: 'artlux/move-points@1', offToo: true, make: (_, i: Record<string, Value>) => ({ points: null, time: 0, speed: num(i.Speed, 0, 1), shift: 0, trails: new Trails(), at: -1 }), gives: s => s.points,
  update(ctx, s, i) {
    const p = pointsOf(ctx, i.Points), time = num(i.Time, 0, 0), speed = num(i.Speed, 0, 1), kind = Math.max(1, MOVES.indexOf(i.Move as typeof MOVES[number]));
    if (speed !== s.speed) { s.shift += s.time * (s.speed - speed); s.speed = speed; } s.time = time;
    if (!p || i.Enabled === false) { s.points = p; s.trails.clear(); return; }
    if ((p.moves?.length ?? 0) >= MOST_MOVES) { ctx.problem(`Only ${MOST_MOVES} movements after each other are used: this one is left out.`); s.points = p; return; }
    if (kind < LEAN) { s.trails.clear(); s.points = moving(p, moveOf(kind, num(i.Amount, 0, 20), num(i.Scale, 0, 400), num(i.Direction, 0, 0), (time * speed + s.shift) * EVERY)); return; }
    // While nothing moves back nobody asks: then the time since the last word is no time that has passed for a trail.
    const places = placesOf(ctx, i.Places, i.Strength), reach = Math.max(1, num(i.Reach, 0, 200)), now = ctx.now.t, dt = Math.max(0, s.trails.busy ? now - s.at : now === s.at ? 0 : ctx.now.dt) / 1000; s.at = now;
    const spots = s.trails.next(places, dt, Math.max(0, num(i.Return, 0, 1)), reach), row = (p.moves ?? []).reduce((n, m) => n + (m.spots?.count ?? 0), 0);
    if (s.trails.busy) ctx.goOn();
    if (s.trails.left) ctx.problem(`Only ${MOST_SPOTS} places at once can push.`); else if (row + spots.count > MOST_IN_ROW) { spots.count = Math.max(0, MOST_IN_ROW - row); ctx.problem(`Only ${MOST_IN_ROW} places can push in all the MovePoints of one row.`); }
    const list = Array.isArray(i.Strength) ? i.Strength : [i.Strength];
    s.points = moving(p, awayOf(kind, num(i.Amount, 0, 20), reach, spots, list.reduce((n: number, _, k) => Math.max(n, Math.abs(num(i.Strength, k, 1))), 0)));
  },
};
