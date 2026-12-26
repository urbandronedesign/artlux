// One view on one place: a graph with its wires, or the states of an Automata alone. All gestures of the canvas are here.
import { memo, useEffect, useMemo, useRef, useContext } from 'react';
import { freshSet, TIMELINE } from '@artlux/ix-contracts';
import type { Edit, Graph, Id, MachinePath, PinKind, PinRef, Project } from '@artlux/ix-contracts';
import type { Thing } from '@artlux/ix-content/uses';
import { dropThings } from './drops.ts';
import { hasContent, received } from './library-page.tsx';
import { openCode } from './code.ts';
import { hasCode } from './looks.ts';
import { openLook } from './viewers.tsx';
import { openLine } from './timeline.tsx';
import { applyEdits, clipFiles, copyNodes, graphs, pasteNodes, pinsOfNode, readScene, sceneSpot } from '@artlux/ix-project';
import type { Clip } from '@artlux/ix-project';
import { gesture, pile, under, useApi, useStore } from './api.ts';
import type { Start } from './api.ts';
import { busy } from './gesture.ts';
import type { At } from './gesture.ts';
import { FAR, useCamera } from './camera.ts';
import { bounds, drawingBox, flowOf, freePlace, HEAD, layout, machineOrigin, NODE_W, ROW, snap, socket, stateBoxes, wireId, wirePath } from './geometry.ts';
import type { Box, NodeBox, XY } from './geometry.ts';
import { filesThere, plainName } from './files.tsx';
import { useLive } from './live.ts';
import { BlocksContext } from './library.tsx';
import { addState, MachineView, useRun } from './machine.tsx';
import { freePin, freshId, graphAt, machineAt, machineKey, mayConnect, nodeName, own, partOf, pinKey, pinName, pinText, playedBy, samePath, shapeOf, sources, splitUse, trailTo, wireKey } from './model.ts';
import type { Answer, Here, Signs } from './model.ts';
import { NodeView } from './node.tsx';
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
const end = (b: NodeBox | undefined, side: 'in' | 'out', pin: string): XY | null => (b ? socket(b, side, pin) ?? [b.x + (side === 'out' ? b.w : 0), b.y + 12] : null);
const kindOf = (lay: ReadonlyMap<Id, NodeBox>, from: PinRef): PinKind | undefined => lay.get(from[0])?.rows.find(r => r.side === 'out' && r.pin.name === from[1])?.pin.kind;
const Wires = memo(function Wires({ graph, lay, path, trail, signs }: { graph: Graph; lay: ReadonlyMap<Id, NodeBox>; path: string; trail: Id[]; signs: Signs }) {
  const api = useApi(), run = useRun(trail), root = useRef<SVGSVGElement>(null);
  const over = useStore(api.now, n => (n.wire?.path === path ? n.wire.id : null)), sel = useStore(api.now, n => (n.sel?.is === 'wire' && n.sel.path === path ? n.sel.wire : null));
  const lit = useMemo(() => (over === null ? null : flowOf(graph, over, f => kindOf(lay, f) === 'event')), [over, graph, lay]);
  useLive(f => {
    const r = run();
    root.current?.querySelectorAll<SVGPathElement>('.ev[data-from]').forEach(e => { const t = api.painter.fired.get(`${r}/${e.dataset.from}`); e.classList.toggle('fl', !!f && t !== undefined && f.visit.now - t < 700 && f.visit.now >= t); });
  }, 'fast');
  // Many values on it now: copies. The pin alone does not say it.
  useLive(f => { const r = run(); root.current?.querySelectorAll<SVGPathElement>('path.w[data-from]').forEach(e => { const [node, pin] = JSON.parse(e.dataset.wire!)[0] as PinRef; e.classList.toggle('lots', Array.isArray(outputNow(f, r, node, pin))); }); });
  return <svg ref={root} className="ws" aria-hidden>{graph.wires.map(w => {
    const id = wireId(w), a = end(lay.get(w.from[0]), 'out', w.from[1]), b = end(lay.get(w.to[0]), 'in', w.to[1]), kind = kindOf(lay, w.from);
    if (!a || !b) return null;
    const d = wirePath(a, b), cls = `w ${kind ? shapeOf(kind) : 'broken'} ${lit ? (lit.has(id) ? 'lit' : 'dim') : ''} ${sel === id ? 'sel' : ''} ${signs.proposed?.of(wireKey(path, w)) ? 'proposed' : ''}`;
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
interface Held { side: 'in' | 'out'; node: Id; pin: string; kind: PinKind; /** From the free place of an edge: the pin is made by what it is dropped on. */ fresh?: true; cut?: { from: PinRef; to: PinRef } }
/** How long a wire rests on a node before its other pins open. */
const REST = 280;
const rowUnder = (x: number, y: number) => { const e = under(x, y, '[data-side]'); return e ? { e, side: e.dataset.side as 'in' | 'out' | 'set' | 'new', node: e.dataset.node!, pin: e.dataset.pin!, i: Number(e.dataset.i) } : null; };

export const GraphPane = memo(function GraphPane({ project, here, pane, signs, handle }: Props) {
  const api = useApi(), { path, graph } = here, trail = useSame(here.trail), before = useRef<{ path: string; lay: Map<Id, NodeBox> } | null>(null);
  const lay = useMemo(() => layout(project, path, graph, before.current?.path === path ? before.current.lay : undefined, api.pins, api.lib), [project, path, graph, api]);
  before.current = { path, lay };
  const blocks = useContext(BlocksContext), latest = useRef({ project, graph, lay, path, trail });
  latest.current = { project, graph, lay, path, trail };
  const key = JSON.stringify(trail), pointer = useRef<XY | null>(null), tmp = useRef<SVGPathElement>(null), box = useRef<HTMLDivElement>(null), hint = useRef<HTMLDivElement>(null);
  const boxes = () => [...latest.current.lay.values()];
  // An empty part: how to begin. Once something is there, all of it is shown.
  const bare = Object.values(graph.nodes).every(n => n.use === 'in' || n.use === 'out'), begun = useRef({ at: -Infinity, fit: false });
  const begin = (s: Start) => {
    // A part stays when its nodes are removed: the second time it is used again, not refused.
    const has = (e: Edit) => e.do === 'addPart' && own(e.as === 'puck' ? api.project.pucks : api.project.blocks, e.part.id) !== undefined;
    if (api.send(s.edits.filter(e => !has(e)))) begun.current = { at: performance.now(), fit: true };
  };
  useEffect(() => { if (begun.current.fit && !bare) { begun.current.fit = false; whole(); } }, [graph]);
  const { cv, world, cam, zoom, whole, toWorld, pan, drag } = useCamera(key, { all: () => bounds(boxes()), start: () => boxes().reduce<Box | null>((a, b) => (!a || b.x < a.x || (b.x === a.x && b.y < a.y) ? b : a), null), focus: () => boxes().find(b => b.machine) ?? null },
    s => ((s.is === 'nodes' || s.is === 'wire') && s.path === path) || ((s.is === 'state' || s.is === 'arrow') && s.at.graph === path && !s.at.inside?.length));

  const pick = (ids: Id[]) => api.select(ids.length ? { is: 'nodes', path, trail, ids } : null);
  const chosen = () => { const s = api.now.get().sel; return s?.is === 'nodes' && s.path === path ? s.ids.filter(id => lay.has(id)) : []; };
  /** Of these files only the names came along. */
  const foreign = (clip: Clip, says: string[]) => {
    const files = clipFiles(clip, api.pins), tell = (gone: string[]) => { if (gone.length) says.push(`Not in this project yet: ${gone.map(plainName).join(', ')}. Choose a file of yours in the Inspector.`); if (says.length) api.say(says.join(' ')); };
    if (files.length && api.files) void filesThere(api.files).then(l => tell(files.filter(f => !l.has(f)))); else tell(files);
  };
  useEffect(() => {
    handle({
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
        const made = edits.flatMap(e => (e.do === 'addNode' && e.graph === path ? [e.node.at] : [])), c = cam(), v = cv.current!.getBoundingClientRect();
        if (bare || made.some(([x, y]) => { const l = x * c.z + c.x, t = y * c.z + c.y; return l < 0 || t < 0 || l + NODE_W * c.z > v.width || t + (HEAD + 4 * ROW) * c.z > v.height; })) begun.current = { at: performance.now(), fit: true };
        pick(edits.flatMap(e => (e.do === 'addNode' && e.graph === path ? [e.id] : [])));
        api.now.set({ notes: r.notes.length ? { title: `${r.title ?? 'The scene'}: ${r.notes.length === 1 ? 'one thing' : `${r.notes.length} things`} to look at`, lines: r.notes } : null });
        foreign(r.clip, []);
      },
      drop: things => { const r = cv.current!.getBoundingClientRect(), q = toWorld({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }); drop(things, freePlace([...lay.values()], q[0] - NODE_W / 2, q[1] - 40, NODE_W, HEAD + 3 * ROW), null); },
      add: () => { const r = cv.current!.getBoundingClientRect(), at = pointer.current ?? toWorld({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 3 }), c = cam(); openAdd(r.left + at[0] * c.z + c.x, r.top + at[1] * c.z + c.y, at); },
    });
    return () => handle(null);
  });
  // ---- a content from the page Content, or from the computer
  const leaves = useRef(new AbortController());
  useEffect(() => { const c = leaves.current = new AbortController(); return () => c.abort(); }, []);
  const drop = (things: Thing[], at: XY, on: { node: Id; pin?: string | undefined } | null) => { const r = dropThings(api.project, path, things, at, on, api.pins); if ('reason' in r) return api.say(r.reason); if (r.edits.length && !api.send(r.edits)) return; pick(r.ids); if (r.says) api.say(r.says); };
  const aim = (e: React.DragEvent) => { const is = (css: string) => { const x = under(e.clientX, e.clientY, css); return x && world.current!.contains(x) ? x : null; }, r = is('.r.i[data-pin]'), n = is('.n[data-n]'); return n ? { e: r ?? n, node: n.dataset.n!, pin: r?.dataset.pin } : null; };
  const lightDrop = (e: HTMLElement | null) => cv.current?.querySelectorAll('.n, .r.i').forEach(x => x.classList.toggle(x.matches('.n') ? 'drop' : 'land', x === e));
  const dragOver = (e: React.DragEvent) => { if (!hasContent(e.dataTransfer)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; lightDrop(aim(e)?.e ?? null); };
  const dropped = (e: React.DragEvent) => {
    lightDrop(null); if (!hasContent(e.dataTransfer)) return;
    e.preventDefault();
    if (api.readOnly) return void api.send([]);
    const on = aim(e), at = toWorld(e);
    void received(e.dataTransfer, api.files, api.say, { signal: leaves.current.signal, progress: d => { if (d !== null) api.say(`Copying… ${Math.round(d * 100)} %`); } }).then(l => { if (l) drop(l, on ? at : [at[0] - NODE_W / 2, at[1] - HEAD / 2], on); });
  };
  const openAdd = (x: number, y: number, at: XY, held?: Held) => api.readOnly ? void api.send([]) : api.now.set({ adding: { pane, path, trail, x, y, at, zoom: zoom(), ...(held && { waiting: { side: held.side, kind: held.kind, node: held.node, pin: held.pin } }) } });

  // ---- moving nodes: only their own page elements and their wires are touched until the hand lets go
  const paintMoved = (ids: ReadonlySet<Id>, dx: number, dy: number) => {
    const w = world.current!, { lay, graph } = latest.current, at = (id: Id) => { const b = lay.get(id); return b && ids.has(id) ? { ...b, x: b.x + dx, y: b.y + dy } : b; };
    for (const id of ids) { const e = w.querySelector<HTMLElement>(`[data-n="${id}"]`); if (e) e.style.translate = dx || dy ? `${dx}px ${dy}px` : ''; }
    const byId = new Map(graph.wires.filter(x => ids.has(x.from[0]) || ids.has(x.to[0])).map(x => [wireId(x), x]));
    w.querySelectorAll<SVGPathElement>('path[data-wire]').forEach(e => { const x = byId.get(e.dataset.wire!), a = x && end(at(x.from[0]), 'out', x.from[1]), b = x && end(at(x.to[0]), 'in', x.to[1]); if (a && b) e.setAttribute('d', wirePath(a, b)); });
    w.querySelectorAll<SVGPathElement>('path.pw').forEach(e => { const b = at(e.dataset.block!), a = at(e.dataset.auto!); if (b && a && (ids.has(b.id) || ids.has(a.id))) e.setAttribute('d', playPath(b, a, e.dataset.state!)); });
  };
  const paintState = useRef((node: Id, state: Id, dx: number, dy: number) => {
    world.current?.querySelectorAll<SVGPathElement>(`path.pw[data-auto="${node}"][data-state="${state}"]`).forEach(e => { const l = latest.current.lay, b = l.get(e.dataset.block!), a = l.get(node); if (b && a) e.setAttribute('d', playPath(b, a, state, dx, dy)); });
  }).current;
  /** Beside the pointer: what will happen, or why not. */
  const say = (ev: PointerEvent, text: string | null) => { const h = hint.current, r = cv.current?.getBoundingClientRect(); if (!h || !r) return; h.style.display = text ? 'block' : 'none'; if (text) { h.textContent = text; h.style.left = `${Math.min(ev.clientX - r.left + 16, r.width - 260)}px`; h.style.top = `${Math.min(ev.clientY - r.top + 16, r.height - 48)}px`; } };
  /** What letting go here would do: the edits, told before, and told after where something appears that nobody drew. */
  interface Feed { edits: Edit[]; before: string; after?: string }
  /** Into a part as a whole: its first free input that takes it, else a new input. */
  const feed = (from: PinRef, kind: PinKind, to: Id): Feed | { reason: string } => {
    const p = api.project, g = graphAt(p, path)!, node = g.nodes[to]!, name = nodeName(p, node, to), taken = sources(g);
    if (g.wires.some(w => w.to[0] === to && w.from[0] === from[0] && w.from[1] === from[1])) return { reason: `${name} has it already. For another input, let go on its pin` };
    const ins = (pinsOfNode(p, path, to, api.pins)?.in ?? []).filter(pin => mayConnect(p, path, from, [to, pin.name], api.pins).ok), pin = ins.find(pin => (pin.many ? taken.has(pinKey(to, pin.name)) || !pin.optional : !pin.optional && !taken.has(pinKey(to, pin.name))) && !own(node.in, pin.name));
    if (pin) return { edits: [{ do: 'connect', graph: path, from, to: [to, pin.name] }], before: `Goes into ${pinName(pin.name)} of ${name}` };
    const [as, id] = splitUse(node.use), part = partOf(p, node.use);
    if (!part || (as !== 'block' && as !== 'puck')) return { reason: ins.length ? `Let go on the pin of ${name} that is to have it` : `Nothing in "${name}" takes this ${kind}` };
    const made = freePin(part.inputs, pinName(from[1])), edits: Edit[] = [{ do: 'setPins', as, id, inputs: [...part.inputs, { name: made, kind }] }, { do: 'connect', graph: path, from, to: [to, made] }];
    return { edits, before: `${name} will have a new input: ${made}`, after: pinText(p, node.use, 'input', made, { path, node: to }) };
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
      const e = under(ev.clientX, ev.clientY, '.ab'), at = e && (JSON.parse(e.querySelector<HTMLElement>('.abi')!.dataset.at!) as MachinePath);
      if (!e || !at || at.graph !== path || !world.current!.contains(e)) return null;
      const s = under(ev.clientX, ev.clientY, '[data-state]'), state = s && e.contains(s) ? s.dataset.state! : undefined;
      return state !== undefined ? { e: s!, at, state, before: `${own(machineAt(project, at)?.states, state)?.name ?? '?'} will play ${name}` } : { e, at, before: `A new state will play ${name}` };
    }
    const out = box.family === 'content' ? box.rows.find(r => r.side === 'out' && r.pin.kind === 'content') : undefined;
    if (!out) return null;
    const e = pile(ev.clientX, ev.clientY).map(t => t.closest<HTMLElement>('[data-n]')).find(t => t && t.dataset.n !== id), to = e?.dataset.n;
    if (!e || to === undefined || !world.current!.contains(e)) return null;
    const mine = graph.wires.filter(w => w.from[0] === id).map(w => w.to[0]);
    if (mine.includes(to) || graph.wires.some(w => w.to[0] === to && mine.includes(w.from[0]))) return null;
    const f = own(graph.nodes, to)?.use.startsWith('block:') ? feed([id, out.pin.name], 'content', to) : bridge([id, out.pin.name], to);
    return f && !('reason' in f) ? { e, into: to, feed: f, before: f.before } : null;
  };
  const moveNodes = (e: React.PointerEvent, id: Id, onClick: () => void) => {
    const ids = new Set(chosen().includes(id) ? chosen() : [id]), from = toWorld(e);
    // In the canvas's own measure: it stays right when the view moves or zooms under the hand.
    const by = (ev: PointerEvent): XY => { const q = toWorld(ev), b = latest.current.lay.get(id); return b ? [snap(b.x + q[0] - from[0]) - b.x, snap(b.y + q[1] - from[1]) - b.y] : [0, 0]; };
    const light = (t: HTMLElement | null) => { cv.current?.querySelectorAll('.ab, .n').forEach(x => x.classList.toggle('drop', x === t)); world.current?.querySelector(`[data-n="${id}"]`)?.classList.toggle('over-it', !!t); }, off = () => { light(null); if (hint.current) hint.current.style.display = 'none'; };
    drag(e, {
      move: ev => { paintMoved(ids, ...by(ev)); if (ids.size === 1) { const l = landing(ev, id); light(l?.e ?? null); say(ev, l?.before ?? null); } },
      up: (ev, moved) => {
        off();
        if (!moved) return onClick();
        const [dx, dy] = by(ev), on = ids.size === 1 ? landing(ev, id) : null, now = api.project, g = graphAt(now, path);
        paintMoved(ids, 0, 0);
        if (!g) return;
        if (on?.into !== undefined && on.feed) { if (doFeed(on.feed)) pick([on.into]); return; }
        if (on?.at && on.state !== undefined) { if (api.send([{ do: 'changeState', machine: on.at, id: on.state, change: { play: id } }])) api.select({ is: 'state', at: on.at, trail, id: on.state }); return; }
        if (on?.at) { const r = on.e.querySelector('.abi')!.getBoundingClientRect(); return addState(api, on.at, trail, (ev.clientX - r.left) / zoom() - 48, (ev.clientY - r.top) / zoom() - 20, { play: id, name: nodeName(now, g.nodes[id]!, id) }); }
        if (dx || dy) api.send([...ids].filter(i => own(g.nodes, i)).map(i => ({ do: 'moveNode', graph: path, id: i, at: [g.nodes[i]!.at[0] + dx, g.nodes[i]!.at[1] + dy] })));
      },
      cancel: () => { off(); paintMoved(ids, 0, 0); },
    });
  };

  // ---- drawing a wire
  const tried = (edits: Edit[]): Answer => { const r = applyEdits(api.project, edits, api.pins); return r.ok ? { ok: true } : { ok: false, reason: r.reason }; };
  /** Pulled from the free place of In or Out: a new input or output, named after what it was dropped on, and its wire. */
  const newPin = (held: Held, node: Id, pin: string): Edit[] => {
    const p = api.project, [as, id] = splitUse(path) as ['block' | 'puck', Id], part = partOf(p, path)!, kind = lay.get(node)?.rows.find(r => r.side !== held.side && r.pin.name === pin)?.pin.kind ?? 'number', list = held.side === 'out' ? part.inputs : part.outputs;
    const name = held.side === 'in' && kind === 'event' && pin.toLowerCase() === 'finished' && !list.some(x => x.name === 'finished') ? 'finished' : freePin(list, pinName(pin));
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
  const drawWire = (e: At, held: Held, begunBeside = false) => {
    const answer = answers(held), w = world.current!, start = () => { const b = latest.current.lay.get(held.node), row = held.fresh && b?.rows.find(r => r.side === 'new'); return (b && row ? [b.x + (held.side === 'out' ? b.w : 0), b.y + row.y] as XY : end(b, held.side, held.pin)) ?? toWorld(e); };
    const rows = [...w.querySelectorAll<HTMLElement>('[data-side]')], cutEls = held.cut ? [...w.querySelectorAll<SVGPathElement>('path[data-wire]')].filter(p => p.dataset.wire === wireId(held.cut!)) : [];
    const word = held.side === 'out' && held.kind === 'event';
    /** An event dropped on an arrow of an Automata of this graph: the arrow then waits for it. */
    const arrowUnder = (ev: PointerEvent) => { const l = word ? under(ev.clientX, ev.clientY, '[data-lb]') : null, at = l && (JSON.parse(l.closest<HTMLElement>('.abi')!.dataset.at!) as MachinePath); return l && at && at.graph === path && w.contains(l) ? { l, at, id: l.dataset.lb! } : null; };
    const finish = () => { calm(); cv.current?.classList.remove('wiring', 'word'); tmp.current?.setAttribute('d', ''); rows.forEach(r => r.classList.remove('ok', 'land')); open(null, false); w.querySelectorAll('.lb.land').forEach(l => l.classList.remove('land')); w.querySelectorAll('.n.drop').forEach(n => n.classList.remove('drop')); cutEls.forEach(p => { p.style.display = ''; }); if (hint.current) hint.current.style.display = 'none'; };
    /** The node on which the wire rests shows its optional pins, over what is below: nothing moves. Only passing over it opens nothing, or it would hide the node one goes to. */
    const mine = !held.fresh && !!lay.get(held.node)?.rows.some(r => r.hidden && r.side === held.side && r.pin.name === held.pin), open = (id: Id | null, during = true) => w.querySelectorAll<HTMLElement>('.n:has(> .more)').forEach(n => n.classList.toggle('open', n.dataset.n === id || (during && mine && n.dataset.n === held.node))), near = (q: XY): Id | null => {
      const at = (b: NodeBox, by: number, more: number) => q[0] >= b.x - by && q[0] <= b.x + b.w + by && q[1] >= b.y - by && q[1] <= b.y + b.h + by + more, l = [...latest.current.lay.values()].filter(b => b.id !== held.node && b.rows.some(r => r.hidden && answer(r.side, b.id, r.pin.name).ok)), was = w.querySelector<HTMLElement>('.n.open')?.dataset.n;
      return (l.find(b => b.id === was && at(b, 20, b.rows.filter(r => r.hidden).length * ROW)) ?? l.find(b => at(b, 0, 0)))?.id ?? null;
    };
    let rest: { id: Id; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null = null;
    const calm = () => { if (rest) clearTimeout(rest.timer); rest = null; }, look = (ev: PointerEvent, q: XY) => {
      const id = near(q), now = w.querySelector<HTMLElement>('.n.open')?.dataset.n;
      if (id === null || id === now) { calm(); open(id); return; }
      open(null);
      if (rest?.id === id && Math.hypot(ev.clientX - rest.x, ev.clientY - rest.y) < 5) return;
      calm(); rest = { id, x: ev.clientX, y: ev.clientY, timer: setTimeout(() => { rest = null; open(id); }, REST) };
    };
    let begun = false;
    const begin = () => {
      begun = true;
      cv.current!.classList.add('wiring'); if (word) cv.current!.classList.add('word');
      cutEls.forEach(p => { p.style.display = 'none'; });
      for (const r of rows) r.classList.toggle('ok', answer(r.dataset.side!, r.dataset.node!, r.dataset.pin!).ok);
    };
    const film = held.side === 'out' && held.kind === 'content' && !held.fresh, me: PinRef = [held.node, held.pin];
    /** A new wire let go on a part, not on one of its pins: it finds its own way in. One that was pulled off is to be removed. */
    const whole = (ev: PointerEvent): HTMLElement | null => { const n = held.side === 'out' && !held.fresh && !held.cut && !rowUnder(ev.clientX, ev.clientY) ? under(ev.clientX, ev.clientY, '[data-n]') : null; return n && w.contains(n) && n.dataset.n !== held.node && !latest.current.lay.get(n.dataset.n!)?.machine ? n : null; };
    drag(e, {
      move: ev => {
        if (!begun) begin();
        const q = toWorld(ev);
        look(ev, q);
        const r = rowUnder(ev.clientX, ev.clientY), a = r && w.contains(r.e) ? answer(r.side, r.node, r.pin) : null, arrow = arrowUnder(ev);
        rows.forEach(x => x.classList.toggle('land', !!a?.ok && x === r!.e));
        w.querySelectorAll('.lb').forEach(l => l.classList.toggle('land', l === arrow?.l));
        const into = whole(ev), way = r && w.contains(r.e) ? (film && a && !a.ok && r.side === 'in' ? bridge(me, r.node, r.pin) : null) : into && ((film && bridge(me, into.dataset.n!)) || feed(me, held.kind, into.dataset.n!));
        w.querySelectorAll('.n').forEach(n => n.classList.toggle('drop', n === into && !!way && !('reason' in way)));
        const t = a?.ok ? end(lay.get(r!.node), r!.side === 'out' || (r!.side === 'new' && held.side === 'in') ? 'out' : 'in', r!.pin) ?? q : q, to: XY = a?.ok && r!.side === 'new' ? q : t;
        tmp.current!.setAttribute('d', held.side === 'out' ? wirePath(start(), to) : wirePath(to, start()));
        tmp.current!.setAttribute('class', `w lit ${shapeOf(held.kind)}`);
        say(ev, way ? ('reason' in way ? way.reason : way.before) : a && !a.ok && !(r!.node === held.node && r!.pin === held.pin) ? why(held, r!, a) : held.cut && !a && !arrow ? 'Let go: the wire is removed' : begunBeside && !a && !arrow ? 'Click a pin, or an empty place for a new node' : null);
      },
      up: (ev, moved) => {
        const r = rowUnder(ev.clientX, ev.clientY), arrow = arrowUnder(ev), at = toWorld(ev), into = whole(ev), project = api.project, graph = graphAt(project, path);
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
        if (r && w.contains(r.e)) {
          const a = answer(r.side, r.node, r.pin);
          const between = film && !a.ok && r.side === 'in' ? bridge(me, r.node, r.pin) : null;
          if (between) { doFeed(between, off); return; }
          if (!a.ok) { if (r.node !== held.node || r.pin !== held.pin) api.say(why(held, r, a)); return; }
          if (held.fresh) { const edits = newPin(held, r.node, r.pin); if (api.send(edits)) told(edits); return; }
          if (r.side === 'new') {
            const [as, id] = path.split(':') as ['block' | 'puck', Id], part = as === 'block' ? project.blocks[id]! : project.pucks[id]!;
            if (held.side === 'out') { const name = held.pin.toLowerCase() === 'finished' && held.kind === 'event' && !part.outputs.some(p => p.name === 'finished') ? 'finished' : freePin(part.outputs, pinName(held.pin)); const edits: Edit[] = [...off, { do: 'setPins', as, id, outputs: [...part.outputs, { name, kind: held.kind }] }, { do: 'connect', graph: path, from: me, to: [r.node, name] }]; if (api.send(edits)) told(edits); }
            else { const name = freePin(part.inputs, pinName(held.pin)); const edits: Edit[] = [{ do: 'setPins', as, id, inputs: [...part.inputs, { name, kind: held.kind }] }, { do: 'connect', graph: path, from: [r.node, name], to: me }]; if (api.send(edits)) told(edits); }
            return;
          }
          const from: PinRef = held.side === 'out' ? me : [r.node, r.pin], to: PinRef = held.side === 'out' ? [r.node, r.pin] : me;
          if (held.cut && wireId(held.cut) === wireId({ from, to })) return;
          api.send([...off, { do: 'connect', graph: path, from, to }]);
          return;
        }
        if (into) { if (doFeed((film && bridge(me, into.dataset.n!)) || feed(me, held.kind, into.dataset.n!))) pick([into.dataset.n!]); return; }
        if (held.fresh) return api.say('Let it go on a pin');
        if (held.cut) { api.send(off); return; }
        const over = under(ev.clientX, ev.clientY, '[data-n]');
        if (!over) openAdd(ev.clientX, ev.clientY, at, held); else if (over.dataset.n !== held.node) api.say('Let it go on a pin');
      },
      cancel: finish,
    }, begunBeside);
  };
  // Begun in the inspector: from there on it is a wire like any other.
  const waits = useStore(api.now, n => n.begun);
  useEffect(() => {
    if (!waits || waits.path !== path || api.view.get().active !== pane) return;
    api.now.set({ begun: null });
    const row = lay.get(waits.node)?.rows.find(r => r.side === waits.side && r.pin.name === waits.pin);
    if (row) drawWire({ clientX: waits.x, clientY: waits.y, pointerId: 1 }, { side: waits.side, node: waits.node, pin: waits.pin, kind: row.pin.kind }, true);
  }, [waits]);

  const down = (e: React.PointerEvent) => {
    if (e.button === 1 || e.button === 2) { e.preventDefault(); return pan(e); }
    if (e.button) return;
    const t = e.target as Element, start = t.closest<HTMLElement>('[data-start]');
    // A drag that begins on one of these moves the view, as beside it.
    if (start) return pan(e, () => begin(api.starts[Number(start.dataset.start)]!));
    if (t.closest('button,input,select,textarea,.num')) { const n = t.closest<HTMLElement>('[data-n]'); if (n && t.closest('.num') && !chosen().includes(n.dataset.n!)) pick([n.dataset.n!]); return; }
    const s = t.closest('[data-s]') && t.closest<HTMLElement>('[data-side]'), n = t.closest<HTMLElement>('[data-n]'), wire = t.closest<SVGElement>('[data-wire]');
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
    const t = e.target as Element;
    // The second click of a double one on a start: what was under the hand is gone.
    if (performance.now() - begun.current.at < 600) return;
    if (t.closest('button,input,select,textarea,.num,[data-s],[data-state],.note')) return;
    const ab = t.closest('.ab'), n = t.closest<HTMLElement>('[data-n]');
    if (ab) {
      const inner = ab.querySelector<HTMLElement>('.abi')!, r = inner.getBoundingClientRect(), at = JSON.parse(inner.dataset.at!) as MachinePath;
      return addState(api, at, trail, (e.clientX - r.left) / zoom() - 44, (e.clientY - r.top) / zoom() - 20);
    }
    if (n) { const b = lay.get(n.dataset.n!); const maps = b && mappedBy(api.project, api.outputs, b.node); if (b && b.node.use === TIMELINE) openLine(api, { path, node: b.id, trail }); else if (maps) openMapping(api, maps); else if (b && hasCode(b.node.use) && !t.closest('.look')) openCode(api, { path, node: b.id, trail }); else if (b?.look) openLook(api, { path, node: b.id, trail }); else if (b?.enter) api.go(b.machine ? { at: 'graph', trail, machine: { node: b.id, inside: [] } } : { at: 'graph', trail: [...trail, b.id] }); return; }
    if (!t.closest('[data-wire]')) openAdd(e.clientX, e.clientY, toWorld(e));
  };
  const hover = (e: React.PointerEvent) => {
    pointer.current = toWorld(e);
    if (e.buttons || busy()) return;
    const id = (e.target as Element).closest<SVGElement>('[data-hover]')?.dataset.hover ?? null, was = api.now.get().wire;
    if ((was?.id ?? null) !== id || (id && was?.path !== path)) api.now.set({ wire: id === null ? null : { path, id } });
  };
  return <div ref={cv} className="cv" onDragOver={dragOver} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Element | null)) lightDrop(null); }} onDrop={dropped} onContextMenu={e => e.preventDefault()} onPointerDown={down} onDoubleClick={twice} onPointerMove={hover} onPointerLeave={() => { pointer.current = null; api.now.set({ wire: null }); }}>
    {bare && <div className="empty">{path === 'root' && api.starts.length > 0 && !api.readOnly ? <><p>Nothing here yet. Start with:</p>{api.starts.map((s, i) => <button key={i} className="bt" data-start={i} onClick={e => { if (!e.detail) begin(s); }}>{s.name}</button>)}<p>{blocks ? 'or drag a block here from the Library' : 'or double-click to add a node'}</p></> : <p>{blocks && path === 'root' && !api.readOnly ? 'Drag a block here from the Library, or double-click to add a node' : 'Double-click to add a node'}</p>}</div>}
    <div ref={world} className="world">
      <Wires graph={graph} lay={lay} path={path} trail={trail} signs={signs} />
      {[...lay.values()].map(b => <NodeView key={b.id} box={b} path={path} trail={trail} sign={signs.node(path, b.id)} proposed={!!signs.proposed?.node(path, b.id)} drag={drag} {...(b.machine && { project, signs, onMoving: paintState })} />)}
      <svg className="over" aria-hidden><PlayLines graph={graph} lay={lay} path={path} trail={trail} /><path ref={tmp} className="w lit" /></svg>
      <div ref={box} className="frame" />
    </div>
    <div ref={hint} className="hint" />
  </div>;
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
