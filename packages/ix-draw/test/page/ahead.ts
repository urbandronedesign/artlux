// What test/ahead-real.cjs asks: things that are switched off and made ready beforehand, by a drawer that plays a piece.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { Drawn, Value } from '@artlux/ix-contracts';
import { createDrawer, type Drawer } from '../../src/index.ts';
import { files, key, n, rgb, tree, type Node } from './kit.ts';

const SIDE = 1024, picture = (hue: number) => { const c = document.createElement('canvas'); c.width = c.height = SIDE; const g = c.getContext('2d')!; for (let k = 0; k < 16; k++) { g.fillStyle = `hsl(${hue + k * 9} 80% ${30 + k * 3}%)`; g.fillRect((k % 4) * SIDE / 4, Math.floor(k / 4) * SIDE / 4, SIDE / 4, SIDE / 4); } return c; };
const model = async (map: HTMLCanvasElement, shape: THREE.BufferGeometry) => { const t = new THREE.CanvasTexture(map); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Scene(); s.add(new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ map: t }))); return new Uint8Array(await new GLTFExporter().parseAsync(s, { binary: true }) as ArrayBuffer); };
const same = picture(0); files['a.glb'] = await model(same, new THREE.BoxGeometry(0.2, 0.2, 0.2)); files['b.glb'] = await model(same, new THREE.SphereGeometry(0.15)); files['c.glb'] = await model(picture(180), new THREE.BoxGeometry(0.2, 0.2, 0.2));
type Img = Uint8Array;
const at = (x: number): Value => ({ kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1] }) as Value;
function open(bytes: number | null) {
  const renderer = new THREE.WebGLRenderer({ canvas: Object.assign(document.createElement('canvas'), { width: 64, height: 64 }) }), read: string[] = [];
  const drawer: Drawer = createDrawer({ renderer, read: async f => { read.push(f); const b = files[f]; if (!b) throw new Error(`There is no ${f}.`); return b.slice(); }, ...(bytes !== null && { prepare: { bytes } }) }); let t = 0;
  const image = (k: string) => { t += 16; return drawer.pictures([k], { t, dt: 16, seed: 1 }).get(k)!; };
  const pixels = (k: string): Img => { const p = image(k), out = new Uint8Array(p.width * p.height * 4); renderer.readRenderTargetPixels((p as unknown as { target: THREE.WebGLRenderTarget }).target, 0, 0, p.width, p.height, out); return out; };
  const rest = async (k: string, most = 600) => { let i = 0, worst = 0; for (; i < most && (i < 3 || drawer.waiting().length || drawer.stats().preparing); i++) { const a = performance.now(); image(k); worst = Math.max(worst, performance.now() - a); await new Promise(q => setTimeout(q, 4)); } return { images: i, worst }; };
  return { renderer, drawer, read, image, pixels, rest, stop: () => { drawer.dispose(); renderer.dispose(); renderer.forceContextLoss(); } };
}
const off = (l: Drawn[], id: string, Enabled: boolean): Drawn => { const d = l.find(x => x.node === id)!; return { ...d, in: { ...d.in, Enabled } }; };
/** Seen: a box. Switched off: a group with two models that have the same picture, one of them switched off itself; and a second renderer with another model. */
function piece() {
  const lights = [n('sun-light', {}, 'sun'), n('ambient-light', {}, 'soft')], box = n('box', { Transform: at(-300) }, 'box'), inner = n('model-file', { File: 'b.glb', Transform: at(260), Enabled: false }, 'inner');
  const group = n('group-3d', { Enabled: false, Entities: [n('model-file', { File: 'a.glb' }, 'a'), inner, n('sphere', { Radius: 60, Transform: at(120), Material: n('pbr-material', { Colour: rgb('#40a0ff'), Metalness: 0.4 }, 'blue') }, 'ball')] }, 'group');
  const seen = n('renderer-3d', { Scene: [...lights, box, group], Width: 480, Height: 270 }, 'seen'), asleep = n('renderer-3d', { Enabled: false, Scene: [...lights, n('model-file', { File: 'c.glb' }, 'c')], Width: 320, Height: 180, Effects: n('effects', { Bloom: 1, Tone: 'Film' }, 'fx') } as Record<string, Value | Node | Node[]>, 'asleep');
  return { seen: tree(seen), asleep: tree(asleep), all: [...new Map([...tree(seen), ...tree(asleep)].map(d => [key(d), d])).values()] };
}
const far = (a: Img, b: Img) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]! - b[i]!)); return m; }, some = (a: Img) => { let k = 0; for (let i = 0; i < a.length; i += 4) if (a[i]! + a[i + 1]! + a[i + 2]! > 60) k++; return k; };
(window as unknown as { ahead: unknown }).ahead = {
  async ready() {
    const x = open(1.5e9), p = piece(); x.drawer.tell(p.all, []); x.image('0/seen'); await x.rest('0/seen', 60);
    const first = x.pixels('0/seen'), r = await x.rest('0/seen'), later = x.pixels('0/seen'), said = x.drawer.said(), i = x.renderer.info, count = () => ({ programs: i.programs!.length, textures: i.memory.textures, geometries: i.memory.geometries }), before = count(), stats = x.drawer.stats();
    // Switched on: whole in the same image, and nothing new is sent or made.
    x.drawer.tell([off(p.all, 'group', true)], []); const on = x.pixels('0/seen'), waits = x.drawer.waiting(), after = count();
    x.drawer.tell([off(p.all, 'inner', true)], []); const inner = x.pixels('0/seen'), third = count(); x.drawer.tell([off(p.all, 'asleep', true)], []); const other = x.pixels('0/asleep'), last = count(), slept = x.drawer.waiting();
    // As one who has prepared nothing sees it.
    const y = open(null); y.drawer.tell(p.all.map(d => ('Enabled' in d.in && d.in.Enabled === false ? { ...d, in: { ...d.in, Enabled: true } } : d)), []); await y.rest('0/seen', 60); y.pixels('0/seen'); const plain = y.pixels('0/seen'); await y.rest('0/asleep', 60); const plainOther = y.pixels('0/asleep'); y.stop();
    const out = { r, unseen: far(first, later), said: said.problems.length + said.outs.length + said.events.length, before, after, third, last, waits, slept, grew: far(on, later), seen: [first, on, inner, plain, other, plainOther].map(some), whole: far(inner, plain), other: far(other, plainOther), read: [...x.read].sort(), bytes: stats.bytes, preparing: stats.preparing };
    x.stop(); return { ...out, left: x.drawer.stats().bytes };
  },
  /** The same picture in two models is on the card once. */
  async once() { const g = (f: string[]) => tree(n('renderer-3d', { Scene: f.map((File, i) => n('model-file', { File }, `m${i}`)), Width: 64, Height: 64 }, 'r')), many = async (f: string[]) => { const x = open(null); x.drawer.tell(g(f), []); await x.rest('0/r', 100); const b = x.drawer.stats().bytes; x.drawer.tell([], ['0/m0']); await x.rest('0/r', 5); const p = some(x.pixels('0/r')); x.stop(); return { b, p }; }; return { one: await many(['a.glb']), two: await many(['a.glb', 'b.glb']), other: await many(['a.glb', 'c.glb']) }; },
  /** Not enough room: what is hidden is not made ready, and what is seen is drawn all the same. */
  async full() { const p = piece(), wide = open(1.5e9); wide.drawer.tell(p.all, []); await wide.rest('0/seen'); wide.drawer.tell([off(p.all, 'group', true)], []); await wide.rest('0/seen', 100); const want = wide.pixels('0/seen'); wide.stop(); const x = open(6e6); x.drawer.tell(p.all, []); const r = await x.rest('0/seen', 200), b = x.drawer.stats(); x.drawer.tell([off(p.all, 'group', true)], []); await x.rest('0/seen', 100); const got = x.pixels('0/seen'), on = some(got); x.stop(); return { r, same: far(got, want), bytes: b.bytes, preparing: b.preparing, on }; },
  /** It is switched on in the middle: never half a picture. */
  async early() { const p = piece(), out: number[] = []; let want: Img | null = null; for (const after of [400, 3, 6, 9, 12, 15, 18, 22, 26, 30, 36]) { const x = open(1.5e9); x.drawer.tell(p.all, []); x.image('0/seen'); await x.rest('0/seen', after); x.drawer.tell([off(p.all, 'group', true)], []); for (let i = 0; i < 400; i++) { x.image('0/seen'); if (!x.drawer.waiting().length) break; await new Promise(q => setTimeout(q, 4)); } const a = x.pixels('0/seen'); if (want) out.push(far(a, want)); else want = a; x.stop(); } return { out }; },
};
