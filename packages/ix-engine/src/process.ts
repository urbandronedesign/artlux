// The native engine as OUR child process: start, watch, restart, stop (behaviour as src/main/engineHost.ts, engine side serve.rs).
// One line of JSON for each message, both ways. It does not know what a document means: room.ts does.
import { spawn as nodeSpawn } from 'node:child_process';
import type { Id, Ms } from '@artlux/ix-contracts';
import type { Rect } from './translate.ts';

/** What we use of a child process, so a test can give a false one. */
export interface Child {
  pid?: number | undefined;
  stdin: { write(line: string): unknown; end(): unknown; writableLength: number; on(e: 'error', f: () => void): unknown };
  stdout: { on(e: 'data', f: (d: Buffer | string) => void): unknown };
  stderr: { on(e: 'data', f: (d: Buffer | string) => void): unknown };
  on(e: 'exit', f: (code: number | null, signal: string | null) => void): unknown;
  on(e: 'error', f: (err: Error) => void): unknown;
  kill(): unknown;
}
/** `after` gives the function that cancels it. */
export interface Clock { now(): Ms; after(ms: Ms, f: () => void): () => void }
export type EngineState = 'off' | 'starting' | 'up' | 'restarting' | 'refused' | 'missing';
export type EngineEvent =
  | { kind: 'state'; state: EngineState; pid: number | null; text: string }
  /** Whether the lamps get their bytes from the engine. */
  | { kind: 'lamps'; owns: boolean; text: string }
  /** Which screens have their window open, and why others do not. */
  | { kind: 'screens'; open: string[]; refused: string[]; text: string }
  /** Somebody moved or resized the window of a screen, or closed it (`place: null`): to be kept for the next time on this PC. */
  | { kind: 'place'; screen: Id; place: Rect | null; text: string }
  /** A film has its first picture: from here on it is drawn. */
  | { kind: 'film'; source: string; path: string; /** It cannot be opened: `text` says why. */ failed?: true; text: string }
  /** A live feed has a picture, or has none and `text` says why. */
  | { kind: 'feed'; source: string; there: boolean; text: string }
  /** The engine has copied image `n` of the drawn pictures, or says why it cannot. */
  | { kind: 'scene'; n: number; why: string; text: string }
  /** The objects of a projector that the engine leaves out, by name, and why. `''`: all of them; `mask`: the mask of a single picture. */
  | { kind: 'pieces'; screen: Id; why: Record<string, string>; text: string }
  /** All fingers that lie on the window of a screen now, by places from 0 to 1 of it, and those that were lifted since. Who is gone without that was taken back. */
  | { kind: 'fingers'; screen: Id; points: { id: number; x: number; y: number }[]; ups: number[]; text: string }
  | { kind: 'problem'; text: string }
  /** The engine could not draw a frame: nothing moves any more, until what it names is taken away. */
  | { kind: 'failed'; text: string };
/** No glass sees more. */
const MOST_FINGERS = 64;
export interface ProcessOptions {
  path: string;
  /** `true` for a `failed`, or for the `restarting` after a death: its cause was taken away. The restart then comes at once and does not count. */
  on(e: EngineEvent): unknown;
  /** What a new engine must hear first, in this order. Asked after each start, before any frame. */
  greet(): object[];
  spawn?: (path: string, args: string[]) => Child; clock?: Clock;
  /** How long a new engine may take to say that it is ready, in ms. */
  ready?: number;
}
export interface EngineProcess {
  readonly state: EngineState; readonly pid: number | null;
  /** What the running engine says it knows beyond the first version: `pieces`, `mask`. Known before `greet` is asked. */
  readonly can: readonly string[];
  /** Frames drawn and frames skipped by the running engine; what it puts on the wire. */
  readonly stats: { frames: number; dropped: number; packetsPerSecond: number; universes: number };
  start(): void;
  /** False: there is no engine, the message is lost. What must not be lost comes back through `greet`. */
  send(message: object): boolean;
  /** One frame. Skipped when the engine is so far behind that the last ones are still waiting: only the newest counts. */
  tick(message: object): boolean;
  /** The last lines the engine wrote. For a report of a fault. */
  log(): string[];
  /** Resolves when the process is gone. */
  stop(): Promise<void>;
}

