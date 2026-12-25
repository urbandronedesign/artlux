// The puck in the middle of *Try*: it is taken and turned there, as on the table. Only turned: where it lies says nothing about its page here.
import { useEffect, useRef } from 'react';
import type { Point, Project, PuckId } from '@artlux/ix-contracts';
import { Disc } from './disc.tsx';
import { facesOf, nearestSide, pageAngle, pageNode, PUCK_MM } from './layout.ts';
import type { Feed } from './shown.ts';
import type { Sim } from './sim.ts';

/** One step of the wheel, as on the simulated table; with Shift finer. */
export const WHEEL_DEGREES = 5;
/** So near to its middle a hand has no direction. */
const MIDDLE_MM = 4;
export function Turner({ project, part, puck, feed, sim, at, scale }: { project: Project; part: string; puck: PuckId; feed: Feed; /** Absent: the real puck turns it. */ sim: Sim | undefined; at: Point; scale: number }) {
  const root = useRef<SVGSVGElement>(null), disc = useRef<SVGGElement>(null), now = useRef({ project, part, puck, sim });
  now.current = { project, part, puck, sim };
  // Turned by what the table sees, and not by the hand: so one sees that the piece has heard it.
  useEffect(() => {
    const show = () => {
      const { project, part, puck, sim } = now.current, graph = project.pucks[part]?.graph, pose = feed.now?.pucks.find(p => p.puck === puck);
      if (!graph || !pose || !disc.current) return;
      const faces = facesOf(graph.nodes[pageNode(graph) ?? '']?.set?.Faces), table = sim?.table ?? { w: 1660, h: 930 };
      // The page stands upright here, however it lies on the table. One that turns with its puck shows the way it has gone.
      const a = faces === 'Turns with the puck' ? pose.turned : pose.angle - pageAngle(faces, pose, nearestSide(pose.at, table, sim?.sides));
      disc.current.setAttribute('transform', `rotate(${a.toFixed(2)})`);
    };
    show();
    return feed.subscribe(show);
  }, [feed, project, part, puck, sim]);
  useEffect(() => {
    const e = root.current!, w = e.ownerDocument.defaultView!;
    let held: { id: number; last: number | null; angle: number } | null = null;
    const can = () => { const { sim, puck } = now.current; return sim && sim.speed === null && sim.pucks[puck].on ? sim : null; };
    const way = (ev: PointerEvent) => { const r = e.getBoundingClientRect(), x = ev.clientX - r.left - r.width / 2, y = ev.clientY - r.top - r.height / 2; return Math.hypot(x, y) < MIDDLE_MM * r.width / (2 * PUCK_MM) ? null : Math.atan2(x, -y) * 180 / Math.PI; };
    const down = (ev: PointerEvent) => { const s = can(); if (ev.button !== 0 || !s || held) return; ev.preventDefault(); ev.stopPropagation(); held = { id: ev.pointerId, last: way(ev), angle: s.pucks[now.current.puck].angle }; e.classList.add('held'); };
    const move = (ev: PointerEvent) => {
      const s = can();
      if (held?.id !== ev.pointerId || !s) return;
      const a = way(ev);
      // Always the short way from the last point: round and round is counted, and nothing jumps at the top.
      if (a !== null && held.last !== null) { held.angle += ((a - held.last + 540) % 360) - 180; s.turn(now.current.puck, held.angle); }
      held.last = a;
    };
    const up = (ev: PointerEvent) => { if (held?.id === ev.pointerId) away(); }, away = () => { held = null; e.classList.remove('held'); };
    // Over the rest of the page the wheel makes it larger.
    const wheel = (ev: WheelEvent) => { const s = can(), by = ev.deltaY || ev.deltaX; if (!s || ev.ctrlKey) return; ev.preventDefault(); ev.stopPropagation(); if (by) s.turn(now.current.puck, s.pucks[now.current.puck].angle + Math.sign(by) * (ev.shiftKey ? 1 : WHEEL_DEGREES)); };
    e.addEventListener('pointerdown', down); e.addEventListener('wheel', wheel, { passive: false });
    w.addEventListener('pointermove', move); w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up); w.addEventListener('blur', away);
    return () => { e.removeEventListener('pointerdown', down); e.removeEventListener('wheel', wheel); w.removeEventListener('pointermove', move); w.removeEventListener('pointerup', up); w.removeEventListener('pointercancel', up); w.removeEventListener('blur', away); };
  }, []);
  const size = 2 * PUCK_MM * scale;
  return <svg ref={root} className={`turner ${sim ? 'free' : ''}`} role="img" aria-label="Puck: drag to turn" width={size} height={size} viewBox={`${-PUCK_MM} ${-PUCK_MM} ${2 * PUCK_MM} ${2 * PUCK_MM}`} style={{ left: at.x - size / 2, top: at.y - size / 2 }}>{sim && <title>Drag or wheel: turn</title>}<g ref={disc}><Disc who={puck} /></g></svg>;
}
