// The page with a host that is only pretended: files in memory, pictures that are drawn, a recycle bin. `?w=264&h=700`: a dock of that size. `?n=5000`: so many files. `?fonts`: a font of the project, one that is wrong, texts that use fonts of this PC, and a code that names a model. `?fit`: files that are too large (fit.ts). `?empty`, `?read`. Nothing is saved.
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '../../../src/renderer/styles/tokens.css';
import '../src/content.css';
import './demo.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { libraryPins } from '@artlux/ix-contracts';
import type { ContentItem, ContentKind, ContentSide, Edit, LiveItem, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, createHistory, did, undo } from '@artlux/ix-project';
import film from '../../ix-help/assets/waves.mp4?url';
import { ContentPage, place, renameContent } from '../src/index.tsx';
import type { ContentView } from '../src/index.tsx';
import { fitDemo, sizeOf, withFit } from './fit.ts';

const q = new URLSearchParams(location.search), wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const item = (file: string, kind: ContentKind, size: number, more: Partial<ContentItem> = {}): ContentItem => ({ file: `assets/${file}`, kind, size, modified: 1.7e12 + size, ...(kind === 'film' && { width: 1920, height: 1080, ms: 42000 + size % 60000, fps: 25, inside: 'H.264' }), ...(kind === 'image' && { width: 2400, height: 1600, inside: 'JPEG' }), ...(kind === 'scene' && { inside: '3D scene, 12 files' }), ...more });
let items: ContentItem[] = q.has('empty') ? [] : [
  item('dunes.mp4', 'film', 48.2e6), item('sea.mp4', 'film', 120.7e6), item('films/harbour at night.mp4', 'film', 310e6, { inside: 'H.265' }), item('films/clouds.mov', 'film', 2.4e9, { inside: 'HAP Q', width: 3840, height: 2160 }), item('films/old/forest.mp4', 'film', 33e6), item('films/broken.mp4', 'film', 1.1e6, { inside: undefined as never, wrong: 'It is not complete.' }),
  item('pictures/hill.jpg', 'image', 3.1e6), item('pictures/leaf.png', 'image', 0.8e6, { inside: 'PNG with transparency', width: 800, height: 800 }), item('pictures/sign.svg', 'image', 4e3, { inside: 'SVG', wrong: 'Only for the page of a puck: a screen cannot show it.' }), item('scenes/kite', 'scene', 5.5e6), item('mill.glb', 'model', 40e3, { inside: 'GLB, 268 triangles', ms: 4000 }), item('old mill.gltf', 'model', 12e3, { inside: 'glTF, 268 triangles', wrong: 'This model needs other files beside it. Save it as one glb file.' })];
let folders = q.has('empty') ? [] : ['assets/films', 'assets/films/old', 'assets/pictures', 'assets/scenes', 'assets/empty'];
if (q.has('fonts')) items.push(item('fonts/Playful.ttf', 'font', 34e3, { inside: 'TTF, Playful' }), item('fonts/notes.otf', 'font', 2e3, { wrong: 'This is no font. TTF, OTF, WOFF and WOFF2 work.' })), folders.push('assets/fonts');
if (q.has('tables')) items.push(item('towns.csv', 'table', 900, { inside: 'CSV, 24 rows, 6 columns', table: { columns: ['Town', 'Year: number', 'People: number', 'Open: switch', 'A sentence', 'Paint: colour'], rows: Array.from({ length: 20 }, (_, i) => [`Town ${i + 1}`, `${1200 + i * 31}`, `${i * 7 + 3}`, i % 2 ? 'yes' : 'no', 'It lies on a hill above the river and looks to the sea.', '#4f8fd6']), count: 24 } }), item('book.xlsx', 'table', 9000, { inside: 'No table', wrong: '"book.xlsx" is an Excel file. In Excel: File, Save As, choose "CSV UTF-8", then bring that file.' }));
for (let i = 0, n = Number(q.get('n') ?? 0); i < n; i++) { const kind = i % 3 ? 'image' : 'film'; items.push(item(`many/${kind} ${i}.${kind === 'film' ? 'mp4' : 'jpg'}`, kind, 1e6 + i)); }
if (q.has('n')) folders.push('assets/many');
const fit = q.has('fit') ? await fitDemo((file, bytes) => { items = [...items, fit!.item(file, bytes)]; changed(); }) : null;
if (fit) { items = [...items.filter(i => i.file !== 'assets/pictures/leaf.png'), ...fit.items]; folders.push('assets/skies'); }
const live: LiveItem[] = [{ from: 'ndi', source: 'STUDIO (Camera 1)' }, { from: 'spout', source: 'Patch out' }], listeners = new Set<() => void>(), changed = () => { for (const f of listeners) f(); };
const demo = { project: null as Project | null, pictures: [] as string[], most: 0, went: [] as string[][], bin: [] as string[], revealed: [] as string[], placed: [] as unknown[], brought: [] as { folder: string; files: string[] | null }[], refuse: '', fonts: [] as [string, boolean][], slow: Number(q.get('slow') ?? 15), keys: [] as string[], view: null as ContentView | null, lists: 0, items: () => items, folders: () => folders, touch: changed, undo: () => {}, set: (l: ContentItem[]) => { items = l; changed(); } };
Object.assign(window, { demo }); addEventListener('keydown', e => demo.keys.push(e.key));

