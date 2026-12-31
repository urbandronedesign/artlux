// One view on one place: a graph with its wires, or the states of an Automata alone. All gestures of the canvas are here.
import { createContext, memo, useEffect, useMemo, useRef, useContext } from 'react';
import { COUNT, freshSet, KEY, TIMELINE } from '@artlux/ix-contracts';
import type { Edit, Graph, Id, MachinePath, PinKind, PinRef, Project } from '@artlux/ix-contracts';
import type { Thing } from '@artlux/ix-content/uses';
import { dropThings } from './drops.ts';
import { hasContent, received } from './library-page.tsx';
import { openCode } from './code.ts';
import { hasCode } from './looks.ts';
import { openLook } from './viewers.tsx';
import { openLine } from './timeline.tsx';
import { applyEdits, clipFiles, copyNodes, graphs, moveAcross, pasteNodes, pinsOfNode, readScene, regionOf, sceneSpot } from '@artlux/ix-project';
import type { Clip } from '@artlux/ix-project';
import { gesture, pile, under, useApi, useStore } from './api.ts';
import type { Start } from './api.ts';
import { again, busy } from './gesture.ts';
import type { At } from './gesture.ts';
import { cablesOf, waysOf, wireEnd as end, wiresOf } from './cable.ts';
import type { Cable } from './cable.ts';
import { FAR, useCamera } from './camera.ts';
import { feedGroup, groupOwner } from './groups.ts';
import type { GroupAt, GroupFeed } from './groups.ts';
import { openGroup } from './groups.tsx';
import { bounds, drawingBox, flowOf, freePlace, GRID, groupKey, HEAD, layout, machineOrigin, NODE_W, ROW, snap, stateBoxes, wireId, wirePath } from './geometry.ts';
import type { Box, NodeBox, XY } from './geometry.ts';
import { filesThere, plainName } from './files.tsx';
import { useLive } from './live.ts';
import { BlocksContext } from './library.tsx';
import { addState, MachineView, useRun } from './machine.tsx';
import { freshId, graphAt, machineAt, machineKey, mayConnect, nodeName, own, partOf, pinKey, pinName, pinText, playedBy, resolve, samePath, shapeOf, sources, splitUse, trailTo, wireEdits, wireKey } from './model.ts';
import type { Answer, Here, Sign, Signs } from './model.ts';
import { namesOn, NodeView } from './node.tsx';
import { crossWire, drawnIn, inputFrom, itemKind, pinFor, runIn, wayOf } from './region.ts';
import { EdgeView, FrameView } from './region.tsx';
import { Times } from './times.tsx';
import { mappedBy, openMapping } from './outputs.tsx';
import { outputNow } from './values.ts';

/** The last value that is equal: what is made again for each render then draws nothing again. */
export function useSame<T>(v: T): T {
  const r = useRef(v);
  if (r.current !== v && JSON.stringify(r.current) !== JSON.stringify(v)) r.current = v;
  return r.current;
}
/** What the buttons and keys outside a pane can ask of it. */
export interface PaneHandle { fit: () => void; paste: (clip: Clip) => void; /** Nodes that somebody wrote as a text, such as an assistant. */ scene: (text: string) => void; copy: () => Clip | null; add: () => void; /** Contents, in the middle of what is seen. */ drop?: (things: Thing[]) => void }
interface Props { project: Project; here: Here; pane: number; signs: Signs; handle: (h: PaneHandle | null) => void }

// ── wires ───────────────────────────────────────────────────────────
const kindOf = (lay: ReadonlyMap<Id, NodeBox>, from: PinRef): PinKind | undefined => lay.get(from[0])?.rows.find(r => r.side === 'out' && r.pin.name === from[1])?.pin.kind;
const Wires = memo(function Wires({ graph, lay, cables, path, trail, signs }: { graph: Graph; lay: ReadonlyMap<Id, NodeBox>; cables: ReadonlyMap<string, Cable>; path: string; trail: Id[]; signs: Signs }) {
  const api = useApi(), run = useRun(trail), root = useRef<SVGSVGElement>(null);
  const over = useStore(api.now, n => (n.wire?.path === path ? n.wire.id : null)), sel = useStore(api.now, n => (n.sel?.is === 'wire' && n.sel.path === path ? n.sel.wire : null));
  const lit = useMemo(() => (over === null ? null : flowOf(graph, over, f => kindOf(lay, f) === 'event', wiresOf(over).map(wireId))), [over, graph, lay]), ways = useMemo(() => waysOf(graph.wires, cables, id => lay.get(id)), [graph, lay, cables]);
  useLive(f => {
    const r = run();
    const fires = (from: string) => { const t = api.painter.fired.get(`${r}/${from}`); return !!f && t !== undefined && f.visit.now - t < 700 && f.visit.now >= t; };
    root.current?.querySelectorAll<SVGPathElement>('.ev[data-from]').forEach(e => { e.classList.toggle('fl', fires(e.dataset.from!)); });
    root.current?.querySelectorAll<SVGPathElement>('[data-events]').forEach(e => { e.classList.toggle('fl', e.dataset.events!.split('\n').some(fires)); });
  }, 'fast');
  // Many values on it now: copies. The pin alone does not say it.
  useLive(f => { const r = run(); root.current?.querySelectorAll<SVGPathElement>('path.w[data-from]').forEach(e => { const [node, pin] = JSON.parse(e.dataset.wire!)[0] as PinRef; e.classList.toggle('lots', Array.isArray(outputNow(f, r, node, pin))); }); });
  // Several cables of one group begin at one dot: its name stands there once, for the longest.
  const named = useMemo(() => { const m = new Map<string, { id: string; long: number }>(); for (const w of ways) if (w.name) { const k = `${w.wires[0]!.from[0]} ${w.name.text}`, had = m.get(k); if (!had || had.long < w.name.long) m.set(k, { id: w.id, long: w.name.long }); } return new Set([...m.values()].map(x => x.id)); }, [ways]);
  return <svg ref={root} className="ws" aria-hidden>{ways.map(({ id, d, is, wires, name }) => {
    if (is === 'cable') {
      const events = wires.filter(w => kindOf(lay, w.from) === 'event').map(w => w.from.join('.'));
      return <g key={`cable ${id}`}><path className={`w cable ${events.length === wires.length ? 'evs' : ''} ${lit ? (wires.some(w => lit.has(wireId(w))) ? 'lit' : 'dim') : ''} ${sel !== null && (sel === id || wires.some(w => wireId(w) === sel)) ? 'sel' : ''} ${wires.some(w => signs.proposed?.of(wireKey(path, w))) ? 'proposed' : ''}`} data-wire={id} data-events={events.length ? events.join('\n') : undefined} d={d} /><path className="hit" data-wire={id} data-hover={id} d={d} />{name && (over === id || named.has(id)) && <text className={`cn ${over === id ? 'on' : ''}`} data-wire={id} x={name.at[0] + 14} y={name.at[1] - 8} style={{ '--long': name.long } as React.CSSProperties}>{name.text}</text>}</g>;
    }
    const w = wires[0]!, kind = kindOf(lay, w.from), cls = `w ${kind ? shapeOf(kind) : 'broken'} ${lit ? (lit.has(id) ? 'lit' : 'dim') : ''} ${sel === id ? 'sel' : ''} ${signs.proposed?.of(wireKey(path, w)) ? 'proposed' : ''}`;
    return <g key={id}><path className={cls} data-wire={id} data-from={w.from.join('.')} d={d} />{kind && shapeOf(kind) === 'list' && <path className="w core" data-wire={id} d={d} />}<path className="hit" data-wire={id} data-hover={id} d={d} /></g>;
  })}{signs.proposed?.cut?.(path).map(w => {
    // Only between two nodes that are still there. Nothing to grasp: it is gone.
    const a = end(lay.get(w.from[0]), 'out', w.from[1]), b = end(lay.get(w.to[0]), 'in', w.to[1]);
    return a && b && <path key={`cut ${wireId(w)}`} className="w cut" d={wirePath(a, b)} />;
  })}</svg>;
});

/** From a block to the state that plays it: seen while it plays, and when one of the two is selected. */
const PlayLines = memo(function PlayLines({ graph, lay, path, trail }: { graph: Graph; lay: ReadonlyMap<Id, NodeBox>; path: string; trail: Id[] }) {
  const api = useApi(), run = useRun(trail), root = useRef<SVGGElement>(null);
  const node = useStore(api.now, n => (n.sel?.is === 'nodes' && n.sel.path === path ? n.sel.ids.join(' ') : '')), state = useStore(api.now, n => (n.sel?.is === 'state' && n.sel.at.graph === path && !n.sel.at.inside?.length ? `${n.sel.at.node} ${n.sel.id}` : ''));
  useLive(f => { const r = run(); root.current?.querySelectorAll<SVGPathElement>('path').forEach(e => e.classList.toggle('on', r !== undefined && f?.visit.machines[machineKey(r, { node: e.dataset.auto! })]?.at === e.dataset.state)); }, 'fast');
  const lines = [...playedBy(graph)].flatMap(([block, by]) => by.filter(p => !p.inside.length).map(p => ({ block, p })));
  return <g ref={root}>{lines.map(({ block, p }) => {
    const b = lay.get(block), a = lay.get(p.node);
    if (!b || !a) return null;
    return <path key={`${block} ${p.node} ${p.state}`} className={`w pw ${node.split(' ').includes(block) || state === `${p.node} ${p.state}` ? 'show' : ''}`} data-block={block} data-auto={p.node} data-state={p.state} d={playPath(b, a, p.state)} />;
  })}</g>;
});
function playPath(b: Box, auto: NodeBox, state: Id, dx = 0, dy = 0): string {
  const o = machineOrigin(auto), at = own(auto.node.machine?.states, state)?.at ?? [0, 0];
  return wirePath([b.x + b.w, b.y + 12], [o[0] + at[0] + dx, o[1] + at[1] + 20 + dy]);
}

