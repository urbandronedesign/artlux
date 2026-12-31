// One visit that runs, without any window: table, graph, logic and room, joined frame by frame (build.md §5, "One frame").
import { isPhoneId, phoneSecrets, withoutSecrets, FORMAT, PUCKS } from '@artlux/ix-contracts';
import type { PhoneFacts, AvFacts, Films, FrameResult, FrameState, Hand, Input, LogLine, Ms, Order, PlayIn, PlayOut, PlaySave, Problem, Probe, Project, PuckId, PuckPose, Registry, ShowFacts, TableEvent, TableSettings, TalkFacts, Value, Visit, WallClock } from '@artlux/ix-contracts';
import { startVisit, step } from '@artlux/ix-logic';
import { evaluateFrame, isLane, lanesIn, partAt, registry as library, startFrame } from '@artlux/ix-graph';
import { startTable, stepTable } from '@artlux/ix-table';
import { evaluateRoom } from '@artlux/ix-room';
import { numbered, startNumbers } from './people.ts';
import type { Numbers } from './people.ts';

export { BEST_THREE, glassWords, PRINTED_PUCKS, printedPuck, tableSettings, thirdPuck } from '@artlux/ix-table';
export { echo } from './talk.ts';
export { createKeyHearing, createMidiBank, ELSEWHERE, MIDI_REFUSED, NO_MIDI, NO_PAD, PAD_ELSEWHERE, readKey, startReader } from './keys.ts';
export type { KeyHearing, KeyPress, ReaderState } from './keys.ts';
export { createPhoneRoom, PHONE_GONE, PHONE_SILENT } from './phones.ts';
export type { PhoneRoom, PhoneSays } from './phones.ts';
export { blockButtons, handsOf, shownPage, TEST_TABLE, testFeet, testTable, touchable } from './touch.ts';
export type { BlockButton, Touchable } from './touch.ts';

export interface PlayOptions { registry?: Registry; /** Without it the table knows no puck, only fingers. */ table?: TableSettings; /** What the clock says at the first image. Without it, that image would show another hour than the next one, and a Threshold on it would fire. */ clock?: WallClock; films?: Films; tables?: PlayIn['tables']; folders?: PlayIn['folders']; show?: ShowFacts; av?: AvFacts; talk?: TalkFacts; /** What stands on the table at the start. */ objects?: PlayIn['objects']; /** Who is on the floor at the start. */ people?: PlayIn['people']; /** What is down at the start. */ keys?: PlayIn['keys']; /** The phones at the start. */ phones?: PlayIn['phones']; /** Which live senders give pictures at the start. */ feeds?: PlayIn['feeds']; /** Only at the start: which chance this visit has. The app gives a new number each time; without one every start is the same, which a test and a preview want. */ chance?: number }
/** A value: every function gives a new one. The app reads `visit` (which runs a button may name, which states are active) and, after a restore, `t`: its clock goes on from there. */
interface Brief { id: number; x: number; y: number; more: boolean }
export interface Play {
  readonly project: Project;
  readonly visit: Visit;
  /** The clock of the last frame. `visit.now` may be behind it, after a chain of timers that was cut. */
  readonly t: Ms;
  readonly registry: Registry;
  readonly settings: TableSettings;
  readonly table: ReturnType<typeof startTable>;
  /** Fingers that a button or a puck has, until they lift. */
  readonly taken?: readonly number[];
  /** Fingers that lifted in the image they came in, or in the next: the graph sees each for two images, for an event is heard one image after it and must find what it tells of. `more`: one image more; else its lift is told now. Not saved. */
  readonly brief?: readonly Brief[];
  /** Fingers that came in the last image. */
  readonly came?: readonly number[];
  readonly frame: FrameState;
  /** Given by the last steps, for the next frame. */
  readonly orders: Order[];
  /** `restored`: nobody knows if the project is still the one of the save. */
  readonly edited: false | 'edited' | 'restored';
  /** Until the first image after a restore: also when the project is changed before it. */
  readonly restored?: true;
  /** Pucks that were here at the save and that the new table has not seen yet. `from`: the first frame after the restore; null when there was none. */
  readonly waiting: { pucks: PuckId[]; from: Ms | null };
  /** Where the nodes saw the pucks last. */
  readonly pucks: PuckPose[];
  /** Pucks that were lifted, since when. Their puck UIs wait for them: the visit has not heard of it. Not saved: after a restart a puck that is not there is waited for anyway. */
  readonly away: Partial<Record<PuckId, Ms>>;
  /** Of the people on the floor. Only the next number is saved. */
  readonly people: Numbers;
  /** What a puck had turned before a restart: the new table counts from 0 again. Forgotten when it is lifted. */
  readonly turned: Partial<Record<PuckId, number>>;
  /** Not saved: after a restore a trouble that goes on is said once more. */
  readonly said: Said;
  /** The parts of the addresses of the phones that this visit has been told: `savePlay` keeps none of them. */
  secrets?: readonly string[];
  /** The next number for a phone that is new, in this visit: whoever counts them (the app) goes on from here after a restart. */
  phones?: { visit: number; next: number };
}
interface Said {
  /** Lines that may repeat, and the last image each was in; the oldest first. */
  readonly lines: ReadonlyMap<string, Ms>;
  /** By channel (and puck), for `set` and for `clamped`: when a value was last passed on, and the newest one that still waits. */
  readonly values: ReadonlyMap<string, { at: Ms; held: LogLine | null }>;
}
export interface Played { play: Play; out: PlayOut }

