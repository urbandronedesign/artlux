// What a model sees of its own work: a visit is played here on a copy, in a closed page that is thrown away, and pictures of the screens are taken (tool `see` of ix-mcp).
// The piece may have code that nobody has accepted. It runs only in the two frames, which have no origin (sandbox without allow-same-origin): they reach neither this page nor a file, and get what `read` gives. All that is measured, drawn together and written as PNG is done here.
// One image after the other, as fast as they are drawn: a slow PC gives the same pictures as a quick one.
import type { Hand, Layer, PlayOut, Project, Folders, Tables } from '@artlux/ix-contracts';
import type { Eye, PictureAsk } from '@artlux/ix-mcp/eyes';
import type { Eyes, Move } from '@artlux/ix-mcp/simulate';
import { simulate } from '@artlux/ix-mcp/simulate';
import { createGiver, namesIn } from '@artlux/ix-scene/try-files';
import { createStudioLink, HELLO, ownSize, PORT } from '@artlux/ix-scene/studio-link';
import type { View } from '@artlux/ix-scene/studio-link';
import { cardText, LIBRARY } from '@artlux/ix-contracts';
import { areas } from '@artlux/ix-mcp/pixels';
import { beside, boxText, canvas, frameOf, packed, picture, pictureOf, pixels, shot, shows } from './close.ts';
import type { Shot, Shown } from './close.ts';
import { createTableLink, HELLO as TABLE_HELLO, PORT as TABLE_PORT } from '@artlux/ix-scene/table-link';
import type { Thing } from '@artlux/ix-scene/table-link';

const FROM = 'ix-seen-from', R3 = 'artlux/renderer-3d@1', THREE = 'artlux/three@1', WIDE = 480, MANY = 6, /** Until a scene is looked at, it is drawn so many times smaller. */ REST = 1 / 8, READY_MS = 20_000, HOLD_MS = 20_000, sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
let read: ReturnType<typeof createGiver> = async () => { throw new Error('Nothing is played yet.'); };
/** A frame hears only the names that the piece itself says. */
let names: string[] = [];
const files = { list: async (folder: string) => names.flatMap(n => (n.startsWith(`${folder}/`) ? [n.slice(folder.length + 1)] : [])), read: (f: string) => read(f) };
const until = async (f: () => boolean, ms: number) => { const end = performance.now() + ms; while (!f()) { if (performance.now() > end) return false; await sleep(2); } return true; };
let said: Hand[] = [], waiting: readonly string[] = [], tableDrawn = { ready: false, waiting: [] as readonly string[] }, wants = false;
const faults = new Set<string>(), /* Some of it comes from the frames: short, and not many. */ fault = (t: string) => { if (faults.size < 20) faults.add(t.slice(0, 300)); }, hands = (h: readonly object[]) => { said.push(...h as Hand[]); }, problems = (l: readonly { text: string; run?: number; part?: string; node?: string; line?: number }[]) => { for (const p of l) fault(`${p.node === undefined ? '' : whose(p.run, p.part, p.node)}${p.line === undefined ? '' : `line ${p.line}: `}${p.text}`); };
/** Which node a fault is of: root/hill "Hill". */
let whose: (run: number | undefined, part: string | undefined, node: string) => string = () => '';
/** What the page that draws has counted, about once a second. */
let counted: { calls: number; triangles: number; bytes: number } | null = null; const drawn = () => (counted ? { drawn: counted } : {});
const studio = createStudioLink({ files, hands, table: () => wants, problems, drawn: d => { waiting = d.waiting; if (d.measure) counted = { calls: d.measure.calls, triangles: d.measure.triangles, bytes: d.measure.bytes }; }, dead: () => { fault('The page that draws has stopped: something in it is far too heavy.'); } });
const table = createTableLink({ files, hands, problems, /* The picture of a ThreeJS under the table is drawn by the other page. */ code: { look: (run, node) => studio.code(run, node), tap: () => {} }, finger: f => { if (f.to.on === 'scene') taken.push({ id: f.id, node: f.to.node }); }, drawn: d => { tableDrawn = { ready: d.ready, waiting: d.waiting }; if (d.measure) tableBytes = d.measure.bytes; }, dead: () => { fault('The page of the table has stopped: something in it is far too heavy.'); } });
const open = new Set<string>(), /** What a thing on the table has taken. */ taken: { id: number; node: string }[] = [];
for (const [name, hello, port, link] of [['studio', HELLO, PORT, studio], ['table', TABLE_HELLO, TABLE_PORT, table]] as const) {
  const f = document.getElementById(name) as HTMLIFrameElement;
  addEventListener('message', e => { /* Once: the first who asks is our own page, before it has any code. */ if (e.data !== hello || e.source !== f.contentWindow || open.has(name)) return; open.add(name); const c = new MessageChannel(); f.contentWindow!.postMessage(port, '*', [c.port2]); link.connect(c.port1); });
  f.src = `./${name}/index.html`;
}

