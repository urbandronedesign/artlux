// The browser output in the clothes of the native engine: a `Child` (ix-engine, process.ts) that takes the same lines of JSON and gives the same answers. So process.ts watches it,
// starts it again and says what is wrong, room.ts takes a broken file out, and neither knows that a page of Chromium draws here. No Electron in this file: the app gives it a page, windows and lamps.
import type { Child } from '@artlux/ix-engine';
import { createLamps } from './lamps.ts';
import type { LampsHost } from './lamps.ts';
import { read } from './pieces.ts';
import { FILES } from './wire.ts';
import type { Doc, FromPage, Lay, Machine, PortFor, Projector, Source, Spot, ToPage } from './wire.ts';

type Json = Record<string, any>;
export interface Rect { x: number; y: number; width: number; height: number }
/** `place`: as the app counts, in pixels on Windows and in points elsewhere. `window`: one with a title bar, that somebody can move; otherwise a whole monitor. */
export interface Wanted { id: string; name: string; title: string; place: Rect; window: boolean }
export interface Host {
  /** Opens the page that draws. `gone`: it has died, or could not be opened. */
  page(on: { say(m: FromPage): void; gone(why: string): void }): { post(m: ToPage): void; /** Give it a way for these pictures. */ port(what: PortFor): void; close(): void };
  windows: {
    /** All that are wanted. The answer: the size of each, and why others cannot be. */
    set(list: Wanted[], on: { /** Moved or resized; null: closed. `size`: of its picture, in real pixels. */ place(id: string, r: Rect | null, size: { w: number; h: number } | null): void }): { sizes: Record<string, { w: number; h: number }>; refused: Record<string, string> };
    first(name: string): void; front(id: string): void; /** All of them. `soon`: they stay black for a moment, because a new page comes. */ close(soon: boolean): void;
  };
  lamps: { push: LampsHost['push']; configure(fps: number, keepAlive: boolean, sync: boolean): void; stats(): { pps: number; universes: number }; /** Why there are none. */ why: string };
  /** Which files the page may read now, by the numbers under which it asks. */
  files(all: ReadonlyMap<number, string>): void;
  /** The page of the pictures has given one: `release` frees it. */
  painted?: (p: { image: number; width: number; height: number; release(): void }) => void;
  hidden: boolean;
  log(line: string): void;
}

/** Of the frames that the page has not answered: more only makes the picture late. */
const AHEAD = 2;
/** After a page that died a new one comes within seconds; until then the lamps are kept alight. */
const DARK_AFTER = 10_000;
const numbers = (v: unknown, d: number, n: number) => Array.from({ length: n }, (_, i) => (Array.isArray(v) && typeof v[i] === 'number' ? v[i] as number : d));
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** As the engine reads `cornerPin`, `warp` and `softEdge` of a single picture (projector.rs `from_json`): what is missing has a default, nothing is refused. */
export function layOf(o: Json): Lay {
  const c = o.cornerPin ?? {}, e = o.softEdge ?? {}, at = (v: unknown, d: Spot) => [num((v as Spot)?.[0], d[0]), num((v as Spot)?.[1], d[1])] as Spot, net = o.warp?.points;
  return { pin: { tl: at(c.tl, [0, 0]), tr: at(c.tr, [1, 0]), br: at(c.br, [1, 1]), bl: at(c.bl, [0, 1]) }, bezier: Array.isArray(net) && net.length === 16 ? net.map((p: unknown) => at(p, [0, 0])) : null,
    soft: [num(e.left, 0), num(e.right, 0), num(e.top, 0), num(e.bottom, 0)], blendGamma: Math.max(0.1, num(e.gamma, 2.2)) };
}
export const machineOf = (o: Json): Machine => ({ gamma: Math.max(0.1, num(o.gamma, 1)), gain: numbers(o.colorGain, 1, 3) as Machine['gain'], lift: numbers(o.blackLift, 0, 3) as Machine['lift'] });

