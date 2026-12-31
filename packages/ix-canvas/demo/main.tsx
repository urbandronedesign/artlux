// The canvas on a real project that really runs, with two pucks one can move by hand. Nothing is saved.
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '../../../src/renderer/styles/tokens.css';
import '../src/canvas.css';
import '@artlux/ix-content/content.css';
import '@artlux/ix-code/code.css';
import './demo.css';
import { memo, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { libraryPins, PUCKS, pucksOf } from '@artlux/ix-contracts';
import type { Edit, Hand, Picture, PlayOut, Problem, Project, PuckId } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, checkProject, createHistory, did, redo, undo } from '@artlux/ix-project';
import type { History } from '@artlux/ix-project';
import { changeProject, playFrame, startPlay, TEST_TABLE, testFeet } from '@artlux/ix-play';
import type { Play } from '@artlux/ix-play';
import { createFeed, createSim } from '@artlux/ix-puck';
import { Canvas, createLive, isShown, ShowAlone } from '../src/index.ts';
import type { Mark, OutputsSide, ScreenPlace } from '../src/index.ts';
import { framed } from './frames.ts';
import { cabled } from './cables.ts';
import { filesOf, helpOf, wall } from './help.ts';
import { demoLibrary } from './library.ts';
import { CODER, drawing, looksOf } from './looks.ts';
import { useShow } from './show.ts';
import { contentOfFiles, FEEDS, films, withReel } from './reel.ts';

/** `?nodes=300`: many nodes that all move, to measure. */
function crowd(n: number): Project {
  const p = autumn(), root: Project['root'] = { nodes: {}, wires: [] }, across = 15;
  for (let i = 0; i < n; i++) {
    const kind = i % 3, id = `n${i}`, at: [number, number] = [(i % across) * 216, Math.floor(i / across) * 120];
    root.nodes[id] = kind === 0 ? { use: 'artlux/lfo@1', at, in: { Speed: { value: 0.2 + (i % 7) / 10 } } } : kind === 1 ? { use: 'artlux/multiply@1', at, in: { B: { value: 1.5 } } } : { use: 'artlux/damper@1', at };
    if (kind) root.wires.push({ from: [`n${i - 1}`, kind === 1 ? 'Wave' : 'Result'], to: [id, kind === 1 ? 'A' : 'Input'] });
  }
  return { ...p, name: `${n} nodes`, root };
}

