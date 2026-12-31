// The one project that is open, as the main process sees it: where it is, and what its files were when last read or written.
import { stat } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { FORMAT } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { openProject, saveProject, takenIn } from '@artlux/ix-project';
import { renameContent } from '@artlux/ix-content/uses';
import type { Kept, Lost, No, OpenedOrNot, Saved, SaveRequest } from '../preload/bridge.ts';
import { hasProject, newFolder, readFolder, why, writeFolder } from './files.ts';
import type { Files } from './files.ts';
import { find } from './keep.ts';
import { oldLines, takeLines } from './lines.ts';
import { withLines } from '../preload/lines.ts';
import type { Left, openDropped, openRecovery, openState } from './keep.ts';

export const UNTITLED = 'Untitled';
/** The two rooms one begins with. Never without a screen: the canvas cannot make an output by itself, and without one *Screen* has nothing to show on. The one with a table is what it always was: tests and people's copies compare it. */
const screen = (name: string) => ({ kind: 'screen' as const, name, width: 1920, height: 1080 });
const empty = (table: boolean): Project => ({ format: FORMAT, name: UNTITLED, root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: FORMAT, outputs: table
  ? { table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 }, wall: screen('Wall'), side: screen('SideScreen') }
  : { screen1: screen('Screen 1'), screen2: screen('Screen 2') } } });

