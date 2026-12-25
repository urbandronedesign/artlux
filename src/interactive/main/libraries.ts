// The libraries of building blocks (plans/artlux-interactive/building-blocks.md §5): ArtLux comes with the app and is only read, Mine is on this PC, Team is a folder that the author chooses.
// The window knows ids only. Where a library is, and in which folder a block lies, stays here and in the process that reads them (library.worker.ts).
import { randomUUID } from 'node:crypto';
import { lstat } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { utilityProcess } from 'electron';
import type { UtilityProcess } from 'electron';
import { fold } from './os.ts';
import type { LibraryBlock, LibraryView } from '@artlux/ix-contracts';
import type { LibraryDone } from '../preload/bridge.ts';
import type { LibraryAsk, LibrarySay, Listed, Source } from './library.worker.ts';

export interface Team { path: string; /** As it was called when it could be read. */ id: string; name: string }
type Looked = { id: string | null; name: string; away: string | null };
/** A write waits up to 20 s for another writer. */
const EACH_MS = 3000, /** While a slow folder is still read: the panel fills up. */ SOON_MS = 500, LATE_MS = 60_000, NO = 'The libraries cannot be read now. Try again in a moment.';
const same = (a: string, b: string) => fold(resolve(a)) === fold(resolve(b)), there = (p: string) => lstat(p).then(() => true, () => false);