type Pucks = Record<PuckId, { on: boolean; x: number; y: number }>;
const params = new URLSearchParams(location.search), many = Number(params.get('nodes')), live = createLive();
interface Sim { play: Play; out: PlayOut; hands: Hand[]; pucks: Pucks; from: number }
/** `?empty`: what one sees with a new project. */
const bare = (): Project => { const p = autumn(); return { ...p, name: 'Empty', channels: {}, pucks: {}, blocks: {}, root: { nodes: {}, wires: [] } }; };
const add = (id: string, use: string, x: number, more: object = {}): Edit => ({ do: 'addNode', graph: 'root', id, node: { use, at: [x, 0], ...more } });
/** With `?empty`; `?empty=plain` is a host that offers none. */
const STARTS: { name: string; edits: Edit[] }[] = [
  { name: 'A film on the wall', edits: [add('film', 'artlux/video-file@1', 0), add('timeline', 'artlux/timeline@1', 216), add('wall', 'artlux/screen@1', 432, { name: 'Wall', set: { Output: 'wall' } }), { do: 'connect', graph: 'root', from: ['film', 'Film'], to: ['timeline', 'Film 1'] }, { do: 'connect', graph: 'root', from: ['timeline', 'Picture'], to: ['wall', 'Picture'] }] },
  { name: 'An empty block', edits: [{ do: 'addPart', as: 'block', part: { format: 1, id: 'one', name: 'One', inputs: [], outputs: [], graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [432, 0] } }, wires: [] } } }, add('one', 'block:one', 0)] },
];
/** A room with two projectors, people and no table: `?room`. `?room=touch`: and fingers heard on the left one. */
const room = (touch = false): Project => { const r = applyEdits({ format: 1, name: 'Room', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { left: { kind: 'screen', name: 'Left', width: 1920, height: 1080 }, right: { kind: 'screen', name: 'Right', width: 1920, height: 1080 } } } }, [add('who', 'artlux/people@1', 0), add('spots', 'artlux/circle@1', 300), add('sheet', 'artlux/renderer-2d@1', 600), ...['left', 'right'].map((o, i) => add(o, 'artlux/screen@1', 900, { at: [900, i * 300], set: { Output: o } })), { do: 'connect', graph: 'root', from: ['who', 'Points'], to: ['spots', 'At'] }, { do: 'connect', graph: 'root', from: ['spots', 'Layer'], to: ['sheet', 'Layers'] }, ...['left', 'right'].map((o): Edit => ({ do: 'connect', graph: 'root', from: ['sheet', 'Picture'], to: [o, 'Picture'] })), ...(touch ? [add('hands', 'artlux/touches@1', 0, { set: { Where: 'left' } })] : [])], libraryPins); if (!r.ok) throw new Error(r.reason); return r.project; };
/** With a Touches in a block and an Idle, for the page Controls: `?controls`. */
const listening = (p: Project): Project => ({ ...p, root: { ...p.root, nodes: { ...p.root.nodes, nobody: { use: 'artlux/idle@1', at: [0, 760], set: { Seconds: 20 } } } }, blocks: { ...p.blocks, stones: { ...p.blocks.stones!, graph: { ...p.blocks.stones!.graph, nodes: { ...p.blocks.stones!.graph.nodes, fingers: { use: 'artlux/touches@1', at: [0, 560] } } } } } });
const first = params.has('cables') ? cabled(autumn(), params.get('cables')!, params.has('plain-pins')) : params.has('frames') ? framed(autumn(), params.get('frames')!) : many ? crowd(many) : params.has('empty') ? bare() : params.has('line') ? withReel(autumn(), params.get('line')!)  : params.has('draw') ? drawing(autumn(), params.get('draw')!) : params.has('room') ? room(params.get('room') === 'touch') : params.has('controls') ? listening(autumn()) : autumn(), begun = startPlay(first, 0, { table: TEST_TABLE, clock: wall() });
const sim: Sim = { ...begun, hands: [], from: performance.now(), pucks: { 1: { on: !many, x: 830, y: 420 }, 2: { on: false, x: 1330, y: 380 }, 3: { on: false, x: 830, y: 700 } } };
/** The simulated table of the app. Its hands and those of the small table at the right are one visitor. */
const feed = createFeed(), table = createSim({ feed, table: { w: 1660, h: 930 }, pucks: pucksOf(first), objects: first.room.objects });
const watchers = new Set<() => void>();
let running: readonly Problem[] = [];
function image() {
  const t = performance.now() - sim.from, hands = sim.hands, frames = [...table.frames()], there = frames.at(-1)?.touch ?? [];
  sim.hands = [];
  for (const f of frames) hands.push(...(f.hands ?? []).map(h => ({ ...h, t })));
  for (const p of PUCKS) if (table.pucks[p].on) sim.pucks[p].on = false;
  const r = playFrame(sim.play, { t, hands, touch: PUCKS.flatMap(p => (sim.pucks[p].on ? testFeet(p, sim.pucks[p].x, sim.pucks[p].y) : [])).concat(there), clock: wall(), ...(frames.at(-1)?.people && { people: frames.at(-1)!.people! }), ...(frames.at(-1)?.screens && { screens: frames.at(-1)!.screens! }) });
  sim.play = r.play; sim.out = r.out;
  feed.push(r.out);
  live.push({ room: r.out.room, visit: r.play.visit, values: r.out.values, log: r.out.log, fired: r.out.fired });
  if (JSON.stringify(r.out.problems) !== JSON.stringify(running)) running = r.out.problems;
  for (const w of watchers) w();
  requestAnimationFrame(image);
}

