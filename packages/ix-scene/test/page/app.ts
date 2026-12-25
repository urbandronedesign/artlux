// A small app for table.cjs: it holds the page of the table in a frame, from another address, as the real one does. The images are written by
// hand for the project of the test (two layers, a page with a button around each puck): this package may not know who plays a real one.
import type { PlayOut, Project, PuckId, TableEvent } from '@artlux/ix-contracts';
import { createTableLink, HELLO, PORT } from '../../src/table-page/link.ts';
import type { FromPage, LayerIn, SceneProblem, Taken } from '../../src/table-page/link.ts';

type P = { id: number; x: number; y: number };
const q = new URLSearchParams(location.search), page = q.get('page')!, frame = document.createElement('iframe');
const app = {
  fingers: [] as P[], pucks: [] as [PuckId, number, number, number?][], now: null as Project | null,
  hands: [] as unknown[], taken: [] as (Taken & { id: number })[], reports: [] as { t: number; points: P[] }[], problems: [] as SceneProblem[], drawn: null as Extract<FromPage, { kind: 'drawn' }> | null, gaps: [] as number[], dead: 0, mute: 0, hellos: 0, waited: new Set<string>(), measures: [] as unknown[],
  run: true, glass: false, saved: [] as LayerIn[], readyAt: 0, startAt: 0, played: 0, project_ms: [] as number[], table: { width: 1660, height: 934 }, reads: [] as string[],
  open, link: null as unknown as ReturnType<typeof createTableLink>, load, edit: (f: (p: Project) => void) => { const p = structuredClone(app.now!); f(p); app.now = p; },
  wait: (f: () => unknown, ms = 15000) => new Promise<unknown>((yes, no) => { const t = performance.now(), look = () => { let v: unknown; try { v = f(); } catch { v = false; } if (v) yes(v); else if (performance.now() - t > ms) no(new Error(`not after ${ms} ms: ${f}`)); else setTimeout(look, 10); }; look(); }),
};
(window as unknown as { app: typeof app }).app = app;
let lastDrawn = 0, late = 0;
app.link = createTableLink({
  files: { list: async folder => { const root = folder.split('/').slice(1); const all = await (await fetch(`/files/assets/`)).json() as string[], at = `${root.join('/')}/`; return all.filter(n => n.startsWith(at)).map(n => n.slice(at.length)); },
    read: async file => { app.reads.push(file); const r = await fetch(`/files/${file}`); if (!r.ok) throw new Error(`"${file}" is not there.`); return new Uint8Array(await r.arrayBuffer()); } },
  hands: h => { app.hands.push(...h); },
  touch: r => app.reports.push(r), problems: p => { app.problems = p; }, finger: f => app.taken.push({ ...f.to, id: f.id }),
  drawn: d => { const t = performance.now(); if (lastDrawn) app.gaps.push(t - lastDrawn); lastDrawn = t; app.drawn = d; for (const w of d.waiting) app.waited.add(w); if (d.measure) app.measures.push(d.measure); if (d.ready && !app.readyAt) app.readyAt = t; },
  dead: () => { app.dead++; end(); },
});
function load() { lastDrawn = 0; app.readyAt = 0; app.startAt = performance.now(); frame.remove(); frame.src = page; document.body.append(frame); const n = app.hellos; clearTimeout(late); late = window.setTimeout(() => { if (app.hellos === n) { app.mute++; end(); } }, 5000); }
// A page in an endless loop would share its process with the next one, and hold it up too: the process must end first.
const end = () => void (window as unknown as { endPage(): Promise<void> }).endPage().then(load);
addEventListener('message', e => {
  if (e.data !== HELLO || e.source !== frame.contentWindow || e.origin !== new URL(page).origin) return;
  app.hellos++; app.readyAt = 0;
  const c = new MessageChannel(); frame.contentWindow!.postMessage(PORT, e.origin, [c.port2]); app.link.connect(c.port1);
});
function open(files: Record<string, string>, points: 'app' | 'glass' = 'app') {
  const read = (f: string) => JSON.parse(files[f]!);
  app.now = { ...read('project.json'), blocks: 'blocks/ask.json' in files ? { ask: read('blocks/ask.json') } : {}, pucks: { ui: read('pucks/ui.json') }, channels: read('channels.json').channels, room: read('room.json') } as Project;
  app.glass = points === 'glass'; since = performance.now(); down.clear();
  app.link.start({ points, strict: true, ending: app.saved });
  if (!frame.isConnected) load();
}
const down = new Map<number, P>();
let since = 0;
/** What moved since the last image. */
function touches(points: P[]): TableEvent[] {
  const out: TableEvent[] = [], here = new Set(points.map(p => p.id)), say = (phase: 'down' | 'move' | 'up', { id, x, y }: P) => out.push({ kind: 'finger', id, phase, at: { x, y } });
  for (const [id, p] of down) if (!here.has(id)) { down.delete(id); say('up', p); }
  for (const p of points) { const was = down.get(p.id); if (!was || was.x !== p.x || was.y !== p.y) say(was ? 'move' : 'down', p); down.set(p.id, p); }
  return out;
}
const step = () => {
  requestAnimationFrame(step);
  if (!app.now || !app.run) return;
  const layer = (node: string) => ({ kind: 'scene', run: 0, node }), scene = (n: string) => ({ Scene: `assets/scenes/${n}`, Transform: null, '3D Scene': layer(n) }), pages = app.pucks.map(([n]) => ({ kind: 'page', run: n, page: 'Home' }));
  const values = { '0/water': scene('water'), '0/stones': scene('stones'), '0/table': { Background: layer('water'), '3D Scene': layer('stones'), 'Puck UI': pages }, ...Object.fromEntries((app.now.blocks.ask ? [11, 12] : []).flatMap(r => [[`${r}/yes`, { Show: true }], [`${r}/no`, { Show: false }]])), ...Object.fromEntries(pages.flatMap(p => [[`${p.run}/go`, { Lit: false, Text: '', Show: true }], [`${p.run}/page`, { Page: 'Home', 'Puck UI': p }]])) };
  const visit = { format: 1, now: performance.now(), visit: 1, nextRun: 3, machines: {}, channels: {}, runs: { 0: { id: 0, part: 'root', node: null, parent: null, since }, ...(app.now.blocks.ask && { 11: { id: 11, part: 'block:ask', node: 'ask1', parent: 0, since }, 12: { id: 12, part: 'block:ask', node: 'ask2', parent: 0, since } }), ...Object.fromEntries(app.pucks.map(([n]) => [n, { id: n, part: 'puck:ui', node: 'ui', parent: 0, puck: n, since }])) }, pucks: Object.fromEntries(app.pucks.map(([n]) => [n, { here: true, run: n, channels: {} }])) };
  const out = { values, visit, room: { t: performance.now() }, pucks: app.pucks.map(([puck, x, y, a]) => ({ puck, at: { x, y }, angle: a ?? 0, turned: 0, state: 'here' })), touches: app.glass ? [] : touches(app.fingers) } as unknown as PlayOut;
  app.played++;
  const t = performance.now(); app.link.project(app.now, app.table, ['bottom']); app.link.image(out); app.project_ms.push(performance.now() - t);
};
requestAnimationFrame(step);
(window as unknown as { ready: boolean }).ready = true;
