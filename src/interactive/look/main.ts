// What a model sees of its own work: a visit is played here on a copy, in a closed page that is thrown away, and pictures of the screens are taken (tool `see` of ix-mcp).
// The piece may have code that nobody has accepted. It runs only in the two frames, which have no origin (sandbox without allow-same-origin): they reach neither this page nor a file, and get what `read` gives. All that is measured, drawn together and written as PNG is done here.
// One image after the other, as fast as they are drawn: a slow PC gives the same pictures as a quick one.
import type { Hand, Layer, PlayOut, Project } from '@artlux/ix-contracts';
import type { Eyes, Move } from '@artlux/ix-mcp/simulate';
import { simulate } from '@artlux/ix-mcp/simulate';
import { createGiver, namesIn } from '@artlux/ix-scene/try-files';
import { createStudioLink, HELLO, PORT } from '@artlux/ix-scene/studio-link';
import { createTableLink, HELLO as TABLE_HELLO, PORT as TABLE_PORT } from '@artlux/ix-scene/table-link';

const WIDE = 480, MANY = 6, READY_MS = 20_000, HOLD_MS = 20_000, sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
let read: ReturnType<typeof createGiver> = async () => { throw new Error('Nothing is played yet.'); };
/** A frame hears only the names that the piece itself says. */
let names: string[] = [];
const files = { list: async (folder: string) => names.flatMap(n => (n.startsWith(`${folder}/`) ? [n.slice(folder.length + 1)] : [])), read: (f: string) => read(f) };
const until = async (f: () => boolean, ms: number) => { const end = performance.now() + ms; while (!f()) { if (performance.now() > end) return false; await sleep(2); } return true; };
let said: Hand[] = [], waiting: readonly string[] = [], tableDrawn = { ready: false, waiting: [] as readonly string[] }, wants = false;
const faults = new Set<string>(), /* Some of it comes from the frames: short, and not many. */ fault = (t: string) => { if (faults.size < 20) faults.add(t.slice(0, 300)); }, hands = (h: readonly object[]) => { said.push(...h as Hand[]); }, problems = (l: readonly { text: string }[]) => { for (const p of l) fault(p.text); };
const studio = createStudioLink({ files, hands, table: () => wants, problems, drawn: d => { waiting = d.waiting; }, dead: () => { fault('The page that draws has stopped: something in it is far too heavy.'); } });
const table = createTableLink({ files, hands, problems, drawn: d => { tableDrawn = { ready: d.ready, waiting: d.waiting }; }, dead: () => { fault('The page of the table has stopped: something in it is far too heavy.'); } });
const open = new Set<string>();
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
function measured(c: HTMLCanvasElement): string {
  const { width: w, height: h } = c, px = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data, count = new Map<number, number>();
  for (let i = 0; i < px.length; i += 4) { const k = (px[i]! >> 4) << 8 | (px[i + 1]! >> 4) << 4 | px[i + 2]! >> 4; count.set(k, (count.get(k) ?? 0) + 1); }
  const [ground, n] = [...count].reduce((a, b) => (b[1] > a[1] ? b : a)), all = w * h, hex = `#${ground.toString(16).padStart(3, '0')}`;
  if (n > all * 0.999) return `NOTHING TO SEE: all of it is ${hex === '#000' ? 'black' : hex}`;
  let l = w, r = 0, t = h, b = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (Math.abs((px[i]! >> 4) - (ground >> 8)) > 1 || Math.abs((px[i + 1]! >> 4) - (ground >> 4 & 15)) > 1 || Math.abs((px[i + 2]! >> 4) - (ground & 15)) > 1) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; } }
  const p = (v: number, of: number) => Math.round(v / of * 100), edges = [l <= 1 && 'left', r >= w - 2 && 'right', t <= 1 && 'top', b >= h - 2 && 'bottom'].filter(Boolean);
  return r < l ? `the ground ${hex} with faint shades` : `the most frequent colour is ${hex}, ${p(n, all)} % of the picture; all else lies from ${p(l, w)} to ${p(r + 1, w)} % across and ${p(t, h)} to ${p(b + 1, h)} % down${edges.length ? `, and reaches the edge: ${edges.join(', ')}` : ''}`;
}

