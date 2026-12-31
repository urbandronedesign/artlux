// Which pages are on the table in this image. Asked 60 times a second, so an answer that has not changed is the same object: nothing is then drawn again.
import type { FrameResult, Id, NumberedPeople, Project, PuckId, PuckPose, RunId, Value, Visit } from '@artlux/ix-contracts';
import { shownPage } from '@artlux/ix-play';
import { facesOn, nearestSide, pageAngle, pageColour, pageGlass, pageNode, pageStyle, SIDES, sidesFor, thingsOf } from './layout.ts';
import type { Faces, Side, Table, Thing } from './layout.ts';
import { inside, isRing } from './arrange.ts';
import { together } from './pair.ts';
import type { Placed } from './pair.ts';

/** One image of the running piece: `PlayOut` as it is. */
export interface Frame { visit: Visit; values: FrameResult['values']; pucks: readonly PuckPose[]; /** More than two lie on the table: these get no page yet. */ waiting?: readonly PuckPose[]; people?: NumberedPeople }
export interface Feed { readonly now: Frame | null; push: (f: Frame | null) => void; subscribe: (fn: (f: Frame | null) => void) => () => void }
/** Made once by whoever runs the piece; a push renders nothing by itself. */
export function createFeed(): Feed {
  const fns = new Set<(f: Frame | null) => void>();
  let now: Frame | null = null;
  return { get now() { return now; }, push(f) { now = f; for (const fn of [...fns]) fn(f); }, subscribe(fn) { fns.add(fn); return () => { fns.delete(fn); }; } };
}

export interface Shown { run: RunId; puck: PuckId; part: Id; page: string; things: Thing[]; colour: ReturnType<typeof pageColour>; faces: Faces; side: Side; style: string; glass: number; /** No room beside the other puck: only its thin line is drawn. */ waits: boolean }
/** Numbers that say how a dial is read: they change how wide its number is. */
const READS = new Set(['Lowest', 'Highest']);
/** Of the values of a node only what may change its size or its look; the other numbers move all the time, and `paint` shows them. It shows the chosen item too, and what the logic chooses is seen there: a card turned by the puck must not draw the whole page again. */
const shapeOf = (v: Record<string, Value>) => Object.entries(v).flatMap(([k, x]) => ((typeof x === 'number' && !READS.has(k)) || k === 'Chosen' || k === 'Choose' ? [] : [k, x]));
/** A puck is carried when it leaves its place by more than this, and lies again after so long without that. */
const MOVES_MM = 3, MOVES_DEGREES = 4, RESTS_MS = 200, /** While it is carried a page finds new places at most this often. */ AGAIN_MS = 100;
const turn = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
export interface Asked {
  /** The clock of who asks, in ms. Without it, 60 images a second. */
  t?: number | undefined;
  /** Runs that a finger holds: nothing on their pages moves. */
  held?: ReadonlySet<RunId> | undefined;
  /** For a picture: each puck lies where it is now. */
  still?: boolean | undefined;
  /** Only the first page of this puck UI, as if the other puck were not there. */
  only?: Id | undefined;
}

/**
 * `memory` is only which way each page faces, chosen when its puck landed, where the pucks lay last, and what was computed last. Lost, it is made again, and pucks that lie still get the same pages.
 * While a puck is carried, no page changes its places: neither its own nor the one it passes. They are chosen when it lies.
 * But when something on its own page would leave the table, that page is arranged at once. The new places stay until something leaves again, or it lies: so nothing goes to and fro at the edge.
 */
