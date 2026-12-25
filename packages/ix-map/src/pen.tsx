// Drawing a slice of another shape on the flat picture: point by point, around something, as an ellipse; and a line that cuts one in two. One shape, then the hand is free again.
import { useImperativeHandle, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, Ref } from 'react';
import { drawn } from './cut.ts';
import type { Part } from './cut.ts';
import { clean, crossing, ellipse, free, sides, wrongForm } from './forms.ts';
import type { Size, Spot } from './mapping.ts';

export type Tool = 'box' | 'poly' | 'free' | 'oval' | 'line';
/** What it is called, its sign, and what one does with it. */
export const TOOLS: [Tool, string, string, string][] = [['box', 'Rectangle', 'slice', 'Drag over the part you want'], ['poly', 'Polygon', 'mask', 'Click the corners. Click the first one again to close'], ['free', 'Free', 'free', 'Drag around it'], ['oval', 'Ellipse', 'oval', 'Drag over it. Shift makes a circle'], ['line', 'Cut line', 'knife', 'Draw a line across a slice']];
export const pathOf = (l: readonly Spot[], { w, h }: Fit, open = false) => (l.length ? `M${l.map(([x, y]) => `${(x * w).toFixed(1)} ${(y * h).toFixed(1)}`).join('L')}${open ? '' : 'Z'}` : '');
/** Its sides, without the line to a hole. */
export const edgeOf = (l: readonly Spot[], box: Fit) => { const on = sides(l); return on.length === l.length ? pathOf(l, box) : on.map(i => pathOf([l[i]!, l[(i + 1) % l.length]!], box, true)).join(''); };
export interface Fit { w: number; h: number }
/** How near a point catches, in pixels of the page. */
const CATCH = 8;
/** The nearest corner, else the nearest side of what is there already, else whole pixels. */
export function caught([x, y]: Spot, others: readonly (readonly Spot[])[], { w, h }: Fit, size: Size, by = CATCH): Spot {
  const px = (p: Spot) => Math.hypot((p[0] - x) * w, (p[1] - y) * h), all = [...others, [[0, 0], [1, 0], [1, 1], [0, 1]] as Spot[]], best = (l: Spot[]) => l.reduce<Spot | null>((b, p) => (px(p) <= by && (!b || px(p) < px(b)) ? p : b), null);
  const at = best(all.flat()) ?? best(all.flatMap(l => l.map((a, i): Spot => { const b = l[(i + 1) % l.length]!, u = (b[0] - a[0]) * w, v = (b[1] - a[1]) * h, t = Math.min(1, Math.max(0, ((x - a[0]) * w * u + (y - a[1]) * h * v) / (u * u + v * v || 1))); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; })));
  return at ?? [Math.min(1, Math.max(0, Math.round(x * size.width) / size.width)), Math.min(1, Math.max(0, Math.round(y * size.height) / size.height))];
}
export interface PenHands { /** Enter, Backspace, Escape while something is drawn. */ key(e: KeyboardEvent): boolean }
export function Pen({ tool, box, size, others, done, cut, leave, told, ref }: { /** What to do is said elsewhere: only what is wrong is said here. */ told?: boolean; tool: Exclude<Tool, 'box'>; box: Fit; size: Size; others: Spot[][]; /** A text: why not. */ done(form: Spot[]): string | null; cut(a: Spot, b: Spot): string | null; leave(): void; ref?: Ref<PenHands> }) {
  const [spots, setSpots] = useState<Spot[]>([]), [tip, setTip] = useState<Spot | null>(null), [why, setWhy] = useState(''), held = useRef<{ id: number; from: Spot } | null>(null), trail = useRef<Spot[]>([]), [, draw] = useState(0);
  const raw = (e: PointerEvent): Spot => { const r = e.currentTarget.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; }, at = (e: PointerEvent) => (e.altKey ? raw(e) : caught(raw(e), others, box, size)), far = (a: Spot, b: Spot) => Math.hypot((a[0] - b[0]) * box.w, (a[1] - b[1]) * box.h);
  const end = (form: Spot[]) => { const s = clean(form), no = wrongForm(s, size) ?? done(s); if (no) setWhy(no); return !no; }, away = () => { held.current = null; trail.current = []; setTip(null); };
  const close = () => { if (spots.length > 2 && end(spots)) setSpots([]); else if (spots.length < 3) setWhy('It needs three points'); };
  const part = (e: PointerEvent, from: Spot): Part => { const p = raw(e); if (!e.shiftKey) return drawn(from, p, size, [], e.altKey ? undefined : [CATCH / box.w, CATCH / box.h]).part; const d = Math.max(Math.abs(p[0] - from[0]) * box.w, Math.abs(p[1] - from[1]) * box.h), w = Math.min(d / box.w, p[0] < from[0] ? from[0] : 1 - from[0]), k = Math.min(w * box.w, Math.min(d, (p[1] < from[1] ? from[1] : 1 - from[1]) * box.h)), a = k / box.w, b = k / box.h; return [p[0] < from[0] ? from[0] - a : from[0], p[1] < from[1] ? from[1] - b : from[1], a, b]; };
  /** Almost level or upright is meant so. */
  const level = (a: Spot, b: Spot, loose: boolean): Spot => { const u = Math.abs(b[0] - a[0]) * box.w, v = Math.abs(b[1] - a[1]) * box.h; return loose ? b : v < u * 0.045 ? [b[0], a[1]] : u < v * 0.045 ? [a[0], b[1]] : b; };
  useImperativeHandle(ref, () => ({ key: e => {
    if (e.key === 'Escape') { if (held.current) away(); else leave(); return true; }
    if (tool !== 'poly' || !spots.length) return false;
    if (e.key === 'Enter') { e.preventDefault(); close(); return true; }
    if (e.key === 'Backspace' || e.key === 'Delete' || (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); setWhy(''); setSpots(spots.slice(0, -1)); return true; }
    return false;
  } }));
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button || held.current) return; e.preventDefault(); e.stopPropagation(); e.currentTarget.closest<HTMLElement>('.m-flat')?.focus({ preventScroll: true }); setWhy('');
    if (tool !== 'poly') { const from = tool === 'oval' ? raw(e) : tool === 'line' ? at(e) : raw(e); held.current = { id: e.pointerId, from }; trail.current = [from]; setTip(from); e.currentTarget.setPointerCapture(e.pointerId); return; }
    const p = at(e), last = spots.at(-1); setTip(p);
    // The first one again, or twice on one place: it is closed.
    if (spots.length > 2 && (far(raw(e), spots[0]!) < 11 || far(p, last!) < 5)) { close(); return; } if (last && far(p, last) < 5) return;
    if (crossing([...spots, p], true)) { setWhy('Its sides must not cross'); return; } if (spots.length > 99) { setWhy('100 points at most'); return; } setSpots([...spots, p]);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (tool === 'poly') { setTip(at(e)); return; } const d = held.current; if (!d || d.id !== e.pointerId) return;
    if (tool === 'free') { const l = (e.nativeEvent.getCoalescedEvents?.() ?? []).length > 1 ? e.nativeEvent.getCoalescedEvents() : [e.nativeEvent], r = e.currentTarget.getBoundingClientRect(); for (const x of l) { const p: Spot = [Math.min(1, Math.max(0, (x.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (x.clientY - r.top) / r.height))]; if (far(p, trail.current.at(-1)!) > 1.5) trail.current.push(p); } draw(n => n + 1); }
    else if (tool === 'oval') { const [x, y, w, h] = part(e, d.from); trail.current = ellipse([x, y, w, h], size); draw(n => n + 1); } else setTip(level(d.from, at(e), e.altKey));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = held.current; if (!d || d.id !== e.pointerId) return; const l = trail.current, to = tip; away(); if (far(d.from, raw(e)) < 4 && l.length < 8) return;
    if (tool === 'line') { const no = to && cut(d.from, to); if (no) setWhy(no); } else end(tool === 'free' ? free(l, box, size) : l);
  };
  const close0 = spots.length > 2 && tip && far(tip, spots[0]!) < 11, line = tool === 'poly' ? [...spots, ...tip && spots.length ? [close0 ? spots[0]! : tip] : []] : tool === 'line' ? (held.current && tip ? [held.current.from, tip] : []) : held.current ? trail.current : [];
  return <div className="m-pen" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={away} onLostPointerCapture={away}>
    <svg width={box.w} height={box.h}><path className={`m-draft${tool === 'poly' && spots.length > 1 ? ' m-area' : ''}`} d={pathOf(line, box, tool !== 'oval')} />{tip && tool === 'poly' && !close0 && <circle cx={tip[0] * box.w} cy={tip[1] * box.h} r="3" />}</svg>
    {tool === 'poly' && spots.map(([x, y], i) => <i key={i} className={`m-dot${!i && spots.length > 2 ? ' m-one' : ''}`} style={{ left: x * box.w, top: y * box.h }} />)}
    {(why || !told) && <p className={`m-tell${why ? ' m-no' : ''}`} role="status">{why || TOOLS.find(t => t[0] === tool)![3]}</p>}
  </div>;
}
