// The window: which project is open, its history, whether it is saved, and the questions before anything is lost.
import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { libraryPins } from '@artlux/ix-contracts';
import type { ContentSide, Done, Problem, Project, Id } from '@artlux/ix-contracts';
import { renameContent } from '@artlux/ix-content/uses';
import { applyEdits, checkProject, createHistory, did, redo, undo } from '@artlux/ix-project';
import type { History } from '@artlux/ix-project';
import { Canvas, createLive, flushCode, ShowAlone, ShowComes, TakeChip, TryKeys } from '@artlux/ix-canvas';
import type { LampLibrary, Live, OutputsSide, PuckSide, ShowSide, View } from '@artlux/ix-canvas';
import type { ShowAsk } from '@artlux/ix-show';
import type { ShowDone, ShowSays, StageNow } from '../preload/stage.ts';
import { createStageRuns } from './stage.ts';
import type { Boot, Command, Opened, OpenedOrNot, OutputAct, OutputsNow, SaveRequest } from '../preload/bridge.ts';
import { AssistantButton, AssistantLine, ScheduleLine, useAssistant } from './assistant.tsx';
import { ChatButton, ChatPanel, useChat } from './chat.tsx';
import type { Chat } from './chat.tsx';
import type { Assistant } from './assistant.tsx';
import { About } from './about.tsx';
import { LostCard, Start, Starting } from './start.tsx';
import { CODER, withDrafts } from './coder.ts';
import { hasTable, startsFor } from './starts.ts';
import { TEMPLATES } from '@artlux/ix-help';
import type { Template } from '@artlux/ix-help';
import { isKept } from '@artlux/ix-puck';
import type { Kept } from '@artlux/ix-puck';
import { devices, roomLive, sound } from './av.ts';
import { sensorSide } from './hears.ts';
import { talkSide } from './talk.ts';
import { feeds } from './feeds.ts';
import { contentSide, fitFile } from './content.ts';
import { createKnown } from './known.ts';
import { aged, copied, filesOf, filesSide, urlOf, whyOf } from './files.ts';
import { Glass } from './glass.tsx';
import { help, playAlone, ticked } from './help.tsx';
import { blocks } from './library.ts';
import { MapSide } from './map.tsx';
import { withLines } from '../preload/lines.ts';
import { createPictures, Preview, Reads } from './preview.tsx';
import type { Pictures } from './preview.tsx';
import { createLooks } from './looks.ts';
import { pieceKeys } from './keys.ts';
import { run } from './visit.ts';
import type { Running } from './visit.ts';
import { doorOf } from './door.ts';

export interface Doc { session: number; path: string | null; h: History; saved: Project; running: Running; live: Live; /** How it is looked at. One box for the whole time, so a late note never lands in an old copy. */ look: { view: Partial<View> | undefined }; /** What the recovery holds: a project, or nothing unsaved. */ kept: Project | null; /** The page of the table, under the pucks and the fingers. */ picture: (scale: number) => ReactNode; /** For the live pictures of the screens and strips. */ pictures: Pictures; looks: ReturnType<typeof createLooks>; /** For the pages of the pucks that the app draws itself. */ url: (file: string) => string | null; /** To choose from, and to bring more. */ files: ReturnType<typeof filesSide>; /** The Content page. */ content: ContentSide }
/** Who shows the files of the project, when they change on the disk. */
const onFiles = new Set<(files: string[]) => void>();
/** It waits, and its visit stands still. */
const quiet = (x: Doc & { visit?: string }) => { x.visit = x.running.save(); x.running.stop(); x.looks.stop(); x.pictures.stop(); x.files.stop(); };
interface Question { title: string; text: ReactNode; /** Enter does the first and Escape the last. `careful`: Enter does the last too, because the first cannot be taken back. */ buttons: string[]; careful: boolean; answer: (button: number) => void }
/** Work on the files of the project: never while it is saved or another one opens. */
interface Turn { turn: () => Promise<void> }
const dirty = (d: Doc) => d.h.now !== d.saved;
/** After *Save As* the project has another name, also in every step one can go back to. */
const renamed = (h: History, name: string): History => { const f = (p: Project) => ({ ...p, name }); return { ...h, past: h.past.map(f), now: f(h.now), future: h.future.map(f) }; };
const ANYWAY = 'Save anyway';
/** A field gives its text when it is left. A command must not go past what the author has just typed. */
const takeText = () => { flushCode(); if (document.activeElement?.matches('input,textarea')) (document.activeElement as HTMLElement).blur(); };
/** A save took a field away that cannot be opened again (a name in the list of a puck page, on its face, of a track): they may still be correcting a letter. Until the next click or Escape, Delete and Backspace delete nothing. */
const holdDelete = (e: Event) => {
  if (e instanceof KeyboardEvent && e.key !== 'Escape') { if ((e.key === 'Delete' || e.key === 'Backspace') && !(e.target as Element).matches('input,textarea,[contenteditable="true"]')) { e.preventDefault(); e.stopPropagation(); } return; }
  removeEventListener('keydown', holdDelete, true); removeEventListener('pointerdown', holdDelete, true);
};
/** A save takes the text too, and they write on. Without the field the canvas would take the next Backspace for the chosen node. A Note and a number close when they are left: they are opened again. */
const takeAndGoOn = () => {
  const e = document.activeElement, field = e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement ? e : null, note = field?.closest('.note'), box = field?.parentElement, at = field && box ? [...box.children].indexOf(field) : -1, from = field?.selectionStart ?? null, to = field?.selectionEnd ?? null;
  takeText();
  // After React has drawn what the field gave.
  if (field) queueMicrotask(() => {
    // What stands in its place now: the Note, the number, or the same field made anew.
    const next = field.isConnected ? field : note ?? (box?.isConnected ? box.children[at] : null);
    if (document.activeElement === document.body && next instanceof HTMLElement && next.matches('input,textarea,.note,.num')) {
      next.focus({ preventScroll: true });
      if (next.matches('.note,.num')) next.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    }
    // React draws what the double click opens a moment later.
    queueMicrotask(() => {
      const now = document.activeElement;
      if ((now instanceof HTMLInputElement || now instanceof HTMLTextAreaElement) && (note ?? box)?.contains(now)) { if (from !== null) now.setSelectionRange(from, to); }
      else if (!field.isConnected) { addEventListener('keydown', holdDelete, true); addEventListener('pointerdown', holdDelete, true); }
    });
  });
};
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** What was kept on this PC may be of another version, or damaged: a place without a number would show an empty canvas. */
function kept(v: unknown, table: boolean): Partial<View> | undefined {
  // The first look: the table beside the nodes, and in a room without one the outputs. Also for what was kept before it had a place in the canvas.
  const first: Partial<View> = { dock: 'right', lastDock: 'right', docked: table ? 'table' : 'outputs', dockSize: { bottom: 240, side: 460 } };
  if (!isObj(v)) return first;
  const { cams, panes, ...rest } = v as Partial<View>, good = isObj(cams) ? Object.fromEntries(Object.entries(cams).filter(([, c]) => isObj(c) && [c.x, c.y, c.z].every(Number.isFinite) && (c.z as number) > 0.1)) : {};
  return { ...rest, ...(!('design' in v) && first), ...(Array.isArray(panes) && panes.length > 0 && panes.every(isObj) && { panes }), cams: good as NonNullable<View['cams']> };
}
/** A number of the map editor that holds nothing half written leaves *Undo* to the project. */
const MAC = navigator.platform.startsWith('Mac'), /** Of a command: Ctrl, and Cmd on a Mac. */ mod = (e: KeyboardEvent) => (MAC ? e.metaKey : e.ctrlKey);
const typing = () => !!document.activeElement?.matches('input:not([data-undo=document]),textarea');

