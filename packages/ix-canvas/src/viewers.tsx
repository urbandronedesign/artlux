// A picture in a window of its own, inside the app: before it goes to a screen, and while one works elsewhere. Several at once; each can be docked as the other half of the canvas.
// Where they stand and how one looks into them is in the View: never in the project, and it changes nothing on the screens.
import { memo, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cardText, RENDERER_3D } from '@artlux/ix-contracts';
import type { Id, Project } from '@artlux/ix-contracts';
import { gesture, useApi, useStore } from './api.ts';
import type { CanvasApi } from './api.ts';
import { GRIPS, inside, moved, resized, spotOf } from './desk.ts';
import type { Grip, Rect, Spot, Thing } from './desk.ts';
import { useLive, write } from './live.ts';
import { LooksContext, LookView } from './look.tsx';
import { CAMERA, keepView, lookOf, matrixOf, movedBy, nearer, ORBIT, orbitFrom, placeIn, ratioNow, sizeText, spotIn, START_VIEW, TAP, turnedBy } from './looks.ts';
import type { Orbit } from './looks.ts';
import { useRun } from './machine.tsx';
import { graphAt, nodeName, own } from './model.ts';
import { inputNow } from './values.ts';

export interface LookHere { path: string; node: Id; trail: Id[] }
export interface Viewer extends LookHere { /** Where it stands; absent: where there is room. */ spot?: Spot | undefined; orbit?: Orbit | undefined; /** Of a flat picture: how it is moved and enlarged. */ flat?: { x: number; y: number; z: number } | undefined; helpers?: boolean; big?: boolean }
export const idOf = (l: LookHere): string => JSON.stringify([l.trail, l.path, l.node]);
const MOST = 12;
/** A 3D picture that is drawn smaller now, or why it is not: else its author would wonder why Automatic does nothing. */
const drawnText = (d: number | string | undefined): string | false => d !== undefined && (typeof d === 'number' ? `drawn at ${Math.round(d * 100)} %` : `full size: ${d}`);

const list = (api: CanvasApi): Viewer[] => api.view.get().viewers ?? [];
const change = (api: CanvasApi, id: string, c: Partial<Viewer>) => api.view.set({ viewers: list(api).map(v => (idOf(v) === id ? { ...v, ...c } : v)) });
/** Its window, before the others. */
export function openLook(api: CanvasApi, here: LookHere): void {
  const id = idOf(here), l = list(api), old = l.find(v => idOf(v) === id);
  if (api.view.get().panes.some(p => p.at === 'look' && idOf(p) === id)) return api.say('It is open beside the canvas');
  api.view.set({ viewers: [...l.filter(v => v !== old), old ?? { path: here.path, node: here.node, trail: here.trail }].slice(-MOST) });
}
const close = (api: CanvasApi, id: string) => api.view.set({ viewers: list(api).filter(v => idOf(v) !== id) });
/** What was kept on this PC may be from another version. */
export const soundViewers = (v: unknown): Viewer[] => (Array.isArray(v) ? v.filter((x): x is Viewer => !!x && typeof x.path === 'string' && typeof x.node === 'string' && Array.isArray(x.trail)).map(({ path, node, trail, spot }) => ({ path, node, trail, ...(spot && [spot.x, spot.y, spot.w].every(Number.isFinite) && { spot }) })).slice(-MOST) : []);

const DRAWN = { full: 'M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3', back: 'M9 2v5h5M14 2L9 7M7 14V9H2M2 14l5-5', dock: 'M2 3h12v10H2zM9 3v10', out: 'M2 6h9v8H2zM5 6V2h9v8h-3', close: 'M3 3l10 10M13 3L3 13', grid: 'M2 13h12M2 9h12M5 13l2-8M11 13L9 5M2 5h12', info: 'M8 7v5M8 3.5v1M2 8a6 6 0 1 0 12 0a6 6 0 1 0-12 0' };
const Tool = ({ of, name, on, onClick }: { of: keyof typeof DRAWN; name: string; on?: boolean; onClick: () => void }) => <button className={`tool t-${of}`} aria-label={name} title={name} aria-pressed={on} onClick={onClick}><svg viewBox="0 0 16 16" aria-hidden><path d={DRAWN[of]} /></svg></button>;