export function createLibraries(o: { artlux: string; mine: string; team: { get(): Team | null; set(t: Team | null): void }; tell: (views: LibraryView[]) => void; /** Asks for the folder; null: the author gave up. */ choose: () => Promise<string | null>; /** There is no library in this folder yet: make one? */ make: (name: string) => Promise<boolean> }) {
  let p: UtilityProcess | null = null, n = 0, stopped = false, looking = false, timer: ReturnType<typeof setTimeout> | undefined, views: LibraryView[] = [], looks = new Map<string, string>(), folders = new Map<string, string>(), mineIs: Promise<unknown> | null = null;
  const asked = new Map<number, { ok: (is: unknown) => void; no: (e: Error) => void; late: ReturnType<typeof setTimeout> }>();
  const ask = <T>(q: LibraryAsk): Promise<T> => new Promise((ok, no) => {
    if (stopped) { no(new Error(NO)); return; }
    if (!p) {
      const me = p = utilityProcess.fork(join(__dirname, 'library.js'), [], { serviceName: 'ArtLux Interactive libraries', stdio: 'inherit', /* 4 by default: a slow folder of the team would hold up Mine. */ env: { ...process.env, UV_THREADPOOL_SIZE: '16' } });
      me.on('message', (m: LibrarySay) => { const a = asked.get(m.n); if (!a) return; asked.delete(m.n); clearTimeout(a.late); if ('wrong' in m) a.no(new Error(m.wrong)); else a.ok(m.is); });
      me.on('exit', code => { if (p !== me) return; p = null; if (!stopped) console.error(`[library] its process ended: ${code}`); for (const a of asked.values()) { clearTimeout(a.late); a.no(new Error(NO)); } asked.clear(); });
    }
    const k = ++n;
    asked.set(k, { ok: ok as (is: unknown) => void, no, late: setTimeout(() => { console.error('[library] its process does not answer'); p?.kill(); }, LATE_MS) });
    p.postMessage({ n: k, ...q });
  });
  const sources = (): Source[] => { const t = o.team.get(); return [{ kind: 'artlux', dir: o.artlux }, { kind: 'mine', dir: o.mine }, ...(t ? [{ kind: 'team' as const, dir: t.path, last: { id: t.id, name: t.name } }] : [])]; };
  const take = (l: Listed | null) => {
    if (!l) return;
    views = l.views; looks = new Map(l.looks); folders = new Map(l.folders);
    const t = o.team.get(), v = views.find(x => x.kind === 'team');
    if (t && v && v.away === undefined && (v.id !== t.id || v.name !== t.name)) o.team.set({ ...t, id: v.id, name: v.name });
    o.tell(views);
  };
  const list = async () => {
    // The first time there is none of one's own yet. When it cannot be made, the disk says why when it is read.
    mineIs ??= there(join(o.mine, 'library.json')).then(is => (is ? null : ask({ do: 'make', dir: o.mine, id: `mine-${randomUUID()}`, name: 'Mine' }))).catch(e => { console.error('[library]', e); mineIs = null; });
    await mineIs; take(await ask<Listed | null>({ do: 'list', sources: sources() }));
  };
  const quietly = () => list().catch(e => console.error('[library]', e));
  const watch = () => { clearTimeout(timer); if (looking && !stopped) timer = setTimeout(() => { void quietly().finally(watch); }, views.some(v => v.reading) ? SOON_MS : EACH_MS); };
  const sorry = (e: unknown): { ok: false; why: string } => ({ ok: false, why: e instanceof Error ? e.message : NO });
  const write = async (q: LibraryAsk): Promise<LibraryDone> => { try { const { now, ...r } = await ask<LibraryDone & { now?: Listed }>(q); take(now ?? null); return r; } catch (e) { return sorry(e); } };
  return {
    /** Somebody looks, or nobody any more. */
    async look(on: boolean): Promise<LibraryView[]> { looking = on; clearTimeout(timer); if (on) { await quietly(); watch(); } return views; },
    keep: (library: string, block: LibraryBlock, was: number | null) => write({ do: 'keep', library, block, was }),
    remove: (library: string, block: string) => write({ do: 'remove', library, block }),
    back: (library: string, block: string, version: number) => write({ do: 'back', library, block, version }),
    old: (library: string, block: string, version: number) => ask<{ ok: true; block: LibraryBlock } | { ok: false; why: string }>({ do: 'old', library, block, version }).catch(sorry),
    async chooseTeam(): Promise<LibraryDone> {
      const dir = await o.choose(), no = (why: string) => ({ ok: false as const, why });
      if (dir === null) return no('');
      if (same(dir, o.mine) || same(dir, o.artlux)) return no('This is a library of the app itself. Choose a folder that the others can reach too.');
      try {
        let l = await ask<Looked>({ do: 'try', dir });
        if (l.id === null) {
          // Damaged, or of a newer version: that is no reason to write another one over it.
          if (await there(join(dir, 'library.json')) || !await there(dir)) return no(l.away ?? NO);
          if (!await o.make(basename(dir) || dir)) return no('');
          await ask({ do: 'make', dir, id: `team-${randomUUID()}`, name: basename(dir) || 'Team' });
          l = await ask<Looked>({ do: 'try', dir });
          if (l.id === null) return no(l.away ?? NO);
        }
        // Two with one id: nobody could say from which one a block was taken.
        if (views.some(v => v.kind !== 'team' && v.id === l.id)) return no('This folder is a copy of a library that is here already.');
        o.team.set({ path: dir, id: l.id, name: l.name }); await list(); return { ok: true };
      } catch (e) { return sorry(e); }
    },
    async forgetTeam() { o.team.set(null); await quietly(); },
    /** Of a library, or of one block in it. */
    folder: (library: string, block?: string): string | null => (block !== undefined ? folders.get(`${library} ${block}`) ?? null : sources().find(s => s.kind === views.find(v => v.id === library)?.kind)?.dir ?? null),
    /** `<kind>/<folder>`: the moving picture of a block. No other file of a library ever has an address. */
    async picture(key: string): Promise<string> { const f = looks.get(key); if (f === undefined || !/^\.(webp|png)$/.test(extname(f)) || !(await lstat(f)).isFile()) throw new Error('there is none'); return f; },
    stop() { stopped = true; clearTimeout(timer); p?.kill(); p = null; for (const a of asked.values()) clearTimeout(a.late); asked.clear(); },
  };
}
