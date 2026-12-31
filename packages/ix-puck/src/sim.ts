// A table without a table: the pucks of the project and four fingers of the mouse, the clock of the visit, and a visit that is kept and played again.
// It gives raw points, as the real table does; who is a puck and who is a finger is decided by the real recognition (ix-table).
// Live and replayed go out through the same door, `frames`, so a replay proves what the real thing would do.
import { PUCKS, clockLater, dateParts } from '@artlux/ix-contracts';
import { isPeople, isPoses, isTalk, isKeys } from '@artlux/ix-contracts';
import type { Films, Hand, Id, ObjectPose, PeopleFacts, PlayIn, Point, PuckId, RunId, ScreenFinger, TableSettings, TableThing, TalkFacts, KeyFacts, TouchFrame, WallClock } from '@artlux/ix-contracts';
import { BEST_THREE, tableSettings, testFeet, thirdPuck } from '@artlux/ix-play';
import { createFloor } from './floor.ts';
import type { FloorSave } from './floor.ts';
import { createSeeing } from './seen.ts';
import type { PeopleSource, SeenArea } from './seen.ts';
import type { Untimed } from './grips.ts';
import { SIDES } from './layout.ts';
import type { Side, Table } from './layout.ts';
import type { Feed } from './shown.ts';

export const FINGERS = 4;
export interface SimPuck { on: boolean; /** The middle of the disc, mm. */ x: number; y: number; /** Of its arrow: 0 = to the top of the table, clockwise. */ angle: number }
/** A thing of the project that is no puck, and where it stands or would come down. */
export interface SimObject extends SimPuck { id: Id; name: string; /** Seen from above, mm. */ width: number; depth: number }
interface Finger extends Point { /** Left there with Shift. */ stays: boolean }
type Points = TouchFrame['points'];
/** All points of the real table at one moment, `t` on the clock of `SimOptions`. `mouse`: somebody at the desk, not a visitor. */
export interface Report { t: number; /** So many points its glass can see at once. */ sees?: number; points: (Point & { id: number; mouse?: true })[] }
/** What happened, in ms from its start. A run has another number at each visit, so a hand keeps where it was: which puck UI, which puck. */
type Done = { t: number; hand: Untimed; at?: { part: string; puck?: PuckId } };
/** A wall of the room for hands, for the mouse: its area as a sensor would be asked, the screens that it lies on, and its size in metres. */
export interface SimWall { area: SeenArea; screens: readonly Id[]; width: number; height: number; /** Units of the picture into metres of the sensor. */ back(p: [number, number]): [number, number] }
/** `films`: from here on these lengths are known. `talk`: what the devices of the room said. */
export type Item = { t: number; touch: Points } | { t: number; screens: ScreenFinger[]; ups: number[] } | { t: number; films: Films } | { t: number; talk: TalkFacts } | /** Those that stand on the table from here on. */ { t: number; objects: ObjectPose[] } | /** Who is on the floor from here on, after the tracking: so it plays the same on any PC. */ { t: number; people: PeopleFacts } | /** The live senders that give pictures from here on. */ { t: number; feeds: readonly string[] } | /** What the keys said from here on. */ { t: number; keys: KeyFacts } | Done;
/** `printed`: the numbers on the two pucks. The feet are where those have them, so with others the replay would not find its pucks. Absent in an old one. */
export interface Recording { format: 1; length: number; printed?: [number, number]; /** On Puck 3, when the project knew one. */ third?: number; /** What the clock on the wall said at its start: a visit goes at the speed of the clock. Absent in an old one. */ wall?: WallClock; /** The lengths known at its start: with others a Timeline would end at another moment. */ films?: Films; /** The senders that gave pictures at its start. */ feeds?: readonly string[]; items: Item[] }
/** What belongs to this PC and not to the project. Plain JSON. */
export interface SimSave { pucks: Record<1 | 2, SimPuck> & { 3?: SimPuck }; /** The numbers printed on Puck 1 and Puck 2. */ printed: [number, number]; /** On Puck 3, once somebody has chosen it. */ third?: number; /** The things that are no pucks. Absent: the project has none. */ objects?: Record<Id, SimPuck>; noise: boolean; sides: Side[]; /** Absent in an old one. */ floor?: FloorSave }
export interface SimOptions { feed: Feed; table: Table; /** Where the clock of the visit stands: of `play.t` after a restore. */ t?: number; saved?: unknown; /** Those that the project knows (`pucksOf`): two, if nobody says it. */ pucks?: readonly PuckId[]; /** The other things of the project (`room.objects`). */ objects?: Readonly<Record<Id, TableThing>> | undefined; /** In ms. */ clock?: () => number; /** The clock on the wall, for *LocalTime*. Absent: the visit has none. */ wall?: () => WallClock; /** For the *Length* of a film. The same object as long as nothing changes. */ films?: () => Films | undefined; /** What the devices of the room said since it was asked last. The same object as long as nothing changes and nothing came. */ talk?: () => TalkFacts | undefined; /** Which live senders give pictures, for *Running*. The same list as long as nothing changes. */ feeds?: () => readonly string[] | undefined; /** The keys that the project asks for, for *KeyIn*. The same object as long as nothing happens. */ keys?: () => KeyFacts | undefined; /** Who sees the people of the room. It is asked while nobody is on the simulated floor, and then goes before it. */ sensor?: PeopleSource; /** There is a sensor to hear, asked or not. For the page Controls. */ sensorThere?: () => boolean; /** The floors of the room, when somebody has laid them into pictures. The simulated floor is then as large as the first, and its people go the way of real ones. */ room?: () => RoomFloors | undefined; /** While no sensor is heard, a mouse or finger on the screen of such a wall stands in its points. */ walls?: () => readonly SimWall[] }
export interface RoomFloors { width: number; height: number; areas: readonly SeenArea[] }