/** `?look`: a proposal, only to look at. */
const MARKS: Mark[] = [{ node: 'switch' }, { node: 'logic', state: 'rest' }, { node: 'logic', arrow: autumn().root.nodes.logic!.machine!.arrows[0]!.id }, { wire: { from: ['switch', 'Left'], to: ['wall', 'Picture'] } }, { output: 'wall' }, { channel: 'hour' }];
/** The room of this demo: two monitors and the one of the table. What is asked of it is written down in `window.demo.asked`. */
const DISPLAYS: OutputsSide['displays'] = [{ id: 'd1', name: 'Dell', width: 2560, height: 1440, app: true }, { id: 'd2', name: 'Epson', width: 1920, height: 1200 }, { id: 'd3', name: 'Touch table', width: 1920, height: 1080, table: true }];
const asked: unknown[][] = [];
/** `?pictures`: every film looks like this. `?pictures=0.5625`: and has this shape. */
const SHAPE = Number(params.get('pictures')) || 16 / 9, FILM = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(90 * SHAPE)}" height="90" viewBox="0 0 160 90" preserveAspectRatio="none"><linearGradient id="g"><stop stop-color="#f00"/><stop offset=".5" stop-color="#0c4"/><stop offset="1" stop-color="#03f"/></linearGradient><rect width="160" height="90" fill="url(#g)"/><rect width="160" height="18" fill="#fff"/></svg>`)}`;
/** `?moving`: a picture that moves on every screen, and lights that move, drawn as the app draws them. */
const Moving = memo(function Moving({ id }: { id: string }) {
  const pic = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const e = pic.current!, c = e.getContext('2d')!;
    let on = true;
    const f = () => {
      if (!on) return;
      requestAnimationFrame(f);
      const w = e.clientWidth, h = e.clientHeight, t = performance.now() / 1000, bytes = sim.out.room.strips[id];
      if (!w || !h) return;
      drawn[id] = (drawn[id] ?? 0) + 1;
      if (e.width !== w || e.height !== h) { e.width = w; e.height = h; }
      if (bytes) { const n = bytes.length / 3; for (let i = 0; i < n; i++) { c.fillStyle = `hsl(${(i / n) * 200 + t * 60} 80% 50%)`; const x = Math.round((i / n) * w); c.fillRect(x, 0, Math.round(((i + 1) / n) * w) - x, h); } return; }
      const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, `hsl(${t * 20 + id.length * 90} 60% 18%)`); g.addColorStop(1, `hsl(${t * 20 + id.length * 90 + 80} 70% 45%)`); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgb(255 255 255 / 0.8)'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(w * (0.5 + 0.42 * Math.sin(t * 0.7 + i)), h * (0.5 + 0.36 * Math.cos(t * 0.9 + i * 1.7)), h * 0.045, 0, 7); c.fill(); }
    };
    f();
    return () => { on = false; };
  }, [id]);
  return <canvas ref={pic} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />;
});
const drawn: Record<string, number> = {};
const preview = (id: string) => <Moving id={id} />;
/** `?reads`: what a strip reads, as a picture of the app. */
const Read = memo(function Read({ onWide }: { onWide: (wide: number) => void }) { const tell = useRef(onWide); tell.current = onWide; useEffect(() => tell.current(SHAPE), []); return <img src={FILM} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />; });
const reads = (_: string, onWide: (wide: number) => void) => <Read onWide={onWide} />;
/** `?damaged`: what was kept on this PC is no good any more. */
const DAMAGED = { desk: { page: { at: { wall: null, side: { x: 'a', y: 0, w: 1 } }, up: 5, small: { a: 1 }, big: [] }, dock: 'no' } } as never;
function useOutputs(project: Project): OutputsSide {
  const [displays, setDisplays] = useState(DISPLAYS), [places, setPlaces] = useState<OutputsSide['places']>({}), [live, setLive] = useState(false), [dark, setDark] = useState(false), [trouble, setTrouble] = useState<OutputsSide['states']>({});
  return useMemo(() => {
    const note = (...a: unknown[]) => { asked.push(a); }, place = (id: string, p: ScreenPlace) => { note('place', id, p); setPlaces(o => ({ ...o, [id]: p.open && p.as === 'window' ? { ...p, width: p.width ?? 960, height: p.height ?? 540 } : p })); };
    const strips = Object.fromEntries(Object.entries(project.room.outputs).flatMap(([id, o]) => (live && o.kind === 'strip' && o.host ? [[id, { state: 'sending' as const }]] : [])));
    const side: OutputsSide = { displays, places, place, front: id => note('front', id), live, setLive: on => { note('live', on); setLive(on); }, dark, setDark: on => { note('dark', on); setDark(on); }, identify: id => note('identify', id), light: (id, rgb) => note('light', id, rgb), states: { ...strips, ...trouble }, ...(params.has('pictures') && { picture: () => FILM }), ...(params.has('moving') && { preview }), ...(params.has('reads') && { reads }), ...(params.has('map') && { map: (id: string) => <p>map of {id}</p> }) };
    Object.assign(window, { room: { side, asked, drawn, shown: (id: string) => isShown(side, id), setPlaces, setDisplays, setTrouble } });
    return side;
  }, [project.room.outputs, displays, places, live, dark, trouble]);
}