const HELLO = 10_000, PING = 1000, SILENT = 3000, STALLED = 3000, FIRST_PAUSE = 200, LONGEST_PAUSE = 10_000, OFTEN = 3, REST = 60_000, CALM = 60_000, REFUSAL = 60_000, HEAL = 300, HEAL_DRAWN = 1500, LONGEST_LINE = 1 << 20, QUIT = 2000, REFUSED = 2, FULL = 4 << 20;
const realClock: Clock = { now: () => performance.now(), after: (ms, f) => { const t = setTimeout(f, ms); return () => clearTimeout(t); } };
// Not detached: Windows then ends it with us, however we end. That holds even for an engine that hangs, which would not see its input close.
const realSpawn = (path: string, args: string[]): Child => nodeSpawn(path, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, detached: false, /* It tells the fingers on its windows only to whoever asks (engine/…/touch.rs). */ env: { ...process.env, ARTLUX_ENGINE_TOUCH: '1' } });

function lines(f: (line: string) => void): (d: Buffer | string) => void {
  let rest = '', skip = false;
  // A letter of two bytes can be cut between two pieces.
  const text = new TextDecoder();
  return d => {
    const all = (rest + (typeof d === 'string' ? d : text.decode(d, { stream: true }))).split(/\r?\n/); rest = all.pop()!;
    for (const l of all) { if (!skip && l.length <= LONGEST_LINE && l.trim()) f(l.trim()); skip = false; }
    // An engine gone mad must not fill the memory of the app. What is left of such a line goes too.
    if (rest.length > LONGEST_LINE) { rest = ''; skip = true; }
  };
}

