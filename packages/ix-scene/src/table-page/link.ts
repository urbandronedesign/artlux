// The side of the app: it holds what the page must know, and says all of it again on each new port. So a page that was reloaded, crashed or
// moved to another window comes back by itself. No Electron, no React: whoever has the page gives a port.
import type { Drawn, Ms, PlayOut, Point, Project } from '@artlux/ix-contracts';
import { drawn as drawnOf, nothingDrawn } from '@artlux/ix-graph';
import type { DrawnState } from '@artlux/ix-graph';
import type { Side, Untimed } from '@artlux/ix-puck';
import type { TableSize } from '../camera.ts';
import type { SceneProblem } from '../host.ts';
import type { LayerIn } from '../life.ts';
import { joinTouches, withoutPast } from './fingers.ts';
import { createLess } from './less.ts';
import type { FromPage, Image, ToPage } from './messages.ts';
import { dialsOf, lean, scenesOf, slim, wantedByTable, writesOf } from './read.ts';
import { codesOf, signOf } from '../code.ts';
import type { CodeText } from '../code.ts';
import { budget, plain } from '../file.ts';
import { readThings } from '../things-read.ts';
import { answerFile, createFeeder, createRare, createSuspects, goodButton, goodGave, goodPress, grownSet, shadeless, HANDS, HANDS_BUDGET, readNames, readProblems, runsOf } from '../link-parts.ts';
import type { CodeLook, LinkFiles, LiveLook, Runs } from '../link-parts.ts';

export { HELLO, PORT } from './messages.ts';
export type { FromPage, Image, Taken, ToPage } from './messages.ts';
export type { CodeLook, LinkFiles, LiveLook } from '../link-parts.ts';
export type { Thing } from '../things-read.ts';
export interface LinkOptions {
  /** The 3D may be drawn smaller where the card is too slow (*Resolution* of the 3D Renderer). Only for what plays: a picture that is kept is always full. */
  fit?: true;
  files: LinkFiles;
  /** So many bytes on the graphics card may be filled with what is not seen yet. */
  memory?: () => number | undefined;
  /** To play in the next image. */
  hands: (h: Untimed[]) => void;
  /** The newest picture of a live source, for a scene with one on an input. */
  live?: LiveLook;
  /** The pictures of the nodes *ThreeJS*, from the page of the studio. */
  code?: CodeLook;
  /** Each report of the glass, once, in order, unfiltered. `t`: on YOUR clock (`now`), never later than now. */
  touch?: (r: { t: Ms; sees?: number; points: (Point & { id: number; mouse?: true })[] }) => void;
  /** Of the 3D scenes. Each time it changes. */
  problems?: (p: SceneProblem[]) => void;
  /** After each image: `ready`, `view`, `measure` … */
  drawn?: (d: Extract<FromPage, { kind: 'drawn' }>) => void;
  finger?: (f: Extract<FromPage, { kind: 'finger' }>) => void;
  /** It has not answered for 5 s. Load the page again: it will say HELLO, and `connect` does the rest. */
  dead?: () => void;
  now?: () => number;
}
/** What the page may load, and that it opens nothing, whether it stands in a frame or is a window itself: put it in the answer of the server. `page`: its own address (`app://table`), `app`: who may hold it in a frame. */
export const tablePolicy = (page: string, app: string): string => `default-src 'none'; script-src ${page} blob:; style-src ${page} 'unsafe-inline'; font-src ${page} data:; img-src ${page} blob: data:; media-src blob:; connect-src blob: data:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors ${app}; sandbox allow-scripts allow-same-origin`;

