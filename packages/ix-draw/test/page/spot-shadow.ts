// What test/spot-shadow.cjs asks: how low may a thing stand under a lamp, and still throw a shadow on the ground? Slabs that float over a floor, from high to low, once under each kind of lamp.
import * as THREE from 'three';
import type { Value } from '@artlux/ix-contracts';
import { createDrawer } from '../../src/index.ts';
import { key, n, rgb, tree, wire, type Node } from './kit.ts';
import { place } from './sdf-trees.ts';

const W = 1280, H = 480, canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false }), gl = renderer.getContext(); renderer.setPixelRatio(1);
const drawer = createDrawer({ renderer, ownCanvas: true, read: async () => { throw new Error('There is no such file.'); } }), wait = (ms: number) => new Promise(q => setTimeout(q, ms));
const T = (x: number, y: number, z: number): Value => ({ kind: 'transform', m: place([x, y, z], 1) }), HIGH = [160, 120, 80, 60, 40, 30, 20, 10, 5], X = (k: number) => (k - (HIGH.length - 1) / 2) * 130;
/** `away`: from the lamp to the floor. The slabs are 60 wide and 4 thick, and the lamp stands over each of them, so its shadow lies right beside it, seen from the front. */
async function see(lamp: 'spot-light' | 'point-light' | 'directional-light', away: number) {
  const grey = n('pbr-material', { Colour: rgb('#b8bcc2'), Roughness: 1 }), slabs = HIGH.map((y, k) => n('box', { 'Size X': 60, 'Size Y': 4, 'Size Z': 60, Transform: T(X(k), y, 0), Material: n('pbr-material', { Colour: rgb('#e0703c'), Roughness: 1 }) }));
  const light = n(lamp, { X: 0, Y: away * 0.8, Z: -away * 0.6, ...(lamp !== 'point-light' && { 'Target X': 0, 'Target Y': 0, 'Target Z': 0 }), ...(lamp === 'spot-light' && { Angle: 110 }), Shadow: true, Intensity: 2 });
  const x: Node = n('renderer-3d', { Scene: [light, n('ambient-light', { Intensity: 0.3 }), n('plane', { Width: 6000, Height: 6000, Material: grey }), ...slabs], Camera: n('camera', { X: 0, Y: 620, Z: 900, 'Target Z': 40, Flat: false, Angle: 26 }), Width: W, Height: H, Background: rgb('#202428') });
  const one = (dt: number) => drawer.pictures([key(x)], { t: 0, dt, seed: 1 }).get(key(x)); drawer.tell(tree(x), []); let p = one(16); for (let i = 0; i < 3000 && drawer.waiting().length; i++) { await wait(10); p = one(0); }
  drawer.show(p!, 0, 0, W, H); const d = new Uint8ClampedArray(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d);
  // The middle of each shadow, by the straight way of the light; and the floor halfway to the next slab.
  const cam = new THREE.PerspectiveCamera(26, W / H, 1, 1e4); cam.position.set(0, 620, 900); cam.lookAt(0, 0, 40); cam.updateMatrixWorld();
  const at = (px: number, pz: number) => { const v = new THREE.Vector3(px, 0, pz).project(cam), i = (Math.round((v.y + 1) / 2 * H) * W + Math.round((v.x + 1) / 2 * W)) * 4; return d[i + 1]!; };
  const lampAt = new THREE.Vector3(0, away * 0.8, -away * 0.6), from = (k: number) => { const s = new THREE.Vector3(X(k), HIGH[k]!, 24), way = lamp === 'directional-light' ? lampAt.clone().multiplyScalar(-1) : s.clone().sub(lampAt); return s.addScaledVector(way, -s.y / way.y); };
  const dark = HIGH.map((y, k) => { const s = from(k); return { y, share: +(1 - at(s.x, s.z) / Math.max(1, at(s.x + 62, s.z))).toFixed(2) }; });
  const c = document.createElement('canvas'); c.width = W; c.height = H; const i = new ImageData(W, H); for (let y = 0; y < H; y++) i.data.set(d.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); const g = c.getContext('2d')!; g.putImageData(i, 0, 0); g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText(`${lamp}, ${away} from the floor. Heights: ${HIGH.join(', ')}`, 12, 24);
  drawer.tell([], tree(x).map(key)); return { url: c.toDataURL('image/png'), dark };
}
Object.assign(window, { spot: { see } });
