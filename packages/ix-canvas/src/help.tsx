// Help patches and lessons, over the work of the author: a canvas of their own, a visit of their own, forgotten when they are closed. The piece underneath goes on and never hears of it.
import { Component, useEffect, useMemo, useRef, useState } from 'react';
import type { CoderSide } from './code-page.tsx';
import type { LooksSide } from './looks.ts';
import { TryKeys } from './try-keys.tsx';
import type { KeysSide } from './try-keys.tsx';
import type { ReactNode } from 'react';
import { LIBRARY, libraryPins, nodeSheet } from '@artlux/ix-contracts';
import type { ContentSide, Hand, HelpPatch, Lesson, PinSheet, Problem, Project } from '@artlux/ix-contracts';
import { applyEdits, checkProject, createHistory, did, redo, undo } from '@artlux/ix-project';
import type { History } from '@artlux/ix-project';
import { startDesign } from '@artlux/ix-puck';
import type { View } from './api.ts';
import { Canvas } from './canvas.tsx';
import { Bt } from './fields.tsx';
import { filesThere } from './files.tsx';
import type { FeedsSide, FilesSide } from './files.tsx';
import { arrange, helpFits, helpName, helpShelves, helpView, lessonFits, markOf, moreRow } from './helps.ts';
import { FamilyMark } from './icons.tsx';
import type { Live } from './live.ts';
import { bracket, own } from './model.ts';
import type { PuckSide } from './puck.tsx';
import type { OutputsSide } from './room.ts';
import { saysOf } from './search.ts';
import type { DevicesSide } from './sound.tsx';

type Untimed<T> = T extends unknown ? Omit<T, 't'> : never;
/** A small piece that plays for the help, made by the host as it makes the real one, with nothing sent to the room. */
export interface HelpRun {
  live: Live; puck: PuckSide;
  /** Live pictures of the nodes of this patch. */ looks?: LooksSide;
  /** Only for its pictures (`preview`, `reads`, `picture`) and the editor `map`, which changes this patch: nothing of the help goes to a real screen or strip. */ outputs?: Pick<OutputsSide, 'preview' | 'reads' | 'picture' | 'map'>;
  problems?: readonly Problem[];
  hand(h: Untimed<Hand>): void; change(p: Project): void; stop(): void;
}
export interface HelpSide {
  /** By `use`; and `automata`, `block`, `puck`, `channel`. */
  patches: Readonly<Record<string, HelpPatch>>;
  lessons: readonly Lesson[];
  play(project: Project): HelpRun;
  /** Live pictures, as in the piece. */ feeds?: FeedsSide; /** Cameras and microphones, too. */ devices?: DevicesSide;
  /** The page Content of the help's own files, which nobody can change. */ content?: ContentSide;
  /** The files of the help, to choose from. Without `bring`. */ files?: FilesSide;
  /** The steps with a tick, `<lesson> <n>`: kept by the host on this PC, for all projects. */
  done?: readonly string[]; onDone?(done: string[]): void;
  /** *Try keys*, for a patch that hears the keyboard. */ keys?: KeysSide;
}
/** `from`: the lesson one came from, and goes back to. */
export type HelpAt = ({ is: 'list' } | { is: 'node'; use: string } | { is: 'lesson'; id: string }) & { from?: string };

/** Nothing is sent, no window opens. */
const quietRoom = (o: HelpRun['outputs']): OutputsSide | undefined => o && { still: true, displays: [], places: {}, place() {}, live: false, setLive() {}, dark: false, setDark() {}, identify() {}, light() {}, states: {}, ...o };