async function look(o: { project: Project; script: Move[]; maxMs: number }): Promise<unknown> {
  read = createGiver(JSON.stringify(o.project)); names = namesIn(o.project);
  const p = o.project, out = Object.entries(p.room.outputs), t = out.find(([, x]) => x.kind === 'table')?.[1], node = Object.entries(p.root.nodes).find(([, n]) => n.use === 'artlux/table@1')?.[0], size = t?.kind === 'table' ? { width: t.widthMm, height: t.heightMm } : { width: 1660, height: 930 };
  wants = !!t && p.root.wires.some(w => w.to[0] === node);
  // Its picture has the form of the table, or what lies at the edge is cut.
  const frame = document.getElementById('table')!, k = Math.min(innerWidth / size.width, innerHeight / size.height); Object.assign(frame.style, { width: `${size.width * k}px`, height: `${size.height * k}px` });
  if (!await until(() => open.size === 2, 10_000)) throw new Error('The page that draws did not open.');
  studio.start({ strict: true }); table.start({ points: 'app', strict: true });
  const codes = (x: PlayOut) => Object.values(x.visit.runs).flatMap(r => { const g = r.part === 'root' ? p.root : r.part.startsWith('block:') ? p.blocks[r.part.slice(6)]?.graph : undefined; return Object.entries(g?.nodes ?? {}).filter(([, n]) => n.use === 'artlux/three@1' && n.set?.Space !== 'Table').map(([id]) => [r.id, id] as const); });
  const draw = async (x: PlayOut) => { for (const [run, id] of codes(x)) studio.look(run, id, 64); if (wants) { table.project(p, size, ['bottom']); table.image(x); } studio.project(p, size); studio.image(x); if (!await until(() => studio.behind === 0 && (!wants || table.behind === 0), HOLD_MS)) fault('One image took longer than 20 s.'); await sleep(0); };
  const ready = async (x: PlayOut) => { const end = performance.now() + READY_MS; for (;;) { await draw(x); if (!waiting.length && (!wants || tableDrawn.ready && !tableDrawn.waiting.length) || performance.now() > end) { if (waiting.length || wants && (!tableDrawn.ready || tableDrawn.waiting.length)) fault(`Not ready after ${READY_MS / 1000} s, so it is not in the picture: ${[...waiting, ...tableDrawn.waiting, ...(wants && !tableDrawn.ready ? ['the table'] : [])].slice(0, 6).join(', ')}`); return; } await sleep(20); } };
  const tiles: Tile[] = [], seen = new Set<string>(); let last = -Infinity, step = 60, first = true;

  const screen = async (id: string, x: PlayOut, o: Extract<Project['room']['outputs'][string], { kind: 'screen' }>): Promise<HTMLCanvasElement> => {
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
  const eyes: Eyes = {
    hands: () => said.splice(0),
    // Not each one: nothing on a screen is lost, and a long wait does not take its whole time.
    async image(_, x, at) { if (first) { first = false; await ready(x); last = at; return; } /* A finger that comes down or lifts in an image that is not drawn would never have been there. */ if (at - last < step && !x.touches.some(e => e.kind !== 'finger' || e.phase !== 'move')) return; last = at; const began = performance.now(); await draw(x); step = performance.now() - began > 40 ? 250 : 60; },
    async look(_, x, at) {
      await ready(x);
      for (const [id, o] of out) {
        if (o.kind !== 'screen' || tiles.length >= MANY) continue;
        const c = await screen(id, x, o), name = `${o.name}, ${(at / 1000).toFixed(1)} s`; seen.add(id); tiles.push({ name, canvas: c, says: measured(c) });
      }
    },
  };
  const text = await simulate(p, o.script, { eyes, maxMs: o.maxMs, now: () => performance.now() }).catch((e: unknown) => { throw e instanceof Error ? e : new Error(String(e)); });
  (window as unknown as { tiles: Tile[] }).tiles = tiles;
  return { text, table: wants ? { width: Math.round(size.width * k), height: Math.round(size.height * k) } : null, says: tiles.map(x => `${x.name}: ${x.says}`), problems: [...faults] };
}
let tableSays: string | null = null;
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
Object.assign(window, { opened: until(() => open.size === 2, 10_000), lookAt: (o: Parameters<typeof look>[0]) => look(o).catch((e: unknown) => ({ refused: e instanceof Error ? e.message : String(e) })), sheet, tableSays: () => tableSays && `The table, at the end: ${tableSays}` });
