// The side of the app: which nodes the page needs now, what has changed in them, and what comes back. No Electron: whoever has the page gives a port.
// One page draws for all: the sheet of the outputs, the previews on the canvas, a window of an author, the pointer on a wire.
import { codeScene, isRef, RENDERER_3D, SHADER, SHADER_MATERIAL, THREE_CODE } from '@artlux/ix-contracts';
import type { Drawn, Graph, Id, Ms, PlayOut, Point, Project, RunId, Value } from '@artlux/ix-contracts';
import { drawn as drawnOf, nothingDrawn, partAt } from '@artlux/ix-graph';
import type { DrawnState } from '@artlux/ix-graph';
import type { Untimed } from '@artlux/ix-puck';
import type { TableSize } from '../camera.ts';
import { codeHears, codeKey, codesOf, codeText, inputsOf, signOf } from '../code.ts';
import type { CodeText } from '../code.ts';
import type { SceneProblem } from '../host.ts';
import { budget } from '../file.ts';
import { answerFile, createFeeder, createRare, createSuspects, goodGave, goodPress, grownSet, shadeless, HANDS, HANDS_BUDGET, readNames, readProblems, runsOf } from '../link-parts.ts';
import type { LinkFiles, LiveLook, LiveNow, Runs } from '../link-parts.ts';
import type { Finger, View } from '@artlux/ix-draw/api';
import type { Told } from '../studio.ts';
import { graphOf } from '../table-page/read.ts';
import type { FromStudio, Key, Part, Sheet, ToStudio, Want } from './messages.ts';

export { HELLO, OUT, PORT, SENT } from './messages.ts';
export type { LinkFiles, LiveLook } from '../link-parts.ts';
export type { Finger, View, View as AuthorView } from '@artlux/ix-draw/api';
export interface StudioOptions {
  /** The 3D may be drawn smaller where the card is too slow (*Resolution* of the 3D Renderer). Only for what plays: a picture that is kept is always full. */
  fit?: true;
  files: LinkFiles;
  /** Outputs and events of the code, to play in the next image. */
  hands?: (h: Untimed[]) => void;
  /** Each time they change, with `node`, `run`, `part`, and `line` of the code. */
  problems?: (p: SceneProblem[]) => void;
  live?: LiveLook;
  /** After each image: `sheet` says for which one, `measure` about once a second. */
  drawn?: (d: Extract<FromStudio, { kind: 'drawn' }>) => void;
  /** No sign of life for 5 s: end the PROCESS of the page, then load it again. It will say HELLO, and `connect` does the rest. */
  dead?: () => void;
  /** The page of the table runs now: then the outputs of code with the Space Table come from there. */
  table?: () => boolean;
  /** Its pictures stand in a room, perhaps at night: then it does not wait for a hand only. */
  alone?: () => boolean;
  now?: () => number;
}
/** `image` belongs to the link: draw the part `x, y, w, h` of it now, do not keep it. `width`, `height`: of the picture itself, of which this may be a smaller copy. */
export interface Look { image: ImageBitmap | null; x: number; y: number; w: number; h: number; width: number; height: number; /** Goes up with each new one. */ n: number; /** Why there is nothing to see. */ why: string | null }
/** As `tablePolicy`: `page` is its own address, `app` who may hold it in a frame. */
export const studioPolicy = (page: string, app = "'none'"): string => `default-src 'none'; script-src ${page} blob:; style-src ${page} 'unsafe-inline'; font-src ${page} blob: data:; img-src ${page} blob: data:; media-src blob:; connect-src blob: data:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors ${app}; sandbox allow-scripts allow-same-origin`;

