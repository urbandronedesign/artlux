// One projector: its whole light, the picture bent inside it, and points to take. What one drags goes out at every step, so the real projector shows it at the same time.
// Drawn by the same code as the projector windows of ArtLux Show; the engine draws the same (engine/artlux-engine/tests, parity).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { PICTURE } from '@artlux/ix-contracts';
import type { Mapping, Piece } from '@artlux/ix-contracts';
import { Pieces } from './list.tsx';
import { Bt, Sign } from './parts.tsx';
import { addPiece, addShape, addSpot, asMapping, keepInside, moveSpot, onPicture, pieceAt, piecesOf, removeSpot, setPiece, shapeLine, shift, withoutMask } from './pieces.ts';
import type { Change } from './pieces.ts';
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
  /** The picture before it is bent: of the screen, or of one of its objects. Asked at each drawing. */
  picture(piece?: string): TexImageSource | null;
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
}
type Tab = 'aim' | 'shape' | 'mask' | 'overlap' | 'match';
const SQUARE: Spot[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
const empty = document.createElement('canvas'); empty.width = empty.height = 2;

let count = 0;
/** A name for what is one step of undo: a new one for each drag, and for keys and fields after a rest. */
const useGesture = () => {
  const last = useRef({ key: '', at: 0, name: '' });
  return useCallback((key?: string) => { const now = performance.now(), l = last.current; if (!key || l.key !== key || now - l.at > 900) l.name = `map:${++count}`; l.key = key ?? ''; l.at = now; return l.name; }, []);
};
const round = (v: number, n: number) => String(+v.toFixed(n));
interface Grip { take(): void; held(): boolean; drop(): void }
/** A number one can write, or change by dragging its name sideways. */
function Num({ word, value, unit, digits = 0, step, set, off, grip }: { word: string; value: number; unit?: string; digits?: number; step: number; set(v: number, fresh: boolean): void; off?: boolean; /** What the editor holds while a hand pulls a name: one step to undo, and gone when Escape took it back. */ grip: Grip }) {
  const [text, setText] = useState<string | null>(null), from = useRef<{ x: number; v: number } | null>(null);
  const write = () => { if (text !== null) { const v = Number(text.replace(',', '.')); if (text.trim() && Number.isFinite(v) && round(v, digits) !== round(value, digits)) set(v, true); setText(null); } };
  return <label className="m-num"><span onMouseDown={e => e.preventDefault() /* the keys stay with the editor, so that Escape is heard */} onPointerDown={e => { if (off || e.button || grip.held()) return; grip.take(); from.current = { x: e.clientX, v: value }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => { const f = from.current; if (f && grip.held() && e.clientX !== f.x) { f.v += (e.clientX - f.x) * step * (e.altKey ? 0.1 : 1) / 2; f.x = e.clientX; set(f.v, false); } }} onLostPointerCapture={() => { if (from.current) grip.drop(); from.current = null; }}>{word}</span>
    <input disabled={off} inputMode="decimal" data-undo={text === null ? 'document' : undefined} value={text ?? round(value, digits)} onFocus={e => e.currentTarget.select()} onChange={e => setText(e.target.value)} onBlur={write}
      onKeyDown={e => { if (e.key === 'Enter') { write(); e.currentTarget.select(); } else if (e.key === 'Escape' && text !== null) { e.stopPropagation(); setText(null); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setText(null); set(value + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : e.altKey ? 0.1 : 1), false); } }} />{unit && <i>{unit}</i>}</label>;
}

export const MapEditor = (props: MapEditorProps) => <Editor key={props.id ?? props.name} {...props} />;
function Editor(props: MapEditorProps) {
  const { name, raster, mapping, pieces, onTest, readOnly } = props, calibration = pieces ? null : props.calibration;
  const [tab, setTab] = useState<Tab>('shape'), [taken, setTaken] = useState(0), [test, setTest] = useState<Test | null>(null), [follow, setFollow] = useState(false), [draft, setDraft] = useState<{ piece: string; m: Mapping } | null>(null);
  const [chosen, setChosen] = useState(PICTURE), [pen, setPen] = useState<{ shape: number | null; spots: Spot[] } | null>(null), [tip, setTip] = useState<Spot | null>(null), [spot, setSpot] = useState<[number, number] | null>(null), [cut, setCut] = useState(false);
  const root = useRef<HTMLDivElement>(null), [box, setBox] = useState({ w: 0, h: 0 }), [lost, setLost] = useState(false);
  const stage = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), top = useRef<HTMLCanvasElement>(null), drag = useRef<{ piece: string; from: Mapping; now: Mapping; name: string; at: Spot; id: number; move(m: Mapping, by: Spot): Mapping } | null>(null);
  const gesture = useGesture(), fixed = !!readOnly, list = piecesOf({ mapping, pieces });
  // One that is gone, or has another name now: the one in front.
  const sel = list.some(p => p.name === chosen) ? chosen : list.at(-1)!.name, m = draft?.piece === sel ? draft.m : asMapping({ mapping, pieces }, sel), latest = useRef({ m, sel, props, test, box }); latest.current = { m, sel, props, test, box };
  const change = useCallback((next: Mapping, by: string, piece = latest.current.sel) => {
    const l = latest.current, { mapping, pieces } = l.props;
    // A second change may come before the host has drawn the first: it goes on from there.
    if (piece === l.sel) l.m = next;
    l.props.onChange(setPiece({ mapping, pieces }, piece, next), by);
  }, []);
  const take = (piece: string) => { if (piece === sel) return; setChosen(piece); setTaken(0); setPen(null); setSpot(null); };
  const does = (next: Change, piece?: string) => { props.onChange(next, gesture()); if (piece) take(piece); };
  const pull = useRef<{ from: Mapping; name: string; piece: string } | null>(null), set = (next: Mapping, key?: string) => { if (next !== m && !fixed) change(next, pull.current?.name ?? gesture(key)); };
  const grip: Grip = { take: () => { leave(); pull.current = { from: latest.current.m, name: gesture(), piece: sel }; light.current?.focus({ preventScroll: true }); }, held: () => !!pull.current, drop: () => { pull.current = null; } };
  /** What is half written is written first: otherwise the next change would begin without it. */
  const light = useRef<HTMLDivElement>(null), leave = () => { const e = document.activeElement; if (e instanceof HTMLInputElement && root.current?.contains(e)) e.blur(); };

  // The light of the projector as large as it fits, with room around it so that a point on its edge can be taken.
  useLayoutEffect(() => {
    const e = stage.current!, fit = () => { const w = Math.max(0, e.clientWidth - 28), h = Math.max(0, e.clientHeight - 28), k = Math.min(w / raster.width, h / raster.height); setBox({ w: Math.floor(raster.width * k), h: Math.floor(raster.height * k) }); };
    const o = new ResizeObserver(fit); o.observe(e); fit();
    return () => o.disconnect();
  }, [raster.width, raster.height]);

  // ── the picture ──
  const [round, setRound] = useState(0), falls = useRef<number[]>([]), over = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null), dirty = useRef(true); dirty.current = true;
  useEffect(() => {
    const e = canvas.current!; let gone = false; const away = (x: Event) => { x.preventDefault(); gone = true; dirty.current = true; }; e.addEventListener('webglcontextlost', away);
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
          const file = !many && props.calibration, sheets = piecesOf(props).flatMap((p): Sheet[] => {
            const own = p.name === sel, { softEdge, ...at } = own ? { ...m, ...file && { ...flat(), warp: null } } : p, on = own && aid ? { canvas: aid, dim: DIM } : null, picture = props.picture(many ? p.name : undefined) ?? (on && empty);
            return p.hidden || !picture ? [] : [{ picture, m: on ? at : { ...at, softEdge }, ...on && { over: on } }];
          });
          stack ??= new Stack(); gl.draw(stack.draw(sheets, { width: Math.round(box.w * dpr), height: Math.round(box.h * dpr) }, m), { cornerPin: flat().cornerPin, gamma: m.gamma, colorGain: m.colorGain, blackLift: m.blackLift });
        } else gl.draw(props.picture(), { cornerPin: props.calibration ? flat().cornerPin : m.cornerPin, warp: props.calibration ? null : mesh(m), softEdge: m.softEdge, gamma: m.gamma, colorGain: m.colorGain, blackLift: m.blackLift, aa: 4, overlay: bent ? { dim: DIM } : null });
        tries = 0;
      } catch (x) { if (++tries > 3) { console.warn(`The picture of the projector cannot be drawn: ${(x as Error).message}`); cancelAnimationFrame(next); setLost(true); } }
    };
    next = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(next); e.removeEventListener('webglcontextlost', away); gl?.dispose(); stack?.dispose(); };
  }, [round]);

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
  useEffect(() => { const e = top.current, c = over.current?.canvas; if (!alone || !e || !c || ready !== key) return; e.width = c.width; e.height = c.height; e.getContext('2d')?.drawImage(c, 0, 0); }, [alone, ready, key]);

  // ── hands ──
  const place = (e: PointerEvent): Spot => { const r = canvas.current!.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const start = (e: PointerEvent<HTMLElement | SVGElement>, move: (m: Mapping, by: Spot) => Mapping, piece = sel) => {
    if (fixed || e.button || drag.current) return;
    leave(); const from = piece === sel ? latest.current.m : asMapping(latest.current.props, piece);
    drag.current = { piece, from, now: from, name: gesture(), at: place(e), id: e.pointerId, move }; e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault(); (e.currentTarget as HTMLElement).focus({ preventScroll: true });
  };
  const go = (e: PointerEvent) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    const at = place(e), slow = e.altKey ? 0.1 : 1, next = d.move(d.now, [(at[0] - d.at[0]) * slow, (at[1] - d.at[1]) * slow]); d.at = at;
    if (next !== d.now) { moved.current = true; d.now = next; setDraft({ piece: d.piece, m: next }); change(next, d.name, d.piece); }
  };
  const end = (e?: PointerEvent, back = false) => { const d = drag.current; if (!d || (e && d.id !== e.pointerId)) return; drag.current = null; setDraft(null); if (back && d.now !== d.from) change(d.from, d.name, d.piece); };
  // The public is let in, or the piece is locked, while a hand still holds something.
  useEffect(() => { if (fixed) { end(); pull.current = null; setPen(null); } }, [fixed]);
  const hand = { onPointerMove: go, onPointerUp: (e: PointerEvent) => end(e), onPointerCancel: (e: PointerEvent) => end(e, true), onLostPointerCapture: (e: PointerEvent) => end(e) };
  const pointKeys = (e: KeyboardEvent, i: number) => {
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Spot>)[e.key]; if (!d || e.ctrlKey || e.metaKey || fixed) return;
    e.preventDefault(); const by = e.shiftKey ? 10 : e.altKey ? 0.1 : 1; set(nudge(m, i, d[0] * by, d[1] * by, raster), `point ${i}`);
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
    setSpot(null);
    if (open !== null) { set(addSpot(m, open, q)); return; }
    // Written from the third point on: before it is no shape, and the wall would go dark.
    const next = [...spots, q]; if (next.length < 3) setPen({ shape: null, spots: next }); else { set(addShape(m, next, !cut)); setPen({ shape: polys.length, spots: [] }); }
  };
  const rub = ([s, i]: [number, number]) => { set(removeSpot(m, s, i)); setSpot(null); if ((polys[s]?.length ?? 0) < 4) setPen(null); };
  /** On the light itself: an object is taken and moved, or the mask gets a point. */
  const onLight = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button || drag.current || alone || (e.target as Element).closest('button')) return;
    e.currentTarget.focus({ preventScroll: true }); const at = place(e);
    if (tab === 'mask') { if (!fixed) mark(at); e.preventDefault(); return; }
    if (!pieces || (tab !== 'shape' && tab !== 'overlap')) return;
    // The one that is taken can be moved also behind another; a click without a movement takes the one in front.
    const front = pieceAt(props, at), own = onPicture(m)(...at) ? sel : front;
    if (!own) return;
    moved.current = false; press.current = front; if (own !== sel) take(own); if (tab === 'shape') start(e, shift, own); else if (front) take(front);
  };
  const press = useRef<string | null>(null), offLight = (e: PointerEvent) => { const was = drag.current?.id === e.pointerId; end(e); if (was && press.current && !moved.current) take(press.current); press.current = null; };
  /** Only what this editor uses is kept from the page around it. */
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && pull.current) { const { from, name, piece } = pull.current; pull.current = null; change(from, name, piece); e.stopPropagation(); return; }
    if (e.key === 'Escape' && drag.current) { end(undefined, true); e.stopPropagation(); return; }
    if (pen && (e.key === 'Escape' || (e.key === 'Enter' && !(e.target as Element).closest('input,.m-bt')))) { setPen(null); e.stopPropagation(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && !(e.target as Element).closest('input')) { e.stopPropagation(); e.preventDefault(); if (spot && tab === 'mask' && !fixed) rub(spot); return; }
    if (e.key === 'Escape' && test) { setTest(null); e.stopPropagation(); return; }
    if (e.key === 'Tab' || e.key.startsWith('Arrow')) e.stopPropagation();
  };

  const px = (p: Spot): Spot => [p[0] * box.w, p[1] * box.h], line = (l: Spot[]) => l.map(p => px(p).map(v => v.toFixed(1)).join(',')).join(' ');
  const all = points(m), one = Math.min(taken, all.length - 1), p = all[one]!, e = edges(m), mid = onProjector(m), show = tab === 'shape' || tab === 'overlap' || tab === 'mask' ? tab : '';
  const hidden = alone || (!!calibration && tab !== 'mask'), lies = calibration ? flat() : m, bright = (p: Spot): Spot => { const [x, y] = onProjector(lies)(p[0], p[1]); return [x * box.w, y * box.h]; };
  const plus = () => { const next = addPiece({ mapping, pieces }); if (!next) return; const { name: piece, ...change } = next; does(change, piece); fresh.current = true; turn('shape'); /* It has no picture yet: so that one sees on the wall where it is. */ if (onTest) { setFollow(true); setTest({ pattern: 'grid', follow: true }); } };
  const pick = (pattern: Test['pattern'], bent = follow) => setTest(t => t?.pattern === pattern ? null : { pattern, follow: bent });
  /** A picture that stands alone hides what one came to change. */
  const turn = (t: Tab) => { setTab(t); setPen(null); setSpot(null); if (alone && t !== 'aim' && t !== 'match') setTest(null); };
  const tools: Record<Tab, ReactNode> = {
    aim: <>
      {([['grid', 'Grid'], ['blend', 'Blend'], ['focus', 'Focus'], ['grey', 'Greys'], ['bars', 'Bars'], ['checker', '1:1'], ['white', 'White'], ['black', 'Black']] as [Pattern, string][]).map(([k, word]) => <Bt key={k} sign={k} word={word} on={test?.pattern === k} off={!onTest} act={() => pick(k)} />)}
      {props.onIdentify && <Bt sign="name" word="Identify" act={() => props.onIdentify!()} />}
      <label className="m-tick"><input type="checkbox" checked={follow} disabled={!onTest || (!!test && !canFollow(test.pattern))} onChange={x => { const on = x.target.checked; setFollow(on); setTest(t => t && { ...t, follow: on }); }} />Follow the warp</label>
    </>,
    shape: calibration ? <>
      <span className="m-file"><Sign of="file" />{calibration}</span>
      {props.onCalibration && !readOnly && <Bt sign="reset" word="Remove" act={() => props.onCalibration!('remove')} />}
    </> : <>
      <span className="m-seg" role="group"><Bt sign="corners" word="Corners" on={!m.warp} off={fixed} act={() => { setTaken(0); set(toCorners(m)); }} /><Bt sign="curve" word="Curve" on={!!m.warp} off={fixed} act={() => { setTaken(0); set(toCurve(m)); }} /></span>
      {!m.warp && <span className="m-who">{pointName(m, one)}</span>}
      <Num grip={grip} word="X" unit="px" digits={1} step={1} value={p[0] * raster.width} off={fixed} set={(v, f) => set(movePoint(m, one, [v / raster.width, p[1]]), f ? undefined : 'x')} />
      <Num grip={grip} word="Y" unit="px" digits={1} step={1} value={p[1] * raster.height} off={fixed} set={(v, f) => set(movePoint(m, one, [p[0], v / raster.height]), f ? undefined : 'y')} />
      <Bt sign="reset" word="Reset" off={fixed} act={() => set(straight(m))} />
      {pieces && props.calibration && <><span className="m-file" title="Not used with several objects"><Sign of="file" /><s>{props.calibration}</s></span>{props.onCalibration && !readOnly && <Bt sign="reset" word="Remove" act={() => props.onCalibration!('remove')} />}</>}
      {props.onCalibration && !readOnly && !pieces && <Bt sign="file" word="Calibration file…" act={() => props.onCalibration!('choose')} />}
    </>,
    mask: <>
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
  return <div className="ixm" ref={root} onKeyDown={keys}>
    <div className="m-body">
    {pieces && <Pieces lay={{ mapping, pieces }} sel={sel} take={take} does={does} fixed={fixed} dim={tab === 'match'} add={list.length < 16 ? plus : undefined} />}
    <div className="m-stage" ref={stage}>
      <div className={`m-light${tab === 'mask' && !fixed ? ' m-draws' : ''}`} ref={light} tabIndex={-1} style={{ width: box.w, height: box.h }} onPointerDown={onLight} onPointerMove={e => { go(e); if (pen) setTip(place(e)); }} onPointerUp={offLight} onPointerCancel={e => end(e, true)} onLostPointerCapture={e => end(e)}>
        <canvas key={round} ref={canvas} />
        {alone && <canvas ref={top} className="m-top" />}
        {lost && <p className="m-none">No picture here. The projector still follows.</p>}
        {!hidden && box.w > 1 && <svg width={box.w} height={box.h}>
          {show && pieces?.map(p => p.name !== sel && !p.hidden && <polygon key={p.name} className="m-other" points={line(shapeLine(p, SQUARE))} />)}
          {show === 'mask' && <>{!calibration && <polygon className={`m-other ${polys.length ? 'm-part' : 'm-own'}`} points={line(shapeLine(m, SQUARE))} />}{polys.map((s, k) => <polygon key={k} className="m-cut" points={line(shapeLine(lies, s))} />)}{pen && spots.length > 0 && <polyline className="m-rim" points={[...open === null ? spots.map(bright) : [bright(spots.at(-1)!)], ...tip ? [px(tip)] : []].map(q => q.join(',')).join(' ')} />}</>}
          {show === 'shape' && gridLines(m, m.warp ? 6 : 4).map((l, i) => <polyline key={i} points={line(l)} className={i < 2 || i > (m.warp ? 11 : 7) ? 'm-rim' : ''} />)}
          {show === 'overlap' && SIDES.map(s => e[s] > 0 && <polygon key={s} className="m-band" points={line(band(m, s))} />)}
        </svg>}
        {!hidden && show === 'shape' && all.map((q, i) => { const [x, y] = px([Math.min(1, Math.max(0, q[0])), Math.min(1, Math.max(0, q[1]))]); return <button key={i} type="button" className={`m-pt${i === one ? ' on' : ''}`} aria-label={pointName(m, i)} title={pointName(m, i)} disabled={fixed} style={{ left: x, top: y }} onFocus={() => setTaken(i)} onClick={x => { if (x.detail && was.current === i) below(i, x.currentTarget); }} onKeyDown={x => pointKeys(x, i)} onPointerDown={x => { was.current = document.activeElement === x.currentTarget ? i : -1; moved.current = false; setTaken(i); start(x, (n, by) => { const o = points(n)[i]!; return movePoint(n, i, [o[0] + by[0], o[1] + by[1]]); }); }} {...hand} />; })}
        {!hidden && show === 'mask' && pen && open === null && spots.map((q, i) => { const [x, y] = bright(q); return <i key={i} className="m-dot" style={{ left: x, top: y }} />; })}
        {!hidden && show === 'mask' && polys.map((s, k) => s.map((q, i) => { const [x, y] = bright(q), on = spot?.[0] === k && spot[1] === i, first = k === open && !i; let want: Spot = [x / box.w, y / box.h];
          return <button key={`${k} ${i}`} type="button" className={`m-pt${on ? ' on' : ''}${first ? ' m-first' : ''}`} aria-label={`Shape ${k + 1}, point ${i + 1}`} title={first ? 'Close the shape' : undefined} disabled={fixed} style={{ left: x, top: y }} onFocus={() => setSpot([k, i])}
            onPointerDown={v => { v.stopPropagation(); if (first) { setPen(null); } setSpot([k, i]); start(v, (n, by) => { want = [want[0] + by[0], want[1] + by[1]]; const there = onPicture(calibration ? flat() : n)(want[0], want[1], true); return there ? moveSpot(n, k, i, there) : n; }); }} {...hand} />; }))}
        {!hidden && show === 'overlap' && SIDES.map(s => { const wide = s === 'left' || s === 'right', a = s === 'left' || s === 'top' ? e[s] : 1 - e[s], [x, y] = px(wide ? mid(a, 0.5) : mid(0.5, a)); let want: Spot | null = null;
          return <button key={s} type="button" className={`m-pull ${wide ? 'm-wide' : 'm-high'}`} aria-label={`${s} edge`} title={`${s[0]!.toUpperCase()}${s.slice(1)} edge`} disabled={fixed} style={{ left: x, top: y }}
            onKeyDown={x => { const d = (wide ? ({ ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>) : ({ ArrowUp: -1, ArrowDown: 1 } as Record<string, number>))[x.key]; if (!d || fixed) return; x.preventDefault(); set(setEdge(m, s, e[s] + (s === 'left' || s === 'top' ? d : -d) * (x.shiftKey ? 10 : x.altKey ? 0.1 : 1) / (wide ? raster.width : raster.height)), s); }}
            onPointerDown={v => { want = wide ? mid(a, 0.5) : mid(0.5, a); start(v, (n, by) => { want = [want![0] + by[0], want![1] + by[1]]; return setEdge(n, s, edgeAt(n, s, want)); }); }} {...hand} />; })}
      </div>
    </div>
    </div>
    <div className="m-tools">
      <div className="m-tabs" role="tablist">{([['aim', 'Aim', 'Test pictures, to hang, turn and focus the projector'], ['shape', 'Shape', 'Corners and curves: the picture on the real thing'], ['mask', 'Mask', 'Only a part of the picture'], ['overlap', 'Overlap', 'Soft edges, where two projectors meet'], ['match', 'Match', 'Brightness and colours, equal on all projectors']] as [Tab, string, string][]).map(([t, word, title]) => <button key={t} type="button" role="tab" aria-selected={tab === t} aria-label={word} title={title} onClick={() => turn(t)}><Sign of={t} /><span className="m-w">{word}</span></button>)}
        {test && <button type="button" className="m-lit" aria-label="Take the test picture away" title="A test picture is on the projector. Click: away" onClick={() => setTest(null)}><i /><span className="m-w">Test picture</span><Sign of="away" /></button>}
        {!readOnly && !pieces && <button type="button" className="m-add" aria-label="Another object" title={calibration ? 'Not with a calibration file' : 'Another object'} disabled={!!calibration} onClick={plus}><Sign of="add" /></button>}</div>
      <div className={`m-now${tab === 'aim' ? ' m-aim' : ''}`} role="tabpanel">{tools[tab]}</div>
    </div>
  </div>;
}
export type { Side };