const load = async (f: string) => { const i = new Image(); try { await new Promise<void>((yes, no) => { i.onload = () => yes(); i.onerror = () => no(new Error(`"${f}" is no image a browser can show.`)); files.read(f).then(b => { i.src = URL.createObjectURL(new Blob([b as BlobPart], { type: /\.svg$/i.test(f) ? 'image/svg+xml' : '' })); }, no); }); return i; } catch (e) { fault(e instanceof Error ? e.message : String(e)); return null; } }, images = new Map<string, ReturnType<typeof load>>(), image = (f: string) => { let i = images.get(f); if (!i) images.set(f, i = load(f)); return i; };
async function film(file: string, ms: number): Promise<HTMLVideoElement | null> {
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = URL.createObjectURL(new Blob([await files.read(file).catch((e: unknown) => { fault(e instanceof Error ? e.message : String(e)); return new Uint8Array(); }) as BlobPart], { type: 'video/mp4' }));
  if (!await until(() => v.readyState >= 1 || !!v.error, 6000) || v.error) return null; v.currentTime = Math.min(ms / 1000, Math.max(0, v.duration - 0.05)); await until(() => !v.seeking && v.readyState >= 2, 4000); return v;
}
interface Tile { name: string; canvas: HTMLCanvasElement; says: string }
/** In numbers, for a model that reads no pictures, and because one that does counts badly. */
function measured(c: HTMLCanvasElement, close = false): string {
  const { width: w, height: h } = c, px = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data, count = new Map<number, number>();
  for (let i = 0; i < px.length; i += 4) { const k = (px[i]! >> 4) << 8 | (px[i + 1]! >> 4) << 4 | px[i + 2]! >> 4; count.set(k, (count.get(k) ?? 0) + 1); }
  const [ground, n] = [...count].reduce((a, b) => (b[1] > a[1] ? b : a)), all = w * h, hex = `#${ground.toString(16).padStart(3, '0')}`;
  if (n > all * 0.999 && close && ground) return `One flat colour fills this part: ${hex}`;
  if (n > all * 0.999) return `NOTHING TO SEE: all of it is ${hex === '#000' ? 'black' : hex}`;
  let l = w, r = 0, t = h, b = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (Math.abs((px[i]! >> 4) - (ground >> 8)) > 1 || Math.abs((px[i + 1]! >> 4) - (ground >> 4 & 15)) > 1 || Math.abs((px[i + 2]! >> 4) - (ground & 15)) > 1) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; } }
  const p = (v: number, of: number) => Math.round(v / of * 100), edges = [l <= 1 && 'left', r >= w - 2 && 'right', t <= 1 && 'top', b >= h - 2 && 'bottom'].filter(Boolean);
  return r < l ? `the ground ${hex} with faint shades` : `the most frequent colour is ${hex}, ${p(n, all)} % of the picture; all else lies from ${p(l, w)} to ${p(r + 1, w)} % across and ${p(t, h)} to ${p(b + 1, h)} % down${edges.length ? `, and reaches the edge: ${edges.join(', ')}` : ''}`;
}

/** What stands in the window, as the host photographs it: a page cannot take a picture of its frames. The host asks each time what is wanted next. */
let wanted: { width: number; height: number; got: (png: string | null) => void } | null = null;
const photo = (width: number, height: number) => new Promise<string | null>(got => { wanted = { width, height, got }; for (const f of asking.splice(0)) f(); });
const asking: (() => void)[] = [];
/** The end, or the next picture that the host must take. */
const until2 = async <T,>(end: Promise<T>): Promise<T | { photo: { width: number; height: number } }> => { if (!wanted) await Promise.race([end, new Promise<void>(q => { asking.push(q); })]); return wanted ? { photo: { width: wanted.width, height: wanted.height } } : end; };
/** How many pixels the longer side of the whole table has in a picture of a part of it. */
const tableSide = (table: { width: number; height: number }, part: Eye['part'], width: number) => Math.ceil(Math.max(table.width, table.height) * shot(frameOf(table.width, table.height, true), part, width).scale);
let running: Promise<unknown> = Promise.resolve();
const WINDOW = { width: 960, height: 540 };