export function createShown() {
  interface Lies { ref: { x: number; y: number; angle: number }; since: number; carried: boolean; /** Where the page was last arranged for. */ at: { x: number; y: number }; angle: number; /** When that was while it was carried, and how many things stood off the table even so: no place helps those. */ fled: number; off: number | null }
  interface Kept { project: Project; page: string; bare: Thing[]; out: Shown }
  let kept = new Map<RunId, Kept>(), list: Shown[] = [], placed: { key: string; bare: Thing[][]; out: Placed[] } | null = null, count = 0;
  const sides = new Map<RunId, Side>(), /** The moment its puck came back, if it was away. */ came = new Map<RunId, number | undefined>(), lies = new Map<RunId, Lies>();
  return (project: Project, f: Frame | null, table: Table, where: readonly Side[] = SIDES, { t = count * 1000 / 60, held, still, only }: Asked = {}): Shown[] => {
    count++;
    const next: { run: RunId; same: boolean; bare: Thing[]; content: string; lie: Lies; now: Omit<Shown, 'things' | 'waits'> }[] = [];
    for (const run of f ? Object.values(f.visit.runs).sort((a, b) => a.id - b.id) : []) {
      const pose = run.puck !== undefined && f!.pucks.find(p => p.puck === run.puck), part = run.part.slice(5), graph = run.part.startsWith('puck:') && Object.hasOwn(project.pucks, part) ? project.pucks[part]!.graph : null;
      if (only !== undefined && (part !== only || next.length)) continue;
      const page = pose && graph ? shownPage(project, f!.visit, f!.values, run) : null;
      if (!pose || !graph || page === null) continue;
      // It was lifted, and put down again at another side perhaps. Who looks now and then has never seen it away.
      if (came.get(run.id) !== pose.back) { sides.delete(run.id); lies.delete(run.id); came.set(run.id, pose.back); }
      const faces = facesOn(graph), may = sidesFor(faces, where);
      if (!sides.has(run.id) || may.length && !may.includes(sides.get(run.id)!)) sides.set(run.id, nearestSide(pose.at, table, may));
      const side = sides.get(run.id)!, now = (id: Id): Record<string, Value> | undefined => f!.values[`${run.id}/${id}`], was = kept.get(run.id), angle = pageAngle(faces, pose, side);
      // Only what the page shows: the value of a dial moves all the time, and moves nothing else.
      const glass = pageGlass(graph, now(pageNode(graph) ?? '')?.Glass), content = JSON.stringify([page, glass, Object.keys(graph.nodes).map(id => { const v = now(id); return v && 'Show' in v ? shapeOf(v) : 0; })]), same = !!was && was.project === project && was.page === content;
      const bare = same ? was.bare : thingsOf(project, graph, page, now).filter(t => !t.hidden), ref = { x: pose.at.x, y: pose.at.y, angle }, spot = { at: { x: ref.x, y: ref.y }, angle };
      let lie = lies.get(run.id);
      if (!lie) lies.set(run.id, lie = { ref, since: t, carried: false, ...spot, fled: -Infinity, off: null });
      else if (still) Object.assign(lie, { ref, since: t, carried: false, off: null, ...spot });
      else if (Math.hypot(lie.ref.x - ref.x, lie.ref.y - ref.y) > MOVES_MM || turn(lie.ref.angle, angle) > MOVES_DEGREES) { lie.ref = ref; lie.since = t; lie.carried = true; }
      else if (lie.carried && t - lie.since >= RESTS_MS) { lie.carried = false; lie.off = null; Object.assign(lie, spot); }
      if (!same) lie.off = null;
      if (lie.carried && was && !was.out.waits && !held?.has(run.id)) {
        const away = (at: { x: number; y: number }, angle: number) => was.out.things.filter(b => !b.group && !isRing(b) && !inside(b, { ...table, at, angle }, 0)).length;
        lie.off ??= away(lie.at, lie.angle);
        if (t - lie.fled >= AGAIN_MS && away(spot.at, angle) > lie.off) { Object.assign(lie, spot); lie.fled = t; lie.off = null; }
      }
      next.push({ run: run.id, same, bare, content, lie, now: { run: run.id, puck: run.puck!, part, page, faces, side, colour: pageColour(graph), style: pageStyle(graph), glass } });
    }
    for (const id of sides.keys()) if (!f?.visit.runs[id]) { sides.delete(id); came.delete(id); }
    // A page that is not shown for a moment lies where it lay.
    for (const id of lies.keys()) if (!f?.visit.runs[id]) lies.delete(id);
    const key = JSON.stringify([table.w, table.h, next.map(n => [n.run, n.lie.at, n.lie.angle])]);
    if (placed?.key !== key || next.some((n, i) => n.bare !== placed!.bare[i])) placed = { key, bare: next.map(n => n.bare), out: together(next.map(n => ({ bare: n.bare, at: n.lie.at, angle: n.lie.angle })), table) };
    const all = new Map<RunId, Kept>();
    next.forEach((n, i) => {
      const was = kept.get(n.run), p = placed!.out[i]!;
      // Under a finger the page stays, and moves when that lets go. What the piece itself changes on it is shown at once.
      const stays = was && n.same && was.out.side === n.now.side && (held?.has(n.run) || (was.out.things === p.things && was.out.waits === p.waits));
      all.set(n.run, stays ? was : { project, page: n.content, bare: n.bare, out: { ...n.now, things: p.things, waits: p.waits } });
    });
    kept = all;
    const now = [...all.values()].map(k => k.out);
    if (now.length !== list.length || now.some((s, i) => s !== list[i])) list = now;
    return list;
  };
}
