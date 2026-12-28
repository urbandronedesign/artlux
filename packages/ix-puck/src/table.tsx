// The table without a table: its pucks and four fingers under the mouse or on a touch screen. It draws what `sim` says and tells it what
// the hands do; the piece is played by the host, with the images of `sim.frames()`.
import { memo, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Project, PuckId } from '@artlux/ix-contracts';
import { Disc, printedColour, Sign } from './disc.tsx';
import { createHand } from './hand.ts';
import { PUCK_MM, SIDES } from './layout.ts';
import type { Side } from './layout.ts';
import type { Url } from './page.tsx';
import { PuckPages } from './pages.tsx';
import type { Feed } from './shown.ts';
import { FINGERS } from './sim.ts';
import { WHEEL_DEGREES } from './turner.tsx';
import type { Sim } from './sim.ts';
import { hasScene } from './view.ts';
import { Faults, loseFeet, Printed, Tape } from './tools.tsx';

export interface PuckTableProps { project: Project; sim: Sim; feed: Feed; /** Where the browser finds a picture of the project. */ url?: Url | undefined;
  /** Drawn on the glass in place of the pages, for instance the real page of the table in a frame. No mouse gets there: it only moves the simulated fingers, and what they press is decided by the recognition. `scale`: pixels for one mm; it changes with the zoom, so a frame keeps its own size and is scaled. */
  picture?: ((scale: number) => React.ReactNode) | undefined;
  /** In a window that has the shape of the table: one sees all of it, from edge to edge. `bar`: one line of 40 px over it, with the pucks and *New visit*; `bare`: nothing over it. The rest is in `TableTools`. */
  framed?: 'bar' | 'bare' | undefined;
  /** For a host that has the view in a menu of its own. `free`: somebody zoomed or moved the table. Absent: kept here. */
  look?: LookName | undefined; onLook?: ((l: LookName) => void) | undefined }
export type LookName = 'whole' | 'follow' | 'free';
/** The first finger that moves less than this has tapped. */
const STILL_PX = 4, HANDLE_MM = 45, STEP_MM = 10, STEP_DEGREES = 15, TAP_MS = 100;
/** CSS says 96 pixels for an inch, so on most screens a puck is then as large as in the hand. */
export const LIFE = 96 / 25.4;
const MOST = 10;
/** How one looks at the table. *Follow* keeps the last used puck in the middle; `scale` null: about life-size, as far as its page fits. */
type Look = { is: 'whole' } | { is: 'follow'; scale: number | null } | { is: 'free'; scale: number; x: number; y: number };
/** What was chosen, for as long as this table lives: the panel may be made again in another place, and must not jump. */
const LOOKS = new WeakMap<Sim, Look>();
/** Around a puck, so that a usual page is seen whole. */
const PAGE_MM = 230;