/** The parts of the runs, as the last image had them. */
let runs: Record<string, { part: string }> = {};
/** A puck of 70 mm as it lies there, grey, with its number and a line where its front is: only so that one sees the place. */
function disc(g: CanvasRenderingContext2D, name: string, x: number, y: number, r: number, turned: number): void {
  g.save(); g.translate(x, y); g.fillStyle = 'rgb(140 140 140 / 0.85)'; g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, r / 20); g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.stroke();
  g.save(); g.rotate(turned * Math.PI / 180); g.beginPath(); g.moveTo(0, -r); g.lineTo(0, -r * 0.65); g.stroke(); g.restore(); g.fillStyle = '#fff'; g.font = `${Math.max(9, r)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 0, 0); g.restore();
}
async function look(o: { project: Project; script: Move[]; maxMs: number; eye?: Eye; /** No pictures: what lies on the table at each look, for the rehearsal. */ things?: boolean; /** A few images each second are enough. */ quick?: boolean; tables?: Tables; folders?: Folders }): Promise<unknown> {
  if (o.eye?.camera && !o.eye.camera.of && o.project.room.outputs[o.eye.output]?.kind === 'table') {
    // What stands on the table has no camera. In this copy it gets a Renderer of its own.
    const g = o.project.root, id = Object.entries(g.nodes).find(([, n]) => n.use === 'artlux/table@1')?.[0], l = g.wires.filter(w => w.to[0] === id && w.to[1] === '3D Scene');
    if (l.length) { g.nodes[FROM] = { use: R3, at: [0, 0], in: { Background: { value: { r: 0.12, g: 0.13, b: 0.15 } } } }; g.wires.push(...l.map(w => ({ from: w.from, to: [FROM, 'Scene'] as [string, string] }))); o.eye.camera.of = { graph: 'root', node: FROM }; }
  }
  read = createGiver(JSON.stringify(o.project)); names = namesIn(o.project);
  const p = o.project, out = Object.entries(p.room.outputs), t = out.find(([, x]) => x.kind === 'table')?.[1], node = Object.entries(p.root.nodes).find(([, n]) => n.use === 'artlux/table@1')?.[0], size = t?.kind === 'table' ? { width: t.widthMm, height: t.heightMm } : { width: 1660, height: 930 };
  wants = !!t && p.root.wires.some(w => w.to[0] === node);
  // Its picture has the form of the table, or what lies at the edge is cut.
  const frame = document.getElementById('table')!, k = Math.min(WINDOW.width / size.width, WINDOW.height / size.height); Object.assign(frame.style, { width: `${size.width * k}px`, height: `${size.height * k}px` });
  if (!await until(() => open.size === 2, 10_000)) throw new Error('The page that draws did not open.');
  /* A look before may have stopped in the middle. */ for (const l of [studio, table]) { l.larger(o.eye && l === studio ? REST : 1); l.shadows(true); l.hide(new Set()); }
  // A picture on the table is never seen finer than the table itself, also in the images before the look.
  if (o.eye && wants && o.project.room.outputs[o.eye.output]?.kind === 'table') table.larger(1, tableSide(size, o.eye.part, o.eye.width));
  counted = null; studio.start({ strict: true }); table.start({ points: 'app', strict: true, still: true });
  const codes = (x: PlayOut) => Object.values(x.visit.runs).flatMap(r => { const g = r.part === 'root' ? p.root : r.part.startsWith('block:') ? p.blocks[r.part.slice(6)]?.graph : undefined; return Object.entries(g?.nodes ?? {}).filter(([, n]) => n.use === 'artlux/three@1' && n.set?.Space !== 'Table').map(([id]) => [r.id, id] as const); });
  whose = (run, part, node) => { const path = part ?? (run === undefined ? undefined : runs[run]?.part), name = path && (path === 'root' ? p.root : p[path.startsWith('block:') ? 'blocks' : 'pucks'][path.slice(path.indexOf(':') + 1)]?.graph)?.nodes[node]?.name; return `${path ? `${path}/` : ''}${node}${name ? ` "${name}"` : ''}: `; };
  const swims = [p.root, ...Object.values(p.blocks).map(b => b.graph)].some(g => Object.values(g.nodes).some(n => n.use === 'artlux/flock@1' || n.use === 'artlux/particle-system@1'));
  /** A Flock swims, and particles drift, only while somebody sees it, and begins again when nobody has asked for a while. So it is asked for in each image, also while the shaders are made ready. */
  const swum = (x: PlayOut) => (swims ? Object.values(x.room.screens).flat().flatMap(l => (l.picture.kind === 'scene' ? [studio.look(l.picture.run, l.picture.node, 64)] : [])) : []);
  const draw = async (x: PlayOut) => { runs = x.visit.runs; for (const [run, id] of codes(x)) studio.look(run, id, 64); swum(x); if (wants) { table.project(p, size, ['bottom', 'top', 'left', 'right']); table.image(x); } studio.project(p, size); studio.image(x); if (!await until(() => studio.behind === 0 && (!wants || table.behind === 0), HOLD_MS)) fault('One image took longer than 20 s.'); await sleep(0); };
  const ready = async (x: PlayOut) => { const end = performance.now() + READY_MS; for (;;) { await draw(x); if (!waiting.length && (!wants || tableDrawn.ready && !tableDrawn.waiting.length) || performance.now() > end) { if (waiting.length || wants && (!tableDrawn.ready || tableDrawn.waiting.length)) fault(`Not ready after ${READY_MS / 1000} s, so it is not in the picture: ${[...waiting, ...tableDrawn.waiting, ...(wants && !tableDrawn.ready ? ['the table'] : [])].slice(0, 6).join(', ')}`); return; } await sleep(20); } };
  const tiles: Tile[] = [], seen = new Set<string>(); let last = -Infinity, step = o.quick ? 125 : 60, first = true;

  /** A screen or a sender: a flat picture with a size. */
  type Flat = Pick<Extract<Project['room']['outputs'][string], { kind: 'screen' }>, 'name' | 'width' | 'height'>;
  const screen = async (id: string, x: PlayOut, o: Flat): Promise<HTMLCanvasElement> => {
    const layers: Layer[] = [...(x.room.screens[id] ?? []), ...Object.values(x.room.pieces?.[id] ?? {}).flat()], w = WIDE, h = Math.min(480, Math.round(WIDE * o.height / o.width)), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true })!; g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const scenes = layers.flatMap(l => (l.picture.kind === 'scene' ? [l.picture] : [])), looks = () => scenes.map(s => studio.look(s.run, s.node, WIDE));
    // Newer than now: the picture comes on its own, after the image is drawn.
    if (scenes.length) { let n = looks().map(l => l.n); const end = performance.now() + 12_000; for (let fresh = 0; fresh < 2 && performance.now() < end;) { await draw(x); const hidden = (l: ReturnType<typeof looks>[number]) => !l.image && !!l.why && !/prepared/.test(l.why); await until(() => looks().every((l, i) => l.image && l.n > n[i]! || hidden(l)), 600); const now = looks(); if (now.every(hidden)) break; if (now.every(l => l.image || hidden(l)) && !waiting.length) fresh++; n = now.map(l => l.n); } }
    for (const l of layers) {
      const q = l.picture; g.globalAlpha = l.opacity; if (!l.opacity) continue;
      if (q.kind !== 'fill' && !l.over && q.kind !== 'scene') { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); }
      const m = l.transform?.m, put = (i: CanvasImageSource, iw: number, ih: number) => { g.save(); if (m) { g.translate(w / 2, h / 2); g.transform(m[0]!, m[2]!, m[8]!, m[10]!, m[12]! * h / 1000, m[14]! * h / 1000); g.translate(-w / 2, -h / 2); } const s = Math.min(w / iw, h / ih); g.drawImage(i, (w - iw * s) / 2, (h - ih * s) / 2, iw * s, ih * s); g.restore(); };
      if (q.kind === 'fill') { g.fillStyle = `rgb(${q.colour.r * 255} ${q.colour.g * 255} ${q.colour.b * 255})`; g.fillRect(0, 0, w, h); }
      else if (q.kind === 'image') { const i = await image(q.file); if (i) put(i, i.width, i.height); }
      else if (q.kind === 'film') { const v = await film(q.file, q.time); if (v) { put(v, v.videoWidth, v.videoHeight); URL.revokeObjectURL(v.src); } }
      else if (q.kind === 'live') fault(`${o.name} shows a live picture, which is never taken: its place is empty here, and that is no mistake.`);
      else if (q.kind === 'scene') { const s = studio.look(q.run, q.node, WIDE); if (s.image && s.w >= 1 && s.h >= 1 && s.w <= 4096 && s.h <= 4096) { const t = document.createElement('canvas'); t.width = s.w; t.height = s.h; t.getContext('2d')!.drawImage(s.image, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h); put(t, s.w, s.h); } else fault(`${o.name} is without its picture: ${s.why ?? 'none came'}`); }
    }
    return c;
  };
  // ── one output, large or close ──
  type Out = Project['room']['outputs'][string];
  /** Pixels for one unit that the scenes of a screen can really have: no picture is wider or higher than 4096. A Renderer draws its part alone, so it has no such limit. */
  const LARGEST = 4096, close = (l: Layer): boolean => { const q = l.picture; if (q.kind !== 'scene' || l.transform) return false; const d = studio.drawnAs(q.run, q.node); return !!d && (d.use === 'artlux/renderer-2d@1' ? d.in.Clear !== false : d.use === 'artlux/renderer-3d@1' && d.in.Effects == null); };
  const settled = async (x: PlayOut, scenes: { run: number; node: string }[], wide: number, mine: boolean[]) => {
    const looks = () => scenes.map((s, i) => studio.look(s.run, s.node, wide, 0, mine[i])), hidden = (l: ReturnType<typeof looks>[number]) => !l.image && !!l.why && !/prepared/.test(l.why);
    let n = looks().map(l => l.n); const end = performance.now() + 15_000;
    for (let fresh = 0; fresh < 3 && performance.now() < end;) { await draw(x); await until(() => looks().every((l, i) => l.image && l.n > n[i]! || hidden(l)), 900); const now = looks(); if (now.every(hidden)) break; if (now.every(l => l.image || hidden(l)) && !waiting.length) fresh++; n = now.map(l => l.n); }
    return looks();
  };
  /** `less`: why it is smaller than was asked for. */
  type Taken = { c: HTMLCanvasElement; s: Shot; less: string | null };
  const ofScreen = async (id: string, x: PlayOut, out: Flat, part: Eye['part'], width: number, cam?: { run: number; node: string; from: NonNullable<View['from']>; held: boolean }): Promise<Taken> => {
    const layers: Layer[] = cam ? [{ key: 'seen from', picture: { kind: 'scene', run: cam.run, node: cam.node }, opacity: 1 }] : [...(x.room.screens[id] ?? []), ...Object.values(x.room.pieces?.[id] ?? {}).flat()].filter(l => l.opacity), frame = frameOf(out.width, out.height), want = shot(frame, part, width);
    const scenes = layers.flatMap(l => (l.picture.kind === 'scene' ? [{ l, run: l.picture.run, node: l.picture.node }] : [])), turned = (q: { run: number; node: string }, more?: Partial<View>) => studio.view(q.run, q.node, { helpers: false, ...(cam && { from: cam.from, held: cam.held }), ...more });
    if (cam) turned(cam);
    // First only how large each one is: that needs no large drawing. What takes its size from another picture tells it only when that one has its own.
    studio.larger(REST); let first = (await settled(x, scenes, 64, scenes.map(() => !!cam))).map((l, i) => { const d = studio.drawnAs(scenes[i]!.run, scenes[i]!.node), own = d && ownSize(d.use, d.set); return own || d?.use === THREE ? { width: own ? own.width : l.width, height: own ? own.height : l.height } : null; });
    if (first.some(l => !l)) { studio.larger(1); first = await settled(x, scenes, 64, scenes.map(() => !!cam)); }
    // How each one lies in the whole picture, `u` of its own units for one of the picture, and how much larger it must be drawn.
    const all = scenes.map((q, i) => { const iw = first[i]!.width || 1920, ih = first[i]!.height || 1080, fit = Math.min(frame.w / iw, frame.h / ih), near = close(q.l) && (want.w < frame.w * 0.95 || want.h < frame.h * 0.95), k = near ? Math.max(1, Math.min(iw * fit / want.w, ih * fit / want.h)) : 1; return { ...q, iw, ih, fit, k, near, /* The code of a ThreeJS chose its own size, and its letters and lines go with it. */ fixed: studio.drawnAs(q.run, q.node)?.use === THREE }; });
    // Pixels for one unit now, and at most.
    const has = (a: (typeof all)[number]) => a.k / a.fit, most = Math.min(Infinity, ...all.map(a => (a.fixed ? 1 : LARGEST / Math.max(a.iw, a.ih)))), grow = /* Also smaller: a picture for a 4K projector is not drawn in 4K for a look of 1000 pixels. */ Math.min(most, Math.max(0.01, ...all.map(a => want.scale / has(a)))), finest = Math.min(Infinity, ...all.map(a => has(a) * (a.fixed ? 1 : grow))), s = shot(frame, part, width, Math.max(finest, 0.05));
    const [c, g] = canvas(s.width, s.height); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    try {
      studio.larger(grow);
      for (const a of all) if (a.near) turned(a, { part: { x: (s.x + s.w / 2) / a.fit * 1000 / a.ih, y: (s.y + s.h / 2) / a.fit * 1000 / a.ih, scale: a.k } });
      const looks = await settled(x, all, LARGEST, all.map(a => a.near || !!cam));
      for (const l of layers) {
        const q = l.picture, m = l.transform?.m; g.globalAlpha = l.opacity;
        if (q.kind !== 'fill' && !l.over && q.kind !== 'scene') { g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); }
        /** `w`, `h`: how large it lies in the picture, in units; `x`, `y`: its middle. */
        const put = (i: CanvasImageSource, w: number, h: number, x0 = 0, y0 = 0, from?: [number, number, number, number]) => { g.save(); g.scale(s.scale, s.scale); g.translate(-s.x, -s.y); if (m) g.transform(m[0]!, m[2]!, m[8]!, m[10]!, m[12]!, m[14]!); if (from) g.drawImage(i, ...from, x0 - w / 2, y0 - h / 2, w, h); else g.drawImage(i, x0 - w / 2, y0 - h / 2, w, h); g.restore(); }, whole = (i: CanvasImageSource, w: number, h: number) => { const f = Math.min(frame.w / w, frame.h / h); put(i, w * f, h * f); };
        if (q.kind === 'fill') { g.fillStyle = `rgb(${q.colour.r * 255} ${q.colour.g * 255} ${q.colour.b * 255})`; g.fillRect(0, 0, c.width, c.height); }
        else if (q.kind === 'image') { const i = await image(q.file); if (i) whole(i, i.width, i.height); }
        else if (q.kind === 'film') { const v = await film(q.file, q.time); if (v) { whole(v, v.videoWidth, v.videoHeight); URL.revokeObjectURL(v.src); } }
        else if (q.kind === 'live') fault(`${out.name} shows a live picture, which is never taken: its place is empty here, and that is no mistake.`);
        else if (q.kind === 'scene') { const k = all.findIndex(a => a.l === l), a = all[k]!, i = looks[k]!; if (i.image && i.w >= 1 && i.h >= 1 && i.w <= LARGEST && i.h <= LARGEST) put(i.image, a.iw * a.fit / a.k, a.ih * a.fit / a.k, ...(a.near ? [s.x + s.w / 2, s.y + s.h / 2] as const : [0, 0] as const), [i.x, i.y, i.w, i.h]); else fault(`${out.name} is without its picture: ${i.why ?? 'none came'}`); }
      }
    } finally { studio.larger(REST); for (const a of all) if (a.near || cam) studio.view(a.run, a.node, null); }
    const tight = all.reduce<(typeof all)[number] | null>((m, a) => (!a.near && (!m || has(a) < has(m)) ? a : m), null);
    return { c, s, less: s.width >= want.width * 0.95 ? null : tight?.fixed ? 'the code of a ThreeJS draws in its own Width and Height: make these larger to see more' : `its picture goes through a filter, a Transform or another node, so all of it must be drawn, and ${LARGEST} pixels are the most for that` };
  };
  const ofTable = async (x: PlayOut, part: Eye['part'], width: number): Promise<Taken> => {
    const whole = frameOf(size.width, size.height, true), want = shot(whole, part, width), s = shot(whole, part, width, LARGEST / Math.max(size.width, size.height));
    Object.assign(frame.style, { width: `${size.width * s.scale}px`, height: `${size.height * s.scale}px`, left: `${-s.x * s.scale}px`, top: `${-s.y * s.scale}px` });
    // The pictures that lie on it are drawn as fine as the glass, not made larger.
    table.larger(Math.max(1, Math.min(LARGEST / Math.max(1920, 1080 * Math.max(size.width, size.height) / Math.min(size.width, size.height)), Math.min(size.width, size.height) * s.scale / 1080)), tableSide(size, part, width));
    await sleep(60); for (let i = 0; i < 3; i++) { await ready(x); await new Promise(q => requestAnimationFrame(q)); } await sleep(60);
    const png = await photo(s.width, s.height), [c, g] = canvas(s.width, s.height); if (!png) throw new Error('No picture of the table came.');
    const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()); g.drawImage(i, 0, 0, c.width, c.height); i.close();
    if (o.eye?.pucks) for (const q of [...x.pucks, ...x.waiting ?? []]) disc(g, String(q.puck), (q.at.x - s.x) * s.scale, (q.at.y - s.y) * s.scale, 35 * s.scale, q.angle);
    return { c, s, less: s.width >= want.width * 0.95 ? null : `${LARGEST} pixels are the most for the whole table` };
  };
  const total = o.script.filter(m => m.look).length + (o.script.at(-1)?.look ? 0 : 1); let nth = 0, shown: Shown | null = null, newest: PlayOut | null = null;
  /** The Renderer [3D] that is looked at from elsewhere: the one named, or the only one. */
  const camera = async (x: PlayOut, e: Eye) => {
    const { from, of } = e.camera!, label = (part: string, node: string) => { const n = graphIn(part)?.nodes[node]; return `${part}/${node}${n?.name ? ` "${n.name}"` : ''}`; };
    for (const r of Object.values(x.visit.runs)) for (const [id, n] of Object.entries(graphIn(r.part)?.nodes ?? {})) if (n.use === R3) studio.look(r.id, id, 64, 0, true);
    await draw(x); await until(() => Object.values(x.visit.runs).some(r => Object.entries(graphIn(r.part)?.nodes ?? {}).some(([id, n]) => n.use === R3 && studio.drawnAs(r.id, id))), 2000);
    const all = Object.values(x.visit.runs).flatMap(r => Object.entries(graphIn(r.part)?.nodes ?? {}).flatMap(([node, n]) => { const d = n.use === R3 ? studio.drawnAs(r.id, node) : undefined; return d ? [{ run: r.id, node, part: r.part, d }] : []; }));
    const mine = of ? all.filter(q => q.part === of.graph && q.node === of.node) : all, shown = of ? [] : (x.room.screens[e.output] ?? []).flatMap(l => { const q = l.picture; return q.kind === 'scene' ? mine.filter(m => m.run === q.run && m.node === q.node) : []; }), q = mine.length === 1 ? mine[0]! : shown.length === 1 ? shown[0]! : null;
    if (!q) throw new Error(!all.length ? 'No Renderer [3D] is drawn at this moment, so there is no scene to look at from another side.' : of ? `${of.graph}/${of.node} is not drawn at this moment.` : `Say which scene: ${all.slice(0, 8).map(a => `"${typeof from === 'string' ? from : 'front'} of ${label(a.part, a.node)}"`).join(', ')}.`);
    const { Width: w, Height: h } = q.d.set, name = `${q.node === FROM ? 'What stands on the table' : label(q.part, q.node)}, ${typeof from === 'string' ? `from ${from === 'corner' ? 'a corner' : `the ${from}, flat, without perspective`}` : `from ${from.at.join(' ')} to ${from.to.join(' ')}`}, not through the camera of the piece`;
    return { run: q.run, node: q.node, from, held: false, name, width: typeof w === 'number' ? w : 1920, height: typeof h === 'number' ? h : 1080 };
  };
  const graphIn = (part: string) => (part === 'root' ? p.root : p[part.startsWith('block:') ? 'blocks' : 'pucks'][part.slice(part.indexOf(':') + 1)]?.graph);
  /** What draws something of its own: no light, no group around others. */
  const DRAWS = new Set(Object.entries(LIBRARY).filter(([use, d]) => !/-light@|fog@/.test(use) && (d.out ?? []).some(q => q.kind === 'entity' || q.kind === 'layer') && !(d.in ?? []).some(q => (q.kind === 'entity' || q.kind === 'layer') && q.many)).map(([use]) => use));
  /** For measuring: a shadow would make a thing larger than it is. */
  const shadows = (on: boolean) => { studio.shadows(on); table.shadows(on); };
  /** The nodes that are seen, each found by leaving it out: so what is covered or outside is not told as seen. */
  const seenThings = async (x: PlayOut, take: (part: Eye['part'], width: number) => Promise<{ c: HTMLCanvasElement; s: Shot }>, part: Eye['part']): Promise<string[]> => {
    const all = new Map<string, { label: string; keys: Set<string> }>(), end = performance.now() + 25_000, there = new Set([...table.keys()]), out: string[] = [], none: string[] = []; let left = 0;
    shadows(false); const base = await take(part, WIDE), a = pixels(base.c), f = base.s;
    for (const r of Object.values(x.visit.runs)) for (const [id, n] of Object.entries(graphIn(r.part)?.nodes ?? {})) { const key = `${r.id}/${id}`; if (!(n.use === THREE ? there.has(key) : DRAWS.has(n.use) && (studio.drawnAs(r.id, id) || there.has(key)))) continue; const at = `${r.part}/${id}`, q = all.get(at) ?? { label: `${at} (${n.name ? `"${n.name}", ` : ''}${LIBRARY[n.use]?.name ?? n.use})`, keys: new Set<string>() }; q.keys.add(key); all.set(at, q); }
    for (const q of all.values()) {
      if (performance.now() > end || out.length + none.length >= 24) { left++; continue; }
      studio.hide(q.keys as Set<never>); table.hide(q.keys as Set<never>); const b = await take(part, WIDE); studio.hide(new Set()); table.hide(new Set());
      const l = differs(a, pixels(b.c)); if (!l) { none.push(q.label); continue; }
      out.push(`Seen: ${q.label}: ${boxText({ x: f.x + l.x0 / f.scale, y: f.y + l.y0 / f.scale, w: (l.x1 - l.x0) / f.scale, h: (l.y1 - l.y0) / f.scale })}${f.frame.mm ? ' mm' : ''}`);
    }
    shadows(true); return [...(all.size ? [] : ['Things: no shape, text, picture or model is drawn here']), ...out, ...(none.length ? [`Drawn, but not seen here (covered, outside, or see-through): ${none.join(', ')}`] : []), ...(left ? [`${left} more were not looked at: take a part`] : [])];
  };
  /** Around everything that is not the same in both. */
  const differs = (a: ReturnType<typeof pixels>, z: ReturnType<typeof pixels>) => {
    const by = new Uint8Array(a.width * a.height), v = new Int32Array(by.length); for (let i = 0; i < v.length; i++) { by[i] = Math.max(Math.abs(a.data[i * 4]! - z.data[i * 4]!), Math.abs(a.data[i * 4 + 1]! - z.data[i * 4 + 1]!), Math.abs(a.data[i * 4 + 2]! - z.data[i * 4 + 2]!)); v[i] = by[i]! > 10 ? 1 : 0; }
    // A thing that is gone also changes shades far away from it, as its shadow and the light do: they differ less than the thing itself.
    const q = areas(v, a.width, a.height), top = q.list.map(() => 0); q.of.forEach((k, i) => { if (k >= 0 && by[i]! > top[k]!) top[k] = by[i]!; }); const most = Math.max(0, ...top.filter((_, k) => q.list[k]!.n > 3)), l = q.list.filter((x, k) => x.n > 3 && top[k]! >= most / 2);
    return l.length ? { x0: Math.min(...l.map(q => q.x0)), y0: Math.min(...l.map(q => q.y0)), x1: Math.max(...l.map(q => q.x1)) + 1, y1: Math.max(...l.map(q => q.y1)) + 1 } : null;
  };
  const large = async (x: PlayOut, at: number, e: Eye): Promise<Shown> => {
    const out = p.room.outputs[e.output]!, says: string[] = [], isTable = out.kind === 'table', cam = e.camera ? await camera(x, e) : null, where = cam?.name ?? out.name, take = (part: Eye['part'], width: number) => (cam ? ofScreen(e.output, x, { name: cam.name, width: cam.width, height: cam.height }, part, width, cam) : out.kind === 'screen' || out.kind === 'sender' ? ofScreen(e.output, x, out, part, width) : ofTable(x, part, width));
    if (isTable && !cam && !wants) throw new Error('Nothing is wired to the table, so it is empty.');
    let part = e.part;
    if (e.around) {
      // Drawn with it and without it: what changes is the place where it is seen, whatever moves, bends or copies it.
      shadows(false); const { graph, node, space } = e.around, use = (graph === 'root' ? p.root : p[graph.startsWith('block:') ? 'blocks' : 'pucks'][graph.slice(graph.indexOf(':') + 1)]?.graph)?.nodes[node]?.use ?? '', name = `${graph}/${node}`, /* First the picture: what is drawn is known only then. */ w = await take(undefined, 960), keys = new Set(use.startsWith('block:') || use.startsWith('puck:') ? studio.keysOf(use) : studio.keysOf(graph, node)), runs = Object.values(x.visit.runs).filter(r => r.part === (use.startsWith('block:') || use.startsWith('puck:') ? use : graph)).map(r => r.id), tkeys = new Set(table.keys().filter(k => runs.some(r => k === `${r}/${node}` || use.includes(':') && k.startsWith(`${r}/`))));
      /* Without the thing the rest must stay where it is. */ if (cam) cam.held = true;
      studio.hide(keys); table.hide(tkeys); const b = await take(undefined, 960); studio.hide(new Set()); table.hide(new Set()); shadows(true);
      const l = differs(pixels(w.c), pixels(b.c)); if (!l) throw new Error(`${name} is not seen in ${where} at this moment: the picture is the same without it. Is it covered, outside, transparent, or in a block that does not play now?`);
      const { x0: X0, y0: Y0, x1: X1, y1: Y1 } = l, f = w.s, box = { x: f.x + X0 / f.scale, y: f.y + Y0 / f.scale, w: (X1 - X0) / f.scale, h: (Y1 - Y0) / f.scale }, least = f.frame.h * 0.03;
      says.push(`${name} is seen here: ${boxText(box)}${f.frame.mm ? ' mm' : ''}`);
      const width = Math.max(box.w * (1 + 2 * space), least), height = Math.max(box.h * (1 + 2 * space), least); part = { x: box.x + box.w / 2, y: box.y + box.h / 2, width, height };
    }
    const { c, s, less } = await take(part, e.width); if (cam) cam.held = true; says.unshift(...shows(s, `${where}, ${(at / 1000).toFixed(1)} s`), ...(less !== null ? [`Smaller than you asked: ${less}. A larger part gives a larger picture`] : []));
    if (e.things) says.push(...await seenThings(x, take, part));
    let end = c;
    if (e.beside) { const q = await picture(e.beside.file); try { const r = beside(c, q, s, e.beside); end = r.c; says.push(...r.says); } finally { q.end(); } } else says.push(measured(c, !!part));
    return { says, png: packed(end), width: end.width, height: end.height };
  };
  const listed: { t: number; things: Thing[]; cut: boolean; taken: number; said: string[] }[] = []; let heard: string[] = [];
  const eyes: Eyes = {
    hands: () => { const l = said.splice(0); if (o.things) for (const h of l) if (h.kind === 'press') heard.push(`${h.node}.${h.pin}`); return l; },
    // Not each one: nothing on a screen is lost, and a long wait does not take its whole time.
    async image(_, x, at) { const was = swum(x).map(l => l.n); if (first) { first = false; await ready(x); last = at; return; } /* A finger that comes down or lifts in an image that is not drawn would never have been there. */ if (at - last < step && !x.touches.some(e => e.kind !== 'finger' || e.phase !== 'move')) return; last = at; const began = performance.now(); await draw(x); /* While a picture is on its way here, the page draws no other: the next image would be lost, and the time in it. */ if (swims) await until(() => swum(x).every((l, i) => l.n > (was[i] ?? 0) || !l.image && !!l.why && !/prepared/.test(l.why)), 900); step = performance.now() - began > 40 ? swims ? /* a Flock leaves out what is longer than 0.25 s */ 200 : 250 : o.quick ? 125 : 60; },
    async look(_, x, at) {
      await ready(x);
      if (o.things) { listed.push({ t: at, ...await table.things() ?? { things: [], cut: true }, taken: taken.splice(0).length, said: heard.splice(0) }); return; }
      if (o.eye) { newest = x; if (++nth === total) shown = await large(x, at, o.eye).catch((e: unknown): Shown => ({ says: [], refused: e instanceof Error ? e.message : String(e) })); return; }
      // The screens first: there is room for a few only.
      for (const [id, o] of [...out].sort(([, a], [, b]) => Number(a.kind === 'sender') - Number(b.kind === 'sender'))) {
        if (o.kind !== 'screen' && o.kind !== 'sender' || tiles.length >= MANY) continue;
        const c = await screen(id, x, o), name = `${o.name}, ${(at / 1000).toFixed(1)} s`; seen.add(id); tiles.push({ name, canvas: c, says: measured(c) });
      }
    },
  };
  const text = await simulate(p, o.script, { eyes, maxMs: o.maxMs, now: () => performance.now(), ...(o.tables && { tables: o.tables }), ...(o.folders && { folders: o.folders }) }).catch((e: unknown) => { throw e instanceof Error ? e : new Error(String(e)); });
  if (o.things) return { text, listed, problems: [...faults] };
  if (o.eye) return { ...(shown as Shown | null ?? { refused: `${newest ? 'The visit stopped before its last look' : 'The visit stopped before a look'}, so there is no picture.\n${text}` }), text, problems: [...faults], ...drawn() };
  (window as unknown as { tiles: Tile[] }).tiles = tiles;
  return { text, table: wants ? { width: Math.round(size.width * k), height: Math.round(size.height * k) } : null, says: tiles.map(x => `${x.name}: ${x.says}`), problems: [...faults], ...drawn() };
}
let tableSays: string | null = null, tableBytes = 0;
/** All of them on one sheet, with the photograph of the table that only the window can take. */
async function sheet(photo: string | null): Promise<string | null> {
  const { tiles } = window as unknown as { tiles: Tile[] };
  if (photo) { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${photo}`)).blob()), c = document.createElement('canvas'); c.width = WIDE; c.height = Math.round(WIDE * i.height / i.width); c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height); tableSays = measured(c); tiles.push({ name: 'The table, at the end', canvas: c, says: '' }); }
  if (!tiles.length) return null;
  const across = tiles.length > 1 ? 2 : 1, high = Math.max(...tiles.map(t => t.canvas.height)) + 24, c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = across * (WIDE + 8) + 8; c.height = Math.ceil(tiles.length / across) * high + 8;
  g.fillStyle = '#555'; g.fillRect(0, 0, c.width, c.height); g.font = '14px sans-serif';
  tiles.forEach((t, i) => { const x = 8 + (i % across) * (WIDE + 8), y = Math.floor(i / across) * high; g.fillStyle = '#fff'; g.fillText(t.name.slice(0, 60), x, y + 17); g.drawImage(t.canvas, x, y + 24); });
  return c.toDataURL('image/png').split(',')[1]!;
}
Object.assign(window, { opened: until(() => open.size === 2, 10_000), lookAt: (o: Parameters<typeof look>[0] & { picture?: PictureAsk }) => { running = (o.picture ? pictureOf(o.picture) : look(o)).catch((e: unknown) => ({ refused: e instanceof Error ? e.message : String(e) })); return until2(running); }, photoed: (png: string | null) => { const w = wanted; wanted = null; w?.got(png); return until2(running); }, sheet, tableSays: () => tableSays && `The table, at the end: ${tableSays}${tableBytes ? `. All of it: ${cardText(tableBytes)} on the graphics card` : ''}` });
