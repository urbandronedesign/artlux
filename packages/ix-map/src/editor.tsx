// One projector: its whole light, the picture bent inside it, and points to take. What one drags goes out at every step, so the real projector shows it at the same time.
// Drawn by the same code as the projector windows of ArtLux Show; the engine draws the same (engine/artlux-engine/tests, parity).
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { inputOf, inputsOf, MAX_PIECES, PICTURE } from '@artlux/ix-contracts';
import type { Mapping, Piece } from '@artlux/ix-contracts';
import { afterSplit, duplicate, fit, flip, freePart, isSlice, layBack, newSlice, partOf, putSlice, setInput, setPart, setPicture, takesAll, trySplit, turn as quarter, WIDEST } from './cut.ts';
import type { Grid, Part } from './cut.ts';
import { Pieces } from './list.tsx';
import { Bt, Sign, useFit } from './parts.tsx';
import { addPiece, addShape, addSpot, asMapping, keepInside, moveSpot, onPicture, pieceAt, piecesOf, removePiece, removeSpot, setPiece, shapeLine, shift, withoutMask, write } from './pieces.ts';
import type { Change, Lay } from './pieces.ts';
import { onWall, pointed, pullForm, toOwnCorners, toOwnCurve, wallGrips } from './custom.ts';
import { holed, places, shapeOf, sides } from './forms.ts';
import { pathOf, TOOLS } from './pen.tsx';
import type { Tool } from './pen.tsx';
import { Flat } from './slices.tsx';
import type { Hands } from './slices.tsx';
import { Stack } from './stack.ts';
import type { Sheet } from './stack.ts';
import { ProjectorGL } from './show-view.js';
import { SIDES, band, edgeAt, edges, flat, gridLines, mesh, movePoint, nudge, onProjector, pointName, points, setColour, setEdge, straight, toCorners, toCurve } from './mapping.ts';
import type { Side, Size, Spot } from './mapping.ts';
import { DIM, canFollow, drawTest, follows, testKey, toPng } from './tests.tsx';
import type { Pattern, Test } from './tests.tsx';

/** A test picture for the real output, in its own pixels. `over`: it is bent with the screen, which stays that much darkened behind it. Without it the picture stands alone and straight. */
export type Projected = { png: Uint8Array; over?: number; /** The object it follows, when there are several. */ piece?: string };
/** Rules for the host:
 * - The numbers of `onChange` go into the newest document, and come back as props at once. Several calls with one `gesture` are one step of undo.
 * - Ctrl+Z belongs to the document, except while a number is being written: an input that carries `data-undo="document"` has nothing of its own to undo.
 * - Keys that the editor uses (arrows, Tab, Escape, Delete, F2) do not go further; all others do.
 * - `readOnly` may come at any moment, also in the middle of a drag: what is reached by then stays. */
