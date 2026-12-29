// A small app for studio.cjs: it plays the root of a project with the real graph, and holds the page that draws in a frame from another address.
import { STARTERS } from '@artlux/ix-contracts';
import type { GraphNode, Order, PlayOut, Project, Space, TableEvent, Value } from '@artlux/ix-contracts';
import { evaluateFrame, isLane, registry, startFrame } from '@artlux/ix-graph';
import { createStudioLink, HELLO, PORT } from '../../src/studio-page/link.ts';
import type { FromStudio, Look, SceneProblem } from '../../src/studio-page/link.ts';
import { createTableLink, HELLO as TABLE_HELLO, PORT as TABLE_PORT } from '../../src/table-page/link.ts';

type Drawn = Extract<FromStudio, { kind: 'drawn' }>;
const q = new URLSearchParams(location.search), page = q.get('page')!, frame = document.createElement('iframe');
const code = (space: Space, more: Record<string, Value> = {}, own?: { code: string; pins?: unknown }): GraphNode => ({ use: 'artlux/three@1', at: [0, 0], set: { Space: space, Code: own?.code ?? STARTERS[space].code, Pins: own ? JSON.stringify({ inputs: [], outputs: [], events: [], ...own.pins as object }) : STARTERS[space].pins, Width: 640, Height: 360, ...more } });
const app = {
  now: null as Project | null, values: {} as PlayOut['values'], problems: [] as SceneProblem[], drawn: null as Drawn | null, measure: null as Drawn['measure'] | null, images: 0, played: 0, frames: 0, hands: [] as unknown[], dead: 0, hellos: 0, /** As the app that plays live. */ fit: undefined as true | undefined, eyes: {} as Record<string, number>, on: {} as Record<string, Value>, t: 0, run: true, gaps: [] as number[], live: 0, table: false, fingers: [] as TableEvent[], onTable: null as null | { ready: boolean; waiting: string[] }, tableSays: [] as SceneProblem[], taken: [] as unknown[],
  code, node: (use: string, set: Record<string, Value> = {}, ins: Record<string, Value> = {}): GraphNode => ({ use: `artlux/${use}@1`, at: [0, 0], set, in: Object.fromEntries(Object.entries(ins).map(([k, value]) => [k, { value }])) }),
  open(nodes: Record<string, GraphNode>, wires: string[] = []) {
    const at = (s: string): [string, string] => { const i = s.indexOf('.'); return [s.slice(0, i), s.slice(i + 1)]; };
    app.now = { format: 1, name: 'T', root: { nodes, wires: wires.map(w => { const [a, b] = w.split(' > '); return { from: at(a!), to: at(b!) }; }) }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } } as Project;
  },
  fresh() { state = startFrame(); app.problems = []; app.drawn = null; app.eyes = {}; app.on = {}; app.hands = []; orders.length = 0; app.link.start({ strict: true }); },
  edit(f: (nodes: Record<string, GraphNode>) => void) { const p = structuredClone(app.now!); f(p.root.nodes); app.now = p; },
  setTo(node: string, name: string, v: Value) { app.edit(n => { n[node] = { ...n[node]!, set: { ...n[node]!.set, [name]: v } }; }); },
  look: (node: string, w = 320): Look => app.link.look(0, node, w),
  /** What stands in the middle of the preview, or at a share of it. */
  pixel(l: Look, x = 0.5, y = 0.5): number[] | null { if (!l.image) return null; const c = new OffscreenCanvas(1, 1).getContext('2d')!; c.drawImage(l.image, l.x + Math.floor(l.w * x), l.y + Math.floor(l.h * y), 1, 1, 0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; },
  async png(l: Look): Promise<string> { const c = document.createElement('canvas'); c.width = l.w; c.height = l.h; const g = c.getContext('2d')!; g.fillStyle = '#305030'; g.fillRect(0, 0, l.w, l.h); g.drawImage(l.image!, l.x, l.y, l.w, l.h, 0, 0, l.w, l.h); return c.toDataURL('image/png'); },
  wait: (f: () => unknown, ms = 15000) => new Promise<unknown>((yes, no) => { const t = performance.now(), look = () => { let v: unknown; try { v = f(); } catch { v = false; } if (v) yes(v); else if (performance.now() - t > ms) no(new Error(`not after ${ms} ms: ${f} eyes ${Object.keys(app.eyes).filter(k => !app.look(k).image).map(k => `${k}: ${app.look(k).why}`)} ${JSON.stringify(app.problems)} ${JSON.stringify(app.drawn)}`)); else setTimeout(look, 10); }; look(); }),
  link: null as unknown as ReturnType<typeof createStudioLink>, load,
};
(window as unknown as { app: typeof app }).app = app;
let state = startFrame(), lastDrawn = 0, late = 0;
/** A press in a run of a ForEach goes there by itself, as in ix-play. */
const pressed: NonNullable<Parameters<typeof evaluateFrame>[4]['pressed']> = [], put = (x: Order) => { if (x.kind === 'event' && isLane(x.run)) pressed.push({ run: x.run, node: x.node, pin: x.pin, t: x.t }); else orders.push(x); };
const orders: Order[] = [], feed = new OffscreenCanvas(160, 90), pen = feed.getContext('2d')!;
app.link = createStudioLink({
  get fit() { return app.fit; },
  files: { list: async folder => { const at = folder.split('/').slice(1).map(x => `${x}/`).join(''); return (await (await fetch('/files/assets/')).json() as string[]).filter(n => n.startsWith(at)).map(n => n.slice(at.length)); },
    read: async file => { const r = await fetch(`/files/${file}`); if (!r.ok) throw new Error(`"${file}" is not there.`); return new Uint8Array(await r.arrayBuffer()); } },
  hands: h => { app.hands.push(...h); for (const x of h) put(x.kind === 'press' ? { t: app.t, kind: 'event', run: x.run, node: x.node, pin: x.pin } : { ...x, t: app.t } as Order); },
  problems: p => { app.problems = p; }, table: () => app.table,
  live: (_, source) => { pen.fillStyle = source; pen.fillRect(0, 0, 160, 90); return { image: feed, why: null, n: app.live }; },
  drawn: d => { const t = performance.now(); if (lastDrawn) app.gaps.push(t - lastDrawn); lastDrawn = t; app.images++; app.drawn = d; if (d.measure) app.measure = d.measure; },
  dead: () => { app.dead++; end(); },
});
// The page of the table, beside it, with the same graph.
const files = { list: async () => (await (await fetch('/files/assets/')).json()) as string[], read: async (file: string) => new Uint8Array(await (await fetch(`/files/${file}`)).arrayBuffer()) };
const table = createTableLink({ files, hands: h => { app.hands.push(...h); for (const x of h) if (x.kind === 'press' || x.kind === 'gave') put(x.kind === 'press' ? { t: app.t, kind: 'event', run: x.run, node: x.node, pin: x.pin } : { ...x, t: app.t } as Order); },
  problems: p => { app.tableSays = p; }, drawn: d => { app.onTable = d; }, finger: f => app.taken.push(f.to) });
