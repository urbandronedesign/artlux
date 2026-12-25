// What fingers do on the table, for the page *Touch*: who is down now, the last tap, and since when nobody did anything.
// The same rules as the nodes *Touches* and *Idle* (ix-graph/src/library.ts): the page must never say something else than they do.
import type { Id, Ms, Point, Project, PuckPose, TableEvent } from '@artlux/ix-contracts';
import { graphs, nodeName } from '@artlux/ix-project';
import { partOf, trailTo } from './model.ts';

const TAP_MS = 500, TAP_MM = 10, STILL_MM = 3, STILL_DEGREES = 3;
const away = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** Of one image: `PlayOut` has all of it. */
export interface TouchImage { visit: { now: Ms }; pucks: readonly PuckPose[]; touches?: readonly TableEvent[] }
export interface Touching { /** Of the visit. */ t: Ms; fingers: { id: number; at: Point }[]; tap: { t: Ms; at: Point } | null; /** When somebody last did something. */ used: Ms }

/** Fed with every image, also while nobody looks: else the page would open with a wrong idle time. */
export function createTouching(): { push: (f: TouchImage | null) => void; now: () => Touching | null } {
  let t = 0, used = 0, tap: Touching['tap'] = null, begun = false;
  const fingers = new Map<number, { at: Point; from: Point; since: Ms; lay: Point }>(), pucks = new Map<number, Point & { turned: number }>();
  return {
    push(f) {
      if (!f || f.visit.now < t) { t = used = f?.visit.now ?? 0; tap = null; begun = false; fingers.clear(); pucks.clear(); if (!f) return; }
      if (!begun) used = f.visit.now;
      t = f.visit.now;
      for (const e of f.touches ?? []) if (e.kind === 'finger') {
        const old = fingers.get(e.id);
        if (e.phase === 'up' || e.phase === 'cancel') {
          if (e.phase === 'up' && old && t - old.since <= TAP_MS && away(old.from, e.at) <= TAP_MM) tap = { t, at: e.at };
          fingers.delete(e.id); used = t;
        } else if (!old) { fingers.set(e.id, { at: e.at, from: e.at, since: e.phase === 'down' ? t : -Infinity, lay: e.at }); used = t; }
        else { old.at = e.at; if (away(old.lay, e.at) > STILL_MM) { old.lay = e.at; used = t; } }
      }
      for (const p of f.pucks) { const was = pucks.get(p.puck); if (was && away(was, p.at) <= STILL_MM && Math.abs(p.turned - was.turned) <= STILL_DEGREES) continue; pucks.set(p.puck, { ...p.at, turned: p.turned }); if (begun) used = t; }
      for (const id of [...pucks.keys()]) if (!f.pucks.some(p => p.puck === id)) { pucks.delete(id); used = t; }
      begun = true;
    },
    now: () => (begun ? { t, fingers: [...fingers].map(([id, f]) => ({ id, at: f.at })), tap, used } : null),
  };
}

export const TOUCHES = 'artlux/touches@1', IDLE = 'artlux/idle@1';
export interface Listens { path: string; node: Id; use: string; name: string; /** The block or the puck UI it stands in; '' for the project itself. */ place: string; /** Of an Idle. */ seconds?: number; /** Not used anywhere: it cannot be shown in the piece. */ apart?: true }
/** Where the piece listens to fingers. */
export const listeners = (p: Project): Listens[] => graphs(p).flatMap(({ path, graph }) => Object.keys(graph.nodes).sort().filter(id => [TOUCHES, IDLE].includes(graph.nodes[id]!.use)).map((node): Listens => {
  const n = graph.nodes[node]!, s = n.set?.Seconds;
  return { path, node, use: n.use, name: nodeName(p, n, node), place: path === 'root' ? '' : partOf(p, path)?.name ?? '?', ...(n.use === IDLE && { seconds: typeof s === 'number' ? s : 60 }), ...(!trailTo(p, path) && { apart: true as const }) };
}));
/** Since when, in the words of a clock. */
export const agoText = (ms: Ms): string => { const s = Math.max(0, Math.floor(ms / 1000)); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`; };