const VIEW = '#view';
/** Wider than any picture. */
const WHOLE = 16_384;
const AHEAD = 2, LOOK_MS = 400, SILENT_MS = 5000, MINUTE = 60_000;
/** Who looks asks in each image. When nobody has asked for so long, it is not drawn any more. */
const FORGET_MS = 1500;
/** Stops that no node explains: then it rests, because each new start asks the same of the graphics card, and a driver that resets again and again takes the whole PC along. It waits for a hand. Only where nobody may be near, it is tried once in so long. */
const OFTEN = 3, REST_MS = 60_000;
/** A shader that somebody changed so short before a stop is the one to blame. When it ran for GOOD_MS, one may go back to it; after PROVEN_MS (a card that hangs is given up long before) it is nobody's suspect. */
const FRESH_MS = 30_000, GOOD_MS = 3000, PROVEN_MS = 12_000;
/** A shader that was set aside is tried once more by itself. Not more often: each time may stop the graphics card of the whole PC. */
const RETRY_MS = 60_000;
interface Eye { used: number; width: number; asked: number; every: number; ref?: Value }
/** Pictures that came together, closed when the last part of it is replaced. */
interface Lot { image: ImageBitmap; users: number }
/** The text of one shader of the project. `good`: the last one that ran well. */
interface Text { now: string; since: number; good: string; /** Somebody changed it, and it has not proven itself yet. What came with the project is no suspect. */ fresh: boolean }

