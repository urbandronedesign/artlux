// The picture as it comes, flat, and the parts that are cut out of it: drawn, moved, pulled. Where each lies on the wall is a matter of *Shape*.
import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode, Ref } from 'react';
import { cutAlong, formOf, newForm, withForm } from './custom.ts';
import { drawn, gridParts, newSlice, partOf, pullPart, putSlice, readsOf, slicesAt, takesAll, wholeOf, withPart } from './cut.ts';
import type { Grid, Part, Pull } from './cut.ts';
import type { Piece } from '@artlux/ix-contracts';
import { added, dropped, handles, MANY, ofBox, places, pulled, reach, shapeOf, sides, wrongForm } from './forms.ts';
import { useFit } from './parts.tsx';
import { caught, edgeOf, pathOf, Pen, TOOLS } from './pen.tsx';
import type { PenHands, Tool } from './pen.tsx';
import { flat } from './mapping.ts';
import type { Size, Spot } from './mapping.ts';
import { ProjectorGL } from './show-view.js';
import { piecesOf, write } from './pieces.ts';
import type { Change, Lay } from './pieces.ts';

const PULLS: readonly (readonly [Pull, string])[] = [[[-1, -1], 'Top left'], [[0, -1], 'Top'], [[1, -1], 'Top right'], [[1, 0], 'Right'], [[1, 1], 'Bottom right'], [[0, 1], 'Bottom'], [[-1, 1], 'Bottom left'], [[-1, 0], 'Left']];
/** How near a line catches, in pixels of the page, and how far a hand goes before it means it. */
const CATCH = 7, STILL = 4;
export interface Hands { /** Something was held, and is back where it was. */ back(): boolean; /** Arrows: the slice that is taken. */ key(e: KeyboardEvent): boolean; /** What is being drawn hears the keys first. */ pen(e: KeyboardEvent): boolean; /** Why something could not be done, over the picture. */ say(text: string): void }
/** A point of a shape in the hand. */
interface Pulling { id: number; i: number; grips: number[]; from: Piece; form: Spot[]; before: Lay; name: string; at: Spot; by: Spot; last: Spot; /** The last place where it could be. */ ok?: Spot; moved: boolean }
/** It takes the whole picture, and has no shape of its own. */
const plain = (p: Piece) => takesAll(p) && !shapeOf(p);
interface Drag { id: number; /** Null: a new one is drawn. */ pull: Pull | null; from: Piece | undefined; made: { slice: Piece; instead?: string } | null; before: Lay; sel: string; at: Spot; by: Spot; last: Spot; name: string; moved: boolean; /** Taken when nothing moved. */ click: string | undefined }

