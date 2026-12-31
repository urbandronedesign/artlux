// The pictures of the help patches, lessons and templates that draw: evaluated here, drawn by ix-draw in a hidden window, laid on sheets for one's own eyes. It also fails on what a drawer says.
//   node tests/interactive/help-look.mts <folder for the sheets> [word in the title …]      recipes-sdf: the whole scenes of that file of the skill instead
// Films and images are the ones of the help, four images a second: a filter is only judged on what it is for.
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { drawn, nothingDrawn } from '@artlux/ix-graph';
import { clockLater, foldersOf, FORMAT, libraryPins, readCsv } from '@artlux/ix-contracts';
import type { Drawn, Picture, Project, Value } from '@artlux/ix-contracts';
import { playFrame, startPlay, TEST_TABLE } from '@artlux/ix-play';
import { applyEdits, pasteNodes, readScene, sceneSpot } from '@artlux/ix-project';
import { HELP, LESSONS, TEMPLATES } from '../../packages/ix-help/src/index.ts';

// Drawn by the processor, as every test (IX_ANGLE=default: on the card, one test at a time). So only the images that are looked at are drawn, except where a node needs those before.
const MORNING = { ms: 36_600_000, day: 3, date: '2026-07-15' };
const MEMORY = /artlux\/(feedback|frame-difference|reaction-diffusion)-fx@|artlux\/(shader|move-points|touch-places|model-parts|particle-system)@/;
const [folder, ...words] = process.argv.slice(2); if (!folder) throw new Error('Where shall the sheets go?');
const EMPTY: Project = { format: FORMAT, name: 'P', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: FORMAT, outputs: {} } };
const templates = TEMPLATES.map(t => { const r = applyEdits(EMPTY, t.edits, libraryPins); if (!r.ok) throw new Error(t.name); return { title: `Template: ${t.name}`, project: r.project }; });
const recipes = words.filter(w => w.startsWith('recipes-')).flatMap(w => readFileSync(new URL(`../../packages/ix-code/skill/node-scenes/${w}.md`, import.meta.url), 'utf8').replace(/\r\n/g, '\n').split(/^(?=## )/m).slice(1)).filter(part => part.includes('```json\n{')).map(part => {
  const title = /^## (.+)/.exec(part)![1]!, text = [...part.matchAll(/```json\n([^]*?)```/g)].map(m => m[1]!).find(t => t.startsWith('{'))!, clip = readScene(text, { project: EMPTY }); if (!('clip' in clip)) throw new Error(`${title}: ${JSON.stringify(clip)}`);
  const e = pasteNodes(EMPTY, 'root', clip.clip, sceneSpot(EMPTY, 'root', clip.clip), libraryPins), r = Array.isArray(e) ? applyEdits(EMPTY, e, libraryPins) : { ok: false as const }; if (!r.ok) throw new Error(title); return { title, project: r.project };
});
const all = recipes.length ? recipes : [...templates, ...LESSONS, ...Object.values(HELP)].filter(h => !words.length || words.some(w => h.title.toLowerCase().includes(w.toLowerCase())));
const { open } = createRequire(import.meta.url)('../../packages/ix-draw/test/window.cjs'), w = await open('index.html'), root = new URL('../../packages/ix-help/', import.meta.url);
const assets: Record<string, string> = Object.fromEntries(readdirSync(new URL('assets', root), { recursive: true }).map(String).filter(f => /\.(glb|png|jpg|svg|mp4)$/.test(f)).map(f => [`assets/${f.replaceAll('\\', '/')}`, readFileSync(new URL(`assets/${f}`, root)).toString('base64')]));
const files = readdirSync(new URL('assets', root), { recursive: true }).map(f => `assets/${String(f).replaceAll('\\', '/')}`), folders = foldersOf(files), tables = Object.fromEntries(files.filter(f => f.endsWith('.csv')).map(f => [f, readCsv(readFileSync(new URL(f, root)), f)]));
/** The kinds that a node gives as its picture. */
const isPicture = (v: unknown): v is Picture => !!v && typeof v === 'object' && 'kind' in v && ['scene', 'film', 'image', 'fill', 'stack', 'mix', 'placed'].includes(String(v.kind));
/** Its own picture is the end; else it is what arrives: at a Screen, a Preview, a strip. */
const pictured = (use: string) => libraryPins(use, {})?.out.some(o => o.name === 'Picture') === true && use !== 'artlux/preview@1';
let bad = 0, sheet = 0; const cells: { title: string; url: string }[] = [];
const flush = async () => { if (!cells.length) return; w.save(`${folder}/sheet-${String(++sheet).padStart(2, '0')}.png`, await w.run(async (cells: { title: string; url: string }[]) => {
  const W = 480, H = 270, B = 20, c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = W * 4; c.height = (H + B) * Math.ceil(cells.length / 4); g.fillStyle = '#16181c'; g.fillRect(0, 0, c.width, c.height); g.font = '13px sans-serif';
  for (const [i, x] of cells.entries()) { const im = new Image(); im.src = x.url; await im.decode(); const X = i % 4 * W, Y = Math.floor(i / 4) * (H + B), k = Math.min(W / im.width, H / im.height); g.drawImage(im, X + (W - im.width * k) / 2, Y, im.width * k, im.height * k); g.fillStyle = '#c8ccd4'; g.fillText(x.title, X + 4, Y + H + 14); }
  return c.toDataURL('image/png');
}, cells.splice(0))); };
try {
  await w.run((assets: Record<string, string>) => {
    const real = window.fetch; window.fetch = (async (u: string) => { const k = String(u).replace(/^\//, ''); return assets[k] ? new Response(Uint8Array.from(atob(assets[k]!), x => x.charCodeAt(0))) : real(u); }) as typeof fetch;
    const { ix } = window as any, all: Record<string, Promise<void> | undefined> = {}, ready: Record<string, HTMLCanvasElement[]> = {}, films: Record<string, { c: HTMLCanvasElement; film: any }> = {};
    const bytes = (f: string) => URL.createObjectURL(new Blob([Uint8Array.from(atob(assets[f]!), x => x.charCodeAt(0))], { type: f.endsWith('mp4') ? 'video/mp4' : 'image/*' }));
    const copy = (x: CanvasImageSource, w: number, h: number) => { const c = document.createElement('canvas'), k = Math.min(1, 960 / w); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d')!.drawImage(x, 0, 0, c.width, c.height); return c; };
    const once = (v: HTMLVideoElement, what: string) => new Promise((ok, no) => { v.addEventListener(what, ok, { once: true }); v.addEventListener('error', () => no(new Error('a film cannot be read')), { once: true }); });
    // What a patch names is read before it plays: a leaf is asked for at once, and cannot wait.
    ix.read = (list: string[]) => Promise.all(list.map(f => all[f] ??= (async () => {
      if (!f.endsWith('mp4')) { const im = new Image(); im.src = bytes(f); await im.decode(); ready[f] = [copy(im, im.naturalWidth, im.naturalHeight)]; return; }
      const v = document.createElement('video'); v.muted = true; v.src = bytes(f); await once(v, 'loadeddata'); ready[f] = [];
      for (let i = 0; i < 32; i++) { const there = once(v, 'seeked'); v.currentTime = i / 4 + 0.02; await there; ready[f].push(copy(v, v.videoWidth, v.videoHeight)); }
    })()));
    ix.more.leaf = (p: { kind: string; time?: number; file?: string }) => {
      const l = ready[p.file ?? '']; if (!l) return null; const from = l[Math.floor(((p.time ?? 0) % 8000) / 250) % l.length]!, x = films[p.file!] ??= (() => { const c = copy(from, from.width, from.height), film = new ix.THREE.CanvasTexture(c); film.colorSpace = ix.THREE.SRGBColorSpace; return { c, film }; })();
      x.c.getContext('2d')!.drawImage(from, 0, 0); x.film.needsUpdate = true; return { texture: x.film, width: from.width, height: from.height };
    };
  }, assets);
  for (const h of all) {
    await w.run((list: string[]) => (window as any).ix.read(list).then(() => {}), [...new Set([...JSON.stringify(h.project).matchAll(/assets\/[\w-]+\.(?:mp4|jpg|png)/g)].map(m => m[0])), ...[...JSON.stringify(h.project).matchAll(/"Folder":"([^"]+)"/g)].flatMap(m => folders[m[1]!] ?? [])]);
    let { play, out } = startPlay(h.project, 0, { table: TEST_TABLE, clock: MORNING, folders, tables }), told = nothingDrawn();
    const ends = Object.keys(h.project.root.nodes).filter(id => !h.project.root.wires.some(w => w.from[0] === id)), wanted = () => ends.flatMap(id => { const v = out.values[`0/${id}`]; return pictured(h.project.root.nodes[id]!.use) ? [v?.Picture] : [...Object.entries(h.project.root.wires).filter(([, w]) => w.to[0] === id && w.to[1] === 'Picture').map(([, w]) => out.values[`0/${w.from[0]}`]?.[w.from[1]])]; }).filter(isPicture);
    // A ThreeJS is drawn by the program for code, not by ix-draw.
    if (!wanted().some(p => p.kind === 'scene' && h.project.root.nodes[p.node]?.use !== 'artlux/three@1')) continue;
    // Two seconds and a half (not a second apart: a wheel with four arms would look the same), the last one image by image: a Feedback needs what was before.
    const at = [1600, 2550], said = new Set<string>(), all = Object.values(h.project.root.nodes).some(n => MEMORY.test(n.use)) || h.project.root.wires.some(w => w.to[1] === 'Clear');
    // A patch for a floor: three people who walk about, as the page Controls lets them.
    const people = (t: number) => (h.show === 'people' ? { people: { Floor: { width: 6.4, height: 3.6, heard: true, people: [1, 2, 3].map(id => ({ id, x: Math.sin(t / 3000 + id * 2) * 1.6, y: Math.cos(t / 4000 + id), speed: 1, direction: 90 * id })) } } } : {});
    for (let k = 1; k <= 156; k++) {
      const t = k * 1000 / 60; ({ play, out } = playFrame(play, { t, touch: [], hands: [], clock: clockLater(MORNING, t), folders, tables, ...people(t) }));
      const vs = [...new Map(wanted().map(p => [JSON.stringify(p), p])).values()].slice(0, 2), keys = vs.flatMap(p => (p.kind === 'scene' ? [`${p.run}/${p.node}`] : [])), d = drawn(out.values, { values: vs as unknown as Value[], keys }, told, out.visit.now); told = d.state;
      const shoot = at.some(a => Math.abs(a - t) < 9), first = k === 1, r = !all && !shoot && !first ? (await w.run((list: Drawn[], gone: string[]) => { (window as any).ix.drawer.tell(list, gone); }, d.changed, d.gone), { said: [], urls: [] }) : await w.run(async (list: Drawn[], gone: string[], keys: string[], t: number, shoot: boolean) => {
        const { ix } = window as any, D = ix.drawer; D.tell(list, gone); let m = D.pictures(keys, { t, dt: 1000 / 60, seed: 1 });
        for (let i = 0; i < 300 && D.waiting().length; i++) { await ix.wait(10); m = D.pictures(keys, { t, dt: 0, seed: 1 }); }
        const said = D.said().problems.map((p: { key: string; text: string }) => `${p.key}: ${p.text}`); if (!shoot) return { said, urls: [] };
        return { said, urls: keys.map(k => { const p = m.get(k); if (!p) return null; const { width, height, data } = ix.pixels(p), c = document.createElement('canvas'), s = document.createElement('canvas'), W = 960; c.width = width; c.height = height; c.getContext('2d')!.putImageData(new ImageData(data, width, height), 0, 0); s.width = W; s.height = Math.round(W * height / width); s.getContext('2d')!.drawImage(c, 0, 0, W, s.height); return s.toDataURL('image/png'); }) };
      }, d.changed, d.gone, keys, t, shoot) as { said: string[]; urls: (string | null)[] };
      r.said.forEach(x => said.add(x)); if (shoot) r.urls.forEach((url, i) => { if (url) cells.push({ title: `${h.title} · ${(t / 1000).toFixed(1)} s${keys[1] ? ` · ${keys[i]}` : ''}`, url }); else said.add(`${keys[i]}: no picture`); });
    }
    for (const x of said) { bad++; console.log(`${h.title}: ${x}`); }
    await w.run((gone: string[]) => (window as any).ix.drawer.tell([], gone), [...told.all.keys()]);
    if (cells.length >= 16) await flush();
  }
  await flush(); for (const e of w.errors.filter((e: string) => !/warning X\d+/.test(e))) { bad++; console.log(e); }
} finally { await w.stop(); }
console.log(`${sheet} sheets, ${bad} faults`); if (bad) process.exitCode = 1;