export interface MapEditorProps {
  /** Which screen it is. Another one begins afresh: nothing that was held or half drawn goes over to it. Absent: the name says it. */
  id?: string;
  name: string;
  /** The pixels of the projector: of its monitor in full screen, of its window otherwise. */
  raster: Size;
  /** The picture before it is cut and bent: of the screen, or, when there are `pieces`, of one INPUT. Asked at each drawing, once for each input. */
  picture(input?: string): TexImageSource | null;
  /** How many pixels it has before it is cut. Absent: as many as the screen, `own`. */
  pictureSize?: Size;
  /** The size of the screen in the project. Absent: `raster`. */
  own?: Size;
  /** The author wants this picture over several projectors. Absent: no button. */
  onSpread?(): void;
  mapping: Mapping | undefined;
  /** The objects on it, from back to front; absent when it is one picture. */
  pieces?: Piece[];
  /** Mapping and objects as they are now, whole; what is absent is not there any more. `editsFor` makes edits of it. Calls with the same `gesture` are one step of undo. */
  onChange(next: Change, gesture: string): void;
  /** Its place among the projectors that are lit, from 0: each has a colour of its own in the test pictures, as in Show, so that one sees on the wall whose light it is. */
  index?: number;
  /** Lets the real output blink for a moment, as in the list of the outputs. Absent: no button. */
  onIdentify?(): void;
  /** A test picture for the real output, or null when there is none any more: also when the editor closes. Absent: no test pictures. */
  onTest?(test: Projected | null): void;
  /** The calibration file in use; its name is shown. Its map replaces corners and curve; edges and colours stay. */
  calibration?: string | null;
  /** The author asks for another file, or for none. Absent: no button. */
  onCalibration?(want: 'choose' | 'remove'): void;
  readOnly?: boolean;
  /** The page *Mapping*: all screens are in the list, and with room the picture and the wall stand side by side. Absent: only this one, in a small place. */
  page?: { screens: { id: string; name: string; /** How many objects it has. */ parts?: number }[]; choose(id: string): void; /** What else there is to say about this screen: at the right, under the tools. Absent: the tools are below. */ details?: ReactNode; /** Below the screens. */ saved?: ReactNode };
}
type Tab = 'aim' | 'slice' | 'shape' | 'mask' | 'overlap' | 'match';
const SQUARE: Spot[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
const empty = document.createElement('canvas'); empty.width = empty.height = 2;

const layOf = ({ mapping, pieces, pictureSize }: MapEditorProps): Lay => ({ mapping, pieces, picture: pictureSize });
/** Where one was on the page *Mapping*: another screen is looked at in the same way. */
let lastTab: Tab | null = null;
/** From here on, in pixels: the tools have a column of their own; the picture and the wall stand side by side. */
const ROOMY = 700, BOTH = 660;
let count = 0;
/** A name for what is one step of undo: a new one for each drag, and for keys and fields after a rest. */
const useGesture = () => {
  const last = useRef({ key: '', at: 0, name: '' });
  return useCallback((key?: string) => { const now = performance.now(), l = last.current; if (!key || l.key !== key || now - l.at > 900) l.name = `map:${++count}`; l.key = key ?? ''; l.at = now; return l.name; }, []);
};
const round = (v: number, n: number) => String(+v.toFixed(n));
interface Grip { take(): void; held(): boolean; drop(): void }
/** A number one can write, or change by dragging its name sideways. */
function Num({ whole, word, value, unit, digits = 0, step, set, off, grip }: { /** Only whole numbers: an arrow is one. */ whole?: boolean; word: string; value: number; unit?: string; digits?: number; step: number; set(v: number, fresh: boolean): void; off?: boolean; /** What the editor holds while a hand pulls a name: one step to undo, and gone when Escape took it back. */ grip: Grip }) {
  const [text, setText] = useState<string | null>(null), from = useRef<{ x: number; v: number } | null>(null);
  const write = () => { if (text !== null) { const v = Number(text.replace(',', '.')); if (text.trim() && Number.isFinite(v) && round(v, digits) !== round(value, digits)) set(v, true); setText(null); } };
  return <label className="m-num"><span onMouseDown={e => e.preventDefault() /* the keys stay with the editor, so that Escape is heard */} onPointerDown={e => { if (off || e.button || grip.held()) return; grip.take(); from.current = { x: e.clientX, v: value }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => { const f = from.current; if (f && grip.held() && e.clientX !== f.x) { f.v += (e.clientX - f.x) * step * (e.altKey ? 0.1 : 1) / 2; f.x = e.clientX; set(f.v, false); } }} onLostPointerCapture={() => { if (from.current) grip.drop(); from.current = null; }}>{word}</span>
    <input disabled={off} inputMode="decimal" data-undo={text === null ? 'document' : undefined} value={text ?? round(value, digits)} onFocus={e => e.currentTarget.select()} onChange={e => setText(e.target.value)} onBlur={write}
      onKeyDown={e => { if (e.key === 'Enter') { write(); e.currentTarget.select(); } else if (e.key === 'Escape' && text !== null) { e.stopPropagation(); setText(null); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setText(null); set(value + (e.key === 'ArrowUp' ? 1 : -1) * (whole ? 1 : step * (e.shiftKey ? 10 : e.altKey ? 0.1 : 1)), false); } }} />{unit && <i>{unit}</i>}</label>;
}

export const MapEditor = (props: MapEditorProps) => <Editor key={props.id ?? props.name} {...props} />;
function Editor(props: MapEditorProps) {
  const { name, raster, mapping, pieces, onTest, readOnly, page } = props, lay = layOf(props), screen = props.own ?? raster, pic = props.pictureSize ?? screen, calibration = pieces ? null : props.calibration;
  const [tab, setTab] = useState<Tab>(() => (!page ? 'shape' : lastTab ?? (pieces || mapping || props.calibration ? 'shape' : 'slice'))), [taken, setTaken] = useState(0), [test, setTest] = useState<Test | null>(null), [follow, setFollow] = useState(false), [draft, setDraft] = useState<{ piece: string; m: Mapping } | null>(null);
  const [chosen, setChosen] = useState(PICTURE), [pen, setPen] = useState<{ shape: number | null; spots: Spot[] } | null>(null), [tip, setTip] = useState<Spot | null>(null), [spot, setSpot] = useState<[number, number] | null>(null), [cut, setCut] = useState(false), [grid, setGrid] = useState<Grid | null>(null), [sizes, setSizes] = useState(false), [tool, setTool] = useState<Tool | null>(null), [no, setNo] = useState(''), /* A curved shape, taken by its corners: it keeps its curve. */ [whole, setWhole] = useState(false), hands = useRef<Hands>(null);
  const root = useRef<HTMLDivElement>(null), views = useRef<HTMLDivElement>(null), [room, setRoom] = useState({ root: 0, views: 0 }), [draws, setDraws] = useState(false), [lost, setLost] = useState(false);
  const stage = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), top = useRef<HTMLCanvasElement>(null), drag = useRef<{ piece: string; from: Mapping; now: Mapping; name: string; at: Spot; id: number; move(m: Mapping, by: Spot): Mapping } | null>(null);
  const gesture = useGesture(), fixed = !!readOnly, list = piecesOf(lay);
  // One that is gone, or has another name now: the one in front.
  const sel = list.some(p => p.name === chosen) ? chosen : list.at(-1)!.name, m = draft?.piece === sel ? draft.m : asMapping(lay, sel), mine = list.find(p => p.name === sel)!, input = inputOf(mine), part = partOf(mine), own = calibration ? null : shapeOf(mine);
  const roomy = !!page?.details && room.root >= ROOMY, both = !!page && !calibration && room.views >= BOTH, filed = !!page && !!calibration, now = both && tab === 'shape' ? 'slice' : filed && tab === 'slice' ? 'shape' : tab, cutting = now === 'slice' && !calibration, flatHere = both || cutting, wallHere = both || !cutting, box = useFit(stage, raster, wallHere);
  const latest = useRef({ m, sel, props, test, box }); latest.current = { m, sel, props, test, box };
  const change = useCallback((next: Mapping, by: string, piece = latest.current.sel) => {
    const l = latest.current;
    // A second change may come before the host has drawn the first: it goes on from there.
    if (piece === l.sel) l.m = next;
    l.props.onChange(setPiece(layOf(l.props), piece, next), by);
  }, []);
  const take = (piece: string) => { if (piece === sel) return; setChosen(piece); setTaken(0); setWhole(false); setPen(null); setSpot(null); setNo(''); };
  const does = (next: Change, piece?: string) => { props.onChange(next, gesture()); if (piece) take(piece); };
  const pull = useRef<{ back(): void; name: string; /** What it changed so far: how this object lies, or more than that. */ did?: 'lies' | 'all' } | null>(null), set = (next: Mapping, key?: string) => { if (next === m || fixed) return; if (pull.current) pull.current.did ??= 'lies'; change(next, pull.current?.name ?? gesture(key)); };
  /** Objects or the size of the picture, not only how one lies. */
  const put = (next: Change, key?: string) => { if (pull.current) pull.current.did = 'all'; props.onChange(next, pull.current?.name ?? gesture(key)); };
  const grip: Grip = { take: () => { leave(); const from = latest.current.m, was = layOf(latest.current.props), name = gesture(); pull.current = { name, back: () => { setGrid(grid); const did = pull.current?.did; if (did === 'all') { props.onChange(was, name); setChosen(sel); } else if (did) change(from, name, sel); } }; (light.current ?? root.current?.querySelector<HTMLElement>('.m-flat'))?.focus({ preventScroll: true }); }, held: () => !!pull.current, drop: () => { const p = pull.current, now = layOf(latest.current.props); pull.current = null; /* The only slice takes everything again: the plain picture. */ if (p?.did === 'all' && now.pieces?.length === 1 && takesAll(now.pieces[0]!)) props.onChange(write(now, now.pieces), p.name); } };
  /** What is half written is written first: otherwise the next change would begin without it. */
  const light = useRef<HTMLDivElement>(null), leave = () => { const e = document.activeElement; if (e instanceof HTMLInputElement && root.current?.contains(e)) e.blur(); };

  useLayoutEffect(() => {
    const e = root.current!, v = views.current!, see = () => setRoom(r => (r.root === e.clientWidth && r.views === v.clientWidth ? r : { root: e.clientWidth, views: v.clientWidth })), o = new ResizeObserver(see);
    o.observe(e); o.observe(v); see(); return () => o.disconnect();
    // Again when the column at the right comes or goes: not one picture with the room it had before.
  }, [roomy]);

  // ── the picture ──
  const [round, setRound] = useState(0), falls = useRef<number[]>([]), over = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null), dirty = useRef(true); dirty.current = true;
  useEffect(() => {
    const e = canvas.current; if (!e) return; let gone = false; const away = (x: Event) => { x.preventDefault(); gone = true; dirty.current = true; }; e.addEventListener('webglcontextlost', away);
    let gl: ProjectorGL | null = null, stack: Stack | null = null, next = 0, last = 0, size = '', laid: HTMLCanvasElement | null = null, tries = 0;
    const draw = (now: number) => {
      next = requestAnimationFrame(draw);
      const { m, sel, props, test, box } = latest.current;
      // 30 pictures a second are enough to follow a film here; a hand gets every one.
      if (box.w < 2 || !e.offsetParent || (!dirty.current && now - last < 32)) return;
      last = now; dirty.current = false;
      // The graphics driver began anew, or the card was taken away: everything is made again, on a new canvas. When that goes on, it is said.
      if (gone || stack?.lost) { const at = performance.now(); falls.current = [...falls.current.filter(t => at - t < 30_000), at]; cancelAnimationFrame(next); if (falls.current.length > 5) setLost(true); else setRound(r => r + 1); return; }
      try {
        gl ??= new ProjectorGL(e);
        const dpr = window.devicePixelRatio || 1, s = `${box.w} ${box.h} ${dpr}`; if (s !== size) { gl.setSize(box.w, box.h, dpr); size = s; }
        const aid = test && follows(test) ? over.current?.canvas ?? null : null, many = !!props.pieces, bent = many ? null : aid; if (bent !== laid) { gl.setOverlay(bent); laid = bent; }
        if (many || (m.projMask && !bent)) {
          const file = !many && props.calibration, asked = new Map<string | undefined, TexImageSource | null>(), ask = (of?: string) => { if (!asked.has(of)) asked.set(of, props.picture(of)); return asked.get(of)!; }, sheets = piecesOf(layOf(props)).flatMap((p): Sheet[] => {
            const own = p.name === sel, { softEdge, ...at } = own ? { ...m, ...file && { ...flat(), warp: null } } : p, on = own && aid ? { canvas: aid, dim: DIM } : null, picture = ask(many ? inputOf(p) : undefined) ?? (on && empty);
            return p.hidden || !picture ? [] : [{ picture, ...p.part && picture !== empty && { part: p.part }, m: on ? at : { ...at, softEdge }, ...on && { over: on } }];
          });
          stack ??= new Stack(); gl.draw(stack.draw(sheets, { width: Math.round(box.w * dpr), height: Math.round(box.h * dpr) }, m), { cornerPin: flat().cornerPin, gamma: m.gamma, colorGain: m.colorGain, blackLift: m.blackLift });
        } else gl.draw(props.picture(), { cornerPin: props.calibration ? flat().cornerPin : m.cornerPin, warp: props.calibration ? null : mesh(m), softEdge: m.softEdge, gamma: m.gamma, colorGain: m.colorGain, blackLift: m.blackLift, aa: 4, overlay: bent ? { dim: DIM } : null });
        tries = 0;
      } catch (x) { if (++tries > 3) { console.warn(`The picture of the projector cannot be drawn: ${(x as Error).message}`); cancelAnimationFrame(next); setLost(true); } }
    };
    next = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(next); e.removeEventListener('webglcontextlost', away); gl?.dispose(); stack?.dispose(); };
  }, [round, wallHere]);

  // ── the test picture: drawn once at the real size, for here and for the projector ──
  const goes = test && follows(test) && pieces ? sel : undefined, key = test && testKey(test, name, raster, m, goes, props.index), sent = useRef(false), [ready, setReady] = useState('');
  useEffect(() => {
    if (!test || !key) { over.current = null; setReady(''); if (sent.current) { sent.current = false; latest.current.props.onTest?.(null); } return; }
    let stop = false;
    void drawTest(test, name, raster, latest.current.m, goes, latest.current.props.index).then(async c => {
      if (stop || !c) return;
      over.current = { key, canvas: c }; dirty.current = true; setReady(key);
      const png = latest.current.props.onTest && await toPng(c);
      if (stop || !png) return;
      sent.current = true; latest.current.props.onTest?.({ png, ...follows(test) && { over: DIM }, ...goes !== undefined && { piece: goes } });
    }).catch(x => { if (!stop) console.warn(`The test picture cannot be drawn: ${(x as Error).message}`); });
    return () => { stop = true; };
  }, [key]);
  // The + that was pressed may be gone: the keys go on with the new object.
  const fresh = useRef(false); useLayoutEffect(() => { const row = fresh.current && root.current?.querySelector<HTMLElement>('.m-row[aria-selected=true]'); if (row) { fresh.current = false; row.focus(); } });
  // Never left on the wall by an editor that is gone.
  useEffect(() => () => { if (sent.current) { sent.current = false; latest.current.props.onTest?.(null); } }, []);
  const alone = !!test && !follows(test);
  useEffect(() => { const e = top.current, c = over.current?.canvas; if (!alone || !e || !c || ready !== key) return; e.width = c.width; e.height = c.height; e.getContext('2d')?.drawImage(c, 0, 0); }, [alone, ready, key, wallHere]);

  // ── hands ──
  const place = (e: PointerEvent): Spot => { const r = canvas.current!.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const start = (e: PointerEvent<HTMLElement | SVGElement>, move: (m: Mapping, by: Spot) => Mapping, piece = sel) => {
    if (fixed || e.button || drag.current) return;
    leave(); const from = piece === sel ? latest.current.m : asMapping(layOf(latest.current.props), piece);
    drag.current = { piece, from, now: from, name: gesture(), at: place(e), id: e.pointerId, move }; e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault(); (e.currentTarget as HTMLElement).focus({ preventScroll: true });
  };
  const go = (e: PointerEvent) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    const at = place(e), slow = e.altKey ? 0.1 : 1, next = d.move(d.now, [(at[0] - d.at[0]) * slow, (at[1] - d.at[1]) * slow]); d.at = at;
    if (next !== d.now) { moved.current = true; d.now = next; setDraft({ piece: d.piece, m: next }); change(next, d.name, d.piece); }
  };
  const end = (e?: PointerEvent, back = false) => { const d = drag.current; if (!d || (e && d.id !== e.pointerId)) return; drag.current = null; setDraft(null); if (back && d.now !== d.from) change(d.from, d.name, d.piece); };
  // The public is let in, or the piece is locked, while a hand still holds something.
  useEffect(() => { if (fixed) { end(); pull.current = null; setPen(null); setGrid(null); setTool(null); } }, [fixed]);
  const hand = { onPointerMove: go, onPointerUp: (e: PointerEvent) => end(e), onPointerCancel: (e: PointerEvent) => end(e, true), onLostPointerCapture: (e: PointerEvent) => end(e) };
  const pointKeys = (e: KeyboardEvent, i: number) => {
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Spot>)[e.key]; if (!d || e.ctrlKey || e.metaKey || fixed) return;
    e.preventDefault(); const by = e.shiftKey ? 10 : e.altKey ? 0.1 : 1; set(own ? lay1(m, i, [all[i]![0] + d[0] * by / raster.width, all[i]![1] + d[1] * by / raster.height]) : nudge(m, i, d[0] * by, d[1] * by, raster), `point ${i}`);
  };
  /** Two points on one spot: a click on the one that is already taken takes the other. */
  const was = useRef(-1), moved = useRef(false), below = (i: number, e: HTMLElement) => {
    const here = px(all[i]!), next = [...all.keys()].map(k => (i + 1 + k) % all.length).find(k => { const p = px(all[k]!); return k !== i && Math.hypot(p[0] - here[0], p[1] - here[1]) < 12; });
    if (next !== undefined && !moved.current) (e.parentElement!.querySelectorAll('.m-pt')[next] as HTMLElement).focus();
  };
  // ── a mask: one point after the other, until the first one is taken again ──
  const polys = m.projMask?.polys ?? [], open = pen?.shape != null && polys[pen.shape] ? pen.shape : null, spots = open !== null ? polys[open]! : pen?.spots ?? [];
  const mark = (at: Spot) => {
    const there = onPicture(calibration ? flat() : m)(at[0], at[1], true); if (!there) return;
    const q: Spot = [Math.min(1, Math.max(0, there[0])), Math.min(1, Math.max(0, there[1]))];
    setSpot(null); setNo('');
    // A slice with a shape of its own: what one draws in it becomes a hole, when it is closed.
    if (own) { const p = canvas.current!, b = spots.length > 2 ? bright(spots[0]!) : null; if (b && Math.hypot(b[0] - at[0] * p.clientWidth, b[1] - at[1] * p.clientHeight) < 11) hole(); else setPen({ shape: null, spots: [...spots, q] }); return; }
    if (open !== null) { set(addSpot(m, open, q)); return; }
    // Written from the third point on: before it is no shape, and the wall would go dark.
    const next = [...spots, q]; if (next.length < 3) setPen({ shape: null, spots: next }); else { set(addShape(m, next, !cut)); setPen({ shape: polys.length, spots: [] }); }
  };
  const hole = () => { if (!own) return; const s = holed(own, spots); if (typeof s === 'string') { setNo(s); setPen(null); return; } set({ ...m, projMask: { polys: [s], keep: true } }); setPen(null); };
  const rub = ([s, i]: [number, number]) => { set(removeSpot(m, s, i)); setSpot(null); if ((polys[s]?.length ?? 0) < 4) setPen(null); };
  /** On the light itself: an object is taken and moved, or the mask gets a point. */
  const onLight = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button || drag.current || alone || (e.target as Element).closest('button')) return;
    e.currentTarget.focus({ preventScroll: true }); const at = place(e);
    if (show === 'mask') { if (!fixed) mark(at); e.preventDefault(); return; }
    if (!pieces || !show) return;
    // The one that is taken can be moved also behind another; a click without a movement takes the one in front.
    const front = pieceAt(lay, at), own = onPicture(m)(...at) ? sel : front;
    if (!own) return;
    moved.current = false; press.current = front; if (own !== sel) take(own); if (show === 'shape') start(e, shift, own); else if (front) take(front);
  };
  const press = useRef<string | null>(null), offLight = (e: PointerEvent) => { const was = drag.current?.id === e.pointerId; end(e); if (was && press.current && !moved.current) take(press.current); press.current = null; };
  /** Only what this editor uses is kept from the page around it. */
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && pull.current) { pull.current.back(); pull.current = null; e.stopPropagation(); return; }
    if (tool && flatHere && !(e.target as Element).closest('input')) { if (hands.current?.pen(e)) { e.stopPropagation(); return; } if (e.key === 'Escape') { if (!hands.current?.back()) setTool(null); e.stopPropagation(); return; } }
    if (cutting && !e.defaultPrevented) {
      const at = (s: string) => !!(e.target as Element).closest(s);
      if (e.key === 'Escape' && (hands.current?.back() || grid || sizes || draws)) { setGrid(null); setSizes(false); setDraws(false); e.stopPropagation(); return; }
      if (e.key.toLowerCase() === 'd' && (e.ctrlKey || e.metaKey) && !at('input')) { e.preventDefault(); e.stopPropagation(); if (!fixed) again(); return; }
      if (at('.m-flat') && hands.current?.key(e)) { e.stopPropagation(); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && at('.m-flat')) { e.preventDefault(); e.stopPropagation(); if (!fixed) away(); return; }
    }
    // With both side by side the slices can be taken on every tab.
    if (!cutting && flatHere && (e.target as Element).closest('.m-flat') && (e.key === 'Escape' ? hands.current?.back() : hands.current?.key(e))) { e.stopPropagation(); return; }
    if (e.key === 'Escape' && drag.current) { end(undefined, true); e.stopPropagation(); return; }
    if (pen && (e.key === 'Escape' || (e.key === 'Enter' && !(e.target as Element).closest('input,.m-bt')))) { if (e.key === 'Enter' && own) hole(); else setPen(null); e.stopPropagation(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && !(e.target as Element).closest('input')) { e.stopPropagation(); e.preventDefault(); /* Only where the point is seen: in the other picture nothing of it is chosen. */ if (spot && tab === 'mask' && !fixed && (e.target as Element).closest('.m-light:not(.m-flat)')) rub(spot); return; }
    if (e.key === 'Escape' && test) { setTest(null); e.stopPropagation(); return; }
    if (e.key === 'Tab' || e.key.startsWith('Arrow')) e.stopPropagation();
  };

  const rim = (m: Pick<Mapping, 'cornerPin' | 'warp'>, s: Spot[]) => { const on = sides(s); return on.length === s.length ? pathOf(shapeLine(m, s), box) : on.map(i => pathOf(shapeLine(m, [s[i]!, s[(i + 1) % s.length]!]).slice(0, m.warp ? 13 : 2), box, true)).join(''); };
  const px = (p: Spot): Spot => [p[0] * box.w, p[1] * box.h], line = (l: Spot[]) => l.map(p => px(p).map(v => v.toFixed(1)).join(',')).join(' ');
  /** A handle stands on its point, also beside the light. Where the view ends it waits at the rim, drawn broken; taken there, the point comes under the hand. */
  const seen = (q: Spot) => { const [x, y] = px(q), e = stage.current, a = Math.max(0, ((e?.clientWidth ?? 0) - box.w) / 2 - 8), b = Math.max(0, ((e?.clientHeight ?? 0) - box.h) / 2 - 8), X = Math.min(box.w + a, Math.max(-a, x)), Y = Math.min(box.h + b, Math.max(-b, y)); return { x: X, y: Y, out: Math.hypot(X - x, Y - y) > 1 }; };
  /** A slice with a shape of its own is pulled by the points of that shape. */
  const grips = own && wallGrips(m, own, whole), all = grips ? onWall(m, grips.map(i => own![i]!)) : points(m), /** As far as it can go, and why it goes no further. */ pullTo = (n: Mapping, k: number, to: Spot) => {
    const next = pullForm(n, own!, k, to, whole), [x, y] = onWall(next, own!)[k]!, off = (v: number, to: number, px: number) => v >= 0 && v <= 1 && Math.abs(v - Math.min(1, Math.max(0, to))) * px > 2;
    setNo(off(x, to[0], raster.width) || off(y, to[1], raster.height) ? 'No further: the picture would fold' : ''); return next;
  }, lay1 = (n: Mapping, i: number, to: Spot) => (grips ? pullTo(n, grips[i]!, to) : movePoint(n, i, to)), nameOf = (i: number) => (grips ? `Point ${i + 1}` : pointName(m, i)), one = Math.min(taken, all.length - 1), p = all[one]!, e = edges(m), mid = onProjector(m), show = now === 'slice' ? 'shape' : now === 'shape' || now === 'overlap' || now === 'mask' ? now : '';
  const hidden = alone || (!!calibration && tab !== 'mask'), lies = calibration ? flat() : m, bright = (p: Spot): Spot => { const [x, y] = onProjector(lies)(p[0], p[1]); return [x * box.w, y * box.h]; };
  /** On the tab *Cut* the hand changes parts, not the light. */
  const cutTo = (r: Part, key?: string) => {
    if (fixed || r.every((v, i) => Math.abs(v - part[i]!) < 1e-9)) return;
    if (!takesAll(mine) || own) { put(setPart(lay, sel, r, !!pull.current), key); return; }
    const next = newSlice(lay, input, r, sel); if (next) { put(putSlice(lay, next.slice, next.instead, !!pull.current), key); setChosen(next.slice.name); }
  };
  const again = () => { const next = duplicate(lay, sel); if (next) { const { name: piece, ...change } = next; does(change, piece); } };
  const away = () => { const next = isSlice(mine) && removePiece(lay, sel), i = list.indexOf(mine); if (next) does(next, (list[i - 1] ?? list[i + 1])?.name); };
  const another = () => { const next = newSlice(lay, input, freePart(lay, input), sel, !!pieces); if (next) { does(putSlice(lay, next.slice, next.instead), next.slice.name); fresh.current = true; } };
  const object = () => { const next = addPiece(lay); if (!next) return; const { name: piece, ...change } = next; does(change, piece); fresh.current = true; turn('shape'); /* It has no picture yet: so that one sees on the wall where it is. */ if (onTest) { setFollow(true); setTest({ pattern: 'grid', follow: true }); } };
  const plus = cutting ? another : object;
  const pick = (pattern: Test['pattern'], bent = follow) => setTest(t => t?.pattern === pattern ? null : { pattern, follow: bent });
  /** A picture that stands alone hides what one came to change. */
  const turn = (t: Tab) => { setTab(t); if (page) lastTab = t; setDraws(false); setTool(null); setNo(''); setPen(null); setSpot(null); setGrid(null); setSizes(false); if (alone && t !== 'aim' && t !== 'match') setTest(null); };
  const inputs = inputsOf([...list].reverse());
  const tools: Record<Tab, ReactNode> = {
    aim: <>
      {([['grid', 'Grid'], ['blend', 'Blend'], ['focus', 'Focus'], ['grey', 'Greys'], ['bars', 'Bars'], ['checker', '1:1'], ['white', 'White'], ['black', 'Black']] as [Pattern, string][]).map(([k, word]) => <Bt key={k} sign={k} word={word} on={test?.pattern === k} off={!onTest} act={() => pick(k)} />)}
      {props.onIdentify && <Bt sign="name" word="Identify" act={() => props.onIdentify!()} />}
      <label className="m-tick"><input type="checkbox" checked={follow} disabled={!onTest || (!!test && !canFollow(test.pattern))} onChange={x => { const on = x.target.checked; setFollow(on); setTest(t => t && { ...t, follow: on }); }} />Follow the warp</label>
    </>,
    slice: calibration ? <span className="m-file"><Sign of="file" />Not with a calibration file</span> : grid ? <>
      {(['columns', 'rows'] as const).map(k => <Num key={k} grip={grip} word={k === 'columns' ? 'Columns' : 'Rows'} step={0.1} value={grid[k]} set={v => setGrid({ ...grid, [k]: Math.min(MAX_PIECES, Math.max(1, Math.round(v))) })} whole />)}
      <Num grip={grip} word="Overlap" unit="%" digits={1} step={0.5} value={grid.overlap * 100} set={v => setGrid({ ...grid, overlap: Math.min(0.5, Math.max(0, v / 100)) })} />
      <Bt sign="done" word={afterSplit(lay, grid) > MAX_PIECES ? `${MAX_PIECES} at most` : `Split into ${grid.columns * grid.rows}`} off={fixed || afterSplit(lay, grid) > MAX_PIECES || grid.columns * grid.rows < 2} act={() => { const next = trySplit(lay, sel, grid, pic); if (typeof next === 'string') { hands.current?.say(next); return; } const { name: piece, ...change } = next; does(change, piece); setGrid(null); }} />
      <Bt sign="away" word="Cancel" act={() => setGrid(null)} />
    </> : sizes ? <>
      {(['width', 'height'] as const).map(k => <Num key={k} grip={grip} word={k === 'width' ? 'Width' : 'Height'} unit="px" step={1} value={pic[k]} off={fixed} set={(v, f) => put(setPicture(lay, { ...pic, [k]: Math.min(WIDEST, v) }, screen), f ? undefined : k)} />)}
      <Bt sign="reset" word="As the screen" on={!props.pictureSize} off={fixed || !props.pictureSize} act={() => put(setPicture(lay, undefined, screen))} />
      <Bt sign="done" word="Done" act={() => setSizes(false)} />
    </> : <>
      <span className="m-draw" role="group" aria-label="Draw">{TOOLS.map(([k, word, sign, title]) => <Bt key={k} sign={sign} word={word} title={k === 'line' ? 'Cut a slice in two along a line' : `Draw a slice: ${word.toLowerCase()}. ${title}`} on={tool === k} off={fixed || (list.length >= MAX_PIECES && !(list.length === 1))} act={() => { setDraws(false); setTool(t => (t === k ? null : k)); root.current?.querySelector<HTMLElement>('.m-flat')?.focus({ preventScroll: true }); }} />)}</span>
      {(['X', 'Y', 'W', 'H'] as const).map((k, i) => { const n = i % 2 ? pic.height : pic.width; return <Num key={k} grip={grip} word={k} unit="px" digits={1} step={1} value={part[i]! * n} off={fixed} set={(v, f) => { const r = [...part] as Part; r[i] = i > 1 ? Math.min(1 - r[i - 2]!, Math.max(1e-3, v / n)) : v / n; cutTo(fit(r), f ? undefined : k); }} />; })}
      {inputs.length > 1 && <label className="m-pick"><span>Picture</span><select value={input} disabled={fixed} onChange={e => { const { name: piece, ...next } = setInput(lay, sel, e.target.value); does(next, piece); }}>{inputs.map(i => <option key={i}>{i}</option>)}</select></label>}
      <Bt sign="split" word="Split…" off={fixed || list.length > MAX_PIECES - 1} act={() => setGrid({ columns: 2, rows: 1, overlap: 0 })} />
      {!own && isSlice(mine) && <Bt sign="points" word="Points" title="Points of its own: pull each one, and add more" off={fixed} act={() => { const next = pointed(mine); if (typeof next === 'string') hands.current?.say(next); else put(putSlice(lay, next, undefined, true)); }} />}
      {pieces && <Bt sign="copy" word="Duplicate" off={fixed || list.length >= MAX_PIECES} act={again} />}
      <Bt sign="size" word={`${pic.width} × ${pic.height}`} title="How many pixels the picture has before it is cut" off={fixed} act={() => setSizes(true)} />
      {props.onSpread && <Bt sign="spread" word="Spread…" title="One picture over several projectors" off={fixed} act={props.onSpread} />}
    </>,
    shape: calibration ? <>
      <span className="m-file"><Sign of="file" />{calibration}</span>
      {props.onCalibration && !readOnly && <Bt sign="reset" word="Remove" act={() => props.onCalibration!('remove')} />}
    </> : <>
      <span className="m-seg" role="group"><Bt sign="corners" word="Corners" on={!m.warp || (!!own && whole)} title={own && m.warp ? 'Four points move it as a whole; its curve stays. Reset makes it straight' : undefined} off={fixed} act={() => { setTaken(0); setWhole(true); set(own ? toOwnCorners(m, own) : toCorners(m)); }} /><Bt sign="curve" word="Curve" on={!!m.warp && !(own && whole)} off={fixed} act={() => { setTaken(0); setWhole(false); set(own ? toOwnCurve(m, own) : toCurve(m)); }} /></span>
      {(!m.warp || own) && <span className="m-who">{nameOf(one)}</span>}
      <Num grip={grip} word="X" unit="px" digits={1} step={1} value={p[0] * raster.width} off={fixed} set={(v, f) => set(lay1(m, one, [v / raster.width, p[1]]), f ? undefined : 'x')} />
      <Num grip={grip} word="Y" unit="px" digits={1} step={1} value={p[1] * raster.height} off={fixed} set={(v, f) => set(lay1(m, one, [p[0], v / raster.height]), f ? undefined : 'y')} />
      <Bt sign="reset" word="Reset" title={takesAll(mine) ? undefined : 'Back to where it lies in the picture'} off={fixed} act={() => set(takesAll(mine) ? straight(m) : m.warp && !(own && whole) ? own ? toOwnCurve(layBack(m, mine), own) : toCurve(layBack(m, mine)) : layBack(m, mine))} />
      {!takesAll(mine) && <Bt sign="fill" word="Fill" title="Over the whole light" off={fixed} act={() => set(straight(m))} />}
      {pieces && <><Bt sign="turn" word="Turn" title="A quarter to the right" off={fixed} act={() => set(quarter(m, raster))} /><span className="m-seg" role="group"><Bt sign="flip" word="Flip" title="Flip: left and right" off={fixed} act={() => set(flip(m, true))} /><Bt sign="flop" word="" title="Flip: top and bottom" off={fixed} act={() => set(flip(m, false))} /></span></>}
      {pieces && props.calibration && <><span className="m-file" title="Not used with several objects"><Sign of="file" /><s>{props.calibration}</s></span>{props.onCalibration && !readOnly && <Bt sign="reset" word="Remove" act={() => props.onCalibration!('remove')} />}</>}
      {props.onCalibration && !readOnly && !pieces && <Bt sign="file" word="Calibration file…" act={() => props.onCalibration!('choose')} />}
    </>,
    mask: own ? <>
      <span className="m-who" role="status">{no || (pen ? 'Click the first point to close' : 'Click around what stays dark')}</span>
      {pen && <Bt sign="done" word="Close the shape" off={spots.length < 3} act={hole} />}
      <Bt sign="reset" word="Reset" title="Without its shape: a rectangle again" off={fixed} act={() => { setPen(null); setNo(''); set(withoutMask(m)); }} />
    </> : <>
      <span className="m-seg" role="group">{([[false, 'Keep', 'Only what is inside the shapes is lit'], [true, 'Cut', 'What is inside the shapes stays dark']] as [boolean, string, string][]).map(([c, word, title]) => <Bt key={word} sign={c ? 'cut' : 'keep'} word={word} title={title} on={(m.projMask ? !m.projMask.keep : cut) === c} off={fixed} act={() => { setCut(c); if (m.projMask) set(keepInside(m, !c)); }} />)}</span>
      {pen ? <Bt sign="done" word="Close the shape" off={spots.length < 3} act={() => setPen(null)} /> : !polys.length && <span className="m-who">Click around it</span>}
      <Bt sign="reset" word="Reset" off={fixed || (!polys.length && !pen)} act={() => { setPen(null); setSpot(null); if (polys.length) set(withoutMask(m)); }} />
    </>,
    overlap: <>
      {SIDES.map(s => <Num key={s} grip={grip} word={s[0]!.toUpperCase() + s.slice(1)} unit="%" digits={1} step={0.5} value={e[s] * 100} off={fixed} set={(v, f) => set(setEdge(m, s, v / 100), f ? undefined : s)} />)}
      <Num grip={grip} word="Falloff" digits={2} step={0.05} value={e.gamma} off={fixed} set={(v, f) => set(setEdge(m, 'gamma', v), f ? undefined : 'falloff')} />
      <Bt sign="blend" word="Test" title="Show the overlap on the projector" on={test?.pattern === 'blend'} off={!onTest} act={() => pick('blend', true)} />
      <Bt sign="reset" word="Reset" off={fixed} act={() => { const { softEdge: _, ...rest } = m; set(rest); }} />
    </>,
    match: <>
      <Num grip={grip} word="Gamma" digits={2} step={0.02} value={m.gamma ?? 1} off={fixed} set={(v, f) => set({ ...m, gamma: Math.min(4, Math.max(0.2, v)) }, f ? undefined : 'gamma')} />
      {(['colorGain', 'blackLift'] as const).map(what => <span key={what} className="m-three"><b>{what === 'colorGain' ? 'Light' : 'Black'}</b>{['R', 'G', 'B'].map((c, i) => <Num key={c} grip={grip} word={c} unit="%" digits={1} step={what === 'colorGain' ? 1 : 0.2} value={(m[what]?.[i] ?? (what === 'colorGain' ? 1 : 0)) * 100} off={fixed} set={(v, f) => set(setColour(m, what, i, v / 100), f ? undefined : what + i)} />)}</span>)}
      <Bt sign="grey" word="Test" title="Show greys on the projector" on={test?.pattern === 'grey'} off={!onTest} act={() => pick('grey')} />
      <Bt sign="reset" word="Reset" off={fixed} act={() => { const { gamma: _g, colorGain: _c, blackLift: _b, ...rest } = m; set(rest); }} />
    </>,
  };
  const tabs = <div className="m-tabs" role="tablist">{([['aim', 'Aim', 'Test pictures, to hang, turn and focus the projector'], ...(both ? [['slice', 'Slices', 'The parts of the picture, and where they lie']] : filed ? [] : [['slice', 'Cut', 'Which part of the picture']]), ...(both ? [] : [['shape', 'Shape', 'Corners and curves: the picture on the real thing']]), ['mask', 'Mask', 'Only a part of the picture'], ['overlap', 'Overlap', 'Soft edges, where two projectors meet'], ['match', 'Match', 'Brightness and colours, equal on all projectors']] as [Tab, string, string][]).map(([t, word, title]) => <button key={t} type="button" role="tab" aria-selected={now === t} aria-label={word} title={title} onClick={() => turn(t)}><Sign of={t} /><span className="m-w">{word}</span></button>)}
    {test && <button type="button" className="m-lit" aria-label="Take the test picture away" title="A test picture is on the projector. Click: away" onClick={() => setTest(null)}><i /><span className="m-w">Test picture</span><Sign of="away" /></button>}
    {!page && !readOnly && !pieces && !cutting && <button type="button" className="m-add" aria-label="Another object" title={calibration ? 'Not with a calibration file' : 'Another object'} disabled={!!calibration} onClick={plus}><Sign of="add" /></button>}</div>;
  const panel = <div className={`m-now${now === 'aim' ? ' m-aim' : ''}`} role="tabpanel">{both && now === 'slice' && !grid && !sizes ? <><h5>From the picture</h5>{tools.slice}<h5>On the wall</h5>{tools.shape}</> : tools[now]}</div>;
  // On *Cut* also for one picture: the first slice must not move the light under the hand that draws it.
  const objects = (pieces || cutting || page) && <Pieces lay={lay} sel={sel} take={take} does={does} fixed={fixed} dim={now === 'match'} word={cutting ? 'Another slice' : 'Another object'} add={!page && list.length < MAX_PIECES ? plus : undefined} />;
  const sliced = !!pieces?.some(isSlice), full = fixed || !!calibration || list.length >= MAX_PIECES;
  return <div className={`ixm${page ? ' m-page' : ''}${roomy ? ' m-roomy' : ''}`} ref={root} onKeyDown={keys}>
    {roomy && tabs}
    <div className="m-body">
    {page ? <div className="m-screens">{page.screens.map(s => <Fragment key={s.id}><button type="button" className="m-screen" aria-current={s.id === props.id || undefined} title={s.name} onClick={() => { if (s.id !== props.id) page.choose(s.id); }}><Sign of="screen" /><span className="m-name">{s.name}</span>{s.id !== props.id && !!s.parts && <i>{s.parts}</i>}</button>
      {s.id === props.id && <div className="m-its">{objects}{!readOnly && <div className="m-plus"><Bt sign="add" word="Slice" title={calibration ? 'Not with a calibration file' : 'Another slice of this picture'} off={full} act={another} /><Bt sign="add" word="Picture" title={calibration ? 'Not with a calibration file' : 'Another picture on this screen, with a wire of its own'} off={full} act={object} /></div>}</div>}</Fragment>)}{page.saved}</div> : objects}
    <div className="m-views" ref={views}>
    {flatHere && <Flat ref={hands} lay={lay} sel={sel} input={input} size={pic} fixed={fixed} grid={grid} tool={now === 'slice' ? tool : null} used={() => setTool(null)} told={!!page} take={take} put={(next, by) => { leave(); setDraws(false); props.onChange(next, by); }} gesture={gesture} picture={props.picture}
      says={page && <><b>From the picture</b>{tool && now === 'slice' ? <span role="status">{TOOLS.find(t => t[0] === tool)![3]}</span> : !sliced ? <span>Drag over the part you want</span> : !both && <span><button type="button" className="m-link" onClick={() => turn('shape')}>Shape</button> bends the chosen slice</span>}</>}>
      {page && !sliced && !fixed && !grid && !sizes && !draws && !tool && <div className="m-card"><p>Cut the picture into slices, and bend each one.</p><Bt sign="slice" word="Draw a slice" act={() => { setDraws(true); if (!cutting) turn('slice'); setDraws(true); }} /><Bt sign="split" word="Split…" act={() => { turn('slice'); setGrid({ columns: 2, rows: 1, overlap: 0 }); }} /></div>}
      {draws && !sliced && !tool && <p className="m-hint">Drag over the part you want</p>}
    </Flat>}
    {wallHere && <section className="m-view">{page && <header><b>On the wall</b>{calibration ? <span>The calibration file says where it lies. Slices need it removed.</span> : show === 'shape' && (no ? <span role="status">{no}</span> : own && places(own).length > 4 ? <span>{m.warp && !whole ? 'Pull a point of the chosen slice' : <>Four points hold it. <button type="button" className="m-link" disabled={fixed} onClick={() => { setTaken(0); setWhole(false); set(toOwnCurve(m, own)); }}>Curve</button> pulls every point</>}</span> : <span>{sliced ? 'Pull a corner of the chosen slice' : 'Pull a corner to bend the picture'}</span>)}</header>}
    <div className="m-stage" ref={stage}>
      <div className={`m-light m-wall${show === 'mask' && !fixed ? ' m-draws' : ''}`} ref={light} tabIndex={-1} style={{ width: box.w, height: box.h }} onPointerDown={onLight} onPointerMove={e => { go(e); if (pen) setTip(place(e)); }} onPointerUp={offLight} onPointerCancel={e => end(e, true)} onLostPointerCapture={e => end(e)}>
        <canvas key={round} ref={canvas} />
        {alone && <canvas ref={top} className="m-top" />}
        {lost && <p className="m-none">No picture here. The projector still follows.</p>}
        {!hidden && box.w > 1 && <svg width={box.w} height={box.h}>
          {own && <clipPath id="m-own"><path clipRule="evenodd" d={pathOf(shapeLine(m, own), box)} /></clipPath>}
          {show && pieces?.map(p => p.name !== sel && !p.hidden && (shapeOf(p) ? <path key={p.name} className="m-other" d={rim(p, shapeOf(p)!)} /> : <polygon key={p.name} className="m-other" points={line(shapeLine(p, SQUARE))} />))}
          {own && show && <path className="m-cut" d={rim(m, own)} />}
          {show === 'mask' && <>{!calibration && <polygon className={`m-other ${polys.length ? 'm-part' : 'm-own'}`} points={line(shapeLine(m, SQUARE))} />}{!own && polys.map((s, k) => <polygon key={k} className="m-cut" points={line(shapeLine(lies, s))} />)}{pen && spots.length > 0 && <polyline className="m-rim" points={[...open === null ? spots.map(bright) : [bright(spots.at(-1)!)], ...tip ? [px(tip)] : []].map(q => q.join(',')).join(' ')} />}</>}
          {show === 'shape' && gridLines(m, m.warp ? 6 : 4).map((l, i) => <polyline key={i} points={line(l)} className={!own && (i < 2 || i > (m.warp ? 11 : 7)) ? 'm-rim' : ''} clipPath={own ? 'url(#m-own)' : undefined} />)}
          {show === 'overlap' && SIDES.map(s => e[s] > 0 && <polygon key={s} className="m-band" clipPath={own ? 'url(#m-own)' : undefined} points={line(band(m, s))} />)}
        </svg>}
        {!hidden && show === 'shape' && all.map((q, i) => { const { x, y, out } = seen(q), lead: Spot = out ? [x / box.w - q[0], y / box.h - q[1]] : [0, 0], says = out ? `${nameOf(i)}, further out` : nameOf(i); return <button key={i} type="button" className={`m-pt${i === one ? ' on' : ''}${out ? ' m-out' : ''}`} aria-label={says} title={says} disabled={fixed} style={{ left: x, top: y }} onFocus={() => setTaken(i)} onClick={x => { if (x.detail && was.current === i) below(i, x.currentTarget); }} onKeyDown={x => pointKeys(x, i)} onPointerDown={x => { was.current = document.activeElement === x.currentTarget ? i : -1; moved.current = false; setTaken(i); if (own) { const from = m, k = grips![i]!; let want: Spot = [q[0] + lead[0], q[1] + lead[1]]; start(x, (n, by) => { want = [want[0] + by[0], want[1] + by[1]]; const to = pullTo(from, k, want); /* It cannot lie there: it waits at the last place that was good. */ return to === from ? n : to; }); return; } let first = lead; start(x, (n, by) => { const o = points(n)[i]!, [a, b] = first; first = [0, 0]; return movePoint(n, i, [o[0] + by[0] + a, o[1] + by[1] + b]); }); }} {...hand} />; })}
        {!hidden && show === 'mask' && pen && open === null && spots.map((q, i) => { const [x, y] = bright(q); return <i key={i} className="m-dot" style={{ left: x, top: y }} />; })}
        {!hidden && show === 'mask' && !own && polys.map((s, k) => s.map((q, i) => { const [x, y] = bright(q), on = spot?.[0] === k && spot[1] === i, first = k === open && !i; let want: Spot = [x / box.w, y / box.h];
          return <button key={`${k} ${i}`} type="button" className={`m-pt${on ? ' on' : ''}${first ? ' m-first' : ''}`} aria-label={`Shape ${k + 1}, point ${i + 1}`} title={first ? 'Close the shape' : undefined} disabled={fixed} style={{ left: x, top: y }} onFocus={() => setSpot([k, i])}
            onPointerDown={v => { v.stopPropagation(); if (first) { setPen(null); } setSpot([k, i]); start(v, (n, by) => { want = [want[0] + by[0], want[1] + by[1]]; const there = onPicture(calibration ? flat() : n)(want[0], want[1], true); return there ? moveSpot(n, k, i, there) : n; }); }} {...hand} />; }))}
        {!hidden && show === 'overlap' && SIDES.map(s => { const wide = s === 'left' || s === 'right', a = s === 'left' || s === 'top' ? e[s] : 1 - e[s], [x, y] = px(wide ? mid(a, 0.5) : mid(0.5, a)); let want: Spot | null = null;
          return <button key={s} type="button" className={`m-pull ${wide ? 'm-wide' : 'm-high'}`} aria-label={`${s} edge`} title={`${s[0]!.toUpperCase()}${s.slice(1)} edge`} disabled={fixed} style={{ left: x, top: y }}
            onKeyDown={x => { const d = (wide ? ({ ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>) : ({ ArrowUp: -1, ArrowDown: 1 } as Record<string, number>))[x.key]; if (!d || fixed) return; x.preventDefault(); set(setEdge(m, s, e[s] + (s === 'left' || s === 'top' ? d : -d) * (x.shiftKey ? 10 : x.altKey ? 0.1 : 1) / (wide ? raster.width : raster.height)), s); }}
            onPointerDown={v => { want = wide ? mid(a, 0.5) : mid(0.5, a); start(v, (n, by) => { want = [want![0] + by[0], want![1] + by[1]]; return setEdge(n, s, edgeAt(n, s, want)); }); }} {...hand} />; })}
      </div>
    </div></section>}
    </div>
    {roomy && <div className="m-right">{panel}<div className="m-about">{page!.details}</div></div>}
    </div>
    {!roomy && <div className="m-tools">{tabs}{panel}</div>}
  </div>;
}
export type { Side };
