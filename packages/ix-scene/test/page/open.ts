// Pictures and models are opened without an address of the browser, and look as they did with one.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { Assets } from '../../src/assets.ts';
import { Pictures } from '../../src/pictures.ts';

type Bytes = Uint8Array<ArrayBuffer>;
const text = (s: string): Bytes => new TextEncoder().encode(s), join = (...all: ArrayLike<number>[]): Bytes => { const to = new Uint8Array(all.reduce((n, a) => n + a.length, 0)); let i = 0; for (const a of all) { to.set(a, i); i += a.length; } return to; };
const paint = (w: number, h: number) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d')!; for (let x = 0; x < w; x += 8) for (let y = 0; y < h; y += 8) { g.fillStyle = `rgb(${x * 4 % 256} ${y * 7 % 256} ${(x ^ y) % 256})`; g.fillRect(x, y, 8, 8); } g.clearRect(0, 0, 16, 16); return c; };
const as = async (c: OffscreenCanvas, type: string): Promise<Bytes> => new Uint8Array(await (await c.convertToBlob({ type, quality: 0.9 })).arrayBuffer());
/** A photo that was held upright: the turn stands in its Exif. */
const turned = (jpg: Bytes): Bytes => join(jpg.subarray(0, 2), [0xff, 0xe1, 0, 34, ...text('Exif\0\0II*\0'), 8, 0, 0, 0, 1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0], jpg.subarray(2));
const svg = (size: string) => text(`<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 90 60"><defs><linearGradient id="a"><stop stop-color="#f40"/><stop offset="1" stop-color="#04f"/></linearGradient></defs><rect width="90" height="60" fill="url(#a)"/><circle cx="30" cy="30" r="20" fill="#fff8"/><text x="8" y="50" font-size="14">é ü</text></svg>`);

/** What a picture shows, dot by dot. */
const dots = (e: unknown, w: number, h: number) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(e as CanvasImageSource, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
const apart = (a: Uint8ClampedArray, b: Uint8ClampedArray) => { let n = Math.abs(a.length - b.length); for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
const make = URL.createObjectURL.bind(URL); let calls = 0; URL.createObjectURL = o => { calls++; return make(o); };
const before = async (b: Bytes, type: string) => { const e = new Image(), u = make(new Blob([b], { type })); await new Promise<void>((yes, no) => { e.onload = () => yes(); e.onerror = () => no(new Error('no image')); e.src = u; }); return e; };
const shape = (e: HTMLImageElement) => [e.naturalWidth || 1024, e.naturalHeight || 1024] as const;

async function pictures() {
  const c = paint(320, 200), files: Record<string, [Bytes, string]> = {
    'a.png': [await as(c, 'image/png'), 'image/png'], 'a.webp': [await as(c, 'image/webp'), 'image/webp'], 'turned.jpg': [turned(await as(c, 'image/jpeg')), 'image/jpeg'],
    'sized.svg': [svg('width="180" height="120"'), 'image/svg+xml'], 'free.svg': [svg(''), 'image/svg+xml'], 'wrong.png': [await as(c, 'image/jpeg'), 'image/png'], 'none.avatar': [await as(c, 'image/png'), ''],
  };
  const read = async (p: string) => (p in files ? files[p]![0] : text('this is no picture')), all = new Pictures({ list: null, read }), own = new Assets({ list: null, read: p => read(p.replace('x/', '')) }, 'x'), out: Record<string, unknown> = {};
  for (const [name, [b, type]] of Object.entries(files)) {
    calls = 0; let l: { texture: THREE.Texture; width: number; height: number } | null = null, wrong = '';
    for (let i = 0; i < 200 && !l?.width && !wrong; i++) { l = all.single({ kind: 'image', file: name }, x => { wrong = x; }); await new Promise(q => setTimeout(q, 10)); }
    const mine = await own.texture(name), was = await before(b, type), [w, h] = shape(was), ref = dots(was, w, h);
    out[name] = { wrong, calls, size: [l!.width, l!.height], was: [w, h], node: apart(ref, dots(l!.texture.image, w, h)), code: apart(ref, dots(mine.image, w, h)), space: mine.colorSpace };
  }
  let wrong = ''; for (let i = 0; i < 200 && !wrong; i++) { all.single({ kind: 'image', file: 'broken.png' }, x => { wrong = x; }); await new Promise(q => setTimeout(q, 10)); }
  const broken = await own.texture('broken.png').then(() => 'opened', () => 'refused');
  all.dispose(); own.dispose(); return { out, wrong, broken };
}

/** The same model twice: whole in one file, and with its files beside it. */
async function models() {
  const c = paint(256, 128), map = new THREE.CanvasTexture(c as unknown as HTMLCanvasElement); map.colorSpace = THREE.SRGBColorSpace; map.flipY = false;
  const glb = new Uint8Array(await new GLTFExporter().parseAsync(new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshStandardMaterial({ map })), { binary: true }) as ArrayBuffer);
  const n = new DataView(glb.buffer).getUint32(12, true), j = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + n))), bin = glb.slice(28 + n);
  const v = j.bufferViews[j.images[0].bufferView], png = bin.slice(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
  const parts = structuredClone(j); parts.buffers[0].uri = 'my%20numbers.bin'; parts.images[0] = { uri: 'skins/a.png' };
  const files: Record<string, Bytes> = { 'one.glb': glb, 'parts.gltf': text(JSON.stringify(parts)), 'my numbers.bin': bin, 'skins/a.png': png, 'lost.gltf': text(JSON.stringify({ ...parts, images: [{ uri: 'skins/b.png' }] })) };
  const own = new Assets({ list: async () => Object.keys(files), read: async p => files[p.replace('x/', '')]! }, 'x'), out: Record<string, unknown> = {};
  const look = (g: { scene: THREE.Object3D }) => { let m: THREE.Mesh | null = null; g.scene.traverse(o => { if ((o as THREE.Mesh).isMesh) m = o as THREE.Mesh; }); const t = (m!.material as THREE.MeshStandardMaterial).map!; return { t, at: m!.geometry.attributes.position!.array, seen: dots(t.image, 256, 128), about: [t.flipY, t.colorSpace, t.wrapS, t.minFilter, t.userData.mimeType] }; };
  const was = look(await new GLTFLoader().parseAsync(glb.slice().buffer, '')); const theirs = calls;
  for (const name of ['one.glb', 'parts.gltf']) { calls = 0; const is = look(await own.gltf(name)); out[name] = { calls, apart: apart(was.seen, is.seen), about: is.about, was: was.about, points: is.at.length === was.at.length && is.at.every((x, i) => x === was.at[i]) }; }
  const lost = await own.gltf('lost.gltf').then(() => 'opened', e => (e as Error).message);
  own.dispose(); return { out, lost, theirs };
}
Object.assign(window, { pictures, models, ready: true });
