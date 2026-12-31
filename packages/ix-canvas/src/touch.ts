// What fingers do on the table, for the page *Touch*: who is down now, the last tap, and since when nobody did anything.
// The same rules as the nodes *Touches* and *Idle* (ix-graph/src/library.ts): the page must never say something else than they do.
import { HANDS, HEARS_SENSOR, hearsSensor, ON_ALL } from '@artlux/ix-contracts';
import type { Id, Ms, Output, Point, Project, PuckPose, TableEvent } from '@artlux/ix-contracts';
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
export type Control = 'pucks' | 'touch' | 'people';
export const hasTable = (p: Project): boolean => Object.values(p.room.outputs).some(o => o.kind === 'table');
type Glass = Extract<Output, { kind: 'screen' }>;
/** The screens that the piece hears fingers on: a node says so in *Where*, or a sensor watches the wall that it lies on. Every window takes fingers, but a projector that nothing listens to is no glass to play on. */
export function touchScreens(p: Project): [Id, Glass][] {
  const heard = new Set(graphs(p).flatMap(({ graph }) => Object.values(graph.nodes).map(n => (/* Its Where is an area. */ HEARS_SENSOR.has(n.use) ? undefined : n.set?.Where))));
  const walls = new Set(Object.values(p.room.areas ?? {}).flatMap(a => (a.kind === 'touch' ? a.screens : [])));
  return Object.entries(p.room.outputs).filter((e): e is [Id, Glass] => e[1].kind === 'screen' && (heard.has(e[0]) || heard.has(ON_ALL) || walls.has(e[0])));
}
/** The kinds of *Controls* that this room has something for. People can walk on every floor. */
export const controlKinds = (p: Project): Control[] => [...(hasTable(p) ? ['pucks' as const] : []), ...(hasTable(p) || touchScreens(p).length ? ['touch' as const] : []), 'people'];
/** All that hears the sensor asks for hands, and there is a wall to press on: a hand is played on the picture of the wall (*Touch*), no floor helps. */
export const handsAlone = (p: Project): boolean => { const l = graphs(p).flatMap(({ graph }) => Object.values(graph.nodes)).filter(n => HEARS_SENSOR.has(n.use)); return l.length > 0 && l.every(n => n.use === HANDS) && Object.values(p.room.areas ?? {}).some(a => a.kind === 'touch' && a.screens.some(s => p.room.outputs[s]?.kind === 'screen')); };
/** The one it opens on until somebody chooses. Null: nothing here to play with yet. */
export const firstControl = (p: Project): Control | null => (hasTable(p) ? 'pucks' : handsAlone(p) ? 'touch' : hearsSensor(p) ? 'people' : touchScreens(p).length ? 'touch' : null);
/** Since when, in the words of a clock. */
export const agoText = (ms: Ms): string => { const s = Math.max(0, Math.floor(ms / 1000)); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`; };