interface Cutting { lay: Lay; sel: string; /** Whose picture it is. */ input: string; /** Its pixels. */ size: Size; /** On the page. */ box: { w: number; h: number }; fixed: boolean; /** How it would be split. */ grid: Grid | null; /** What is drawn next. Absent: the hand moves what is there, and draws rectangles beside it. */ tool?: Tool | null; used?(): void; /** What the tool does is said above it. */ told?: boolean; take(name: string): void; put(next: Change, gesture: string): void; gesture(key?: string): string; ref?: Ref<Hands> }
/** The picture as it comes, with what is cut out of it. `children`: over it, for one who begins. */
export function Flat({ picture, says, children, ...cut }: Omit<Cutting, 'box'> & { picture(input?: string): TexImageSource | null; says?: ReactNode; children?: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), box = useFit(stage, cut.size), [round, setRound] = useState(0), latest = useRef({ picture, box, of: undefined as string | undefined }); latest.current = { picture, box, of: cut.lay.pieces && cut.input };
  const falls = useRef<number[]>([]), [lost, setLost] = useState(false);
  useEffect(() => {
    const e = canvas.current!; let gl: ProjectorGL | null = null, next = 0, last = 0, size = '', gone = false, tries = 0; const away = (x: Event) => { x.preventDefault(); gone = true; }; e.addEventListener('webglcontextlost', away);
    const draw = (now: number) => {
      next = requestAnimationFrame(draw); const { picture, box, of } = latest.current, dpr = window.devicePixelRatio || 1, s = `${box.w} ${box.h} ${dpr}`;
      // As the wall beside it: enough to follow a film, and at once when its place changes.
      if (box.w < 2 || !e.offsetParent || (s === size && now - last < 32)) return; last = now;
      if (gone) { const at = performance.now(); falls.current = [...falls.current.filter(t => at - t < 30_000), at]; cancelAnimationFrame(next); if (falls.current.length > 5) setLost(true); else setRound(r => r + 1); return; }
      try { gl ??= new ProjectorGL(e); if (s !== size) { gl.setSize(box.w, box.h, dpr); size = s; } gl.draw(picture(of), { cornerPin: flat().cornerPin, aa: 1 }); tries = 0; }
      catch (x) { if (++tries > 3) { console.warn(`The picture cannot be drawn: ${(x as Error).message}`); cancelAnimationFrame(next); setLost(true); } }
    };
    next = requestAnimationFrame(draw); return () => { cancelAnimationFrame(next); e.removeEventListener('webglcontextlost', away); gl?.dispose(); };
  }, [round]);
  return <section className="m-view">{says && <header>{says}</header>}<div className="m-stage" ref={stage}><div className="m-light m-flat" tabIndex={0} style={{ width: box.w, height: box.h }}><canvas key={round} ref={canvas} />{lost && <p className="m-none">No picture here.</p>}{box.w > 1 && <CutStage {...cut} box={box} />}{box.w >= 240 && children}</div></div></section>;
}
function CutStage({ lay, sel, input, size, box, fixed, grid, tool = null, used, told, take, put, gesture, ref }: Cutting) {
  const pen = useRef<PenHands>(null), pull = useRef<Pulling | null>(null), [why, setWhy] = useState(''), fresh = useRef(-1);
  const all = readsOf(lay, input), mine = all.find(p => p.name === sel) ?? all.at(-1), part = mine ? partOf(mine) : null, pane = useRef<HTMLDivElement>(null), drag = useRef<Drag | null>(null), now = useRef(lay); now.current = lay;
  const [lines, setLines] = useState<[number | null, number | null]>([null, null]), others = (not?: string) => readsOf(now.current, input).filter(p => p.name !== not && !plain(p)).map(partOf), forms = (not?: string) => readsOf(now.current, input).filter(p => p.name !== not && !plain(p)).map(formOf);
  const place = (e: PointerEvent): Spot => { const r = pane.current!.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const drop = () => { drag.current = null; setLines([null, null]); };
  const end = () => {
    const d = drag.current; if (!d) return; drop();
    if (!d.moved) { if (d.click) take(d.click); return; }
    // The only one takes everything again: that is the plain picture.
    const l = now.current; if (l.pieces?.length === 1 && takesAll(l.pieces[0]!)) put(write(l, piecesOf(l)), d.name);
  };
  const back = () => { const k = pull.current; if (k) { pull.current = null; setWhy(''); if (k.moved) put(k.before, k.name); return true; } const d = drag.current; if (!d) return false; drop(); if (d.moved) { put(d.before, d.name); take(d.sel); } return true; };
  /** To another part, from a whole picture as a slice of its own. */
  const to = (from: Piece, r: Part, name: string) => {
    if (partOf(from).every((v, i) => Math.abs(v - r[i]!) < 1e-9)) return;
    const next = plain(from) ? newSlice(now.current, input, r, from.name) : { slice: withPart(from, r) }; if (!next) return;
    put(putSlice(now.current, next.slice, next.instead), name); take(next.slice.name);
  };
  const byKey = (e: KeyboardEvent, pull: Pull): boolean => {
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Spot>)[e.key]; if (!d || e.ctrlKey || e.metaKey || !mine) return false;
    e.preventDefault(); if (fixed || drag.current || (!pull[0] && !pull[1] && plain(mine))) return true;
    const by = e.shiftKey ? 10 : e.altKey ? 0.1 : 1; to(mine, pullPart(partOf(mine), pull, [d[0] * by / size.width, d[1] * by / size.height], size).part, gesture(`cut ${pull}`)); return true;
  };
  useImperativeHandle(ref, () => ({ back, key: e => byKey(e, [0, 0]), pen: e => pen.current?.key(e) ?? false, say: setWhy }));
  // ── the points of a shape ──
  const why_ = (form: Spot[], from: Piece) => wrongForm(form, size) ?? (withForm(from, form) ? '' : 'It cannot lie there on the wall');
  /** With the points as they are now. False: it cannot be, and says why. */
  const shaped = (from: Piece, form: Spot[], name: string): boolean => { const no = wrongForm(form, size), next = no ? null : withForm(from, form); setWhy(no ?? (next ? '' : 'It cannot lie there on the wall')); if (next) put(putSlice(now.current, next, undefined, true), name); return !!next; };
  const seize = (e: PointerEvent, i: number, form: Spot[], isNew: boolean) => {
    e.stopPropagation(); if (e.button || drag.current || pull.current || !mine || fixed) return; e.preventDefault(); const at = place(e), k: Pulling = { id: e.pointerId, i, grips: isNew ? places(form) : handles(form), from: mine, form, before: now.current, name: gesture(), at: form[i]!, by: [0, 0], last: at, moved: isNew };
    // The pane holds the hand: the small point under it may be drawn anew.
    pull.current = k; setWhy(''); if (isNew) { fresh.current = i; shaped(mine, form, k.name); } else (e.currentTarget as HTMLElement).focus({ preventScroll: true }); pane.current!.setPointerCapture(e.pointerId);
  };
  const pulls = (e: PointerEvent, k: Pulling) => {
    const at = place(e), slow = e.altKey ? 0.1 : 1; k.by = [k.by[0] + (at[0] - k.last[0]) * slow, k.by[1] + (at[1] - k.last[1]) * slow]; k.last = at; if (!k.moved && Math.hypot(k.by[0] * box.w, k.by[1] * box.h) < 2) return; if (!piecesOf(now.current).some(p => p.name === k.from.name)) { pull.current = null; return; }
    k.moved = true; const to: Spot = [k.at[0] + k.by[0], k.at[1] + k.by[1]], goal = e.altKey ? to : caught(to, forms(k.from.name), box, size), at_ = (p: Spot) => pulled(k.form, k.grips, k.i, p);
    // Where it cannot lie it goes as far as it can, and says why it goes no further.
    if (shaped(k.from, at_(goal), k.name)) { k.ok = goal; return; } const can = (p: Spot) => { const f = at_(p); return !wrongForm(f, size) && !!withForm(k.from, f); }, far = reach(k.ok ?? k.at, goal, can), says = why_(at_(goal), k.from); if (can(far)) { k.ok = far; shaped(k.from, at_(far), k.name); } setWhy(says);
  };
  const pointKey = (e: KeyboardEvent, form: Spot[], i: number) => {
    if (fixed || !mine || e.ctrlKey || e.metaKey) return; const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Spot>)[e.key], away = e.key === 'Delete' || e.key === 'Backspace'; if (!d && !away) return; e.preventDefault(); e.stopPropagation(); if (pull.current) return;
    if (d) { const by = e.shiftKey ? 10 : e.altKey ? 0.1 : 1; shaped(mine, pulled(form, handles(form), i, [form[i]![0] + d[0] * by / size.width, form[i]![1] + d[1] * by / size.height]), gesture(`point ${i}`)); return; }
    const less = dropped(form, handles(form), i); if (!less) setWhy('It needs three points'); else if (shaped(mine, less, gesture())) fresh.current = Math.min(i, less.length - 1);
  };
  useEffect(() => { const i = fresh.current; if (i < 0) return; fresh.current = -1; const all = [...pane.current!.querySelectorAll<HTMLElement>('.m-knot')]; (all.find(b => b.dataset.i === String(i)) ?? all[0])?.focus({ preventScroll: true }); });
  useEffect(() => { setWhy(''); }, [sel, tool]);
  const finish = (form: Spot[]): string | null => { const next = newForm(now.current, input, form, sel); if (!next) return '16 slices at most'; if (typeof next === 'string') return next; put(putSlice(now.current, next.slice, next.instead), gesture()); take(next.slice.name); used?.(); return null; };
  /** The chosen one when the line crosses it, else the one under its middle, else the whole picture. */
  const cutBy = (a: Spot, b: Spot): string | null => {
    const l = now.current, mid: Spot = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], names = [...new Set([mine, ...slicesAt(l, input, mid), wholeOf(l, input, sel)].flatMap(p => (p ? [p.name] : [])))]; let no: string | null = null;
    for (const n of names) { const r = cutAlong(l, n, a, b, size); if (typeof r === 'string') { no ??= r; continue; } const { name, ...next } = r; put(next, gesture()); take(name); used?.(); return null; } return no ?? 'The line does not cross a slice';
  };
  // The piece is locked in the middle of a drag: what is reached stays.
  useEffect(() => { if (fixed) { pull.current = null; end(); } }, [fixed]);
  const start = (e: PointerEvent, how: Pick<Drag, 'pull' | 'from' | 'click'>) => { const at = place(e); drag.current = { ...how, id: e.pointerId, made: null, before: now.current, sel, at, by: [0, 0], last: at, name: gesture(), moved: false }; /* The pane holds the hand: a grip goes away when its slice gets small. */ pane.current!.setPointerCapture(e.pointerId); };
  const down = (e: PointerEvent) => {
    if (e.button || drag.current || pull.current) return;
    setWhy(''); e.preventDefault(); e.stopPropagation(); pane.current!.parentElement!.focus({ preventScroll: true });
    const at = place(e), here = tool === 'box' ? [] : slicesAt(lay, input, at), i = here.findIndex(p => p.name === sel), it = here[Math.max(0, i)];
    if (it && i < 0) take(it.name);
    // Several lie here: a click goes from one to the next.
    if (it) { const click = i < 0 ? undefined : here[(i + 1) % here.length]!.name; if (fixed) { if (click) take(click); } else start(e, { pull: [0, 0], from: it, click }); return; }
    const click = wholeOf(lay, input, sel)?.name; if (fixed) { if (click) take(click); } else start(e, { pull: null, from: undefined, click });
  };
  const move = (e: PointerEvent) => {
    const k = pull.current; if (k) { if (k.id === e.pointerId) pulls(e, k); return; }
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    const at = place(e), slow = e.altKey ? 0.1 : 1; d.by = [d.by[0] + (at[0] - d.last[0]) * slow, d.by[1] + (at[1] - d.last[1]) * slow]; d.last = at;
    if (!d.moved && Math.hypot(d.by[0] * box.w, d.by[1] * box.h) < (e.altKey ? 1 : STILL)) return;
    const near: Spot | undefined = e.altKey ? undefined : [CATCH / box.w, CATCH / box.h], name = d.made?.slice.name ?? d.from?.name, r = d.pull ? pullPart(partOf(d.from!), d.pull, d.by, size, others(name), near) : drawn(d.at, [d.at[0] + d.by[0], d.at[1] + d.by[1]], size, others(name), near);
    const made = d.pull && !plain(d.from!) ? { slice: withPart(d.from!, r.part) } : newSlice(d.before, input, r.part, d.from?.name ?? d.sel); if (!made) { drop(); return; }
    // Gone meanwhile, or called otherwise by somebody else: it must not come back as one more.
    const mine = made.instead ?? (d.pull ? made.slice.name : null); if (mine !== null && !piecesOf(now.current).some(p => p.name === mine || p.name === made.slice.name)) { drop(); return; }
    d.moved = true; d.made = made; setLines(r.lines); put(putSlice(now.current, made.slice, made.instead, true), d.name); take(made.slice.name);
  };
  const hand = { onPointerMove: move, onPointerUp: (e: PointerEvent) => { if (pull.current?.id === e.pointerId) { pull.current = null; setWhy(''); } if (drag.current?.id === e.pointerId) { const drew = drag.current.moved && !drag.current.pull; end(); if (drew) used?.(); } }, onPointerCancel: () => { back(); }, onLostPointerCapture: () => { pull.current = null; end(); } };
  const css = ([x, y, w, h]: Part) => ({ left: x * box.w, top: y * box.h, width: w * box.w, height: h * box.h }), rect = ([x, y, w, h]: Part) => ({ x: x * box.w, y: y * box.h, width: w * box.w, height: h * box.h }), cuts = all.filter(p => !plain(p)), own = mine ? shapeOf(mine) : null, form = own && mine ? ofBox(own, partOf(mine)) : null, grips = form && !fixed ? handles(form) : [], few = !!form && places(form).length <= MANY, px = ([x, y]: Spot): Spot => [x * box.w, y * box.h];
  const line = (p: Piece) => (shapeOf(p) ? edgeOf(formOf(p), box) : pathOf(formOf(p), box));
  const would = grid && part ? gridParts(grid, { width: part[2] * size.width, height: part[3] * size.height }).map(([x, y, w, h]): Part => [part[0] + x * part[2], part[1] + y * part[3], w * part[2], h * part[3]]) : null, small = part && Math.min(part[2] * box.w, part[3] * box.h) < 34;
  // The ones that are taken last are drawn last: their frame is seen whole.
  const order = [...cuts].sort((a, b) => Number(a === mine) - Number(b === mine));
  return <div className="m-cutter" ref={pane} onPointerDown={down} {...hand}>
    <svg width={box.w} height={box.h}>
      {cuts.length > 0 && <><mask id="m-out"><rect width={box.w} height={box.h} fill="#fff" />{cuts.map(p => <path key={p.name} d={pathOf(formOf(p), box)} fillRule="evenodd" fill="#000" />)}</mask><rect className="m-shade" width={box.w} height={box.h} mask="url(#m-out)" /></>}
      {!would && order.map(p => <path key={p.name} className={`m-slice${p === mine ? ' on' : ''}${p.hidden ? ' m-dark' : ''}`} d={line(p)} />)}
      {!would && mine && plain(mine) && <rect className="m-slice on" width={box.w} height={box.h} />}
      {would && form && <><clipPath id="m-in"><path d={pathOf(form, box)} clipRule="evenodd" /></clipPath><path className="m-slice on" d={edgeOf(form, box)} /></>}
      {would?.map((r, i) => <rect clipPath={form ? 'url(#m-in)' : undefined} key={i} className="m-would" {...rect(r)} />)}
      {lines[0] !== null && <line className="m-catch" x1={lines[0] * box.w} x2={lines[0] * box.w} y1={0} y2={box.h} />}{lines[1] !== null && <line className="m-catch" y1={lines[1] * box.h} y2={lines[1] * box.h} x1={0} x2={box.w} />}
    </svg>
    {!would && order.map(p => { const c = css(partOf(p)), s = shapeOf(p); /* In its middle: the corner of the box may lie outside of it. */ if (s && c.width > 54 && c.height > 20) { const f = formOf(p), m = f.reduce((a, q) => [a[0] + q[0] / f.length, a[1] + q[1] / f.length] as Spot, [0, 0] as Spot); return <span key={p.name} className={`m-tag m-mid${p === mine ? ' on' : ''}`} style={{ left: m[0] * box.w, top: m[1] * box.h, maxWidth: c.width }}>{p.name}</span>; } return c.width > 54 && c.height > 20 && <span key={p.name} className={`m-tag${p === mine ? ' on' : ''}`} style={{ left: c.left, top: c.top, maxWidth: c.width }}>{p.name}</span>; })}
    {!would && !fixed && mine && part && !tool && !few && PULLS.map(([pull, word]) => { const side = !pull[0] || !pull[1]; if (side && (small || form)) return null; const spot: Spot = [part[0] + (pull[0] + 1) / 2 * part[2], part[1] + (pull[1] + 1) / 2 * part[3]]; if (grips.some(i => Math.hypot((form![i]![0] - spot[0]) * box.w, (form![i]![1] - spot[1]) * box.h) < 14)) return null;
      return <button key={word} type="button" className={`m-grip${side ? ' m-side' : ''}`} data-pull={pull.join()} aria-label={side ? `${word} edge` : `${word} corner`} style={{ left: (part[0] + (pull[0] + 1) / 2 * part[2]) * box.w, top: (part[1] + (pull[1] + 1) / 2 * part[3]) * box.h, cursor: !pull[0] ? 'ns-resize' : !pull[1] ? 'ew-resize' : pull[0] === pull[1] ? 'nwse-resize' : 'nesw-resize' }}
        onKeyDown={e => { if (byKey(e, pull)) e.stopPropagation(); }} onPointerDown={e => { e.stopPropagation(); if (e.button || drag.current) return; e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); start(e, { pull, from: mine, click: undefined }); }} {...hand} />; })}
    {!would && !tool && few && !fixed && sides(form!).map(i => { const a = form![i]!, b = form![(i + 1) % form!.length]!, m: Spot = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [x, y] = px(m), [u, v] = px(a), [s, t] = px(b); return Math.hypot(s - u, t - v) > 46 && <button key={`+${i}`} type="button" tabIndex={-1} className="m-half" aria-label={`A point after ${i + 1}`} title="Pull: one more point" style={{ left: x, top: y }} onPointerDown={e => seize(e, i + 1, added(form!, i, m), true)} />; })}
    {!would && !tool && grips.map((i, n) => { const [x, y] = px(form![i]!); return <button key={i} type="button" className="m-knot" data-i={i} aria-label={`Point ${n + 1}`} title="Pull it. Delete takes it away" style={{ left: x, top: y }} onKeyDown={e => pointKey(e, form!, i)} onPointerDown={e => seize(e, i, form!, false)} />; })}
    {tool && tool !== 'box' && !fixed && !would && <Pen key={tool} ref={pen} tool={tool} box={box} size={size} others={forms()} done={finish} cut={cutBy} leave={() => used?.()} told={told} />}
    {tool === 'box' && !told && !drag.current?.moved && <p className="m-tell" role="status">{TOOLS[0]![3]}</p>}{why && !tool && <p className="m-tell m-no" role="status">{why}</p>}
  </div>;
}
