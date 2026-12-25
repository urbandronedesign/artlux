// The code page of a node *ThreeJS*: editor, picture, pins, problems. It gives whole settings back and touches no project.
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Diagnostic } from '@codemirror/lint';
import { MAX_CODE, MAX_SIDE, MIN_SIDE, SHADER_STARTERS, SPACES } from '@artlux/ix-contracts';
import type { Space } from '@artlux/ix-contracts';
import { answers } from './answer.ts';
import { forAssistant } from './assistant.ts';
import type { Trouble } from './assistant.ts';
import type { CodeSettings } from './edits.ts';
import { Editor } from './editor.tsx';
import { Pins } from './list.tsx';
import type { Renamed } from './list.tsx';
import { Num, Picture, Pop, Sign } from './parts.tsx';
import type { PictureFrom } from './parts.tsx';
import { addPin, asLayer, namesOf, readPins, valueText, writePins } from './pins.ts';
import type { PinSet } from './pins.ts';
import { isBad, pinsIn } from './note.ts';
import { asShader, readShader, renameWord, SHADER_KINDS, shaderSet, withPins } from './glsl.ts';
import { lineOf, missing, read, renameUses } from './read.ts';
import type { Missing, Read, Side } from './read.ts';
import { SKILLS } from './skills.ts';
import { STARTS, untouched } from './starters.ts';
import type { Starter } from './starters.ts';
import { Burst, change, drafts, Sync } from './sync.ts';
import type { Drafts, Waits } from './sync.ts';
import { THREE_NAMES } from './three-names.ts';
import { endOf, goneOf, goneText, goneWith, movesOf, withOld } from './wired.ts';
import type { Gone, Typed, Way, Wired } from './wired.ts';
import type { Word } from './words.ts';
import { fit, web } from './web.ts';
import type { Fit } from './web.ts';

/** What went wrong when the code ran. Lines count from 1. */
export interface CodeProblem { message: string; line?: number; column?: number; level?: 'error' | 'warning' }
/** What the pins have now, by name. `fired`: a number for each event that is another one each time it fires, such as its time. */
export interface LiveValues { inputs?: Record<string, unknown>; outputs?: Record<string, unknown>; fired?: Record<string, number> }
export interface CodeHow {
  /** The same words again: the same step to undo. For `did()`. */
  merge: string;
  changed: (keyof CodeSettings)[];
  /** The wires of this pin must go with it, in the same step. */
  renamed?: Renamed;
  /** The same for pins that have another name in an answer that was pasted. */
  moved?: Renamed[];
}
export interface CodePageProps {
  /** Which node, in which project, on this PC: a draft is kept under it. Another id is another page. */
  id: string;
  /** What is written: the code of a *ThreeJS*, or GLSL of a *Shader* or a *ShaderMaterial*. In GLSL the uniforms are the pins: `pins` and `space` stay out, and only `Code` and the size ever change. */
  language?: 'three' | 'shader' | 'material';
  code: string; pins?: string; space?: Space; width?: number; height?: number; /** The screen says the size. */ asScreen?: boolean;
  /** All five settings, as they are to be. A reason that comes back is shown, and the code stays a draft. */
  onChange: (set: CodeSettings, how: CodeHow) => void | { reason: string };
  problems?: readonly CodeProblem[];
  /** Asked ten times a second while the page is seen. */
  values?: () => LiveValues | null;
  /** Does something arrive at this input, or go out from this output or event? Asked before a pasted answer takes such a pin away. Without it the page cannot warn. */
  wired?: Wired;
  /** What was typed into this input of the node, over its start value. Asked with `wired`: it goes with the pin too. */
  typed?: Typed;
  /** An element, which is put into the page, or a drawer, called for each image. */
  picture?: PictureFrom;
  /** When there is no picture: why. */
  noPicture?: string;
  /** Other beginnings than the usual ones: for a shader, `SHADER_EXAMPLES`. */
  starts?: readonly { name: string; about: string; code: string }[];
  /** GLSL: the ready functions, for completion and under the mouse. */
  words?: readonly Word[];
  /** GLSL: a fault that can be told without a graphics card. Such a text is not used. */
  check?: (code: string) => { text: string; line?: number } | null;
  /** The names in THREE, when they are not those of the usual version. */
  three?: readonly string[];
  /** Ctrl+Z when the editor has nothing left to take back. Without it the key goes on to who holds the page. */
  onUndo?: () => void; onRedo?: () => void;
  readOnly?: boolean;
  /** Opened by the author just now: the keys go to the code, so one can write or paste at once. */
  autoFocus?: boolean;
  /** Where drafts wait. Otherwise the `localStorage` of the window. */
  drafts?: Drafts;
}

/** Some windows give no clipboard to a page: then as the browsers did it before. */
async function toClipboard(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* below */ }
  const was = document.activeElement as HTMLElement | null, t = document.createElement('textarea');
  t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select();
  try { return document.execCommand('copy'); } catch { return false; } finally { t.remove(); was?.focus?.(); }
}

let shelf: Drafts | null = null;
const ours = (): Drafts => { if (!shelf) { let s: Storage | null = null; try { s = localStorage; } catch { /* not allowed here: then in memory */ } shelf = drafts(s); } return shelf; };
const open = new Set<() => void>();
/** Before the project is saved or left: what was just written and can run goes into it now, not in half a second. */
export const flushCode = (): void => { for (const f of [...open]) f(); };

export const CodePage = ({ pins = '', space = '3D', width = 1920, height = 1080, language = 'three', ...p }: CodePageProps) => <Page key={`${language} ${p.id}`} {...p} pins={pins} space={space} width={width} height={height} language={language} />;
type Whole = CodePageProps & Required<Pick<CodePageProps, 'pins' | 'space' | 'width' | 'height' | 'language'>>;

