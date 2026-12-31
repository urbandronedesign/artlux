// The sensor, for the visit of each project: which visits want it, the newest dots of the door (main/hears.ts), and the areas of the room made ready for them.
// Join, tracker and smoothing are not here (ix-puck/seen.ts): a visit that nobody looks at does them in its own images.
// Hands on a wall are made at the door (main/hands.ts); here they become fingers of their screens (ix-puck/hands.ts) the moment they are told, not at the next image.
import { areaDefault, areaMap, HEARS_FINGERS, hearsSensor, outputOrder, pictureSize } from '@artlux/ix-contracts';
import type { AreaMap, Project, RoomArea, Id } from '@artlux/ix-contracts';
// By its own door: the barrel holds pages too, and the tests of the app read this file in node.
import { createHandFingers, HAND_IN_M, HAND_OUT_M } from '@artlux/ix-puck/hands';
import type { HandArea, OnScreens, RoomFloors, Seen, SeenArea, SimWall, TrackingSnapshot } from '@artlux/ix-puck';
import { graphs } from '@artlux/ix-project';
import type { HandsAt, HearsNeed, HearsTold } from '../preload/hears.ts';
import { takeSide } from './takes.ts';
import type { SensorNow, SensorSide } from '@artlux/ix-canvas';

/** After so long without new dots there are none: the door says when the sensor is silent, and this is for a door that says nothing. */
const STALE_MS = 1200;
const NOT_ADJUSTED = 'The floor is not adjusted yet: Outputs ▸ Sensor.';
let snap: TrackingSnapshot | null = null, at = -Infinity, status: Extract<HearsTold, { is: 'status' }> | null = null, started = false, said = '[]';
/** Who is told when something new is heard: the page *Sensor*. */
const lookers = new Set<() => void>();
let laying = 0;
let shown: SensorNow | null = null;
const visits = new Map<object, HearsNeed>();
/** The hands as they are now, and who is told of each moment. */
let handsNow: HandsAt = { hands: [], ups: [] };
const feeling = new Set<(m: HandsAt) => void>();
function felt(m: HandsAt) { handsNow = m; for (const f of feeling) f(m); }
function start() {
  if (started) return; started = true;
  window.ix.onHears(m => {
    if (m.is === 'status') { status = m; if (m.now.is !== 'there' && handsNow.hands.length) felt({ hands: [], ups: [] }); }
    else { snap = m.snap; at = performance.now(); window.ix.hears({ do: 'got' }); for (const h of m.hands ?? []) felt(h); }
    if (lookers.size) { shown = null; for (const f of lookers) f(); }
  });
  window.ix.hears({ do: 'hello' });
}
const tell = () => { const needs = [...visits.values()], t = JSON.stringify(needs); if (t !== said) { said = t; window.ix.hears({ do: 'need', needs }); } };

const lookAt = (f: () => void) => { start(); lookers.add(f); return () => { lookers.delete(f); }; };
/** For the page *Sensor*: what is heard for this visit, and where. */
export function sensorSide(n: number): SensorSide {
  return {
    now() {
      const page = status?.page;
      if (!status || page?.n !== n) return null;
      if (shown) return shown;
      const { now, other } = status, fresh = !other[n] && snap && performance.now() - at < STALE_MS ? snap : null;
      return shown = { place: page.place, cards: page.cards, messages: page.messages, ...(status.take?.play && { playing: status.take.play.name }), snap: fresh, hands: fresh ? handsNow.hands : [], ...(other[n] ? { is: 'wrong' as const, why: other[n]!, perSecond: 0, dropped: 0, surfaces: [] }
        : { is: now.is, why: now.why, perSecond: now.perSecond, dropped: now.dropped, surfaces: now.surfaces.map(s => ({ surface: s.surface, width: s.width, height: s.height, dots: fresh?.surfaces.find(x => x.surface === s.surface)?.blobs.map(b => ({ x: b.tx, y: b.ty })) ?? [] })) }) };
    },
    on: lookAt,
    takes: takeSide(n, () => status, lookAt),
    watch(on, messages) { start(); shown = null; window.ix.hears({ do: 'watch', n: on ? n : null, messages }); },
    set(place) { window.ix.hears({ do: 'place', n, place }); },
    floor(screens, picture, over, size) {
      const mine = ++laying, put = (test: { png: Uint8Array; over: number; whole: true } | null) => { for (const output of screens) window.ix.output(n, { do: 'test', output, test }); };
      if (!picture) return put(null);
      // Drawing takes a moment: what was asked for later wins.
      // Loaded only here: it is a page with all it needs, and what is heard needs none of it.
      void (async () => { const { drawFloor, toPng } = await import('@artlux/ix-map'), c = drawFloor(picture, size), png = c && await toPng(c); if (png && mine === laying) put({ png, over, whole: true }); })();
    },
    async fold(floor, wall, project) {
      const { folded } = await import('@artlux/ix-map/cut'), beam = (id: Id) => { const o = project.room.outputs[id]; return o?.kind === 'screen' ? { id, output: o, raster: { width: o.width, height: o.height } } : null; }, a = beam(wall), b = beam(floor);
      return a && b ? folded(a, b).edits : [];
    },
    showing: false,
  };
}

