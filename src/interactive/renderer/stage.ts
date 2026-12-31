// The projects of a show that plays, as main says it (main/stage.ts): one visit for each, the one on the screens and the one that gets ready behind it. No editor and no React: nobody needs to look at this window.
import { createLive } from '@artlux/ix-canvas';
import type { ShowFacts } from '@artlux/ix-contracts';
import type { ShowNow } from '@artlux/ix-show';
import type { Who } from '../preload/bridge.ts';
import type { StageNow, StageRun, StageSaid } from '../preload/stage.ts';
import { createKnown } from './known.ts';
import { keysStaged } from './keys.ts';
import { doorOf } from './door.ts';
import { filesOf } from './files.ts';
import { createPresence, fingersOn } from './presence.ts';
import { run } from './visit.ts';
import type { Running } from './visit.ts';

const WHO: readonly [Who, Who] = ['piece', 'next'];
/** ms: how often main hears what is still missing, and gets a copy of the visit for a crash. */
const SAY = 50, SAVE = 2000;

/** For the node *Show* [System]. */
function factsOf(now: ShowNow | null, row: string, there: boolean): ShowFacts | undefined {
  const i = now?.file.rows.findIndex(r => r.id === row) ?? -1;
  if (!now || i < 0) return undefined;
  const mine = now.row === row, left = !mine || now.changes ? null : now.paused ? now.left : now.ends === null ? null : Math.max(0, now.ends - Date.now());
  return { name: now.names[row] ?? '', row: i + 1, left, playing: now.plays && !now.paused, there, names: now.file.rows.filter(r => !r.off).map(r => now.names[r.id] ?? '') };
}

export function createStageRuns(o: { /** An engine plays the room. */ wanted: () => boolean; now: () => ShowNow | null }) {
  interface One { is: StageRun; running: Running | null; said: string; saved: number; rests: boolean }
  const all = new Map<number, One>();
  let air: number | null = null;
  const say = (n: number, what: StageSaid) => window.ix.stageSaid(n, what);
  const begin = async (is: StageRun) => {
    const x: One = { is, running: null, said: '', saved: performance.now(), rests: false }, { n } = is, presence = createPresence();
    all.set(n, x);
    // Before its first image: a film that ends must do so at the right moment.
    const known = await createKnown(n)().catch(() => ({ films: {}, tables: {}, folders: {} }));
    if (all.get(n) !== x) return;
    let use = false, visit = false;
    const r = run(is.project, createLive(), is.visit, { table: is.table, printed: null }, { door: doorOf(is.side), who: WHO[is.side], session: n, room: () => { /* Main has it from the project itself. */ }, frame: f => { if (air === n && o.wanted()) window.ix.frame(n, f); } }, filesOf(n), {
      held: is.held, known, air: () => air === n, facts: there => factsOf(o.now(), x.is.row, there), wish: wish => { if (air === n) say(n, { is: 'wish', wish }); },
      played(play, out, screens, keys) {
        const p = presence.see(performance.now(), fingersOn(play.table.touches, screens), out.pucks, out.visit.visit, out.people, keys);
        if (p.use !== use) say(n, { is: 'use', on: use = p.use });
        if (p.ended && visit) { say(n, { is: 'visit', on: false }); visit = false; }
        if (p.visit !== visit) say(n, { is: 'visit', on: visit = p.visit });
      },
    });
    x.running = r.running;
    if (!x.is.held) r.running.release();
  };
  const end = (n: number) => { const x = all.get(n); all.delete(n); x?.running?.stop(); };
  const timer = setInterval(() => {
    for (const [n, x] of all) {
      if (!x.running) continue;
      if (x.running.studio.rests !== x.rests && (x.rests = x.running.studio.rests)) say(n, { is: 'rests' });
      if (x.is.held) { const w = x.running.waits(), t = `${n === air}${JSON.stringify(w)}`; if (t !== x.said) { x.said = t; say(n, { is: 'waits', ...w }); } }
      else if (performance.now() - x.saved > SAVE) { x.saved = performance.now(); say(n, { is: 'save', visit: x.running.save() }); }
    }
  }, SAY);
  return {
    set(s: StageNow | null) {
      air = s?.air ?? null;
      keysStaged(s !== null);
      for (const n of [...all.keys()]) if (!s?.runs.some(r => r.n === n)) end(n);
      for (const r of s?.runs ?? []) { const x = all.get(r.n); if (!x) { void begin(r); continue; } const was = x.is.held; x.is = r; if (was && !r.held) x.running?.release(); }
    },
    /** Files of it have changed on the disk. */
    changed(n: number, files: string[]) { all.get(n)?.running?.changed(files); },
    stop() { clearInterval(timer); for (const n of [...all.keys()]) end(n); },
  };
}