// ── a graph ─────────────────────────────────────────────────────────
/** The end that stays in the hand of the project while the other one is dragged. */
type HeldGroup = GroupAt;
interface Held { side: 'in' | 'out'; node: Id; pin: string; kind: PinKind; /** From the free place of an edge: the pin is made by what it is dropped on. */ fresh?: true; cut?: { from: PinRef; to: PinRef } }
/** How long a wire rests on a node before its other pins open. */
const REST = 280;
const rowOf = (e: HTMLElement | null) => { return e ? { e, side: e.dataset.side as 'in' | 'out' | 'set' | 'new', node: e.dataset.node!, pin: e.dataset.pin!, i: Number(e.dataset.i) } : null; };

type Camera = ReturnType<typeof useCamera>;
interface LevelProps extends Omit<Props, 'handle'> { stage: Camera; hint: React.RefObject<HTMLDivElement | null>; /** What is seen, for the camera: only of the outermost. */ all?: { current: () => NodeBox[] }; /** The level under the pointer. */ over: { current: string | null }; /** Of a frame, which stands in another graph. */ around?: { path: string; node: Id } }
/** An event belongs to the innermost level that it meets: those around it leave it alone. */
const taken = new WeakSet<Event>();
const mineToo = (e: React.SyntheticEvent): boolean => { if (taken.has(e.nativeEvent)) return false; taken.add(e.nativeEvent); return true; };

/** One view on a graph: the camera, and the graph with the frames that are open in it. */
export const GraphPane = memo(function GraphPane(props: Props) {
  const api = useApi(), trail = useSame(props.here.trail), hint = useRef<HTMLDivElement>(null), all = useRef<() => NodeBox[]>(() => []), over = useRef<string | null>(null), key = wayOf(trail), levels = useRef(new Map<string, PaneHandle>()).current;
  const boxes = () => all.current(), folds = () => api.view.get().folds;
  const stage = useCamera(key, { all: () => bounds(boxes()), start: () => boxes().reduce<Box | null>((a, b) => (!a || b.x < a.x || (b.x === a.x && b.y < a.y) ? b : a), null), focus: () => boxes().find(b => b.machine) ?? null },
    s => ((s.is === 'nodes' || s.is === 'wire') && drawnIn(api.project, trail, s.trail, folds())) || ((s.is === 'state' || s.is === 'arrow') && drawnIn(api.project, trail, s.trail, folds()) && !s.at.inside?.length));
  // What a key asks goes to the frame that the hand is in, and a copy to the one where something is chosen.
  const root = () => levels.get(key)!, here = () => (over.current !== null && levels.get(over.current)) || root(), chosen = () => { const s = api.now.get().sel; return (s?.is === 'nodes' && levels.get(wayOf(s.trail))) || root(); };
  useEffect(() => { props.handle({ fit: () => root().fit(), copy: () => chosen().copy(), paste: c => here().paste(c), scene: t => here().scene(t), add: () => here().add(), drop: t => root().drop!(t) }); return () => props.handle(null); });
  const register = useRef((way: string, h: PaneHandle | null) => { if (h) levels.set(way, h); else levels.delete(way); }).current;
  return <Levels value={register}><Level project={props.project} here={props.here} pane={props.pane} signs={props.signs} stage={stage} hint={hint} all={all} over={over} /></Levels>;
});
const Levels = createContext<(way: string, h: PaneHandle | null) => void>(() => {});

