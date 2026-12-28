// What test/ahead-real.cjs asks: things that are switched off and made ready beforehand, by a drawer that plays a piece.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { Drawn, Value } from '@artlux/ix-contracts';
import { createDrawer, type Drawer } from '../../src/index.ts';
import { files, key, n, rgb, tree, type Node } from './kit.ts';

const SIDE = 1024, picture = (hue: number) => { const c = document.createElement('canvas'); c.width = c.height = SIDE; const g = c.getContext('2d')!; for (let k = 0; k < 16; k++) { g.fillStyle = `hsl(${hue + k * 9} 80% ${30 + k * 3}%)`; g.fillRect((k % 4) * SIDE / 4, Math.floor(k / 4) * SIDE / 4, SIDE / 4, SIDE / 4); } return c; };
const model = async (map: HTMLCanvasElement, shape: THREE.BufferGeometry) => { const t = new THREE.CanvasTexture(map); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Scene(); s.add(new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ map: t }))); return new Uint8Array(await new GLTFExporter().parseAsync(s, { binary: true }) as ArrayBuffer); };
const same = picture(0); files['a.glb'] = await model(same, new THREE.BoxGeometry(0.2, 0.2, 0.2)); files['b.glb'] = await model(same, new THREE.SphereGeometry(0.15)); files['c.glb'] = await model(picture(180), new THREE.BoxGeometry(0.2, 0.2, 0.2));
/** A sky as a Radiance file: light above, dark below, red to one side. */
files['sky.hdr'] = (() => { const w = 2048, h = 1024, head = new TextEncoder().encode(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`), o = new Uint8Array(head.length + w * h * 4); o.set(head); for (let y = 0, k = head.length; y < h; y++) for (let x = 0; x < w; x++, k += 4) { o[k] = 90 + x * 120 / w; o[k + 1] = o[k + 2] = y < h / 2 ? 150 : 40; o[k + 3] = 128; } return o; })();
type Img = Uint8Array;
const at = (x: number): Value => ({ kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1] }) as Value;
function open(bytes: number | null, leaf?: Parameters<typeof createDrawer>[0]['leaf']) {
  const renderer = new THREE.WebGLRenderer({ canvas: Object.assign(document.createElement('canvas'), { width: 64, height: 64 }) }), read: string[] = [];
  const drawer: Drawer = createDrawer({ renderer, read: async f => { read.push(f); const b = files[f]; if (!b) throw new Error(`There is no ${f}.`); return b.slice(); }, ...(leaf && { leaf }), ...(bytes !== null && { prepare: { bytes } }) }); let t = 0;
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
    const x = open(1.5e9), p = piece(); x.drawer.tell(p.all, []); x.image('0/seen'); await x.rest('0/seen');
    const first = x.pixels('0/seen'), r = await x.rest('0/seen'), later = x.pixels('0/seen'), said = x.drawer.said(), i = x.renderer.info, count = () => ({ programs: i.programs!.length, textures: i.memory.textures, geometries: i.memory.geometries }), before = count(), stats = x.drawer.stats();
    // Switched on: whole in the same image, and nothing new is sent or made.
    x.drawer.tell([off(p.all, 'group', true)], []); const on = x.pixels('0/seen'), waits = x.drawer.waiting(), after = count();
    x.drawer.tell([off(p.all, 'inner', true)], []); const inner = x.pixels('0/seen'), third = count(); x.drawer.tell([off(p.all, 'asleep', true)], []); const other = x.pixels('0/asleep'), last = count(), slept = x.drawer.waiting();
    // As one who has prepared nothing sees it.
    const y = open(null); y.drawer.tell(p.all.map(d => ('Enabled' in d.in && d.in.Enabled === false ? { ...d, in: { ...d.in, Enabled: true } } : d)), []); await y.rest('0/seen'); y.pixels('0/seen'); const plain = y.pixels('0/seen'); await y.rest('0/asleep'); const plainOther = y.pixels('0/asleep'); y.stop();
    const out = { r, unseen: far(first, later), said: said.problems.length + said.outs.length + said.events.length, before, after, third, last, waits, slept, grew: far(on, later), seen: [first, on, inner, plain, other, plainOther].map(some), whole: far(inner, plain), other: far(other, plainOther), read: [...x.read].sort(), bytes: stats.bytes, preparing: stats.preparing };
    x.stop(); return { ...out, left: x.drawer.stats().bytes };
  },
  /** Each picture in a model: no address is asked for (the page stands still until the browser has noted it), and it is the same picture as from three.js. */
  async direct() {
    const was = URL.createObjectURL; let asked = 0; URL.createObjectURL = b => { asked++; return was.call(URL, b); };
    try {
      const x = open(1.5e9), p = piece(); x.drawer.tell(p.all.map(d => ('Enabled' in d.in && d.in.Enabled === false && d.node !== 'asleep' ? { ...d, in: { ...d.in, Enabled: true } } : d)), []); await x.rest('0/seen'); const ours = asked, seen = some(x.pixels('0/seen')); x.stop();
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { Files } = await import('../../src/core/files.ts'), usual = await new GLTFLoader().parseAsync(files['c.glb']!.slice().buffer as ArrayBuffer, ''), theirs = asked - ours, f = new Files(async k => files[k]!.slice(), () => {}), h = f.ask('c.glb', 'gltf', true); for (let k = 0; k < 400 && h.coming; k++) await new Promise(q => setTimeout(q, 5));
      const map = (g: unknown) => (((g as typeof usual).scene.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial).map!, bytes = (t: THREE.Texture) => { const i = t.image as ImageBitmap, c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d')!; g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data as unknown as Img; }, a = map(usual), b = map(h.value);
      const out = { ours, theirs, seen, apart: far(bytes(a), bytes(b)), wide: (b.image as ImageBitmap).width, same: [a, b].map(t => [t.flipY, t.colorSpace, t.minFilter, t.wrapS, t.generateMipmaps, t.userData.mimeType, t.premultiplyAlpha].join()) }; f.dispose(); return out;
    } finally { URL.createObjectURL = was; }
  },
  /** Forty models at once, only to have them ready: they are opened one after the other. Who is asked for by something that is seen comes at once. */
  async line() {
    const { Files } = await import('../../src/core/files.ts'), at: Record<string, number> = {}, t0 = performance.now(), f = new Files(async k => { at[k] = performance.now() - t0; return files['c.glb']!.slice(); }, () => {}), all = Array.from({ length: 40 }, (_, k) => `${k}.glb`), held = all.map(k => f.ask(k, 'gltf', true)), first = Object.keys(at).length;
    f.ask('39.glb', 'gltf'); await new Promise(q => setTimeout(q, 0)); const hurried = at['39.glb']; for (let k = 0; k < 2000 && held.some(h => h.coming); k++) await new Promise(q => setTimeout(q, 5)); const times = Object.values(at).sort((a, b) => a - b); let most = 0; for (const a of times) most = Math.max(most, times.filter(b => b >= a && b < a + 16).length); f.dispose(); return { first, hurried, most, all: times.length, open: held.filter(h => h.value).length, ms: Math.round(performance.now() - t0) };
  },
  /** A material whose picture is still being opened: until then there is nothing, never the thing in its plain colour; and with another picture the one before stays. */
  async opens() {
    let there = false; const one = (hue: string) => { const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d')!; g.fillStyle = hue; g.fillRect(0, 0, 8, 8); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { texture: t, width: 8, height: 8 } as never; }, red = one('#ff0000'), green = one('#00ff00');
    const x = open(null, (p, _, say) => { const f = (p as { file: string }).file; if (f === 'gone.png') { say!('gone.png: It is not there.'); return null; } return f === 'red.png' ? there ? red : null : there ? green : null; }), scene = (file: string) => tree(n('renderer-3d', { Scene: [n('ambient-light', { Strength: 3 } as Record<string, Value>, 'soft'), n('sphere', { Radius: 300, Material: n('pbr-material', { Picture: { kind: 'image', file } as Value }, 'skin') }, 'ball')], Width: 64, Height: 64 }, 'r'));
    const middle = () => { const p = x.pixels('0/r'), k = (32 * 64 + 32) * 4; return [...p.slice(k, k + 3)].map(v => (v > 90 ? 1 : 0)).join(''); }, waits = () => x.drawer.waiting().includes('0/skin'), go = async (many = 30) => { for (let k = 0; k < many; k++) { x.image('0/r'); await new Promise(q => setTimeout(q, 4)); } };
    x.drawer.tell(scene('red.png'), []); await go(); const before = [some(x.pixels('0/r')), waits()]; there = true; await x.rest('0/r'); const red1 = [middle(), waits()];
    there = false; x.drawer.tell(scene('green.png'), []); await go(5); const between = [middle(), waits()]; there = true; await x.rest('0/r'); const green1 = [middle(), waits()];
    x.drawer.tell(scene('gone.png'), []); await go(5); const gone = [some(x.pixels('0/r')) > 100, waits()]; x.stop(); return { before, red1, between, green1, gone };
  },
  /** A sheet with a layer that is switched off: until that was drawn once where nobody sees it, the sheet counts as not ready, so it happens behind the loading picture. Only when a piece opens, and never for long. */
  async first() {
    const go = async (bytes: number | null) => {
      const x = open(bytes), flat = (id: string, on: boolean) => n('draw-picture', { Picture: n('renderer-3d', { Scene: [n('ambient-light', {}, `${id}-light`), n('box', {}, `${id}-box`)], Width: 64, Height: 64 }, `${id}-r`), Enabled: on }, id), all = tree(n('renderer-2d', { Layers: [flat('on', true), flat('off', false)], Width: 128, Height: 128 }, 'sheet'));
      x.drawer.tell(all, []); const t0 = performance.now(); let waits = 0, ready = 0; for (let k = 0; k < 400 && !ready; k++) { x.image('0/sheet'); if (x.drawer.waiting().length) waits++; else ready = k; await new Promise(q => setTimeout(q, 4)); }
      const ms = performance.now() - t0, layer = (x.drawer as unknown as { ready: Map<string, unknown> }).ready.has('0/sheet 0/off'); await x.rest('0/sheet'); let again = 0; x.drawer.tell(tree(n('box', {}, 'more')), []); for (let k = 0; k < 40; k++) { x.image('0/sheet'); if (x.drawer.waiting().length) again++; } x.stop(); return { waits, ready, ms: Math.round(ms), layer, again };
    };
    return { with: await go(1.5e9), without: await go(null) };
  },
  /** The same picture in two models is on the card once. */
  async once() { const g = (f: string[]) => tree(n('renderer-3d', { Scene: f.map((File, i) => n('model-file', { File }, `m${i}`)), Width: 64, Height: 64 }, 'r')), many = async (f: string[]) => { const x = open(null); x.drawer.tell(g(f), []); await x.rest('0/r'); const b = x.drawer.stats().bytes; x.drawer.tell([], ['0/m0']); await x.rest('0/r', 5); const p = some(x.pixels('0/r')); x.stop(); return { b, p }; }; return { one: await many(['a.glb']), two: await many(['a.glb', 'b.glb']), other: await many(['a.glb', 'c.glb']) }; },
  /** Not enough room: what is hidden is not made ready, and what is seen is drawn all the same. */
  async full() { const p = piece(), wide = open(1.5e9); wide.drawer.tell(p.all, []); await wide.rest('0/seen'); wide.drawer.tell([off(p.all, 'group', true)], []); await wide.rest('0/seen', 100); const want = wide.pixels('0/seen'); wide.stop(); const x = open(6e6); x.drawer.tell(p.all, []); const r = await x.rest('0/seen', 200), b = x.drawer.stats(); x.drawer.tell([off(p.all, 'group', true)], []); await x.rest('0/seen', 100); const got = x.pixels('0/seen'), on = some(got); x.stop(); return { r, same: far(got, want), bytes: b.bytes, preparing: b.preparing, on }; },
  /** Another scene comes, with nodes of its own and a model that a store in the piece has held switched off. Without the store it is read only then. */
  async store() {
    const lit = () => [n('sun-light', {}, 'sun'), n('ambient-light', {}, 'soft')], go = async (kept: boolean) => {
      const x = open(1.5e9), one = n('renderer-3d', { Scene: [...lit(), n('box', { Transform: at(-300) }, 'box')], Width: 480, Height: 270 }, 'one'), held = n('renderer-3d', { Scene: [...lit(), n('model-file', { File: 'c.glb', Enabled: false }, 'held')], Width: 480, Height: 270 }, 'store'), two = n('renderer-3d', { Scene: [...lit(), n('model-file', { File: 'c.glb' }, 'own')], Width: 480, Height: 270 }, 'two');
      const sheet = (now: Node) => tree(n('renderer-2d', { Layers: [n('draw-picture', { Picture: now, Height: 1000 }, 'shown'), ...(kept ? [n('draw-picture', { Picture: held, Enabled: false }, 'aside')] : [])], Width: 480, Height: 270 }, 'sheet'));
      const a = sheet(one), b = sheet(two); x.drawer.tell(a, []); await x.rest('0/sheet'); const early = [...x.read]; await new Promise(q => setTimeout(q, 6000)); x.image('0/sheet');
      x.drawer.tell(b, a.filter(d => !b.some(e => key(e) === key(d))).map(key)); const first = x.pixels('0/sheet'); let images = 1; for (; images < 400 && x.drawer.waiting().length; images++) { x.image('0/sheet'); await new Promise(q => setTimeout(q, 4)); } const last = x.pixels('0/sheet'), read = [...x.read]; x.stop(); return { early, images, read, whole: far(first, last), seen: some(last) };
    };
    return { with: await go(true), without: await go(false) };
  },
  /** Which shaders are drawn with before the driver has said that they are there: that image waits for it, often for a second. First what is switched off, made ready beforehand; then a scene that is seen at once. */
  async links() {
    const lit = () => [n('sun-light', { Shadow: true } as Record<string, Value>, 'sun'), n('ambient-light', {}, 'soft')], look = (id: string) => n('effects', { Bloom: 1, Blur: 0.6, Shade: 0.5, Vignette: 0.3, Tone: 'Film' } as Record<string, Value>, id) as unknown as Value;
    const deep = (id: string, more: Record<string, Value>) => n('renderer-3d', { ...more, Scene: [...lit(), n('box', { Transform: at(0) }, `${id}-box`), n('copy-to-points', { Entities: [n('cylinder', { Radius: 4, Height: 20 }, `${id}-post`)], Points: n('scatter', { Count: 3000 }, `${id}-many`) } as Record<string, Value | Node | Node[]>, `${id}-crowd`), n('sea-3d', { Level: 40, Time: 3, Look: 'Real' } as Record<string, Value>, `${id}-sea`)], Effects: look(`${id}-fx`), Width: 480, Height: 270 }, id);
    const go = async (beforehand: boolean) => {
      const x = open(1.5e9), gl = x.renderer.getContext() as WebGL2RenderingContext, made = new Map<WebGLProgram, string>(), there = new Set<WebGLProgram>(), used = new Set<WebGLProgram>(), late: string[] = [];
      const link = gl.linkProgram.bind(gl), use = gl.useProgram.bind(gl), ask = gl.getProgramParameter.bind(gl);
      gl.getProgramParameter = (p, k) => { const v = ask(p, k); if (k === 0x91b1 && v) there.add(p); return v; };
      gl.linkProgram = p => { made.set(p, gl.getAttachedShaders(p)!.map(s => gl.getShaderSource(s)!).join('').replace(/^#.*$/gm, '').slice(-160).replace(/\s+/g, ' ')); link(p); };
      gl.useProgram = p => { if (p && !used.has(p)) { used.add(p); if (!there.has(p)) late.push(made.get(p) ?? ''); } use(p); };
      const small = n('renderer-3d', { Scene: [...lit(), n('box', {}, 'box')], Width: 480, Height: 270 }, 'seen'), hidden = deep('asleep', { Enabled: false }), all = [...new Map([...tree(small), ...tree(hidden)].map(d => [key(d), d])).values()];
      const turn = async (k: string) => { for (let i = 0; i < 600 && (i < 3 || x.drawer.waiting().length || x.drawer.stats().preparing); i++) { x.image(k); await new Promise(q => setTimeout(q, 4)); } };
      if (beforehand) { x.drawer.tell(all, []); await turn('0/seen'); const before = late.splice(0), n0 = made.size; x.drawer.tell([off(all, 'asleep', true)], []); x.image('0/asleep'); const now = made.size - n0; await turn('0/asleep'); const seen = some(x.pixels('0/asleep')); x.stop(); return { before, now, after: late, made: made.size, seen }; }
      x.drawer.tell(tree(deep('first', {})), []); await turn('0/first'); const seen = some(x.pixels('0/first')); x.stop(); return { late, made: made.size, seen };
    };
    return { hidden: await go(true), first: await go(false) };
  },
  /** A sky of its own: how much of it is sent in one image, and which shaders are drawn with too early. Made ready beforehand and then left alone for a while, or seen at once. */
  async sky() {
    const go = async (beforehand: boolean) => {
      const x = open(1.5e9), gl = x.renderer.getContext() as WebGL2RenderingContext, there = new Set<WebGLProgram>(), used = new Set<WebGLProgram>(); let late = 0, sent = 0, most = 0; const use = gl.useProgram.bind(gl), ask = gl.getProgramParameter.bind(gl), part = gl.texSubImage2D.bind(gl) as (...a: unknown[]) => void;
      gl.getProgramParameter = (p, k) => { const v = ask(p, k); if (k === 0x91b1 && v) there.add(p); return v; }; gl.useProgram = p => { if (p && !used.has(p)) { used.add(p); if (!there.has(p)) late++; } use(p); };
      (gl as unknown as { texSubImage2D: unknown }).texSubImage2D = (...a: unknown[]) => { if (a.length > 7 && a[7] === gl.HALF_FLOAT) sent += (a[4] as number) * (a[5] as number) * 8; part(...a); };
      const all = tree(n('renderer-3d', { Scene: [n('skybox-light', { File: 'sky.hdr', Background: true }, 'air'), n('sphere', { Radius: 200, Material: n('pbr-material', { Roughness: 0.2, Metalness: 1 }, 'metal') }, 'ball')], Width: 480, Height: 270, ...(beforehand && { Enabled: false }) }, 'r')), small = tree(n('renderer-3d', { Scene: [n('box', {}, 'box')], Width: 480, Height: 270 }, 'seen'));
      const image = (k: string) => { sent = 0; const i = x.image(k); most = Math.max(most, sent); return i; }, turn = async (k: string) => { let i = 0; for (; i < 600 && (i < 3 || x.drawer.waiting().length || x.drawer.stats().preparing); i++) { image(k); await new Promise(q => setTimeout(q, 4)); } return i; };
      if (!beforehand) { x.drawer.tell(all, []); const images = await turn('0/r'), picture = x.pixels('0/r'); x.stop(); return { late, most, images, picture, again: 0 }; }
      x.drawer.tell([...all, ...small], []); await turn('0/seen'); for (let i = 0; i < 24; i++) { x.image('0/seen'); await new Promise(q => setTimeout(q, 500)); }
      const early = most; late = most = 0; x.drawer.tell([off(all, 'r', true)], []); image('0/r'); const again = most, waits = x.drawer.waiting().length, picture = x.pixels('0/r'); x.stop(); return { late, most: early, images: waits + 1, picture, again };
    }, a = await go(true), b = await go(false); return { hidden: { ...a, picture: some(a.picture) }, first: { ...b, picture: some(b.picture) }, apart: far(a.picture, b.picture) };
  },
  /** A driver that never ends its work: which programs with the code of the author was it asked for? */
  async own() {
    const x = open(1.5e9), gl = x.renderer.getContext() as WebGL2RenderingContext, link = gl.linkProgram.bind(gl), ask = gl.getProgramParameter.bind(gl), lamps: boolean[] = [], mine = new Set<WebGLProgram>();
    gl.getProgramParameter = (p, k) => k === 0x91b1 && mine.has(p) ? false : ask(p, k); gl.linkProgram = p => { const s = gl.getAttachedShaders(p)!.map(s => gl.getShaderSource(s)!).join(''); if (/0\.12345/.test(s)) { mine.add(p); lamps.push(/#define USE_FOG/.test(s)); } link(p); };
    const of = (id: string, more: Record<string, Value>, Material?: Node) => n('renderer-3d', { ...more, Scene: [n('sun-light', {}, 'sun'), n('fog', {}, 'mist'), n('box', { ...(Material && { Material }) } as Record<string, Value | Node>, `${id}-box`)], Width: 480, Height: 270 }, id);
    const skin = n('shader-material', { Code: 'void main() { colour = vec3(0.12345, 0.5, 0.2); }' }, 'skin'), all = [...new Map([...tree(n('renderer-2d', { Width: 64, Height: 64 }, 'seen')), ...tree(of('asleep', { Enabled: false }, skin))].map(d => [key(d), d])).values()];
    x.drawer.tell(all, []); for (let i = 0; i < 400; i++) { x.image('0/seen'); await new Promise(q => setTimeout(q, 4)); } x.stop(); return { apart: lamps.filter(f => !f).length, scene: lamps.filter(f => f).length };
  },
  /** What one sees through and has two sides: three.js counts each drawing as a change of it. `asked`: how often shaders were asked for while nothing changed. */
  async sides() {
    const clear = (id: string, x: number) => n('sphere', { Radius: 60, Transform: at(x), Material: n('pbr-material', { Colour: rgb('#40a0ff'), Opacity: 0.4, 'Both Sides': true } as Record<string, Value>, `${id}-thin`) } as Record<string, Value | Node | Node[]>, `${id}-ball`), lit = () => [n('sun-light', { Shadow: true } as Record<string, Value>, 'sun'), n('ambient-light', {}, 'soft')];
    const glassy = (id: string) => n('sphere', { Radius: 50, Transform: at(0), Material: n('glass-material', { 'Both Sides': true } as Record<string, Value>, `${id}-glass`) } as Record<string, Value | Node | Node[]>, `${id}-pane`), of = (id: string, more: Record<string, Value>) => n('renderer-3d', { ...more, Scene: [...lit(), clear(id, -200), glassy(id), n('model-file', { File: 'c.glb', Transform: at(200) }, `${id}-c`)], Width: 480, Height: 270 }, id);
    const x = open(1.5e9), all = [...new Map([...tree(of('seen', {})), ...tree(of('asleep', { Enabled: false })), ...tree(of('later', { Enabled: false }))].map(d => [key(d), d])).values()], compile = x.renderer.compile.bind(x.renderer); let asked = 0; x.renderer.compile = (...a) => { asked++; return compile(...a); };
    x.drawer.tell(all, []); const r = await x.rest('0/seen'), preparing = x.drawer.stats().preparing; asked = 0; for (let i = 0; i < 10; i++) x.image('0/seen'); const quiet = asked, programs = x.renderer.info.programs!.length;
    x.drawer.tell([off(all, 'later', true)], []); const on = x.pixels('0/later'), waits = x.drawer.waiting(), made = x.renderer.info.programs!.length - programs, seen = x.pixels('0/seen'); x.stop(); return { images: r.images, preparing, quiet, waits, made, on: some(on), apart: far(on, seen) };
  },
  /** Six models with a large picture each, seen without having been made ready: how much goes to the card in one image, and is it the same picture as after a rest. */
  async heavy() {
    for (let k = 0; k < 6; k++) files[`h${k}.glb`] = await model(picture(k * 55), new THREE.BoxGeometry(0.2, 0.2, 0.2 + k * 0.01));
    const go = async (Enabled: boolean) => {
      const x = open(Enabled ? null : 1.5e9), gl = x.renderer.getContext() as unknown as Record<string, (...a: unknown[]) => void>; let sent = 0, most = 0, all = 0; for (const k of ['texSubImage2D', 'texImage2D']) { const was = gl[k]!.bind(gl); gl[k] = (...a) => { const i = a.at(-1) as { width?: number; height?: number } | null, h = a.length > 7 ? [a[4], a[5]] as number[] : [i?.width ?? 0, i?.height ?? 0]; if (i && typeof i === 'object') sent += h[0]! * h[1]! * 4; was(...a); }; }
      const l = [...new Map([...tree(n('renderer-3d', { Scene: [n('sun-light', {}, 'sun'), n('box', {}, 'box')], Width: 480, Height: 270 }, 'small')), ...tree(n('renderer-3d', { Enabled, Scene: [n('sun-light', {}, 'sun'), n('ambient-light', {}, 'soft'), ...Array.from({ length: 6 }, (_, k) => n('model-file', { File: `h${k}.glb`, Transform: at(k * 220 - 550) }, `m${k}`))], Width: 480, Height: 270 }, 'r'))].map(d => [key(d), d])).values()];
      const image = (k: string) => { sent = 0; x.image(k); most = Math.max(most, sent); all += sent; }; let images = 0; x.drawer.tell(l, []);
      if (!Enabled) { await x.rest('0/small'); x.drawer.tell([off(l, 'r', true)], []); }
      for (; images < 400 && (images < 3 || x.drawer.waiting().length); images++) { image('0/r'); await new Promise(q => setTimeout(q, 4)); }
      const p = x.pixels('0/r'); x.stop(); return { images, most, all, p };
    }, a = await go(true), b = await go(false); return { images: a.images, most: a.most, all: a.all, ready: b.images, seen: some(a.p), apart: far(a.p, b.p) };
  },
  /** It is switched on in the middle: never half a picture. */
  async early() { const p = piece(), out: number[] = []; let want: Img | null = null; for (const after of [400, 3, 6, 9, 12, 15, 18, 22, 26, 30, 36]) { const x = open(1.5e9); x.drawer.tell(p.all, []); x.image('0/seen'); await x.rest('0/seen', after); x.drawer.tell([off(p.all, 'group', true)], []); for (let i = 0; i < 400; i++) { x.image('0/seen'); if (!x.drawer.waiting().length) break; await new Promise(q => setTimeout(q, 4)); } const a = x.pixels('0/seen'); if (want) out.push(far(a, want)); else want = a; x.stop(); } return { out }; },
};
