// The buttons of blocks: they lie on the table itself, for as long as their block plays. Around a puck stand those of a puck UI (pages.tsx).
import { useEffect, useRef, useState } from 'react';
import type { Colour, Project } from '@artlux/ix-contracts';
import type { Untimed } from './grips.ts';
import type { Side, Table } from './layout.ts';
import { createLying, facing } from './lying.ts';
import type { Lying } from './lying.ts';
import { Page } from './page.tsx';
import type { Feed, Frame } from './shown.ts';

const WHITE: Colour = { r: 1, g: 1, b: 1 }, NONE: Lying[] = [];
export interface OnTableProps { project: Project; feed: Feed; table: Table; scale: number; sides: readonly Side[] | undefined; onHand: (h: Untimed) => void }
export function OnTable(props: OnTableProps) {
  const { feed, table, scale, sides } = props, latest = useRef(props), root = useRef<HTMLDivElement>(null), [lying] = useState(createLying), [list, setList] = useState(NONE);
  latest.current = props;
  /** Which finger is on which one. It is pressed when the finger lifts there. */
  const fingers = useRef(new Map<number, { b: Lying; e: SVGElement; inside: boolean }>());
  const mark = (e: SVGElement, by: number) => { const n = Number(e.dataset.fingers ?? 0) + by; e.dataset.fingers = String(n); e.classList.toggle('down', n > 0); };
  const look = useRef<(f: Frame | null) => void>(() => {});
  look.current = f => { const { project, table, sides } = latest.current, l = lying(project, f, table, sides, new Set([...fingers.current.values()].map(h => h.b.key))); for (const [id, h] of [...fingers.current]) if (!l.some(b => b.key === h.b.key && b.thing.touch)) fingers.current.delete(id); setList(l); };
  useEffect(() => { look.current(feed.now); return feed.subscribe(f => look.current(f)); }, [feed]);
  useEffect(() => { look.current(feed.now); }, [feed, props.project, table, sides]);
  useEffect(() => {
    const w = root.current!.ownerDocument.defaultView!;
    const on = (end: 'move' | 'up' | 'cancel') => (ev: PointerEvent) => {
      const h = fingers.current.get(ev.pointerId); if (!h) return;
      const now = end !== 'cancel' && h.e.isConnected && h.e.ownerDocument.elementsFromPoint(ev.clientX, ev.clientY).some(x => h.e.contains(x));
      if (end === 'move') { if (now !== h.inside) { h.inside = now; mark(h.e, now ? 1 : -1); } return; }
      fingers.current.delete(ev.pointerId); if (h.inside) mark(h.e, -1);
      if (end === 'up' && now) latest.current.onHand({ kind: 'press', run: h.b.run, node: h.b.node, pin: 'Pressed' });
    };
    const move = on('move'), up = on('up'), cancel = on('cancel'), away = () => { for (const h of fingers.current.values()) if (h.inside) mark(h.e, -1); fingers.current.clear(); };
    w.addEventListener('pointermove', move); w.addEventListener('pointerup', up); w.addEventListener('pointercancel', cancel); w.addEventListener('blur', away);
    return () => { w.removeEventListener('pointermove', move); w.removeEventListener('pointerup', up); w.removeEventListener('pointercancel', cancel); w.removeEventListener('blur', away); };
  }, []);
  const down = (e: React.PointerEvent) => {
    const g = (e.target as Element).closest<SVGGElement>('[data-node]'), run = Number(g?.closest<HTMLElement>('[data-run]')?.dataset.run), b = list.find(b => b.run === run && b.node === g?.dataset.node), face = g?.querySelector<SVGElement>('.in');
    if (e.button !== 0 || !b?.thing.touch || !face) return;
    e.preventDefault(); fingers.current.set(e.pointerId, { b, e: face, inside: true }); mark(face, 1);
  };
  // All face one way, or a row of them would be read from two sides.
  const angle = facing(table, sides);
  return <div ref={root} className="ixp-pages" data-lying="" onPointerDown={down} onContextMenu={e => e.preventDefault()}>
    {list.map(b => <div key={b.key} className="ixp-puckpage" data-run={b.run} style={{ transform: `translate(${(b.x * scale).toFixed(2)}px, ${(b.y * scale).toFixed(2)}px) rotate(${angle}deg)` }}><Page still things={[{ ...b.thing, x: 0, y: 0 }]} colour={WHITE} scale={scale} /></div>)}
  </div>;
}