export function App() {
  const [stuck, setStuck] = useState<string | null>(null), [boot, setBoot] = useState<Boot | null>(null), [question, setQuestion] = useState<Question | null>(null), [about, setAbout] = useState<string | null>(null), [note, setNote] = useState(''), [trouble, setTrouble] = useState<string | null>(null), [outputs, setOutputs] = useState<OutputsNow | null>(null);
  // Read by commands that run for a while: they must see the project as it is when they go on, not as it was drawn.
  const doc = useRef<Doc | null>(null), [, draw] = useReducer((n: number) => n + 1, 0), d = doc.current;
  /** Without an engine nobody needs the images: 60 in a second would be carried for nothing. */
  const wanted = useRef(false);
  /** A show plays: what the author had open waits here, with its history. Its visit goes on until the first project of the show is there. */
  const parked = useRef<(Doc & { visit?: string }) | null>(null), [stage, setStage] = useState<StageNow | null>(null), onAir = useRef<StageNow | null>(null), /** Opened just when a show began. */ later = useRef<{ o: Opened; more: Partial<View> | undefined } | null>(null), [shows, setShows] = useState<ShowSays | null>(null), showNow = useRef<ShowSays | null>(null), [showPage, setShowPage] = useState(false);
  const runs = useMemo(() => createStageRuns({ wanted: () => wanted.current, now: () => showNow.current?.now ?? null }), []);
  // Of the document that waits as well: a save may have been on its way when the show began.
  const change = useCallback((c: Partial<Doc>) => { const box = doc.current ? doc : parked; if (box.current) { box.current = { ...box.current, ...c }; draw(); } }, []);
  const put = useCallback((h: History) => { const x = doc.current; if (!x || h === x.h) return; if (h.now !== x.h.now) x.running.change(h.now); change({ h }); }, [change]);

  /** Made below, and it needs what is made here. */
  const inLine = useRef<(c: Turn) => void>(() => {});
  const act = useMemo(() => {
    let open: Question | null = null;
    const ask = (title: string, text: ReactNode, ...buttons: string[]) => new Promise<number>(res => { const q: Question = { title, text, buttons, careful: buttons[0] === ANYWAY, answer: b => { if (open === q) { open = null; setQuestion(null); } res(b); } }; open = q; setQuestion(q); });
    /** A show has begun, perhaps from a phone: nobody may answer a question about a project that has lost its place. Its last button is always the one that does nothing. */
    const cancel = () => { const q = open; if (!q) return; q.answer(q.buttons.length - 1); if (q.buttons.length > 1) void ask('A show has started', 'The question that was open here is closed, and nothing was done. What you had open comes back when the show stops.', 'OK'); };
    const show = (o: Opened, more?: Partial<View>) => {
      doc.current?.running.stop(); doc.current?.looks.stop(); doc.current?.pictures.stop(); doc.current?.files.stop();
      const url = urlOf(o.session);
      const live = createLive(), { running, lost } = run(o.project, live, o.visit, o, { door: doorOf(0), who: 'piece', session: o.session, room: r => window.ix.room(o.session, r), frame: f => { if (wanted.current) window.ix.frame(o.session, f); } }, filesOf(o.session)), fresh = createHistory(o.saved), unsaved = o.saved !== o.project && JSON.stringify(o.saved) !== JSON.stringify(o.project);
      const view = { ...kept(o.view, hasTable(o.project)), ...more }, onChange = (f: (files: string[]) => void) => { onFiles.add(f); return () => { onFiles.delete(f); }; };
      onFiles.clear();
      const pictures = createPictures(url, whyOf(o.session), running.studio.look), files = filesSide(o.session, { onChange }), content = contentSide(o.session, files.thumbs, { onChange, renamed: (from, to) => renamedFile(from, to), fresh: f => { files.thumbs.changed([f]); pictures.changed([f]); }, hold: f => { files.thumbs.changed(f); return pictures.hold(f); },
        turn: <T extends object>(f: () => Promise<Done<T>>) => new Promise<Done<T>>(res => inLine.current({ turn: async () => { try { res(doc.current?.session === o.session ? await f() : { ok: false, reason: 'Another project is open now.' }); } catch (e) { res({ ok: false, reason: String(e instanceof Error ? e.message : e) }); } } })) });
      // Recovered changes are one step to undo: back to what is on the disk.
      doc.current = { session: o.session, path: o.path, h: unsaved ? did(fresh, o.project) : fresh, saved: o.gone ? { ...o.saved } : o.saved, running, live, look: { view }, kept: unsaved ? o.project : null, picture: scale => <Glass running={running} scale={scale} />, url, pictures, looks: createLooks(running, pictures), files, content };
      const odd = o.strange.length > 1 ? `${o.strange.length} files, such as ${o.strange[0]}, have names` : `${o.strange[0]} has a name`;
      setNote(o.healed ? 'A save was cut off. It is finished now.' : o.strange.length ? `${odd} that cannot be used here. Not used, and not changed.` : lost ? 'The visit could not go on: a new one has begun.' : '');
      // Nobody waits for it. A list comes again for each change on the disk, and when more films are read.
      let asks = false, again = false; const ask1 = createKnown(o.session);
      const lengths = async () => { again = true; if (asks) return; asks = true; while (again && doc.current?.running === running) { again = false; await ask1().then(k => running.known(k)).catch(e => console.warn('[content]', e)); } asks = false; };
      onFiles.add(() => void lengths()); void lengths();
      let due: ReturnType<typeof setTimeout> | undefined;
      running.sim.subscribe(() => { due ??= setTimeout(() => { due = undefined; if (doc.current?.running === running) noteTable(); }, 400); });
      draw();
    };
    const opened = async (r: OpenedOrNot, more?: Partial<View>) => {
      // It has taken the place of the other one, and only then the show began: it waits like one that was open.
      if (r.ok && onAir.current) { const x = parked.current; if (x && x.visit === undefined) quiet(x); parked.current = null; later.current = { o: r.opened, more }; return false; }
      if (r.ok) { show(r.opened, more); return true; } if (r.reason) await ask('Not opened', r.reason, 'OK'); return false; };
    /** False: not saved, and the reason was said. */
    const save = async (as: boolean): Promise<boolean> => {
      const x = doc.current;
      if (!x) return true;
      const sent = x.h.now, q: SaveRequest = { session: x.session, project: sent, as: as || x.path === null, force: false, without: false };
      setNote('');
      let r = await window.ix.save(q);
      for (; !r.ok && (r.changed || (r.gone && !q.without)); r = await window.ix.save(q)) {
        if (!r.changed) {
          if (await ask(`The folder of "${sent.name}" is not there any more`, 'Its films and pictures cannot be copied. Save without them?', 'Save without them', 'Cancel') !== 0) return false;
          q.as = q.without = true;
          continue;
        }
        // A file that is new to us is not written over.
        const over = r.changed.filter(f => !f.endsWith(' (added)')), some = over.length ? over : r.changed, list = some.length > 4 ? [...some.slice(0, 4), `and ${some.length - 4} more`] : some;
        if (await ask('Changed by another program', <>{over.length ? 'These files are not as you opened them any more. If you save, what is in them now is lost.' : 'These files are new here. They stay, and are part of the project when you open it again.'}<br />{list.join(', ')}</>, ANYWAY, 'Cancel') !== 0) return false;
        q.force = true;
      }
      if (!r.ok) { if (r.reason) await ask('Not saved', r.reason, 'OK'); return false; }
      // Each step of undo as well, as with the name of a file: it is no step itself.
      const now = (doc.current ?? parked.current)!, { lines } = r, f = (p: Project) => (lines ? withLines(p, lines) : p), named = r.name === sent.name ? now.h : renamed(now.h, r.name), h = lines ? { ...named, past: named.past.map(f), now: f(named.now), future: named.future.map(f) } : named;
      // Somebody may have gone on working while the disk was busy: then there is still something unsaved.
      if (doc.current) put(h); else change({ h });
      change({ path: r.path, saved: now.h.now === sent ? h.now : f({ ...sent, name: r.name }), kept: null });
      noteView(); noteTable();
      return true;
    };
    /** Kept by folder, so a project that just got one tells how it is looked at. */
    const noteView = () => { const x = doc.current; if (x?.look.view) window.ix.view(x.session, x.look.view); };
    const noteTable = () => { const x = doc.current; if (x) window.ix.table(x.session, x.running.sim.save()); };
    const mayGo = async () => {
      const x = doc.current;
      if (!x || !dirty(x)) return true;
      const b = await ask(`Save the changes in "${x.h.now.name}"?`, x.path === null ? 'If not, you can bring them back from the File menu, in a new project.' : 'If not, you can bring them back from the File menu when this project is open.', 'Save', 'Do not save', 'Cancel');
      if (b !== 1) return b === 0 && save(false);
      const r = await window.ix.drop(x.session, x.h.now);
      return r.ok || (await ask('No copy can be kept', <>{r.reason}. Without saving, the changes are lost.</>, 'Go on without', 'Cancel')) === 0;
    };
    /** Everything the window holds gets the new name of a file, each step of undo too: it is no step itself, and none leads back to a file that is not there. The same project stays one object, or a saved one would look unsaved. */
    const renamedFile = (from: string, to: string) => {
      // Also in one that waits behind a show: the file has its new name all the same.
      const x = doc.current ?? parked.current;
      if (!x) return;
      const done = new Map<Project, Project>(), f = (p: Project) => { let r = done.get(p); if (!r) done.set(p, r = renameContent(p, from, to)); return r; };
      const h = { ...x.h, past: x.h.past.map(f), now: f(x.h.now), future: x.h.future.map(f) };
      x.running.rename(h.now, from, to);
      change({ h, saved: f(x.saved), kept: x.kept && f(x.kept) });
      if (parked.current?.visit !== undefined && !doc.current) parked.current.visit = x.running.save();
    };
    const back = async () => { const x = doc.current; if (!x) return; const r = await window.ix.back(x.session); if (!r.ok) { await ask('Not brought back', r.reason, 'OK'); return; } if (doc.current?.session !== x.session) return; put(did(doc.current!.h, x.path === null ? r.project : { ...r.project, name: doc.current!.h.now.name })); setNote('It is back. Undo takes it away again.'); };
    /** A new project with something in it: *Undo* leads back to the empty one. */
    const template = async (t: Template) => { /* It has nothing for the table: the nodes get the room, and the finished picture a window. */ if (!await opened(await window.ix.start('new'), { dock: null, folds: { [`root ${t.shows}`]: true }, viewers: [{ path: 'root', node: t.shows, trail: [], spot: t.spot }] })) return; const x = doc.current!, r = applyEdits(x.h.now, t.edits, libraryPins); if (r.ok) put(did(x.h, r.project)); else await ask('Not made', r.reason, 'OK'); };
    /** After a show: the same document with its history, and its visit goes on. */
    const unpark = (x: Doc & { visit?: string }) => { show({ session: x.session, path: x.path, project: x.h.now, saved: x.saved, gone: false, healed: false, strange: [], visit: x.visit ?? null, view: x.look.view, table: x.running.sim.save(), printed: null }); change({ h: x.h, saved: x.saved, kept: x.kept }); };
    return { ask, cancel, show, opened, template, save, mayGo, noteView, back, renamedFile, unpark };
  }, [change, put]);

  const assistant = useAssistant({ doc: () => { const x = doc.current; return x && { session: x.session, path: x.path, project: x.h.now, running: x.running }; }, takeText,
    accept: (session, from, p) => { const x = doc.current; if (!x || x.session !== session || x.h.now !== from) return false; put(did(x.h, p)); return true; },
    bring: (session, files, o) => copied(o, () => window.ix.bringGiven(session, files)), fit: (session, one, o) => fitFile(session, one.from, one.to, one, o) });

  const chat = useChat();

  // One command after the other: a second *Quit* while the first one asks must not ask twice.
  const command = useMemo(() => {
    const line: (Command | Turn | { template: Template })[] = [];
    let busy = false;
    const one = async (c: Command | Turn | { template: Template }) => {
      if (typeof c === 'object' && 'turn' in c) return c.turn();
      if (c === 'save' || c === 'saveAs') await act.save(c === 'saveAs');
      else if (c === 'back') await act.back();
      else if (await act.mayGo()) {
        // In a show nobody may be there to answer: what is not saved is offered at the next start.
        if (c === 'close') window.ix.leave(!!onAir.current && (parked.current === null || dirty(parked.current)));
        else if (c === 'new') {
          // One thing is asked, after the save of what is open: a room cannot be told from its empty project.
          const room = await act.ask('New project', 'Is there a touch table in the room?', 'With a table', 'Without a table', 'Cancel');
          if (room < 2) await act.opened(await window.ix.start(room ? 'bare' : 'new'));
        } else if (c === 'example') await act.opened(await window.ix.start(c));
        else if (c === 'open') await act.opened(await window.ix.open(null));
        else if (typeof c === 'object' && 'template' in c) await act.template(c.template);
        else if (typeof c === 'object' && 'open' in c) await act.opened(await window.ix.open(c.open));
      }
    };
    return async (c: Command | Turn | { template: Template }) => {
      if (c === 'close') window.ix.heard();
      else if (onAir.current && !(typeof c === 'object' && 'turn' in c)) { if (c !== 'undo' && c !== 'redo' && !(typeof c === 'object' && 'step' in c)) void act.ask('The show plays', 'Stop the show first. What you had open comes back then.', 'OK'); return; }
      if (typeof c === 'object' && 'step' in c) { takeText(); c = c.step; }
      if (c === 'undo' || c === 'redo') {
        // While a save is writing one goes on working, so a step counts too; behind a question it does not.
        // Over the help one does not see the piece: a step back there would be a surprise.
        // The page for code takes its own typing back first, and asks for ours when there is none left.
        const code = document.activeElement?.closest('.ixk') ? document.activeElement : null;
        if (code && !code.dispatchEvent(new KeyboardEvent('keydown', { ...c === 'undo' || MAC ? { key: 'z', code: 'KeyZ', keyCode: 90 } : { key: 'y', code: 'KeyY', keyCode: 89 }, ctrlKey: !MAC, metaKey: MAC, shiftKey: MAC && c === 'redo', bubbles: true, cancelable: true }))) return;
        if (typing()) document.execCommand(c); else if (document.querySelector('.helpbox')) return; else if ((!busy || ((line[0] === 'save' || (typeof line[0] === 'object' && 'turn' in line[0])) && !document.querySelector('dialog[open]'))) && doc.current) put((c === 'undo' ? undo : redo)(doc.current.h));
        return;
      }
      if (c === 'save' || c === 'saveAs') takeAndGoOn(); else takeText();
      act.noteView();
      // A save that runs has already taken its text: what was changed since needs another one.
      if (!(typeof c === 'object' && 'turn' in c) && line.some((x, i) => JSON.stringify(x) === JSON.stringify(c) && !(i === 0 && c === 'save'))) return;
      line.push(c);
      if (busy) return;
      busy = true;
      try { for (let x = line[0]; x !== undefined; line.shift(), x = line[0]) await one(x).catch(async e => { await act.ask('This does not work', String(e instanceof Error ? e.message : e), 'OK'); }); } finally { busy = false; }
    };
  }, [act, put]);

  inLine.current = c => void command(c);
  // What a crash left is answered first; until then only the end is possible.
  const blocked = useRef(true);
  /** Everything the recovery does not have yet. */
  const keep = useCallback((visit: boolean) => {
    const x = doc.current;
    if (!x) return;
    const project = dirty(x) ? x.h.now : null, news = project !== x.kept;
    if (news) doc.current = { ...x, kept: project };
    if (news || visit) window.ix.keep({ session: x.session, ...(news && { project }), ...(visit && { visit: x.running.save() }) });
  }, []);
  useEffect(() => { window.ix.onCommand(c => { if (typeof c === 'object' && 'about' in c) { setAbout(c.about); return; } if (c === 'last') { takeText(); keep(false); const x = doc.current; if (x) window.ix.keep({ session: x.session, project: x.kept, visit: x.running.save() }); return; } if (!blocked.current || c === 'close') void command(c); }); }, [command, keep]);
  useEffect(() => { window.ix.onTrouble(setTrouble); window.ix.onAssets(({ session, files, folders }) => { const x = doc.current; if (x?.session !== session) { runs.changed(session, [...files, ...folders]); return; } if (files.length + folders.length) x.running.changed([...files, ...folders]); /* Whoever shows a file asks for its address again, and gets another one. */ if (files.length) { aged(session, files); x.pictures.changed(files); change({ url: urlOf(session) }); } for (const f of [...onFiles]) f(files); }); window.ix.onOutputs(now => { wanted.current = now.wants; roomLive(now.live || onAir.current !== null); setOutputs(now); }); }, [runs]);
  const start = useRef<() => void>(() => {});
  const staged = useCallback(async (s: StageNow | null) => {
    const was = onAir.current;
    onAir.current = s;
    if (s && !was && doc.current) { takeText(); act.noteView(); keep(true); parked.current = doc.current; doc.current = null; }
    if (s && !was) act.cancel();
    const x = parked.current;
    // From here on its place on the screens belongs to the show.
    if (s && !s.before && x && x.visit === undefined) quiet(x);
    runs.set(s); setStage(s);
    if (s || !was) return;
    const l = later.current;
    if (l) { await window.ix.unpark(l.o.session); if (onAir.current) return; later.current = null; act.show(l.o, l.more); return; }
    if (!x) { setBoot(null); start.current(); return; }
    if (x.visit === undefined) quiet(x);
    await window.ix.unpark(x.session);
    if (onAir.current) return;
    parked.current = null; act.unpark(x);
  }, [act, keep, runs]);
  useEffect(() => { window.ix.onStage(s => void staged(s)); window.ix.onShow(s => { showNow.current = s; setShows(s); }); }, [staged]);
  /** The same functions for as long as the window lives: the undo of the list hangs on them. */
  const showDoes = useMemo(() => {
    const turn = <T,>(f: () => Promise<T>) => new Promise<T>((res, rej) => inLine.current({ turn: () => f().then(res, rej) })), gave = { ok: false as const, reason: '' };
    const only = (r: ShowDone) => (r.ok ? { ok: true as const } : r);
    return {
      ask: (a: ShowAsk) => (a.do !== 'start' || onAir.current ? window.ix.show({ do: 'ask', ask: a }).then(only) : turn(async () => {
        const x = doc.current;
        if (x && dirty(x)) {
          const b = await act.ask(`Save the changes in "${x.h.now.name}"?`, 'A show plays what is saved. If you do not save now, your changes wait here until you stop the show.', 'Save', 'Start without saving', 'Cancel');
          if (b === 2 || (b === 0 && !(await act.save(false)))) return gave;
        }
        return only(await window.ix.show({ do: 'ask', ask: a }));
      })),
      make: () => window.ix.show({ do: 'make' }).then(only), open: () => window.ix.show({ do: 'open' }).then(only), close: () => window.ix.show({ do: 'close' }).then(only),
      addProject: async () => { const r = await window.ix.show({ do: 'add' }); return r.ok ? { ok: true as const, project: r.project!, ...(r.copied && { copied: true as const }) } : r; },
      edit: (row: string) => turn(async () => { const r = await window.ix.show({ do: 'where', row }); if (!r.ok) return r; return await act.mayGo() && await act.opened(await window.ix.open(r.path!)) ? { ok: true as const } : gave; }),
      picture: (project: string) => `app://show/${project.split('/').map(encodeURIComponent).join('/')}`,
      goOn: (now: boolean) => window.ix.show({ do: 'comes', on: now }).then(only),
      remote: (what: Parameters<NonNullable<ShowSide['remote']>['do']>[0]) => window.ix.show({ do: 'remote', what }).then(only),
    };
  }, [act]);
  const showSide = useMemo((): ShowSide | undefined => { if (!shows) return undefined; const { remote, ...does } = showDoes; return { ...does, now: shows.now, ...(shows.theirs && { theirs: shows.theirs }), ...(shows.comes && { comes: shows.comes }), ...(shows.gave !== undefined && { gave: shows.gave }), ...(shows.waits !== undefined && { waits: shows.waits }), remote: { ...shows.remote, do: remote } }; }, [shows, showDoes]);
  const answered = useCallback((open: string | null) => { blocked.current = false; setBoot(b => b && { ...b, lost: null }); if (open !== null) void command({ open }); }, [command]);
  const recover = useCallback(async (auto: boolean) => { if (await window.ix.recover(auto).then(r => act.opened(r)).catch(async e => { await act.ask('Not recovered', String(e instanceof Error ? e.message : e), 'OK'); return false; })) answered(null); else setBoot(b => b?.lost ? { ...b, lost: { ...b.lost, auto: false } } : b); }, [act, answered]);
  useEffect(() => {
    let over = false;
    // An answer that never comes, or comes as a fault, left an empty window: it is asked again, and then it is said.
    const go = async (n: number) => {
      let b: Boot;
      try { b = await window.ix.boot(); } catch (e) { console.warn('[start]', e); if (over) return; if (n < 3) { setTimeout(() => void go(n + 1), 300 * n); return; } setStuck(String(e instanceof Error ? e.message : e)); return; }
      if (over) return;
      ticked(b.lessons); withDrafts(b.drafts); setBoot(b); showNow.current = b.show; setShows(b.show); if (b.stage) { blocked.current = false; void staged(b.stage); return; } if (!b.lost) answered(b.open); else if (b.lost.auto) void recover(true);
    };
    start.current = () => { blocked.current = true; void go(1); };
    void go(1);
    return () => { over = true; };
  }, [answered, recover, staged]);

  // For a crash. Not at each change: a drag is 60 of them in a second.
  useEffect(() => {
    let n = 0;
    const h = setInterval(() => keep(++n % 10 === 0), 200);
    return () => clearInterval(h);
  }, [keep]);
  useEffect(() => {
    // Saving goes before everything that holds keys, a text field too: what stands in it is taken first. The menu only shows this key.
    const saves = (e: KeyboardEvent) => { if (e.key.toLowerCase() !== 's' || !mod(e) || e.altKey) return; e.preventDefault(); e.stopPropagation(); if (e.repeat || blocked.current || !doc.current || document.querySelector('dialog[open]')) return; void command(e.shiftKey ? 'saveAs' : 'save'); };
    // The canvas hears these when it has the focus; here is for the rest of the window. In a text field they belong to the text.
    const steps = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (e.defaultPrevented || !e.isTrusted || !mod(e) || e.altKey || typing() || (k !== 'z' && k !== 'y')) return; e.preventDefault(); void command(k === 'y' || e.shiftKey ? 'redo' : 'undo'); };
    addEventListener('keydown', saves, true); addEventListener('keydown', steps);
    return () => { removeEventListener('keydown', saves, true); removeEventListener('keydown', steps); };
  }, [command]);

  const canUndo = !!d?.h.past.length, canRedo = !!d?.h.future.length, unsaved = !!d && dirty(d), name = d?.h.now.name;
  // The first change at once: from here on a crash is known to have lost something.
  useEffect(() => { if (unsaved) keep(false); }, [unsaved, keep]);
  useEffect(() => { document.title = name === undefined ? 'ArtLux Interactive' : `${unsaved ? '● ' : ''}${name} - ArtLux Interactive`; }, [name, unsaved]);
  useEffect(() => { window.ix.menu({ save: !!d, undo: canUndo, redo: canRedo }); }, [!!d, canUndo, canRedo]);
  useEffect(() => { if (!note) return; const h = setTimeout(() => setNote(''), 4000); return () => clearTimeout(h); }, [note]);

  let page: ReactNode = null;
  if (showSide && (stage || (showPage && !d && !boot?.lost))) page = <main className="showing">{!stage && <p className="row"><button className="big" onClick={() => setShowPage(false)}>Back</button></p>}<ShowAlone show={showSide} /></main>;
  else if (d) page = <Piece key={d.session} d={d} show={showSide} assistant={assistant} chat={chat} outputs={outputs} real={() => doc.current!} put={put} note={note} trouble={trouble} onSave={() => void command('save')} />;
  else if (boot?.lost) page = boot.lost.auto ? <Starting what="Your work comes back…" /> : <LostCard lost={boot.lost} onRecover={() => void recover(false)} onDiscard={() => void window.ix.discard().then(() => answered(boot.open))} />;
  else if (boot) page = <Start onShow={() => setShowPage(true)} recent={boot.recent} onNew={() => void command('new')} onTemplate={template => void command({ template })} onOpen={() => void command('open')} onExample={() => void command('example')} onRecent={open => void command({ open })} onForget={p => void window.ix.forget(p).then(recent => setBoot(b => b && { ...b, recent }))} />;
  else page = <Starting stuck={stuck} />;
  return <>{page}{(showSide?.comes || showSide?.waits !== undefined) && !stage && <ShowComes show={showSide} />}{question && <Ask q={question} />}{about !== null && <About version={about} onClose={() => setAbout(null)} />}</>;
}

