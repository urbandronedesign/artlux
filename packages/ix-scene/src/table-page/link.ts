// The side of the app: it holds what the page must know, and says all of it again on each new port. So a page that was reloaded, crashed or
// moved to another window comes back by itself. No Electron, no React: whoever has the page gives a port.
import type { Ms, PlayOut, Point, Project } from '@artlux/ix-contracts';
import type { Side, Untimed } from '@artlux/ix-puck';
import type { TableSize } from '../camera.ts';
import type { SceneProblem } from '../host.ts';
import type { LayerIn } from '../life.ts';
import { joinTouches, withoutPast } from './fingers.ts';
import type { FromPage, Image, ToPage } from './messages.ts';
import { dialsOf, lean, slim, writesOf } from './read.ts';
import { plain } from '../file.ts';

export { HELLO, PORT } from './messages.ts';
export type { FromPage, Image, Taken, ToPage } from './messages.ts';
/** The files are read with `list` and `read`: names from the folder of the project, `assets/…`. What throws is said on the node, in its words. */
export interface LinkFiles { list(folder: string): Promise<string[]>; read(file: string): Promise<Uint8Array | ArrayBuffer> }
export interface LinkOptions {
  files: LinkFiles;
  /** To play in the next image. */
  hands: (h: Untimed[]) => void;
  /** Each report of the glass, once, in order, unfiltered. `t`: on YOUR clock (`now`), never later than now. */
  touch?: (r: { t: Ms; points: (Point & { id: number; mouse?: true })[] }) => void;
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
const OFF: SceneProblem = { level: 'error', text: `The 3D scenes are off: the page of the table stopped ${OFTEN} times in a minute, perhaps in a loop that never ends. Repair the scene and save it, and they come back.` };

export type TableLink = ReturnType<typeof createTableLink>;
export function createTableLink(o: LinkOptions) {
  const now = o.now ?? (() => performance.now());
  /** Not more often than this: for a second picture of the table, beside the real one. */
  let pace = 0, sentAt = -Infinity;
  let port: MessagePort | null = null, session = 0, n = 0, drawn = 0, open = false, scenes = true, ready = false, over = false, paused = false;
  let begun: { points: 'glass' | 'app'; strict: boolean } | null = null, ending: LayerIn[] = [], problems: SceneProblem[] = [];
  let project: { now: Extract<ToPage, { kind: 'project' }>; text: string; sent: boolean; whole: Project } | null = null, last: Omit<Image, 'n' | 'kind'> | null = null, waits = false;
  let silent = 0, looked = now(), told = false, stops: number[] = [], slow = 0, ahead = Infinity;
  /** Of the 3D that is off: `at`, when to try again; `tries`, how often it was tried; `trying`: one stop more and it is off again; `well`: since when it stands. */
  let at = 0, tries = 0, trying = false, well = 0, touched = -Infinity, off: SceneProblem | null = null, busy: string | null = null;
  /** Hands that no visitor made. */
  let odd: SceneProblem | null = null;
  const dials = new Map<string, number>();

  const post = (m: ToPage, give: Transferable[] = []) => { port?.postMessage(m, give); };
  const flush = () => {
    if (paused || !open || !last || !project || !waits || n - drawn >= AHEAD || now() - sentAt < pace) return;
    if (!project.sent) { project.sent = true; post(project.now); }
    waits = false; sentAt = now();
    post({ kind: 'image', n: ++n, ...last });
    last = { ...last, touches: [] };
  };
  const say = () => o.problems?.([...(off ? [off] : []), ...(odd ? [odd] : []), ...problems]);
  /** Everything from the beginning, on the port that is there. */
  const begin = () => {
    if (!port || !begun) return;
    session++; n = drawn = 0; open = true; ready = false; silent = 0; told = false; ahead = Infinity; busy = null; well = 0;
    post({ kind: 'start', session, scenes, ending, ...begun });
    // Fingers of before are not there any more: nobody would lift them.
    if (project) project.sent = false;
    if (last) { last = { ...last, touches: [] }; waits = true; }
    flush();
  };
  const answer = async (m: Extract<FromPage, { kind: 'read' | 'list' }>, to: MessagePort) => {
    const name = m.kind === 'read' ? m.file : m.folder;
    try {
      if (!/^assets\//.test(name) || /\\|:|(^|\/)\.\.?(\/|$)/.test(name)) throw new Error(`"${name}" is not in the assets of this project.`);
      if (m.kind === 'list') { const names = await o.files.list(name); to.postMessage({ kind: 'files', ask: m.ask, names } satisfies ToPage); return; }
      const b = await o.files.read(name), bytes = b instanceof ArrayBuffer ? b : new Uint8Array(b).buffer;
      to.postMessage({ kind: 'file', ask: m.ask, bytes } satisfies ToPage, [bytes]);
    } catch (e) { const why = e instanceof Error ? e.message : String(e); to.postMessage((m.kind === 'list' ? { kind: 'files', ask: m.ask, names: null, why } : { kind: 'file', ask: m.ask, bytes: null, why }) satisfies ToPage); }
  };
  const refuse = (what: string) => { if (odd) return; odd = { level: 'warning', text: `The page of the table sent ${what}, which no visitor can do there. It was left out. Perhaps a scene file reaches out of its own folder: it may only use emit().` }; say(); };
  /** A scene runs in the page and could say anything. So only what a hand on the table can do: press something, or turn a dial that lies there. */
  const allowed = (h: Untimed | null): h is Untimed => {
    if (h?.kind === 'press' && Number.isInteger(h.run) && typeof h.node === 'string' && typeof h.pin === 'string' && (h.data === undefined || plain(h.data))) return true;
    if (h?.kind === 'turn' && typeof h.channel === 'string' && plain(h.value)) {
      if (now() - (dials.get(`${h.puck ?? ''}/${h.channel}`) ?? -Infinity) < JUST_MS) return true;
      // Too late, but honest: it was one of them.
      if (project && writesOf(project.now.project).has(h.channel)) return false;
    }
    refuse(h && typeof h === 'object' && typeof h.kind === 'string' ? `"${String(h.kind).slice(0, 30)}"` : 'something without a name'); return false;
  };
  const hear = (m: FromPage | null, from: MessagePort) => {
    // What was said before it knew of the last `start` belongs to something that is over.
    if (from !== port || !m || m.session !== session) return;
    silent = 0;
    if (m.kind === 'read' || m.kind === 'list') void answer(m, from);
    else if (m.kind === 'busy') busy = String(m.file);
    else if (m.kind === 'hands') { const l = Array.isArray(m.hands) ? m.hands.filter(allowed) : []; if (l.length) { touched = now(); o.hands(l); } }
    else if (m.kind === 'finger') o.finger?.(m);
    else if (m.kind === 'touch') { const t = now(); if (!Array.isArray(m.points) || m.points.length > MANY || !Number.isFinite(m.at) || !m.points.every(p => [p?.id, p?.x, p?.y].every(Number.isFinite))) return; if (m.points.length) touched = t; ahead = Math.min(ahead, t - m.at); o.touch?.({ t: Math.min(t, m.at + ahead), points: m.points }); }
    else if (m.kind === 'drawn') { if (!(m.n > drawn && m.n <= n)) return; drawn = m.n; if (m.ready && !ready) { slow = 0; well = now(); } ready = m.ready === true; ending = Array.isArray(m.ending) ? m.ending : []; if (m.problems) { problems = m.problems; say(); } o.drawn?.(m); flush(); }
    else refuse(`"${String((m as { kind: unknown }).kind).slice(0, 30)}"`);
  };
  const lost = (long = false) => {
    const t = now(); open = false; ready = false;
    if (!scenes) return;
    stops = [...stops.filter(s => t - s < MINUTE), t]; if (long) slow++;
    if (!trying && stops.length < OFTEN && slow < OFTEN_SLOW) return;
    const wait = AGAIN[Math.min(tries++, AGAIN.length - 1)]!, what = long ? `${busy === null ? 'a scene' : `"${busy}"`} took too long to load: more than ${FIRST_MS / 1000} s` : trying ? 'the page of the table stopped again' : `the page of the table stopped ${stops.length} times in a minute, perhaps in a loop that never ends`;
    scenes = trying = false; stops = []; slow = 0; at = t + wait;
    off = { level: 'error', text: `The 3D scenes are off: ${what}. They are tried again in ${wait / MINUTE} minutes when nobody touches the table, and at once when a scene is saved.` }; say();
  };
  const backOn = () => { scenes = true; stops = []; slow = 0; off = null; say(); begin(); };
  // Counted in steps: when this side itself has stood still, or the PC has slept, the page is not to blame.
  const timer = setInterval(() => {
    const t = now(), step = Math.min(t - looked, 1.5 * LOOK_MS);
    looked = t;
    if (!paused && open && !scenes && t >= at && (t - touched > HANDS_OFF_MS || t - at > NOT_FOR_EVER_MS)) { trying = true; backOn(); return; }
    if (scenes && ready && well && t - well > WELL_MS) { tries = 0; trying = false; }
    if (paused || !open || n === drawn) { silent = 0; return; }
    silent += step;
    if (silent >= (ready ? SILENT_MS : FIRST_MS) && !told) { told = true; lost(!ready); o.dead?.(); }
  }, LOOK_MS);

  return {
    /** A page is there, new or again. The port of before is closed. */
    connect(p: MessagePort) { if (over) { p.close(); return; } port?.close(); port = p; open = false; p.onmessage = e => hear(e.data as FromPage | null, p); begin(); },
    /** A project was opened. `ending`: from its save. */
    start(s: { points: 'glass' | 'app'; /** The author is at work: names that do not exist are refused. */ strict: boolean; ending?: LayerIn[] }) { begun = { points: s.points, strict: s.strict }; ending = s.ending ?? []; project = null; last = null; waits = false; problems = []; stops = []; slow = tries = 0; scenes = true; trying = false; off = odd = null; dials.clear(); say(); begin(); },
    /** At each edit, also 60 times a second: only what the page needs is compared, and sent when it is not the same. `table`: the glass in mm. */
    project(p: Project, table: TableSize, sides: readonly Side[]) {
      if (project?.whole === p && project.now.table.width === table.width && project.now.table.height === table.height && project.now.sides.join() === sides.join()) return;
      const next: Extract<ToPage, { kind: 'project' }> = { kind: 'project', project: slim(p), table: { width: table.width, height: table.height }, sides: [...sides] }, text = JSON.stringify(next);
      if (project?.text === text) { project.whole = p; return; }
      project = { now: next, text, sent: false, whole: p };
    },
    /** Each image that was played, with the project it was played with (`project` first). What the page cannot follow is skipped, never a touch. */
    image(out: Pick<PlayOut, 'visit' | 'values' | 'pucks' | 'touches' | 'room'>) {
      if (!project) return;
      last = { t: out.room.t, visit: { ...out.visit, machines: {} }, values: lean(project.now.project, out.visit, out.values), pucks: out.pucks, touches: open && last ? joinTouches(last.touches, out.touches) : [...out.touches] };
      if (out.touches.length) touched = now();
      for (const d of dialsOf(project.now.project, out.visit, out.values)) dials.set(d, now());
      if (paused) last.touches = withoutPast(last.touches);
      waits = true;
      flush();
    },
    /** Saved on the disk: names from the folder of the project. A repaired scene also gives the 3D back. */
    changed(files: string[]) { tries = 0; trying = false; if (!scenes) backOn(); else if (open) post({ kind: 'changed', files }); },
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
    stop() { over = true; open = false; clearInterval(timer); port?.close(); port = null; },
  };
}
export type { SceneProblem } from '../host.ts';
export type { LayerIn } from '../life.ts';
