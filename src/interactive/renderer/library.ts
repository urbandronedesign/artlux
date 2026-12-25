// What the app gives to the Library of building blocks (ix-canvas, library-host.ts). The folders belong to main (main/libraries.ts); here are only ids, and the views as they came last.
import type { BlocksSide } from '@artlux/ix-canvas';
import type { LibraryView } from '@artlux/ix-contracts';
import { TRY_FILES } from '../preload/bridge.ts';
import type { LibraryDone } from '../preload/bridge.ts';
import { playAlone } from './help.tsx';

let views: readonly LibraryView[] = [], trial = TRY_FILES, heard = false;
const fns = new Set<() => void>(), bridge = () => window.ix.library;
const take = (v: LibraryView[]) => { views = v; for (const f of [...fns]) f(); };
/** Watched only while somebody looks: a panel listens, and the window is seen. */
let on = false;
const look = () => { const now = fns.size > 0 && !document.hidden; if (now === on) return; on = now; void bridge().look(on).then(v => { if (on && !same(v)) take(v); }).catch(e => console.warn('[library]', e)); };
/** What came by `onViews` a moment before is the same. */
const same = (v: LibraryView[]) => v.length === views.length && JSON.stringify(v) === JSON.stringify(views);
/** The answer and the views take different ways: whoever hears the answer finds the views as they are after it. */
const then = async (p: Promise<LibraryDone>): Promise<LibraryDone> => { const r = await p.catch((e): LibraryDone => ({ ok: false, why: String(e instanceof Error ? e.message : e) })); if (r.ok) { const v = await bridge().look(on).catch(() => views as LibraryView[]); if (!same(v)) take(v); } return r; };

export const blocks: BlocksSide = {
  get views() { return views; },
  onChange(f) {
    if (!heard) { heard = true; bridge().onViews(take); document.addEventListener('visibilitychange', look); }
    fns.add(f); look();
    // A panel that is drawn again lets go and takes hold in one turn.
    return () => { fns.delete(f); queueMicrotask(look); };
  },
  old: (library, block, version) => bridge().old(library, block, version),
  keep: (library, block, was) => then(bridge().keep(library, block, was)),
  remove: (library, block) => then(bridge().remove(library, block)),
  back: (library, block, version) => then(bridge().back(library, block, version)),
  chooseTeam: () => then(bridge().chooseTeam()),
  forgetTeam: () => bridge().forgetTeam(),
  openFolder: (library, block) => bridge().folder(library, block),
  play(project, { library, block }) {
    const n = ++trial;
    bridge().trying(n, library, block);
    const r = playAlone(project, n);
    // `problems` is asked each time, so it is no copy.
    return { live: r.live, puck: r.puck, outputs: r.outputs, get problems() { return r.problems; }, hand: h => r.hand(h), stop() { r.stop(); bridge().tried(n); } };
  },
};