/** The library of lamps: main reads it, and only when it is asked. */
const LAMPS: LampLibrary = { list: () => window.ix.lamps(null), get: id => window.ix.lamps(id), bring: from => window.ix.bringLamp(from) };
/** While a proposal is only tried, nothing here reaches a display or a lamp. */
const STILL: Pick<OutputsSide, 'place' | 'front' | 'setLive' | 'setDark' | 'identify' | 'light'> = { place() {}, front() {}, setLive() {}, setDark() {}, identify() {}, light() {} };

function Piece({ d, show, assistant, chat, outputs, real, put, note, trouble, onSave }: { d: Doc; show: ShowSide | undefined; assistant: Assistant; chat: Chat; outputs: OutputsNow | null; /** The document as it is now: a drag that ends asks for it before the change it made is drawn. */ real: () => Doc; put: (h: History) => void; note: string; trouble: string | null; onSave: () => void }) {
  const { running, live } = d, now = d.h.now, last = useRef(d), /** One that never had a folder is nowhere on the disk, also when nothing was changed. */ unsaved = dirty(d) || d.path === null;
  last.current = d;
  const [seen, setSeen] = useState<readonly Problem[]>(running.problems);
  useEffect(() => running.subscribe(() => setSeen(running.problems)), [running]);
  const checked = useMemo(() => checkProject(now, libraryPins), [now]), problems = useMemo(() => [...checked, ...seen.filter(r => !checked.some(c => c.text === r.text))], [checked, seen]);
  const onView = useMemo(() => { let due: ReturnType<typeof setTimeout> | undefined; return (v: View) => { last.current.look.view = v; clearTimeout(due); due = setTimeout(() => window.ix.view(d.session, v), 400); }; }, [d.session]);
  // Kept from a larger window, or from when more stood there: nobody finds a piece that is out of sight. Then it begins as if it was never moved.
  const box = useRef<HTMLDivElement>(null), [again, setAgain] = useState(0);
  useLayoutEffect(() => {
    const away = [...box.current!.querySelectorAll('.cv')].some(cv => { const c = cv.getBoundingClientRect(), all = [...cv.querySelectorAll('.n')].map(n => n.getBoundingClientRect()); return c.width > 0 && all.length > 0 && !all.some(r => r.right > c.left && r.left < c.right && r.bottom > c.top && r.top < c.bottom); });
    if (away && again === 0) { d.look.view = { ...d.look.view, cams: {} }; setAgain(1); }
  }, []);
  // On a small window the chat takes the place of the Library, or nothing is left for the canvas. One click brings it back.
  const talks = chat.open;
  useEffect(() => { const v = d.look.view; if (!talks || innerWidth >= 1700 || (v?.lib?.on === false && (innerWidth >= 1500 || v.inspector === false))) return; d.look.view = { ...v, lib: { from: v?.lib?.from ?? 'artlux', on: false }, ...(innerWidth < 1500 && { inspector: false }) }; setAgain(n => n + 1); }, [talks, d.look]);
  const dark = useRef(false);
  dark.current = !!outputs?.dark;
  // Nobody looks: no film is decoded for it.
  useEffect(() => { const rest = () => { if (document.hidden) d.pictures.rest(); }; document.addEventListener('visibilitychange', rest); return () => document.removeEventListener('visibilitychange', rest); }, [d.pictures]);
  // Of its own: the window of the strip keeps it while the outputs say something new.
  const reads = useCallback((output: Id, onWide: (wide: number) => void) => <Reads key={output} running={running} pictures={d.pictures} output={output} onWide={onWide} />, [running, d.pictures]);
  const talk = useMemo(() => talkSide(d.session), [d.session]), showing = !!show?.now?.plays, sensor = useMemo(() => ({ ...sensorSide(d.session), showing }), [d.session, showing]);
  const side = useMemo((): OutputsSide | undefined => {
    if (!outputs) return undefined;
    const act = (a: OutputAct) => window.ix.output(d.session, a), { wants: _, ...now } = outputs;
    return { ...now, sound, talk, sensor, place: (output, place) => act({ do: 'place', output, place }), front: output => act({ do: 'front', output }), setLive: on => act({ do: 'live', on }), setDark: on => act({ do: 'dark', on }), identify: output => act({ do: 'identify', output }), light: (output, rgb, at) => act({ do: 'light', output, rgb, ...(at !== undefined && { at }) }), lamps: LAMPS, setPort: (box, port) => act({ do: 'port', box, port }), serial: () => window.ix.serial(),
      preview: output => <Preview key={output} running={running} pictures={d.pictures} output={output} dark={dark} />, reads, picture: l => (l.kind === 'image' ? d.url(l.file) ?? undefined : undefined),
      map: (output, send, page) => <MapSide key={output} page={page} output={output} real={real} running={running} pictures={d.pictures} outputs={outputs} send={send} act={act} session={d.session} />,
      mappings: { out: m => window.ix.mappingOut(d.session, m), in: () => window.ix.mappingIn(d.session) } };
  }, [outputs, d.session, d.pictures, d.url, running, reads, talk, sensor]);
  // The author's own widgets are of this PC, not of the project. One that this version does not know stays in the file, unseen.
  const [mine, setMine] = useState<readonly Kept[]>([]), widgets = useMemo(() => { const ask = (keep?: Kept, forget?: Kept) => { void window.ix.widgets(keep, forget).then(w => setMine(w.filter(isKept))); }; return { onKeep: (k: Kept) => ask(k), onForget: (k: Kept) => ask(undefined, k), ask }; }, []);
  useEffect(() => widgets.ask(), [widgets]);
  const puck = useMemo((): PuckSide => ({ feed: running.feed, url: d.url, kept: mine, onKeep: widgets.onKeep, onForget: widgets.onForget, sim: running.sim, picture: d.picture }), [running, d.url, d.picture, mine, widgets]);
  /** What an assistant proposes, only to look at: the visit, the document and its undo never see it before *Accept*. */
  const shown = assistant.shown(d.session, now), waits = assistant.desk.of(d.session);
  /** *Try it*: the proposal plays with a visit, a table and pictures of its own, as a help patch does. The piece and the room go on as they are. */
  const [trial, setTrial] = useState<{ name: string; project: Project; run: ReturnType<typeof playAlone> } | null>(null), tried = trial && trial.name === waits?.name ? trial : null;
  const onTrial = useCallback((p: { name: string; project: Project } | null) => setTrial(p && { ...p, run: playAlone(p.project, d.session) }), [d.session]);
  useEffect(() => () => trial?.run.stop(), [trial]);
  useEffect(() => { if (trial && !tried) setTrial(null); }, [trial, tried]);
  // What an empty piece begins with depends on what the room has.
  const begins = useMemo(() => [...startsFor(now), ...TEMPLATES], [now.room.outputs]);
  return <div className="piece" ref={box}><Guard onUndo={() => put(undo(real().h))} onSave={onSave}><Canvas key={tried ? 'tried' : again} project={tried?.project ?? shown?.project ?? now} live={tried?.run.live ?? live} problems={shown?.problems ?? problems} readOnly={!!shown || !!tried} marks={shown?.marks} view={d.look.view} onView={onView}
    history={{ canUndo: d.h.past.length > 0, canRedo: d.h.future.length > 0, undo: () => put(undo(real().h)), redo: () => put(redo(real().h)) }}
    onHand={h => (tried?.run ?? running).hand(h)} outputs={tried && side ? { ...side, ...tried.run.outputs, ...STILL } : side}
    // A number under the hand: only the piece that runs tries it. The document, its undo and the recovery hear of it when it is let go.
    starts={begins}
    onTry={p => running.change(p ?? real().h.now)}
    onEdit={(edits, merge) => { const r = applyEdits(real().h.now, edits, libraryPins); if (!r.ok) return { reason: r.reason }; put(did(real().h, r.project, merge)); }}
    bar={<>{sensor.takes && <TakeChip side={sensor.takes} />}<TryKeys side={pieceKeys} project={now} /><ChatButton c={chat} /><AssistantButton a={assistant} /><span className="note" role="status">{note}</span>{running.studio.rests && <span className="trouble" role="alert" title="Your work is safe. The page that draws stopped three times in a minute: perhaps the last thing you changed is too heavy for the graphics card.">Nothing is drawn now <button className="bt" onClick={() => running.studio.again()}>Start again</button></span>}{trouble !== null && <span className="trouble" role="alert" title={`The copy that is kept for a crash cannot be written: ${trouble}. Save often.`}>No protection against a crash: {trouble}</span>}<span className={`saved ${unsaved ? 'not' : ''}`} role="status">{unsaved ? 'Not saved' : 'Saved'}</span><button className="bt" title={MAC ? '⌘S' : 'Ctrl+S'} onClick={onSave}>Save</button></>}
    show={show} puck={tried ? { ...puck, ...tried.run.puck } : puck} files={d.files} content={d.content} feeds={feeds} devices={devices} looks={tried?.run.looks ?? d.looks} coder={CODER} blocks={blocks} help={help} /></Guard>
    {chat.open && <ChatPanel c={chat} a={assistant} session={d.session} project={now} trying={tried?.name ?? null} onTry={onTrial} />}
    {tried ? <div className="trying-line" role="status">You try the proposal. The piece and the room stay as they are.<button className="bt" onClick={() => setTrial(null)}>Stop trying</button></div> : !(waits && chat.has(waits.name)) && <AssistantLine a={assistant} session={d.session} project={now} />}
    {assistant.now.show && <ScheduleLine a={assistant} c={assistant.now.show} />}</div>;
}