/** Shorter than the wait after which the table calls a puck lifted. */
const LOST_MS = 600;
/** A foot of an infrared table is off by this much, always the same way; and it trembles a little. */
const OFF_MM = 0.4, TREMBLE_MM = 0.12;
/** After the last point on the real table: so long the simulated hands stay away. A real puck may be lost for a second. */
const REST_MS = 1500;
/** Far from the numbers of the simulated feet and fingers. */
const REAL_ID = 100_000;
/** The images of a replay are not further apart than those of a screen, at any speed. */
const TICK_MS = 1000 / 60, MOST_MS = 250;
/** Before a replay: long enough for the table to forget the pucks that lie there, then to see those of the replay. */
const CLEAR_MS = 1300, SETTLE_MS = 400;
export const ROOM_MM = 40;
const round = (v: number) => Math.round(v * 100) / 100, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** All fingers on the screens at one moment. `ups`: lifted by a hand; who is gone without that was taken back. */
export interface OnScreens { points: ScreenFinger[]; ups: number[] }
export type Sim = ReturnType<typeof createSim>;
const NO_HAND = 'no hand is on the wall yet: press on the picture of the wall, on the page Controls, Touch';
export function createSim({ feed, table, t: begun = 0, saved, pucks: known = [1, 2], objects: given, clock = () => performance.now(), wall, films, talk, feeds, keys: keyboard, sensor, sensorThere, room, walls }: SimOptions) {
  /** What the page says about the two: the sensor is heard, or people who are simulated keep it away. */
  let hears: 'sensor' | 'floor' | null = null;
  let things = given ?? NONE;
  const old = good(saved), watchers = new Set<() => void>();
  let size = table, t = begun, last = clock(), hands: Hand[] = [], points: Points = [], version = 0, nextId = 1, seed = 7;
  /** `third`: chosen by hand; else the best one beside the two. */
  let printed: [number, number] = old?.printed ?? (known.includes(3) ? [BEST_THREE[0], BEST_THREE[1]] : [1, 2]), third = old?.third, noise = old?.noise ?? false, sides: Side[] = old?.sides ?? [...SIDES];
  const pucks: Record<PuckId, SimPuck> = { 3: { on: false, x: table.w * 0.5, y: table.h * 0.7, angle: 0 }, ...(old?.pucks ?? { 1: { on: false, x: table.w * 0.3, y: table.h * 0.5, angle: 0 }, 2: { on: false, x: table.w * 0.7, y: table.h * 0.5, angle: 0 } }) };
  if (!known.includes(3)) pucks[3].on = false;
  /** One that the project has no longer keeps its place here: *Undo* brings it back. */
  const stood: Record<Id, SimPuck> = { ...old?.objects }, spot = (i: Id): SimPuck => (Object.hasOwn(stood, i) ? stood[i]! : { on: false, x: size.w / 2, y: size.h / 2, angle: 0 });
  /** The same list as long as nothing moves. */
  let standing: ObjectPose[] = [];
  const stand = () => { standing = Object.keys(things).flatMap(i => { const o = spot(i); return o.on ? [{ object: i, at: { x: round(o.x), y: round(o.y) }, angle: round(o.angle) }] : []; }); };
  const fingers = new Map<number, Finger>(), lostUntil: Partial<Record<PuckId, number>> = {};
  let recording: Recording | null = null, writing: { from: number; printed: [number, number]; third: number | undefined; items: Item[]; seen: string; wall?: WallClock; films?: Films; last?: Films; told?: TalkFacts; stood?: ObjectPose[]; crowd?: PeopleFacts; fed?: readonly string[]; began?: readonly string[]; typed?: KeyFacts } | null = null, playing: { of: Recording; from: number; at: number; i: number; speed: number; missed: number; ready: boolean; films?: Films; talk?: TalkFacts; objects: ObjectPose[]; people?: PeopleFacts; feeds?: readonly string[]; keys?: KeyFacts } | null = null, missed = 0;
  /** On the screens: what was said since the last image, and what lies there now. */
  let said: OnScreens[] = [], onWall: ScreenFinger[] = [];
  /** Those of the glass and the mouse, and those of a sensor on a wall: each says all of its own. */
  let glassOn: ScreenFinger[] = [], handsOn: ScreenFinger[] = [];
  const onBoth = (ups: number[]) => said.push({ points: [...glassOn, ...handsOn], ups });
  let reports: Report[] = [], glass: Report['points'] = [], real = false, touched = -Infinity;
  const changed = () => { version++; for (const f of [...watchers]) f(); }, floor = createFloor(changed, old?.floor), seeing = createSeeing();
  /** Somebody has played a hand on a wall here: from then on the walls are told, also while they are empty. */
  let handled = false, quiet: { of: readonly SimWall[]; says: string | undefined; is: PeopleFacts } | null = null, merged: { of: PeopleFacts; and: PeopleFacts; is: PeopleFacts } | null = null;
  const byHand = createSeeing();
  /** The floors first, so that a node *People* without a name takes one of them, and the walls as the mouse plays them. */
  function withWalls(when: number, floors: PeopleFacts, rooms: RoomFloors | undefined, silent: boolean, sensed: boolean): PeopleFacts {
    const l = walls?.() ?? [];
    handled ||= glassOn.some(f => l.some(w => w.screens.includes(f.output)));
    const hands = byHand.step(when, l.length && handled && !silent ? { areas: l.map(w => ({ ...w.area, from: w.area.name, touch: true as const })), snap: { surfaces: l.map(w => ({ surface: w.area.name, scaleX: w.width, scaleY: w.height,
      blobs: glassOn.filter(f => w.screens.includes(f.output)).map((f, slot) => { const [tx, ty] = w.back([f.x, f.y]); return { slot, id: f.id, tx, ty, u: 0, v: 0, updatedAt: when }; }) })) } } : undefined);
    if (!l.length) return floors;
    // A wall with no hand is told too, silent: or a node *People* that names it would take the simulated floor, which stands for every name, and somebody who walks there would be on the wall.
    // Why it is silent: a sensor that says nothing is named as such (areaFor). Where people are only simulated, nothing is broken: no hand is there yet.
    const says = sensed || silent ? undefined : NO_HAND;
    if (quiet?.of !== l || quiet.says !== says) quiet = { of: l, says, is: Object.fromEntries(l.map(w => [w.area.name, { width: w.width, height: w.height, heard: false, people: [], touch: true as const, ...(says && { says, waits: true as const }) }])) };
    const told = Object.keys(hands).length ? hands : quiet.is;
    if (merged?.of !== floors || merged.and !== told) {
      const under = Object.keys(floors).length ? floors : Object.fromEntries((rooms?.areas ?? []).map(a => [a.name, { width: rooms!.width, height: rooms!.height, heard: false, people: [] }]));
      merged = { of: floors, and: told, is: { ...under, ...told } };
    }
    return merged.is;
  }
  const chance = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 - 0.5; };
  /** Of the glass in the room, once it has said so. */ let sees = 0;
  const last3 = () => third ?? (printed[0] === BEST_THREE[0] && printed[1] === BEST_THREE[1] ? BEST_THREE[2] : thirdPuck(...printed));
  /** A visit that is played again knows the pucks that it had then. */
  const made = (): TableSettings => tableSettings(...printed, sees, playing ? playing.of.third : known.includes(3) ? last3() : undefined);
  let settings = made();
  const number = (l: [number, number]) => { printed = l; settings = made(); };
  const at = () => t + Math.max(0, clock() - last);

  /** One table, two kinds of hands: a hand on the real one takes the simulated ones away, or a puck would lie there twice. */
  function takeOver() {
    if (playing) ended();
    for (const p of PUCKS) { pucks[p].on = false; delete lostUntil[p]; }
    fingers.clear(); real = true;
  }
  function live(): Points {
    const feet = known.flatMap(p => (pucks[p].on && !(lostUntil[p]! > t) ? testFeet(p, pucks[p].x, pucks[p].y, pucks[p].angle, settings) : []));
    // Each foot its own way: three feet that are off together would only be a puck that moved.
    const seen = noise ? feet.map(f => ({ id: f.id, x: f.x + OFF_MM * Math.cos(f.id * 2.4) + chance() * 2 * TREMBLE_MM, y: f.y + OFF_MM * Math.sin(f.id * 2.4) + chance() * 2 * TREMBLE_MM })) : feet;
    return [...seen, ...[...fingers].map(([id, f]) => ({ id: 1000 + id, x: f.x, y: f.y }))].map(p => ({ id: p.id, x: round(p.x), y: round(p.y) }));
  }
  const seen = (g: Report['points']): Points => (g.length ? [...live(), ...g.map(p => ({ id: REAL_ID + p.id, x: round(p.x), y: round(p.y) }))] : live());
  /** The images up to now: one, and one more for each time that a point came or went in between, or a short tap would fall between two. */
  function images(before: number, now: number): PlayIn[] {
    const ids = (r: Report) => r.points.map(p => p.id).sort().join(), all = reports, out: PlayIn[] = [], mine = hands;
    let then = before;
    reports = []; hands = [];
    const words = said, when = before + (now - last), heard = floor.holds ? undefined : sensor?.(when), laid = heard ? undefined : room?.(); if (!heard) floor.lay(laid ?? null);
    let walking = heard ?? floor.look(when);
    // The simulated dots are the only surface there is. Exact ones are not joined or softened.
    if (!heard && walking && laid) walking = { ...walking, areas: laid.areas.map(a => ({ ...a, from: '', ...(!floor.real && { join: 0, smooth: 0, ahead: 0 }) })) };
    const floors = seeing.step(when, walking), people = heard?.snap ? floors : withWalls(when, floors, laid ?? room?.(), !!walking && !walking.snap && !heard, !!heard); let fresh = false; said = [];
    const hearing: typeof hears = heard ? 'sensor' : floor.holds && sensorThere?.() ? 'floor' : null; if (hearing !== hears) { hears = hearing; changed(); }
    const one = (at: number, h: Hand[], ups: number[] = []) => {
      t = then = Math.min(before + (now - last), Math.max(then, at)); points = seen(glass);
      if (writing) { const s = JSON.stringify(points); if (s !== writing.seen) { writing.seen = s; writing.items.push({ t: round(t - writing.from), touch: points }); } }
      if (writing && fresh) { fresh = false; writing.items.push({ t: round(t - writing.from), screens: onWall, ups }); }
      const clock = wall?.(), long = films?.(), told = talk?.(), fed = feeds?.(), typed = keyboard?.();
      if (writing && typed && typed !== writing.typed) { writing.typed = typed; writing.items.push({ t: round(t - writing.from), keys: typed }); }
      if (writing && fed && fed !== writing.fed) { writing.fed = fed; writing.items.push({ t: round(t - writing.from), feeds: fed }); }
      if (writing && told && told !== writing.told) { writing.told = told; writing.items.push({ t: round(t - writing.from), talk: told }); }
      if (writing && long && long !== writing.last) { writing.last = long; writing.items.push({ t: round(t - writing.from), films: long }); }
      if (writing && standing !== writing.stood && (standing.length || writing.stood)) { writing.stood = standing; writing.items.push({ t: round(t - writing.from), objects: standing }); }
      if (writing && people !== writing.crowd && Object.keys(people).length) { writing.crowd = people; writing.items.push({ t: round(t - writing.from), people }); }
      out.push({ t, touch: points, hands: h, people, ...(standing.length && { objects: standing }), ...(clock && { clock }), ...(long && { films: long }), ...(told && { talk: told }), ...(fed && { feeds: fed }), ...(typed && { keys: typed }), ...((onWall.length || ups.length) && { screens: { points: onWall, ups } }) });
    };
    all.forEach((r, i) => { glass = r.points; const next = all[i + 1]; if (next && ids(next) !== ids(r)) one(before + (r.t - last), []); });
    // The same on the screens: a finger that came and went between two images has one of its own.
    const who = (l: ScreenFinger[]) => l.map(p => p.id).sort().join(), end = before + (now - last); let ups: number[] = [];
    words.forEach((w, i) => { fresh = true; onWall = w.points; ups.push(...w.ups); const next = words[i + 1]; if (next && who(next.points) !== who(w.points)) { one(end, [], ups); ups = []; } });
    one(end, mine, ups);
    if (glass.some(p => !p.mouse)) touched = now; else if (real && now - touched > REST_MS) { real = false; changed(); }
    if (real) changed();
    return out;
  }
  /** A run of this puck UI around this puck, as it is now. Null: the piece has changed, or went another way. */
  function runNow(a: { part: string; puck?: PuckId }): RunId | null {
    return Object.values(feed.now?.visit.runs ?? {}).filter(r => r.part === a.part && r.puck === a.puck).sort((x, y) => y.id - x.id)[0]?.id ?? null;
  }
  function write(hand: Untimed, when: number) {
    // Going to a state is the author on the canvas, not a visitor; and it names a run that will not come back.
    if (!writing || hand.kind === 'go') return;
    const run = hand.kind === 'press' ? feed.now?.visit.runs[hand.run] : undefined;
    writing.items.push({ t: round(when - writing.from), hand, ...(run && { at: { part: run.part, ...(run.puck !== undefined && { puck: run.puck }) } }) });
  }
  function again(i: Done): Untimed | null {
    if (i.hand.kind !== 'press' || !i.at) return i.hand;
    const run = runNow(i.at);
    if (run === null) { playing!.missed++; return null; }
    return { ...i.hand, run };
  }
  function ended() {
    // The table stays as the replay left it: a puck that jumps back would be a hand that nobody saw.
    for (const p of known) { const pose = [...feed.now?.pucks ?? [], ...feed.now?.waiting ?? []].find(x => x.puck === p); pucks[p] = { ...pucks[p], on: pose !== undefined, ...(pose && { x: round(pose.at.x), y: round(pose.at.y), angle: round(pose.angle) }) }; }
    for (const i of Object.keys(things)) { const o = playing!.objects.find(x => x.object === i); stood[i] = { ...spot(i), on: o !== undefined, ...(o && { ...o.at, angle: o.angle }) }; }
    stand();
    missed = playing!.missed; playing = null; settings = made(); fingers.clear(); onWall = [];
    changed();
  }

  const me = {
    get version() { return version; }, get pucks() { return pucks as Readonly<Record<PuckId, Readonly<SimPuck>>>; }, get fingers() { return fingers as ReadonlyMap<number, Readonly<Finger>>; },
    /** What the table reported in the last image. */
    get points() { return points; },
    /** For `playFrame`: which printed pucks these are. */
    get settings() { return settings; }, /** How many points the glass in the room sees at once; 0: it has not said. */ get sees() { return sees; }, /** By puck, for as many as the project knows. */ get printed(): readonly number[] { return known.includes(3) ? [...printed, last3()] : printed; }, /** The pucks to choose from. Two of them play at once. */ get known() { return known; }, get noise() { return noise; }, get sides() { return sides as readonly Side[]; }, get table() { return size; },
    get recording() { return recording; }, get writes() { return writing !== null; }, get speed() { return playing?.speed ?? null; },
    /** Seconds of the replay, or of what is being recorded. */
    get position() { return ((playing?.at ?? (writing ? t - writing.from : 0)) / 1000); },
    /** Taps of the last replay that found no button any more. */
    get missed() { return missed; },
    subscribe(f: () => void) { watchers.add(f); return () => { watchers.delete(f); }; },

    /** Everything a hand did, from the pages, the canvas or a 3D scene. During a replay only the replay has hands. */
    hand(h: Untimed) { if (playing) return; const when = at(); hands.push({ ...h, t: when } as Hand); write(h, when); },
    /**
     * The images since the last call: `for (const f of sim.frames()) { play it; feed.push(out) }`, so each one sees what the one before did.
     * One, as long as the visit goes at the speed of the clock; several in a fast replay, or a short tap would fall between two.
     */
    frames(): Iterable<PlayIn> {
      const now = Math.max(last, clock()), dt = now - last;
      if (!playing) { const all = images(t, now); last = now; return all; }
      last = now; talk?.(); keyboard?.();   // what the devices and the keys say now belongs to no replay
      // A PC that slept does not play an hour at once.
      return replay(playing, Math.min(dt, MOST_MS) * playing.speed);
    },

    /** What the real table reports, each time. A mouse in its window is only one more finger. */
    report(r: Report) { if (r.sees !== undefined && r.sees !== sees) { sees = r.sees; number(printed); changed(); } if (!real && r.points.some(p => !p.mouse)) { takeOver(); changed(); } if (!playing) reports.push(r); },
    /** All fingers on the screens, each time they change, and those that were lifted since. Their numbers are none of the table. */
    onScreens(w: OnScreens) { if (!playing) { glassOn = w.points; onBoth(w.ups); } },
    /** The same for the hands of a sensor on a wall (hands.ts). */
    onHands(w: OnScreens) { if (!playing) { handsOn = w.points; onBoth(w.ups); } },
    /** A hand is on the real table, or was a moment ago: the simulated ones wait. */
    get real() { return real; },
    move(p: PuckId, x: number, y: number) { if (real) return; Object.assign(pucks[p], { on: true, x: clamp(x, ROOM_MM, size.w - ROOM_MM), y: clamp(y, ROOM_MM, size.h - ROOM_MM) }); changed(); },
    turn(p: PuckId, angle: number) { pucks[p].angle = ((angle % 360) + 360) % 360; changed(); },
    put(p: PuckId, on = true) { if (real || pucks[p].on === on) return; pucks[p].on = on; delete lostUntil[p]; changed(); },
    /** The table does not see it for a moment, as when an arm lies in the light. */
    lose(p: PuckId) { if (pucks[p].on) { lostUntil[p] = t + LOST_MS; changed(); } },
    isLost: (p: PuckId) => lostUntil[p]! > t,
    /** Null: there are four already. */
    finger(at: Point, stays = false): number | null { if (playing || real || fingers.size >= FINGERS) return null; const id = nextId++; fingers.set(id, { ...at, stays }); changed(); return id; },
    moveFinger(id: number, at: Point) { const f = fingers.get(id); if (f) { Object.assign(f, at); changed(); } },
    lift(id: number) { if (fingers.delete(id)) changed(); },

    /** The things of the project that are no pucks: during a replay as they stood then. */
    get objects(): SimObject[] { const then = playing?.objects; return Object.entries(things).map(([id, o]) => { const p = then?.find(x => x.object === id); return { id, name: o.name, width: o.width, depth: o.depth, ...spot(id), ...(then && { on: p !== undefined }), ...(p && { ...p.at, angle: p.angle }) }; }); },
    /** Those that stand on the table now, for the first image of a visit. */
    get standing(): readonly ObjectPose[] { return standing; },
    /** They may move while somebody touches the real table: it does not know them, so nobody else would. */
    placeObject(id: Id, to: Partial<SimPuck>) {
      if (playing || !Object.hasOwn(things, id)) return;
      const o = { ...spot(id), ...to }; stood[id] = { on: o.on, x: clamp(o.x, 0, size.w), y: clamp(o.y, 0, size.h), angle: ((o.angle % 360) + 360) % 360 }; stand(); changed();
    },
    /** The project has changed. */
    setObjects(l: Readonly<Record<Id, TableThing>> | undefined) { if ((l ?? NONE) === things) return; things = l ?? NONE; stand(); changed(); },

    /** The people who are simulated. During a replay they wait. */
    get floor() { return floor; },
    get hears() { return hears; },

    setNoise(on: boolean) { noise = on; changed(); },
    setSides(l: readonly Side[]) { if (l.length) { sides = SIDES.filter(s => l.includes(s)); changed(); } },
    /** Which printed puck is this one. The other one takes its number when both would be the same. */
    setPrinted(p: PuckId, n: number) {
      if (writing || playing) return;
      const l = [...printed, third], was = p === 3 ? last3() : printed[p - 1]!, now = l.map((x, i) => (i === p - 1 ? n : x === n ? was : x)); third = now[2]; number([now[0]!, now[1]!]); changed();
    },
    /** The project has changed: it knows a third puck now, or no longer. */
    setPucks(l: readonly PuckId[]) { if (l.length === known.length) return; known = l; if (!l.includes(3)) { pucks[3].on = false; delete lostUntil[3]; } if (!playing) settings = made(); changed(); },
    setTable(next: Table) { if (next.w === size.w && next.h === size.h) return; size = next; for (const p of PUCKS) Object.assign(pucks[p], { x: clamp(pucks[p].x, ROOM_MM, size.w - ROOM_MM), y: clamp(pucks[p].y, ROOM_MM, size.h - ROOM_MM) }); for (const o of Object.values(stood)) Object.assign(o, { x: clamp(o.x, 0, size.w), y: clamp(o.y, 0, size.h) }); stand(); changed(); },

    /** A visit is kept from its beginning, so *Record* begins a new one: played again, it starts from the same. */
    record() { if (playing || writing) return; const now = wall?.(), long = films?.(), fed = feeds?.(); writing = { from: at(), printed, third: known.includes(3) ? last3() : undefined, items: [], seen: '', ...(now && { wall: now }), ...(long && { films: long, last: long }), ...(fed && { fed, began: fed }) }; missed = 0; me.hand({ kind: 'newVisit' }); changed(); },
    stop() {
      if (playing) return ended();
      if (!writing) return;
      recording = whole({ format: 1, length: round(t - writing.from), printed: writing.printed, ...(writing.third !== undefined && { third: writing.third }), ...(writing.wall && { wall: writing.wall }), ...(writing.films && { films: writing.films }), ...(writing.began && { feeds: writing.began }), items: writing.items }); writing = null;
      changed();
    },
    replay(speed = 1) { if (real) return; reports = []; glass = []; said = []; onWall = []; glassOn = []; handsOn = []; if (playing) { playing.speed = speed; changed(); return; } if (writing) me.stop(); if (!recording) return; fingers.clear(); hands = []; missed = 0; playing = { of: recording, from: t, at: 0, i: 0, speed, missed: 0, ready: false, objects: [], ...(recording.films && { films: recording.films }), ...(recording.feeds && { feeds: recording.feeds }) }; third = recording.third ?? third; number(recording.printed ?? printed); changed(); },
    /** From a file. False: it is none of ours. */
    load(r: unknown): boolean { if (!isRecording(r) || playing || writing) return false; recording = whole(r); missed = 0; changed(); return true; },
    save: (): SimSave => { const { 3: last, ...two } = structuredClone(pucks); return { pucks: known.includes(3) ? { ...two, 3: last } : two, printed, ...(third !== undefined && { third }), ...(Object.keys(things).length && { objects: Object.fromEntries(Object.keys(things).map(i => [i, { ...spot(i) }])) }), noise, sides, floor: floor.save() }; },
  };
  function* replay(p: NonNullable<typeof playing>, by: number): Generator<PlayIn> {
    if (!p.ready) {
      // The visit began with these pucks lying there. Played at once: nobody waits for it, and the new visit wipes what it did.
      const first = p.of.items.find(i => 'touch' in i)?.touch ?? [], stand = p.of.items.find(i => 'objects' in i && i.t <= TICK_MS), crowd = p.of.items.find(i => 'people' in i && i.t <= TICK_MS), from = t; if (crowd && 'people' in crowd) p.people = crowd.people;
      for (let k = TICK_MS; k < CLEAR_MS + SETTLE_MS; k += TICK_MS) { t = from + k; points = k < CLEAR_MS ? [] : first; p.objects = k >= CLEAR_MS && stand && 'objects' in stand ? stand.objects : []; yield { t, touch: points, hands: [], ...(p.objects.length && { objects: p.objects }), ...(p.people && { people: p.people }), ...clockOf(p.of, 0), ...(p.films && { films: p.films }), ...(p.feeds && { feeds: p.feeds }) }; }
      p.from = t; p.ready = true;
    }
    const until = Math.min(p.of.length, p.at + by), { items } = p.of;
    while (playing === p && p.at < until || p.i < items.length && items[p.i]!.t <= until) {
      // At each moment where something happened, and never further apart than the images of a screen.
      p.at = Math.min(until, p.at + TICK_MS, Math.max(p.at, items[p.i]?.t ?? Infinity));
      const mine: Hand[] = [];
      let touched = false, moved = false, walked = false, keyed = false; const ups: number[] = [];
      for (let i = items[p.i]; i && i.t <= p.at && !(touched && ('touch' in i || 'screens' in i)) && !(moved && 'objects' in i) && !(walked && 'people' in i) && !(keyed && 'keys' in i); i = items[++p.i]) if ('screens' in i) { onWall = i.screens; ups.push(...i.ups); touched = true; } else if ('touch' in i) { points = i.touch; touched = true; } else if ('films' in i) p.films = i.films; else if ('objects' in i) { p.objects = i.objects; moved = true; } else if ('people' in i) { p.people = i.people; walked = true; } else if ('feeds' in i) p.feeds = i.feeds; else if ('keys' in i) { p.keys = i.keys; keyed = true; } else if ('talk' in i) p.talk = joined(p.talk, i.talk); else { const h = again(i); if (h) mine.push({ ...h, t: p.from + i.t } as Hand); }
      t = p.from + p.at;
      yield { t, touch: points, hands: mine, ...(p.objects.length && { objects: p.objects }), ...(p.people && { people: p.people }), ...clockOf(p.of, p.at), ...(p.films && { films: p.films }), ...(p.talk && { talk: p.talk }), ...(p.feeds && { feeds: p.feeds }), ...(p.keys && { keys: p.keys }), ...((onWall.length || ups.length) && { screens: { points: onWall, ups } }) };
      if (p.keys) p.keys = still(p.keys);
      if (p.talk) p.talk = joined(undefined, p.talk, true);
    }
    if (p.at >= p.of.length && p.i >= items.length && playing === p) ended(); else changed();
  }
  stand();
  return me;
}

