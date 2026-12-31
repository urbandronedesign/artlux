// Films, images and live senders that do not exist, for the Timeline editor: `?line`. `?line=plain`: only the simple node. `?line=many`: 32 tracks with 200 things each, to measure.
import { tableLook, writeTracks } from '@artlux/ix-contracts';
import type { ContentItem, ContentSide, Project, Tables, Track, Tracks } from '@artlux/ix-contracts';
import type { FeedsSide, FileKind, FilesSide } from '../src/index.ts';

const EASE = ['linear', 'easeInOutCubic', 'hold', 'easeOutBack', 'easeInOutSine', 'easeOutBounce'];
function many(): Tracks {
  const tracks = Array.from({ length: 32 }, (_, r): Track => {
    const id = `t${r}`, at = (i: number) => i * 1500 + (r % 5) * 100, all = Array.from({ length: 200 }, (_, i) => i);
    if (r % 4 === 1) return { id, name: `Value ${r}`, kind: 'value', min: 0, max: 1, keys: all.map(i => ({ id: `${id}k${i}`, t: at(i), v: ((i * 37 + r * 11) % 100) / 100, ease: EASE[i % 6]! })) };
    if (r % 8 === 2) return { id, name: `Colour ${r}`, kind: 'colour', keys: all.map(i => ({ id: `${id}k${i}`, t: at(i), v: { r: (i % 5) / 4, g: (i % 3) / 2, b: (i % 7) / 6 } })) };
    if (r % 8 === 6) return { id, name: `Events ${r}`, kind: 'events', marks: all.map(i => ({ id: `${id}m${i}`, t: at(i) })) };
    return { id, name: `Pictures ${r}`, kind: 'pictures', clips: all.map(i => ({ id: `${id}c${i}`, in: ['Sea', 'Hill', 'Camera'][i % 3]!, start: at(i), length: 1200, ...(i % 4 === 0 && { fadeIn: 200, fadeOut: 300 }) })) };
  });
  return { inputs: ['Sea', 'Hill', 'Camera'], tracks };
}
const reel: Tracks = { inputs: ['Sea', 'Hill', 'Camera', 'Later'], tracks: [
  { id: 'over', name: 'Over', kind: 'pictures', clips: [{ id: 'cam', in: 'Camera', start: 3000, length: 5000, fadeIn: 600, fadeOut: 900 }, { id: 'later', in: 'Later', start: 15000, length: 3500 }] },
  { id: 'films', name: 'Films', kind: 'pictures', clips: [{ id: 'sea', in: 'Sea', start: 0, length: 12000, from: 1000, fadeOut: 1500 }, { id: 'hill', in: 'Hill', start: 12000, length: 4000 }] },
  { id: 'wind', name: 'Wind', kind: 'value', min: 0, max: 100, unit: '%', keys: [{ id: 'k1', t: 1000, v: 10, ease: 'easeInOutCubic' }, { id: 'k2', t: 6000, v: 90, ease: 'hold' }, { id: 'k3', t: 11000, v: 30, ease: 'easeOutElastic' }, { id: 'k4', t: 16000, v: 70 }] },
  { id: 'sky', name: 'Sky', kind: 'colour', keys: [{ id: 'c1', t: 0, v: { r: 0.05, g: 0.08, b: 0.3 }, ease: 'easeInOutSine' }, { id: 'c2', t: 9000, v: { r: 1, g: 0.6, b: 0.2 } }, { id: 'c3', t: 18000, v: { r: 0.1, g: 0.3, b: 0.4 } }] },
  { id: 'cues', name: 'Bell', kind: 'events', marks: [{ id: 'm1', t: 2500 }, { id: 'm2', t: 9500 }] }] };