/** After a restart the table needs this long to say again which points are fingers (it holds a new one for 60 ms, and slow images come late). */
const RESUME_MS = 200;
/** Farther than this from where it was lost, a hand has carried it. */
const CARRIED_MM = 150;
const NO_PUCKS: TableSettings = { pucks: [], keepMs: 1000, maxFingers: 4 };
const make = (project: Project, visit: Visit, frame: FrameState, orders: Order[], o: PlayOptions): Play => {
  const settings = o.table ?? NO_PUCKS;
  return { project, visit, t: Math.max(visit.now, frame.t), registry: o.registry ?? library, settings, table: startTable(settings), frame, orders, edited: false, waiting: { pucks: [], from: null }, pucks: [], away: {}, people: startNumbers(), turned: {}, said: { lines: new Map(), values: new Map() } };
};

/** The first frame is computed at once, so the room is right from the first moment. */
export function startPlay(project: Project, t: Ms, options: PlayOptions = {}): Played {
  const s = startVisit(project, t, options.chance);
  return image(make(project, s.visit, startFrame(), s.orders, options), { t: s.visit.now, touch: [], hands: [], ...(options.clock && { clock: options.clock }), ...(options.films && { films: options.films }), ...(options.tables && { tables: options.tables }), ...(options.folders && { folders: options.folders }), ...(options.show && { show: options.show }), ...(options.av && { av: options.av }), ...(options.talk && { talk: options.talk }), ...(options.objects && { objects: options.objects }), ...(options.people && { people: options.people }), ...(options.keys && { keys: options.keys }), ...(options.phones && { phones: options.phones }), ...(options.feeds && { feeds: options.feeds }) }, s.log);
}

/** The visit hears of it at the next frame. */
export const changeProject = (play: Play, project: Project): Play => project === play.project ? play : { ...play, project, edited: 'edited' };

// The address of the phones holds the key that lets them in. A node may have put it anywhere, into a picture or a channel: so every word of the save is looked at.
export const savePlay = ({ visit, frame, orders, pucks, people, phones, secrets }: Play): PlaySave => withoutSecrets({ format: FORMAT, visit, frame, orders, pucks, ...(people.next > 1 && { people: people.next }), ...(phones && phones.next > 1 && { phones: phones.next }) }, secrets ?? []);