/** Why this text is not given to the project; null: it is. What surely cannot run never gets into a piece that plays. */
interface Held { text: string; line?: number; /** Its own pins, that the author has not taken yet. */ pins?: true }
const heldBy = (p: Whole, text: string, r: Read, w: string | null): Held | null => (r.fault ? { text: r.fault.text, line: r.fault.line } : w ? { text: 'It is a web page of its own.' } : text.length > MAX_CODE ? { text: `It is too long: ${text.length} signs, and ${MAX_CODE} are the most.` } : !text.trim() ? null : p.language !== 'three' ? p.check?.(text) ?? null : notes(text, p.pins) ?? (!/\bexport\s+(default\b|\{[^}]*\bas\s+default\b)/.test(text) ? { text: 'It must give out one function: export default function make({ THREE }) { … }. New from shows how.' } : null));
/** The pins that a code brings in its first lines go to the node, not into the project as a note. */
const notes = (text: string, have: string): Held | null => { const b = pinsIn(text, have); return !b ? null : isBad(b) ? { text: `The pins cannot be read: ${b.text}`, line: b.line } : { text: 'This code brings its own pins.', pins: true }; };

/** What the names of an error of JavaScript mean here. */
const GIVEN_BY: Record<string, string> = { inputs: 'update', out: 'update', emit: 'update', t: 'update', since: 'update', dt: 'update', random: 'layer', seed: 'layer', THREE: 'make', stage: 'make', table: 'make', assets: 'make' };
const hint = (m: string): string => { const n = /^(?:ReferenceError: )?(\w+) is not defined/.exec(m)?.[1], by = n && Object.hasOwn(GIVEN_BY, n) ? GIVEN_BY[n] : ''; return by ? `${m.replace(/\.$/, '')}. Ask for it: ${by}({ …, ${n} })` : m; };

/** Why the text is given: half a second after the last key; the author said so; or said so in spite of a fault. */
type How = 'typed' | 'use' | 'anyway';
const cut = (t: string): string => (t.length > 40 ? `${t.slice(0, 39)}…` : t);

