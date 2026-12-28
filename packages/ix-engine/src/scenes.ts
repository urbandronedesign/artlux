// Pictures that a hidden page of the app paints, on their way to the engine (scenes.rs), without a copy through the processor. No Electron here.
//   the app      opens ONE hidden window, as large as `sheet`; its page draws each picture into its place on it. Each paint goes to `painted`
//   the engine   copies the places at once and answers; only then may the page use that texture again
// Electron has eleven textures for a window, and stops painting when all are held. Here at most three are: the one on its way, the
// newest one that waits for it, and the last one that arrived. That one is kept because a page paints only what changes: an engine
// that starts again would wait for a picture that never comes.
import type { Id, Ms, RunId, WantedScene } from '@artlux/ix-contracts';
import { arrange, bounds } from './sheet.ts';
import type { Box } from './sheet.ts';

/** One paint of the hidden window (`event.texture` of Electron). `release` is called exactly once. */
export interface Painted { /** `textureInfo.handle.ntHandle`, for the native engine. */ handle?: Uint8Array; /** For the browser output (ix-browser): the number under which its page keeps this image. */ image?: number; /** `textureInfo.codedSize`. */ width: number; height: number; release(): void }
/** What the page has to draw, in pixels, the first row on top. They never overlap. `n` goes up with each change. */
export interface Sheet { n: number; width: number; height: number; places: ({ key: string; run: RunId; node: Id } & Box)[] }
export interface SceneState { there: boolean; /** Why not. '': it may still be on its way. */ why: string; /** All together were too large: it is drawn at this part of its size. */ part?: number }
export interface Scenes {
  /** Null: nothing is to be drawn. Another object only when something in it changed. To be read after each `show`. */
  readonly sheet: Sheet | null;
  painted(p: Painted): void;
  /** The page has drawn an image by the sheet `n`, also when nothing in it changed: it is alive. */
  drew(n: number): void;
  /** The window closes, or its process has ended. Its last pictures stay for the rest of their two seconds. */
  closed(): void;
}

/** Without a sign of life for this long the last pictures are taken away. */
export const SILENT: Ms = 2000;
/** A page takes a moment to open and to draw first. After this long it is said. */
const FIRST: Ms = 5000;
/** After its last use: the next clip often shows the same one. */
const KEEP: Ms = 5000;
/** From the word that a place was drawn until a paint surely shows it. The two come on different ways. */
const PAINTS: Ms = 100;
const AGAIN: Ms = 1000, LATE: Ms = 500, NOWHERE: Box = { x: 0, y: 0, w: 0, h: 0 };

/** `on`: the engine has a picture of it. `got`: from the place where it is now. */
interface One { scene: WantedScene; used: Ms; asked: Ms; box: Box; from: number; ready: Ms | null; on: boolean; got: boolean }

