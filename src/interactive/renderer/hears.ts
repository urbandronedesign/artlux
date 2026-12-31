// The sensor, for the visit of each project: which visits want it, the newest dots of the door (main/hears.ts), and the areas of the room made ready for them.
// Join, tracker and smoothing are not here (ix-puck/seen.ts): a visit that nobody looks at does them in its own images.
import { areaDefault, areaMap, outputOrder, PEOPLE, pictureSize } from '@artlux/ix-contracts';
import type { AreaMap, Project, RoomArea } from '@artlux/ix-contracts';
import type { Seen, SeenArea, TrackingSnapshot } from '@artlux/ix-puck';
import { graphs } from '@artlux/ix-project';
import type { HearsNeed, HearsTold } from '../preload/hears.ts';

/** After so long without new dots there are none: the door says when the sensor is silent, and this is for a door that says nothing. */
const STALE_MS = 1200;
const NOT_ADJUSTED = 'The floor is not adjusted yet: Outputs ▸ Sensor.';
let snap: TrackingSnapshot | null = null, at = -Infinity, status: Extract<HearsTold, { is: 'status' }> | null = null, started = false, said = '[]';
const visits = new Map<object, HearsNeed>();
function start() {
  if (started) return; started = true;
  window.ix.onHears(m => { if (m.is === 'status') { status = m; return; } snap = m.snap; at = performance.now(); window.ix.hears({ do: 'got' }); });
  window.ix.hears({ do: 'hello' });
}
const tell = () => { const needs = [...visits.values()], t = JSON.stringify(needs); if (t !== said) { said = t; window.ix.hears({ do: 'need', needs }); } };

export interface Listening {
  /** Once for each image: whether this visit wants to hear now. A project without *People* wants nothing. */
  want(on: boolean, by: HearsNeed['by']): void;
  /** For `createSim`: what the sensor says, or undefined when this PC knows of none. */
  see(): Seen | undefined;
  /** There is a sensor to hear: chosen on this PC, or heard. */
  there(): boolean;
  project(p: Project): void;
  stop(): void;
}
export function createListening(n: number, first: Project): Listening {
  start();
  let project = first, has: boolean | null = null, heard = false;
  /** The sums of an area are made once, and again when it or its picture changes: then in the next image. */
  const maps = new Map<string, { key: string; map: AreaMap | null }>();
  const ready = (a: RoomArea, says?: string): SeenArea => {
    const screen = a.screens.map(s => project.room.outputs[s]).find(o => o?.kind === 'screen'), size = screen?.kind === 'screen' ? pictureSize(screen) : { width: 1920, height: 1080 }, key = JSON.stringify([a.place, size.width, size.height]);
    let m = maps.get(a.name); if (m?.key !== key) maps.set(a.name, m = { key, map: areaMap(a, size) });
    return { name: a.name, from: a.from, join: a.join, smooth: a.smooth, ahead: a.ahead, edgeIn: a.edgeIn, edgeOut: a.edgeOut, map: m.map, ...(says && { says }) };
  };
  /** Those of the room. Without one: the floor that sends, laid over the whole first screen. */
  function areas(now: TrackingSnapshot | null): SeenArea[] {
    const own = project.room.areas ?? {}, l = Object.keys(own).sort().map(id => own[id]!).filter(a => a.kind === 'people');
    if (l.length) return l.map(a => ready(a));
    // The floor of ArtLux Show is SOL and its wall is MUR. Both send, in any order, and hands on a wall are nobody who walks.
    const sent = now?.surfaces.filter(x => x.scaleX > 0 && x.scaleY > 0 && x.surface !== 'MUR'), s = sent?.find(x => x.surface === 'SOL') ?? sent?.[0], screen = outputOrder(project.room.outputs).find(id => project.room.outputs[id]!.kind === 'screen');
    return [ready(areaDefault(screen ? [screen] : [], s ? { surface: s.surface, width: s.scaleX, height: s.scaleY } : { surface: 'SOL', width: 5.825, height: 3.125 }), NOT_ADJUSTED)];
  }
  const there = () => heard || !!status && (!!status.chosen[n] || status.now.is === 'there' || status.now.is === 'taken' || status.now.is === 'wrong');
  const me: Listening = {
    want(on, by) {
      has ??= graphs(project).some(({ graph }) => Object.values(graph.nodes).some(x => x.use === PEOPLE));
      if (has) visits.set(me, { n, on, by }); else visits.delete(me);
      tell();
    },
    see() {
      if (!has || !status) return undefined;
      const other = status.other[n], fresh = !other && snap && performance.now() - at < STALE_MS ? snap : null;
      if (fresh) heard = true;
      if (!there()) return undefined;
      const why = other ?? status.now.why;
      return { snap: fresh, areas: areas(fresh), ...(why && { why }) };
    },
    there: () => !!has && there(),
    project(p) { project = p; has = null; },
    stop() { visits.delete(me); tell(); },
  };
  return me;
}