function Page(p: Whole) {
  const glsl = p.language !== 'three', readIt = glsl ? readShader : read, webOf = glsl ? () => null : web;
  const [, again] = useReducer((n: number) => n + 1, 0), [tab, setTab] = useState<'code' | 'pins' | 'picture'>('code'), [pop, setPop] = useState<ReactNode>(null), [refused, setRefused] = useState(''), [plan, setPlan] = useState<Fit | null>(null), [side, setSide] = useState(320), [copied, setCopied] = useState(''), said = useRef(0), /** A pasted answer that is not used yet. It stands in the editor to be read; the author's own text stays in `sync`, untouched. */ waits = useRef<(Waits & { way?: Way }) | null>(null);
  const latest = useRef(p), me = useRef<HTMLDivElement>(null), place = useRef<HTMLDivElement>(null), editor = useRef<Editor | null>(null), store = p.drafts ?? ours();
  latest.current = p;
  const now = useRef<CodeSettings>(null as never), sync = useRef<Sync>(null as never), burst = useRef<Burst>(null as never), /** The text needs the yes of its author before it goes to the project: a draft that waited, or what an assistant wrote. Typing on does not give it. */ held = useRef(false), hands = useRef({ apply: (_: How) => {}, keep: () => {}, pasted: (_: string): boolean => false });
  if (!sync.current) {
    now.current = { Code: p.code, Pins: p.pins, Space: p.space, Width: p.width, Height: p.height }; sync.current = new Sync(p.code); burst.current = new Burst(`code ${p.id}`);
  }
  // A draft that waited: it is shown, and used only when the author says so. Who may only look gets it when they may write.
  const fetched = useRef(false);
  if (!fetched.current && !p.readOnly) {
    fetched.current = true;
    const d = store.get(p.id), x = sync.current;
    if (d) {
      if (d.text !== p.code && d.text !== d.base) { x.text = d.text; held.current = true; if (d.base !== p.code) x.other = p.code; }
      x.aside = d.aside ?? []; waits.current = d.waits ?? null; if (waits.current && !held.current) delete waits.current.open;
      if (!held.current && !d.waits && !d.aside) store.put(p.id, null);
    }
  }
  const s = sync.current, off = !!p.readOnly, given = useRef(p);
  // The project has the last word on the settings. Here, and not after the drawing: what is asked below is asked about these.
  if (given.current !== p) { const g = given.current; given.current = p; if (g.code !== p.code || g.pins !== p.pins || g.space !== p.space || g.width !== p.width || g.height !== p.height) now.current = { Code: p.code, Pins: p.pins, Space: p.space, Width: p.width, Height: p.height }; }
  /** Read again half a second after the last key; until then the old marks move with the text. */
  const [seen, setSeen] = useState(() => s.text), reading = useMemo(() => readIt(seen), [seen]), page = useMemo(() => webOf(seen), [seen]), why = useMemo(() => heldBy(p, seen, reading, page), [seen, reading, page, p.check, p.pins]);
  const { pins, wrong, broken } = useMemo(() => (glsl ? { pins: shaderSet(seen), wrong: null, broken: false } : readPins(p.pins)), [glsl ? seen : p.pins]), own = useMemo(() => (glsl ? null : pinsIn(seen, p.pins)), [seen, p.pins]), lost = useMemo(() => (own && isBad(own) ? [] : missing(seen, reading, namesOf(own ? readPins(own.pins).pins : pins))), [seen, reading, pins, own]);
  const looks = useRef({ pins, text: seen }); looks.current = { pins, text: seen };

  const keep = useCallback(() => { const x = latest.current; if (fetched.current) (x.drafts ?? ours()).put(x.id, s.draft || waits.current || s.aside.length ? { text: s.text, base: s.draft ? s.other ?? s.known : s.text, at: Date.now(), ...(s.aside.length && { aside: s.aside }), ...(waits.current && { waits: { list: waits.current.list, at: waits.current.at, on: waits.current.on, ...(waits.current.open && { open: true as const }) } }) } : null); }, [s]);
  /** The answer that is being read in the editor, or null: then the author's own text is there. */
  const front = () => { const w = waits.current; return w && !w.open ? w.list[w.at]!.code : null; };
  /** Into the editor, unless an answer is being read there. */
  const show = useCallback((text: string) => { if (front() === null && !latest.current.readOnly) editor.current?.put(text); }, []);
  /** The wires and typed values that go from one to the other. */
  const cuts = useCallback((was: CodeSettings, next: CodeSettings): Gone[] => { const x = latest.current, pins = (c: CodeSettings) => (glsl ? shaderSet(c.Code) : readPins(c.Pins).pins); return [...goneOf(pins(was), pins(next), x.wired, x.typed), ...(glsl ? [] : goneWith(was.Space, next.Space, x.wired))]; }, []);
  /**
   * The ONLY way from this page into the node. It counts itself what would go, and what was not `told` to the author it asks about: whoever forgets it cuts nothing in silence.
   * And it puts aside what the author wrote and nobody uses, unless the new code was made `from` it.
   * `done`: what belongs to the change here, now or after the yes. `text`: what the editor has, when that is not the code.
   */
  const door = useCallback(function through(set: Partial<CodeSettings>, how: { merge?: string | undefined; renamed?: Renamed; moved?: Renamed[]; told?: readonly string[]; from?: string } = {}, done?: () => void, text?: string): boolean {
    if (latest.current.readOnly) return false;
    const was = now.current, next = { ...was, ...set }, changed = (Object.keys(next) as (keyof CodeSettings)[]).filter(k => next[k] !== was[k]);
    if (!changed.length) { done?.(); keep(); again(); return true; }
    const saved = new Set([...(how.renamed ? [how.renamed] : []), ...(how.moved ?? [])].map(m => endOf({ side: m.side, name: m.from }))), lost = cuts(was, next).filter(g => !saved.has(endOf(g)));
    if (lost.some(g => !how.told?.includes(endOf(g)))) {
      const go = () => { setPop(null); through(set, { ...how, told: lost.map(endOf) }, done, text); };
      setPop(<Pop key="lost" label="Go on without?" role="alertdialog" className="k-ask k-lose" onClose={() => setPop(null)}><h2>Go on without?</h2><p>{goneText(lost.map(({ side, name, value }) => ({ side, name, ...(value !== undefined && { value }) })))}</p><p className="k-yes"><button className="k-bt" onClick={go}>Go on without</button><button className="k-bt k-main" data-first onClick={() => setPop(null)}>Leave it as it is</button></p></Pop>);
      return false;
    }
    const mine = s.text, other = s.other, known = changed.includes('Code') ? s.give(next.Code, text ?? next.Code) : null;
    now.current = next;
    const no = latest.current.onChange(next, { merge: how.merge ?? `code ${latest.current.id} ${Date.now()} ${Math.floor(performance.now() * 1000)}`, changed, ...(how.renamed && { renamed: how.renamed }), ...(how.moved?.length && { moved: how.moved }) });
    if (no) { now.current = was; if (known !== null) { s.refused(known); s.text = mine; s.other = other; } } else { if (known !== null && text === undefined && mine !== known && mine !== next.Code && mine !== how.from) s.away(mine); done?.(); }
    if (!how.merge) burst.current.end();
    setRefused(no ? no.reason : ''); keep(); again();
    return !no;
  }, [s, keep, cuts]);
  /** What this code makes of the node as it is NOW: only what it brings itself is changed. `gone`: the wires it would cut. */
  const outcome = useCallback((text: string) => {
    const x = latest.current, was = now.current, b = glsl ? null : pinsIn(text, was.Pins);
    if (isBad(b)) return { from: text, code: text, fault: { text: `The pins cannot be read: ${b.text}`, line: b.line } as Held, set: null, gone: [], had: readPins(''), next: readPins('') };
    const code = b?.code ?? text, set: Partial<CodeSettings> = { Code: code, ...(b && { Pins: b.pins, ...(b.space && { Space: b.space }), ...(b.width && { Width: b.width }), ...(b.height && { Height: b.height }) }) }, had = glsl ? { pins: shaderSet(was.Code) } : readPins(was.Pins), next = glsl ? { pins: shaderSet(code) } : set.Pins === undefined ? had : readPins(set.Pins);
    return { from: text, code, fault: code.trim() ? heldBy(x, code, readIt(code), webOf(code)) : { text: 'There is no code in it.' }, set, had, next, gone: cuts(was, { ...was, ...set }) };
  }, []);
  type Outcome = ReturnType<typeof outcome>;
  /** Code, settings and wires in one step. False: it was refused, and nothing has changed. */
  const use = useCallback((o: Outcome, way: Way): boolean => {
    const set = { ...o.set }, stay = way === 'keep' ? o.gone : way === 'move' ? o.gone.filter(g => g.to === undefined && !g.of) : [], own = stay.filter(g => !g.of);
    if (stay.length > own.length) delete set.Space;
    if (own.length) {
      const all = withOld(o.next.pins, o.had.pins, own), can = (glsl ? asShader : asLayer)(all);
      if (!can.ok) { setRefused(can.wrong); again(); return false; }
      if (glsl) set.Code = withPins(set.Code!, all); else set.Pins = writePins(all);
    }
    const w = waits.current, told = (way === 'drop' ? o.gone : way === 'move' ? o.gone.filter(g => g.of) : []).map(endOf);
    return door(set, { told, from: o.from, ...(way === 'move' && { moved: movesOf(o.gone) }) }, () => { for (const x of waits.current?.list ?? []) if (x.own && x.code !== o.from) s.away(x.code); held.current = false; if (waits.current === w) waits.current = null; s.text = now.current.Code; s.other = null; show(s.text); setSeen(s.text); setPlan(null); });
  }, [s, door]);
  /** The one that is edited goes back among those that wait, as it is now. */
  const shut = () => { const w = waits.current; if (!w?.open) return; delete w.open; delete w.way; const x = w.list[w.at]!; if (x.code !== s.text) w.list[w.at] = { ...x, code: s.text, own: true }; s.text = s.known; s.other = null; held.current = false; };
  /** It waits, and nothing is changed until the author says how. What waits already goes on waiting beside it. */
  const hold = useCallback((list: Waits['list']) => {
    shut();
    const w = waits.current, all = [...(w?.list ?? []).filter(x => !list.some(y => y.code === x.code)), ...list], best = list.findLastIndex(x => !x.short);
    waits.current = { list: all, at: all.length - list.length + (best < 0 ? list.length - 1 : best), on: w?.on ?? now.current.Code };
    setRefused(''); editor.current?.put(front()!); setSeen(s.text); keep(); again();
  }, [keep]);
  /** The text goes to the project, if it can. */
  const apply = useCallback((how: How): boolean => {
    clearTimeout(timer.current);
    if (latest.current.readOnly) return !s.draft;
    setSeen(s.text);
    if (front() !== null) { keep(); return false; }
    // A code that is in the project already can still bring pins to take.
    const note = !glsl && how !== 'typed' && !!pinsIn(s.text);
    if (!s.draft && !note) { if (how !== 'typed' && waits.current) { waits.current = null; keep(); again(); } return true; }
    if (how === 'typed' && (s.other !== null || held.current)) { keep(); return false; }
    // Typing takes no pins from a note, and cuts no wire: then it stays a draft until the author says so.
    const o = outcome(s.text), fault = how === 'typed' ? heldBy(latest.current, s.text, readIt(s.text), webOf(s.text)) : o.fault;
    if (fault && how !== 'anyway') { keep(); return false; }
    if (o.gone.length) { if (how === 'typed') { held.current = true; keep(); again(); } else if (waits.current) { shut(); editor.current?.put(front()!); setSeen(s.text); keep(); again(); } else hold([{ code: s.text, said: '' }]); return false; }
    if (how !== 'typed' && o.set) return use(o, 'drop');
    if (!s.draft) return false;
    return door({ Code: s.text }, { merge: burst.current.key(performance.now(), editor.current?.line ?? 0) }, () => { held.current = false; });
  }, [s, door, keep, outcome, use, hold]);
  const timer = useRef(0), kept = useRef(0);
  /** A whole answer of an assistant, wherever the cursor stands. One whole code that cuts no wire is used at once, one with a fault can be mended; anything else waits. */
  const pasted = (all: string): boolean => {
    if (off) return false;
    const list = answers(all, p.language), one = list.length === 1 && !list[0]!.short ? outcome(list[0]!.code) : null;
    if (!list.length) { if (front() !== null) setRefused('This is only a part of a code. Use the answer that waits, or leave it, before you paste a part.'); return front() !== null; }
    if (!one || waits.current || (!one.fault && one.gone.length)) { hold(list); return true; }
    edit(one.from);
    if (!one.fault) { use(one, 'drop'); burst.current.end(); }
    return true;
  };
  /** Into the hands of the author, and not into the project. What stood there and was not in use is put aside. */
  const edit = (code: string) => {
    if (s.text !== code) s.away();
    // The other versions go on waiting beside it.
    if (waits.current && waits.current.list.length > 1) waits.current.open = true; else waits.current = null;
    editor.current!.readOnly = false; show(s.text); editor.current!.paste(code); clearTimeout(timer.current);
    s.keepMine(); burst.current.end(); held.current = s.draft; setSeen(s.text); setRefused(''); keep(); again();
  };
  /** An own text that nobody was asked about goes on its way, as after a key. */
  const later = () => { clearTimeout(timer.current); if (s.draft && !held.current) timer.current = window.setTimeout(() => { if (!apply('typed')) again(); }, 500); };
  const leaveIt = () => { shut(); waits.current = null; setRefused(''); editor.current!.put(s.text); setSeen(s.text); keep(); later(); again(); };
  const pick = (at: number) => { shut(); Object.assign(waits.current!, { at, way: undefined }); setRefused(''); editor.current!.put(front()!); setSeen(s.text); keep(); again(); };
  hands.current = { apply: x => { apply(x); }, keep, pasted };
  const typed = useCallback((text: string) => {
    const was = s.draft, first = !s.text.trim();
    s.text = text; if (!was) held.current = !!waits.current?.open; setPlan(null); setRefused('');
    if (was !== s.draft || first) again();
    clearTimeout(timer.current); timer.current = window.setTimeout(() => { if (!apply('typed')) again(); }, 500);
    clearTimeout(kept.current); kept.current = window.setTimeout(keep, 200);
  }, [s, apply, keep]);
  /** Another text in the editor, as if it had been written: taken from a starter, or made to fit. */
  const write = (text: string) => { s.text = text; show(text); setSeen(text); setPlan(null); };

  useLayoutEffect(() => {
    const e = editor.current = new Editor(place.current!, off ? p.code : front() ?? s.text, off || front() !== null, { pins: () => looks.current.pins, three: () => latest.current.three ?? THREE_NAMES, words: () => latest.current.words ?? [], shader: p.language === 'three' ? undefined : p.language }, { typed, now: () => { if (!waits.current) hands.current.apply('anyway'); }, undo: back => { const f = back ? latest.current.onUndo : latest.current.onRedo; f?.(); return !!f; }, pasted: t => hands.current.pasted(t) });
    const leave = () => { hands.current.apply('typed'); hands.current.keep(); }, keys = (k: KeyboardEvent) => { if (k.key.toLowerCase() === 's' && (k.ctrlKey || k.metaKey) && me.current?.contains(document.activeElement)) hands.current.apply('typed'); };
    const size = new ResizeObserver(([x]) => { e.narrow = x!.contentRect.width < 420; });
    if (p.autoFocus) e.view.focus();
    size.observe(place.current!); open.add(leave); addEventListener('keydown', keys, true); addEventListener('pagehide', leave);
    return () => { leave(); clearTimeout(said.current); clearTimeout(timer.current); clearTimeout(kept.current); size.disconnect(); open.delete(leave); removeEventListener('keydown', keys, true); removeEventListener('pagehide', leave); e.view.destroy(); editor.current = null; };
  }, []);
  const waiting = front() !== null;
  useLayoutEffect(() => { if (editor.current) editor.current.readOnly = off || waiting; }, [off, waiting]);
  // Only to look at: what is in use. The draft and the answer stay where they are until one may write again.
  const wasOff = useRef(off);
  useLayoutEffect(() => { if (wasOff.current === off) return; wasOff.current = off; keep(); editor.current?.put(off ? p.code : front() ?? s.text); setSeen(off ? p.code : s.text); if (!off && front() === null) later(); again(); }, [off]);
  // The project has the last word on the settings, and on the code when the author is not in the middle of it.
  useLayoutEffect(() => {
    const r = s.came(p.code);
    if (off) { editor.current?.put(p.code); setSeen(p.code); }
    if (r === 'take') { held.current = false; show(s.text); setSeen(s.text); burst.current.end(); }
    if (r !== 'same') { clearTimeout(timer.current); keep(); again(); }
  }, [p.code, p.pins, p.space, p.width, p.height]);

  // ── marks in the text ──
  const problems = p.code.trim() ? p.problems ?? [] : [];
  /** A line of the code that runs, in the text that stands here: what was written since moves it. */
  const moved = (line: number): number => { const c = change(s.known, s.text); if (!c) return line; const first = lineOf(s.known, c.from), end = lineOf(s.known, c.to); return line <= first ? line : line >= end ? line + lineOf(s.text, c.from + c.insert.length) - end : first; };
  const make = (m: Missing) => { const r = addPin(looks.current.pins, m.side, { name: m.name, kind: m.kind, ...(m.choices && { choices: m.choices }), ...(m.kind === 'number' && m.side === 'input' && { value: m.start ?? 1 }) }, undefined, glsl ? asShader : undefined); if (r.ok) onPins(r.pins); else setRefused(r.wrong); };
  const say = (side: Side, from: string, to: string) => { const e = editor.current!, text = glsl ? renameWord(e.text, from, to) : renameUses(e.text, side, from, to), c = change(e.text, text); if (c) e.view.dispatch({ changes: c, userEvent: 'input' }); };
  useEffect(() => {
    const e = editor.current!, d = e.view.state.doc;
    if (waiting) { e.show([], []); return; }
    if (e.text !== seen) return;
    const line = (n: number): [number, number] => { const l = d.line(Math.min(d.lines, Math.max(1, n))), t = l.text.trimStart(); return [l.from + l.text.length - t.length, l.to]; }, list: Diagnostic[] = [];
    if (reading.fault) list.push({ from: reading.fault.from, to: Math.max(reading.fault.to, reading.fault.from + 1), severity: 'error', message: reading.fault.text });
    for (const x of problems) if (x.line !== undefined) { const n = moved(x.line); let [a, b] = line(n); if (x.column !== undefined && n <= d.lines) { const l = d.line(n), at = l.from + x.column - 1, w = at < l.to ? e.view.state.wordAt(at) : null; if (w) [a, b] = [w.from, w.to]; } list.push({ from: a, to: b, severity: x.level ?? 'error', message: hint(x.message) }); }
    const none = new Set(lost.map(m => `${m.side} ${m.name}`));
    if (!page) for (const u of reading.uses) { const m = none.has(`${u.side} ${u.name}`) && lost.find(m => m.side === u.side && m.name === u.name); if (m) list.push({ from: u.at[0], to: u.at[1], severity: 'warning', message: `There is no ${m.side} "${m.name}".`, actions: off ? [] : [...(m.near ? [{ name: `It is ${m.near}`, apply: () => say(m.side, m.name, m.near!) }] : []), { name: `Make this ${m.side}`, apply: () => make(m) }] }); }
    e.show(list, page ? [] : reading.uses.map(u => ({ from: u.at[0], to: u.at[1], lost: none.has(`${u.side} ${u.name}`) })));
  }, [seen, reading, page, lost, p.problems, off, waiting]);

  // ── live values, written past React: ten times a second. An input that has only its start value says nothing: another number there means a wire ──
  const showing = useRef(new Map<string, { n: number; at: number }>());
  useEffect(() => {
    if (!p.values) return;
    const h = setInterval(() => {
      const root = me.current;
      if (!root || document.hidden || !root.getClientRects().length) return;
      const v = latest.current.values?.();
      for (const e of root.querySelectorAll<HTMLElement>('[data-live]')) {
        const at = e.dataset.live!, i = at.indexOf(':'), side = at.slice(0, i), name = at.slice(i + 1), from = side === 'input' ? v?.inputs : side === 'output' ? v?.outputs : undefined;
        if (side === 'event') { const n = v?.fired?.[name], was = showing.current.get(name), t = performance.now(); if (n !== undefined && was && n !== was.n) showing.current.set(name, { n, at: t }); else if (n !== undefined && !was) showing.current.set(name, { n, at: -1e9 }); e.classList.toggle('k-fired', t - (showing.current.get(name)?.at ?? -1e9) < 400); continue; }
        const x = from && Object.hasOwn(from, name) ? from[name] : undefined, now = valueText(x), t = now === e.dataset.start ? '' : now, colour = t !== '' && typeof x === 'object' && x !== null && 'r' in x;
        if (e.textContent !== (colour ? '' : t)) e.textContent = colour ? '' : t;
        e.classList.toggle('k-swatch', colour); e.style.background = colour ? t : '';
      }
    }, 100);
    return () => clearInterval(h);
  }, [!!p.values]);

  // ── pins ──
  /** GLSL: the pins are lines of the text, so the text is what changes, also in a draft. */
  const rewrite = (text: string, merge?: string) => {
    clearTimeout(timer.current);
    if (held.current || s.other !== null || heldBy(p, text, readIt(text), null)) { write(text); keep(); again(); return; }
    door({ Code: text }, { merge, from: s.text }, () => write(text));
  };
  function onPins(next: PinSet, merge?: string) { if (glsl) { if (!merge) apply('typed'); rewrite(withPins(s.text, next), merge && `code ${p.id} ${merge}`); return; } apply('typed'); door({ Pins: writePins(next) }, { merge: merge && `code ${p.id} ${merge}` }); }
  const onRename = (next: PinSet, r: Renamed, code: boolean) => {
    if (glsl) {
      apply('typed');
      const text = renameWord(s.text, r.from, r.to);
      door({ Code: renameWord(s.known, r.from, r.to) }, { renamed: r }, () => { s.text = text; show(text); setSeen(text); }, text);
      return;
    }
    apply('typed');
    const Pins = writePins(next);
    if (!code) { door({ Pins }, { renamed: r }); return; }
    // The code that runs, and the draft over it: both speak of the pin.
    const text = renameUses(s.text, r.side, r.from, r.to);
    door({ Pins, Code: renameUses(s.known, r.side, r.from, r.to) }, { renamed: r }, () => { s.text = text; show(text); setSeen(text); }, text);
  };
  const used = (side: Side, name: string) => { const n = reading.uses.filter(u => u.side === side && u.name === name).length; return n || (reading.any && side !== 'event') ? n || null : 0; };

  // ── another beginning ──
  const starts: readonly { name: string; about: string; code: string }[] = p.starts ?? (glsl ? [{ name: 'Simple', about: 'Three inputs, and it moves', code: SHADER_STARTERS[p.language as 'shader'] }] : STARTS), mine = !(glsl || p.starts ? !s.text.trim() || starts.some(x => x.code === s.text) || (glsl && Object.values(SHADER_STARTERS).includes(s.text)) : untouched(s.text, p.pins));
  /** `stay`: an answer that waits goes on waiting. */
  const start = (x: { name: string; code: string } & Partial<Starter>, stay = false, told: readonly string[] = []) => { setPop(null); clearTimeout(timer.current); const w = waits.current; /* One that came while the page asked is not meant. */ door(madeOf(x), { told }, () => { if (!stay && waits.current === w) waits.current = null; else if (waits.current) waits.current.on = x.code; held.current = false; s.other = null; write(x.code); }); };
  const madeOf = (x: { code: string } & Partial<Starter>): Partial<CodeSettings> => ({ Code: x.code, ...(x.pins !== undefined && !glsl && { Pins: x.pins }), ...(x.space && !glsl && { Space: x.space }) });
  const ask = (x: (typeof starts)[number]) => {
    const w = waits.current, said = w?.list[w.at]!.said;
    if (!mine && !s.draft && !w) { start(x); return; }
    const goes = cuts(now.current, { ...now.current, ...madeOf(x) });
    setPop(<Pop key="ask" label="Replace the code" role="alertdialog" className="k-ask" onClose={() => setPop(null)}><h2>Replace your code with "{x.name}"?</h2>{w && <p>The answer that waits is thrown away{said && `: "${cut(said)}"`}.</p>}<p>Its inputs{glsl ? '' : ' and outputs'} are replaced too. {goes.length > 0 && `${goneText(goes.map(({ side, name, value }) => ({ side, name, ...(value !== undefined && { value }) })))} `}Undo brings all back.{s.draft && ' What is not in use yet is put aside.'}</p><p className="k-yes"><button className="k-bt" onClick={() => (waits.current === w ? start(x, false, goes.map(endOf)) : ask(x))}>Replace</button><button className="k-bt k-main" data-first onClick={() => setPop(null)}>Keep mine</button></p></Pop>);
  };
  const cards = starts.map(x => <button key={x.name} onClick={() => ask(x)}><b>{x.name}</b><span>{x.about}</span></button>);
  const onSpace = (Space: Space) => { const own = STARTS.find(x => x.code === s.text && x.pins === p.pins), to = STARTS.find(x => x.name === Space)!; if (own && STARTS.indexOf(own) < 3 && !s.draft) start(to, true); else door({ Space }); };
  const suit = () => { const f = fit(s.text); if (!f.ok) { setPlan(f); return; } door({ Code: f.code, ...(now.current.Space === 'Table' && { Space: '3D' as const }) }, {}, () => { held.current = false; s.other = null; write(f.code); setPlan(f); }); };

  const copy = async () => {
    const more: Trouble[] = [...(why && !why.pins ? [why] : []), ...problems.map(x => ({ text: hint(x.message), line: x.line === undefined ? undefined : moved(x.line) })), ...lost.map(m => ({ text: `There is no ${m.side} "${m.name}" in the pins.`, line: m.line }))];
    setCopied(await toClipboard(forAssistant({ skill: SKILLS[p.language], language: p.language, set: now.current, code: s.text, troubles: more })) ? 'Copied' : 'Not copied');
    clearTimeout(said.current); said.current = window.setTimeout(() => setCopied(''), 2000);
  };

  const mending = !off && waits.current?.open ? waits.current : null, w = off || mending ? null : waits.current, it = w?.list[w.at], o = it ? outcome(it.code) : null, gone = o?.gone ?? [], moves = movesOf(gone).length, wires = gone.filter(g => g.to !== undefined && g.value === undefined).length, on = (l: readonly Gone[]) => JSON.stringify(l), way: Way = w?.way && (w.way !== 'move' || moves) ? w.way : moves ? 'move' : 'keep', choose = (way: Way | undefined) => { w!.way = way!; setRefused(''); again(); };
  const versions = (v: Waits) => v.list.length > 1 && <select aria-label="Which version" value={v.at} onChange={e => pick(+e.currentTarget.value)}>{v.list.map((x, i) => <option key={i} value={i}>{`${i + 1}${x.said && `: ${cut(x.said)}`}${x.short ? ' (perhaps shortened)' : ''}`}</option>)}</select>, changed = (v: Waits) => v.on !== now.current.Code && <b> The code of the node was changed since, and this replaces it.</b>;
  /** Counted again on the click: a wire may have come since this was drawn. Then it is said first. */
  const useIt = () => { const x = outcome(it!.code); if (on(x.gone) !== on(gone) || !x.set !== !o!.set) { choose(undefined); return; } use(x, way); };
  const other = s.other !== null, draft = s.draft, faults = problems.filter(x => (x.level ?? 'error') === 'error').length, table = p.space === 'Table', go = (line: number) => { setTab('code'); requestAnimationFrame(() => editor.current?.go(line)); };
  const keys = (e: React.KeyboardEvent) => {
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, t = e.target as Element, text = t.closest('input:not([type=color]), textarea');
    // What is written here is nobody else's: a Delete must not reach the canvas around the page.
    if (/^f\d+$/.test(k) || (ctrl && k === 's') || (ctrl && (k === 'z' || k === 'y') && !text && !e.defaultPrevented)) return;
    e.stopPropagation();
  }, stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return <div ref={me} className={`ixk k-tab-${tab} ${p.language === 'material' && !p.picture ? 'k-blind' : ''}`} style={{ '--side': `${side}px` } as React.CSSProperties} onKeyDown={keys} onCopy={stop} onCut={stop} onPaste={stop} onWheel={stop} onBlur={e => { if (place.current?.contains(e.target)) hands.current.apply('typed'); }}>
    <div className="k-bar">
      <button className="k-bt" data-pops aria-haspopup="menu" disabled={off} onClick={() => setPop(pop ? null : <Pop key="new" label="New from" role="menu" className="k-new" onClose={() => setPop(null)}>{cards}</Pop>)}>New from<Sign of="open" /></button>
      {!glsl && <div className="k-seg" role="group" aria-label="Space">{SPACES.map(x => <button key={x} aria-pressed={p.space === x} disabled={off} title={{ '3D': 'Its own scene and camera', '2D': 'Flat, in pixels', Table: 'Things in the scene of the table, in millimetres' }[x]} onClick={() => { if (x !== p.space) onSpace(x); }}>{x}</button>)}</div>}
      {!table && p.asScreen && <span className="k-size" title="The picture is as large as the screen it goes to. Set Size to Own to give it another one.">As the screen</span>}{!table && !p.asScreen && p.language !== 'material' && <span className="k-size" title="Size of the picture, in pixels"><Num whole label="Width" value={p.width} min={MIN_SIDE} max={MAX_SIDE} off={off} onChange={(Width, m) => door({ Width }, { merge: m && `code ${p.id} width ${m}` })} />×<Num whole label="Height" value={p.height} min={MIN_SIDE} max={MAX_SIDE} off={off} onChange={(Height, m) => door({ Height }, { merge: m && `code ${p.id} height ${m}` })} /></span>}
      <span className="k-tabs" role="tablist">{(['code', 'pins', 'picture'] as const).map(x => <button key={x} role="tab" aria-selected={tab === x} className={`k-to-${x}`} onClick={() => setTab(x)}>{{ code: 'Code', pins: 'Pins', picture: 'Picture' }[x]}{x === 'pins' && lost.length > 0 && !page && <em>{lost.length}</em>}</button>)}</span>
      <button className="k-bt k-copy" title="Copy for an assistant: how such code is written, your code, and its problems. Then write what you want below it, and paste the answer here." onClick={() => void copy()}><Sign of={copied === 'Copied' ? 'done' : 'copy'} /><span role="status">{copied || 'Copy for an assistant'}</span></button>
      <button className="k-ic k-ask-help" data-pops aria-label="What the words mean" title="What the words mean" onClick={() => setPop(pop ? null : <Pop key="help" label="What the words mean" className="k-help" onClose={() => setPop(null)}><Help of={p.language} /></Pop>)}><Sign of="help" /></button>
    </div>
    <div className="k-body">
      <div className="k-text">
        {off ? null : w ? <div className="k-say k-wait" role="group" aria-label="The answer that waits">
          <span role="status">This answer is not in use yet.{w.list.length > 1 && ` It has ${w.list.length} versions, the last whole one is usually meant.`}{it!.short ? ' This one is perhaps shortened: if so, ask for the whole code.' : w.list.slice(w.at + 1).some(x => x.short) && ' One after it is perhaps shortened, so this may be older.'}{changed(w)}</span>
          {versions(w)}
          {gone.length > 0 && <div className="k-gone"><span role="alert">{goneText(gone)}</span><div className="k-seg" role="group" aria-label="What goes">{([...(moves ? [['move', wires > 1 ? 'Yes, move the wires' : wires ? 'Yes, move the wire' : 'Yes, move the value']] : []), ['keep', gone.length > 1 ? 'Keep them' : `Keep ${gone[0]!.name}`], ['drop', 'Go on without']] as [Way, string][]).map(([x, t]) => <button key={x} aria-pressed={way === x} onClick={() => choose(x)}>{t}</button>)}</div></div>}
          {o!.fault && <span className="k-why">{o!.fault.line && <b>Line {o!.fault.line} </b>}{o!.fault.text}</span>}
          <div className="k-do">{o!.set && <button className={`k-bt ${o!.fault ? '' : 'k-main'}`} onClick={useIt}>{o!.fault ? 'Use it anyway' : 'Use it'}</button>}{(it!.short || o!.fault) && <button className={`k-bt ${o!.fault ? 'k-main' : ''}`} onClick={() => edit(it!.code)}>Edit it</button>}<button className="k-bt" onClick={leaveIt}>Leave it</button></div>
        </div>
          : mending ? <div className="k-say k-open" role="group" aria-label="The answer that you edit"><span role="status">What stands here is not in use yet.{changed(mending)}</span>{versions(mending)}<button className="k-bt k-main" onClick={() => { apply('use'); again(); }}>Use it</button><button className="k-bt" onClick={leaveIt}>Leave it</button></div>
          : other ? <div className="k-say" role="status"><span>The code was changed elsewhere while you were writing. This is yours, and it is not in use.</span><button className="k-bt" onClick={() => { held.current = false; const t = s.takeOther(); show(t); setSeen(t); keep(); again(); }}>Show the other</button><button className="k-bt k-main" onClick={() => { apply('anyway'); again(); }}>Use mine</button></div>
          : held.current && draft ? <div className="k-say" role="status"><span>What stands here is not in use yet.</span><button className="k-bt" onClick={() => { held.current = false; const t = s.takeOther(); show(t); setSeen(t); keep(); again(); }}>Show what is in use</button><button className="k-bt k-main" onClick={() => { apply('use'); again(); }}>Use it</button></div>
          : s.aside.length ? <div className="k-say" role="status"><span>This is the other code. Yours was put aside.</span><button className="k-bt" onClick={() => { const t = s.aside.at(-1)!; s.aside = s.aside.slice(0, -1); s.away(); s.other = null; write(t); held.current = s.draft; keep(); again(); }}>Bring mine back</button><button className="k-ic" aria-label="Close" onClick={() => { s.aside = s.aside.slice(0, -1); keep(); again(); }}><Sign of="close" /></button></div>
          : own && !isBad(own) ? <div className="k-say" role="status"><span>This code brings its own pins.</span><button className="k-bt k-main" onClick={() => { apply('use'); again(); }}>Take them</button></div> : null}
        {page && !off && !w && <div className="k-say k-web" role="status"><span>{page}{plan && !plan.ok && <> It cannot be made to fit without you:</>}</span>{!plan && <button className="k-bt k-main" onClick={suit}>Make it fit</button>}{plan && !plan.ok && <ul>{plan.change.map(c => <li key={c}>{c}</li>)}</ul>}</div>}
        {plan?.ok && <div className="k-say k-fit" role="status"><span>{plan.said.length ? 'It fits now, but not all is as it was:' : 'It fits now.'}</span><button className="k-ic" aria-label="Close" onClick={() => setPlan(null)}><Sign of="close" /></button>{plan.said.length > 0 && <ul>{plan.said.map(c => <li key={c}>{c}</li>)}</ul>}</div>}
        <div className="k-editor" ref={place}>{!s.text.trim() && !off && !w && <div className="k-begin"><p>Begin with one of these, or paste your code.</p><div>{cards}</div></div>}</div>
        <div className="k-foot" role="log" aria-label="Problems">
          {refused && <p className="k-err"><span>{refused}</span></p>}
          {!w && !off && draft && why && !why.pins && !(page && !why.line) && <p className="k-err"><button onClick={() => why.line && go(why.line)}>{why.line && <b>Line {why.line}</b>}<span>{why.text}</span></button>{!off && <button className="k-any" title="Give it to the piece as it is" onClick={() => apply('anyway')}>Use it anyway</button>}</p>}
          {problems.slice(0, 20).map((x, i) => { const n = x.line === undefined ? undefined : moved(x.line); return <p key={i} className={x.level === 'warning' ? 'k-wrn' : 'k-err'}><button onClick={() => n && go(n)}>{n !== undefined && <b>Line {n}</b>}<span>{hint(x.message)}</span></button></p>; })}
          <p className="k-state" data-state={w ? 'draft' : !s.text.trim() ? 'empty' : draft ? 'draft' : faults ? 'fault' : 'used'}>{off ? 'Only to look at' : w || draft ? (w || why || other || refused || held.current ? 'Not in use yet. The picture shows the last code that was.' : 'Writing…') : !s.text.trim() ? 'Empty' : faults ? 'It has a fault while it runs' : 'In use'}</p>
        </div>
      </div>
      <div className="k-divide" role="separator" aria-orientation="vertical" onPointerDown={e => { const x = e.clientX, w = side, el = e.currentTarget; e.preventDefault(); el.setPointerCapture(e.pointerId); const move = (m: PointerEvent) => setSide(Math.round(Math.max(240, Math.min((me.current?.clientWidth ?? 900) * 0.6, w + x - m.clientX)))), up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); }; el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); }} />
      <Picture from={p.picture} width={table ? 16 : p.width} height={table ? 9 : p.height} none={p.noPicture ?? (table ? 'It is seen on the table.' : 'No picture yet')} />
      <div className="k-pins">
        {wrong && <p className="k-bad" role="alert">{`Pins cannot be used: ${wrong}`}{broken && !off && <button className="k-bt" onClick={() => door({ Pins: '' })}>Begin again without pins</button>}</p>}
        {!broken && <Pins pins={pins} lost={page || w ? [] : lost} off={off || !!w} shader={glsl ? { look: asShader, kinds: SHADER_KINDS } : undefined} used={used} onPins={onPins} onRename={onRename} onSay={say} onLine={go} onWrite={t => { setTab('code'); requestAnimationFrame(() => editor.current?.type(t)); }} />}
      </div>
    </div>
    {pop}
  </div>;
}

