// *TrackingPicture*: the graph tells the page who is there, and the page draws (ix-draw two-d/tracking-picture.ts). The tails are the page's.
// It hears the sensor, so it is not in STEADY (library.ts): it is asked in each image, with no input changed. What it remembers is what the page
// was told last: the same object as long as nobody moves, so that the page is not told again (evaluate.ts).
import { MOST_PEOPLE, floorToPicture, TRACKING_PICTURE } from '@artlux/ix-contracts';
import type { NodeDef, TrackedDot, Value } from '@artlux/ix-contracts';
import { alike } from './alike.ts';
import { drawCode } from './draw.ts';
import { areaFor } from './where.ts';

const to = (v: number, step: number): number => Math.round(v / step) * step + 0;
let code: Pick<NodeDef<any>, 'update'> | undefined;
export const TRACKING_PICTURE_CODE: Record<string, Pick<NodeDef<any>, 'create' | 'update' | 'live'>> = {
  [TRACKING_PICTURE]: { live: true, create: () => null, update: (ctx, i, m: TrackedDot[] | null) => {
    const { area, problem } = areaFor(ctx, 'people'), height = area?.height ?? 1;
    // Rounded: what nobody can see is no news for the page.
    const now = (area?.heard ? area.people.slice(0, MOST_PEOPLE) : []).map((p): TrackedDot => { const at = p.at ?? floorToPicture(p, height); return [p.id, to(at.x, 0.125), to(at.y, 0.125), to(p.direction, 1), area!.touch ? 0 : to(p.speed, 0.0625)]; });
    const { out } = (code ??= drawCode(TRACKING_PICTURE)).update(ctx, i, null);
    return { out, memory: (m && alike(m, now) ? m : now) as unknown as Value, ...(problem !== undefined && { problem }) };
  } },
};
