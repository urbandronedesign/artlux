// What test/sdf-nodes.cjs asks: the nodes of the wire `sdf` as a patch has them, through the drawer of the app. A patch is a piece of code with `n(use, inputs)`.
import * as THREE from 'three';
import type { Value } from '@artlux/ix-contracts';
import { createDrawer, type Texture } from '../../src/index.ts';
import { key, n, rgb, tree, wire, type Node } from './kit.ts';
import { place } from './sdf-trees.ts';

const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 1280;
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false }), gl = renderer.getContext() as WebGL2RenderingContext; renderer.setPixelRatio(1); renderer.setClearAlpha(0);
const drawer = createDrawer({ renderer, ownCanvas: true, read: async () => { throw new Error('There is no such file.'); } }), wait = (ms: number) => new Promise(q => setTimeout(q, ms));
const T = (x: number, y: number, z: number, size = 1, turn: readonly [number, number, number] = [0, 0, 0]): Value => ({ kind: 'transform', m: place([x, y, z], size, turn) });
const pbr = (c: string, r = 0.5, m = 0): Node => n('pbr-material', { Colour: rgb(c), Roughness: r, Metalness: m });
/** Things on a ground with a sun, as in most help patches. */
const scene = (things: Node[], camera: Record<string, Value> = {}, more: Record<string, Value> = {}): Node => n('renderer-3d', { Scene: [...things, n('plane', { Width: 6000, Height: 6000, Transform: T(0, -180, 0), Material: pbr('#8f979e', 0.9) }), n('directional-light', { X: -500, Y: 900, Z: 600, Intensity: 1.6 }), n('ambient-light', { Intensity: 0.7 })], Camera: n('camera', { X: 250, Y: 330, Z: 1000, Angle: 40, ...camera }), Width: 640, Height: 480, Background: rgb('#2a3038'), ...more } as never);
const make = (code: string): Node => new Function('n', 'rgb', 'T', 'pbr', 'scene', `return (${code})`)(n, rgb, T, pbr, scene) as Node;
let live: Node[] = [];
/** The text of every shader that was ever there, by its key. */ const ever = new Set<string>();
async function draw(code: string, o: { look?: number; t?: number; only?: string } = {}) {
  const x = o.only ? live[0]! : make(code); if (o.only) Object.assign(tree(x).find(a => key(a) === `0/${o.only}`)!.in, Object.fromEntries(Object.entries(make(code).in).filter(([, v]) => v !== null))); const all = tree(x), was = new Set(live.flatMap(l => tree(l)).map(key)); live = [x]; const now = (dt: number) => ({ t: o.t ?? 0, dt, seed: 1 });
  drawer.tell(o.only ? all.filter(a => key(a) === `0/${o.only}`) : all, [...was].filter(k => !all.some(a => key(a) === k))); const one = (dt: number): Texture | null => o.look ? drawer.look(wire(x) as Value, o.look, now(dt)) : drawer.pictures([key(x)], now(dt)).get(key(x)) ?? null;
  const a = performance.now(); let p = one(16); for (let i = 0; i < 6000 && (drawer.waiting().length || !p); i++) { await wait(10); p = one(0); }
  if (o.look) { await wait(30); p = one(0); }
  return { p: p!, ms: Math.round(performance.now() - a), x };
}
const see = async (code: string, o: { look?: number; t?: number; only?: string } = {}) => {
  const { p, ms } = await draw(code, o), w = p.width, h = p.height, row = w * 4, data = new Uint8ClampedArray(h * row), up = new Uint8ClampedArray(h * row); if (canvas.width < w || canvas.height < h) renderer.setSize(w, h, false);
  drawer.show(p, 0, 0, w, h); gl.readPixels(0, canvas.height - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data); for (let y = 0; y < h; y++) up.set(data.subarray((h - 1 - y) * row, (h - y) * row), y * row);
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')!.putImageData(new ImageData(up, w, h), 0, 0);
  let sum = 0; for (let k = 0; k < up.length; k += 4) sum += up[k]! + up[k + 1]! * 3 + up[k + 2]! * 7;
  for (const q of renderer.info.programs ?? []) ever.add(q.cacheKey);
  return { url: c.toDataURL('image/png'), ms, said: drawer.said().problems.map(p => `${p.key}: ${p.text}`), sum, programs: renderer.info.programs?.length ?? 0, ever: ever.size };
};
Object.assign(window, { nodes: { see } });
declare global { interface Window { nodes: { see: typeof see } } }