const MEANS: Record<'three' | 'shader' | 'material', [string, string][]> = {
  three: [['make', 'Runs once. Load files here: assets.texture, assets.gltf, assets.film.'], ['layer', 'Makes your things, and gives them back as group. With a camera, if you like.'], ['update', 'Runs for each image. t and since are the time, in thousandths of a second.'], ['inputs', 'What arrives at the pins now: inputs.Size.'], ['out', "Gives a value to an output: out('Height', 3)."], ['emit', "Fires an event: emit('Tapped')."], ['tap', 'Runs when a finger taps your thing on the table.'], ['random', 'Chance that is the same after a restart. In layer.'], ['stage', 'Size of the picture; stage.paper() is a sheet to draw on.']],
  shader: [['main', 'Runs for each pixel of each image, all at once.'], ['uniform', 'An input of the node. Behind it: its start, and its limits.'], ['uv', 'This pixel, 0 to 1. 0, 0 is the bottom left corner.'], ['time', 'Seconds since the block began.'], ['fragColour', 'The colour you give: red, green, blue, and how much it covers.'], ['texture', 'The colour of a picture at a place: texture(Film, uv).'], ['1.0', 'Numbers have a point: 1.0 and not 1.']],
  material: [['main', 'Says what the surface is made of, at each pixel.'], ['push', 'Your function: where each point of the surface goes.'], ['uniform', 'An input of the node. Behind it: its start, and its limits.'], ['at', 'The place on the shape.'], ['normal', 'Shows outwards from the surface.'], ['time', 'Seconds since the block began.'], ['colour', 'You set it, and glow, roughness, metalness, opacity.'], ['1.0', 'Numbers have a point: 1.0 and not 1.']],
};
/** As the editor hears them: `Mod-` is ⌘ on a Mac. What fits here is Ctrl there too, for ⌘Space belongs to the Mac. */
const KEYS = /^(Mac|iP)/.test(globalThis.navigator?.platform ?? '') ? ['⌃Space', '⌘Enter', '⌘F'] : ['Ctrl+Space', 'Ctrl+Enter', 'Ctrl+F'];
const Help = ({ of }: { of: keyof typeof MEANS }) => <><h2>What the words mean</h2><dl>{MEANS[of].map(([w, t]) => <div key={w}><dt>{w}</dt><dd>{t}</dd></div>)}</dl><p className="k-mute">{KEYS[0]}: what fits here. {KEYS[1]}: use it now. {KEYS[2]}: find.</p></>;