export function restorePlay(project: Project, save: PlaySave, options: PlayOptions = {}): { ok: true; play: Play } | { ok: false; reason: string } {
  const no = (reason: string) => ({ ok: false as const, reason });
  if (save?.format !== FORMAT || save.visit?.format !== FORMAT) return no(`the save has format ${save?.format !== FORMAT ? save?.format : save.visit?.format}, this app reads ${FORMAT}`);
  try {
    if (![save.visit.now, save.frame.t, save.visit.nextRun].every(Number.isFinite) || !save.visit.runs[0]) return no('the save is damaged');
    const here = PUCKS.filter(p => save.visit.pucks[p]?.here);
    const play: Play = { ...make(project, save.visit, save.frame, [...save.orders], options), ...(here.length && { table: startTable(options.table ?? NO_PUCKS, here) }), edited: 'restored', restored: true, waiting: { pucks: here, from: null }, people: startNumbers(save.visit.visit, Number.isSafeInteger(save.people) && save.people! > 0 ? save.people : 1), ...(isPhoneId(save.phones) && { phones: { visit: save.visit.visit, next: save.phones } }), pucks: (save.pucks ?? []).filter(p => here.includes(p.puck) && [p.at.x, p.at.y, p.angle, p.turned].every(Number.isFinite)) };
    // A frame for nothing: a save cut in the middle by the crash must be refused here, not stop the piece at its first image.
    const { failed } = image(play, { t: play.t, touch: [], hands: [] });
    return failed.length ? no(`the save is damaged: ${failed[0]}`) : { ok: true, play };
  } catch (e) { return no(`the save is damaged: ${e instanceof Error ? e.message : e}`); }
}

/** Each visit has another key, and an old one opens nothing. So a piece that runs for months keeps only the last ones. */
const MAX_SECRETS = 16;
/** What a play keeps of the phones of this image: the words that must not be saved, and the next free number. */
function phonesNow({ secrets = [], phones }: Play, facts: PhoneFacts | undefined, visit: number): Pick<Play, 'secrets' | 'phones'> {
  if (!facts) return {};
  const more = phoneSecrets(typeof facts.address === 'string' ? facts.address : '').filter(s => !secrets.includes(s));
  // Numbers are given once in a visit; a new one begins at 1.
  let next = phones?.visit === visit ? phones.next : 1;
  for (const p of facts.here) if (isPhoneId(p?.id) && p.id >= next) next = p.id + 1;
  return { ...(more.length && { secrets: [...secrets, ...more].slice(-MAX_SECRETS) }), phones: { visit, next } };
}

/** What the caller gave stays the caller's: the graph freezes what it reads. No NaN gets in, a save could not hold it. */
function copy(v: Value): Value {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'object' || v === null) return v;
  return Array.isArray(v) ? v.map(copy) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x as Value)])) as unknown as Value;
}
/** One output of a scene may be this long, counted about as JSON writes it; as in ix-scene, whose page counts exactly. The names of one hand: as many as the page sends in one image. */
const MAX_GIVEN = 100_000, MAX_PINS = 200, MAX_NAME = 200, MAX_DEEP = 8;
/**
 * What the code of a scene gives, made anew: only plain numbers, words, switches, colours, points and lists of them. It is kept in every save, so
 * nothing else gets in. What cannot be used becomes null, which fits no output: so its node says it.
 */
function given(values: unknown): Record<string, Value> {
  const out: [string, Value][] = [];
  if (typeof values !== 'object' || values === null) return {};
  for (const name of Object.keys(values).slice(0, MAX_PINS)) {
    if (name.length > MAX_NAME || name === '__proto__') continue;
    let room = MAX_GIVEN, good = true;
    const num = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n), no = (): Value => { good = false; return null; };
    const make = (v: unknown, deep: number): Value => {
      room -= typeof v === 'string' ? v.length + 2 : 2;
      if (room < 0 || deep > MAX_DEEP) return no();
      if (typeof v === 'string' || typeof v === 'boolean') return v;
      if (typeof v === 'number') return num(v) ? v + 0 : no();   // `+ 0`: JSON cannot write -0
      if (Array.isArray(v)) { const l: Value[] = []; for (const x of v) { l.push(make(x, deep + 1)); if (!good) break; } return l; }
      if (typeof v !== 'object' || v === null) return no();
      const { r, g, b, x, y, kind, m } = v as Record<string, unknown>, keys = Object.keys(v).length;
      if (kind === 'transform') { room -= 30; return keys === 2 && Array.isArray(m) && m.length === 16 && m.every(num) ? { kind, m: m.map(n => n + 0) } : no(); }
      return keys === 3 && num(r) && num(g) && num(b) ? { r: r + 0, g: g + 0, b: b + 0 } : keys === 2 && num(x) && num(y) ? { x: x + 0, y: y + 0 } : no();
    };
    const v = make((values as Record<string, unknown>)[name], 0);
    out.push([name, good ? v : null]);
  }
  return Object.fromEntries(out);
}
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  const k = Object.keys(a);
  return k.length === Object.keys(b).length && k.every(x => Object.hasOwn(b, x) && same((a as Record<string, unknown>)[x], (b as Record<string, unknown>)[x]));
}