export const PuckTable = memo(function PuckTable({ project, sim, feed, url, picture, framed, look: asked, onLook }: PuckTableProps) {
  const [, again] = useReducer((n: number) => n + 1, 0), [size, setSize] = useState({ w: 0, h: 0 }), [full, setFull] = useState(false), [last, setPuck] = useState<PuckId>(1), /** Used after the last puck: then the view follows it. */ [lastThing, setThing] = useState<string | null>(() => (sim.known.some(p => sim.pucks[p].on) ? null : sim.objects.find(o => o.on)?.id ?? null)), [chosen, choose] = useState<Look | null>(() => LOOKS.get(sim) ?? null);
  const setLast = (p: PuckId) => { setPuck(p); setThing(null); };
  const setLook = (l: Look) => { LOOKS.set(sim, l); choose(l); if (l.is !== asked) onLook?.(l.is); }, see = (l: 'whole' | 'follow') => setLook(l === 'whole' ? { is: l } : { is: l, scale: null });
  // The host says another one: what was seen here is given up.
  useEffect(() => { if (asked !== undefined && asked !== 'free') choose(c => (c && c.is !== asked ? null : c)); }, [asked]);
  const root = useRef<HTMLElement>(null), room = useRef<HTMLDivElement>(null), glass = useRef<HTMLDivElement>(null), held = useRef(new Map<number, (e: PointerEvent | null, up: boolean) => void>()), stood = useRef<{ x: number; y: number } | null>(null), { table } = sim;
  useEffect(() => sim.subscribe(again), [sim]);
  useLayoutEffect(() => {
    const e = room.current!, o = new (e.ownerDocument.defaultView as Window & typeof globalThis).ResizeObserver(() => setSize({ w: e.clientWidth, h: e.clientHeight }));
    setSize({ w: e.clientWidth, h: e.clientHeight }); o.observe(e);
    return () => o.disconnect();
  }, []);
  // The signs have their words as long as all of them fit in one line: so it is measured, with what the bar holds now.
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const e = bar.current;
    if (!e) return;
    e.classList.remove('tight');
    const l = [...e.children].filter(c => !c.classList.contains('sp')), need = l.reduce((s, c) => s + c.getBoundingClientRect().width + 6, 16);
    e.classList.toggle('tight', !framed && need > e.clientWidth);
  }, [size.w, framed, sim.recording, sim.writes, sim.speed === null, sim.missed]);
  // It opens where it belongs, and does not fly there.
  const [glides, setGlides] = useState(false);
  useEffect(() => { if (!size.w || glides) return; const w = room.current!.ownerDocument.defaultView!, t = w.setTimeout(() => setGlides(true), 100); return () => w.clearTimeout(t); }, [size.w, glides]);
  const air = framed ? 0 : size.w < 420 ? 18 : 30, fits = Math.max(0.02, Math.min((size.w - 2 * air) / table.w, (size.h - 2 * air) / table.h)), /** The table is not in the hands of the mouse: a kept visit is played, or somebody touches the real one. */ replays = sim.speed !== null || sim.real;
  const scene = useMemo(() => hasScene(project), [project]);
  const look: Look = chosen ?? (asked === 'whole' || (framed && asked !== 'follow') || (asked === undefined && !framed && scene) ? { is: 'whole' } : { is: 'follow', scale: null });
  const scale = look.is === 'whole' ? fits : Math.max(fits, Math.min(MOST, look.scale ?? Math.min(LIFE, Math.min(size.w, size.h) / PAGE_MM)));
  const mm = (e: { clientX: number; clientY: number }) => { const r = glass.current!.getBoundingClientRect(), s = now.current.scale; return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s }; };
  const poses = replays ? [...feed.now?.pucks ?? [], ...feed.now?.waiting ?? []] : null;
  /** The third one on the table: two play. The recognition says which one that is. */
  const waits = (p: PuckId) => !!feed.now?.waiting?.some(q => q.puck === p) && (replays || sim.pucks[p].on), waiting = sim.known.find(waits);
  // It is said when the image after next comes, and nobody moves anything then.
  const third = sim.known.length > 2;
  useEffect(() => { if (!third) return; let was = ''; return feed.subscribe(() => { const now = (feed.now?.waiting ?? []).map(q => q.puck).join(); if (now !== was) { was = now; again(); } }); }, [feed, third]);
  const seen = (p: PuckId) => { const pose = poses?.find(q => q.puck === p); return poses ? (pose ? { on: true, lost: pose.state === 'lost', x: pose.at.x, y: pose.at.y, angle: pose.angle } : null) : { ...sim.pucks[p], lost: sim.isLost(p) }; };
  // What one looks at is in the middle of the panel. While a hand holds something the table stays where it is, or it would run away under the hand.
  const target = sim.objects.find(o => o.id === lastThing) ?? seen(last), wanted = look.is === 'whole' ? { x: table.w / 2, y: table.h / 2 } : look.is === 'free' ? { x: look.x, y: look.y } : target ? { x: target.x, y: target.y } : stood.current ?? { x: table.w / 2, y: table.h / 2 };
  const middle = held.current.size && look.is === 'follow' && stood.current ? stood.current : wanted;
  stood.current = middle;
  const left = size.w / 2 - middle.x * scale, top = size.h / 2 - middle.y * scale;
  const now = useRef({ scale, middle, look, size, fits }); now.current = { scale, middle, look, size, fits };
  /** Kept on the table, so one never loses it. */
  const free = (s: number, x: number, y: number) => { const { fits } = now.current; setLook(s <= fits * 1.01 ? { is: 'whole' } : { is: 'free', scale: Math.min(MOST, s), x: Math.min(table.w, Math.max(0, x)), y: Math.min(table.h, Math.max(0, y)) }); };
  // A puck that the table does not see comes back by itself; nobody touches anything then.
  const lost = sim.known.some(p => sim.isLost(p));
  useEffect(() => { if (!lost) return; const t = setInterval(again, 100); return () => clearInterval(t); }, [lost]);

  // ---- hands. Each finger holds one thing, from down to up.
  useEffect(() => {
    // It may stand in a window of its own.
    const w = root.current!.ownerDocument.defaultView!;
    const move = (e: PointerEvent) => held.current.get(e.pointerId)?.(e, false), up = (e: PointerEvent) => { const f = held.current.get(e.pointerId); held.current.delete(e.pointerId); if (f) { f(e.type === 'pointerup' ? e : null, true); again(); } };
    const away = () => { const all = [...held.current.values()]; held.current.clear(); for (const f of all) f(null, true); };
    // Space holds the table, as a middle button does, for a trackpad. Only over the table: elsewhere it is somebody else's key.
    const space = (e: KeyboardEvent) => { if (e.code !== 'Space' || !(e.type === 'keyup' || root.current!.matches(':hover')) || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target as Element).tagName ?? '')) return; if (e.type === 'keydown') { e.preventDefault(); e.stopPropagation(); } root.current!.classList.toggle('moves', e.type === 'keydown'); };
    w.addEventListener('pointermove', move); w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up); w.addEventListener('blur', away); w.addEventListener('keydown', space, true); w.addEventListener('keyup', space, true);
    return () => { w.removeEventListener('pointermove', move); w.removeEventListener('pointerup', up); w.removeEventListener('pointercancel', up); w.removeEventListener('blur', away); w.removeEventListener('keydown', space, true); w.removeEventListener('keyup', space, true); away(); };
  }, []);
  /** The piece zooms with fingers: then the wheel and the middle button are fingers. With Ctrl, and with Space, one still moves the table itself. */
  const zooms = useMemo(() => [project.root, ...[...Object.values(project.blocks), ...Object.values(project.pucks)].map(p => p.graph)].some(g => Object.values(g.nodes).some(n => /^artlux\/touch-(gesture|orbit)@/.test(n.use))), [project]), fingery = useRef(zooms); fingery.current = zooms;
  const hand = useMemo(() => createHand(sim, () => FINGERS - sim.fingers.size), [sim]);
  useEffect(() => () => hand.stop(), [hand]);
  // React listens to the wheel without the right to stop the page from scrolling.
  useEffect(() => {
    const e = room.current!, wheel = (ev: WheelEvent) => {
      const p = Number((ev.target as Element).closest<HTMLElement>('[data-disc]')?.dataset.disc) as PuckId;
      ev.preventDefault();
      const o = (ev.target as Element).closest<HTMLElement>('[data-thing]')?.dataset.thing;
      if (o !== undefined && sim.speed === null && !ev.ctrlKey) { const by = ev.deltaY || ev.deltaX, was = sim.objects.find(x => x.id === o); if (was && by) { setThing(o); sim.placeObject(o, { angle: was.angle + Math.sign(by) * (ev.shiftKey ? 1 : WHEEL_DEGREES) }); } return; }
      if (!p && fingery.current && !ev.ctrlKey && sim.speed === null && !sim.real) { if (ev.deltaY) setFull(!hand.zoom(mm(ev), Math.exp(-ev.deltaY * (ev.deltaMode ? 0.05 : 0.0018)))); return; }
      if (!p || sim.speed !== null || sim.real || ev.ctrlKey) {
        const { scale, middle, look, size, fits } = now.current, s = Math.min(MOST, Math.max(fits, scale * Math.exp(-ev.deltaY * (ev.deltaMode ? 0.05 : ev.ctrlKey ? 0.01 : 0.0018))));
        if (look.is === 'follow') { setLook({ is: 'follow', scale: s }); return; }
        // What is under the pointer stays under it.
        const r = e.getBoundingClientRect(), dx = ev.clientX - r.left - size.w / 2, dy = ev.clientY - r.top - size.h / 2;
        free(s, middle.x + dx / scale - dx / s, middle.y + dy / scale - dy / s);
        return;
      }
      setLast(p);
      const by = ev.deltaY || ev.deltaX;
      if (by) sim.turn(p, sim.pucks[p].angle + Math.sign(by) * (ev.shiftKey ? 1 : WHEEL_DEGREES));
    };
    e.addEventListener('wheel', wheel, { passive: false });
    return () => e.removeEventListener('wheel', wheel);
  }, [sim, hand]);
  /** Before anything else gets it: the middle button, or Space, takes the table itself. */
  const pan = (e: React.PointerEvent) => {
    root.current!.focus({ preventScroll: true });
    if (e.button !== 1 && !(e.button === 0 && root.current!.classList.contains('moves'))) return;
    e.preventDefault(); e.stopPropagation();
    if (e.button === 1 && zooms && !replays) { const h = hand.move(mm(e)); setFull(!h); if (h) held.current.set(e.pointerId, (ev, up) => { if (ev) h.to(mm(ev)); if (up) h.up(); }); return; }
    const { scale, middle } = now.current, x0 = e.clientX, y0 = e.clientY;
    if (scale <= now.current.fits * 1.01) return;
    held.current.set(e.pointerId, ev => { if (ev) free(scale, middle.x - (ev.clientX - x0) / scale, middle.y - (ev.clientY - y0) / scale); });
  };
  const grab = (p: PuckId, turning: boolean) => (e: React.PointerEvent<Element>) => {
    if (e.button !== 0) return;
    e.stopPropagation(); setLast(p);
    if (replays) return;
    const from = mm(e), puck = sim.pucks[p], off = { x: puck.x - from.x, y: puck.y - from.y }, x0 = e.clientX, y0 = e.clientY, toward = (q: { x: number; y: number }) => Math.atan2(q.x - sim.pucks[p].x, sim.pucks[p].y - q.y) * 180 / Math.PI, turn = puck.angle - toward(from);
    let moved = false;
    held.current.set(e.pointerId, (ev, up) => {
      if (!ev) return;
      // On a small table the handle lies over the buttons of the puck: a click on it that turns nothing is a finger on what is under it.
      if (up && turning && !moved) { const id = sim.finger(from, false); if (id !== null) setTimeout(() => { sim.lift(id); again(); }, TAP_MS); return; }
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < STILL_PX) return;
      moved = true;
      const q = mm(ev);
      if (turning) { const a = turn + toward(q); sim.turn(p, ev.shiftKey ? Math.round(a / STEP_DEGREES) * STEP_DEGREES : a); } else sim.move(p, q.x + off.x, q.y + off.y);
    });
  };
  /** Also on a button: the finger is on the glass, and the table sees it there. */
  const touch = (e: React.PointerEvent) => {
    if (e.button !== 0 || replays) return;
    const at = mm(e), old = (e.target as Element).closest<HTMLElement>('[data-finger]'), stays = e.shiftKey, id = old ? Number(old.dataset.finger) : sim.finger(at, stays), x0 = e.clientX, y0 = e.clientY;
    if (id === null) { setFull(true); return; }
    setFull(false);
    let moved = false;
    held.current.set(e.pointerId, (ev, up) => {
      if (ev && (moved ||= Math.hypot(ev.clientX - x0, ev.clientY - y0) >= STILL_PX)) sim.moveFinger(id, mm(ev));
      if (up && (old ? !moved : !stays)) sim.lift(id);
    });
  };
  /** The table sees four fingers. The fifth is not there at all: not for the page under it either. */
  const fifth = (e: React.PointerEvent) => { if (e.button !== 0 || replays || sim.fingers.size < FINGERS || (e.target as Element).closest('[data-finger], [data-disc], [data-thing]')) return; e.stopPropagation(); setFull(true); };
  const key = (p: PuckId) => (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || replays) return;
    const { x, y, angle } = sim.pucks[p], way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (way && e.shiftKey) sim.turn(p, angle + (way[0]! || way[1]!) * STEP_DEGREES); else if (way) sim.move(p, x + way[0]! * STEP_MM, y + way[1]! * STEP_MM); else if (e.key === 'Enter') sim.put(p, !sim.pucks[p].on); else return;
    e.preventDefault(); e.stopPropagation();
  };
