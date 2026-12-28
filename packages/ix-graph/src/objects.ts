// *TableObject*: a thing on the table that is no puck. Where it stands is given by the caller (`FrameIn.objects`); here it becomes a place, an angle and events.
import { NEAR_MM, PICTURE_UNITS, pictureOf, TABLE_OBJECT } from '@artlux/ix-contracts';
import type { Ms, NodeDef, Point } from '@artlux/ix-contracts';
import type { Fire } from './clock.ts';
import { own } from './convert.ts';

type Code<M> = Pick<NodeDef<M>, 'create' | 'update' | 'live'>;
/** From one angle to the next, the short way round. */
export const shortWay = (from: number, to: number): number => ((to - from) % 360 + 540) % 360 - 180;
/** A thing that stands still trembles a little: less than this is no movement. */
const STILL_MM = 2, STILL_DEGREES = 2, REST_MS = 400;
interface Seen { here: boolean; at: Point; angle: number; /** Degrees since it was put down. */ turned: number; /** Where it last stood still, and when it moved last. */ rest: Point & { turned: number }; moved: Ms | null }

export const OBJECTS_CODE: Record<string, Code<any>> = {
  [TABLE_OBJECT]: {
    create: () => null,
    update(ctx, _, m: Seen | null) {
      const id = typeof ctx.set.Object === 'string' ? ctx.set.Object : '', pose = id ? ctx.objects?.find(o => o.object === id) : undefined, was = m?.here ?? pose !== undefined, fire: Fire = [];
      let now: Seen = m ?? { here: false, at: { x: 0, y: 0 }, angle: 0, turned: 0, rest: { x: 0, y: 0, turned: 0 }, moved: null };
      if (pose) {
        const at = { x: pose.at.x, y: pose.at.y }, angle = ((pose.angle % 360) + 360) % 360, turned = now.here ? now.turned + shortWay(now.angle, angle) : 0;
        const still = now.here && Math.hypot(at.x - now.rest.x, at.y - now.rest.y) <= STILL_MM && Math.abs(turned - now.rest.turned) <= STILL_DEGREES;
        now = { here: true, at, angle, turned, rest: still ? now.rest : { ...at, turned }, moved: !now.here ? null : still ? now.moved : ctx.t };
      } else if (now.here) now = { ...now, here: false, moved: null };
      if (!was && now.here) fire.push({ pin: 'Placed' });
      if (was && !now.here) fire.push({ pin: 'Lifted' });
      const size = pose && own(ctx.things, id), reach = NEAR_MM + (size ? Math.max(size.width, size.depth) / 2 : 0);
      // It remembers mm: so Units may change while the thing is away.
      return { out: { Here: now.here, At: ctx.set.Units === PICTURE_UNITS ? pictureOf(ctx.table).to(now.at) : now.at, Angle: now.angle, Turns: now.turned / 360, Moving: now.moved !== null && ctx.t - now.moved < REST_MS,
        Near: now.here && ctx.touches.some(f => Math.hypot(f.x - now.at.x, f.y - now.at.y) <= reach) }, memory: now, fire };
    },
  },
};