/** `follow`: another one has its engine too, and says where each picture stands: there is one page, and one sheet. Null: it says nothing now, and we decide. */
export function createScenes(o: { now(): Ms; send(m: object): boolean; pid?: number; follow?: () => Sheet | null; /** One count for both: when the other one leads, an answer to an older sheet is never taken for one to the new. */ numbers?: { n: number } }) {
  const numbers = o.numbers ?? { n: 0 };
  const all = new Map<string, One>();
  let sheet: Sheet | null = null, images = 0, told = '', beat = -Infinity, asked = -Infinity, wrong = '', since = 0, rest = -Infinity;
  let flying: { p: Painted; n: number; keys: string[] } | null = null, waiting: Painted | null = null, kept: Painted | null = null;
  const drop = (p: Painted | null | undefined) => { try { p?.release(); } catch { /* Its window is gone, and the texture with it. */ } };
  const hex = (h: Uint8Array) => { let s = ''; for (let i = h.length; i--;) s += h[i]!.toString(16).padStart(2, '0'); return `0x${s}`; };
  const alive = () => o.now() - beat <= SILENT;
  const inside = (x: One, p: Painted) => x.box.w > 0 && x.ready !== null && o.now() >= x.ready && x.box.x + x.box.w <= p.width && x.box.y + x.box.h <= p.height;
  const fly = (p: Painted) => {
    const of = [...all].filter(([, x]) => inside(x, p));
    if (of.length && o.send({ type: 'scene', n: ++images, ...(p.image !== undefined ? { image: p.image } : { pid: o.pid ?? process.pid, handle: hex(p.handle!) }), of: of.map(([key, x]) => ({ key, ...x.box })) })) { flying = { p, n: images, keys: of.map(([k]) => k) }; return; }
    // No engine, or no place is drawn yet: the newest one waits here.
    if (kept !== p) drop(kept);
    kept = p;
  };
  /** Of a page that has nothing new: what the engine has not got yet. */
  const pump = () => { if (!flying && kept && alive() && o.now() >= rest && [...all.values()].some(x => !x.got && inside(x, kept!))) { const p = kept; kept = null; fly(p); } };
  const away = (key: string, x: One) => { if (x.on || flying?.keys.includes(key)) o.send({ type: 'scene', key, gone: true }); x.on = x.got = false; };
  const letGo = () => { drop(flying?.p); drop(waiting); drop(kept); flying = waiting = kept = null; };

  return {
    get sheet() { return sheet; },
    /** Each frame, before it is translated. */
    want(list: readonly WantedScene[]) {
      const now = o.now();
      // We come late ourselves: the signs of life are waiting unread.
      if (now - asked > LATE) beat += now - asked;
      asked = now;
      for (const s of list) { const x = all.get(s.key); if (x) { if (s.shown && !x.scene.shown) x.asked = now; x.scene = s; x.used = now; } else all.set(s.key, { scene: s, used: now, asked: now, box: NOWHERE, from: 0, ready: null, on: false, got: false }); }
      for (const [key, x] of all) if (x.used !== now) { if (now - x.used >= KEEP) { away(key, x); all.delete(key); } else if (x.scene.shown) x.scene = { ...x.scene, shown: false }; }
      if (!alive() || (wrong && now - since > SILENT)) for (const [key, x] of all) if (x.on) away(key, x);
      const sizes = [...all].map(([key, { scene: s }]) => [key, { w: s.width, h: s.height }] as const).sort(([a], [b]) => a < b ? -1 : 1), t = JSON.stringify(sizes);
      const lead = o.follow?.() ?? null;
      if (lead) {
        told = '';
        for (const [k, x] of all) { const p = lead.places.find(p => p.key === k), b: Box = p ? { x: p.x, y: p.y, w: p.w, h: p.h } : NOWHERE; if (b.x !== x.box.x || b.y !== x.box.y || b.w !== x.box.w || b.h !== x.box.h) { x.box = b; x.from = lead.n; x.ready = null; x.got = false; } }
        sheet = all.size ? lead : null;
        if (!all.size) { letGo(); beat = -Infinity; wrong = ''; }
      } else if (t !== told) {
        told = t; numbers.n++;
        const at = arrange(sizes, new Map([...all].map(([k, x]) => [k, x.box]))), { w, h } = bounds([...at.values()]);
        for (const [k, x] of all) { const b = at.get(k)!; if (b !== x.box) { x.box = b; x.from = numbers.n; x.ready = null; x.got = false; } }
        sheet = all.size ? { n: numbers.n, width: w, height: h, places: [...all].map(([key, x]) => ({ key, run: x.scene.run, node: x.scene.node, ...x.box })) } : null;
        if (!all.size) { letGo(); beat = -Infinity; wrong = ''; }
      }
      pump();
    },
    painted(p: Painted) {
      if (!all.size) return drop(p);
      beat = o.now();
      if (flying) { drop(waiting); waiting = p; } else fly(p);
    },
    drew(n: number) { beat = o.now(); for (const x of all.values()) if (x.ready === null && n >= x.from) x.ready = beat + PAINTS; pump(); },
    closed() { letGo(); for (const x of all.values()) { x.ready = null; x.got = false; } },
    /** The engine has copied image `n`, or says why not. */
    free(n: number, why: string) {
      if (flying?.n !== n) return;
      const { p, keys } = flying; flying = null; if (why && !wrong) since = o.now(); wrong = why;
      if (why) rest = o.now() + AGAIN; else for (const k of keys) { const x = all.get(k); if (x) { x.on = true; if (inside(x, p)) x.got = true; } }
      drop(kept); kept = p;
      if (waiting) { const w = waiting; waiting = null; fly(w); }
    },
    /** The engine is gone: nobody will answer any more. The newest image stays for the next one, which gets it with the next frame. */
    down() { const newest = waiting ?? flying?.p ?? kept; for (const p of [waiting, flying?.p, kept]) if (p && p !== newest) drop(p); kept = newest; waiting = flying = null; for (const x of all.values()) x.on = x.got = false; wrong = ''; rest = -Infinity; },
    /** What is known of one picture, by `<run>/<node>`. */
    look(key: string): SceneState {
      const x = all.get(key), now = o.now();
      if (!x) return { there: false, why: '' };
      const part = x.box.w / x.scene.width, small = part < 0.99 ? { part } : {};
      if (x.on) return { there: true, why: '', ...small };
      if (wrong) return { there: false, why: `does not reach the engine: ${wrong}.` };
      return { there: false, why: !alive() && beat > -Infinity ? 'has stopped: its page gives no sign of life.' : now - x.asked >= FIRST ? 'has not come yet.' : '' };
    },
    /** What a screen wants to show and the engine has not got yet. */
    get missing(): string[] { return [...all].filter(([, x]) => x.scene.shown && !x.on).map(([key]) => key); },
    /** Also between two projects: the same name is another picture then. */
    end() { for (const [key, x] of all) away(key, x); letGo(); all.clear(); sheet = null; told = ''; },
  };
}