const pictureOf = (p: Picture): string => (p.kind === 'film' ? `${p.file.split('/').pop()} ${(p.time / 1000).toFixed(1)} s` : p.kind);
/** A small table and the screens beside it: the hands of a visitor. */
const Room = memo(function Room() {
  const [, tick] = useReducer((n: number) => n + 1, 0), box = useRef<HTMLDivElement>(null);
  useEffect(() => { let n = 0; const f = () => { if (++n % 6 === 0) tick(); }; watchers.add(f); return () => { watchers.delete(f); }; }, []);
  const { out, play } = sim, project = play.project, strip = Object.values(out.room.strips)[0], colour = strip ? `rgb(${strip.slice(0, 3).join(' ')})` : undefined;
  const grab = (p: PuckId) => (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
    let moved = false;
    const move = (ev: PointerEvent) => { if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return; moved = true; Object.assign(sim.pucks[p], { on: true, x: Math.min(1600, Math.max(60, ((ev.clientX - r.left) / r.width) * 1660)), y: Math.min(870, Math.max(60, ((ev.clientY - r.top) / r.height) * 930)) }); };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); if (!moved) sim.pucks[p].on = !sim.pucks[p].on; };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  };
  const ui = Object.values(play.visit.runs).filter(r => r.puck !== undefined).map(r => {
    const g = project.pucks[r.part.slice(5)]?.graph, pageNode = Object.keys(g?.nodes ?? {}).find(id => g!.nodes[id]!.use === 'artlux/puck-page@1'), shown = pageNode && out.values[`${r.id}/${pageNode}`]?.['Puck UI'], page = shown && typeof shown === 'object' && 'page' in shown ? shown.page : '';
    return { r, buttons: Object.entries(g?.nodes ?? {}).filter(([, n]) => n.use === 'artlux/button@1' && n.set?.['On Page'] === page) };
  });
  return <div className="sim"><span className="screens">{Object.entries(out.room.screens).map(([id, layers]) => <div key={id}>{project.room.outputs[id]?.name}<b>{layers.length ? pictureOf(layers.at(-1)!.picture) : 'black'}</b></div>)}</span>
    <div className="strip" style={{ background: colour }} />
    <div ref={box} className="table">{pucksOf(project).map(p => <div key={p} className={`puck ${sim.pucks[p].on ? '' : 'off'}`} style={{ left: `${(sim.pucks[p].x / 1660) * 100}%`, top: `${(sim.pucks[p].y / 930) * 100}%` }} title="Drag it. Click: put it down, or lift it." onPointerDown={grab(p)}>{p}</div>)}
      {ui.map(({ r, buttons }) => <div key={r.id} className="ui" style={{ left: `${(sim.pucks[r.puck!].x / 1660) * 100}%`, top: `${(sim.pucks[r.puck!].y / 930) * 100}%` }}>{buttons.map(([id, n]) => <button key={id} className="go" style={{ margin: 0 }} onClick={() => sim.hands.push({ t: performance.now() - sim.from, kind: 'press', run: r.id, node: id, pin: 'Pressed' })}>{n.name}</button>)}</div>)}</div></div>;
});