const rec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v), num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** What was kept on this PC may be damaged, or of another version: then as on the first day. */
function good(v: unknown): SimSave | null {
  if (!rec(v) || !rec(v.pucks) || !Array.isArray(v.printed) || !Array.isArray(v.sides)) return null;
  const { pucks, printed, third, sides } = v as unknown as SimSave, is = (q: unknown) => rec(q) && [q.x, q.y, q.angle].every(num) && typeof q.on === 'boolean';
  if (!is(pucks[1]) || !is(pucks[2]) || pucks[3] !== undefined && !is(pucks[3]) || !sides.length || !sides.every(s => SIDES.includes(s))) return null;
  try { tableSettings(printed[0], printed[1], 0, third); } catch { return null; }
  const objects = rec(v.objects) ? Object.fromEntries(Object.entries(v.objects).filter(([, o]) => is(o)).map(([i, o]) => { const { on, x, y, angle } = o as SimPuck; return [i, { on, x, y, angle }]; })) : undefined;
  return { ...(objects && { objects }), pucks: structuredClone(pucks), printed: [printed[0], printed[1]], ...(third !== undefined && { third }), sides: [...sides], noise: v.noise === true, ...(rec(v.floor) && { floor: { real: v.floor.real !== false, ...(num(v.floor.width) && num(v.floor.height) && { width: v.floor.width, height: v.floor.height }) } }) };
}
const NONE: Readonly<Record<Id, TableThing>> = {};
/** The clock on the wall of a kept visit, so long after its start. */
const clockOf = ({ wall }: Recording, by: number): { clock?: WallClock } => { return wall ? { clock: clockLater(wall, by) } : {}; };
/** The last hand may come after the last image: the visit is as long as both. A replay to a shorter length would never reach its end. */
const whole = (r: Recording): Recording => ({ ...r, length: Math.max(r.length, r.items.at(-1)?.t ?? 0) });
const numbers = (v: unknown, third: unknown): boolean => { if (!Array.isArray(v) || v.length !== 2) return false; try { tableSettings(v[0], v[1], 0, third as number | undefined); return true; } catch { return false; } };
/** What several moments of one image said; `quiet`: what is left of it in the next one. */
const joined = (was: TalkFacts | undefined, is: TalkFacts, quiet = false): TalkFacts => { if (quiet && !Object.values(is).some(f => f.heard)) return is; return Object.fromEntries(Object.entries(is).map(([id, { heard, ...f }]) => { const all = quiet ? [] : [...(was && Object.hasOwn(was, id) ? was[id]!.heard ?? [] : []), ...heard ?? []]; return [id, { ...f, ...(all.length && { heard: all }) }]; })); };
/** What happened is in one image only. */
const still = (k: KeyFacts): KeyFacts => Object.values(k).some(f => f.changes || f.codes) ? Object.fromEntries(Object.entries(k).map(([source, { changes: _, codes: __, ...f }]) => [source, f])) : k;
const names = (v: unknown): boolean => Array.isArray(v) && v.every(n => typeof n === 'string');
const lengths = (v: unknown): v is Films => rec(v) && Object.values(v).every(num);
const isRecording = (v: unknown): v is Recording => rec(v) && v.format === 1 && num(v.length) && (v.printed === undefined ? v.third === undefined : numbers(v.printed, v.third)) && (v.wall === undefined || rec(v.wall) && num(v.wall.ms) && num(v.wall.day) && (v.wall.date === undefined || dateParts(v.wall.date) !== null)) && (v.films === undefined || lengths(v.films)) && (v.feeds === undefined || names(v.feeds)) && Array.isArray(v.items) && v.items.every((i, k, l) => rec(i) && num(i.t) && (k === 0 || i.t >= (l[k - 1] as Item).t) && (rec(i.hand) ? ['press', 'turn', 'newVisit', 'set'].includes(String(i.hand.kind)) : i.films !== undefined ? lengths(i.films) : i.objects !== undefined ? isPoses(i.objects) : i.people !== undefined ? isPeople(i.people) : i.talk !== undefined ? isTalk(i.talk) : i.keys !== undefined ? isKeys(i.keys) : i.feeds !== undefined ? names(i.feeds) : i.screens !== undefined ? Array.isArray(i.screens) && i.screens.every(p => rec(p) && num(p.id) && num(p.x) && num(p.y) && typeof p.output === 'string') && Array.isArray(i.ups) && i.ups.every(num) : Array.isArray(i.touch) && i.touch.every(p => rec(p) && num(p.id) && num(p.x) && num(p.y))));
