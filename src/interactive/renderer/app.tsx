// The window: which project is open, its history, whether it is saved, and the questions before anything is lost.
import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { libraryPins } from '@artlux/ix-contracts';
import type { Problem, Project, Id } from '@artlux/ix-contracts';
import { applyEdits, checkProject, createHistory, did, redo, undo } from '@artlux/ix-project';
import type { History } from '@artlux/ix-project';
import { Canvas, createLive } from '@artlux/ix-canvas';
import type { FilesSide, Live, OutputsSide, PuckSide, View } from '@artlux/ix-canvas';
import { TABLE_PORT } from '../preload/bridge.ts';
import type { Boot, Command, Opened, OpenedOrNot, OutputAct, OutputsNow, SaveRequest } from '../preload/bridge.ts';
import { ClaudeLine, ClaudeSwitch, useClaude } from './claude.tsx';
import type { Claude } from './claude.tsx';
import { LostCard, Start } from './start.tsx';
import { STARTS } from './starts.ts';
import { isKept } from '@artlux/ix-puck';
import type { Kept } from '@artlux/ix-puck';
import { filesOf, filesSide, urlOf, whyOf } from './files.ts';
import { Glass } from './glass.tsx';
import { help, ticked } from './help.tsx';
import { MapSide } from './map.tsx';
import { createPictures, Preview, Reads } from './preview.tsx';
import type { Pictures } from './preview.tsx';
import { run } from './visit.ts';
import type { Door, Running } from './visit.ts';

export interface Doc { session: number; path: string | null; h: History; saved: Project; running: Running; live: Live; /** How it is looked at. One box for the whole time, so a late note never lands in an old copy. */ look: { view: Partial<View> | undefined }; /** What the recovery holds: a project, or nothing unsaved. */ kept: Project | null; /** The page of the table, under the pucks and the fingers. */ picture: (scale: number) => ReactNode; /** For the live pictures of the screens and strips. */ pictures: Pictures; /** For the pages of the pucks that the app draws itself. */ url: (file: string) => string | null; /** To choose from, and to bring more. */ files: FilesSide }
/** Who shows the files of the project, when they change on the disk. */
const onFiles = new Set<() => void>();
interface Question { title: string; text: ReactNode; /** Enter does the first and Escape the last. `careful`: Enter does the last too, because the first cannot be taken back. */ buttons: string[]; careful: boolean; answer: (button: number) => void }
const dirty = (d: Doc) => d.h.now !== d.saved;
/** After *Save As* the project has another name, also in every step one can go back to. */
const renamed = (h: History, name: string): History => { const f = (p: Project) => ({ ...p, name }); return { ...h, past: h.past.map(f), now: f(h.now), future: h.future.map(f) }; };
const ANYWAY = 'Save anyway';
/** A field gives its text when it is left. A command must not go past what the author has just typed. */
const takeText = () => { if (document.activeElement?.matches('input,textarea')) (document.activeElement as HTMLElement).blur(); };
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** What was kept on this PC may be of another version, or damaged: a place without a number would show an empty canvas. */
function kept(v: unknown): Partial<View> | undefined {
  // The first look: the table beside the nodes. Also for what was kept before it had a place in the canvas.
  const first: Partial<View> = { dock: 'right', lastDock: 'right', docked: 'table', dockSize: { bottom: 240, side: 460 } };
  if (!isObj(v)) return first;
  const { cams, panes, ...rest } = v as Partial<View>, good = isObj(cams) ? Object.fromEntries(Object.entries(cams).filter(([, c]) => isObj(c) && [c.x, c.y, c.z].every(Number.isFinite) && (c.z as number) > 0.1)) : {};
  return { ...rest, ...(!('design' in v) && first), ...(Array.isArray(panes) && panes.length > 0 && panes.every(isObj) && { panes }), cams: good as NonNullable<View['cams']> };
}
/** The window of the table in the room. A port cannot go through the bridge, so it takes the way of `postMessage`, which only the preload listens to. */
const DOOR: Door = { on: f => window.ix.onTable(f), ready: () => window.ix.tableReady(), port: p => window.postMessage(TABLE_PORT, location.origin, [p]), dead: () => window.ix.tableDead() };
/** A number of the map editor that holds nothing half written leaves *Undo* to the project. */
const typing = () => !!document.activeElement?.matches('input:not([data-undo=document]),textarea');