/** Who plays the room must know which project it is. `again`: the one that was open when the window died. */
export interface Rooms { opened(session: number, path: string | null, again: boolean, /** As it is saved. */ name: string): void; moved(path: string, name: string): void }
/** Of the file, and not of the work on it that is not saved. */
const nameOf = (files: Files): string => { try { return String((JSON.parse(files['project.json'] ?? '{}') as { name?: unknown }).name ?? ''); } catch { return ''; } };
type Keeper = Awaited<ReturnType<typeof openState>>;
export function createProjects(keeper: Keeper, recovery: ReturnType<typeof openRecovery>, dropped: ReturnType<typeof openDropped>, rooms: Rooms, /** Why no other project may take its place now, or null. Asked again after each wait: a show can begin at any moment, from a phone or by an hour. */ shut: () => string | null = () => null) {
  let /** It never had a folder, and what was not saved came back: once it is saved, the copy has done its work. */ back = false, session = 0, path: string | null = null, base: Files = {}, /** What the recovery holds now. */ unsaved: Project | null = null;
  /** Said once, when the project is shown: the card of a crash reads the folder before that. */
  const healed = new Set<string>(), strange = new Map<string, string[]>();
  const opened = (project: Project, saved: Project, visit: string | null, gone = false): OpenedOrNot => ({ ok: true, opened: { session, path, project, saved, gone, healed: path !== null && healed.delete(path), strange: (path !== null && strange.get(path)) || [], visit, view: path === null ? null : find(keeper.state.views, path) ?? null, table: path === null ? null : find(keeper.state.tables, path) ?? null, printed: keeper.state.printed } });
  const take = (p: string | null, files: Files, again = false) => { session++; back = false; unsaved = null; path = p; base = files; rooms.opened(session, p, again, nameOf(files)); };

  const read = async (folder: string): Promise<{ ok: true; at: string; files: Files; project: Project } | No> => {
    const at = resolve(folder), no = (reason: string): No => ({ ok: false, reason: `"${basename(at)}" cannot be opened: ${reason}` });
    let files: Files;
    // Dragged onto the app, or chosen by hand.
    if (await stat(at).then(s => s.isFile(), () => false)) return no('this is a file, not a project folder');
    try { strange.delete(at); files = await readFolder(at, () => healed.add(at), l => strange.set(at, l)); } catch (e) { return no(why(e)); }
    if (!('project.json' in files)) return no('there is no project.json in this folder, so it is not a project');
    const r = openProject(files);
    if (!r.ok) return no(r.reason);
    // Only what the project holds is ours: the rest is said, and no save ever removes it.
    const own = takenIn(files, r.project); if (own.left.length) strange.set(at, [...strange.get(at) ?? [], ...own.left].sort());
    return { ok: true, at, files: own.files, project: r.project };
  };
  /** What a crash left. A document that no longer opens is as good as damaged. */
  const left = async (): Promise<{ left: Left; document: Project | null; was: Project | null } | null> => {
    const l = await recovery.read(), doc = l?.document && openProject(l.document), was = l?.base && openProject(l.base);
    if (!l) return null;
    if (doc && !doc.ok) l.damaged ??= await recovery.keepCopy(l.at);
    return { left: l, document: doc && doc.ok ? doc.project : null, was: was && was.ok ? was.project : null };
  };

  /** The stick was pulled, or somebody removed the folder. */
  const gone = async () => path !== null && !(await stat(path).then(s => s.isDirectory(), () => false));

  return {
    /** Before a place is asked for: an author chooses it once. */
    gone,
    async start(what: 'new' | 'bare' | 'example'): Promise<OpenedOrNot> {
      const not = shut(); if (not !== null) return { ok: false, reason: not };
      const project = what === 'example' ? autumn() : empty(what === 'new');
      take(null, saveProject(project));
      recovery.begin(null, base);
      return opened(project, project, null);
    },
    async open(folder: string): Promise<OpenedOrNot> {
      const r = await read(folder);
      if (!r.ok) return r;
      const not = shut(); if (not !== null) return { ok: false, reason: not };
      take(r.at, r.files);
      recovery.begin(r.at, r.files);
      keeper.remember(r.at, r.project.name);
      return opened(r.project, r.project, null);
    },
    /** `to`: a new folder, for *Save As*. The project then takes the name of its folder: the author chose it there. */
    async save(q: SaveRequest, to: string | null): Promise<Saved> {
      const no = (reason: string): Saved => ({ ok: false, reason: `This cannot be saved: ${reason}` });
      if (q.session !== session) return no('another project is open now');
      const target = to === null ? path : resolve(to);
      if (target === null) return no('it has no folder yet');
      const not = shut(); if (not !== null) return { ok: false, reason: not };
      let project = to === null ? q.project : { ...q.project, name: basename(target) };
      const old = oldLines(keeper.state.lines, path);
      try {
        // An older project gets its calibration files here, and not when it is opened: that would make it unsaved, or write into a folder nobody has asked to change.
        // A disk that is too full for them must not hold up the save.
        const bring = () => takeLines(target, project, old).catch(e => { console.error('[calibration]', e); return null; });
        let lines = to === null ? await bring() : null;
        if (lines) project = withLines(project, lines);
        let files = saveProject(project);
        const again = openProject(files);
        // Never put on the disk what the next start would refuse.
        if (!again.ok) return no(again.reason);
        // For a power cut in the middle of the files below. Not waited for: the disk of the recovery must never hold up a save.
        recovery.document(files);
        if (to === null) {
          let r;
          try { r = await writeFolder(target, files, base, q.force); } catch (e) { recovery.base(base); throw e; }
          if (r.changed.length) return { ok: false, reason: 'changed', changed: r.changed };
        } else {
          await newFolder(target, files, q.without && await gone() ? null : path);
          // Into the new folder only: the old project stays as it was. Without the document that names them it is whole too, with the old sign.
          if ((lines = await bring())) {
            const next = saveProject(withLines(project, lines));
            try { const r = await writeFolder(target, next, files, true); if (r.changed.length) throw new Error(r.changed.join(', ')); files = next; } catch (e) { console.error('[calibration]', e); lines = null; }
          }
        }
        await dropped.clear(target);
        if (path === null && back) await dropped.clear(null);
        path = target; base = files; unsaved = null; rooms.moved(path, nameOf(files));
        recovery.saved(path, base);
        keeper.remember(path, project.name);
        return { ok: true, path, name: project.name, ...lines && { lines } };
      } catch (e) { return no(why(e)); }
    },
    /**
     * A file in `assets` has another name now. The project on the disk gets it at once, and nothing else of the unsaved work goes there: whoever closes without saving
     * must not find a project that names a file which is gone. The copies kept for *Bring back* and for a crash get it too. When this fails, the caller gives the file its old name.
     */
    async renamed(n: number, from: string, to: string): Promise<{ ok: true } | No> {
      const no = (reason: string): No => ({ ok: false, reason: `The name was not changed: ${reason}.` }), was = n === session && path !== null ? openProject(base) : null;
      if (path === null || !was) return no('another project is open now');
      if (!was.ok) return no(was.reason);
      try {
        const files = again(was.project);
        if (files) {
          const { changed } = await writeFolder(path, files, base, false);
          if (changed.length) return no(`another program has changed ${changed.join(', ')}. Save first`);
          base = files; recovery.base(base);
        }
      } catch (e) { recovery.base(base); return no(why(e)); }
      const old = await dropped.read(path), o = old && openProject(old), kept = o?.ok ? again(o.project) : null;
      if (kept) await dropped.put(path, kept).catch(e => console.error('[keep]', e));
      if (unsaved) { unsaved = renameContent(unsaved, from, to); recovery.document(saveProject(unsaved)); }
      return { ok: true };
      /** null: it does not name this file. */
      function again(p: Project): Files | null { const r = renameContent(p, from, to); return r === p ? null : saveProject(r); }
    },
    /** *Do not save*: it is kept before it goes. */
    async drop(n: number, project: Project): Promise<{ ok: true } | No> {
      if (n !== session) return { ok: true };
      try { await dropped.put(path, saveProject(project)); return { ok: true }; } catch (e) { return { ok: false, reason: why(e) }; }
    },
    canBringBack: () => session > 0 && dropped.has(path),
    async bringBack(n: number): Promise<{ ok: true; project: Project } | No> {
      const files = n === session ? await dropped.read(path) : null, r = files && openProject(files);
      if (!r) return { ok: false, reason: 'What was not saved cannot be read.' };
      if (r.ok) back = true;
      return r.ok ? { ok: true, project: r.project } : { ok: false, reason: `What was not saved cannot be opened: ${r.reason}` };
    },
    /** The same for what a crash left and nobody wants. */
    async discard() { const l = await recovery.read(); if (l?.document) await dropped.put(l.path, l.document).catch(e => console.error('[keep]', e)); },
    keep(k: Kept) {
      if (k.session !== session) return;
      if (k.visit !== undefined) recovery.visit(k.visit);
      if (k.project === undefined) return;
      unsaved = k.project;
      try { recovery.document(k.project && saveProject(k.project)); } catch (e) { recovery.tell(why(e)); }
    },
    table(n: number, table: unknown) { if (n === session) keeper.table(path, table); },
    view(n: number, view: unknown) { if (n === session && path !== null) keeper.view(path, view); },

    async lost(auto: boolean): Promise<Lost | null> {
      const l = await left();
      if (!l) return null;
      const { path, at, damaged } = l.left;
      // A project that was never saved nor changed: nothing is lost.
      if (!l.document && !damaged && path === null) return null;
      const find = l.document ? 'changes' : path === null ? null : (await read(path)).ok ? 'folder' : l.was ? 'copy' : null;
      return { name: (l.document ?? l.was)?.name ?? (path === null ? 'A project' : basename(path)), path, at, find, damaged, auto: auto && !damaged };
    },
    async recover(auto: boolean): Promise<OpenedOrNot> {
      const l = await left();
      if (!l) return { ok: false, reason: 'There is nothing to recover.' };
      const { left: r, document, was } = l;
      let not = shut(); if (not !== null) return { ok: false, reason: not };
      // The copy may come from an older version, which kept what it had not taken in.
      const base = was && r.base ? takenIn(r.base, was).files : { ...r.base };
      if (document) {
        take(r.path, base, true);
        recovery.resume(r);
        if (path !== null) keeper.remember(path, document.name);
        return opened(document, was ?? empty(Object.values(document.room.outputs).some(o => o.kind === 'table')), r.visit, path !== null && !(await hasProject(path)));
      }
      // Nothing unsaved: the folder is right, and not what we knew of it. Somebody may have worked on it since.
      const now: Awaited<ReturnType<typeof read>> = r.path === null ? { ok: false, reason: 'There is nothing to recover.' } : await read(r.path);
      if ((not = shut()) !== null) return { ok: false, reason: not };
      if (now.ok) {
        take(now.at, now.files, true);
        recovery.resume(r); recovery.saved(now.at, now.files);
        keeper.remember(now.at, now.project.name);
        return opened(now.project, now.project, r.visit);
      }
      // The folder is gone, such as a stick that was pulled: our copy of it is all there is.
      if (!was) return now;
      take(r.path, base, true);
      recovery.resume(r);
      return opened(was, was, r.visit, true);
    },
  };
}