/** A help that breaks must never take the work underneath with it. */
class Guard extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  override render() { return this.state.broken ? <p className="broken">This help does not open. Your project is untouched.</p> : this.props.children; }
}
/** What the author did to a patch, and how it was looked at: there until the project is closed. */
export interface Kept { h: History; view: Partial<View> }
function Piece({ patch, side, coder, kept, as, steps, close, again }: { patch: HelpPatch; side: HelpSide; coder: CoderSide | undefined; kept: Map<string, Kept>; /** Its key in `kept`. */ as: string; steps: ReactNode; close: () => void; again: () => void }) {
  const [first] = useState(() => {
    const was = kept.get(as), { graph, beside, part, box, least, channels, control } = helpView(patch);
    return { h: was?.h ?? createHistory(patch.project), depth: graph.at === 'graph' ? graph.trail.length : 0, share: (w: number, h: number) => arrange(box, w, h, least),
      view: was?.view ?? { panes: [graph, beside], active: 0, inspector: true, tree: false, dock: channels ? 'bottom' : null, docked: 'channels', dockSize: { bottom: 132, side: 240 }, ...(control && { control }), design: { ...startDesign(), try: true, ...(part !== undefined && { part }) } } satisfies Partial<View> };
  });
  const [h, setH] = useState(first.h), now = useRef({ h, view: first.view as Partial<View> }), [run, setRun] = useState<HelpRun | null>(null), [running, setRunning] = useState<readonly Problem[]>([]), [there, setThere] = useState<Set<string> | null>(null);
  const keep = () => { kept.set(as, { ...now.current }); }, put = (next: History) => { now.current.h = next; keep(); setH(next); };
  useEffect(() => {
    const r = side.play(now.current.h.now), sim = r.puck.sim;
    // One puck lies there from the start: nobody has to find out first that it must be put down.
    if (sim && !['outputs', 'mapping', 'people'].includes(patch.show)) sim.move(1, sim.table.w / 2, sim.table.h / 2);
    // Three people walk about, and nobody is lost: that is another lesson.
    if (sim && patch.show === 'people') { sim.floor.setReal(false); sim.floor.setAbout(3); }
    // And its first object, beside the puck.
    const o = sim?.objects[0]; if (sim && o) sim.placeObject(o.id, { on: true, x: sim.table.w / 4, y: sim.table.h / 2 });
    setRun(r);
    // They come while it plays, and go.
    const ask = setInterval(() => { const l = r.problems ?? []; setRunning(was => (JSON.stringify(was) === JSON.stringify(l) ? was : [...l])); }, 300);
    return () => { clearInterval(ask); r.stop(); };
  }, []);
  useEffect(() => { let on = true; if (side.files) void filesThere(side.files).then(l => { if (on) setThere(l); }); return () => { on = false; }; }, [side.files]);
  const plays = useRef(first.h.now);
  useEffect(() => { if (run && h.now !== plays.current) run.change(plays.current = h.now); }, [run, h.now]);
  const checked = useMemo(() => checkProject(h.now, libraryPins, there ? f => there.has(f) : undefined), [h.now, there]), problems = useMemo(() => [...checked, ...running.filter(r => !checked.some(c => c.text === r.text))], [checked, running]), outputs = useMemo(() => quietRoom(run?.outputs), [run]);
  const puck = useMemo<PuckSide | undefined>(() => run?.puck && { ...run.puck, calm: Object.keys(patch.project.pucks).length ? 'follow' : 'whole' }, [run]);
  if (!run || !puck) return null;
  return <Canvas project={h.now} live={run.live} puck={puck} {...(outputs && { outputs })} {...(run.looks && { looks: run.looks })} {...(coder && { coder })} {...(side.files && { files: side.files })} {...(side.feeds && { feeds: side.feeds })} {...(side.devices && { devices: side.devices })} {...(side.content && { content: side.content })} problems={problems} view={first.view} onView={v => { now.current.view = v; keep(); }} onHand={x => run.hand(x)} onTry={p => run.change(p ?? now.current.h.now)}
    history={{ canUndo: h.past.length > 0, canRedo: h.future.length > 0, undo: () => put(undo(now.current.h)), redo: () => put(redo(now.current.h)) }}
    onEdit={(edits, merge) => { const r = applyEdits(now.current.h.now, edits, libraryPins); if (!r.ok) return { reason: r.reason }; put(did(now.current.h, r.project, merge)); }}
    inside={{ says: patch.tryThis, close, again, steps, share: first.share, depth: first.depth }} />;
}

