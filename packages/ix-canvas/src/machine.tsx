// States and arrows, drawn and edited where they stand: inside their node, on the whole canvas, or on the page Logic.
import { memo, useId, useMemo, useRef } from 'react';
import type { Edit, Id, Machine, MachinePath, Project, State } from '@artlux/ix-contracts';
import { under, useApi, useStore } from './api.ts';
import type { CanvasApi, Selection } from './api.ts';
import type { At, On } from './gesture.ts';
import { arrowShapes, freePlace, nameSize, snap, stateBoxes, stateWidth } from './geometry.ts';
import type { ArrowShape, StateBox } from './geometry.ts';
import { useLive, write } from './live.ts';
import { lanesIn } from '@artlux/ix-graph';
import { runIn } from './region.ts';
import { arrowKey, freshId, freshState, graphAt, leaving, machineAt, lookedAt, machineKey, newArrow, playedBy, remaining, runOf, samePath, stateKey } from './model.ts';
import type { Signs } from './model.ts';
import { SignMark } from './sign.tsx';

const FLASH_MS = 700;
/** The run a trail shows, looked up once for each image. */
export function useRun(trail: Id[]): () => number | undefined {
  const { painter, looked } = useApi(), known = useRef<{ now: unknown; trail: Id[]; run: number | undefined } | null>(null);
  return () => {
    const now = painter.now;
    // In a frame somebody may look at another run of the same image.
    if (now && lanesIn(now.values)?.frames.size) return runIn(now, trail, looked);
    let k = known.current;
    if (!k || k.now !== now || k.trail !== trail) k = known.current = { now, trail, run: runOf(now?.visit, trail) };
    return k.run;
  };
}

/** `more`: what the new state does, such as playing the block that was dropped. */
export function addState(api: CanvasApi, at: MachinePath, trail: Id[], x: number, y: number, more: Partial<State> = {}): void {
  const p = api.project, m = machineAt(p, at), g = graphAt(p, at.graph);
  if (!m || !g) return;
  const { id, state } = freshState(m, x, y), made = { ...state, ...more };
  if (api.send([{ do: 'addState', machine: at, id, state: { ...made, at: freePlace(stateBoxes(p, g, m), x, y, stateWidth(made, more.play ? `▣ ${made.name}` : '')) } }])) api.select({ is: 'state', at, trail, id });
}
export function addArrow(api: CanvasApi, at: MachinePath, trail: Id[], from: Id, to: Id | { x: number; y: number }): void {
  const p = api.project, m = machineAt(p, at), g = graphAt(p, at.graph);
  if (!m || !g) return;
  const edits: Edit[] = [], id = freshId(Object.fromEntries(m.arrows.map(a => [a.id, 1])), 'a');
  let target: Id;
  if (typeof to === 'string') target = to; else { const s = freshState(m, 0, 0); s.state.at = freePlace(stateBoxes(p, g, m), to.x, to.y, stateWidth(s.state, '')); target = s.id; edits.push({ do: 'addState', machine: at, id: s.id, state: s.state }); }
  const { when, wire } = leaving(p, at, from, api.pins);
  edits.push({ do: 'addArrow', machine: at, arrow: newArrow({ id, from, to: target, when }) }, ...wire);
  if (api.send(edits)) api.select({ is: 'arrow', at, trail, id });
}

interface Props {
  project: Project; at: MachinePath; machine: Machine; trail: Id[]; signs: Signs;
  /** Follows the hand; on a canvas it also scrolls at the edges. */
  drag: (e: At, on: On) => void;
  /** Where the drawing's own 0,0 is, in what holds it. */
  x: number; y: number;
  onMoving?: (state: Id, dx: number, dy: number) => void;
}
const selected = (s: Selection | null, is: 'state' | 'arrow', at: MachinePath) => (s?.is === is && samePath(s.at, at) ? s.id : null);