/** In flight at once. More would only be a queue, and the hands would feel it. */
const AHEAD = 3, LOOK_MS = 500, MINUTE = 60_000;
/** Without an answer it is dead. A large scene may work for some seconds in one piece while it loads, so the first whole image may take longer. */
const SILENT_MS = 5000, FIRST_MS = 30_000;
/** After so many stops in a minute the page goes on without the 3D; of the long ones, while loading, two are enough: that was a minute already. */
const OFTEN = 3, OFTEN_SLOW = 2;
/** Nobody may be there to repair it: so it is tried again by itself, later each time, and never under the hands of a visitor. But some table is never left alone: then all the same. */
const AGAIN = [2, 5, 15].map(m => m * MINUTE), HANDS_OFF_MS = 8000, NOT_FOR_EVER_MS = 5 * MINUTE, WELL_MS = 10 * MINUTE;
/** A dial that has just gone may still say its last value. */
const JUST_MS = 2000;
/** No table reports so many points. */
const MANY = 256;

/** It is saved with the visit, so only what it should be. */
function readEnding(x: unknown): LayerIn[] {
  const left = budget();
  return (Array.isArray(x) ? x as Partial<LayerIn>[] : []).slice(0, 100).filter((l): l is LayerIn => Number.isInteger(l?.run) && typeof l.node === 'string' && (l.file === null || typeof l.file === 'string') && Number.isFinite(l.since) && typeof l.inputs === 'object' && l.inputs !== null && plain(l.inputs, left));
}
export type TableLink = ReturnType<typeof createTableLink>;
export function createTableLink(o: LinkOptions) {
  const now = o.now ?? (() => performance.now());
  /** Not more often than this: for a second picture of the table, beside the real one. */
  let pace = 0, sentAt = -Infinity;
  let port: MessagePort | null = null, session = 0, n = 0, drawn = 0, open = false, scenes = true, ready = false, over = false, paused = false;
  let begun: { points: 'glass' | 'app'; strict: boolean; still?: true } | null = null, ending: LayerIn[] = [], problems: SceneProblem[] = [];
  let project: { now: Extract<ToPage, { kind: 'project' }>; text: string; sent: boolean; whole: Project } | null = null, last: Omit<Image, 'n' | 'kind' | 'changed' | 'gone'> | null = null, waits = false;
  let silent = 0, looked = now(), told = false, stops: number[] = [], slow = 0, ahead = Infinity;
  /** Of the 3D that is off: `at`, when to try again; `tries`, how often it was tried; `trying`: one stop more and it is off again; `well`: since when it stands. */
  let at = 0, tries = 0, trying = false, well = 0, touched = -Infinity, off: SceneProblem | null = null, busy: string | null = null, /** As `busy`, but not longer than it runs. */ ran: string | null = null, guess = false;
  /** Images at the last look, and whether we have sent something after which the page may ask for a new one. */
  let steady = 0, mayAgain = false, heard = false, waiting: string[] = [];
  let names = '';
  /** Every code of the 3D by its name; null for a scene file. */
  let codes = new Map<string, CodeText | null>();
  /** Hands that no visitor made. */
  let odd: SceneProblem | null = null;
  const dials = new Map<string, number>();
  let listed: ((x: ReturnType<typeof readThings> | null) => void) | null = null;
  /** The nodes that draw for the table, and what of them the page has not heard. */
  let state: DrawnState = nothingDrawn();
  const news = new Map<string, Drawn>(), gone = new Set<string>(), less = createLess();
  /** As in the page that draws: left out of a picture of a copy. */
  let hidden: ReadonlySet<string> = new Set(), /** And how many times larger the pictures on it are drawn, and how long their longest side is at most. */ grown = 1, finest = Infinity, shaded = true;

  const suspects = createSuspects(now), rare = createRare(now, 'The page of the table'), feeder = createFeeder((from, source) => {
    if (from !== 'code') return o.live?.(from, source) ?? { image: null, why: 'Live pictures do not reach this page.' };
    const i = source.indexOf('/'), run = Number(source.slice(0, i));
    return Number.isInteger(run) && o.code ? o.code.look(run, source.slice(i + 1)) : { image: null, why: '' };
  }, (m, give) => post(m, give));
  /** What each finger on a code has: if this page goes, somebody must lift them. */
  const onCode = new Map<number, { run: number; node: string; at: Point }>();
  const letGo = () => { for (const [f, x] of onCode) o.code?.tap(x.run, x.node, x.at, 'cancel', f); onCode.clear(); };
  const post = (m: ToPage, give: Transferable[] = []) => { port?.postMessage(m, give); };
  const flush = () => {
    if (paused || !open || !last || !project || !waits || n - drawn >= AHEAD || now() - sentAt < pace) return;
    if (!project.sent) { project.sent = true; mayAgain ||= n > 0; post(project.now); }
    waits = false; sentAt = now(); feeder.step();
    post({ kind: 'image', n: ++n, ...last, changed: less.say(grown === 1 && finest === Infinity && shaded ? [...news.values()] : [...news.values()].map(d => ({ ...d, set: grownSet(d.use, d.set, grown, finest), ...(!shaded && { in: shadeless(d.use, d.in) }) })), [...gone]), gone: [...gone] }); news.clear(); gone.clear();
    last = { ...last, touches: [] };
  };
  const say = () => o.problems?.([...(off ? [off] : []), ...rare.problems, ...(odd ? [odd] : []), ...problems]);
  /** Everything from the beginning, on the port that is there. */
  let probing = false;
  const begin = () => {
    if (!port || !begun) return;
    letGo(); session++; n = drawn = 0; open = true; ready = heard = false; silent = 0; told = false; ahead = Infinity; busy = ran = null; well = steady = 0; mayAgain = false; waiting = []; feeder.clear();
    const memory = o.memory?.() ?? undefined; post({ kind: 'start', session, scenes, ending, aside: suspects.list(), held: suspects.held(codes), ...(memory !== undefined && { memory }), ...(o.fit && { fit: true }), ...begun });
    if (probing) post({ kind: 'probe', on: true });
    // Fingers of before are not there any more: nobody would lift them.
    if (project) project.sent = false;
    // Nor does it know any node.
    less.forget(); news.clear(); gone.clear(); for (const [k, d] of state.all) news.set(k, d);
    if (last) { last = { ...last, touches: [] }; waits = true; }
    flush();
  };
  let runs: Runs | null = null;
  const refuse = (what: string) => { if (odd) return; odd = { level: 'warning', text: `The page of the table sent ${what}, which no visitor can do there. It was left out. Perhaps a scene file reaches out of its own folder: it may only use emit().` }; say(); };
  /** A scene runs in the page and could say anything. So only what a hand on the table can do: press something, or turn a dial that lies there. */
  const allowed = (h: Untimed | null, left = budget()): h is Untimed => {
    if (h?.kind === 'press' && Number.isInteger(h.run) && typeof h.node === 'string' && typeof h.pin === 'string') {
      // A node or a run that is not there any more is no attack either.
      return !!project && !!last && (goodPress(project.whole, runs ?? last.visit, h, left) || goodButton(project.whole, last.visit, h, left));
    }
    // A finger that a thing on the table has: ix-play asks whether there is such a finger.
    if (h?.kind === 'taken' && Number.isInteger(h.finger)) return true;
    if (h?.kind === 'gave') {
      // What does not fit is no attack: the project was edited while it was on its way, or the scene file is newer than its pins.
      const values = project && last ? goodGave(project.whole, runs ?? last.visit, h, left) : null;
      if (values) h.values = values;
      return values !== null;
    }
    if (h?.kind === 'turn' && typeof h.channel === 'string' && plain(h.value, left)) {
      if (now() - (dials.get(`${h.puck ?? ''}/${h.channel}`) ?? -Infinity) < JUST_MS) return true;
      // Too late, but honest: it was one of them.
      if (project && writesOf(project.now.project).has(h.channel)) return false;
    }
    refuse(h && typeof h === 'object' && typeof h.kind === 'string' ? `"${String(h.kind).slice(0, 30)}"` : 'something without a name'); return false;
  };
  const hear = (m: FromPage | null, from: MessagePort) => {
    // What was said before it knew of the last `start` belongs to something that is over.
    /* One that was given up may speak on until it is gone. */ if (from !== port || !open || !m || m.session !== session) return;
    silent = 0; heard = true;
    if (m.kind === 'read' || m.kind === 'list') void answerFile(o.files, m, (a, give = []) => from.postMessage(a, give));
    else if (m.kind === 'busy') { ran = String(m.file) || null; busy = ran ?? busy; guess = m.guess === true; }
    else if (m.kind === 'card') { lost(false, 'card'); o.dead?.(); }
    else if (m.kind === 'again') { if (mayAgain) reload(); else { lost(); o.dead?.(); } }
    else if (m.kind === 'hands') { const left = budget(HANDS_BUDGET), l = Array.isArray(m.hands) ? m.hands.slice(0, HANDS).filter(h => allowed(h, left)) : []; if (l.length) { if (l.some(h => h.kind !== 'gave')) touched = now(); o.hands(l); } }
    else if (m.kind === 'things') listed?.(readThings(m.list));
    else if (m.kind === 'live') feeder.want(m.want);
    else if (m.kind === 'got') feeder.got(m);
    else if (m.kind === 'finger') o.finger?.(m);
    else if (m.kind === 'code') {
      const down = m.tap === 'down', has = onCode.get(m.finger);
      if (![m.run, m.finger, m.at?.x, m.at?.y].every(Number.isFinite) || typeof m.node !== 'string' || !(down || m.tap === 'move' || m.tap === 'up' || m.tap === 'cancel') || !down && (has?.run !== m.run || has.node !== m.node) || down && onCode.size >= MANY) return;
      const at = { x: m.at.x, y: m.at.y };
      if (down || m.tap === 'move') onCode.set(m.finger, { run: m.run, node: m.node, at }); else onCode.delete(m.finger);
      o.code?.tap(m.run, m.node, at, m.tap, m.finger);
    }
    else if (m.kind === 'touch') { const t = now(); if (!Array.isArray(m.points) || m.points.length > MANY || !Number.isFinite(m.at) || !m.points.every(p => [p?.id, p?.x, p?.y].every(Number.isFinite))) return; if (m.points.length) touched = t; ahead = Math.min(ahead, t - m.at); o.touch?.({ t: Math.min(t, m.at + ahead), points: m.points, ...(Number.isInteger(m.sees) && m.sees! > 0 && m.sees! <= 256 && { sees: m.sees! }) }); }
    else if (m.kind === 'drawn') { if (!(m.n > drawn && m.n <= n)) return; drawn = m.n; ran = null; if (m.ready && !ready) { slow = 0; well = now(); } ready = m.ready === true; ending = readEnding(m.ending); waiting = readNames(m.waiting); if (m.problems) { problems = readProblems(m.problems); say(); } o.drawn?.(m); flush(); }
    else refuse(`"${String((m as { kind: unknown }).kind).slice(0, 30)}"`);
  };
  /** To our own wish, so nobody is to blame. */
  const reload = () => { open = ready = false; o.dead?.(); };
  const lost = (long = false, how: 'card' | 'page' | 'silent' = 'page') => {
    const t = now(); open = false; ready = false; letGo();
    if (!scenes) return;
    // Code that never ends is set aside alone, and the rest of the 3D stays. The card tells nothing of who it was.
    const was = ran; ran = null;
    const v = how === 'card' ? 'counts' : suspects.stopped(was, guess, codes, how === 'silent');
    if (v !== 'counts') { stops = []; slow = 0; if (v === 'looking') rare.stopped(true); else if (rare.clear()) say(); return; }
    stops = [...stops.filter(s => t - s < MINUTE), t]; if (long) slow++;
    if (!trying && stops.length < OFTEN && slow < OFTEN_SLOW) { if (rare.stopped(false)) say(); return; }
    const wait = AGAIN[Math.min(tries++, AGAIN.length - 1)]!, what = long ? `${busy === null ? 'a scene' : `"${busy}"`} took too long to load: more than ${FIRST_MS / 1000} s` : how === 'card' ? 'the graphics card gave up on them' : trying ? 'the page of the table stopped again' : `the page of the table stopped ${stops.length} times in a minute, perhaps in a loop that never ends`;
    scenes = trying = false; stops = []; slow = 0; rare.clear(); at = t + wait;
    off = { level: 'error', text: `The 3D scenes are off: ${what}. They are tried again in ${wait / MINUTE} minutes when nobody touches the table, and at once when a scene is saved.` }; say();
  };
  const backOn = () => { scenes = true; stops = []; slow = 0; off = null; say(); begin(); };
  // Counted in steps: when this side itself has stood still, or the PC has slept, the page is not to blame.
  const timer = setInterval(() => {
    const t = now(), step = Math.min(t - looked, 1.5 * LOOK_MS);
    looked = t;
    if (!paused && open && !scenes && t >= at && (t - touched > HANDS_OFF_MS || t - at > NOT_FOR_EVER_MS)) { trying = true; backOn(); return; }
    if (scenes && ready && well && t - well > WELL_MS) { tries = 0; trying = false; }
    if (rare.quiet()) say();
    const moved = open && drawn > steady;
    steady = drawn;
    // Never under the hands of a visitor.
    if (!paused && open && scenes && suspects.due(t - touched > HANDS_OFF_MS)) post({ kind: 'aside', aside: suspects.list() });
    if (!paused && moved && suspects.well(step, ready && !waiting.length)) { reload(); return; }
    if (paused || !open || n === drawn) { silent = 0; return; }
    silent += step;
    if (silent >= (ready ? SILENT_MS : FIRST_MS) && !told) { told = true; lost(!ready, 'silent'); reload(); }
  }, LOOK_MS);

  return {
    /** A page is there, new or again. The port of before is closed. */
    connect(p: MessagePort) {
      if (over) { p.close(); return; }
      // Nobody has asked for a new page: code has loaded it again. One that has not said a word yet runs no code: it was only asked twice.
      if (open && heard) lost();
      port?.close(); port = p; open = false; p.onmessage = e => hear(e.data as FromPage | null, p); begin();
    },
    /** A project was opened. `ending`: from its save. */
    start(s: { points: 'glass' | 'app'; /** The author is at work: names that do not exist are refused. */ strict: boolean; still?: true; ending?: LayerIn[] }) { begun = { points: s.points, strict: s.strict, ...(s.still && { still: true }) }; ending = s.ending ?? []; project = null; last = null; state = nothingDrawn(); waits = false; problems = []; codes = new Map(); names = ''; stops = []; slow = tries = 0; scenes = true; trying = false; off = odd = null; dials.clear(); suspects.clear(); rare.clear(); say(); begin(); },
    /** At each edit, also 60 times a second: only what the page needs is compared, and sent when it is not the same. `table`: the glass in mm. */
    project(p: Project, table: TableSize, sides: readonly Side[]) {
      if (project?.whole === p && project.now.table.width === table.width && project.now.table.height === table.height && project.now.sides.join() === sides.join()) return;
      const next: Extract<ToPage, { kind: 'project' }> = { kind: 'project', project: slim(p), table: { width: table.width, height: table.height }, sides: [...sides] }, text = JSON.stringify(next);
      if (project?.text === text) { project.whole = p; return; }
      project = { now: next, text, sent: false, whole: p };
      codes = new Map<string, CodeText | null>([...scenesOf(next.project).map(f => [f, null] as const), ...codesOf(next.project, true)]);
      const all = [...codes].map(([k, c]) => `${k} ${c ? signOf(c) : ''}`).join();
      if (all === names) return;
      names = all;
      if (suspects.keep(codes) && open) reload();
    },
    /** Each image that was played, with the project it was played with (`project` first). What the page cannot follow is skipped, never a touch. */
    image(out: Pick<PlayOut, 'visit' | 'values' | 'pucks' | 'touches' | 'room'>) {
      if (!project) return;
      // Of the very values that the play gave, in the same program.
      const d = drawnOf(out.values, wantedByTable(project.whole, out.visit, out.values), state, out.room.t);
      state = d.state;
      for (const k of d.gone) { news.delete(k); gone.add(k); }
      for (const x of d.changed) { const k = `${x.run}/${x.node}`; if (hidden.has(k)) continue; news.set(k, x); gone.delete(k); }
      runs = runsOf(out);
      last = { t: out.room.t, visit: { ...out.visit, machines: {} }, values: lean(project.now.project, out.visit, out.values), pucks: out.pucks, touches: open && last ? joinTouches(last.touches, out.touches) : [...out.touches] };
      if (out.touches.length) touched = now();
      for (const d of dialsOf(project.now.project, out.visit, out.values)) dials.set(d, now());
      if (paused) last.touches = withoutPast(last.touches);
      waits = true;
      flush();
    },
    /** For pictures of a copy: these are left out. With the next `image`. */
    hide(keys: ReadonlySet<string>) { const was = hidden; hidden = keys; for (const k of was) { const d = state.all.get(k); if (d && !keys.has(k)) { gone.delete(k); news.set(k, d); } } for (const k of keys) if (state.all.has(k)) { news.delete(k); gone.add(k); } },
    /** For pictures of a copy. With the next `image`. */
    shadows(on: boolean) { if (on === shaded) return; shaded = on; for (const [key, d] of state.all) if (!hidden.has(key)) news.set(key, d); },
    larger(k: number, most = Infinity) { if (k === grown && most === finest) return; grown = k; finest = most; for (const [key, d] of state.all) if (!hidden.has(key)) news.set(key, d); },
    keys: (): string[] => [...state.all.keys()],
    /** Saved on the disk: names from the folder of the project. A repaired scene also gives the 3D back. */
    changed(files: string[]) { tries = 0; trying = false; suspects.saved(files); if (!scenes) backOn(); else if (suspects.looking && files.some(f => [...codes.keys()].some(c => f.startsWith(`${c}/`)))) { suspects.keep(codes); if (open) reload(); } else if (open) { mayAgain = true; post({ kind: 'changed', files }); } },
    /** Measure what each node takes (`measure.times` and `.scripts` of `drawn`), or no longer. */
    probe(on: boolean) { if (on === probing) return; probing = on; if (open) post({ kind: 'probe', on }); },
    /** The hands of this page count only from now on: its scenes say all their outputs once more. */
    tell() { if (open) post({ kind: 'tell' }); },
    /** What lies on the table in the last image, and how much of it is seen. Null: the page did not answer. */
    things(ms = 6000): Promise<ReturnType<typeof readThings> | null> { if (!open) return Promise.resolve(null); listed?.(null); return new Promise(q => { const end = setTimeout(() => listed?.(null), ms); listed = x => { clearTimeout(end); listed = null; q(x); }; post({ kind: 'things' }); }); },
    /** Nobody sees the table (hidden, or covered): nothing is drawn for it, and its silence is no fault. Afterwards the newest image is sent at once. */
    pause(on: boolean) { if (paused === on) return; paused = on; silent = 0; looked = now(); if (!on) flush(); },
    get paused() { return paused; },
    /** At most one image in `ms`; no touch is lost. 0: each one. */
    pace(ms: number) { pace = ms; },
    /** Its process has died, or it was taken away. The next `connect` begins again. After three in a minute the page comes back without the 3D scenes, which are tried again later. */
    lost: () => lost(),
    /** Save it with the visit, give it back in `start`. */
    get ending() { return ending; },
    /** The picture is whole: now the window may be shown. */
    get ready() { return ready; },
    /** Images that are sent and not drawn yet. */
    get behind() { return n - drawn; },
    stop() { letGo(); over = true; open = false; clearInterval(timer); port?.close(); port = null; },
  };
}
export type { SceneMeasure, SceneProblem } from '../host.ts';
export type { LayerIn } from '../life.ts';