/** The things that are no pucks: dragged and turned as those. The wheel turns them too. */
  const things = sim.objects, thing = (id: string) => sim.objects.find(o => o.id === id)!, replayed = sim.speed !== null;
  const take = (id: string, turning: boolean) => (e: React.PointerEvent<Element>) => {
    if (e.button !== 0) return;
    e.stopPropagation(); setThing(id);
    if (replayed) return;
    const from = mm(e), o = thing(id), off = { x: o.x - from.x, y: o.y - from.y }, toward = (q: { x: number; y: number }) => { const o = thing(id); return Math.atan2(q.x - o.x, o.y - q.y) * 180 / Math.PI; }, turn = o.angle - toward(from), x0 = e.clientX, y0 = e.clientY;
    let moved = false;
    held.current.set(e.pointerId, ev => {
      if (!ev || !(moved ||= Math.hypot(ev.clientX - x0, ev.clientY - y0) >= STILL_PX)) return;
      const q = mm(ev);
      if (turning) { const a = turn + toward(q); sim.placeObject(id, { angle: ev.shiftKey ? Math.round(a / STEP_DEGREES) * STEP_DEGREES : a }); } else sim.placeObject(id, { on: true, x: q.x + off.x, y: q.y + off.y });
    });
  };
  const thingKey = (id: string) => (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || replayed) return;
    const { x, y, angle, on } = thing(id), way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (way && e.shiftKey) sim.placeObject(id, { angle: angle + (way[0]! || way[1]!) * STEP_DEGREES }); else if (way) sim.placeObject(id, { on: true, x: x + way[0]! * STEP_MM, y: y + way[1]! * STEP_MM }); else if (e.key === 'Enter') sim.placeObject(id, { on: !on }); else return;
    e.preventDefault(); e.stopPropagation();
  };
  const lose = () => loseFeet(sim, last), any = sim.known.some(p => sim.pucks[p].on) || things.some(o => o.on);
  const pages = useMemo(() => <PuckPages project={project} feed={feed} table={table} scale={scale} sides={sim.sides} url={url} onHand={sim.hand} />, [project, feed, table, scale, sim, sim.sides, url]);
  /** On the real table feet and fingers are all points: what lies on a disc is a foot. */
  const fingers = sim.real ? sim.points.filter(p => !poses!.some(q => Math.hypot(q.at.x - p.x, q.at.y - p.y) < PUCK_MM)).map(p => ({ id: p.id, x: p.x, y: p.y, stays: false })) : replays ? sim.points.filter(p => p.id >= 1000).map(p => ({ id: p.id - 1000, x: p.x, y: p.y, stays: false })) : [...sim.fingers].map(([id, f]) => ({ id, ...f }));

  return <section ref={root} tabIndex={-1} className={`ixp ixp-table ${framed ? 'framed' : ''}`} aria-label="Simulated table" onKeyDown={e => { if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey && (e.target as Element).tagName !== 'SELECT') { e.stopPropagation(); lose(); } }}>
    {framed !== 'bare' && <div ref={bar} className="bar">
      {sim.known.map(p => <span key={p} className="who"><button className={`bt ${sim.pucks[p].on ? 'on' : ''}`} aria-pressed={sim.pucks[p].on} disabled={replays} title={waits(p) ? 'It waits: two pucks play at once. Lift it' : sim.pucks[p].on ? 'Lift it' : 'Put it on the table'} onClick={() => { setLast(p); sim.put(p, !sim.pucks[p].on); }}><i style={{ background: printedColour(sim.printed[p - 1]!) }} />Puck {p}</button>
        {!framed && <Printed sim={sim} puck={p} />}</span>)}
      {things.length > 0 && <span className="objects" role="group" aria-label="Objects">{things.map(o => <button key={o.id} className={`bt ${o.on ? 'on' : ''}`} aria-pressed={o.on} disabled={replayed} title={o.on ? `Take ${o.name} away` : `Put ${o.name} on the table`} onClick={() => { setThing(o.id); sim.placeObject(o.id, { on: !o.on }); }}>{o.name}</button>)}</span>}
      <button className="bt" disabled={replays} aria-label="New visit" title="Everything starts again, as for the next visitor" onClick={() => sim.hand({ kind: 'newVisit' })}><Sign of="visit" /><span className="w">New visit</span></button>
      {!framed && <><Tape sim={sim} />
      <span className="sp" />
      <Faults sim={sim} last={last} />
      <span className="seg" role="group" aria-label="View"><button className={look.is === 'whole' ? 'on' : ''} aria-pressed={look.is === 'whole'} aria-label="Whole table" title="The whole table. Wheel over the glass: zoom. Middle button or Space: move" onClick={() => see('whole')}><Sign of="whole" /><span className="w">Whole table</span></button><button className={look.is === 'follow' ? 'on' : ''} aria-pressed={look.is === 'follow'} aria-label="Follow" title="What was used last stays in the middle, about life-size" onClick={() => see('follow')}><Sign of="follow" /><span className="w">Follow</span></button></span></>}
    </div>}
    <div ref={room} className="room" onPointerDownCapture={pan} onMouseDown={e => { if (e.button === 1) e.preventDefault(); }}>
      <div ref={glass} className={`glass ${replays ? 'replays' : ''} ${glides && look.is === 'follow' && !held.current.size && !replays ? 'glides' : ''}`} style={{ transform: `translate(${left}px, ${top}px)`, width: table.w * scale, height: table.h * scale, '--tip': `${Math.min(22, Math.max(9, 14 * scale))}px`, '--knob': `${Math.min(11, Math.max(5, 9 * scale))}px` } as React.CSSProperties} onPointerDownCapture={fifth} onPointerDown={touch} onContextMenu={e => e.preventDefault()}>
        <div className="clip">
          {picture ? <div className="picture">{picture(scale)}</div> : pages}
          {/* Only those that stand there: one that is away is put down in the bar. */}
          {things.filter(o => o.on).map(o => <div key={o.id} data-thing={o.id} tabIndex={0} role="button" aria-label={o.name} className="object" title="Drag. Wheel: turn. Double-click: take it away" style={{ transform: `translate(${o.x * scale}px, ${o.y * scale}px) rotate(${o.angle}deg)` }} onPointerDown={take(o.id, false)} onDoubleClick={() => { if (!replayed) sim.placeObject(o.id, { on: false }); }} onKeyDown={thingKey(o.id)}>
            <span className="body" style={{ width: o.width * scale, height: o.depth * scale, margin: `${-o.depth * scale / 2}px ${-o.width * scale / 2}px` }}><b>{o.name}</b></span>
            {!replayed && <i className="turn" title="Turn it. Shift: 15° steps" style={{ top: -(o.depth / 2 + 12) * scale }} onPointerDown={take(o.id, true)} />}</div>)}
          {sim.known.map(p => { const q = seen(p); return q && <div key={p} data-disc={p} tabIndex={0} role="button" aria-label={`Puck ${p}`} className={`puck ${q.on ? '' : 'off'} ${q.lost ? 'lost' : ''} ${waits(p) ? 'waits' : ''} ${last === p ? 'last' : ''}`} title={q.on ? 'Drag. Wheel: turn. Double-click: lift' : 'Double-click: put it down'}
            style={{ transform: `translate(${q.x * scale}px, ${q.y * scale}px) rotate(${q.angle}deg)` }} onPointerDown={grab(p, false)} onDoubleClick={() => { if (!replays) sim.put(p, !sim.pucks[p].on); }} onKeyDown={key(p)}>
            <svg viewBox={`${-PUCK_MM} ${-PUCK_MM} ${2 * PUCK_MM} ${2 * PUCK_MM}`} style={{ width: 2 * PUCK_MM * scale, height: 2 * PUCK_MM * scale, margin: -PUCK_MM * scale }}><Disc who={p} number={sim.printed[p - 1]} /></svg>
            {q.on && !replays && <i className="turn" title="Turn it. Shift: 15° steps" style={{ top: -HANDLE_MM * scale }} onPointerDown={grab(p, true)} />}</div>; })}
          {fingers.map(f => <i key={f.id} data-finger={f.id} className={`finger ${f.stays ? 'stays' : ''}`} title={f.stays ? 'Click: take it away' : undefined} style={{ transform: `translate(${f.x * scale}px, ${f.y * scale}px)` }} />)}
        </div>
      </div>
      {!framed && SIDES.map(s => <Visitors key={s} side={s} sim={sim} on={sim.sides.includes(s)} at={s === 'left' || s === 'right' ? { left: s === 'left' ? Math.max(9, left - 14) : Math.min(size.w - 9, left + table.w * scale + 14), top: size.h / 2 } : { left: size.w / 2, top: s === 'top' ? Math.max(9, top - 13) : Math.min(size.h - 9, top + table.h * scale + 13) }} />)}
      {sim.real && <p className="say">Somebody touches the real table</p>}
      {!any && !replays && <p className="say">Double-click a puck to put it down</p>}
      {waiting !== undefined && !full && <p className="say">Puck {waiting} waits: two pucks at most. Lift one of the others</p>}
      {full && <p className="say">{FINGERS} fingers at most. Click one to take it away</p>}
    </div>
  </section>;
});

/** Where visitors stand: a page turns to the nearest of these sides. */
function Visitors({ side, on, sim, at }: { side: Side; on: boolean; sim: Sim; at: React.CSSProperties }) {
  const alone = on && sim.sides.length === 1;
  return <button className={`side ${side} ${on ? 'on' : ''}`} style={at} aria-pressed={on} aria-label={`Visitors at the ${side}`} title={on ? 'Visitors stand here' : 'Nobody stands here'} onPointerDown={e => e.stopPropagation()} onClick={() => { if (!alone) sim.setSides(on ? sim.sides.filter(s => s !== side) : [...sim.sides, side]); }}><Sign of="person" /></button>;
}