/** The picture under the hand, with its keys. The same in a window and beside the canvas. */
function Stage({ v: kept, project, set: keep, onRatio, onSize, numbers }: { v: Viewer; project: Project; set: (c: Partial<Viewer>) => void; onRatio: (r: number) => void; onSize: (text: string) => void; numbers: boolean }) {
  // While the hand moves it is only here; it is kept when it rests.
  const [hand, setHand] = useState<Partial<Viewer> | null>(null), v = hand ? { ...kept, ...hand } : kept, later = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), mine = useRef(hand); mine.current = hand;
  const set = (c: Partial<Viewer>) => { mine.current = { ...mine.current, ...c }; setHand(mine.current); clearTimeout(later.current); later.current = setTimeout(rest, 250); }, rest = () => { clearTimeout(later.current); const c = mine.current; mine.current = null; setHand(null); if (c) keep(c); };
  useEffect(() => () => clearTimeout(later.current), []);
  /** The fingers that lie on it. Closed, it lets them go: nobody else would. */
  const lost = useRef(new Set<() => void>()); useEffect(() => () => { for (const f of [...lost.current]) f(); }, []);
  const api = useApi(), side = useContext(LooksContext), root = useRef<HTMLDivElement>(null), info = useRef<HTMLElement>(null), run = useRun(v.trail), node = own(graphAt(project, v.path)?.nodes, v.node), deep = node?.use === RENDERER_3D, look = node && lookOf(node), [ratio, setRatio] = useState(look?.ratio ?? 16 / 9), key = useRef<string | null>(null);
  const now = useRef(v); now.current = v;
  const tell = () => { const k = key.current, { orbit: o, helpers } = now.current; if (k && deep) side?.view(k, o || helpers ? { ...(o && { camera: { matrix: matrixOf(o), angle: o.angle, orbit: o } }), helpers: !!helpers } : null); };
  useEffect(tell, [v.orbit, v.helpers, side]);
  // The view is that of this window: closed, the picture is again as the patch says.
  useEffect(() => () => { if (key.current) side?.view(key.current, null); key.current = null; }, [side]);
  useEffect(() => { onRatio(ratio); }, [ratio]);
  useLive(() => { const s = numbers && key.current ? side?.stats(key.current) : null; write(info.current, !numbers ? '' : !s ? '–' : [`${Math.round(s.fps)} images/s`, `${s.ms.toFixed(1)} ms`, s.copies !== undefined && `${s.copies} copies`, s.triangles !== undefined && `${s.triangles.toLocaleString('en')} triangles`, s.bytes !== undefined && `${cardText(s.bytes)} on the graphics card`, drawnText(s.drawn)].filter(Boolean).join(' · ')); });
  /** Where the camera is now, before the hand moves it. */
  const orbit = (): Orbit => {
    if (now.current.orbit) return now.current.orbit;
    const g = graphAt(api.project, v.path), w = g?.wires.find(w => w.to[0] === v.node && w.to[1] === 'Camera'), c = w && own(g!.nodes, w.from[0]);
    if (!w || !c || (c.use !== ORBIT && c.use !== CAMERA)) return START_VIEW;
    return orbitFrom(c.use, Object.fromEntries((api.pins(c.use, c.set ?? {})?.in ?? []).map(p => [p.name, inputNow(api.project, api.painter.now, v.path, run(), w.from[0], p)])), ratio);
  };
  const flat = () => now.current.flat ?? { x: 0, y: 0, z: 1 };
  const high = () => root.current!.querySelector('canvas')!.offsetHeight || 1;
  /** For what is in the picture, as a finger on the screen. From one's own place in a 3D scene one only looks: there a click presses nothing. */
  const tap = (e: PointerEvent) => {
    const r = run(), at = spotIn(root.current!.querySelector('canvas')!.getBoundingClientRect(), e.clientX, e.clientY);
    if (at && r !== undefined && look && !(deep && (now.current.orbit || now.current.helpers))) side?.tap?.({ run: r, node: v.node, pin: look.pin }, at);
  };
  /** A finger on what can be touched in a flat picture: it pulls that, and not the picture. Several at once, so each has listeners of its own instead of `gesture`. */
  const holds = (e: React.PointerEvent): boolean => {
    const r = run(), c = root.current!.querySelector('canvas')!, at = !deep && look && r !== undefined ? spotIn(c.getBoundingClientRect(), e.clientX, e.clientY) : null, h = at && side?.hold?.({ run: r!, node: v.node, pin: look!.pin }, at, e.pointerId);
    if (!h) return false;
    const to = (ev: PointerEvent) => placeIn(c.getBoundingClientRect(), ev.clientX, ev.clientY), mine = (f: (ev: PointerEvent) => void) => (ev: PointerEvent) => { if (ev.pointerId === e.pointerId) f(ev); };
    const end = (at: { x: number; y: number } | null) => { for (const [k, f] of list) removeEventListener(k, f as EventListener); lost.current.delete(give); h.up(at); }, give = () => end(null);
    // The button is up already: it was let go over another window.
    const list = [['pointermove', mine(ev => { if (ev.buttons) h.move(to(ev)); else give(); })], ['pointerup', mine(ev => end(to(ev)))], ['pointercancel', mine(give)], ['blur', give]] as const;
    for (const [k, f] of list) addEventListener(k, f as EventListener); lost.current.add(give);
    return true;
  };
  const down = (e: React.PointerEvent) => {
    if (e.button > 2) return;
    root.current!.closest<HTMLElement>('.viewer')?.focus({ preventScroll: true }); e.preventDefault();
    // With Shift, or the middle or right button, the picture moves all the same.
    if (!e.button && !e.shiftKey && holds(e)) return;
    let far = 0;
    const o = deep ? orbit() : null, f = flat(), h = high(), moves = e.button > 0 || e.shiftKey, before = { orbit: now.current.orbit, flat: now.current.flat };
    gesture(e, { move: (_, dx, dy) => { far = Math.max(far, Math.hypot(dx, dy)); if (far >= TAP.far) set(o ? { orbit: moves ? movedBy(o, dx, dy, h) : turnedBy(o, dx, dy, h) } : { flat: { ...f, x: f.x + dx / h, y: f.y + dy / h } }); }, up: ev => { rest(); if (far < TAP.far && !moves && ev.timeStamp - e.timeStamp < TAP.ms) tap(ev); }, cancel: () => set(before) });
  };
  // Not through React: there the wheel may not be kept from the page.
  useEffect(() => {
    const e = root.current!, f = (ev: WheelEvent) => {
      ev.preventDefault(); ev.stopPropagation();
      if (deep) return set({ orbit: nearer(orbit(), ev.deltaY) });
      const o = flat(), z = Math.min(40, Math.max(0.1, o.z * Math.exp(-ev.deltaY * 0.0012))), r = e.getBoundingClientRect(), h = high(), px = (ev.clientX - r.left - r.width / 2) / h, py = (ev.clientY - r.top - r.height / 2) / h;
      set({ flat: { z, x: px - ((px - o.x) * z) / o.z, y: py - ((py - o.y) * z) / o.z } });
    };
    e.addEventListener('wheel', f, { passive: false });
    return () => e.removeEventListener('wheel', f);
  });
  const f = v.flat;
  return <div ref={root} className="stage-v" onPointerDown={down} onContextMenu={e => e.preventDefault()}>
    <div className="fit" style={{ aspectRatio: ratio, '--ratio': ratio } as React.CSSProperties}><div className="flat" style={f && !deep ? { transform: `translate(${(f.x / ratio) * 100}%, ${f.y * 100}%) scale(${f.z})` } : undefined}>
      {look && <LookView trail={v.trail} node={v.node} pin={look.pin} most={60} onNow={(x, r) => { const k = r === undefined ? null : `${r}/${v.node}`; if (k !== key.current) { if (key.current) side?.view(key.current, null); key.current = k; tell(); } const q = ratioNow(x); if (q && Math.abs(q - ratio) > 0.001) setRatio(q); onSize(sizeText(x)); }} />}</div></div>
    <em ref={info} className="numbers" hidden={!numbers} /></div>;
}

