// The picture as it comes, flat, and the parts that are cut out of it: drawn, moved, pulled. Where each lies on the wall is a matter of *Shape*.
import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, Ref } from 'react';
import { drawn, gridParts, newSlice, partOf, pullPart, putSlice, readsOf, slicesAt, takesAll, wholeOf, withPart } from './cut.ts';
import type { Grid, Part, Pull } from './cut.ts';
import type { Piece } from '@artlux/ix-contracts';
import type { Size, Spot } from './mapping.ts';
import { piecesOf, write } from './pieces.ts';
import type { Change, Lay } from './pieces.ts';

const PULLS: readonly (readonly [Pull, string])[] = [[[-1, -1], 'Top left'], [[0, -1], 'Top'], [[1, -1], 'Top right'], [[1, 0], 'Right'], [[1, 1], 'Bottom right'], [[0, 1], 'Bottom'], [[-1, 1], 'Bottom left'], [[-1, 0], 'Left']];
/** How near a line catches, in pixels of the page, and how far a hand goes before it means it. */
const CATCH = 7, STILL = 4;
export interface Hands { /** Something was held, and is back where it was. */ back(): boolean; /** Arrows: the slice that is taken. */ key(e: KeyboardEvent): boolean }
interface Drag { id: number; /** Null: a new one is drawn. */ pull: Pull | null; from: Piece | undefined; made: { slice: Piece; instead?: string } | null; before: Lay; sel: string; at: Spot; by: Spot; last: Spot; name: string; moved: boolean; /** Taken when nothing moved. */ click: string | undefined }

