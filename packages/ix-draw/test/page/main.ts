// The page of the tests: a drawer, the cases of the three parts, a contact sheet.
import * as THREE from 'three';
import { createDrawer, VIEW, type Drawer, type DrawerIn, type Texture } from '../../src/index.ts';
import { files as made, key, tree, wire, type Case, type Node } from './kit.ts';

const parts = import.meta.glob('./cases-*.ts') as Record<string, () => Promise<{ cases: Case[] | (() => Case[] | Promise<Case[]>) }>>;
const canvas = document.createElement('canvas'); canvas.width = 1920; canvas.height = 1080;
export const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
renderer.setPixelRatio(1); renderer.setClearAlpha(0);
const files: DrawerIn['read'] = async p => { if (made[p]) return made[p]; const r = await fetch(`/${p}`); if (!r.ok) throw new Error('There is no such file.'); return new Uint8Array(await r.arrayBuffer()); };
const more: { leaf?: DrawerIn['leaf'] } = {};
let drawer: Drawer = make();
function make(): Drawer { return createDrawer({ renderer, ownCanvas: true, read: files, leaf: (p, now, say) => more.leaf?.(p, now, say) ?? null }); }
const wait = (ms: number) => new Promise(q => setTimeout(q, ms));

const room = (p: Texture) => { if (canvas.width < p.width || canvas.height < p.height) renderer.setSize(Math.max(canvas.width, p.width), Math.max(canvas.height, p.height), false); };
/** Draws a node until nothing is waited for any more. */
async function draw(x: Node, t = 0, before = 0, as: Pick<Case, 'view' | 'look'> = {}): Promise<Texture | null> {
  drawer.tell(tree(x), []);
  const k = as.view ? key(x) + VIEW : key(x), one = (t: number, dt: number) => as.look ? drawer.look(wire(x), 480, { t, dt, seed: 1 }) : drawer.pictures([k], { t, dt, seed: 1 }).get(k) ?? null;
  if (as.view) drawer.view(key(x), as.view);
  let p: Texture | null = null;
  for (let i = before; i >= 0; i--) p = one(t - i * 16, 16);
  for (let i = 0; i < 1500 && drawer.waiting().length; i++) /* a PC with much to do is slow, not wrong */ { await wait(10); p = one(t, 0); }
  return p;
}
function pixels(p: Texture): { width: number; height: number; data: Uint8ClampedArray } {
  room(p); drawer.show(p, 0, 0, p.width, p.height);
  const gl = renderer.getContext(), data = new Uint8ClampedArray(p.width * p.height * 4), row = p.width * 4, up = new Uint8ClampedArray(data.length);
  gl.readPixels(0, canvas.height - p.height, p.width, p.height, gl.RGBA, gl.UNSIGNED_BYTE, data);
  for (let y = 0; y < p.height; y++) up.set(data.subarray((p.height - 1 - y) * row, (p.height - y) * row), y * row);
  return { width: p.width, height: p.height, data: up };
}
/** The pictures of many cases beside each other, with their names and what is wrong with them. */
async function sheet(only = '', part = '', wide = 480, across = 4): Promise<{ url: string; problems: string[]; many: number }> {
  const all = (await Promise.all(Object.entries(parts).filter(([f]) => f.includes(part)).map(async ([, f]) => { const c = (await f()).cases; return typeof c === 'function' ? c() : c; }))).flat().filter(c => c.name.toLowerCase().includes(only.toLowerCase()));
  const tall = Math.round(wide * 9 / 16), bar = 22, c = document.createElement('canvas'), g = c.getContext('2d')!, problems: string[] = [];
  c.width = wide * across; c.height = (tall + bar) * Math.ceil(all.length / across); g.fillStyle = '#16181c'; g.fillRect(0, 0, c.width, c.height);
  for (const [i, x] of all.entries()) {
    const at = [i % across * wide, Math.floor(i / across) * (tall + bar)] as const, p = await draw(x.of, x.t, x.before, x);
    for (let a = 0; a < wide; a += 12) for (let b = 0; b < tall; b += 12) { g.fillStyle = (a + b) / 12 % 2 ? '#22252b' : '#1c1f24'; g.fillRect(at[0] + a, at[1] + b, 12, 12); }
    if (p) { room(p); drawer.show(p, 0, 0, p.width, p.height); const k = Math.min(wide / p.width, tall / p.height); g.imageSmoothingQuality = 'high'; g.drawImage(canvas, 0, 0, p.width, p.height, at[0] + (wide - p.width * k) / 2, at[1] + (tall - p.height * k) / 2, p.width * k, p.height * k); }
    const said = drawer.said().problems.map(s => `${x.name}: ${s.text}`); problems.push(...said, ...(p ? [] : [`${x.name}: no picture`]));
    g.fillStyle = said.length || !p ? '#ff8a80' : '#c8ccd4'; g.font = '13px sans-serif'; g.fillText(x.name, at[0] + 6, at[1] + tall + 15);
    drawer.tell([], tree(x.of).map(key));
  }
  return { url: c.toDataURL('image/png'), problems, many: all.length };
}
const api = { THREE, renderer, canvas, more, draw, pixels, sheet, wait, get drawer() { return drawer; }, again: () => { drawer.dispose(); drawer = make(); } };
declare global { interface Window { ix: typeof api; ready: Promise<void> } }
window.ix = api;
window.ready = (async () => { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); document.title = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; })();