/** A line that comes again within this time is the same trouble going on: a hand held on a locked channel would say it 60 times a second. */
const QUIET_MS = 1000, MAX_SAID = 500;
/**
 * What is passed on. States entered and left always are: each one is something that happened, and a machine may go round in less than a
 * second. Values: one line a second for each channel, and always the last one, with its own time, when its second is over.
 */
function news(before: Said, log: LogLine[], t: Ms, newVisit: boolean): { log: LogLine[]; said: Said } {
  if (!log.length && !before.lines.size && !before.values.size) return { log, said: before };
  const lines = new Map([...before.lines].filter(([, at]) => t - at < QUIET_MS)), values = new Map(before.values), out: LogLine[] = [];
  const moving = (l: LogLine) => l.kind === 'set' || l.kind === 'clamped', of = (l: LogLine) => `${l.kind} ${l.channel}/${l.puck ?? ''}`, newest = new Map(log.filter(moving).map(l => [of(l), l]));
  // A new visit puts the channels back: what waits belongs before it, or an old value would be the last one said.
  for (const [k, v] of before.values) {
    if (!newVisit && t - v.at < QUIET_MS) continue;
    if (v.held && (newVisit || !newest.has(k))) { out.push(v.held); values.set(k, { at: t, held: null }); } else values.delete(k);
  }
  for (const l of log) {
    if (l.kind === 'enter' || l.kind === 'leave') out.push(l);
    else if (moving(l)) {
      const k = of(l), v = values.get(k);
      if (newVisit) { out.push(l); values.set(k, { at: t, held: null }); }
      else if (newest.get(k) !== l) continue;
      else if (v) values.set(k, { at: v.at, held: l });
      else { out.push(l); values.set(k, { at: t, held: null }); }
    } else {
      const k = `${l.kind} ${l.text}`;
      if (!lines.delete(k)) out.push(l);
      lines.set(k, t);      // put back at the end: the one not heard for longest is first
    }
  }
  for (const k of lines.keys()) { if (lines.size <= MAX_SAID) break; lines.delete(k); }
  return { log: out, said: { lines, values } };
}

export interface FrameOptions {
  /** Every line of this image, also those that repeat, and the values that still waited from the images before. For who must say what one hand did. */
  fullLog?: boolean;
  /** Times the nodes of this image (ix-graph, createProbe). Absent: nothing is measured. */
  probe?: Probe;
}
export function playFrame(play: Play, input: PlayIn, options: FrameOptions = {}): Played { const { play: next, out } = image(play, input, [], options.fullLog, options.probe); return { play: next, out }; }
/** Nothing waits any more, or it would be said twice. */
const whole = (before: Said, said: Said, log: LogLine[]): { log: LogLine[]; said: Said } =>
  ({ log: [...[...before.values.values()].flatMap(v => v.held ?? []), ...log], said: { ...said, values: new Map([...said.values].map(([k, v]) => [k, { at: v.at, held: null }])) } });