interface Held { v: Viewer; project: Project; set: (c: Partial<Viewer>) => void }
/** The bar, the picture and the keys. */
function useInside({ v, project, set }: Held) {
  const api = useApi(), [numbers, setNumbers] = useState(false), size = useRef<HTMLElement>(null), node = own(graphAt(project, v.path)?.nodes, v.node), deep = node?.use === RENDERER_3D;
  const keep = () => { const r = v.orbit && keepView(api.project, v.path, v.node, v.orbit, api.pins); if (r && api.send(r.edits)) { set({ orbit: undefined }); api.say('An OrbitCamera keeps this view'); } };
  const key = (e: React.KeyboardEvent, whole: () => void, out: () => void) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const k = e.key;
    if (k === 'F2') setNumbers(!numbers); else if (k === 'F4' && deep) set({ helpers: !v.helpers }); else if (k === 'F11') whole(); else if (/^r$/i.test(k)) set({ orbit: undefined, flat: undefined }); else if (k === 'Escape' && v.big) whole(); else if (k === 'Escape') out(); else return;
    e.preventDefault(); e.stopPropagation();
  };
  const changed = !!(v.orbit || v.flat);
  const bar = <><b className="name">{node ? nodeName(project, node, v.node) : '?'}</b><small ref={size} className="size" /><span className="sp" />{changed && <button className="quiet" title="Back to the start (R)" onClick={() => set({ orbit: undefined, flat: undefined })}>Reset</button>}{v.orbit && !api.readOnly && <button className="quiet keep-view" title="Makes an OrbitCamera from this view, and wires it" onClick={keep}>Keep this view</button>}
    {deep && <Tool of="grid" name="Axis and grid (F4)" on={!!v.helpers} onClick={() => set({ helpers: !v.helpers })} />}<Tool of="info" name="Speed (F2)" on={numbers} onClick={() => setNumbers(!numbers)} /></>;
  return { bar, key, numbers, onSize: (t: string) => write(size.current, t), node };
}

