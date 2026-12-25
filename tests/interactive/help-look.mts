// The pictures of the help patches, lessons and templates that draw: evaluated here, drawn by ix-draw in a hidden window, laid on sheets for one's own eyes. It also fails on what a drawer says.
//   node tests/interactive/help-look.mts <folder for the sheets> [word in the title …]
// Films and images are a stand-in (a ball that goes across, over a sky), so only what is drawn is judged here.
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { drawn, nothingDrawn } from '@artlux/ix-graph';
import { FORMAT, libraryPins } from '@artlux/ix-contracts';
import type { Drawn, Picture, Project, Value } from '@artlux/ix-contracts';
import { playFrame, startPlay, TEST_TABLE } from '@artlux/ix-play';
import { applyEdits } from '@artlux/ix-project';
import { HELP, LESSONS, TEMPLATES } from '../../packages/ix-help/src/index.ts';

// These shaders are known, so the real card may draw them: on the processor this takes an hour.
process.env.IX_ANGLE ??= 'default';
const [folder, ...words] = process.argv.slice(2); if (!folder) throw new Error('Where shall the sheets go?');
const EMPTY: Project = { format: FORMAT, name: 'P', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: FORMAT, outputs: {} } };
const templates = TEMPLATES.map(t => { const r = applyEdits(EMPTY, t.edits, libraryPins); if (!r.ok) throw new Error(t.name); return { title: `Template: ${t.name}`, project: r.project }; });
const all = [...templates, ...LESSONS, ...Object.values(HELP)].filter(h => !words.length || words.some(w => h.title.toLowerCase().includes(w.toLowerCase())));
const { open } = createRequire(import.meta.url)('../../packages/ix-draw/test/window.cjs'), w = await open('index.html'), root = new URL('../../packages/ix-help/', import.meta.url);
const assets: Record<string, string> = Object.fromEntries(readdirSync(new URL('assets', root), { recursive: true }).map(String).filter(f => /\.(glb|png|jpg)$/.test(f)).map(f => [`assets/${f.replaceAll('\\', '/')}`, readFileSync(new URL(`assets/${f}`, root)).toString('base64')]));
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
    const { ix } = window as any, all: Record<string, { g: CanvasRenderingContext2D; film: any }> = {};
    const of = (file: string) => all[file] ??= (() => { const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = 960; c.height = 540; const film = new ix.THREE.CanvasTexture(c); film.colorSpace = ix.THREE.SRGBColorSpace; return { g, film }; })();
    ix.more.leaf = (p: { kind: string; time?: number; file?: string }) => { const { g, film } = of(p.file ?? ''), s = g.createLinearGradient(0, 0, 0, 540); s.addColorStop(0, /embers|arrow/.test(p.file ?? '') ? '#a01818' : /hills/.test(p.file ?? '') ? '#1c8a4a' : '#2b5fa8'); /* Each file its own sky, or a mix of two is not seen. */ s.addColorStop(0.55, '#f0b070'); s.addColorStop(0.56, '#20506a'); s.addColorStop(1, '#0a2030'); g.fillStyle = s; g.fillRect(0, 0, 960, 540); g.fillStyle = '#fff3d0'; g.beginPath(); g.arc(120 + ((p.time ?? 3000) % 8000) / 8000 * 720, 200, 60, 0, 7); g.fill(); film.needsUpdate = true; return { texture: film, width: 960, height: 540 }; };
  }, assets);
  for (const h of all) {
    let { play, out } = startPlay(h.project, 0, { table: TEST_TABLE, clock: { ms: 36_600_000, day: 3 } }), told = nothingDrawn();
    const ends = Object.keys(h.project.root.nodes).filter(id => !h.project.root.wires.some(w => w.from[0] === id)), wanted = () => ends.flatMap(id => { const v = out.values[`0/${id}`]; return pictured(h.project.root.nodes[id]!.use) ? [v?.Picture] : [...Object.entries(h.project.root.wires).filter(([, w]) => w.to[0] === id && w.to[1] === 'Picture').map(([, w]) => out.values[`0/${w.from[0]}`]?.[w.from[1]])]; }).filter(isPicture);
    // A ThreeJS is drawn by the program for code, not by ix-draw.
    if (!wanted().some(p => p.kind === 'scene' && h.project.root.nodes[p.node]?.use !== 'artlux/three@1')) continue;
    // Two seconds and a half (not a second apart: a wheel with four arms would look the same), the last one image by image: a Feedback needs what was before.
    const at = [1600, 2550], said = new Set<string>();
    for (let k = 1; k <= 156; k++) {
      const t = k * 1000 / 60; ({ play, out } = playFrame(play, { t, touch: [], hands: [], clock: { ms: 36_600_000 + t, day: 3 } }));
      const vs = [...new Map(wanted().map(p => [JSON.stringify(p), p])).values()].slice(0, 2), keys = vs.flatMap(p => (p.kind === 'scene' ? [`${p.run}/${p.node}`] : [])), d = drawn(out.values, { values: vs as unknown as Value[], keys }, told, out.visit.now); told = d.state;
      const shoot = at.some(a => Math.abs(a - t) < 9), r = await w.run(async (list: Drawn[], gone: string[], keys: string[], t: number, shoot: boolean) => {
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
