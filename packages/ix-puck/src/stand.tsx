// A small table to try a place: the page is drawn as it will be there, at an edge, in a corner, beside the other puck.
import { useRef } from 'react';
import type { Point } from '@artlux/ix-contracts';
import type { Table } from './layout.ts';
import type { Stand } from './view.ts';

const WIDE = 128;
export function MiniTable({ table, stand, onStand }: { table: Table; stand: Stand | null; onStand: (s: Stand | null) => void }) {
  const box = useRef<SVGSVGElement>(null), { w, h } = table, middle = { x: w / 2, y: h / 2 }, r = 35;
  const clamp = (p: Point): Point => ({ x: Math.min(w - r, Math.max(r, p.x)), y: Math.min(h - r, Math.max(r, p.y)) });
  const take = (which: 'at' | 'other') => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation(); e.preventDefault();
    const view = e.currentTarget.ownerDocument.defaultView!, now = stand ?? { at: middle, other: null };
    const put = (ev: { clientX: number; clientY: number }) => { const b = box.current!.getBoundingClientRect(), p = clamp({ x: (ev.clientX - b.left) / b.width * w, y: (ev.clientY - b.top) / b.height * h }); onStand(which === 'at' ? { ...now, at: p } : { ...now, other: p }); };
    // Without its button it was let go where nobody saw it, as over another window: it must not stay in the hand.
    const move = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; if (ev.buttons) put(ev); else up(ev); }, up = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; view.removeEventListener('pointermove', move); view.removeEventListener('pointerup', up); view.removeEventListener('pointercancel', up); };
    put(e); view.addEventListener('pointermove', move); view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
  };
  const at = stand?.at ?? middle, other = stand?.other ?? null;
  return <div className="mini" onPointerDown={e => e.stopPropagation()}>
    <b>Place</b>
    <svg ref={box} viewBox={`0 0 ${w} ${h}`} width={WIDE} height={WIDE * h / w} role="img" aria-label="Place on the table" onPointerDown={take('at')}><title>Try a place on the table: drag the puck</title>
      <rect className="glasses" width={w} height={h} />{other && <circle className="second" cx={other.x} cy={other.y} r={55} onPointerDown={take('other')} />}<circle className={`first ${stand ? 'on' : ''}`} cx={at.x} cy={at.y} r={60} /></svg>
    <div className="line"><button className={other ? 'on' : ''} aria-pressed={!!other} title="With the other puck beside it" onClick={() => onStand(other ? { at, other: null } : { at, other: clamp({ x: at.x + (at.x > w / 2 ? -240 : 240), y: at.y }) })}>+ second puck</button>{stand && <button onClick={() => onStand(null)}>Done</button>}</div>
  </div>;
}