export const MachineView = memo(function MachineView({ project, at, machine, trail, signs, drag, x, y, onMoving }: Props) {
  const api = useApi(), root = useRef<HTMLDivElement>(null), tmp = useRef<SVGPathElement>(null), mark = useId();
  const graph = graphAt(project, at.graph)!, ids = useMemo(() => Object.keys(machine.states).sort(), [machine]);
  const boxes = useMemo(() => stateBoxes(project, graph, machine), [project, graph, machine]);
  const arrows = useMemo(() => arrowShapes(project, machine, boxes, ids), [project, machine, boxes, ids]);
  const selState = useStore(api.now, n => selected(n.sel, 'state', at)), selArrow = useStore(api.now, n => selected(n.sel, 'arrow', at)), channel = useStore(api.now, n => n.channel);
  // Selecting a block shows the states that play it, and the other way round.
  const playing = useStore(api.now, n => (n.sel?.is === 'nodes' && n.sel.path === at.graph && n.sel.ids.length === 1 ? n.sel.ids[0]! : null));
  const lit = playing === null ? [] : (playedBy(graph).get(playing) ?? []).filter(b => samePath({ ...at, inside: b.inside }, at) && b.node === at.node).map(b => b.state);

  const run = useRun(trail);
  const each = (css: string, f: (e: HTMLElement, id: string) => void) => { for (const e of root.current?.querySelectorAll<HTMLElement>(css) ?? []) f(e, e.dataset.state ?? e.dataset.lb ?? e.dataset.ar!); };
  useLive(f => {
    const r = run(), key = r === undefined ? '' : machineKey(r, at), m = f?.visit.machines[key], now = f?.visit.now ?? 0;
    each('[data-state]', (e, id) => {
      const on = m?.at === id;
      e.classList.toggle('act', on);
      write(e.querySelector('.sec'), on ? `${Math.floor((now - m!.since) / 1000)} s` : '');
    });
    const fresh = (id: string) => { const t = api.painter.taken.get(`${key} ${id}`); return t !== undefined && now - t < FLASH_MS && now >= t; };
    each('[data-ar]', (e, id) => { e.classList.toggle('fl', fresh(id)); });
    each('[data-lb]', (e, id) => {
      e.classList.toggle('fl', fresh(id));
      const a = machine.arrows.find(a => a.id === id), left = a && f ? remaining(f.visit, key, a) : null;
      write(e.querySelector('.left'), left === null ? '' : `${Math.ceil(left / 1000)} s`);
    });
  }, 'fast');

  /** Draws the arrows for these places, straight on the page: a drag renders nothing. */
  const paint = (bs: readonly StateBox[]) => {
    const by = new Map(arrowShapes(project, machine, bs, ids).map(a => [a.id, a]));
    root.current?.querySelectorAll<SVGPathElement>('[data-ar],[data-hit]').forEach(e => { const s = by.get(e.dataset.ar ?? e.dataset.hit!); if (s) e.setAttribute('d', s.d); });
    each('[data-lb]', (e, id) => { const s = by.get(id); if (s) { e.style.left = `${s.label[0]}px`; e.style.top = `${s.label[1]}px`; } });
  };
  /** As it was drawn last: the project may change under the hand. */
  const latest = useRef({ boxes, paint });
  latest.current = { boxes, paint };
  const here = (ev: { clientX: number; clientY: number }): [number, number] => { const r = root.current!.getBoundingClientRect(), z = r.width / 100; return [(ev.clientX - r.left) / z, (ev.clientY - r.top) / z]; };
  const moveState = (e: React.PointerEvent, id: Id) => {
    const from = here(e), box = () => latest.current.boxes.find(b => b.id === id), by = (ev: { clientX: number; clientY: number }, b: StateBox): [number, number] => { const q = here(ev); return [snap(b.x + q[0] - from[0]), snap(b.y + q[1] - from[1])]; };
    const put = (b: StateBox, x: number, y: number) => {
      const el = root.current?.querySelector<HTMLElement>(`[data-state="${id}"]`);
      if (el) el.style.translate = x === b.x && y === b.y ? '' : `${x - b.x}px ${y - b.y}px`;
      latest.current.paint(latest.current.boxes.map(o => (o === b ? { ...b, x, y } : o))); onMoving?.(id, x - b.x, y - b.y);
    }, back = () => { const b = box(); if (b) put(b, b.x, b.y); };
    drag(e, {
      move: ev => { const b = box(); if (b) put(b, ...by(ev, b)); },
      // Back as React knows it, then the edit: both in the same image.
      up: (ev, moved) => { const b = box(); back(); if (moved && b) api.send([{ do: 'changeState', machine: at, id, change: { at: by(ev, b) } }]); },
      cancel: back,
    });
  };
  const pull = (e: React.PointerEvent, id: Id) => {
    const target = (ev: PointerEvent) => { const t = under(ev.clientX, ev.clientY, '[data-state]'); return t && root.current!.contains(t) ? t : null; }, light = (t: HTMLElement | null) => each('[data-state]', el => el.classList.toggle('drop', el === t));
    const end = () => { tmp.current?.setAttribute('d', ''); light(null); };
    drag(e, {
      move: ev => { const b = latest.current.boxes.find(b => b.id === id), q = here(ev); if (b) tmp.current!.setAttribute('d', `M${b.x + b.w + 5},${b.y + b.h / 2}L${q[0]},${q[1]}`); light(target(ev)); },
      up: (ev, moved) => { end(); if (!moved) return; const t = target(ev), q = here(ev); addArrow(api, at, trail, id, t ? t.dataset.state! : { x: q[0], y: q[1] - 20 }); },
      cancel: end,
    });
  };

  const first = boxes.find(b => b.id === machine.first), url = `url(#${mark})`;
  const looksAt = (a: ArrowShape) => channel !== null && JSON.stringify([a.arrow.if, a.arrow.when]).includes(`"channel":"${channel}"`);
  return <div ref={root} className="abi" data-at={JSON.stringify(at)} style={{ left: x, top: y }}>
    <svg className="ars" aria-hidden>
      <defs><marker id={mark} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z" fill="context-stroke" /></marker></defs>
      {first && <><circle cx={first.x - 30} cy={first.y + 20} r="5" className="first" /><path className="w ar" markerEnd={url} d={`M${first.x - 25},${first.y + 20}L${first.x - 4},${first.y + 20}`} /></>}
      {arrows.map(a => <g key={a.id}>
        <path className={`w ar ${selArrow === a.id ? 'sel' : ''}`} data-ar={a.id} markerEnd={url} d={a.d} />
        <path className="hit" data-hit={a.id} d={a.d} onPointerDown={e => { if (e.button) return; e.stopPropagation(); api.select({ is: 'arrow', at, trail, id: a.id }); }} />
      </g>)}
      <path ref={tmp} className="w ar lit" markerEnd={url} />
    </svg>
    {arrows.map(a => { const sign = signs.of(arrowKey(at.graph, at.node, a.id)); return <button key={a.id} className={`lb ${selArrow === a.id ? 'sel' : ''} ${looksAt(a) ? 'chl' : ''} ${signs.proposed?.of(arrowKey(at.graph, at.node, a.id)) ? 'proposed' : ''} ${sign?.level ?? ''}`} data-lb={a.id} {...(signs.proposed?.of(arrowKey(at.graph, at.node, a.id)) && { 'aria-description': 'Proposed' })} style={{ left: a.label[0], top: a.label[1] }}
      title={sign?.texts.join('\n') ?? (a.order ? lookedAt(a.order) : undefined)}
      onPointerDown={e => { if (e.button) return; e.stopPropagation(); api.select({ is: 'arrow', at, trail, id: a.id }); }} onDoubleClick={e => e.stopPropagation()}>{a.order && <i>{a.order}</i>}{a.text}<b className="left" /></button>; })}
    {boxes.map(b => { const sign = signs.of(stateKey(at.graph, at.node, b.id)); return <div key={b.id} className={`n st ${selState === b.id ? 'sel' : ''} ${b.state.end ? 'end' : ''} ${lit.includes(b.id) ? 'chl' : ''} ${channel !== null && b.state.sets?.some(s => s.channel === channel) ? 'chl' : ''} ${signs.proposed?.of(stateKey(at.graph, at.node, b.id)) ? 'proposed' : ''} ${sign?.level ?? ''}`} data-state={b.id} {...(signs.proposed?.of(stateKey(at.graph, at.node, b.id)) && { title: 'Proposed' })} style={{ left: b.x, top: b.y, width: b.w, '--nm': `${nameSize(b.state.name, b.w - 28, 38, 32)}px` } as React.CSSProperties}
      onPointerDown={e => { if (e.button || (e.target as Element).closest('button')) return; e.stopPropagation(); api.select({ is: 'state', at, trail, id: b.id }); moveState(e, b.id); }}
      onDoubleClick={e => { e.stopPropagation(); if (b.state.inside) api.go({ at: 'graph', trail, machine: { node: at.node, inside: [...at.inside ?? [], b.id] } }); }}>
      <span><b>{b.state.name}<i className="sec" /></b>{b.line && <small>{b.line}</small>}</span>
      {b.state.inside && <button className="x" title="Open the states inside" onClick={() => api.go({ at: 'graph', trail, machine: { node: at.node, inside: [...at.inside ?? [], b.id] } })}>⤢</button>}
      <SignMark sign={sign} />
      <span className="tr" title="Drag to another state, or to an empty place" onPointerDown={e => { if (e.button) return; e.stopPropagation(); pull(e, b.id); }} />
    </div>; })}
  </div>;
});