export interface Listening {
  /** Once for each image: whether this visit wants to hear now. A project without a node of `HEARS_SENSOR` wants nothing for people. */
  want(on: boolean, by: HearsNeed['by']): void;
  /** For `createSim`: what the sensor says, or undefined when this PC knows of none. */
  see(): Seen | undefined;
  /** There is a sensor to hear: chosen on this PC, or heard. */
  there(): boolean;
  /** The walls for hands, for the mouse on their screens. */
  walls(): readonly SimWall[];
  /** The floors of the room for people, for the simulated floor. Undefined: the room has none. */
  room(): RoomFloors | undefined;
  project(p: Project): void;
  stop(): void;
}
/** `deaf`: of a help patch. It never hears the sensor, but its own walls are played with the mouse, or *Hands* would have nobody there. */
export function createListening(n: number, first: Project, touch?: (w: OnScreens) => void, deaf = false): Listening {
  start();
  let project = first, has: boolean | null = null, hands = false, wants = false, heard = false;
  const fingers = createHandFingers(), say = (w: OnScreens | null) => { if (w) touch?.(w); };
  /** The sums of an area are made once, and again when it or its picture changes: then in the next image. */
  const maps = new Map<string, { key: string; map: AreaMap | null }>();
  const sizeOf = (a: RoomArea) => { const screen = a.screens.map(s => project.room.outputs[s]).find(o => o?.kind === 'screen'); return screen?.kind === 'screen' ? pictureSize(screen) : { width: 1920, height: 1080 }; };
  const ready = (a: RoomArea, says?: string): SeenArea => {
    const size = sizeOf(a), key = JSON.stringify([a.place, size.width, size.height]);
    let m = maps.get(a.name); if (m?.key !== key) maps.set(a.name, m = { key, map: areaMap(a, size) });
    return { name: a.name, from: a.from, join: a.join, smooth: a.smooth, ahead: a.ahead, edgeIn: a.edgeIn, edgeOut: a.edgeOut, map: m.map, ...(a.kind === 'touch' && { touch: true as const }), ...(says && { says }) };
  };
  const walls = () => Object.keys(project.room.areas ?? {}).sort().map(id => project.room.areas![id]!).filter(a => a.kind === 'touch');
  /** A wall for hands, for *People*: nothing joined, and its edges are those of the fingers. One that names no surface reads the wall, else the first that sends. */
  const readyWall = (a: RoomArea, now: TrackingSnapshot | null): SeenArea => ({ ...ready(a), from: a.from || (now?.surfaces.find(s => s.surface === 'MUR') ?? now?.surfaces[0])?.surface || 'MUR', join: 0, edgeIn: HAND_IN_M, edgeOut: HAND_OUT_M });
  /** The floors first, so that a node *People* without a name never takes a wall. */
  const areas = (now: TrackingSnapshot | null): SeenArea[] => [...floorsOf(now), ...walls().map(a => readyWall(a, now))];
  /** Those of the room. Without one: the floor that sends, laid over the whole first screen. */
  function floorsOf(now: TrackingSnapshot | null): SeenArea[] {
    const own = project.room.areas ?? {}, l = Object.keys(own).sort().map(id => own[id]!).filter(a => a.kind === 'people');
    if (l.length) return l.map(a => ready(a));
    // The floor of ArtLux Show is SOL and its wall is MUR. Both send, in any order, and hands on a wall are nobody who walks.
    const not = new Set(['MUR', ...walls().map(a => a.from)]), sent = now?.surfaces.filter(x => x.scaleX > 0 && x.scaleY > 0 && !not.has(x.surface)), s = sent?.find(x => x.surface === 'SOL') ?? sent?.[0], screen = outputOrder(project.room.outputs).find(id => project.room.outputs[id]!.kind === 'screen');
    return [ready(areaDefault(screen ? [screen] : [], s ? { surface: s.surface, width: s.scaleX, height: s.scaleY } : { surface: 'SOL', width: 5.825, height: 3.125 }), NOT_ADJUSTED)];
  }
  /** The same walls for fingers. */
  function handAreas(): HandArea[] {
    return walls().map(a => ({ id: a.name, from: readyWall(a, snap).from, size: sizeOf(a), map: ready(a).map,
      screens: a.screens.flatMap(s => { const o = project.room.outputs[s]; return o?.kind === 'screen' ? [{ id: s, pieces: o.pieces }] : []; }) }));
  }
  /** For the mouse: a wall, its screens and how large it is, from where the corners of its picture lie on it. */
  let played: { of: Project['room']; is: SimWall[] } | null = null;
  function mouseWalls(): SimWall[] {
    if (!has) return [];
    if (played?.of === project.room) return played.is;
    played = { of: project.room, is: walls().flatMap(a => {
      const size = sizeOf(a), map = areaMap(a, size); if (!map) return [];
      const wide = 500 * size.width / size.height, corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => map.back([u! * wide, v! * 500]));
      const side = (i: 0 | 1) => Math.round(Math.min(40, Math.max(1, ...corners.map(c => 2 * Math.abs(c[i])))) * 1000) / 1000;
      return [{ area: readyWall(a, null), screens: a.screens, width: side(0), height: side(1), back: map.back }];
    }) };
    return played.is;
  }
  const feel = (m: HandsAt) => { if (wants) say(fingers.step(m.hands, m.ups, handAreas())); };
  feeling.add(feel);
  const there = () => heard || !!status && (!!status.chosen[n] || status.now.is === 'there' || status.now.is === 'taken' || status.now.is === 'wrong');
  /** As large as the first of them needs to hold its whole picture, round the middle of the sensor. Made once for each room. */
  let floors: { of: Project['room']; is: RoomFloors | undefined } | null = null;
  function room(): RoomFloors | undefined {
    if (floors?.of === project.room) return floors.is;
    const own = Object.keys(project.room.areas ?? {}).sort().map(id => project.room.areas![id]!).filter(a => a.kind === 'people'), l = own.map(a => ready(a));
    const first = own[0] && areaMap(own[0], sizeOf(own[0])), wide = own[0] ? 500 * sizeOf(own[0]).width / sizeOf(own[0]).height : 0;
    const corners = first ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => first.back([u! * wide, v! * 500])) : [];
    const size = (i: 0 | 1) => Math.round(Math.min(40, Math.max(1, ...corners.map(c => 2 * Math.abs(c[i])))) * 1000) / 1000;
    floors = { of: project.room, is: corners.length ? { width: size(0), height: size(1), areas: l } : undefined };
    return floors.is;
  }
  const me: Listening = {
    room, walls: mouseWalls,
    want(on, by) {
      if (has === null) {
        const uses = graphs(project).flatMap(({ graph }) => Object.values(graph.nodes).map(x => x.use));
        has = hearsSensor(project);
        // A wall one can touch is heard for touch nodes too, with nobody on a floor.
        hands = Object.values(project.room.areas ?? {}).some(a => a.kind === 'touch') && uses.some(u => HEARS_FINGERS.includes(u));
      }
      if (deaf) return;
      if (has || hands) visits.set(me, { n, on, by }); else visits.delete(me);
      tell();
      // Not heard now, or silent without a word (the process of the door has ended): whoever presses is taken back.
      const can = on && hands && !status?.other[n] && performance.now() - at < STALE_MS;
      if (!can) { wants = false; say(fingers.clear()); } else if (!wants) { wants = true; feel({ hands: handsNow.hands, ups: [] }); }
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
    stop() { feeling.delete(feel); visits.delete(me); tell(); },
  };
  return me;
}