/** `?blind`: an app that gives no pictures. */
const LOOKS = params.has('blind') ? undefined : looksOf(() => sim.out, () => sim.play.project);
const PUCK = { feed, sim: table }, HELP_SIDE = helpOf(params), FILES = params.has('line') || params.has('blocks') ? films(filesOf(['assets/hill.png', 'assets/mill.glb', 'assets/fonts/Playful.ttf', 'assets/sea.mp4', 'assets/waves.mp4'], true) as ReturnType<typeof filesOf>) : params.has('files') ? filesOf(['assets/hill.png', 'assets/sea.mp4', 'assets/waves.mp4'], params.has('bring')) : undefined;
const BLOCKS = params.has('blocks') ? demoLibrary(params) : undefined, CONTENT = FILES && (params.has('line') || BLOCKS) ? contentOfFiles(FILES, false) : undefined;
function App() {
  const [h, setH] = useState<History>(() => createHistory(first)), now = useRef(h), [run, setRun] = useState<readonly Problem[]>([]), [fault, setFault] = useState<readonly Problem[]>([]);
  now.current = h;
  const outputs = useOutputs(h.now), show = useShow(params);
  const put = (next: History) => { now.current = next; setH(next); };
  useEffect(() => { sim.play = changeProject(sim.play, h.now); table.setPucks(pucksOf(h.now)); table.setObjects(h.now.room.objects); }, [h.now]);
  useEffect(() => { let seen = running; const f = () => { if (running !== seen) setRun(seen = running); }; watchers.add(f); return () => { watchers.delete(f); }; }, []);
  const checked = useMemo(() => checkProject(h.now, libraryPins), [h.now]), problems = useMemo(() => [...checked, ...fault, ...run.filter(r => !checked.some(c => c.text === r.text))], [checked, run, fault]);
  /** Somebody else changes the project meanwhile. */
  const edit = (edits: Edit[]) => { const r = applyEdits(now.current.now, edits, libraryPins); if (r.ok) put(did(now.current, r.project)); return r.ok || r.reason; };
  Object.assign(window, { demo: { project: h.now, history: h, sim, table, problems, edit, looks: LOOKS, /** As if a code had failed while it runs. */ fault: setFault } });
  return <Canvas project={h.now} live={live} problems={problems} side={many ? null : <Room />} {...(!params.has('plain') && { outputs })} puck={PUCK} {...(BLOCKS && { blocks: BLOCKS })} {...(LOOKS && { looks: LOOKS })} {...(LOOKS && { coder: CODER })} {...(FILES && { files: FILES })} {...(params.has('line') && { feeds: FEEDS })} {...(CONTENT && { content: CONTENT })} {...(show && { show })} {...(!params.has('plain') && { help: HELP_SIDE })} {...(params.has('damaged') && { view: DAMAGED })} {...(params.has('look') && { readOnly: true, marks: MARKS })} {...(params.get('empty') !== 'plain' && { starts: STARTS })}
    history={{ canUndo: h.past.length > 0, canRedo: h.future.length > 0, undo: () => put(undo(now.current)), redo: () => put(redo(now.current)) }}
    onTry={p => { sim.play = changeProject(sim.play, p ?? now.current.now); }}
    onHand={hand => { sim.hands.push({ ...hand, t: performance.now() - sim.from } as Hand); }}
    onEdit={(edits, merge) => { const r = applyEdits(now.current.now, edits, libraryPins); if (!r.ok) return { reason: r.reason }; put(did(now.current, r.project, merge)); }} />;
}
const Alone = () => <ShowAlone show={useShow(params)!} />;
createRoot(document.getElementById('root')!).render(params.get('show') === 'alone' ? <Alone /> : <App />);
requestAnimationFrame(image);