/** The nodes of a graph, by its path. */
function nodesOf(p: Project, path: string): { has: (id: string) => boolean } | undefined {
  const [kind, id] = [path.slice(0, path.indexOf(':')), path.slice(path.indexOf(':') + 1)], all = kind === 'block' ? p.blocks : kind === 'puck' ? p.pucks : undefined;
  const nodes = path === 'root' ? p.root.nodes : all && Object.hasOwn(all, id) ? all[id]!.graph.nodes : undefined;
  return nodes && { has: id => Object.hasOwn(nodes, id) };
}
/** Orders that wait while the graph fails. */
const MAX_ORDERS = 10_000;
/** `failed`: what stopped with an error. The rest of the image went on without it, so one fault never stops the piece for good. */
function image({ restored, ...play }: Play, input: PlayIn, begun: LogLine[] = [], full = false, probe?: Probe): Played & { failed: string[] } {
  const { project, registry, settings } = play, said: Problem[] = [], failed: string[] = [];
  let log = begun;
  const attempt = <T>(what: string, run: () => T, otherwise: T): T => {
    try { return run(); } catch (e) { const text = `${what} failed: ${e instanceof Error ? e.message : e}`; failed.push(text); said.push({ level: 'error', text }); return otherwise; }
  };
  // Time never goes back: a node would live the same time twice. It stands still until the clock has caught up.
  const t = input.t >= play.t && input.t < Infinity ? input.t : play.t;
  if (t !== input.t) said.push({ level: 'warning', text: 'The clock went back, or is not a number: time stands still until it catches up.' });

  // 1. The table, so that the graph sees the pucks where they are now.
  const points = input.touch.map(p => ({ ...p })), table = attempt('The table', () => stepTable(settings, play.table, { t, points }), { state: play.table, pucks: [], events: [] });
  const taken = [...new Set([...play.taken ?? [], ...input.hands.flatMap(h => h.kind === 'taken' ? [h.finger] : [])])].filter(id => table.state.touches.some(q => q.id === id) || play.brief?.some(b => b.id === id) || input.screens?.points.some(q => q.id === id));
  const { pucks, waiting } = reconcile(play, restored === true, table.pucks.map(p => p.puck), table.events, t);
  const { heard: soon, away } = patience(play, pucks, table.pucks.length, t), lifted = PUCKS.filter(p => away[p] !== undefined);
  const placed = pucks.filter(p => p.is === 'placed').map(p => p.puck), came = table.events.flatMap(e => e.kind === 'finger' && e.phase === 'down' ? [e.id] : []),
    short = table.events.flatMap((e): Brief[] => e.kind === 'finger' && e.phase === 'up' && (came.includes(e.id) || play.came?.includes(e.id)) ? [{ id: e.id, x: e.at.x, y: e.at.y, more: came.includes(e.id) }] : []),
    brief = [...short, ...(play.brief ?? []).filter(b => b.more && !table.state.touches.some(q => q.id === b.id)).map(b => ({ ...b, more: false }))],
    ups = table.events.flatMap(e => e.kind === 'finger' && e.phase === 'up' && !short.some(b => b.id === e.id) ? [e.id] : []).concat((play.brief ?? []).flatMap(b => b.more ? [] : [b.id])).concat(input.screens?.ups ?? []), resumed = waiting.from !== null && t - waiting.from <= RESUME_MS;
  // For the nodes, a puck the new table has not seen yet is lost, not gone: or each restart would lift it and place it again.
  const turned = Object.fromEntries(table.pucks.flatMap((p): [PuckId, number][] => {
    const was = play.waiting.pucks.includes(p.puck) ? play.pucks.find(x => x.puck === p.puck) : undefined, by = was ? ((p.angle - was.angle) % 360 + 540) % 360 - 180 : 0;   // the short way round
    const before = was ? was.turned + by - p.turned : placed.includes(p.puck) ? 0 : play.turned[p.puck] ?? 0;   // carried elsewhere in one image: a new placement counts from 0
    return before ? [[p.puck, before]] : [];
  })) as Play['turned'];
  // The table takes one that it finds again soon for the same placement, also half a metre away: so it says no word, and only the way tells.
  const again = ({ puck, at, state }: PuckPose): Ms | undefined => {
    const was = play.pucks.find(q => q.puck === puck);
    return placed.includes(puck) ? (soon.some(i => i.puck === puck) ? undefined : t) : was?.state === 'lost' && state === 'here' && Math.hypot(at.x - was.at.x, at.y - was.at.y) > CARRIED_MM ? t : was?.back;
  };
  const poses = [...table.pucks.map(p => { const by = turned[p.puck], back = again(p); return by || back !== undefined ? { ...p, ...(by && { turned: p.turned + by }), ...(back !== undefined && { back }) } : p; }), ...play.pucks.filter(p => waiting.pucks.includes(p.puck)).map(p => ({ ...p, state: 'lost' as const }))].sort((a, b) => a.puck - b.puck);
  // Fingers only: the feet of a puck are no hand. One that is gone at once is there for two images, so that a quick tap is seen, and what it touched is still there when that is heard.
  const fingers = [...new Map([...brief.map(b => [b.id, { x: b.x, y: b.y }] as const), ...table.state.touches.filter(p => p.role === 'finger').map(p => [p.id, p.at] as const), ...table.events.flatMap(e => e.kind === 'finger' && e.phase === 'down' ? [[e.id, e.at] as const] : [])])].map(([id, at]) => { const since = table.events.find(e => e.kind === 'finger' && e.phase === 'down' && e.id === id && e.since !== undefined) as { since?: Ms } | undefined; return { id, x: at.x, y: at.y, ...(since && { since: since.since! }) }; });

  // 2. The document changed since the last frame. Before the graph: a node must never be computed for a visit that does not fit its document.
  let visit = play.visit, orders = play.orders;
  if (play.edited) {
    const r = attempt('The edit', () => step(project, visit, { t: visit.now, kind: 'edited' }), { visit, orders: [], log: [] });
    // A restore is no event: if this changes nothing, the project is the one of the save, and nothing is said either.
    if (play.edited === 'edited' || !same(r.visit, visit)) { visit = r.visit; orders = orders.concat(r.orders); log = log.concat(r.log); }
  }

  // What a scene gives to somebody who is not there: a run that has ended, or a node that an edit took away.
  let lanes = play.frame.last;
  const heard = (l: Order[]): Order[] => l.filter(o => {
    if (o.kind !== 'gave') return true;
    // A run of a frame comes and goes with its list: nothing is said when it is gone.
    if (isLane(o.run)) { const part = partAt(visit, lanesIn(lanes), o.run); return part !== undefined && !!nodesOf(project, part)?.has(o.node); }
    const run = Object.hasOwn(visit.runs, o.run) ? visit.runs[o.run]! : undefined;
    if (run && nodesOf(project, run.part)?.has(o.node)) return true;
    log = log.concat({ t, kind: 'late', text: `outputs of ${o.node}: ${run ? 'the node is not there any more' : `run ${o.run} has ended`}, so they are ignored`, run: o.run });
    return false;
  });
  if (play.edited) orders = heard(orders);

  // The logic knows no runs of a frame, so their events go straight to the graph.
  const inLanes = input.hands.flatMap(h => h.kind === 'press' && isLane(h.run) ? [{ run: h.run, node: h.node, pin: h.pin, t: Number.isFinite(h.t) ? Math.min(h.t, t) : t, ...(h.data !== undefined && { data: copy(h.data) }) }] : []);

  // 3. The graph up to t, with the orders of the last frame.
  // Failed: the last values stay, and the orders wait, or a film would never hear its start.
  const { numbers, people } = numbered(play.people, visit.visit, input.people, t), seen = visit, still: FrameResult = { state: play.frame, values: play.frame.last, inputs: [], problems: [] };
  const frame = attempt('The graph', () => evaluateFrame(project, registry, visit, play.frame, { t, orders, pucks: poses, touches: fingers, ...(inLanes.length && { pressed: inLanes }), ...(input.screens && { screens: input.screens.points }), ...(taken.length && { taken }), ups, placed, ...(table.waiting && { waiting: table.waiting }), resumed, ...(lifted.length && { away: lifted }), ...(input.clock && { clock: input.clock }), ...(input.films && { films: input.films }), ...(input.tables && { tables: input.tables }), ...(input.folders && { folders: input.folders }), ...(input.av && { av: input.av }), ...(input.talk && { talk: input.talk }), ...(input.objects && { objects: input.objects }), ...(people && { people }), ...(input.keys && { keys: input.keys }), ...(input.phones && { phones: input.phones }), ...(input.feeds && { feeds: input.feeds }), ...(input.show && { show: input.show }) }, probe), still);
  Object.freeze(frame.values);

  lanes = frame.values;
  // 4. One step for each input, then the time. Their orders wait for the next frame.
  let next: Order[] = frame === still ? orders.slice(-MAX_ORDERS) : [];
  // Joined, never `push(...list)`: after a long sleep a step may say more than one call can take.
  const fired: PlayOut['fired'] = [];
  const send = (i: Input) => { if (i.kind === 'fired') fired.push({ t: i.t, run: i.run, node: i.node, pin: i.pin }); attempt(`The input ${i.kind}`, () => { const r = step(project, visit, i); visit = r.visit; next = next.concat(r.orders); log = log.concat(r.log); }, undefined); };
  for (const part of inOrder(project, visit.now, t, frame.inputs, soon, input.hands)) {
    if (part.newVisit !== null) send({ t: part.newVisit, kind: 'newVisit' });
    log = log.concat(part.lost);
    for (const i of part.inputs) if (i.kind === 'head' || i.kind === 'gave') next = next.concat(i); else send(i as Input);
  }
  send({ t, kind: 'time' });
  // Also for a run that ended in this very image: what its scene still says has nobody to go to.
  next = heard(next);

  const room = attempt('The room', () => evaluateRoom(project, frame.values, t), { t, screens: {}, strips: {}, problems: [] }), few = news(play.said, log, t, visit.visit !== seen.visit), told = full ? whole(play.said, few.said, log) : few;
  return {
    play: { ...play, ...phonesNow(play, input.phones, visit.visit), visit, t, table: table.state, taken, brief, came, frame: frame.state, orders: next, edited: false, waiting, pucks: poses, away, people: numbers, turned, said: told.said },
    failed,
    out: { values: frame.values, visit: seen, room, pucks: poses, ...(table.waiting && { waiting: table.waiting }), ...(people && { people }), touches: table.events.filter(e => e.kind === 'finger'), fired, log: told.log, ...(frame.show && { show: frame.show }), ...(frame.said && { said: frame.said }), ...(frame.phone !== undefined && { phone: frame.phone }), problems: [...said, ...frame.problems, ...room.problems] },
  };
}