let now = 0;
function draw(file: string, at?: number): string {
  const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = 320; c.height = 180;
  let h = 0; for (const s of file) h = (h * 31 + s.charCodeAt(0)) % 360;
  const g = x.createLinearGradient(0, 0, 320, 180); g.addColorStop(0, `hsl(${h} 35% 22%)`); g.addColorStop(1, `hsl(${(h + 40) % 360} 45% 55%)`); x.fillStyle = g; x.fillRect(0, 0, 320, 180); x.fillStyle = 'rgb(255 255 255 / 0.75)'; x.beginPath(); x.arc(at === undefined ? 90 : 20 + (at / 100000) * 280, 80, 26, 0, 7); x.fill(); x.fillStyle = 'rgb(0 0 0 / 0.35)'; x.beginPath(); x.moveTo(0, 180); x.lineTo(110, 90); x.lineTo(190, 150); x.lineTo(250, 110); x.lineTo(320, 180); x.fill();
  return c.toDataURL('image/webp', 0.8);
}
/** What the app does with its history: no step may bring the old name back. */
let rename: (from: string, to: string) => void = () => {};
const no = () => (demo.refuse ? { ok: false as const, reason: demo.refuse } : null);
let sketches: { file: string; size: number }[] = [];
const side: ContentSide = {
  list: async () => { demo.lists++; await wait(5); return { items: [...items], folders: [...folders] }; },
  onChange: f => { listeners.add(f); return () => { listeners.delete(f); }; }, live: async () => live,
  picture: async (file, at) => { demo.pictures.push(`${file}${at === undefined ? '' : ` ${Math.round(at)}`}`); now++; demo.most = Math.max(demo.most, now); await wait(demo.slow); now--; return draw(file, at); },
  url: file => { const i = items.find(x => x.file === file); return !i || i.kind === 'scene' || i.kind === 'model' || i.kind === 'font' || i.inside?.startsWith('HAP') ? null : i.kind === 'film' ? film : draw(file); },
  bring: async (folder, from, { signal, progress }) => {
    demo.brought.push({ folder, files: from && from.map(f => f.name) });
    const names = from?.map(f => f.name) ?? ['new film.mp4'];
    for (let i = 0; i <= 20; i++) { if (signal.aborted) return { ok: false, reason: '' }; progress(i, 20, names[Math.min(names.length - 1, Math.floor(i / 20 * names.length))]!); await wait(demo.slow * 2); }
    const r = no(); if (r) return r;
    const fresh = names.filter(n => /\.(mp4|jpg|glb)$/.test(n)), files = fresh.map(n => `${folder}/${n}`), left = names.filter(n => !fresh.includes(n));
    items = [...items.filter(i => !files.includes(i.file)), ...files.map(f => item(f.slice(7), f.endsWith('mp4') ? 'film' : f.endsWith('glb') ? 'model' : 'image', 9e6))]; changed();
    return { ok: true, files, ...(left.length && { said: `"${left[0]}" cannot be used: only films, images, 3D models, 3D scenes and fonts.` }) };
  },
  makeFolder: async f => { const r = no(); if (r) return r; if (folders.includes(f)) return { ok: false, reason: `"${f.split('/').at(-1)}" is there already.` }; folders = [...folders, f].sort(); changed(); return { ok: true }; },
  move: async (file, to) => {
    const r = no(); if (r) return r;
    if (items.some(i => i.file === to) || folders.includes(to)) return { ok: false, reason: `"${to.split('/').at(-1)}" is there already.` };
    const f = (s: string) => (s === file ? to : s.startsWith(`${file}/`) ? to + s.slice(file.length) : s);
    items = items.map(i => ({ ...i, file: f(i.file) })); folders = folders.map(f); rename(file, to); changed();
    return { ok: true };
  },
  replace: async (file, _from, { progress }) => { progress(1, 2, ''); await wait(demo.slow * 4); const r = no(); if (r) return r; demo.bin.push(file); items = items.map(i => (i.file === file ? { ...i, size: i.size + 5e6, modified: i.modified + 1 } : i)); changed(); return { ok: true, file }; },
  remove: async files => { const r = no(); if (r) return r; demo.bin.push(...files); const gone = (s: string) => files.some(f => s === f || s.startsWith(`${f}/`)); items = items.filter(i => !gone(i.file)); folders = folders.filter(f => !gone(f)); changed(); return { ok: true }; },
  font: async (name, bold) => { demo.fonts.push([name, bold]); await wait(demo.slow * 4); const r = no(); if (r) return r; if (name === 'Nowhere') return { ok: false, reason: '"Nowhere" is not on this PC. Import the font file on the page Content instead.' }; const file = `assets/fonts/${name}${bold ? ' Bold' : ''}.ttf`; items = [...items, item(file.slice(7), 'font', 2e5, { inside: `TTF, ${name}` })]; changed(); return { ok: true, file, bold, italic: false }; },
  reveal: f => { demo.revealed.push(f); },
  sketches: { list: async () => sketches, read: async () => new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40"><rect width="60" height="40" fill="#cde"/><path d="M0 40L25 10 45 40Z" fill="#5a4"/></svg>'), remove: async f => { sketches = sketches.filter(s => !f.includes(s.file)); return { ok: true }; },
    bring: async from => { const r = no(); if (r) return r; sketches = [...sketches, ...(from?.map(f => f.name) ?? ['hill.svg']).map(n => ({ file: `assets/.references/${n}`, size: 4000 }))]; return { ok: true }; } },
};
if (fit) { Object.assign(side, fit.side); const url = side.url; side.url = f => fit.url(f) ?? url(f); Object.assign(window, { demo_weigh: fit.side.weigh }); Object.assign(demo, { made: async (f: string) => sizeOf(fit.files.get(f)!), corner: async (f: string) => { const b = await createImageBitmap(new Blob([fit.files.get(f)! as Uint8Array<ArrayBuffer>])), c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(b, 0, 0); return [...x.getImageData(0, 0, 1, 1).data, ...x.getImageData(b.width / 2 + 6, b.height / 2 + 30, 1, 1).data]; } }); }
function withFonts(p: Project): Project {
  const text = (y: number, set: Record<string, string | boolean>) => ({ use: 'artlux/text-2d@1', at: [0, y] as [number, number], set });
  return { ...p, root: { ...p.root, nodes: { ...p.root.nodes, title: text(900, { Font: 'assets/fonts/Playful.ttf' }), one: text(980, { Font: 'Georgia' }), two: text(1060, { Font: 'georgia' }), thick: text(1140, { Font: 'Georgia', Bold: true }), code: { use: 'artlux/three@1', at: [0, 1220], set: { Code: "const m = await assets.gltf('mill.glb');" } } } } };
}
function Demo() {
  const [h, setH] = useState(() => createHistory(q.has('empty') ? { ...autumn(), root: { nodes: {}, wires: [] } } : q.has('fonts') ? withFonts(autumn()) : fit ? withFit(autumn()) : autumn()));
  demo.project = h.now; demo.undo = () => setH(undo);
  useEffect(() => { rename = (a, b) => setH(x => ({ ...x, past: x.past.map(p => renameContent(p, a, b)), now: renameContent(x.now, a, b), future: x.future.map(p => renameContent(p, a, b)) })); }, []);
  const edit = (edits: Edit[]) => { const r = applyEdits(h.now, edits, libraryPins); if (!r.ok) return { reason: r.reason }; setH(did(h, r.project)); };
  return <div className="demo" style={{ width: q.has('w') ? +q.get('w')! : '100%', height: q.has('h') ? +q.get('h')! : '100%' }} onDragOver={e => { if (e.dataTransfer.types.includes('application/artlux-ix-content')) e.preventDefault(); }}><ContentPage side={side} project={h.now} readOnly={q.has('read')} onEdit={edit} onGo={(g, n) => { demo.went.push([g, n]); }} onPlace={t => { demo.placed.push(t); edit(place(h.now, 'root', t, [0, 0]).edits); }} onView={v => { demo.view = v; }} /></div>;
}
createRoot(document.getElementById('root')!).render(<Demo />);