/** The number of a lesson is its place in the list. */
const plain = (title: string) => title.replace(/^\d+[.:]?\s+/, '');
function Steps({ lesson, next, done, onTick, onNext }: { lesson: Lesson; next: Lesson | undefined; done: readonly string[]; onTick: (key: string, on: boolean) => void; onNext: () => void }) {
  const keys = lesson.steps.map((_, i) => `${lesson.id} ${i}`), all = keys.every(k => done.includes(k));
  return <section className="steps" aria-label="Steps"><ol>{lesson.steps.map((s, i) => <li key={i}><label className={done.includes(keys[i]!) ? 'done' : ''}><input type="checkbox" checked={done.includes(keys[i]!)} onChange={e => { onTick(keys[i]!, e.currentTarget.checked); /* The next key is for the patch again. */ e.currentTarget.closest<HTMLElement>('.ixc')?.focus({ preventScroll: true }); }} /><span>{s}</span></label></li>)}</ol>
    {next && <p className="buttons"><Bt on={all} onClick={onNext}>Next: {plain(next.title)}</Bt></p>}</section>;
}

/** What the node is, in words: the text of docs/INTERACTIVE-NODES.md, from the same function. Only there while it is open: beside a patch that plays, a hidden list would cost time for nothing. */
function Read({ of }: { of: string }) {
  const s = nodeSheet(of), list = (name: string, l: readonly PinSheet[]) => l.length > 0 && <><h4>{name}</h4><dl>{l.map(p => <div key={p.name}><dt>{p.name}</dt><dd>{p.takes}{p.start && <>, starts at <b>{p.start}</b></>}{p.limits && <><br />{p.limits}</>}{p.about && <><br />{p.about}</>}</dd></div>)}</dl></>;
  return <section className="help-read" id="help-read" aria-label="Read" tabIndex={0}><p>{s?.about ?? saysOf(of, LIBRARY)}</p>{s && <>{list('Inputs', s.in)}{list('Settings', s.set)}{list('Outputs', s.out)}{s.changes && <p className="mute">Its inputs and outputs change with its settings or its code.</p>}</>}</section>;
}