const TOUCH = new Set(['artlux/touch-2d@1', 'artlux/touch-3d@1', 'artlux/model-parts@1', 'artlux/touch-places@1']);
/** Can a finger touch something in this picture: a *Touchable* that is on lies somewhere under it. */
export function canTouch(all: ReadonlyMap<Key, Drawn>, from: Key): boolean {
  const been = new Set<Key>(), look = (v: unknown, deep: number): boolean => typeof v === 'object' && v !== null && deep < 12 && (('node' in v && 'run' in v && go(`${v.run}/${v.node}`)) || Object.values(v).some(x => look(x, deep + 1)));
  const go = (k: Key): boolean => { const d = been.has(k) ? undefined : all.get(k); been.add(k); return !!d && (TOUCH.has(d.use) && d.in.Enabled !== false || d.use === THREE_CODE && codeHears(d) || look(d.in, 0)); };
  return go(from);
}
export { ownSize } from '../link-parts.ts';
export function createStudioLink(o: StudioOptions) {
  const now = o.now ?? (() => performance.now()), suspects = createSuspects(now), rare = createRare(now, 'The page that draws'), feeder = createFeeder(o.live, (m, give) => post(m, give));
  let port: MessagePort | null = null, session = 0, n = 0, drawn = 0, open = false, over = false, strict = false, begun = false;
  let project: Project | null = null, visit: Runs | null = null, table: TableSize = { width: 1660, height: 934 }, codes = new Map<string, CodeText>(), signs = '', sent = '', sheet: Sheet | null = null, sheetSent = true;
  let last: { t: Ms; seed: number; pucks: PlayOut['pucks']; run: Key[] } | null = null, waits = false, sentAt = -Infinity, resting = false;
  let running: string | null = null, guess = false, blamed: string | null = null, silent = 0, looked = now(), quiet = false, heard = false, careful = false, stops: number[] = [], until = 0, restedAt = 0, problems: SceneProblem[] = [], off: SceneProblem | null = null, waiting: string[] = [];
  /** All nodes that are needed, as the graph gave them, and what of it the page has not heard. */
  let state: DrawnState = nothingDrawn();
  const news = new Map<Key, Told>(), gone = new Set<Key>(), ended = new Set<Key>(), parts = new Map<RunId, string>();
  const eyes = new Map<string, Eye>(), shown = new Map<string, { lot: Lot; part: Part; n: number }>(), views = new Map<Key, View>();
  const shaders = new Map<string, Text>(), aside = new Map<string, { bad: string; good: string; again: number }>(), tried = new Map<string, string>(), refused = new Map<string, SceneProblem>();
  let count = 0, steady = 0, mayAgain = false, hangs: string | null = null;
  /** Only for a page that takes pictures of a copy: how many times larger all is drawn, and what is left out. */
  let grown = 1, shaded = true, hidden: ReadonlySet<Key> = new Set();
  const graphs = new WeakMap<Graph, { id: Id; code: CodeText; heard: boolean }[]>();

  const post = (m: ToStudio, give: Transferable[] = []) => { port?.postMessage(m, give); };
  const say = () => o.problems?.([...(off ? [off] : []), ...rare.problems, ...refused.values(), ...problems]);
  const drop = (id: string) => { const s = shown.get(id); if (s && --s.lot.users === 0) s.lot.image.close(); shown.delete(id); };
  const seen = (id: string): Eye | undefined => { const e = eyes.get(id); if (e && now() - e.used > FORGET_MS) { eyes.delete(id); drop(id); return undefined; } return e; };
  /** Its place in the project: the same for all runs of a block. */
  const placeOf = (d: { run: RunId; node: Id }) => `${parts.get(d.run) ?? '?'}/${d.node}`;
  const codesIn = (g: Graph) => {
    let c = graphs.get(g);
    if (!c) graphs.set(g, c = Object.entries(g.nodes).flatMap(([id, x]) => { const code = x.use === THREE_CODE ? codeText(x) : null; return code && code.code.trim() !== '' ? [{ id, code, heard: g.wires.some(w => w.from[0] === id && w.from[1] !== 'Picture' && w.from[1] !== 'Entity') }] : []; }));
    return c;
  };
  /** As the page wants it: the code of a *ThreeJS* goes its own way, and a shader that was set aside keeps its last good text. */
  const tell = (d: Drawn): Told => {
    const out: Told = { run: d.run, node: d.node, use: d.use, since: d.since, in: d.in, set: d.set };
    if (state.ended.has(`${d.run}/${d.node}`)) out.ended = true;
    if (d.use === THREE_CODE) { const part = parts.get(d.run); const { width, height } = codeScene(d.set); if (part !== undefined) out.code = { file: codeKey(part, d.node), width, height }; out.in = inputsOf({ use: d.use, at: [0, 0], set: d.set }, d.in); out.set = {}; }
    else if ((d.use === SHADER || d.use === SHADER_MATERIAL) && typeof d.set.Code === 'string') {
      const place = placeOf(d), text = d.set.Code, was = shaders.get(place), t = now();
      if (!was) shaders.set(place, { now: text, since: t, good: '', fresh: false }); else if (was.now !== text) shaders.set(place, { now: text, since: t, fresh: true, good: t - was.since > GOOD_MS && aside.get(place)?.bad !== was.now ? was.now : was.good });
      const no = aside.get(place);
      if (no?.bad === text) out.set = { ...d.set, Code: no.good }; else if (no) { aside.delete(place); if (refused.delete(place)) say(); }
    }
    if (grown !== 1) out.set = grownSet(d.use, out.set, grown); if (!shaded) out.in = shadeless(d.use, out.in);
    return out;
  };
  const flush = () => {
    if (!open || !last || !waits || n - drawn >= AHEAD) return;
    const want: Want[] = [];
    for (const [id] of eyes) { const e = seen(id); if (e) want.push({ id, width: e.width, every: e.every, ...(e.ref !== undefined && { ref: e.ref }) }); }
    // What nobody shows costs nothing; but the page must hear that a block has gone.
    const busy = want.length > 0 || last.run.length > 0 || (sheet?.places.length ?? 0) > 0 || news.size > 0 || gone.size > 0;
    waits = false;
    if (!busy && resting && signs === sent && sheetSent) return;
    resting = !busy; sentAt = now();
    if (signs !== sent) { sent = signs; mayAgain ||= n > 0; post({ kind: 'codes', codes: [...codes] }); }
    if (!sheetSent) { sheetSent = true; post({ kind: 'sheet', sheet }); }
    feeder.step();
    post({ kind: 'image', n: ++n, t: last.t, seed: last.seed, table, pucks: last.pucks, changed: [...news.values()], gone: [...gone], run: last.run, want });
    news.clear(); gone.clear();
  };
  let probing = false;
  const begin = () => {
    if (!port || !begun || now() < until) return;
    session++; n = drawn = 0; open = true; silent = 0; quiet = heard = false; running = null; steady = 0; mayAgain = false; sent = '\n'; sheetSent = sheet === null; resting = false; feeder.clear();
    post({ kind: 'start', session, strict, aside: suspects.list(), held: suspects.held(codes), careful, ...(o.fit && { fit: true }) });
    if (probing) post({ kind: 'probe', on: true });
    // A new page knows nothing: all of it again.
    news.clear(); gone.clear();
    for (const [k, d] of state.all) news.set(k, tell(d));
    for (const [key, view] of views) post({ kind: 'view', key, view });
    if (last) waits = true;
    flush();
  };
  const refuse = (text: string) => { if (off) return; off = { level: 'warning', text }; say(); };
  const hands = (list: unknown) => {
    if (!project || !visit || !Array.isArray(list)) return;
    const out: Untimed[] = [], left = budget(HANDS_BUDGET);
    for (const h of list.slice(0, HANDS) as (Untimed | null)[]) {
      if (h?.kind !== 'gave' && h?.kind !== 'press') { refuse(`The page that draws sent ${h && typeof h.kind === 'string' ? `"${h.kind.slice(0, 30)}"` : 'something without a name'}, which no code can do. It was left out.`); continue; }
      const part = partAt(visit, visit.lanes, h.run), x = part === undefined ? undefined : graphOf(project, part)?.nodes[h.node];
      // The same code also runs on the table, where the visitors are.
      if (!x || !state.all.has(`${h.run}/${h.node}`) || x.use === THREE_CODE && codeScene(x.set).space === 'Table' && o.table?.()) continue;
      if (h.kind === 'gave') { const values = goodGave(project, visit, h, left); if (values) out.push({ kind: 'gave', run: h.run, node: h.node, values }); }
      else if (goodPress(project, visit, h, left)) out.push({ kind: 'press', run: h.run, node: h.node, pin: h.pin, ...(h.data !== undefined && { data: h.data }) });
    }
    if (out.length) o.hands?.(out);
  };
  const hear = (m: FromStudio | null, from: MessagePort) => {
    /* One that was given up may speak on until it is gone. */ if (from !== port || !open || !m || m.session !== session) { if (m?.kind === 'previews') m.image?.close?.(); return; }
    silent = 0; heard = true;
    if (m.kind === 'read' || m.kind === 'list') void answerFile(o.files, m, (a, give = []) => from.postMessage(a, give));
    else if (m.kind === 'busy') { running = String(m.file) || null; guess = m.guess === true; }
    else if (m.kind === 'live') feeder.want(m.want);
    else if (m.kind === 'got') feeder.got(m);
    else if (m.kind === 'hands') hands(m.hands);
    else if (m.kind === 'card') { lost('card'); o.dead?.(); }
    // Asked for by nothing that we sent: then it is code that does it.
    else if (m.kind === 'again') { if (mayAgain) reload(); else { lost(); o.dead?.(); } }
    else if (m.kind === 'previews') {
      post({ kind: 'taken' });
      if (!(m.image instanceof ImageBitmap) || !Array.isArray(m.parts)) return;
      const lot: Lot = { image: m.image, users: 1 };
      count++;
      for (const p of m.parts) if (seen(p.id)) { drop(p.id); lot.users++; shown.set(p.id, { lot, part: p, n: count }); }
      if (--lot.users === 0) lot.image.close();
    } else if (m.kind === 'drawn') {
      if (!(m.n > drawn && m.n <= n)) return;
      drawn = m.n; running = null; waiting = readNames(m.waiting);
      if (m.problems) { problems = readProblems(m.problems).map(p => ({ ...p, ...(p.run !== undefined && parts.has(p.run) && { part: parts.get(p.run)! }) })); say(); }
      o.drawn?.(m); flush();
    }
  };
  /** To our own wish, so nobody is to blame. */
  const reload = () => { open = false; o.dead?.(); };
  const shaderAt = (key: string | null): string | null => { const at = key === null ? undefined : state.all.get(key); return at && shaders.has(placeOf(at)) ? placeOf(at) : null; };
  /** The graphics card works beside the page: who asked it for too much is not who was running. So only a shader that somebody has just changed, or one that was running at two stops in a row. */
  const shaderToBlame = (): string | null => {
    const t = now(), own = shaderAt(running), twice = own !== null && own === hangs;
    hangs = own;
    let best: string | null = null;
    for (const [place, x] of shaders) if (x.fresh && t - x.since < FRESH_MS && aside.get(place)?.bad !== x.now && (best === null || x.since > shaders.get(best)!.since)) best = place;
    return best ?? (twice && aside.get(own!)?.bad !== shaders.get(own!)!.now ? own : null);
  };
  /** Another try for a shader. */
  const release = (place: string) => {
    const no = aside.get(place), x = shaders.get(place);
    aside.delete(place); if (refused.delete(place)) say();
    if (no && x) { x.since = now(); x.fresh = true; }
    for (const [k, d] of state.all) if (placeOf(d) === place) { news.set(k, tell(d)); waits = last !== null; }
  };
  const lost = (how: 'card' | 'page' | 'silent' = 'page') => {
    if (!open) return;
    const t = now(), shader = shaderAt(running) !== null;
    open = false; careful = true; blamed = running;
    // A page that has said nothing yet was still busy with the project before.
    if (heard && how !== 'card' && !shader) {
      const v = suspects.stopped(running, guess, codes, how === 'silent');
      if (v !== 'counts') { stops = []; if (v === 'looking') rare.stopped(true); else { blamed = suspects.blamed; if (rare.clear()) say(); } return; }
    }
    if (heard && (how === 'card' || shader)) {
      const place = shaderToBlame();
      if (place !== null) {
        const x = shaders.get(place)!, i = place.lastIndexOf('/'), good = x.good === x.now ? '' : x.good, second = tried.get(place) === x.now;
        aside.set(place, { bad: x.now, good, again: second ? Infinity : t + RETRY_MS }); tried.set(place, x.now); blamed = place; hangs = null;
        refused.set(place, { level: 'error', part: place.slice(0, i), node: place.slice(i + 1), text: `This shader was too heavy for the graphics card, so its last change is set aside${good ? ': it plays as it was before' : ' and it draws nothing'}. ${second ? 'It is tried again when its code is another one, and when the project is opened again.' : `It is tried once more in ${RETRY_MS / 1000} seconds, and as soon as its code is another one.`}` });
        say(); return;
      }
    }
    stops = [...stops.filter(s => t - s < MINUTE), t];
    if (stops.length >= OFTEN) { /* What the dead page said of itself is over; the faults of nodes are still there. */ problems = problems.filter(p => p.node !== undefined); stops = []; rare.clear(); restedAt = t; until = Infinity; off = { level: 'error', text: `${how === 'card' ? `The graphics card gave up ${OFTEN} times in a minute` : `The page that draws stopped ${OFTEN} times in a minute`}${blamed === null ? '' : ', the last time while a node of yours was drawn'}. Your work is safe. Start it again when you want, or change a code.${o.alone?.() ? ' While screens show its pictures it is also tried once a minute.' : ''}` }; say(); }
    else if (rare.stopped(false)) say();
  };
  const back = () => { until = 0; off = null; say(); begin(); };
  // Counted in steps: when this side itself has stood still, or the PC has slept, the page is not to blame.
  const timer = setInterval(() => {
    const t = now(), step = Math.min(t - looked, 1.5 * LOOK_MS);
    looked = t;
    if (until && (t >= until || o.alone?.() && t - restedAt >= REST_MS)) back();
    if (rare.quiet()) say();
    // The engine waits for a sign of life, also while the visit stands still.
    if (sheet?.places.length && last && t - sentAt >= LOOK_MS) { waits = true; flush(); }
    const moved = open && drawn > steady;
    if (moved) { steady = drawn; for (const x of shaders.values()) if (x.fresh && t - x.since > PROVEN_MS) x.fresh = false; }
    for (const [place, x] of aside) if (t >= x.again) release(place);
    if (open && suspects.due()) post({ kind: 'aside', aside: suspects.list() });
    if (moved && suspects.well(step, !waiting.length)) { reload(); return; }
    if (!open || n === drawn) { silent = 0; return; }
    silent += step;
    if (silent >= SILENT_MS && !quiet) { quiet = true; lost('silent'); reload(); }
  }, LOOK_MS);
  const eye = (id: string, width: number, every: number, ref?: Value): Look => {
    const t = now(), w = Math.max(16, Math.round(width)), e = seen(id);
    // Several may look: the largest and the quickest one counts, for as long as it asks.
    if (!e) eyes.set(id, { used: t, width: w, asked: t, every, ...(ref !== undefined && { ref }) });
    else { e.used = t; if (w >= e.width && every <= e.every || t - e.asked > FORGET_MS) { e.width = w; e.every = every; e.asked = t; } else { e.width = Math.max(e.width, w); e.every = Math.min(e.every, every); } }
    const s = shown.get(id);
    if (s) return { image: s.lot.image, x: s.part.x, y: s.part.y, w: s.part.width, h: s.part.height, width: s.part.fullWidth, height: s.part.fullHeight, n: s.n, why: null };
    return { image: null, x: 0, y: 0, w: 0, h: 0, width: 0, height: 0, n: 0, why: off?.level === 'error' ? off.text : null };
  };
  const clear = () => { for (const id of [...shown.keys()]) drop(id); eyes.clear(); };

  return {
    /** A page is there, new or again. */
    connect(p: MessagePort) {
      if (over) { p.close(); return; }
      // Nobody has asked for a new page: code has loaded it again. One that has not said a word yet runs no code: it was only asked twice.
      if (open && heard) lost();
      port?.close(); port = p; open = false; p.onmessage = e => hear(e.data as FromStudio | null, p); begin();
    },
    /** A project was opened. */
    start(s: { strict: boolean }) { strict = s.strict; begun = true; project = null; visit = null; last = null; waits = false; codes = new Map(); signs = ''; sheet = null; problems = []; waiting = []; stops = []; careful = false; until = 0; off = null; state = nothingDrawn(); hangs = null; for (const x of [ended, parts, views, shaders, aside, tried, refused]) x.clear(); suspects.clear(); rare.clear(); clear(); say(); begin(); },
    /** At each edit; before `image`. */
    project(p: Project, size: TableSize) {
      table = { width: size.width, height: size.height };
      if (p === project) return;
      project = p;
      const next = new Map([...codesOf(p, false), ...codesOf(p, true)]), text = [...next].map(([k, c]) => `${k} ${signOf(c)}`).join();
      if (text === signs) return;
      codes = next; signs = text; waits = last !== null;
      if (suspects.keep(next) && open) reload();
      if (until) back();
    },
    /** Each image that was played: the very object that the play gave, in the same program (ix-graph, `drawn`). */
    image(out: Pick<PlayOut, 'visit' | 'values' | 'pucks' | 'room'>) {
      if (!project) return;
      visit = runsOf(out);
      const run: Key[] = [], keys = new Set<Key>(sheet?.places.map(p => p.key)), refs: Value[] = [];
      for (const r of Object.values(out.visit.runs)) {
        parts.set(r.id, r.part);
        const g = graphOf(project, r.part);
        // Code whose run is alive stays, also unseen: it may count something.
        if (g) for (const { id, code, heard } of codesIn(g)) { const key = `${r.id}/${id}`, listens = heard && !(code.space === 'Table' && o.table?.()); if (listens) run.push(key); if (listens || state.all.has(key)) keys.add(key); }
      }
      // The same for each run of a frame; most frames have no code in them.
      if (visit.lanes?.lanes.size) for (const r of visit.lanes.lanes.values()) { const g = graphOf(project, r.ix.path); if (g) for (const { id, code, heard } of codesIn(g)) { const key = `${r.id}/${id}`, listens = heard && !(code.space === 'Table' && o.table?.()); parts.set(r.id, r.ix.path); if (listens) run.push(key); if (listens || state.all.has(key)) keys.add(key); } }
      for (const [id] of eyes) { const e = seen(id); if (e?.ref !== undefined) refs.push(e.ref); else if (e) keys.add(id.replace(VIEW, '')); }
      const d = drawnOf(out.values, { keys, values: refs }, state, out.room.t);
      state = d.state;
      for (const k of d.gone) { news.delete(k); gone.add(k); ended.delete(k); }
      const put = (x: Drawn) => { const k = `${x.run}/${x.node}`; if (hidden.has(k)) return; gone.delete(k); news.set(k, tell(x)); };
      for (const x of d.changed) put(x);
      for (const k of state.ended.keys()) if (!ended.has(k)) { ended.add(k); const x = state.all.get(k); if (x) put(x); }
      for (const k of ended) if (!state.ended.has(k)) ended.delete(k);
      if (parts.size > 1000) for (const r of parts.keys()) if (!out.visit.runs[r] && !visit.lanes?.lanes.has(r) && ![...state.all.values()].some(x => x.run === r)) parts.delete(r);
      last = { t: out.room.t, seed: out.visit.visit, pucks: out.pucks, run };
      waits = true;
      flush();
    },
    /** Measure what each node takes the graphics card (`measure.times` of `drawn`), or no longer. */
    probe(on: boolean) { if (on === probing) return; probing = on; if (open) post({ kind: 'probe', on }); },
    /** The pictures for the outputs, as ix-engine has placed them. Null: none. */
    sheet(s: Sheet | null) { sheet = s; sheetSent = false; if (last) { waits = true; flush(); } },
    /** The newest picture of a node, for a preview `width` pixels wide, not more often than every `every` ms. Asking is what keeps it drawn. `mine`: for the author, in the window and on the canvas: as they turned it with `view`. The outputs stay as the patch says. */
    look(run: RunId, node: Id, width = 960, every = 0, mine = false): Look {
      const key = `${run}/${node}`;
      // A Renderer shows its author more than the visitors: an empty Quad, a Curve. That is a picture of its own, also as the patch sees it.
      if (mine && !views.has(key) && state.all.get(key)?.use === RENDERER_3D) { const view: View = { helpers: false }; views.set(key, view); if (open) post({ kind: 'view', key, view }); }
      const l = eye(mine && views.has(key) ? key + VIEW : key, width, every);
      if (l.image || l.why !== null) return l;
      const bad = [...refused.values(), ...problems].find(p => (p.run === run || p.run === undefined && p.part === parts.get(run)) && p.node === node && p.level === 'error'), at = visit && partAt(visit, visit.lanes, run), x = project && at !== undefined && at !== null ? graphOf(project, at)?.nodes[node] : undefined, code = x?.use === THREE_CODE ? codeScene(x.set) : null;
      return { ...l, why: bad ? bad.text : code?.space === 'Table' ? 'It is a part of a 3D scene. Put a Renderer after it to see it alone.' : code && code.code.trim() === '' ? 'There is no code in this node yet.' : !x ? 'This block does not run now.' : state.all.has(key) ? 'The picture is being prepared…' : 'Nothing arrives here yet.' };
    },
    /** For the table: the picture of a *ThreeJS* in its own size, in each image. A text in `why`: none will come, and the node has said the reason. */
    code(run: RunId, node: Id): LiveNow {
      const l = eye(`${run}/${node}`, WHOLE, 0), x = project && visit ? graphOf(project, partAt(visit, visit.lanes, run) ?? '')?.nodes[node] : undefined;
      if (l.image) return { image: l.image, part: l, n: l.n, why: null };
      const never = l.why !== null || x && codeScene(x.set).code.trim() === '' || problems.some(p => p.run === run && p.node === node && p.level === 'error');
      return { image: null, why: never ? '' : null };
    },
    /** What is on a wire (a name, or a picture), drawn alone and square, for the pointer. */
    lookAt(value: Value, size = 240, every = 60): Look { const l = eye(`on a wire ${isRef(value) ? `${value.of} ${value.run}/${value.node}` : JSON.stringify(value).slice(0, 2000)}`, size, every, value); return l.image || l.why !== null ? l : { ...l, why: 'The picture is being prepared…' }; },
    /** The author turns a picture with the mouse, in this app only. Null: as the patch says. */
    view(run: RunId, node: Id, view: View | null) { const key = `${run}/${node}`; if (view) views.set(key, view); else views.delete(key); if (open) post({ kind: 'view', key, view }); },
    /** For pictures of a copy: all that has a size of its own is drawn so many times larger, or smaller below 1. */
    larger(k: number) { if (k === grown) return; grown = k; for (const [key, d] of state.all) if (!hidden.has(key)) news.set(key, tell(d)); waits = last !== null; },
    /** For pictures of a copy: without shadows. */
    shadows(on: boolean) { if (on === shaded) return; shaded = on; for (const [key, d] of state.all) if (!hidden.has(key)) news.set(key, tell(d)); waits = last !== null; },
    /** For pictures of a copy: these are left out, as if nobody had put them there. */
    hide(keys: ReadonlySet<Key>) { const was = hidden; hidden = keys; for (const k of was) { const d = state.all.get(k); if (d && !keys.has(k)) { gone.delete(k); news.set(k, tell(d)); } } for (const k of keys) if (state.all.has(k)) { news.delete(k); gone.add(k); } waits = last !== null; },
    /** A node as it is drawn now. */ drawnAs: (run: RunId, node: Id): Drawn | undefined => state.all.get(`${run}/${node}`),
    /** What is drawn of a part of the piece: `root`, `block:x`. Of one node only, when it is given. */
    keysOf: (part: string, node?: Id): Key[] => [...state.all].flatMap(([k, d]) => (parts.get(d.run) === part && (node === undefined || d.node === node) ? [k] : [])),
    /** The mouse of the author as a finger on a picture. `at`: from its middle, y down, 1000 is its height. */
    tap(run: RunId, node: Id, at: Point, tap: Finger, finger = 0) { if (open) post({ kind: 'tap', key: `${run}/${node}`, at, tap, finger }); },
    /** A finger over several pictures, the one in front first. */
    press(finger: number, tap: Finger, ways: { run: RunId; node: Id; at: Point }[]) { if (open) post({ kind: 'press', finger, tap, ways: ways.map(w => ({ key: `${w.run}/${w.node}`, at: w.at })) }); },
    touchable: (run: RunId, node: Id): boolean => canTouch(state.all, `${run}/${node}`),
    changed(files: string[]) { if (open) post({ kind: 'changed', files }); },
    /** This page counts only from now on: it says all outputs once more. */
    tell() { if (open) post({ kind: 'tell' }); },
    /** Its process has died by itself. After `dead` this is not needed. */
    lost: () => lost(),
    /** It was closed because nothing is drawn any more: nobody is to blame. */
    closed() { open = false; port?.close(); port = null; },
    /** It stopped too often, and waits for a hand: `again`. */
    get rests() { return until > 0; },
    again() { for (const place of [...aside.keys()]) release(place); if (until) back(); },
    /** What was running, or was changed last, when it stopped last. */
    get blamed() { return blamed; },
    /** Code and nodes that are not ready. */
    get waiting() { return waiting; },
    /** Images that are sent and not drawn yet. */
    get behind() { return n - drawn; },
    stop() { over = true; open = false; clearInterval(timer); port?.close(); port = null; clear(); },
  };
}
export type { SceneProblem } from '../host.ts';
export type { FromStudio, Sheet, ToStudio } from './messages.ts';