const Level = memo(function Level({ project, here, pane, signs, stage, hint, all, over, around }: LevelProps) {
  const api = useApi(), { path, graph } = here, trail = useSame(here.trail), before = useRef<{ path: string; lay: Map<Id, NodeBox> } | null>(null), register = useContext(Levels), folds = useStore(api.view, v => v.folds);
  const lay = useMemo(() => layout(project, path, graph, before.current?.path === path ? before.current.lay : undefined, api.pins, api.lib, folds), [project, path, graph, api, folds]);
  before.current = { path, lay };
  const cables = useMemo(() => cablesOf(graph, lay), [graph, lay]);
  const blocks = useContext(BlocksContext), latest = useRef({ project, graph, lay, cables, path, trail });
  latest.current = { project, graph, lay, cables, path, trail };
  const key = wayOf(trail), pointer = useRef<XY | null>(null), tmp = useRef<SVGPathElement>(null), box = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null), innerWorld = useRef<HTMLDivElement>(null), part = regionOf(project, path);
  const { cv, cam, zoom, whole, pan, drag } = stage, world = around ? innerWorld : stage.world, field = around ? inner : cv;
  if (all) all.current = () => [...latest.current.lay.values()];
  /** Its own things only: a frame has the ids of another graph. */
  const isMine = (e: Element) => e.closest('[data-level]') === field.current, list = <E extends Element = HTMLElement>(css: string) => [...world.current!.querySelectorAll<E>(css)].filter(isMine), byNode = (id: Id) => list(`[data-n="${id}"]`)[0]; const byNodes = () => new Map(list('[data-n]').map(e => [e.dataset.n!, e]));
  /** What of this level lies at a point: over an open frame, the frame. */
  const at = (x: number, y: number, css: string): HTMLElement | null => { for (const e of pile(x, y)) { let t = e.closest<HTMLElement>(css); while (t && world.current!.contains(t) && !isMine(t)) t = t.parentElement!.closest<HTMLElement>(css); if (t && world.current!.contains(t)) return t; } return null; };
  const toWorld = (ev: { clientX: number; clientY: number }): XY => { if (!around) return stage.toWorld(ev); const r = innerWorld.current!.getBoundingClientRect(), z = zoom(); return [(ev.clientX - r.left) / z, (ev.clientY - r.top) / z]; };
  const toClient = ([x, y]: XY): XY => { const z = zoom(); if (around) { const r = innerWorld.current!.getBoundingClientRect(); return [r.left + x * z, r.top + y * z]; } const r = cv.current!.getBoundingClientRect(), c = cam(); return [r.left + x * c.z + c.x, r.top + y * c.z + c.y]; };
  // An empty part: how to begin. Once something is there, all of it is shown.
  const bare = Object.values(graph.nodes).every(n => n.use === 'in' || n.use === 'out'), begun = useRef({ at: -Infinity, fit: false });
  const begin = (s: Start) => {
    // A part stays when its nodes are removed: the second time it is used again, not refused.
    const has = (e: Edit) => e.do === 'addPart' && own(e.as === 'puck' ? api.project.pucks : api.project.blocks, e.part.id) !== undefined;
    if (api.send(s.edits.filter(e => !has(e)))) begun.current = { at: performance.now(), fit: true };
  };
  useEffect(() => { if (begun.current.fit && !bare) { begun.current.fit = false; whole(); } }, [graph]);
  const pick = (ids: Id[]) => api.select(ids.length ? { is: 'nodes', path, trail, ids } : null);
  const chosen = () => { const s = api.now.get().sel; return s?.is === 'nodes' && s.path === path ? s.ids.filter(id => lay.has(id)) : []; };
  /** Of these files only the names came along. */
  const foreign = (clip: Clip, says: string[]) => {
    const files = clipFiles(clip, api.pins), tell = (gone: string[]) => { if (gone.length) says.push(`Not in this project yet: ${gone.map(plainName).join(', ')}. Choose a file of yours in the Inspector.`); if (says.length) api.say(says.join(' ')); };
    if (files.length && api.files) void filesThere(api.files).then(l => tell(files.filter(f => !l.has(f)))); else tell(files);
  };
  useEffect(() => {
    register(key, {
      fit: whole,
      copy: () => { const s = chosen(); return s.length ? copyNodes(api.project, path, s, api.view.get().origin) : null; },
      paste: clip => {
        const at = pointer.current, b = bounds(Object.values(clip.nodes ?? {}).filter(n => Array.isArray(n?.at)).map(n => ({ x: n.at[0], y: n.at[1], w: 0, h: 0 })));
        const edits = pasteNodes(api.project, path, clip, at && b ? [snap(at[0] - b.x), snap(at[1] - b.y)] : [24, 24], api.pins, { from: api.view.get().origin!, places: Object.keys(api.outputs?.places ?? {}) });
        if (!api.send(edits) || !Array.isArray(edits)) return;
        const made = edits.flatMap(e => (e.do === 'addNode' && e.graph === path ? [e] : []));
        pick(made.map(e => e.id));
        if (clip.from === undefined || clip.from === api.view.get().origin) return;
        // From another project: only the names of its files came along, and what there is once stays that of the author.
        const says = Object.values(clip.nodes).some(n => n.use === 'artlux/table@1') && !made.some(e => e.node.use === 'artlux/table@1') ? ['Your Table stays as it is.'] : [];
        for (const e of made) if (splitUse(e.node.use)[0] === 'puck' && e.node.puck && !Object.values(clip.nodes).some(n => n.puck === e.node.puck)) says.push(`${nodeName(api.project, e.node, e.id)} is for puck ${e.node.puck}: the others have a page already.`);
        foreign(clip, says);
      },
      scene: text => {
        const r = readScene(text, { project: api.project, path, pins: api.pins });
        if ('reason' in r) return api.say(r.reason);
        const edits = pasteNodes(api.project, path, r.clip, sceneSpot(api.project, path, r.clip, pointer.current ?? undefined), api.pins);
        if (!api.send(edits) || !Array.isArray(edits)) return;
        // What came must be seen: when a part of it lies outside the view, all is shown.
        const made = edits.flatMap(e => (e.do === 'addNode' && e.graph === path ? [e.node.at] : [])), z = zoom(), v = cv.current!.getBoundingClientRect();
        if (!around && (bare || made.some(p => { const [l, t] = toClient(p); return l < v.left || t < v.top || l + NODE_W * z > v.right || t + (HEAD + 4 * ROW) * z > v.bottom; }))) begun.current = { at: performance.now(), fit: true };
        pick(edits.flatMap(e => (e.do === 'addNode' && e.graph === path ? [e.id] : [])));
        api.now.set({ notes: r.notes.length ? { title: `${r.title ?? 'The scene'}: ${r.notes.length === 1 ? 'one thing' : `${r.notes.length} things`} to look at`, lines: r.notes } : null });
        foreign(r.clip, []);
      },
      drop: things => { const r = cv.current!.getBoundingClientRect(), q = toWorld({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }); drop(things, freePlace([...lay.values()], q[0] - NODE_W / 2, q[1] - 40, NODE_W, HEAD + 3 * ROW), null); },
      add: () => { const r = cv.current!.getBoundingClientRect(), at = pointer.current ?? toWorld({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 3 }); openAdd(...toClient(at), at); },
    });
    return () => register(key, null);
  });
  // ---- a content from the page Content, or from the computer
  const leaves = useRef(new AbortController());
  useEffect(() => { const c = leaves.current = new AbortController(); return () => c.abort(); }, []);
  const drop = (things: Thing[], at: XY, on: { node: Id; pin?: string | undefined } | null) => { const r = dropThings(api.project, path, things, at, on, api.pins); if ('reason' in r) return api.say(r.reason); if (r.edits.length && !api.send(r.edits)) return; pick(r.ids); if (r.says) api.say(r.says); };
  const aim = (e: React.DragEvent) => { const is = (css: string) => at(e.clientX, e.clientY, css), r = is('.r.i[data-pin]'), n = is('.n[data-n]'); return n ? { e: r ?? n, node: n.dataset.n!, pin: r?.dataset.pin } : null; };
  const lightDrop = (e: HTMLElement | null) => cv.current?.querySelectorAll('.n, .r.i').forEach(x => x.classList.toggle(x.matches('.n') ? 'drop' : 'land', x === e));
  const dragOver = (e: React.DragEvent) => { if (!hasContent(e.dataTransfer) || !mineToo(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; lightDrop(aim(e)?.e ?? null); };
  const dropped = (e: React.DragEvent) => {
    if (!mineToo(e)) return;
    lightDrop(null); if (!hasContent(e.dataTransfer)) return;
    e.preventDefault();
    if (api.readOnly) return void api.send([]);
    const on = aim(e), spot = toWorld(e);
    void received(e.dataTransfer, api.files, api.say, { signal: leaves.current.signal, progress: d => { if (d !== null) api.say(`Copying… ${Math.round(d * 100)} %`); } }).then(l => { if (l) drop(l, on ? spot : [spot[0] - NODE_W / 2, spot[1] - HEAD / 2], on); });
  };
  const openAdd = (x: number, y: number, at: XY, held?: Held) => api.readOnly ? void api.send([]) : api.now.set({ adding: { pane, path, trail, x, y, at, zoom: zoom(), ...(held && { waiting: { side: held.side, kind: held.kind, node: held.node, pin: held.pin } }) } });

  // ---- moving nodes: only their own page elements and their wires are touched until the hand lets go
  const paintMoved = (ids: ReadonlySet<Id>, dx: number, dy: number) => {
    const { lay, graph, cables } = latest.current, put = (id: Id) => { const b = lay.get(id); return b && ids.has(id) ? { ...b, x: b.x + dx, y: b.y + dy } : b; };
    // One look for all of them: asked one by one, a few hundred cost more than a frame at each move.
    const els = byNodes(); for (const id of ids) { const e = els.get(id); if (e) { e.style.translate = dx || dy ? `${dx}px ${dy}px` : ''; e.classList.toggle('held', !!(dx || dy)); } }
    const byId = new Map(waysOf(graph.wires.filter(x => ids.has(x.from[0]) || ids.has(x.to[0])), cables, put).map(x => [x.id, x.d]));
    list<SVGPathElement>('path[data-wire]').forEach(e => { const d = byId.get(e.dataset.wire!); if (d !== undefined) e.setAttribute('d', d); });
    list<SVGTextElement>('text.cn').forEach(e => { e.style.display = byId.has(e.dataset.wire!) && (dx || dy) ? 'none' : ''; });
    list<SVGPathElement>('path.pw').forEach(e => { const b = put(e.dataset.block!), a = put(e.dataset.auto!); if (b && a && (ids.has(b.id) || ids.has(a.id))) e.setAttribute('d', playPath(b, a, e.dataset.state!)); });
  };
  const paintState = useRef((node: Id, state: Id, dx: number, dy: number) => {
    if (world.current) list<SVGPathElement>(`path.pw[data-auto="${node}"][data-state="${state}"]`).forEach(e => { const l = latest.current.lay, b = l.get(e.dataset.block!), a = l.get(node); if (b && a) e.setAttribute('d', playPath(b, a, state, dx, dy)); });
  }).current;
  /** Beside the pointer: what will happen, or why not. */
  const say = (ev: PointerEvent, text: string | null) => { const h = hint.current, r = cv.current?.getBoundingClientRect(); if (!h || !r) return; h.style.display = text ? 'block' : 'none'; if (text) { h.textContent = text; h.style.left = `${Math.min(ev.clientX - r.left + 16, r.width - 260)}px`; h.style.top = `${Math.min(ev.clientY - r.top + 16, r.height - 48)}px`; } };
  /** What letting go here would do: the edits, told before, and told after where something appears that nobody drew. */
  interface Feed { edits: Edit[]; before: string; after?: string }
  /** Into a part as a whole: its first free input that takes it, else a new input. */
  const feed = (from: PinRef, kind: PinKind, to: Id, /** Only a pin of this group: the one with the same name, else the first that is free. */ group?: string): Feed | { reason: string } => {
    const p = api.project, g = graphAt(p, path)!, node = g.nodes[to]!, name = nodeName(p, node, to), taken = sources(g);
    if (group === undefined && g.wires.some(w => w.to[0] === to && w.from[0] === from[0] && w.from[1] === from[1])) return { reason: `${name} has it already. For another input, let go on its pin` };
    const frame = regionOf(p, node.use), ins = (pinsOfNode(p, path, to, api.pins)?.in ?? []).filter(pin => !(frame && (pin.name === COUNT || pin.name === KEY)) && mayConnect(p, path, from, [to, pin.name], api.pins).ok).filter(x => group === undefined || x.group === group).sort((a, b) => (group === undefined ? 0 : Number(b.name.toLowerCase() === from[1].toLowerCase()) - Number(a.name.toLowerCase() === from[1].toLowerCase()))), pin = ins.find(pin => (pin.many ? taken.has(pinKey(to, pin.name)) || !pin.optional : !pin.optional && !taken.has(pinKey(to, pin.name))) && !own(node.in, pin.name));
    if (pin) return { edits: wireEdits(p, path, from, [to, pin.name], api.pins), before: `Goes into ${pinName(pin.name)} of ${name}` };
    if (group !== undefined) return { reason: ins.length ? `Wait here: ${group} opens, and you choose the pin` : `Nothing in ${group} takes this ${kind}` };
    const [as, id] = splitUse(node.use), part = partOf(p, node.use);
    if (!part || (as !== 'block' && as !== 'puck')) return { reason: ins.length ? `Let go on the pin of ${name} that is to have it` : `Nothing in "${name}" takes this ${kind}` };
    const made = pinFor(part, part.inputs, pinName(from[1])), input = frame ? inputFrom(made, kind, itemKind(outputNow(api.painter.now, runIn(api.painter.now, trail, api.looked), ...from))) : { name: made, kind }, edits: Edit[] = [{ do: 'setPins', as, id, inputs: [...part.inputs, input] }, { do: 'connect', graph: path, from, to: [to, made] }];
    return { edits, before: `${name} will have a new input: ${made}${frame ? input.edge ? ', one item for each run' : ', the same for all runs' : ''}`, after: pinText(p, node.use, 'input', made, { path, node: to }) };
  };
  /** A film on a screen: only a Timeline makes a picture of it, so it is put between the two. `pin`: absent for the screen as a whole. Null: not such a case. */
  const bridge = (from: PinRef, to: Id, pin?: string): Feed | null => {
    const { lay } = latest.current, b = lay.get(to), a = lay.get(from[0]), g = graphAt(api.project, path);
    if (!a || !g || b?.family !== 'room' || !own(api.lib, TIMELINE)) return null;
    const row = b.rows.find(r => r.side === 'in' && r.pin.kind === 'picture' && !r.pin.many && (pin === undefined || r.pin.name === pin));
    if (!row) return null;
    const h = HEAD + 7 * ROW, id = freshId(g.nodes, 'timeline'), at = freePlace([...lay.values()], (a.x + a.w + b.x - NODE_W) / 2, a.y, NODE_W, h);
    return { edits: [{ do: 'addNode', graph: path, id, node: { use: TIMELINE, at, set: freshSet(TIMELINE)! } }, { do: 'connect', graph: path, from, to: [id, 'Film 1'] }, { do: 'connect', graph: path, from: [id, 'Picture'], to: [to, row.pin.name] }], before: 'A film needs a Timeline before a screen: let go, and it is put between', after: 'A film needs a Timeline before a screen: one was put between' };
  };
  const doFeed = (f: Feed | { reason: string }, first: Edit[] = []) => { const ok = api.send('reason' in f ? f : [...first, ...f.edits]); if (ok && 'after' in f && f.after) api.say(f.after); return ok; };
  /** What a dragged node would do where it is now: a block on an Automata is played, by the state under it or by a new one; a film on a block or a screen goes into it, unless it is there already. Too small to aim at: it only moves. */
  const landing = (ev: PointerEvent, id: Id): { e: HTMLElement; before: string; at?: MachinePath; state?: Id; into?: Id; feed?: Feed } | null => {
    const { graph, project, lay } = latest.current, node = own(graph.nodes, id), box = lay.get(id);
    if (!node || !box || zoom() < FAR) return null;
    const name = nodeName(project, node, id);
    if (node.use.startsWith('block:')) {
      if (box.frame) return null;
      const e = under(ev.clientX, ev.clientY, '.ab'), at = e && (JSON.parse(e.querySelector<HTMLElement>('.abi')!.dataset.at!) as MachinePath);
      if (!e || !at || at.graph !== path || !world.current!.contains(e)) return null;
      const s = under(ev.clientX, ev.clientY, '[data-state]'), state = s && e.contains(s) ? s.dataset.state! : undefined;
      return state !== undefined ? { e: s!, at, state, before: `${own(machineAt(project, at)?.states, state)?.name ?? '?'} will play ${name}` } : { e, at, before: `A new state will play ${name}` };
    }
    const out = box.family === 'content' ? box.rows.find(r => r.side === 'out' && r.pin.kind === 'content') : undefined;
    if (!out) return null;
    const e = pile(ev.clientX, ev.clientY).map(t => t.closest<HTMLElement>('[data-n]')).find(t => t && t.dataset.n !== id && isMine(t)), to = e?.dataset.n;
    if (!e || to === undefined || !world.current!.contains(e)) return null;
    const mine = graph.wires.filter(w => w.from[0] === id).map(w => w.to[0]);
    if (mine.includes(to) || graph.wires.some(w => w.to[0] === to && mine.includes(w.from[0]))) return null;
    const f = own(graph.nodes, to)?.use.startsWith('block:') ? feed([id, out.pin.name], 'content', to) : bridge([id, out.pin.name], to);
    return f && !('reason' in f) ? { e, into: to, feed: f, before: f.before } : null;
  };
  /** Over an edge: into a frame that stands here, or out of this one. Alt keeps it on its side. The edits, or why not. */
  type Over = { e: HTMLElement; way: Id[]; path: string; says: string } & ({ go: (by: XY) => ReturnType<typeof moveAcross> } | { reason: string });
  const crossing = (ev: PointerEvent, ids: ReadonlySet<Id>, known: Map<string, Over | null>): Over | null => {
    if (ev.altKey || zoom() < FAR) return null;
    const els = byNodes(), held = [...ids].map(id => els.get(id)), e = pile(ev.clientX, ev.clientY).find(t => cv.current!.contains(t) && !held.some(h => h?.contains(t))), l = e?.closest<HTMLElement>('[data-level]');
    // Over the head or the edge of the frame it stands in: still in it.
    if (!l || l === field.current || field.current!.closest('.n')?.contains(e!)) return null;
    const k = l.dataset.level!, had = known.get(k);
    if (had !== undefined) return had;
    const way = JSON.parse(k) as Id[], into = way.length > trail.length, p = api.project, frame = into ? way.at(-1)! : trail.at(-1)!, home = into ? path : resolve(p, { at: 'graph', trail: way }).path, use = own(graphAt(p, home)?.nodes, frame)?.use, name = own(p.blocks, use?.slice(6) ?? '')?.name ?? 'the frame';
    const go = (by: XY) => moveAcross(p, home, frame, [...ids], into ? 'in' : 'out', by, api.pins), far = Math.abs(way.length - trail.length) > 1 || (into ? way.slice(0, -1) : trail.slice(0, -1)).join('\n') !== (into ? trail : way).join('\n'), tried = far ? { reason: 'Over one edge at a time, please' } : go([0, 0]);
    const over: Over = { e: into ? l : cv.current!, way, path: into ? use! : home, ...('reason' in tried ? { says: tried.reason, reason: tried.reason } : { says: into ? `Goes into ${name}: it runs once for each` : `Goes out of ${name}`, go }) };
    known.set(k, over);
    return over;
  };
  const moveNodes = (e: React.PointerEvent, id: Id, onClick: () => void) => {
    const known = new Map<string, Over | null>(), ids = new Set(chosen().includes(id) ? chosen() : [id]), from = toWorld(e);
    // In the canvas's own measure: it stays right when the view moves or zooms under the hand.
    const by = (ev: PointerEvent): XY => { const q = toWorld(ev), b = latest.current.lay.get(id); return b ? [snap(b.x + q[0] - from[0]) - b.x, snap(b.y + q[1] - from[1]) - b.y] : [0, 0]; };
    const light = (t: HTMLElement | null) => { cv.current?.querySelectorAll('.ab, .n').forEach(x => x.classList.toggle('drop', x === t)); byNode(id)?.classList.toggle('over-it', !!t); }, edge = (l: Over | null) => cv.current?.querySelectorAll('[data-level]').forEach(x => { x.classList.toggle('into', x === l?.e && !('reason' in l)); x.classList.toggle('no', x === l?.e && 'reason' in l); }), off = () => { light(null); edge(null); if (hint.current) hint.current.style.display = 'none'; };
    drag(e, {
      move: ev => { paintMoved(ids, ...by(ev)); const c = crossing(ev, ids, known); edge(c); if (c) { light(null); say(ev, c.says); } else if (ids.size > 1) say(ev, null); else { const l = landing(ev, id); light(l?.e ?? null); say(ev, l?.before ?? null); } },
      up: (ev, moved) => {
        off();
        if (!moved) return onClick();
        const [dx, dy] = by(ev), c = crossing(ev, ids, known), on = !c && ids.size === 1 ? landing(ev, id) : null, now = api.project, g = graphAt(now, path);
        paintMoved(ids, 0, 0);
        if (!g) return;
        if (c) {
          if (!('go' in c)) return api.say(c.reason);
          // Not under the edge: what is let go there stands beside it.
          const inside = c.way.length > trail.length, first = c.go([dx, dy]), low = (r: typeof first): XY => { if ('reason' in r || !inside) return [0, 0]; const l = r.edits.flatMap(x => (x.do === 'addNode' ? [x.node.at] : [])); return [Math.max(0, GRID - Math.min(...l.map(a => a[0]))), Math.max(0, GRID - Math.min(...l.map(a => a[1])))]; }, more = low(first), r = more[0] || more[1] ? c.go([dx + more[0], dy + more[1]]) : first;
          if ('reason' in r) return api.say(r.reason);
          if (!api.send(r.edits)) return;
          api.select({ is: 'nodes', path: c.path, trail: c.way, ids: Object.values(r.ids) });
          if (r.lost.length) api.say(`${r.lost.length > 1 ? 'These wires' : 'This wire'} no longer fit${r.lost.length > 1 ? '' : 's'}, and ${r.lost.length > 1 ? 'are' : 'is'} gone: ${r.lost.join(', ')}`);
          return;
        }
        if (on?.into !== undefined && on.feed) { if (doFeed(on.feed)) pick([on.into]); return; }
        if (on?.at && on.state !== undefined) { if (api.send([{ do: 'changeState', machine: on.at, id: on.state, change: { play: id } }])) api.select({ is: 'state', at: on.at, trail, id: on.state }); return; }
        if (on?.at) { const r = on.e.querySelector('.abi')!.getBoundingClientRect(); return addState(api, on.at, trail, (ev.clientX - r.left) / zoom() - 48, (ev.clientY - r.top) / zoom() - 20, { play: id, name: nodeName(now, g.nodes[id]!, id) }); }
        if (dx || dy) { const l = [...ids].filter(i => own(g.nodes, i)), up = around ? [0, 1].map(k => Math.max(0, GRID - Math.min(...l.map(i => g.nodes[i]!.at[k as 0 | 1] + [dx, dy][k]!)))) : [0, 0]; api.send(l.map(i => ({ do: 'moveNode', graph: path, id: i, at: [g.nodes[i]!.at[0] + dx + up[0]!, g.nodes[i]!.at[1] + dy + up[1]!] }))); }
      },
      cancel: () => { off(); paintMoved(ids, 0, 0); },
    });
  };

  // ---- drawing a wire
  const tried = (edits: Edit[]): Answer => { const r = applyEdits(api.project, edits, api.pins); return r.ok ? { ok: true } : { ok: false, reason: r.reason }; };
  /** Pulled from the free place of In or Out: a new input or output, named after what it was dropped on, and its wire. */
  const newPin = (held: Held, node: Id, pin: string): Edit[] => {
    const p = api.project, [as, id] = splitUse(path) as ['block' | 'puck', Id], part = partOf(p, path)!, kind = lay.get(node)?.rows.find(r => r.side !== held.side && r.pin.name === pin)?.pin.kind ?? 'number', list = held.side === 'out' ? part.inputs : part.outputs;
    const name = held.side === 'in' && kind === 'event' && pin.toLowerCase() === 'finished' && !list.some(x => x.name === 'finished') ? 'finished' : pinFor(part, list, pinName(pin));
    return [{ do: 'setPins', as, id, [held.side === 'out' ? 'inputs' : 'outputs']: [...list, { name, kind }] }, { do: 'connect', graph: path, ...(held.side === 'out' ? { from: [held.node, name], to: [node, pin] } : { from: [node, pin], to: [held.node, name] }) } as Edit];
  };
  /** The part one stands in got a pin: the others that use it have it too. */
  const told = (edits: Edit[]) => { for (const e of edits) if (e.do === 'setPins') { const l = e.inputs ?? e.outputs, last = l?.at(-1); if (last) api.say(pinText(api.project, path, e.inputs ? 'input' : 'output', last.name)); } };
  const answers = (held: Held) => {
    const known = new Map<string, Answer>();
    const ask = (node: Id, pin: string): Answer => held.fresh ? tried(newPin(held, node, pin)) : (held.side === 'out' ? mayConnect(project, path, [held.node, held.pin], [node, pin], api.pins) : mayConnect(project, path, [node, pin], [held.node, held.pin], api.pins));
    return (side: string, node: Id, pin: string): Answer => {
      if (side === 'new') { if (held.fresh) return { ok: false, reason: 'Pull it to a pin' }; const use = graph.nodes[node]?.use; return use === (held.side === 'out' ? 'out' : 'in') ? { ok: true } : { ok: false, reason: 'A wire goes from an output to an input' }; }
      if (side === held.side || side === 'set') return { ok: false, reason: side === 'set' ? 'This is a setting: it takes no wire' : 'A wire goes from an output to an input' };
      const row = lay.get(node)?.rows.find(r => r.side === side && r.pin.name === pin);
      if (!row) return { ok: false, reason: 'There is nothing to connect here' };
      // The answer is the same for all pins of a kind, so a large graph asks the document a few times, not a thousand.
      const k = node === held.node ? 'self' : held.fresh ? `${row.pin.kind} ${row.wired && !row.pin.many}` : `${row.pin.kind} ${!!row.pin.many} ${row.pin.also?.join() ?? ''} ${held.side === 'in' && !!lay.get(node)!.played.length}`;
      let a = known.get(k);
      if (!a) known.set(k, a = ask(node, pin));
      return a;
    };
  };
  /** In full, with the names of these two: the short answer above is that of the first pin of its kind. */
  const why = (held: Held, r: { side: string; node: Id; pin: string }, a: { reason: string }): string => {
    if (r.side === held.side || (r.side !== 'in' && r.side !== 'out')) return a.reason;
    if (held.fresh) return a.reason;
    const x = held.side === 'out' ? mayConnect(project, path, [held.node, held.pin], [r.node, r.pin], api.pins) : mayConnect(project, path, [r.node, r.pin], [held.node, held.pin], api.pins);
    return x.ok ? a.reason : x.reason;
  };
  /** A pin of this level, or the edge of the frame it is in: the edge as a whole is its free place. */
  const rowUnder = (x: number, y: number) => {
    const e = at(x, y, '[data-side]'), edge = e ? null : at(x, y, '[data-edge]');
    if (e || edge) return rowOf(e ?? edge!.querySelector<HTMLElement>('[data-side="new"]'));
    // The two sides of one edge are one pin: whichever of them is met, the one on this side is meant.
    const other = under(x, y, '[data-side]'), way = other?.closest<HTMLElement>('[data-level]')?.dataset.level, name = other?.dataset.pin, on = (rows: HTMLElement[], node?: string) => rows.find(r => r.dataset.pin === name && (node === undefined ? r.closest('[data-edge]') : r.dataset.node === node)) ?? null;
    if (!other || way === undefined || !name || !cv.current!.contains(other)) return null;
    const there = JSON.parse(way) as Id[];
    if (other.closest('[data-edge]') && there.length === trail.length + 1) return rowOf(on(list('[data-side]'), there.at(-1)!));
    return around && other.dataset.node === around.node && there.length === trail.length - 1 ? rowOf(on(list('[data-side]'))) : null;
  };
  const drawWire = (e: At, held: Held, begunBeside = false) => {
    /** A pin in another open frame, or outside of this one: the wire goes over the edges to it. */
    const beyond = new Map<string, ReturnType<typeof crossWire>>(), across = (ev: PointerEvent) => {
      const e = held.fresh ? null : under(ev.clientX, ev.clientY, '[data-side]'), l = e?.closest<HTMLElement>('[data-level]');
      if (!e || !l || l === field.current || !cv.current!.contains(e) || (e.dataset.side !== 'in' && e.dataset.side !== 'out')) return null;
      // The outer side of the frame it is in: that pin is reached by the edge inside.
      const k = `${l.dataset.level} ${e.dataset.node} ${e.dataset.side} ${e.dataset.pin}`; let r = beyond.get(k);
      if (!r) { const there = { trail: JSON.parse(l.dataset.level!) as Id[], node: e.dataset.node!, pin: e.dataset.pin! }, me = { trail, node: held.node, pin: held.pin }; beyond.set(k, r = e.dataset.side === held.side ? { reason: 'A wire goes from an output to an input' } : held.side === 'out' ? crossWire(api.project, me, there, api.pins) : crossWire(api.project, there, me, api.pins)); }
      return { e, r };
    };
    const answer = answers(held), w = world.current!, start = () => { const b = latest.current.lay.get(held.node), row = held.fresh && b?.rows.find(r => r.side === 'new'); return (b && row ? [b.x + (held.side === 'out' ? b.w : 0), b.y + row.y] as XY : end(b, held.side, held.pin)) ?? toWorld(e); };
    let rows = list('[data-side]'); const cutEls = held.cut ? list<SVGPathElement>('path[data-wire]').filter(p => p.dataset.wire === wireId(held.cut!)) : [];
    const word = held.side === 'out' && held.kind === 'event';
    /** An event dropped on an arrow of an Automata of this graph: the arrow then waits for it. */
    const arrowUnder = (ev: PointerEvent) => { const l = word ? under(ev.clientX, ev.clientY, '[data-lb]') : null, at = l && (JSON.parse(l.closest<HTMLElement>('.abi')!.dataset.at!) as MachinePath); return l && at && at.graph === path && w.contains(l) ? { l, at, id: l.dataset.lb! } : null; };
    const landed = (e: HTMLElement | null) => cv.current?.querySelectorAll('.r.far-land').forEach(x => { if (x !== e) x.classList.remove('far-land'); }), finish = () => { calm(); cv.current?.classList.remove('wiring', 'word'); tmp.current?.setAttribute('d', ''); rows.forEach(r => r.classList.remove('ok', 'land')); list('[data-g]').forEach(r => r.classList.remove('ok')); landed(null); open(null, false); shut(); w.querySelectorAll('.lb.land').forEach(l => l.classList.remove('land')); w.querySelectorAll('.n.drop').forEach(n => n.classList.remove('drop')); cutEls.forEach(p => { p.style.display = ''; }); if (hint.current) hint.current.style.display = 'none'; };
    /** The node on which the wire rests shows its optional pins, over what is below: nothing moves. Only passing over it opens nothing, or it would hide the node one goes to. */
    const mine = !held.fresh && !!lay.get(held.node)?.rows.some(r => r.hidden && r.side === held.side && r.pin.name === held.pin), open = (id: Id | null, during = true) => list('.n:has(> .more)').forEach(n => n.classList.toggle('open', n.dataset.n === id || (during && mine && n.dataset.n === held.node))), near = (q: XY): Id | null => {
      const at = (b: NodeBox, by: number, more: number) => q[0] >= b.x - by && q[0] <= b.x + b.w + by && q[1] >= b.y - by && q[1] <= b.y + b.h + by + more, l = [...latest.current.lay.values()].filter(b => b.id !== held.node && b.rows.some(r => r.hidden && answer(r.side, b.id, r.pin.name).ok)), was = list('.n.open')[0]?.dataset.n;
      return (l.find(b => b.id === was && at(b, 20, b.rows.filter(r => r.hidden).length * ROW)) ?? l.find(b => at(b, 0, 0)))?.id ?? null;
    };
    let rest: { id: Id; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null = null;
    const calm = () => { if (rest) clearTimeout(rest.timer); rest = null; }, look = (ev: PointerEvent, q: XY) => {
      const id = near(q), now = list('.n.open')[0]?.dataset.n;
      if (id === null || id === now) { calm(); open(id); return; }
      open(null);
      if (rest?.id === id && Math.hypot(ev.clientX - rest.x, ev.clientY - rest.y) < 5) return;
      calm(); rest = { id, x: ev.clientX, y: ev.clientY, timer: setTimeout(() => { rest = null; open(id); }, REST) };
    };
    /** A closed group on which the wire rests opens, and closes again after the drag: only this wire needed it. */
    let still: { key: string; timer: ReturnType<typeof setTimeout> } | null = null; const opened: string[] = [];
    const shut = () => { if (still) clearTimeout(still.timer); still = null; for (const k of opened.splice(0)) openGroup(api, k, false); }, groupAt = (ev: PointerEvent) => { const e = at(ev.clientX, ev.clientY, '[data-g]'); return e && e.dataset.gside !== held.side && e.dataset.node !== held.node ? { e, node: e.dataset.node!, name: e.dataset.g!, key: groupKey(path, e.dataset.node!, e.dataset.gside as 'in' | 'out', e.dataset.g!) } : null; };
    const unfold = (ev: PointerEvent) => {
      const g = groupAt(ev), k = g && !api.view.get().folds?.[g.key] ? g.key : null;
      if (k === (still?.key ?? null)) return;
      if (still) clearTimeout(still.timer);
      still = k === null ? null : { key: k, timer: setTimeout(() => { still = null; opened.push(k); openGroup(api, k, true); setTimeout(() => { if (opened.includes(k)) { rows = list('[data-side]'); begin(); again(); } }); }, REST) };
    };
    let begun = false;
    const begin = () => {
      begun = true;
      cv.current!.classList.add('wiring'); if (word) cv.current!.classList.add('word');
      cutEls.forEach(p => { p.style.display = 'none'; });
      for (const r of rows) r.classList.toggle('ok', answer(r.dataset.side!, r.dataset.node!, r.dataset.pin!).ok);
      for (const e of list('[data-g]')) e.classList.toggle('ok', e.dataset.gside !== held.side && !!latest.current.lay.get(e.dataset.node!)?.rows.some(r => r.side === e.dataset.gside && r.pin.group === e.dataset.g && answer(r.side, e.dataset.node!, r.pin.name).ok));
    };
    const film = held.side === 'out' && held.kind === 'content' && !held.fresh, me: PinRef = [held.node, held.pin];
    /** A new wire let go on a part, not on one of its pins: it finds its own way in. One that was pulled off is to be removed. */
    const whole = (ev: PointerEvent): HTMLElement | null => { const n = held.side === 'out' && !held.fresh && !held.cut && !rowUnder(ev.clientX, ev.clientY) ? at(ev.clientX, ev.clientY, '[data-n]') : null; return n && n.dataset.n !== held.node && !latest.current.lay.get(n.dataset.n!)?.machine ? n : null; };
    drag(e, {
      move: ev => {
        if (!begun) begin();
        const q = toWorld(ev);
        look(ev, q); unfold(ev);
        const r = rowUnder(ev.clientX, ev.clientY), arrow = arrowUnder(ev), a = r && w.contains(r.e) ? answer(r.side, r.node, r.pin) : null, far = arrow || r ? null : across(ev);
        landed(far && !('reason' in far.r) ? far.e : null); if (far && !('reason' in far.r)) far.e.classList.add('far-land');
        rows.forEach(x => x.classList.toggle('land', !!a?.ok && x === r!.e));
        w.querySelectorAll('.lb').forEach(l => l.classList.toggle('land', l === arrow?.l));
        const into = far ? null : whole(ev), way = far ? null : r && w.contains(r.e) ? (film && a && !a.ok && r.side === 'in' ? bridge(me, r.node, r.pin) : null) : into && ((film && bridge(me, into.dataset.n!)) || feed(me, held.kind, into.dataset.n!, groupAt(ev)?.name));
        list('.n').forEach(n => n.classList.toggle('drop', n === into && !!way && !('reason' in way)));
        const t = a?.ok ? end(latest.current.lay.get(r!.node), r!.side === 'out' || (r!.side === 'new' && held.side === 'in') ? 'out' : 'in', r!.pin) ?? q : q, to: XY = a?.ok && r!.side === 'new' ? q : t;
        tmp.current!.setAttribute('d', held.side === 'out' ? wirePath(start(), to) : wirePath(to, start()));
        tmp.current!.setAttribute('class', `w lit ${shapeOf(held.kind)}`);
        say(ev, far ? ('reason' in far.r ? far.r.reason : far.r.says) : way ? ('reason' in way ? way.reason : way.before) : a && !a.ok && !(r!.node === held.node && r!.pin === held.pin) ? why(held, r!, a) : held.cut && !a && !arrow ? 'Let go: the wire is removed' : begunBeside && !a && !arrow ? 'Click a pin, or an empty place for a new node' : null);
      },
      up: (ev, moved) => {
        const r = rowUnder(ev.clientX, ev.clientY), arrow = arrowUnder(ev), spot = toWorld(ev), into = whole(ev), group = groupAt(ev)?.name, far = r || arrow ? null : across(ev), project = api.project, graph = graphAt(project, path);
        finish();
        if (!moved || !graph) return;
        if (!cv.current!.contains(document.elementFromPoint(ev.clientX, ev.clientY))) return api.say(held.cut ? 'Let go outside the canvas: the wire stays where it was' : 'Let go outside the canvas: no wire was made');
        const off: Edit[] = held.cut ? [{ do: 'disconnect', graph: path, ...held.cut }] : [];
        if (arrow) {
          const a = machineAt(project, arrow.at)?.arrows.find(a => a.id === arrow.id);
          if (!a) return;
          const own = nodeName(project, graph.nodes[held.node]!, held.node), raw = held.pin === 'Pressed' || held.pin === 'finished' ? own : held.pin;
          const plain = raw.charAt(0).toLowerCase() + raw.slice(1), name = 'word' in a.when ? a.when.word : plain === 'finished' || plain === 'State' ? `${plain} 2` : plain;
          if (api.send([...off, ...('word' in a.when ? [] : [{ do: 'changeArrow', machine: arrow.at, id: a.id, change: { when: { word: name } } } as Edit]), { do: 'connect', graph: path, from: me, to: [arrow.at.node, name] }])) api.select({ is: 'arrow', at: arrow.at, trail, id: a.id });
          return;
        }
        if (far) { if ('reason' in far.r) api.say(far.r.reason); else if (api.send([...off, ...far.r.edits])) api.say(far.r.says); return; }
        if (r && w.contains(r.e)) {
          const a = answer(r.side, r.node, r.pin);
          const between = film && !a.ok && r.side === 'in' ? bridge(me, r.node, r.pin) : null;
          if (between) { doFeed(between, off); return; }
          if (!a.ok) { if (r.node !== held.node || r.pin !== held.pin) api.say(why(held, r, a)); return; }
          if (held.fresh) { const edits = newPin(held, r.node, r.pin); if (api.send(edits)) told(edits); return; }
          if (r.side === 'new') {
            const [as, id] = path.split(':') as ['block' | 'puck', Id], part = as === 'block' ? project.blocks[id]! : project.pucks[id]!;
            if (held.side === 'out') { const name = held.pin.toLowerCase() === 'finished' && held.kind === 'event' && !part.outputs.some(p => p.name === 'finished') ? 'finished' : pinFor(part, part.outputs, pinName(held.pin)); const edits: Edit[] = [...off, { do: 'setPins', as, id, outputs: [...part.outputs, { name, kind: held.kind }] }, { do: 'connect', graph: path, from: me, to: [r.node, name] }]; if (api.send(edits)) told(edits); }
            else { const name = pinFor(part, part.inputs, pinName(held.pin)); const edits: Edit[] = [{ do: 'setPins', as, id, inputs: [...part.inputs, { name, kind: held.kind }] }, { do: 'connect', graph: path, from: [r.node, name], to: me }]; if (api.send(edits)) told(edits); }
            return;
          }
          const from: PinRef = held.side === 'out' ? me : [r.node, r.pin], to: PinRef = held.side === 'out' ? [r.node, r.pin] : me;
          if (held.cut && wireId(held.cut) === wireId({ from, to })) return;
          const l = wireEdits(project, path, from, to, api.pins); if (api.send([...off, ...l]) && l.length > 1) api.say(`${pinName(to[1])}: one item for each run`);
          return;
        }
        if (into) { if (doFeed((film && bridge(me, into.dataset.n!)) || feed(me, held.kind, into.dataset.n!, group))) pick([into.dataset.n!]); return; }
        if (held.fresh) return api.say('Let it go on a pin');
        if (held.cut) { api.send(off); return; }
        const over = under(ev.clientX, ev.clientY, '[data-n]');
        if (under(ev.clientX, ev.clientY, '[data-level]') !== field.current) return api.say('Let it go on a pin');
        if (!over || around && !world.current!.contains(over)) openAdd(ev.clientX, ev.clientY, spot, held); else if (over.dataset.n !== held.node) api.say('Let it go on a pin');
      },
      cancel: finish,
    }, begunBeside);
  };
  // ---- a group in the hand: all its wires at once
  const drawGroup = (e: At, held: HeldGroup) => {
    const known = new Map<string, GroupFeed | { reason: string }>(), item = (from: PinRef) => itemKind(outputNow(api.painter.now, runIn(api.painter.now, trail, api.looked), ...from)), line = () => latest.current.lay.get(held.node)?.groups?.find(g => g.side === held.side && g.name === held.name);
    const start = (): XY => { const b = latest.current.lay.get(held.node), g = line(); return b && g ? [b.x + (held.side === 'out' ? b.w : 0), b.y + g.y] : toWorld(e); };
    const target = (ev: PointerEvent): { e: HTMLElement; node: Id; into: string | null; feed: GroupFeed | { reason: string } } | null => {
      const edge = at(ev.clientX, ev.clientY, '[data-edge]'), n = edge ?? at(ev.clientX, ev.clientY, '[data-n]'), node = n?.dataset.node ?? n?.dataset.n;
      if (!n || node === undefined || node === held.node) return null;
      const g = at(ev.clientX, ev.clientY, '[data-g]'), into = g && g.dataset.gside !== held.side ? g.dataset.g! : null, fresh = !!at(ev.clientX, ev.clientY, '[data-side="new"]'), k = JSON.stringify([node, into, fresh]);
      let feed = known.get(k); if (!feed) known.set(k, feed = feedGroup(api.project, path, held, node, into, api.pins, item, fresh));
      return { e: n, node, into, feed };
    };
    const finish = () => { cv.current?.classList.remove('grouping'); tmp.current?.setAttribute('d', ''); list('.n.drop, .fr-edge.drop').forEach(n => n.classList.remove('drop')); if (hint.current) hint.current.style.display = 'none'; };
    drag(e, {
      move: ev => {
        cv.current?.classList.add('grouping');
        const q = toWorld(ev), t = target(ev), good = t && !('reason' in t.feed);
        list('.n, .fr-edge').forEach(n => n.classList.toggle('drop', !!good && n === t.e));
        tmp.current!.setAttribute('d', held.side === 'out' ? wirePath(start(), q) : wirePath(q, start())); tmp.current!.setAttribute('class', 'w cable lit');
        say(ev, t ? ('reason' in t.feed ? t.feed.reason : t.feed.before) : `${held.name}: let go on a node or a group`);
      },
      up: (ev, moved) => {
        const t = target(ev); finish();
        if (!moved) return pick([held.node]);
        if (!cv.current!.contains(document.elementFromPoint(ev.clientX, ev.clientY))) return api.say('Let go outside the canvas: nothing was joined');
        if (!t) return api.say('Let it go on a node or a group');
        if ('reason' in t.feed) return api.say(t.feed.reason);
        if (api.send(t.feed.edits)) { api.say(t.feed.after); pick([t.node]); }
      },
      cancel: finish,
    });
  };
  /** Only the pins of a patch have groups, and only its author gives names. */
  const menuFor = (t: Element, x: number, y: number) => {
    const r = t.closest<HTMLElement>('[data-side="in"],[data-side="out"]'), g = t.closest<HTMLElement>('[data-g]'), e = g ?? r; if (!e || !isMine(e)) return;
    const node = e.dataset.node!, side = (g ? g.dataset.gside : r!.dataset.side) as 'in' | 'out', b = lay.get(node);
    if (b?.edge || b?.frame && !b.frame.folded || !groupOwner(api.project, path, node, side) || (!g && (api.readOnly || !groupOwner(api.project, path, node, side)!.pins.some(p => p.name === r!.dataset.pin)))) return;
    api.now.set({ menu: { path, node, side, x, y, ...(g ? { group: g.dataset.g! } : { pin: r!.dataset.pin! }) } });
  };
  // Begun in the inspector: from there on it is a wire like any other.
  const waits = useStore(api.now, n => n.begun);
  useEffect(() => {
    if (!waits || waits.path !== path || api.view.get().active !== pane) return;
    api.now.set({ begun: null });
    const row = lay.get(waits.node)?.rows.find(r => r.side === waits.side && r.pin.name === waits.pin);
    if (row) drawWire({ clientX: waits.x, clientY: waits.y, pointerId: 1 }, { side: waits.side, node: waits.node, pin: waits.pin, kind: row.pin.kind }, true);
  }, [waits]);

  /** On an empty place in a frame the next node upwards is the frame itself, which is none of this level. */
  const nodeAt = (t: Element) => { const n = t.closest<HTMLElement>('[data-n]'); return n && isMine(n) ? n : null; };
  const down = (e: React.PointerEvent) => {
    if (!mineToo(e)) return;
    if (e.button === 1 || e.button === 2) { e.preventDefault(); const t = e.target as Element, { clientX, clientY } = e; return pan(e, e.button === 2 ? () => menuFor(t, clientX, clientY) : undefined); }
    if (e.button) return;
    const t = e.target as Element, start = t.closest<HTMLElement>('[data-start]');
    // A drag that begins on one of these moves the view, as beside it.
    if (start) return pan(e, () => begin(api.starts[Number(start.dataset.start)]!));
    if (t.closest('button,input,select,textarea,.num')) { const n = t.closest<HTMLElement>('[data-n]'); if (n && t.closest('.num') && !chosen().includes(n.dataset.n!)) pick([n.dataset.n!]); return; }
    const whole = t.closest('[data-gs]')?.closest<HTMLElement>('[data-g]');
    if (whole) return drawGroup(e, { side: whole.dataset.gside as 'in' | 'out', node: whole.dataset.node!, name: whole.dataset.g! });
    const s = t.closest('[data-s]') && t.closest<HTMLElement>('[data-side]'), n = nodeAt(t), wire = t.closest<SVGElement>('[data-wire]');
    if (s && s.dataset.side !== 'new') {
      const side = s.dataset.side as 'in' | 'out', node = s.dataset.node!, pin = s.dataset.pin!, kind = lay.get(node)!.rows[Number(s.dataset.i)]!.pin.kind;
      const all = side === 'in' ? sources(graph).get(pinKey(node, pin)) : undefined, sel = api.now.get().sel, from = all?.find(from => sel?.is === 'wire' && sel.path === path && sel.wire === wireId({ from, to: [node, pin] })) ?? all?.at(-1);
      // A wired input gives its wire back to the hand: it can go elsewhere, or be dropped. Of several the selected one, else the last.
      return drawWire(e, from ? { side: 'out', node: from[0], pin: from[1], kind: kindOf(lay, from) ?? kind, cut: { from, to: [node, pin] } } : { side, node, pin, kind });
    }
    if (s) { const side = lay.get(s.dataset.node!)?.node.use === 'in' ? 'out' : 'in'; return drawWire(e, { side, node: s.dataset.node!, pin: '', kind: 'number', fresh: true }); }
    if (wire) { api.select({ is: 'wire', path, trail, wire: wire.dataset.wire! }); return; }
    if (n) {
      const id = n.dataset.n!, had = chosen(), many = e.shiftKey || e.ctrlKey || e.metaKey;
      if (t.closest('.ab')) return pan(e, () => pick([id]));
      if (many) { pick(had.includes(id) ? had.filter(x => x !== id) : [...had, id]); return; }
      if (!had.includes(id)) pick([id]);
      return moveNodes(e, id, () => pick([id]));
    }
    if (e.shiftKey) return frame(e);
    pan(e, () => api.select(null));
  };
  /** Shift and drag on an empty place: everything the frame touches. */
  const frame = (e: React.PointerEvent) => {
    const a = toWorld(e), b = box.current!, had = chosen(), stop = () => { b.style.display = 'none'; };
    const area = (ev: { clientX: number; clientY: number }): Box => { const q = toWorld(ev); return { x: Math.min(a[0], q[0]), y: Math.min(a[1], q[1]), w: Math.abs(q[0] - a[0]), h: Math.abs(q[1] - a[1]) }; };
    gesture(e, {
      move: ev => { const r = area(ev); Object.assign(b.style, { display: 'block', left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` }); },
      up: (ev, moved) => { stop(); if (!moved) return pick([]); const r = area(ev); pick([...new Set([...had, ...[...lay.values()].filter(n => n.x < r.x + r.w && n.x + n.w > r.x && n.y < r.y + r.h && n.y + n.h > r.y).map(n => n.id)])]); },
      cancel: stop,
    });
  };
  const twice = (e: React.MouseEvent) => {
    if (!mineToo(e)) return;
    const t = e.target as Element;
    // The second click of a double one on a start: what was under the hand is gone.
    if (performance.now() - begun.current.at < 600) return;
    if (t.closest('button,input,select,textarea,.num,[data-s],[data-state],.note')) return;
    const ab = t.closest('.ab'), n = nodeAt(t);
    if (ab) {
      const inner = ab.querySelector<HTMLElement>('.abi')!, r = inner.getBoundingClientRect(), at = JSON.parse(inner.dataset.at!) as MachinePath;
      return addState(api, at, trail, (e.clientX - r.left) / zoom() - 44, (e.clientY - r.top) / zoom() - 20);
    }
    if (n) { const b = lay.get(n.dataset.n!); const maps = b && mappedBy(api.project, api.outputs, b.node); if (b && b.node.use === TIMELINE) openLine(api, { path, node: b.id, trail }); else if (maps) openMapping(api, maps); else if (b && hasCode(b.node.use) && !t.closest('.look')) openCode(api, { path, node: b.id, trail }); else if (b?.look) openLook(api, { path, node: b.id, trail }); else if (b?.enter) api.go(b.machine ? { at: 'graph', trail, machine: { node: b.id, inside: [] } } : { at: 'graph', trail: [...trail, b.id] }); return; }
    if (!t.closest('[data-wire]')) openAdd(e.clientX, e.clientY, toWorld(e));
  };
  const hover = (e: React.PointerEvent) => {
    if (!mineToo(e)) { pointer.current = null; return; }
    pointer.current = toWorld(e); over.current = key;
    if (e.buttons || busy()) return;
    const id = (e.target as Element).closest<SVGElement>('[data-hover]')?.dataset.hover ?? null, was = api.now.get().wire;
    if ((was?.id ?? null) !== id || (id && was?.path !== path)) api.now.set({ wire: id === null ? null : { path, id, trail } });
  };
  const hands = { onDragOver: dragOver, onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Element | null)) lightDrop(null); }, onDrop: dropped, onPointerDown: down, onDoubleClick: twice, onPointerMove: hover, onPointerLeave: () => { pointer.current = null; if (over.current === key) over.current = null; api.now.set({ wire: null }); } };
  const drawn = <div ref={world} className="world">
      <Wires graph={graph} lay={lay} cables={cables} path={path} trail={trail} signs={signs} />
      {[...lay.values()].map(b => {
        const sign = signs.node(path, b.id), proposed = !!signs.proposed?.node(path, b.id);
        if (b.edge && part) return <EdgeView key={b.id} box={b} path={path} part={part} />;
        if (b.frame && !b.frame.folded) return <Frame key={b.id} project={project} box={b} path={path} trail={trail} sign={sign} proposed={proposed} pane={pane} signs={signs} stage={stage} hint={hint} over={over} />;
        return <NodeView key={b.id} box={b} path={path} trail={trail} sign={sign} proposed={proposed} drag={drag} names={namesOn(project, b.node)} {...(b.machine && { project, signs, onMoving: paintState })} />;
      })}
      <svg className="over" aria-hidden><PlayLines graph={graph} lay={lay} path={path} trail={trail} /><path ref={tmp} className="w lit" /></svg>
      <div ref={box} className="frame" />
      <Times lay={lay} graph={graph} path={path} trail={trail} />
    </div>;
  // The world of a frame has no camera: it stands in the one around it.
  if (around) return <div ref={inner} className="fr-in" data-level={key} {...hands}>{drawn}{bare && <p className="fr-empty">Drag nodes in, or double-click</p>}</div>;
  // From the keyboard the menu key has no button: it asks for the menu of what has the focus.
  return <div ref={cv} className="cv" data-level={key} onContextMenu={e => { e.preventDefault(); if (e.button !== 2) { const r = (e.target as Element).getBoundingClientRect(); menuFor(e.target as Element, r.left + 12, r.bottom); } }} {...hands}>
    {bare && <div className="empty">{path === 'root' && api.starts.length > 0 && !api.readOnly ? <><p>Nothing here yet. Start with:</p>{api.starts.map((s, i) => <button key={i} className="bt" data-start={i} onClick={e => { if (!e.detail) begin(s); }}>{s.name}</button>)}<p>{blocks ? 'or drag a block here from the Library' : 'or double-click to add a node'}</p></> : <p>{blocks && path === 'root' && !api.readOnly ? 'Drag a block here from the Library, or double-click to add a node' : 'Double-click to add a node'}</p>}</div>}
    {drawn}
    <div ref={hint} className="hint" />
  </div>;
});
/** A frame, and in it a level of its own. */
const Frame = memo(function Frame({ project, box, path, trail, sign, proposed, pane, signs, stage, hint, over }: Omit<LevelProps, 'here' | 'all' | 'around'> & { box: NodeBox; path: string; trail: Id[]; sign: Sign | undefined; proposed: boolean }) {
  const use = box.node.use, graph = graphAt(project, use)!, way = useMemo(() => [...trail, box.id], [trail, box.id]), here = useMemo<Here>(() => ({ trail: way, path: use, graph }), [way, use, graph]), around = useMemo(() => ({ path, node: box.id }), [path, box.id]);
  return <FrameView box={box} path={path} trail={way} sign={sign} proposed={proposed}><Level project={project} here={here} pane={pane} signs={signs} stage={stage} hint={hint} over={over} around={around} /></FrameView>;
});

/** The states of an Automata, or those inside a state, on the whole pane. */
export const MachinePane = memo(function MachinePane({ project, here, signs, handle }: Props) {
  const api = useApi(), at = useSame(here.machine!.at), machine = here.machine!.machine, trail = useSame(here.trail);
  const content = () => drawingBox(project, machine, stateBoxes(project, here.graph, machine));
  const { cv, world, whole, toWorld, pan, drag } = useCamera(JSON.stringify([trail, at]), { all: content, start: () => null, focus: () => null }, s => (s.is === 'state' || s.is === 'arrow') && samePath(s.at, at));
  useEffect(() => { handle({ fit: whole, copy: () => null, paste: () => api.say('Nodes are pasted on a graph, not among states'), scene: () => api.say('Nodes are pasted on a graph, not among states'), add: () => { const r = cv.current!.getBoundingClientRect(), q = toWorld({ clientX: r.left + r.width / 2, clientY: r.top + 80 }); addState(api, at, trail, ...q); } }); return () => handle(null); });
  return <div ref={cv} className="cv" onContextMenu={e => e.preventDefault()} onPointerDown={e => { if (e.button > 2 || (e.target as Element).closest('button')) return; pan(e, e.button ? undefined : () => api.select(null)); }}
    onDoubleClick={e => { if (!(e.target as Element).closest('button,[data-state]')) { const q = toWorld(e); addState(api, at, trail, q[0] - 44, q[1] - 20); } }}>
    <div ref={world} className="world"><MachineView project={project} at={at} machine={machine} trail={trail} signs={signs} drag={drag} x={0} y={0} /></div>
  </div>;
});

/** Every logic of the project on one page, edited there too: the project, each puck UI, each block. */
export const LogicPage = memo(function LogicPage({ project, signs }: { project: Project; signs: Signs }) {
  return <div className="page"><div className="board">{logics(project).map(l => <LogicCard key={`${l.path} ${l.node}`} {...l} project={project} signs={signs} />)}{!logics(project).length && <p className="mute">No Automata yet: add one on the canvas.</p>}</div></div>;
});
interface Logic { path: string; node: Id; where: string }
function logics(p: Project): Logic[] {
  const of = (path: string, g: Graph, where: string) => Object.keys(g.nodes).sort().filter(id => g.nodes[id]!.machine).map(node => ({ path, node, where }));
  return graphs(p).flatMap(g => of(g.path, g.graph, partOf(p, g.path)?.name ?? 'Project'));
}
/** A part that no node uses: there is no way to it, and no run. */
const NOWHERE: Id[] = ['?'];
function LogicCard({ path, node, where, project, signs }: Logic & { project: Project; signs: Signs }) {
  const api = useApi(), at = useSame<MachinePath>({ graph: path, node, inside: [] }), machine = machineAt(project, at)!, g = graphAt(project, path)!;
  const way = useMemo(() => trailTo(project, path), [project, path]), trail = useSame(way ?? NOWHERE), b = drawingBox(project, machine, stateBoxes(project, g, machine));
  return <section className="card"><h4>{where} › <b>{nodeName(project, g.nodes[node]!, node)}</b>{way && <button className="x" title="Open it on the canvas" onClick={() => api.go({ at: 'graph', trail, machine: { node, inside: [] } })}>⤢</button>}</h4>
    <div className="ab" style={{ width: b.w, height: b.h }} onPointerDown={e => { if (!e.button && !(e.target as Element).closest('button')) api.select(null); }}
      onDoubleClick={e => { if ((e.target as Element).closest('button,[data-state]')) return; const r = e.currentTarget.querySelector('.abi')!.getBoundingClientRect(); addState(api, at, trail, e.clientX - r.left - 44, e.clientY - r.top - 20); }}>
      <MachineView project={project} at={at} machine={machine} trail={trail} signs={signs} drag={gesture} x={-b.x} y={-b.y} /></div></section>;
}