export function HelpPage({ side, coder, kept, at, done, onDone, go: goTo }: { side: HelpSide; coder: CoderSide | undefined; kept: Map<string, Kept>; at: HelpAt; done: readonly string[]; onDone: (done: string[]) => void; go: (at: HelpAt | null) => void }) {
  const root = useRef<HTMLDivElement>(null), [turn, setTurn] = useState(0), [reads, setReads] = useState(false), [seek, setSeek] = useState(''), shelves = useMemo(() => helpShelves(side.patches), [side.patches]), all = shelves.flatMap(s => s.keys);
  const lesson = at.is === 'lesson' ? side.lessons.find(l => l.id === at.id) : undefined, patch = at.is === 'node' ? own(side.patches, at.use) : lesson, close = () => goTo(null), from = at.is === 'lesson' ? at.id : at.from, back = at.is === 'lesson' ? undefined : side.lessons.find(l => l.id === from), named = (k: string) => helpName(k, own(side.patches, k)?.title), row = at.is === 'node' ? moreRow(side.patches, at.use) : null, as = at.is === 'node' ? `node ${at.use}` : at.is === 'lesson' ? `lesson ${at.id}` : '';
  /** A patch of `own:` is about a node too. */ const about = at.is === 'node' ? patch?.use ?? at.use : undefined;
  const go = (to: HelpAt) => goTo(to.is !== 'lesson' && from !== undefined ? { ...to, from } : to);
  const n = at.is === 'node' ? all.indexOf(at.use) : lesson ? side.lessons.indexOf(lesson) : -1, near = (by: number): { name: string; to: HelpAt } | null => { const k = all[n + by], l = side.lessons[n + by]; return at.is === 'node' ? (k === undefined ? null : { name: named(k), to: { is: 'node', use: k } }) : l ? { name: plain(l.title), to: { is: 'lesson', id: l.id } } : null; };
  const latest = useRef(close); latest.current = close;
  useEffect(() => {
    if (!root.current?.contains(document.activeElement)) root.current?.focus({ preventScroll: true });
    if (patch) return;
    // The keys belong to nobody now and then: Escape closes the list all the same.
    const lost = (e: KeyboardEvent) => { if (e.key === 'Escape' && e.target === document.body && !e.defaultPrevented) latest.current(); };
    addEventListener('keydown', lost); return () => removeEventListener('keydown', lost);
  }, [!patch]);
  const step = (by: number, sign: string, word: string) => { const x = near(by); return <button className="bt" disabled={!x} title={x ? `${word}: ${x.name}` : undefined} aria-label={word} onClick={() => x && go(x.to)}>{sign}</button>; };
  const count = (l: Lesson) => l.steps.filter((_, i) => done.includes(`${l.id} ${i}`)).length;
  return <div ref={root} className="ixc helpbox" tabIndex={-1} role="dialog" aria-modal aria-label={patch ? `Help: ${patch.title}` : 'Learn'} onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const inner = root.current?.querySelector('.ixc.inside'); if (inner && !inner.contains(e.target as Node)) inner.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); else close(); } if (e.key === 'F1') { e.preventDefault(); go({ is: 'list' }); } }}>
    <div className="help-frame"><header className="help-head">{patch ? <><b>{lesson ? `Lesson ${n + 1}: ${plain(lesson.title)}` : `Help: ${at.is === 'node' ? named(at.use) : ''}`}</b>{step(-1, '‹', 'Before')}{step(1, '›', 'Next')}{about !== undefined && <button className={`bt ${reads ? 'on' : ''}`} aria-expanded={reads} aria-controls="help-read" title="What it does, its inputs and its outputs" onClick={() => setReads(!reads)}>Read</button>}{side.keys && <TryKeys key={as} side={side.keys} project={patch.project} />}<Bt onClick={() => go({ is: 'list' })}>All help</Bt></> : <><b>Learn</b><input value={seek} aria-label="Search in Learn" placeholder="Search: snow, smooth, puck…" spellCheck={false} onChange={e => setSeek(e.currentTarget.value)} onKeyDown={e => { if (e.key === 'Escape' && seek) { e.preventDefault(); e.stopPropagation(); setSeek(''); } }} /></>}{back && <Bt on title={plain(back.title)} onClick={() => go({ is: 'lesson', id: back.id })}>Back to lesson {side.lessons.indexOf(back) + 1}</Bt>}<span className="sp" /><button className="x" title="Close (Esc)" aria-label="Close" onClick={close}>✕</button></header>
      {row && <nav className="help-own" aria-label={row.says}><span>{row.says}:</span>{row.keys.map(k => <button key={k} className="bt" aria-current={at.is === 'node' && at.use === k ? 'page' : undefined} title={own(side.patches, k)?.title} onClick={() => go({ is: 'node', use: k })}>{named(k)}</button>)}</nav>}
      {patch ? <div className="help-body">{reads && about !== undefined && <Read key={about} of={about} />}<Guard key={`${as} ${turn}`}><Piece patch={patch} side={side} coder={coder} kept={kept} as={as} close={close} again={() => { kept.delete(as); setTurn(turn + 1); }}
          steps={lesson && <Steps lesson={lesson} next={side.lessons[n + 1]} done={done} onTick={(k, on) => onDone(on ? [...done, k] : done.filter(x => x !== k))} onNext={() => { const x = near(1); if (x) go(x.to); }} />} /></Guard></div>
        : <div className="help-list"><section className="lessons">{(!seek || side.lessons.some(l => lessonFits(l, seek))) && <h4>Lessons</h4>}{side.lessons.map((l, i) => lessonFits(l, seek) && <button key={l.id} data-lesson={l.id} onClick={() => go({ is: 'lesson', id: l.id })}><i>{i + 1}</i><b>{plain(l.title)}</b><span className="kd">{count(l) === l.steps.length ? '✓' : count(l) ? `${count(l)} of ${l.steps.length}` : ''}</span><small>{l.tryThis}</small></button>)}</section>
          <section className="by-shelf">{shelves.map(s => ({ ...s, keys: s.keys.filter(k => helpFits(k, own(side.patches, k), s.name, seek)) })).filter(s => s.keys.length).map(s => <div key={s.name}><h4>{s.name}</h4>{s.keys.map(k => <button key={k} data-help={k} title={own(LIBRARY, k)?.about ?? own(side.patches, k)?.title} onClick={() => go({ is: 'node', use: k })}><FamilyMark of={markOf(k, own(side.patches, k)?.use)} />{named(k)}{bracket(k) && <span className="kd">[{bracket(k)}]</span>}</button>)}</div>)}</section></div>}</div></div>;
}
