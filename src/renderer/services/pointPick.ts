// G1-3 (plans/engine-g-gaussian-splats.md) — PICKING POINTS for the scanned venue's tools (scale by two points, align
// to the venue). While a tool asks for a point, a click on a scan (SplatObject) or a venue model (ModelObject) is
// REPORTED here instead of selecting; the panel that started the pick gets the world point, the model it landed on and
// that point in the model's own coordinates. A module store (useSyncExternalStore), not React state: the 3D objects and
// the panel live in different trees.
//
// Also the scans' PREVIEW POINTS by model id (their own coordinates) — what "Level to floor" and "Fit crop" compute
// from — published by SplatObject when its preview is built.

export type PickKind = 'splat' | 'mesh';
export interface Picked { world: [number, number, number]; local: [number, number, number]; modelId: string; kind: PickKind }
interface Ask { want: PickKind; modelId?: string; prompt: string; onPick: (p: Picked) => void }

let ask: Ask | null = null;
// The DOM event of the last click taken (see take).
let lastEvent: Event | null = null;
const subs = new Set<() => void>();
const emit = () => { for (const f of subs) f(); };

export const pointPick = {
  /** Ask for one point on a scan or a venue mesh (`modelId`: only that model). Replaces any pick in progress. */
  start(a: Ask) { ask = a; emit(); },
  stop() { if (ask) { ask = null; emit(); } },
  current(): Ask | null { return ask; },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  /** A click on a model: true when it was a pick (the caller then neither selects nor propagates). */
  take(e: any, modelId: string, kind: PickKind, toLocal: (w: [number, number, number]) => [number, number, number]): boolean {
    // ONE physical click, ONE pick. r3f delivers a click once per object the ray hits — a scan's preview is thousands of
    // little solids, several under one pointer — and the pick that answers the first starts the next ask, which the same
    // click's next hit then answered too: one click counted twice (point 1 → point 3), a plane through two near-
    // identical points (the first real three-click floor). The click's own event object tells them apart.
    if (e.nativeEvent && e.nativeEvent === lastEvent) { e.stopPropagation(); return true; }
    if (!ask || ask.want !== kind || (ask.modelId && ask.modelId !== modelId)) return false;
    lastEvent = e.nativeEvent ?? null;
    // An orbit is not a click (r3f fires onClick on any press/release pair over the object).
    if (e.delta > 2) return true;
    e.stopPropagation();
    const world: [number, number, number] = [e.point.x, e.point.y, e.point.z];
    const a = ask;
    ask = null;
    emit();
    a.onPick({ world, local: toLocal(world), modelId, kind });
    return true;
  },
};

const previews = new Map<string, Float32Array>();
export const splatPreviews = {
  set(id: string, pts: Float32Array | null) { if (pts) previews.set(id, pts); else previews.delete(id); emit(); },
  get(id: string): Float32Array | undefined { return previews.get(id); },
};

// G1-3b: MARKERS on the points a tool has picked so far (world coordinates) — what makes picking three floor points a
// visual act: each click leaves a dot where it landed, so a slip is seen before Apply. Simulator3D's PickMarks draws them.
let marks: [number, number, number][] = [];
export const pickMarks = {
  set(list: [number, number, number][]) { marks = list; emit(); },
  clear() { if (marks.length) { marks = []; emit(); } },
  get(): [number, number, number][] { return marks; },
};