export function withReel(p: Project, how: string): Project {
  const plain = how === 'plain', t = how === 'many' ? many() : reel;
  return { ...p, root: { nodes: { ...p.root.nodes,
    seafile: { use: 'artlux/video-file@1', at: [0, 720], set: { File: 'assets/sea.mp4' } }, ...(!plain && { hillfile: { use: 'artlux/image-file@1', at: [0, 800] as [number, number], set: { File: 'assets/hill.png' } }, camera: { use: 'artlux/ndi-receiver@1', at: [0, 880] as [number, number], set: { Source: 'STAGE (Camera 1)' } } }),
    reel: { use: 'artlux/timeline@1', at: [232, 720], name: 'Reel', set: plain ? {} : { Length: how === 'many' ? 300000 : 20000, Loop: true, Tracks: writeTracks(t) } }, lamp: { use: 'artlux/damper@1', at: [464, 720] } },
  wires: [...p.root.wires, { from: ['seafile', 'Film'], to: ['reel', plain ? 'Film 1' : 'Sea'] }, ...(plain ? [] : [{ from: ['hillfile', 'Picture'], to: ['reel', 'Hill'] }, { from: ['camera', 'Picture'], to: ['reel', 'Camera'] }, ...(how === 'many' ? [] : [{ from: ['reel', 'Wind'], to: ['lamp', 'Input'] }])] as Project['root']['wires'])] } };
}
const LONG: Record<string, number> = { 'assets/sea.mp4': 8000, 'assets/waves.mp4': 3000, 'assets/drop.mp4': 6000 }, asked: string[] = [], wait = (ms: number) => new Promise(r => setTimeout(r, ms));
/** Each film is a colour that moves with its time, so a thumbnail says where it is. */
export function films(side: FilesSide & { has: string[] }): FilesSide {
  Object.assign(window, { reel: { asked } });
  return { ...side, list: k => side.list(k),
    about: async file => { await wait(30); if (file.includes('new')) throw new Error('It cannot be read'); return { ms: LONG[file] ?? (/\.(mp4|mov)$/.test(file) ? 10000 : 0), width: 160, height: 90 }; },
    thumb: async (file, ms, signal) => {
      await wait(4); if (signal.aborted) return null;
      const t = Math.round(ms / 100) * 100, c = new OffscreenCanvas(160, 90), g = c.getContext('2d')!, hue = [...file].reduce((n, x) => n + x.charCodeAt(0) * 7, 0) % 360; asked.push(`${file} ${t}`);
      const s = g.createLinearGradient(0, 0, 0, 90); s.addColorStop(0, `hsl(${hue + t / 60} 45% 62%)`); s.addColorStop(1, `hsl(${hue + 40 + t / 60} 50% 24%)`); g.fillStyle = s; g.fillRect(0, 0, 160, 90); g.fillStyle = 'rgb(255 255 255 / 0.7)'; g.beginPath(); g.arc(20 + ((t / 40) % 120), 34, 10, 0, 7); g.fill();
      return c.transferToImageBitmap();
    },
    drop: async (f, o) => {
      const kind: FileKind | null = /\.(mp4|mov)$/i.test(f.name) ? 'film' : /\.(png|jpe?g)$/i.test(f.name) ? 'image' : /\.gl(b|tf)$/i.test(f.name) ? 'model' : /\.(ttf|otf)$/i.test(f.name) ? 'font' : null;
      if (!kind) return { ok: false, reason: `${f.name} is no film and no image` };
      for (let i = 0; i < 4; i++) { o.progress(i, 4); await wait(25); if (o.signal.aborted) return { ok: false, reason: '' }; }
      const file = `assets/${f.name}`; if (!side.has.includes(file)) side.has.push(file); return { ok: true, file, kind };
    } };
}
const pic = typeof document === 'undefined' ? null : Object.assign(document.createElement('canvas'), { width: 160, height: 90 });
export const FEEDS: FeedsSide = {
  senders: async from => { await wait(40); return from === 'ndi' ? { names: ['STAGE (Camera 1)', 'STAGE (Camera 2)'], why: null } : { names: [], why: 'Spout is not on this PC.' }; },
  picture: (from, source) => { if (from !== 'ndi' || !source.startsWith('STAGE') || !pic) return null; const c = pic.getContext('2d')!, t = performance.now() / 900; c.fillStyle = '#334'; c.fillRect(0, 0, 160, 90); c.fillStyle = '#cdf'; c.beginPath(); c.arc(80 + 40 * Math.sin(t), 45, 16, 0, 7); c.fill(); return { image: pic, width: 160, height: 90 }; },
};
/** The page Content of these files. `fixed`: those of the help, which nobody changes. */
export function contentOfFiles(side: FilesSide, fixed: boolean, tables: Tables = {}): ContentSide {
  const no = async () => ({ ok: false as const, reason: fixed ? 'The files of the help stay as they are.' : 'Not in this demo.' });
  const sheet = (f: string) => { const t = tables[f]; return t && !('wrong' in t) ? t : undefined; };
  return {
    list: async () => { const l = await Promise.all((['film', 'image', 'model', 'scene', 'font', 'table'] as const).map(async kind => (await side.list(kind)).map((f, i): ContentItem => ({ file: f.file, kind, size: f.size ?? 0, modified: 1.7e12 + i, ...(kind === 'film' && { ms: LONG[f.file] ?? 10000, width: 1920, height: 1080 }), ...(sheet(f.file) && { table: tableLook(sheet(f.file)!) }) })))); return { items: l.flat(), folders: ['assets/fonts'] }; },
    onChange: f => side.onChange?.(() => f()) ?? (() => {}), ...(!fixed && { live: async () => [{ from: 'ndi' as const, source: 'STAGE (Camera 2)' }] }),
    picture: async (file, at) => { const c = document.createElement('canvas'), g = c.getContext('2d')!, hue = [...file].reduce((n, x) => n + x.charCodeAt(0) * 7, 0) % 360; c.width = 160; c.height = 90; g.fillStyle = `hsl(${hue + (at ?? 0) / 60} 40% 45%)`; g.fillRect(0, 0, 160, 90); return c.toDataURL(); },
    url: () => null, bring: no, makeFolder: no, move: no, replace: no, remove: no, reveal() {},
    ...(!fixed && { font: async (name: string, bold: boolean) => { await wait(60); return name === 'Nowhere' ? { ok: false as const, reason: '"Nowhere" is not on this PC. Import the font file on the page Content instead.' } : { ok: true as const, file: 'assets/fonts/Playful.ttf', bold, italic: false }; } }),
  };
}