export function createBrowserChild(host: Host): Child {
  const out: ((d: string) => void)[] = [], err: ((d: string) => void)[] = [], ends: ((code: number | null, signal: string | null) => void)[] = [];
  const say = (m: object) => { for (const f of out) f(`${JSON.stringify(m)}\n`); }, warn = (t: string) => { for (const f of err) f(`${t}\n`); };
  let ended = false, n = 0, answered = 0, waiting: Json | null = null, drawn = 0, dropped = 0, rev = -1, fps = 44, told = '', shown = false;
  /** By path: a file keeps its number, also when it is away for a moment, so the page finds the picture that it still has. (A file with a new content has a new path: ix-engine, media.ts.) `shows`: those of this document. */
  const files = new Map<string, number>(), shows = new Set<string>(); let asks = 0;
  const lamps = createLamps({ push: host.lamps.push, now: () => performance.now(), after: (ms, f) => { const t = setTimeout(f, ms); return () => clearTimeout(t); } });

  const end = (code: number | null, signal: string | null = null) => {
    if (ended) return;
    ended = true; lamps.end(); page.close();
    host.windows.close(code !== 0);
    host.files(new Map());
    if (code === 0) host.lamps.configure(fps, false, false);
    else rest = setTimeout(() => host.lamps.configure(fps, false, false), DARK_AFTER).unref();
    // Later, as the end of a process: who kills it has not finished speaking.
    setImmediate(() => { for (const f of ends) f(code, signal); });
  };

  /** It ends by a fault, and the app says which. */
  const fall = (why: string) => { host.log(`[browser-output] ended: ${why}`); say({ type: 'ends', why }); end(1); };

  const hear = (m: FromPage) => {
    if (ended) return;
    if (m.kind === 'up') { host.log(`[browser-output] up: ${m.adapter}`); say({ type: 'hello', adapter: m.adapter, can: ['pieces', 'mask', 'live', 'scene'] }); }
    else if (m.kind === 'refused') { host.log(`[browser-output] refused: ${m.why}`); warn(m.why); end(2); }
    else if (m.kind === 'lost') { warn('GPU LOST'); end(1); }
    else if (m.kind === 'failed') fall(`The page of the outputs cannot draw them: ${m.why}.`);
    else if (m.kind === 'pong') say({ type: 'pong', n: m.n });
    else if (m.kind === 'drew') {
      answered = Math.max(answered, m.n); if (m.drawn) drawn++; else dropped++;
      const s = host.lamps.stats();
      say({ type: 'sent', n: drawn, d: dropped, pps: s.pps, u: s.universes });
      if (waiting) { const w = waiting; waiting = null; tick(w); }
    } else if (m.kind === 'leds') { if (m.leds) lastLeds = m.leds; if (lastLeds) lamps.leds(m.rev, m.n, lastLeds); }
    else if (m.kind === 'film') say({ type: 'filmReady', key: m.key, path: pathOf(m.path) });
    else if (m.kind === 'bad') { const path = pathOf(m.path); if (m.film) say({ type: 'filmFailed', key: m.key, path, text: m.why }); else warn(`frame failed: ${path}: ${m.why}`); }
    else if (m.kind === 'feed') say({ type: 'feed', key: m.key, name: m.name, there: m.there, text: m.text });
    else if (m.kind === 'sceneFree') say({ type: 'sceneFree', n: m.n, ...m.why && { why: m.why } });
    else if (m.kind === 'painted') host.painted?.({ image: m.image, width: m.w, height: m.h, release: () => { if (!ended) page.post({ kind: 'free', image: m.image }); } });
    else if (m.kind === 'needs') page.port(m.port);
    else if (m.kind === 'first') host.windows.first(m.name);
    // By the id of its projector, as all the app hears.
    else if (m.kind === 'fingers') { const id = [...names].find(([, n]) => n.name === m.name)?.[0]; if (id !== undefined) say({ type: 'fingers', id, points: m.points, ups: m.ups }); }
  };
  let lastLeds: Record<string, Uint8Array> | null = null;
  const urlOf = (path: string) => { let k = files.get(path); if (k === undefined) files.set(path, k = ++asks); return `${FILES}${k}`; };
  const pathOf = (url: string) => { const k = Number(url.slice(FILES.length)); return [...files].find(([, v]) => v === k)?.[0] ?? url; };

  const doc = (d: Json) => {
    rev = d.rev; lastLeds = null;
    lamps.doc(d);
    say({ type: 'owns', rev, owns: host.lamps.push !== null, why: host.lamps.push ? '' : host.lamps.why });
    const surfaces = new Set((d.surfaces as Json[] ?? []).map(s => s.id as string)), sources: Doc['sources'] = {}, kept = (path: string) => { shows.add(path); return urlOf(path); };
    shows.clear();
    for (const [key, s] of Object.entries(d.sources as Record<string, Json>)) sources[key] = s.kind === 'shader' ? { kind: 'fill' } : s.kind === 'comp' ? { kind: 'comp', w: s.w, h: s.h, layers: s.layers } : s.path !== undefined ? { kind: s.kind, path: kept(s.path) } : { kind: s.kind, name: s.name } as Source;
    const projectors = (d.projectors as Json[] ?? []).map((p): Projector => {
      const o = p.output ?? {}, asked = read(p, id => surfaces.has(id)), b = p.pieces ? null : p.baked;
      if (asked) say({ type: 'pieces', rev, id: p.id, drawn: asked.pieces?.map(x => x.id) ?? [], why: asked.why });
      return { id: p.id, surface: p.surfaceId, lay: layOf(o), machine: machineOf(o), mask: asked?.mask ?? null, pieces: asked?.pieces ?? null, baked: b ? { key: b.key, w: b.w, h: b.h, uv: kept(b.uv), alpha: b.alpha ? { w: b.alpha.w, h: b.alpha.h, file: kept(b.alpha.file) } : null } : null };
    });
    const lights = new Set(d.lights as string[]), reads = (d.fixtures as Json[] ?? []).filter(f => lights.has(f.id) && typeof f.surfaceId === 'string').map(f => ({ id: f.id, surface: f.surfaceId, count: f.ledCount, x: f.x, width: f.width }));
    host.files(new Map([...shows].map(path => [files.get(path)!, path])));
    windows(d.projectors as Json[] ?? []);
    page.post({ kind: 'doc', doc: { rev, sources, projectors, reads, sends: (d.sends as Doc['sends'] | undefined) ?? [] } });
  };
  /** Before the document: its first picture then already has the right size. */
  const windows = (all: Json[]) => {
    const list = all.map((p, i): Wanted => ({ id: p.id, name: nameOf(p), title: p.title ?? p.name ?? `Output ${i + 1}`, place: p.window ?? p.bounds, window: !!p.window })), t = JSON.stringify(list);
    if (t === told) return answer();
    told = t; last = list;
    result = host.windows.set(list, { place(id, r, size) { if (ended) return; if (!r) { names.delete(id); told = ''; } if (size) resize(id, size); say(r ? { type: 'outputPlace', id, x: r.x, y: r.y, w: r.width, h: r.height } : { type: 'outputClosed', id }); } });
    push(); answer();
  };
  const names = new Map<string, { name: string; at: string }>();
  /** The page opens a window for each new name. A whole monitor is another kind of window than one with a title bar, and one in full screen does not go to another monitor on every system: both get a new one. */
  const nameOf = (p: Json) => { const at = p.window ? 'window' : JSON.stringify(p.bounds), had = names.get(p.id); if (had?.at === at) return had.name; const name = `out-${++opened}`; names.set(p.id, { name, at }); return name; };
  let opened = 0, last: Wanted[] = [], result: ReturnType<Host['windows']['set']> = { sizes: {}, refused: {} };
  const push = () => page.post({ kind: 'windows', hidden: host.hidden, list: last.flatMap(w => { const s = result.sizes[w.id]; return s ? [{ id: w.id, name: w.name, w: s.w, h: s.h }] : []; }) });
  const resize = (id: string, { w, h }: { w: number; h: number }) => { const s = result.sizes[id]; if (s && (s.w !== w || s.h !== h)) { s.w = w; s.h = h; push(); } };
  const answer = () => {
    const owned = last.filter(w => result.sizes[w.id]).map(w => w.id), kept = Object.entries(result.refused);
    if (!last.length && !shown) return;
    shown = last.length > 0;
    say({ type: 'projOwns', rev, owns: owned.length > 0, open: owned.length, owned, kept: kept.map(([id]) => id), why: last.length ? kept.map(([id, w]) => `output '${id}': ${w}`).join('; ') : 'no projector output is enabled' });
  };

  const tick = (m: Json) => {
    const mine = n - answered < AHEAD ? ++n : null;
    // The lamps have the newest colours at once, also while the page is behind.
    lamps.tick(mine, m.lights ?? {}, m.over ?? {});
    if (mine === null) { if (waiting) dropped++; waiting = m; return; }
    page.post({ kind: 'tick', tick: { n: mine, rev: m.rev, comp: m.comp ?? {}, place: m.compPlace ?? {}, at: { ...m.mp4, ...m.hapc }, colour: Object.fromEntries(Object.entries(m.shader as Record<string, { in: number[][] }> ?? {}).map(([k, v]) => [k, v.in[0]!])) } });
  };
  const line = (text: string) => {
    const m = JSON.parse(text) as Json;
    if (m.type === 'tick') tick(m);
    else if (m.type === 'doc') doc(m.doc);
    else if (m.type === 'output') { fps = m.fps; clearTimeout(rest); host.lamps.configure(m.fps, m.keepAlive === true, m.sync === true); }
    else if (m.type === 'scene') page.post(m.gone ? { kind: 'sceneGone', key: m.key } : { kind: 'scene', n: m.n, image: m.image, of: m.of });
    else if (m.type === 'outputFront') host.windows.front(m.id);
    else if (m.ping !== undefined) page.post({ kind: 'ping', n: m.ping });
    else if (m.quit) end(0);
  };
  clearTimeout(rest);
  const page = host.page({ say: hear, gone: why => { if (!ended) fall(why); } });
  return {
    stdin: { writableLength: 0, on: () => {}, end: () => end(0), write(text) { if (!ended) for (const l of text.split('\n')) if (l) line(l); return true; } },
    stdout: { on: (_, f) => { out.push(f); } }, stderr: { on: (_, f) => { err.push(f); } },
    on(e: string, f: (...a: any[]) => void) { if (e === 'exit') ends.push(f); },
    kill: () => end(null, 'SIGKILL'),
  };
}
/** One sender for the whole app, so a child that comes soon takes the lamps over from the one before. */
let rest: ReturnType<typeof setTimeout> | undefined;