type PuckIn = Input & { kind: 'puck' };
/**
 * After a restore the table knows nothing, the visit still has its pucks. One that is seen was here all the time: no event.
 * One that is not seen is lifted after `keepMs`, as if it had been lost at the first frame. (Counted from there, not from the save: the PC may have been off for an hour.)
 */
function reconcile({ waiting, settings }: Play, restored: boolean, seen: PuckId[], events: TableEvent[], t: Ms): { pucks: PuckIn[]; waiting: Play['waiting'] } {
  const wait = waiting.pucks, from = waiting.from ?? (restored ? t : null), gone = wait.filter(p => !seen.includes(p) && t - (from ?? t) >= settings.keepMs);
  const pucks: PuckIn[] = gone.map(puck => ({ t, kind: 'puck', puck, is: 'lifted' }));
  for (const e of events) if (e.kind !== 'finger' && !wait.includes(e.puck)) pucks.push({ t, kind: 'puck', puck: e.puck, is: e.kind });
  return { pucks, waiting: { pucks: wait.filter(p => !seen.includes(p) && !gone.includes(p)), from } };
}

/**
 * A puck that comes back soon was not away for its puck UI: the visit hears nothing, so everything there is as it was. A choice, a place in its states and a film
 * need nothing on the patch for that. It is held back for the visit only: the node *Puck* says at once that nothing lies there.
 * `here`: so many lie there now. One that waits gives its place to another puck, or three of them would play.
 */