/** A fault while drawing must not take the work with it: the project lives above, and can still be saved. */
class Guard extends Component<{ children: ReactNode; onUndo: () => void; onSave: () => void }, { fault: string | null }> {
  override state = { fault: null as string | null };
  static getDerivedStateFromError(e: unknown) { return { fault: e instanceof Error ? e.message : String(e) }; }
  override render() {
    if (this.state.fault === null) return this.props.children;
    return <main className="start"><h2>The canvas cannot be drawn</h2><p>{this.state.fault}</p><p>The project is still here, and can be saved.</p><div className="row"><button className="big main" onClick={() => this.setState({ fault: null })}>Draw it again</button><button className="big" onClick={this.props.onSave}>Save</button><button className="big" onClick={() => { this.props.onUndo(); this.setState({ fault: null }); }}>Undo the last change</button></div></main>;
  }
}

function Ask({ q }: { q: Question }) {
  const box = useRef<HTMLDialogElement>(null), first = q.careful ? q.buttons.length - 1 : 0;
  // `showModal`: the page behind gets no key and no click, and the focus comes back where it was.
  useEffect(() => { box.current!.showModal(); }, [q]);
  return <dialog ref={box} className="ask" aria-labelledby="ask" onCancel={e => { e.preventDefault(); q.answer(q.buttons.length - 1); }}><h2 id="ask">{q.title}</h2><p>{q.text}</p>
    <div className="row">{q.buttons.map((b, i) => <button key={b} className={`big ${i === first ? 'main' : ''}`} autoFocus={i === first} onClick={() => q.answer(i)}>{b}</button>)}</div></dialog>;
}