const Win = memo(function Win({ v, project, rect, z, does }: { v: Viewer; project: Project; rect: Rect; z: number; does: { grab: (id: string, e: React.PointerEvent, grip: Grip | null) => void; ratio: (id: string, r: number) => void } }) {
  const api = useApi(), id = idOf(v), set = (c: Partial<Viewer>) => change(api, id, c), { bar, key, numbers, onSize } = useInside({ v, project, set }), whole = () => set({ big: !v.big });
  const raise = () => { const l = list(api); if (idOf(l.at(-1)!) !== id) openLook(api, v); };
  const beside = () => { close(api, id); api.beside({ at: 'look', path: v.path, node: v.node, trail: v.trail, ...(v.orbit && { orbit: v.orbit }), ...(v.helpers && { helpers: true }) }); };
  return <section className={`win viewer ${v.big ? 'big' : ''}`} data-viewer={v.node} role="group" tabIndex={0} aria-label={`Picture of ${v.node}`} style={v.big ? { inset: 0, zIndex: z + 100 } : { left: rect.x, top: rect.y, width: rect.w, height: rect.h, zIndex: z }} onPointerDownCapture={raise} onKeyDown={e => key(e, whole, () => close(api, id))}>
    <header className="bar" onPointerDown={e => { if (!e.button && !v.big && !(e.target as Element).closest('button')) does.grab(id, e, null); }} onDoubleClick={e => { if (!(e.target as Element).closest('button')) whole(); }}>{bar}
      {!api.small && <Tool of="dock" name="Beside the canvas" onClick={beside} />}<Tool of={v.big ? 'back' : 'full'} name={v.big ? 'Back to its size (F11)' : 'As large as possible (F11)'} onClick={whole} /><Tool of="close" name="Close" onClick={() => close(api, id)} /></header>
    <div className="body"><Stage v={v} project={project} set={set} numbers={numbers} onSize={onSize} onRatio={r => does.ratio(id, r)} /></div>
    {!v.big && GRIPS.map(g => <i key={g} className={`grip-${g}`} onPointerDown={e => { if (!e.button) does.grab(id, e, g); }} />)}</section>;
});