function patience({ away: was, settings: { backMs = 0, atOnce = Infinity } }: Play, pucks: PuckIn[], here: number, t: Ms): { heard: PuckIn[]; away: Play['away'] } {
  const heard: PuckIn[] = [], away = { ...was }, end = (puck: PuckId) => { delete away[puck]; heard.push({ t, kind: 'puck', puck, is: 'lifted' }); };
  for (const i of pucks) {
    if (i.is === 'lifted' && backMs > 0) away[i.puck] = i.t;
    else if (i.is === 'placed' && away[i.puck] !== undefined) delete away[i.puck];
    else heard.push(i);
  }
  const left = PUCKS.filter(p => away[p] !== undefined).sort((a, b) => away[a]! - away[b]!);
  for (const [k, p] of left.entries()) if (t - away[p]! >= backMs || here + left.length - k > atOnce) end(p);
  // Who goes makes room first.
  return { heard: heard.sort((a, b) => Number(a.is === 'placed') - Number(b.is === 'placed')), away };
}

const cmp = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0, RANK = { writes: 0, puck: 1, fired: 2, go: 3, head: 4, gave: 5 };
/** `head` and `gave` are orders, and no inputs: the logic has nothing to say about them. */
type Some = (Input | Order) & { kind: keyof typeof RANK };
/** The inputs of one visit in this frame. The first part is the visit that runs; each *new visit* opens another one. */
interface Part { newVisit: Ms | null; inputs: Some[]; lost: LogLine[] }