export function CutStage({ lay, sel, input, size, box, fixed, grid, take, put, gesture, ref }: { lay: Lay; sel: string; /** Whose picture it is. */ input: string; /** Its pixels. */ size: Size; /** On the page. */ box: { w: number; h: number }; fixed: boolean; /** How it would be split. */ grid: Grid | null; take(name: string): void; put(next: Change, gesture: string): void; gesture(key?: string): string; ref?: Ref<Hands> }) {
  const all = readsOf(lay, input), mine = all.find(p => p.name === sel) ?? all.at(-1), part = mine ? partOf(mine) : null, pane = useRef<HTMLDivElement>(null), drag = useRef<Drag | null>(null), now = useRef(lay); now.current = lay;
  const [lines, setLines] = useState<[number | null, number | null]>([null, null]), others = (not?: string) => readsOf(now.current, input).filter(p => p.name !== not && !takesAll(p)).map(partOf);
  const place = (e: PointerEvent): Spot => { const r = pane.current!.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const drop = () => { drag.current = null; setLines([null, null]); };
  const end = () => {
    const d = drag.current; if (!d) return; drop();
    if (!d.moved) { if (d.click) take(d.click); return; }
    // The only one takes everything again: that is the plain picture.
    const l = now.current; if (l.pieces?.length === 1 && takesAll(l.pieces[0]!)) put(write(l, piecesOf(l)), d.name);
  };
  const back = () => { const d = drag.current; if (!d) return false; drop(); if (d.moved) { put(d.before, d.name); take(d.sel); } return true; };
  /** To another part, from a whole picture as a slice of its own. */
  const to = (from: Piece, r: Part, name: string) => {
    if (partOf(from).every((v, i) => Math.abs(v - r[i]!) < 1e-9)) return;
    const next = takesAll(from) ? newSlice(now.current, input, r, from.name) : { slice: withPart(from, r) }; if (!next) return;
    put(putSlice(now.current, next.slice, next.instead), name); take(next.slice.name);
  };
  const byKey = (e: KeyboardEvent, pull: Pull): boolean => {
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Spot>)[e.key]; if (!d || e.ctrlKey || e.metaKey || !mine) return false;
    e.preventDefault(); if (fixed || drag.current || (!pull[0] && !pull[1] && takesAll(mine))) return true;
    const by = e.shiftKey ? 10 : e.altKey ? 0.1 : 1; to(mine, pullPart(partOf(mine), pull, [d[0] * by / size.width, d[1] * by / size.height], size).part, gesture(`cut ${pull}`)); return true;
  };
  useImperativeHandle(ref, () => ({ back, key: e => byKey(e, [0, 0]) }));
  // The piece is locked in the middle of a drag: what is reached stays.
  useEffect(() => { if (fixed) end(); }, [fixed]);
  const start = (e: PointerEvent, how: Pick<Drag, 'pull' | 'from' | 'click'>) => { const at = place(e); drag.current = { ...how, id: e.pointerId, made: null, before: now.current, sel, at, by: [0, 0], last: at, name: gesture(), moved: false }; e.currentTarget.setPointerCapture(e.pointerId); };
  const down = (e: PointerEvent) => {
    if (e.button || drag.current) return;
    e.preventDefault(); e.stopPropagation(); pane.current!.parentElement!.focus({ preventScroll: true });
    const at = place(e), here = slicesAt(lay, input, at), i = here.findIndex(p => p.name === sel), it = here[Math.max(0, i)];
    if (it && i < 0) take(it.name);
    // Several lie here: a click goes from one to the next.
    if (it) { const click = i < 0 ? undefined : here[(i + 1) % here.length]!.name; if (fixed) { if (click) take(click); } else start(e, { pull: [0, 0], from: it, click }); return; }
    const click = wholeOf(lay, input, sel)?.name; if (fixed) { if (click) take(click); } else start(e, { pull: null, from: undefined, click });
  };
  const move = (e: PointerEvent) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    const at = place(e), slow = e.altKey ? 0.1 : 1; d.by = [d.by[0] + (at[0] - d.last[0]) * slow, d.by[1] + (at[1] - d.last[1]) * slow]; d.last = at;
    if (!d.moved && Math.hypot(d.by[0] * box.w, d.by[1] * box.h) < (e.altKey ? 1 : STILL)) return;
    const near: Spot | undefined = e.altKey ? undefined : [CATCH / box.w, CATCH / box.h], name = d.made?.slice.name ?? d.from?.name, r = d.pull ? pullPart(partOf(d.from!), d.pull, d.by, size, others(name), near) : drawn(d.at, [d.at[0] + d.by[0], d.at[1] + d.by[1]], size, others(name), near);
    const made = d.pull && !takesAll(d.from!) ? { slice: withPart(d.from!, r.part) } : newSlice(d.before, input, r.part, d.from?.name ?? d.sel); if (!made) { drop(); return; }
    // Gone meanwhile, or called otherwise by somebody else: it must not come back as one more.
    const mine = made.instead ?? (d.pull ? made.slice.name : null); if (mine !== null && !piecesOf(now.current).some(p => p.name === mine || p.name === made.slice.name)) { drop(); return; }
    d.moved = true; d.made = made; setLines(r.lines); put(putSlice(now.current, made.slice, made.instead, true), d.name); take(made.slice.name);
  };
  const hand = { onPointerMove: move, onPointerUp: (e: PointerEvent) => { if (drag.current?.id === e.pointerId) end(); }, onPointerCancel: () => { back(); }, onLostPointerCapture: () => end() };
  const css = ([x, y, w, h]: Part) => ({ left: x * box.w, top: y * box.h, width: w * box.w, height: h * box.h }), rect = ([x, y, w, h]: Part) => ({ x: x * box.w, y: y * box.h, width: w * box.w, height: h * box.h }), cuts = all.filter(p => !takesAll(p));
  const would = grid && part ? gridParts(grid, { width: part[2] * size.width, height: part[3] * size.height }).map(([x, y, w, h]): Part => [part[0] + x * part[2], part[1] + y * part[3], w * part[2], h * part[3]]) : null, small = part && Math.min(part[2] * box.w, part[3] * box.h) < 34;
  // The ones that are taken last are drawn last: their frame is seen whole.
  const order = [...cuts].sort((a, b) => Number(a === mine) - Number(b === mine));
  return <div className="m-cutter" ref={pane} onPointerDown={down} {...hand}>
    <svg width={box.w} height={box.h}>
      {cuts.length > 0 && <><mask id="m-out"><rect width={box.w} height={box.h} fill="#fff" />{cuts.map(p => <rect key={p.name} {...rect(partOf(p))} fill="#000" />)}</mask><rect className="m-shade" width={box.w} height={box.h} mask="url(#m-out)" /></>}
      {!would && order.map(p => <rect key={p.name} className={`m-slice${p === mine ? ' on' : ''}${p.hidden ? ' m-dark' : ''}`} {...rect(partOf(p))} />)}
      {!would && mine && takesAll(mine) && <rect className="m-slice on" width={box.w} height={box.h} />}
      {would?.map((r, i) => <rect key={i} className="m-would" {...rect(r)} />)}
      {lines[0] !== null && <line className="m-catch" x1={lines[0] * box.w} x2={lines[0] * box.w} y1={0} y2={box.h} />}{lines[1] !== null && <line className="m-catch" y1={lines[1] * box.h} y2={lines[1] * box.h} x1={0} x2={box.w} />}
    </svg>
    {!would && order.map(p => { const c = css(partOf(p)); return c.width > 54 && c.height > 20 && <span key={p.name} className={`m-tag${p === mine ? ' on' : ''}`} style={{ left: c.left, top: c.top, maxWidth: c.width }}>{p.name}</span>; })}
    {!would && !fixed && mine && part && PULLS.map(([pull, word]) => { const side = !pull[0] || !pull[1]; if (side && small) return null;
      return <button key={word} type="button" className={`m-grip${side ? ' m-side' : ''}`} data-pull={pull.join()} aria-label={side ? `${word} edge` : `${word} corner`} style={{ left: (part[0] + (pull[0] + 1) / 2 * part[2]) * box.w, top: (part[1] + (pull[1] + 1) / 2 * part[3]) * box.h, cursor: !pull[0] ? 'ns-resize' : !pull[1] ? 'ew-resize' : pull[0] === pull[1] ? 'nwse-resize' : 'nesw-resize' }}
        onKeyDown={e => { if (byKey(e, pull)) e.stopPropagation(); }} onPointerDown={e => { e.stopPropagation(); if (e.button || drag.current) return; e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); start(e, { pull, from: mine, click: undefined }); }} {...hand} />; })}
  </div>;
}