export function App() {
  const [boot, setBoot] = useState<Boot | null>(null), [question, setQuestion] = useState<Question | null>(null), [note, setNote] = useState(''), [trouble, setTrouble] = useState<string | null>(null), [outputs, setOutputs] = useState<OutputsNow | null>(null);
  // Read by commands that run for a while: they must see the project as it is when they go on, not as it was drawn.
  const doc = useRef<Doc | null>(null), [, draw] = useReducer((n: number) => n + 1, 0), d = doc.current;
  /** Without an engine nobody needs the images: 60 in a second would be carried for nothing. */
  const wanted = useRef(false);
  const change = useCallback((c: Partial<Doc>) => { if (doc.current) { doc.current = { ...doc.current, ...c }; draw(); } }, []);
  const put = useCallback((h: History) => { const x = doc.current; if (!x || h === x.h) return; if (h.now !== x.h.now) x.running.change(h.now); change({ h }); }, [change]);

  const act = useMemo(() => {
    const ask = (title: string, text: ReactNode, ...buttons: string[]) => new Promise<number>(res => setQuestion({ title, text, buttons, careful: buttons[0] === ANYWAY, answer: b => { setQuestion(null); res(b); } }));
    const show = (o: Opened) => {
      doc.current?.running.stop(); doc.current?.pictures.stop();
      const url = urlOf(o.session);
      const live = createLive(), { running, lost } = run(o.project, live, o.visit, o, { door: DOOR, room: r => window.ix.room(o.session, r), frame: f => { if (wanted.current) window.ix.frame(o.session, f); } }, filesOf(o.session)), fresh = createHistory(o.saved), unsaved = o.saved !== o.project && JSON.stringify(o.saved) !== JSON.stringify(o.project);
      const view = kept(o.view);
      // Recovered changes are one step to undo: back to what is on the disk.
      doc.current = { session: o.session, path: o.path, h: unsaved ? did(fresh, o.project) : fresh, saved: o.gone ? { ...o.saved } : o.saved, running, live, look: { view }, kept: unsaved ? o.project : null, picture: scale => <Glass running={running} scale={scale} />, url, pictures: createPictures(url, whyOf(o.session)), files: filesSide(o.session, { onChange: f => { onFiles.add(f); return () => { onFiles.delete(f); }; } }) };
      setNote(o.healed ? 'A save was cut off. It is finished now.' : lost ? 'The visit could not go on: a new one has begun.' : '');
      let due: ReturnType<typeof setTimeout> | undefined;
      running.sim.subscribe(() => { due ??= setTimeout(() => { due = undefined; if (doc.current?.running === running) noteTable(); }, 400); });
      draw();
    };
    const opened = async (r: OpenedOrNot) => { if (r.ok) { show(r.opened); return true; } if (r.reason) await ask('Not opened', r.reason, 'OK'); return false; };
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
      const now = doc.current!, h = r.name === sent.name ? now.h : renamed(now.h, r.name);
      // Somebody may have gone on working while the disk was busy: then there is still something unsaved.
      put(h);
      change({ path: r.path, saved: now.h.now === sent ? h.now : { ...sent, name: r.name }, kept: null });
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
    const back = async () => { const x = doc.current; if (!x) return; const r = await window.ix.back(x.session); if (!r.ok) { await ask('Not brought back', r.reason, 'OK'); return; } put(did(doc.current!.h, x.path === null ? r.project : { ...r.project, name: doc.current!.h.now.name })); setNote('It is back. Undo takes it away again.'); };
    return { ask, opened, save, mayGo, noteView, back };
  }, [change, put]);

  const claude = useClaude({ doc: () => { const x = doc.current; return x && { session: x.session, path: x.path, project: x.h.now, running: x.running }; }, takeText,
    accept: (session, from, p) => { const x = doc.current; if (!x || x.session !== session || x.h.now !== from) return false; put(did(x.h, p)); return true; } });

  // One command after the other: a second *Quit* while the first one asks must not ask twice.
  const command = useMemo(() => {
    const line: Command[] = [];
    let busy = false;
    const one = async (c: Command) => {
      if (c === 'save' || c === 'saveAs') await act.save(c === 'saveAs');
      else if (c === 'back') await act.back();
      else if (await act.mayGo()) {
        if (c === 'close') window.ix.leave();
        else if (c === 'new' || c === 'example') await act.opened(await window.ix.start(c));
        else if (c === 'open') await act.opened(await window.ix.open(null));
        else if (typeof c === 'object' && 'open' in c) await act.opened(await window.ix.open(c.open));
      }
    };
    return async (c: Command) => {
      if (c === 'close') window.ix.heard();
      if (typeof c === 'object' && 'step' in c) { takeText(); c = c.step; }
      if (c === 'undo' || c === 'redo') {
        // While a save is writing one goes on working, so a step counts too; behind a question it does not.
        // Over the help one does not see the piece: a step back there would be a surprise.
        if (typing()) document.execCommand(c); else if (document.querySelector('.helpbox')) return; else if ((!busy || (line[0] === 'save' && !document.querySelector('dialog[open]'))) && doc.current) put((c === 'undo' ? undo : redo)(doc.current.h));
        return;
      }
      takeText();
      act.noteView();
      // A save that runs has already taken its text: what was changed since needs another one.
      if (line.some((x, i) => JSON.stringify(x) === JSON.stringify(c) && !(i === 0 && c === 'save'))) return;
      line.push(c);
      if (busy) return;
      busy = true;
      try { for (let x = line[0]; x !== undefined; line.shift(), x = line[0]) await one(x).catch(async e => { await act.ask('This does not work', String(e instanceof Error ? e.message : e), 'OK'); }); } finally { busy = false; }
    };
  }, [act, put]);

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
  useEffect(() => { window.ix.onCommand(c => { if (c === 'last') { takeText(); keep(false); const x = doc.current; if (x) window.ix.keep({ session: x.session, project: x.kept, visit: x.running.save() }); return; } if (!blocked.current || c === 'close') void command(c); }); }, [command, keep]);
  useEffect(() => { window.ix.onTrouble(setTrouble); window.ix.onAssets(({ session, files }) => { const x = doc.current; if (x?.session === session) { x.running.changed(files); for (const f of [...onFiles]) f(); } }); window.ix.onOutputs(now => { wanted.current = now.wants; setOutputs(now); }); }, []);
  const answered = useCallback((open: string | null) => { blocked.current = false; setBoot(b => b && { ...b, lost: null }); if (open !== null) void command({ open }); }, [command]);
  const recover = useCallback(async (auto: boolean) => { if (await act.opened(await window.ix.recover(auto))) answered(null); else setBoot(b => b?.lost ? { ...b, lost: { ...b.lost, auto: false } } : b); }, [act, answered]);
  useEffect(() => { void window.ix.boot().then(b => { ticked(b.lessons); setBoot(b); if (!b.lost) answered(b.open); else if (b.lost.auto) void recover(true); }); }, [answered, recover]);

  // For a crash. Not at each change: a drag is 60 of them in a second.
  useEffect(() => {
    let n = 0;
    const h = setInterval(() => keep(++n % 10 === 0), 200);
    return () => clearInterval(h);
  }, [keep]);
  useEffect(() => {
    // Saving goes before everything that holds keys, a text field too: what stands in it is taken first. The menu only shows this key.
    const saves = (e: KeyboardEvent) => { if (e.key.toLowerCase() !== 's' || !e.ctrlKey || e.altKey) return; e.preventDefault(); e.stopPropagation(); if (e.repeat || blocked.current || !doc.current || document.querySelector('dialog[open]')) return; takeText(); void command(e.shiftKey ? 'saveAs' : 'save'); };
    // The canvas hears these when it has the focus; here is for the rest of the window. In a text field they belong to the text.
    const steps = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (e.defaultPrevented || !e.ctrlKey || e.altKey || typing() || (k !== 'z' && k !== 'y')) return; e.preventDefault(); void command(k === 'y' || e.shiftKey ? 'redo' : 'undo'); };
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
  if (d) page = <Piece key={d.session} d={d} claude={claude} outputs={outputs} real={() => doc.current!} put={put} note={note} trouble={trouble} onSave={() => void command('save')} />;
  else if (boot?.lost) page = boot.lost.auto ? null : <LostCard lost={boot.lost} onRecover={() => void recover(false)} onDiscard={() => void window.ix.discard().then(() => answered(boot.open))} />;
  else if (boot) page = <Start recent={boot.recent} onNew={() => void command('new')} onOpen={() => void command('open')} onExample={() => void command('example')} onRecent={open => void command({ open })} onForget={p => void window.ix.forget(p).then(recent => setBoot(b => b && { ...b, recent }))} />;
  return <>{page}{question && <Ask q={question} />}</>;
}

function Piece({ d, claude, outputs, real, put, note, trouble, onSave }: { d: Doc; claude: Claude; outputs: OutputsNow | null; /** The document as it is now: a drag that ends asks for it before the change it made is drawn. */ real: () => Doc; put: (h: History) => void; note: string; trouble: string | null; onSave: () => void }) {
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
  const dark = useRef(false);
  dark.current = !!outputs?.dark;
  // Nobody looks: no film is decoded for it.
  useEffect(() => { const rest = () => { if (document.hidden) d.pictures.rest(); }; document.addEventListener('visibilitychange', rest); return () => document.removeEventListener('visibilitychange', rest); }, [d.pictures]);
  // Of its own: the window of the strip keeps it while the outputs say something new.
  const reads = useCallback((output: Id, onWide: (wide: number) => void) => <Reads key={output} running={running} pictures={d.pictures} output={output} onWide={onWide} />, [running, d.pictures]);
  const side = useMemo((): OutputsSide | undefined => {
    if (!outputs) return undefined;
    const act = (a: OutputAct) => window.ix.output(d.session, a), { wants: _, ...now } = outputs;
    return { ...now, place: (output, place) => act({ do: 'place', output, place }), front: output => act({ do: 'front', output }), setLive: on => act({ do: 'live', on }), setDark: on => act({ do: 'dark', on }), identify: output => act({ do: 'identify', output }), light: (output, rgb) => act({ do: 'light', output, rgb }),
      preview: output => <Preview key={output} running={running} pictures={d.pictures} output={output} dark={dark} />, reads, picture: l => (l.kind === 'image' ? d.url(l.file) ?? undefined : undefined),
      map: (output, send) => <MapSide key={output} output={output} real={real} running={running} pictures={d.pictures} outputs={outputs} send={send} act={act} session={d.session} /> };
  }, [outputs, d.session, d.pictures, d.url, running, reads]);
  // The author's own widgets are of this PC, not of the project. One that this version does not know stays in the file, unseen.
  const [mine, setMine] = useState<readonly Kept[]>([]), widgets = useMemo(() => { const ask = (keep?: Kept, forget?: Kept) => { void window.ix.widgets(keep, forget).then(w => setMine(w.filter(isKept))); }; return { onKeep: (k: Kept) => ask(k), onForget: (k: Kept) => ask(undefined, k), ask }; }, []);
  useEffect(() => widgets.ask(), [widgets]);
  const puck = useMemo((): PuckSide => ({ feed: running.feed, url: d.url, kept: mine, onKeep: widgets.onKeep, onForget: widgets.onForget, sim: running.sim, picture: d.picture }), [running, d.url, d.picture, mine, widgets]);
  /** What Claude proposes, only to look at: the visit, the document and its undo never see it before *Accept*. */
  const shown = claude.shown(d.session, now);
  return <div className="piece" ref={box}><Guard onUndo={() => put(undo(real().h))} onSave={onSave}><Canvas key={again} project={shown?.project ?? now} live={live} problems={shown?.problems ?? problems} readOnly={!!shown} marks={shown?.marks} view={d.look.view} onView={onView}
    history={{ canUndo: d.h.past.length > 0, canRedo: d.h.future.length > 0, undo: () => put(undo(real().h)), redo: () => put(redo(real().h)) }}
    onHand={h => running.hand(h)} outputs={side}
    // A number under the hand: only the piece that runs tries it. The document, its undo and the recovery hear of it when it is let go.
    starts={STARTS}
    onTry={p => running.change(p ?? real().h.now)}
    onEdit={(edits, merge) => { const r = applyEdits(real().h.now, edits, libraryPins); if (!r.ok) return { reason: r.reason }; put(did(real().h, r.project, merge)); }}
    bar={<><ClaudeSwitch c={claude} /><span className="note" role="status">{note}</span>{trouble !== null && <span className="trouble" role="alert" title={`The copy that is kept for a crash cannot be written: ${trouble}. Save often.`}>No protection against a crash: {trouble}</span>}<span className={`saved ${unsaved ? 'not' : ''}`} role="status">{unsaved ? 'Not saved' : 'Saved'}</span><button className="bt" title="Ctrl+S" onClick={onSave}>Save</button></>}
    puck={puck} files={d.files} help={help} /></Guard>
    <ClaudeLine c={claude} session={d.session} project={now} /></div>;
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
