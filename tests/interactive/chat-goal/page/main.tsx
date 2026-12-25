// The eye: the room of kit/world.ts, played here in the page beside the two pages that really draw. One image after the other: the next one is played when this one is drawn,
// so a slow PC gives the same result as a quick one.
import type { Hand, Layer, PlayOut, Project, Value } from '@artlux/ix-contracts';
import type { Untimed } from '@artlux/ix-puck';
import { createStudioLink, HELLO, PORT } from '../../../../packages/ix-scene/src/studio-page/link.ts';
import { createTableLink, HELLO as TABLE_HELLO, PORT as TABLE_PORT } from '../../../../packages/ix-scene/src/table-page/link.ts';
import { World } from '../kit/world.ts';
import type { WorldOptions } from '../kit/world.ts';

const q = new URLSearchParams(location.search), sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms)), WIDE = 480;
const files = { list: async () => await (await fetch('/files/assets/')).json() as string[], read: async (f: string) => { const r = await fetch(`/files/${f}`); if (!r.ok) throw new Error(`"${f}" is not there.`); return new Uint8Array(await r.arrayBuffer()); } };
let world: World | null = null, size = { width: 1660, height: 930 }, hasTable = false, wantsTable = false, eyes = new Map<string, number>(), waiting: string[] = [], tableDrawn = { ready: false, waiting: [] as string[] }, dead = 0;
const said: string[][] = [[], []];
const hands = (h: Untimed[]) => world?.give(h as Omit<Hand, 't'>[]);
const studio = createStudioLink({ files, hands, table: () => wantsTable, problems: p => { said[0] = p.map(x => x.text); for (const x of p) world?.faults.add(x.text); }, drawn: d => { waiting = [...d.waiting]; }, dead: () => { dead++; } });
const table = createTableLink({ files, hands, problems: p => { said[1] = p.map(x => x.text); for (const x of p) world?.faults.add(x.text); }, drawn: d => { tableDrawn = { ready: d.ready, waiting: [...d.waiting] }; }, dead: () => { dead++; } });
const until = async (f: () => boolean, ms: number) => { const end = performance.now() + ms; while (!f()) { if (performance.now() > end) return false; await sleep(2); } return true; };
/** Of the root and of the blocks that run: everything with own code, so that it runs and can say something. */
const codes = (p: Project, out: PlayOut) => Object.values(out.visit.runs).flatMap(r => { const g = r.part === 'root' ? p.root : r.part.startsWith('block:') ? p.blocks[r.part.slice(6)]?.graph : undefined; return Object.entries(g?.nodes ?? {}).filter(([, n]) => n.use === 'artlux/three@1' && n.set?.Space !== 'Table').map(([id]) => `${r.id}/${id}`); });
async function draw(p: Project, out: PlayOut): Promise<void> {
  for (const k of codes(p, out)) { const [run, node] = k.split('/'); studio.look(Number(run), node!, 64); }
  for (const [k, w] of eyes) { const [run, node] = k.split('/'); studio.look(Number(run), node!, w); }
  if (wantsTable) { table.project(p, size, ['bottom']); table.image(out); }
  studio.project(p, size); studio.image(out);
  if (!await until(() => studio.behind === 0 && (!wantsTable || table.behind === 0), 30_000)) world?.faults.add('The page that draws did not answer for 30 s.');
  // `gave` and `press` come on the same port, a moment later.
  await sleep(0);
}
const load = async (f: string): Promise<CanvasImageSource & { width: number; height: number } | null> => { try { return await createImageBitmap(new Blob([await files.read(f) as BlobPart])); } catch { return null; } };
const images = new Map<string, ReturnType<typeof load>>();
const image = (f: string) => { let i = images.get(f); if (!i) images.set(f, i = load(f)); return i; };
async function film(file: string, ms: number): Promise<HTMLVideoElement | null> {
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = URL.createObjectURL(new Blob([await files.read(file).catch(() => new Uint8Array()) as BlobPart], { type: 'video/mp4' }));
  if (!await until(() => v.readyState >= 1 || !!v.error, 8000) || v.error) return null; v.currentTime = Math.min(ms / 1000, Math.max(0, v.duration - 0.05)); await until(() => !v.seeking && v.readyState >= 2, 5000); return v;
}
const app = {
  async open(p: Project, o: Omit<WorldOptions, 'draw'>) {
    eyes = new Map(); waiting = []; said[0] = []; said[1] = []; tableDrawn = { ready: false, waiting: [] };
    const t = Object.values(p.room.outputs).find(x => x.kind === 'table'); hasTable = !!t; if (t?.kind === 'table') size = { width: t.widthMm, height: t.heightMm };
    const node = Object.entries(p.root.nodes).find(([, n]) => n.use === 'artlux/table@1')?.[0]; wantsTable = hasTable && p.root.wires.some(w => w.to[0] === node);
    studio.start({ strict: true }); table.start({ points: 'app', strict: true });
    // A table without a wire is never drawn: what lies there is still the table of the project before.
    frames[1]!.style.visibility = wantsTable ? 'visible' : 'hidden';
    world = new World(p, { ...o, draw }); await world.start();
    // Shaders are compiled and models are read once. The clock stands still meanwhile.
    const end = performance.now() + 25_000; for (;;) { await draw(p, world.out); if (!waiting.length && (!wantsTable || tableDrawn.ready && !tableDrawn.waiting.length) || performance.now() > end) break; await sleep(30); }
    await world.wait(100);
  },
  async call(name: string, args: unknown[]) { return await (world as unknown as Record<string, (...a: unknown[]) => unknown>)[name]!(...args) ?? null; },
  heard: () => world!.heard.splice(0), dead: () => dead,
  /** What stands on a screen now, `WIDE` pixels wide, as numbers 0 to 255: r, g, b, r, … */
  async see(output: string): Promise<{ width: number; height: number; png: string } | null> {
    const p = world!.project, [id, o] = Object.entries(p.room.outputs).find(([, x]) => x.name === output) ?? []; if (!id || !o || o.kind === 'table') return null;
    const strip = o.kind === 'strip', layers: Layer[] = strip ? world!.out.room.sampled?.[id]?.layers ?? [] : [...(world!.out.room.screens[id] ?? []), ...Object.values(world!.out.room.pieces?.[id] ?? {}).flat()], w = WIDE, h = strip ? 270 : Math.round(WIDE * o.height / o.width), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true })!; g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const scenes = layers.flatMap(l => (l.picture.kind === 'scene' ? [`${l.picture.run}/${l.picture.node}`] : []));
    // Newer than now, and whole. A picture from a file comes later, and nobody says when: so there is a moment more for it. The picture comes on its own, after `drawn`.
    if (scenes.length) { const n = new Map<string, number>(); for (const k of scenes) eyes.set(k, WIDE); const looks = () => scenes.map(k => { const [run, node] = k.split('/'); return studio.look(Number(run), node!, WIDE); });
      for (const [i, l] of looks().entries()) n.set(scenes[i]!, l.n);
      const begun = performance.now(), end = begun + 15_000, least = /assets\//.test(JSON.stringify(p.root)) ? 700 : 0; let fresh = 0; while ((fresh < 2 || performance.now() - begun < least) && performance.now() < end) { await draw(p, world!.out); await until(() => looks().every((l, i) => l.image && l.n > n.get(scenes[i]!)! || l.why && !/prepared/.test(l.why)), 600); const now = looks(); if (now.every(l => l.image) && !waiting.length) fresh++; for (const [i, l] of now.entries()) n.set(scenes[i]!, l.n); if (now.every(l => !l.image && l.why && !/prepared/.test(l.why))) break; } }
    for (const l of layers) {
      const x = l.picture; g.globalAlpha = l.opacity; if (!l.opacity) continue;
      if (x.kind !== 'fill' && !l.over && x.kind !== 'scene') { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); }
      const m = l.transform?.m, put = (i: CanvasImageSource, iw: number, ih: number) => { g.save(); if (m) { g.translate(w / 2, h / 2); g.transform(m[0]!, m[2]!, m[8]!, m[10]!, m[12]! * h / 1000, m[14]! * h / 1000); g.translate(-w / 2, -h / 2); } const s = Math.min(w / iw, h / ih); g.drawImage(i, (w - iw * s) / 2, (h - ih * s) / 2, iw * s, ih * s); g.restore(); };
      if (x.kind === 'fill') { g.fillStyle = `rgb(${x.colour.r * 255} ${x.colour.g * 255} ${x.colour.b * 255})`; g.fillRect(0, 0, w, h); }
      else if (x.kind === 'image') { const i = await image(x.file); if (i) put(i, i.width, i.height); }
      else if (x.kind === 'film') { const v = await film(x.file, x.time); if (v) { put(v, v.videoWidth, v.videoHeight); URL.revokeObjectURL(v.src); } }
      else if (x.kind === 'scene') { const s = studio.look(x.run, x.node, WIDE); if (s.image) { const t = document.createElement('canvas'); t.width = s.w; t.height = s.h; t.getContext('2d')!.drawImage(s.image, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h); put(t, s.w, s.h); } }
    }
    g.globalAlpha = 1; eyes.clear();
    return { width: w, height: h, png: c.toDataURL('image/png') };
  },
  size: () => size,
};
Object.assign(window, { app });
const frames = ([['studio', HELLO, PORT, studio], ['table', TABLE_HELLO, TABLE_PORT, table]] as const).map(([name, hello, port, link]) => {
  const f = document.createElement('iframe'), url = q.get(name)!; f.src = url; document.body.append(f);
  addEventListener('message', e => { if (e.data !== hello || e.source !== f.contentWindow || e.origin !== new URL(url).origin) return; const c = new MessageChannel(); f.contentWindow!.postMessage(port, e.origin, [c.port2]); link.connect(c.port1); });
  return f;
});
void (null as Value);
Object.assign(window, { ready: true });