export function startEngine(o: ProcessOptions): EngineProcess {
  const clock = o.clock ?? realClock, spawn = o.spawn ?? realSpawn, tail: string[] = [];
  let state: EngineState = 'off', child: Child | null = null, wanted = false, deaths = 0, upSince = 0, why = '';
  let pong = 0, lastTick = -Infinity, waitingSince: Ms | null = null, drew = false, owns: boolean | null = null, pings = 0, windows = false;
  let stats = { frames: 0, dropped: 0, packetsPerSecond: 0, universes: 0 }, can: string[] = [];
  let refusal = '', heal: (() => void) | null = null, cured = false, free = false, mute = false;
  let late: Child | null = null;
  let cancels: (() => void)[] = [], restart: (() => void) | null = null, gone: (() => void)[] = [];
  const quiet = () => { for (const c of cancels) c(); cancels = []; heal?.(); heal = null; };
  const be = (s: EngineState, text: string) => { state = s; return o.on({ kind: 'state', state: s, pid: child?.pid ?? null, text }); };
  const refuse = () => be('refused', `The engine refuses to start: ${tail.at(-1) ?? 'no usable graphics card'}. It is tried again every minute.`);
  const write = (line: string): boolean => { if (!child) return false; try { child.stdin.write(line + '\n'); return true; } catch { return false; } };
  // A second reason not to send is news too: the first one may be taken away already.
  const lamps = (has: boolean, text: string) => { if (owns !== has || (!has && text !== refusal)) { owns = has; refusal = text; o.on({ kind: 'lamps', owns: has, text }); } };
  const end = (c: Child, text: string) => {
    quiet(); why = text; o.on({ kind: 'problem', text: `${text} It is stopped and started again.` });
    // Never a second engine beside one that will not go: two would speak to the same lamps.
    const again = () => { if (child === c) { o.on({ kind: 'problem', text: `The engine (process ${c.pid}) does not stop. Restart the PC if this stays.` }); cancels = [clock.after(LONGEST_PAUSE, again)]; c.kill(); } };
    cancels = [clock.after(QUIT, again)]; c.kill();
  };

  function hear(c: Child, line: string): void {
    if (c !== child) return;
    let m: Record<string, unknown>;
    try { m = JSON.parse(line) as Record<string, unknown>; } catch { return; }
    if (typeof m !== 'object' || m === null) return;
    const text = typeof m.why === 'string' ? m.why : '', names = (x: unknown) => Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : [];
    if (m.type === 'hello' && state !== 'up' && wanted) {
      quiet(); pong = upSince = clock.now(); waitingSince = null; drew = false; owns = null; can = names(m.can); lastTick = -Infinity; stats = { frames: 0, dropped: 0, packetsPerSecond: 0, universes: 0 };
      for (const g of o.greet()) write(JSON.stringify(g));
      be('up', `The engine runs on ${typeof m.adapter === 'string' ? m.adapter : 'this PC'}.`);
      watch(c, clock.now());
    } else if (m.type === 'pong') pong = clock.now();
    // Only the browser output says why it ends (packages/ix-browser).
    else if (m.type === 'ends') why = text;
    else if (m.type === 'sent') {
      waitingSince = null; drew = true; heal?.(); heal = null;
      const n = (x: unknown) => typeof x === 'number' ? x : 0;
      stats = { frames: n(m.n), dropped: n(m.d), packetsPerSecond: n(m.pps), universes: n(m.u) };
    } else if (m.type === 'owns') lamps(m.owns === true, m.owns === true ? 'The engine sends to the lamps.' : `The engine does not send to the lamps: ${text}`);
    else if (m.type === 'projOwns') {
      // "none is enabled" is its answer to a room without windows, not a refusal. It counts only when the last one was closed.
      const none = m.owns !== true && /^no projector output/.test(text);
      if (!none || windows) o.on({ kind: 'screens', open: none ? [] : names(m.owned), refused: none ? [] : names(m.kept), text: none ? 'No screen is open.' : text });
      windows = !none;
    }
    else if (m.type === 'filmReady' && typeof m.key === 'string' && typeof m.path === 'string') o.on({ kind: 'film', source: m.key, path: m.path, text: 'The film is there.' });
    else if (m.type === 'filmFailed' && typeof m.key === 'string' && typeof m.path === 'string') o.on({ kind: 'film', source: m.key, path: m.path, failed: true, text: typeof m.text === 'string' && m.text ? m.text : 'it cannot be opened' });
    else if (m.type === 'feed' && typeof m.key === 'string') o.on({ kind: 'feed', source: m.key, there: m.there === true, text: typeof m.text === 'string' && m.text ? m.text : m.there === true ? 'The feed is there.' : 'no reason given' });
    else if (m.type === 'sceneFree' && typeof m.n === 'number') o.on({ kind: 'scene', n: m.n, why: text, text: 'The engine has the image.' });
    else if (m.type === 'pieces' && typeof m.id === 'string') {
      const why = typeof m.why === 'object' && m.why !== null ? Object.fromEntries(Object.entries(m.why).map(([k, v]) => [k, typeof v === 'string' ? v : 'no reason given'])) : {};
      o.on({ kind: 'pieces', screen: m.id, why, text: 'The engine lights the objects of a projector.' });
    }
    else if (m.type === 'fingers' && typeof m.id === 'string' && Array.isArray(m.points)) {
      const ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
      o.on({ kind: 'fingers', screen: m.id, points: m.points.slice(0, MOST_FINGERS).flatMap((p: unknown) => (Array.isArray(p) && ok(p[0]) && ok(p[1]) && ok(p[2]) ? [{ id: p[0], x: p[1], y: p[2] }] : [])), ups: Array.isArray(m.ups) ? m.ups.filter(ok).slice(0, MOST_FINGERS) : [], text: 'Fingers on a screen.' });
    }
    else if (m.type === 'outputClosed' && typeof m.id === 'string') o.on({ kind: 'place', screen: m.id, place: null, text: 'The window was closed.' });
    else if (m.type === 'outputPlace' && typeof m.id === 'string' && [m.x, m.y, m.w, m.h].every(Number.isInteger) && (m.w as number) > 0 && (m.h as number) > 0)
      o.on({ kind: 'place', screen: m.id, place: { x: m.x as number, y: m.y as number, width: m.w as number, height: m.h as number }, text: 'The window was moved.' });
  }

  /** It says only its FIRST failed frame, and a frame that fails also stops the lamps: with no good frame right after, there is
   * a second reason that it will not tell. A new engine tells it. */
  function watchFailure(c: Child, from: Ms): void {
    // Once it has drawn, the slow frame is rather a very large new picture (8192 × 8192 takes most of a second).
    const limit = drew ? HEAL_DRAWN : HEAL;
    heal = clock.after(limit, () => {
      heal = null;
      if (c !== child || waitingSince === null) return;
      if (clock.now() - from > 2 * limit) return watchFailure(c, clock.now());   // we come late: its answer may lie unread
      free = cured; end(c, 'The engine can draw no frame.');
    });
  }

  function watch(c: Child, last: Ms): void {
    cancels = [clock.after(PING, () => {
      if (c !== child) return;
      const now = clock.now();
      // We come late ourselves: the PC slept, or this program was busy. The answers are waiting unread, the engine is not to blame.
      if (now - last > 2 * PING) { pong = now; if (waitingSince !== null) waitingSince = now; }
      if (now - pong > SILENT) return end(c, 'The engine does not answer any more.');
      // It answers from another thread than the one that draws, so an answer alone proves little. A first frame may take its time.
      if (drew && waitingSince !== null && now - waitingSince > STALLED && now - lastTick < 2 * PING) return end(c, 'The engine answers but draws nothing any more.');
      if (deaths && now - upSince > CALM) deaths = 0;
      write(`{"ping":${++pings}}`);
      watch(c, now);
    })];
  }

  function begin(): void {
    restart = null;
    let c: Child;
    try { c = spawn(o.path, ['--serve']); } catch (e) { return died(null, (e as NodeJS.ErrnoException).code, `The engine cannot be started: ${(e as Error).message}.`); }
    child = c; why = ''; cured = free = mute = false; let card = false;
    be(deaths ? 'restarting' : 'starting', deaths ? 'The engine starts again.' : 'The engine starts.');
    c.stdin.on('error', () => { /* its end is told by `exit` */ });
    c.stdout.on('data', lines(l => hear(c, l)));
    c.stderr.on('data', lines(l => {
      tail.push(l); if (tail.length > 200) tail.shift();
      card ||= l.includes('GPU LOST');
      if (c === late && !child && state === 'refused') refuse();   // `exit` can come before its last words
      const bad = /frame failed: (.*)/.exec(l);
      if (bad && c === child) { mute = true; cured = o.on({ kind: 'failed', text: bad[1]! }) === true; if (!heal) watchFailure(c, clock.now()); }
    }));
    c.on('error', e => { if (c === child && c.pid === undefined) died(c, (e as NodeJS.ErrnoException).code, `The engine cannot be started: ${e.message}.`); });
    c.on('exit', (code, signal) => died(c, code, why || (card ? 'The graphics card was reset, and the engine lost it.' : `The engine stopped by itself (${signal ?? `code ${code}`}).`)));
    cancels = [clock.after(o.ready ?? HELLO, () => { if (c === child) end(c, 'The engine did not say that it is ready.'); })];
  }

  function died(c: Child | null, code: number | string | null | undefined, text: string): void {
    if (c !== child) return;
    quiet(); child = null;
    lamps(false, 'The engine is not running: the lamps keep their last light.');
    const waiting = gone; gone = [];
    if (!wanted) be('off', 'The engine is stopped.');
    else if (code === 'ENOENT') { wanted = false; be('missing', `The engine is not installed (${o.path}).`); }
    // It would refuse again at once. But after a power cut the graphics driver can come later than we do.
    else if (code === REFUSED) { late = c; refuse(); restart = clock.after(REFUSAL, begin); }
    else {
      // Never given up: nobody is beside an installation at night. The pauses grow, and shrink again after a calm minute. After three deaths it is once a minute:
      // each start asks the same of the graphics card, and a driver that resets again and again takes the whole PC along.
      const pause = free ? FIRST_PAUSE : deaths >= OFTEN ? (deaths++, REST) : FIRST_PAUSE * 2 ** deaths++;
      const cause = be('restarting', `${text} It starts again in ${pause / 1000} s${pause === REST ? ', or at once when you switch "Send to the room" off and on' : ''}.`) === true;
      if (cause && !free) deaths--;
      restart = clock.after(cause ? FIRST_PAUSE : pause, begin);
    }
    for (const f of waiting) f();
  }

  return {
    get state() { return state; }, get pid() { return child?.pid ?? null; }, get stats() { return stats; }, get can() { return can; },
    start() { if (wanted && state !== 'refused') return; restart?.(); restart = null; wanted = true; deaths = 0; if (!child) begin(); },
    send: m => state === 'up' && write(JSON.stringify(m)),
    tick(m) {
      if (state !== 'up' || !child || child.stdin.writableLength > FULL) { if (state === 'up') lastTick = clock.now(); return false; }
      lastTick = clock.now(); waitingSince ??= lastTick;
      // It said its one failure already: the next one it will not say.
      if (mute && !heal) watchFailure(child, lastTick);
      return write(JSON.stringify(m));
    },
    log: () => [...tail],
    stop() {
      wanted = false; restart?.(); restart = null; quiet();
      const c = child;
      if (!c) { if (state !== 'off') be('off', 'The engine is stopped.'); return Promise.resolve(); }
      return new Promise(res => {
        gone.push(res);
        write('{"quit":true}'); c.stdin.end();
        const kill = () => { if (c === child) { cancels = [clock.after(QUIT, kill)]; c.kill(); } };
        cancels = [clock.after(QUIT, kill)];
      });
    },
  };
}