/** Over the canvas. Between the windows the hand reaches what is below. */
export const Viewers = memo(function Viewers({ project }: { project: Project }) {
  const api = useApi(), views = useStore(api.view, v => v.viewers), box = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 0, h: 0 }), [ratios, setRatios] = useState<Record<string, number>>({});
  // A node that is gone takes its window along; undone, both are there again.
  const open = (views ?? []).filter(v => { const n = own(graphAt(project, v.path)?.nodes, v.node); return n && lookOf(n); }), any = open.length > 0;
  useLayoutEffect(() => { const e = box.current; if (!e) return; const f = () => setSize({ w: e.clientWidth, h: e.clientHeight }), o = new ResizeObserver(f); f(); o.observe(e); return () => o.disconnect(); }, [any]);
  const things = open.map((v): Thing => ({ id: idOf(v), ratio: Math.min(5, Math.max(0.4, ratios[idOf(v)] ?? lookOf(graphAt(project, v.path)!.nodes[v.node]!)!.ratio)) }));
  const { w: W, h: H } = size, rects = useMemo(() => {
    const m = new Map<string, Rect>(); if (!W || !H) return m;
    open.forEach((v, i) => { if (v.spot) m.set(things[i]!.id, inside(things[i]!, { x: v.spot.x * W, y: v.spot.y * H, w: v.spot.w * W }, W, H)); });
    // At the right at first: nodes are read from the left.
    open.forEach((v, i) => { const t = things[i]!; if (v.spot) return; const w = Math.min(420, W * 0.4), r = inside(t, { x: W - w - 12, y: 40 + m.size * 32, w }, W, H); m.set(t.id, r); });
    return m;
  }, [views, project, ratios, W, H]);
  const latest = useRef({ things, rects, W, H }); latest.current = { things, rects, W, H };
  const does = useMemo(() => ({
    ratio: (id: string, r: number) => setRatios(x => (x[id] === r ? x : { ...x, [id]: r })),
    grab: (id: string, e: React.PointerEvent, grip: Grip | null) => {
      const { things, rects, W, H } = latest.current, t = things.find(t => t.id === id), r = rects.get(id), w = (e.target as Element).closest<HTMLElement>('.win')!, rest = [...rects].filter(([k]) => k !== id).map(([, x]) => x);
      if (!t || !r) return;
      const put = (q: Rect) => { Object.assign(w.style, { left: `${q.x}px`, top: `${q.y}px`, width: `${q.w}px`, height: `${q.h}px` }); };
      let last: Rect | null = null;
      gesture(e, { move: (ev, dx, dy) => put(last = grip ? resized(t, r, grip, dx, dy, rest, W, H, ev.altKey) : moved(t, r, dx, dy, rest, W, H, ev.altKey)), up: () => { if (last) change(api, id, { spot: spotOf(last, W, H) }); }, cancel: () => { if (last) put(r); } });
    },
  }), [api]);
  if (!any) return null;
  // The page keeps their order, or a window that comes to the front would be made again.
  const order = open.map(idOf);
  return <div ref={box} className="viewers">{[...open].sort((a, b) => (idOf(a) < idOf(b) ? -1 : 1)).map(v => { const id = idOf(v), r = rects.get(id); return r && <Win key={id} v={v} project={project} rect={r} z={order.indexOf(id) + 1} does={does} />; })}</div>;
});

/** Beside the canvas, as one of its halves. */
export function LookPane({ project, pane, here }: { project: Project; pane: number; here: Viewer }) {
  const api = useApi(), set = (c: Partial<Viewer>) => { const v = api.view.get(); api.view.set({ panes: v.panes.map((p, i) => (i === pane && p.at === 'look' ? { ...p, ...c } : p)) }); }, { bar, key, numbers, onSize, node } = useInside({ v: here, project, set });
  const away = () => { const v = api.view.get(); api.view.set({ panes: v.panes.length > 1 ? v.panes.filter((_, i) => i !== pane) : [{ at: 'graph', trail: [] }], active: 0 }); };
  const out = () => { const { big: _, ...v } = here; away(); api.view.set({ viewers: [...list(api).filter(x => idOf(x) !== idOf(v)), { path: v.path, node: v.node, trail: v.trail, ...(v.orbit && { orbit: v.orbit }), ...(v.helpers && { helpers: true }) }] }); };
  return <section className="viewer docked" data-viewer={here.node} role="group" tabIndex={0} aria-label={`Picture of ${here.node}`} onKeyDown={e => key(e, () => {}, () => {})}>
    <header className="bar">{bar}<Tool of="out" name="In a window" onClick={out} /><Tool of="close" name="Close" onClick={away} /></header>
    <div className="body">{node ? <Stage v={here} project={project} set={set} numbers={numbers} onSize={onSize} onRatio={() => {}} /> : <p className="none">This node is not in the project any more</p>}</div></section>;
}