/** All that came in this frame, in the order in which it is played. `now`: where the visit is, `t`: the frame. */
function inOrder(project: Project, now: Ms, t: Ms, nodes: Input[], pucks: PuckIn[], hands: Hand[]): Part[] {
  const until = (x: Ms) => Number.isFinite(x) ? Math.min(x, t) : t, counts = (x: Ms) => Math.max(now, until(x));      // older than the visit: now
  const parts: Part[] = [{ newVisit: null, inputs: [], lost: [] }], from = (x: Ms) => parts.findLast(p => p.newVisit === null || p.newVisit <= counts(x))!;
  // The hand wins over the nodes for the whole image. A puck counts only for a channel that each puck has.
  const place = (w: { channel: string; puck?: PuckId }) => project.channels[w.channel]?.of === 'puck' ? `${w.channel}/${w.puck}` : w.channel, held = new Set<string>();
  // Hands at the same moment stay as they came: a *new visit* cuts the list where it stands.
  for (const h of [...hands].sort((a, b) => until(a.t) - until(b.t))) {
    const p = parts.at(-1)!, at = until(h.t);
    switch (h.kind) {
      case 'newVisit': parts.push({ newVisit: counts(h.t), inputs: [], lost: [] }); break;
      case 'press': if (!isLane(h.run)) p.inputs.push({ t: at, kind: 'fired', run: h.run, node: h.node, pin: h.pin, ...(h.data !== undefined && { data: copy(h.data) }) }); break;
      case 'go': p.inputs.push({ t: at, kind: 'go', machine: h.machine, state: h.state }); break;
      case 'head': if (Number.isFinite(h.at)) p.inputs.push({ t: at, kind: 'head', run: h.run, node: h.node, at: h.at, playing: h.playing === true }); break;
      case 'taken': break;
      case 'gave': p.inputs.push({ t: at, kind: 'gave', run: h.run, node: h.node, values: given(h.values) }); break;
      default: held.add(place(h)); p.inputs.push({ t: at, kind: 'writes', writes: [{ channel: h.channel, value: copy(h.value), ...(h.puck !== undefined && { puck: h.puck }), author: h.kind === 'set' ? { by: 'author' } : { by: 'hand', ...(h.puck !== undefined && { puck: h.puck }) } }] });
    }
  }
  for (const i of pucks) from(i.t).inputs.push(i);
  for (const i of nodes) {
    const p = from(i.t);
    // It was computed for the visit before. The step would refuse most of it, but not what comes from the project itself: run 0 is always there.
    if (p !== parts[0]) {
      const late = (run: number, text: string) => p.lost.push({ t: p.newVisit!, kind: 'late', text: `${text}: a new visit has begun, so it is ignored`, run });
      if (i.kind === 'fired') late(i.run, `"${i.pin}" of ${i.node}`);
      else if (i.kind === 'writes') for (const w of i.writes) if (w.author.by === 'node') late(w.author.run, `${w.channel}, written by ${w.author.node}`);
    } else if (i.kind === 'writes') { const writes = i.writes.filter(w => !held.has(place(w))); if (writes.length) p.inputs.push({ ...i, writes }); }
    else if (i.kind === 'fired') p.inputs.push(i);
  }
  // At one moment: writes, pucks, events by run, node, pin (build.md §4). Two old ones count as one moment, but what came first stays first.
  for (const p of parts) p.inputs.sort((a, b) => counts(a.t) - counts(b.t) || RANK[a.kind] - RANK[b.kind] || a.t - b.t
    || (a.kind === 'fired' && b.kind === 'fired' ? a.run - b.run || cmp(a.node, b.node) || cmp(a.pin, b.pin) : 0));
  return parts;
}