const tableFrame = document.createElement('iframe');
Object.assign(app, { tableOn() { app.table = true; table.start({ points: 'app', strict: true }); tableFrame.src = q.get('table')!; tableFrame.style.cssText = 'position:fixed;inset:0;width:1280px;height:720px;border:0'; document.body.append(tableFrame); }, tableOff() { app.table = false; table.lost(); tableFrame.remove(); } });
addEventListener('message', e => { if (e.data !== TABLE_HELLO || e.source !== tableFrame.contentWindow) return; const c = new MessageChannel(); tableFrame.contentWindow!.postMessage(TABLE_PORT, e.origin, [c.port2]); table.connect(c.port1); });
function load() { lastDrawn = 0; frame.remove(); frame.src = page; document.body.append(frame); const n = app.hellos; clearTimeout(late); late = window.setTimeout(() => { if (app.hellos === n) end(); }, 5000); }
const end = () => void (window as unknown as { endPage(): Promise<void> }).endPage().then(load);
addEventListener('message', e => {
  if (e.data !== HELLO || e.source !== frame.contentWindow || e.origin !== new URL(page).origin) return;
  app.hellos++;
  const c = new MessageChannel(); frame.contentWindow!.postMessage(PORT, e.origin, [c.port2]); app.link.connect(c.port1);
});
// Not requestAnimationFrame: while a frame in it hangs, Chrome gives this page none. In the app the page that draws has a window of its own.
const frames = () => { app.frames++; requestAnimationFrame(frames); }, clock = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 1000 / 60)'])));
clock.onmessage = () => step();
const step = () => {
  if (!app.now) return;
  if (app.run) app.t += 1000 / 60;
  const visit = { format: 1, now: app.t, visit: 1, nextRun: 3, machines: {}, channels: {}, runs: { 0: { id: 0, part: 'root', node: null, parent: null, since: 0 } }, pucks: {} } as unknown as PlayOut['visit'];
  const r = evaluateFrame(app.now, registry, visit, state, { t: app.t, orders: orders.splice(0), pressed: pressed.splice(0), pucks: [], touches: [] });
  state = r.state; app.values = r.values; app.played++;
  for (const [node, w] of Object.entries(app.eyes)) app.look(node, w);
  for (const v of Object.values(app.on)) app.link.lookAt(v);
  const all = { values: r.values, visit, room: { t: app.t }, pucks: [], touches: app.fingers.splice(0) } as unknown as PlayOut;
  if (app.table) { table.project(app.now, { width: 1660, height: 934 }, ['bottom']); table.image(all); }
  app.link.project(app.now, { width: 1660, height: 934 });
  app.link.image(all);
};
app.link.start({ strict: true }); load();
requestAnimationFrame(frames);
(window as unknown as { ready: boolean }).ready = true;
