// Files of the project, read once and shared by all nodes: models, texts, and the letters of our own font.
/// <reference path="../env.d.ts" />
import * as THREE from 'three';
import { readSvg, svgText } from '@artlux/ix-contracts/svg';
import { readHdr } from './hdr.ts';
import { wholeOf } from './size.ts';
import type { Font } from 'three/addons/loaders/FontLoader.js';

export type As = 'gltf' | 'sky' | 'svg' | 'text' | 'bytes' | 'font' | 'letters';
type Pixels = THREE.Texture['source'];
interface Held { value: unknown; wrong: string | null; coming: boolean; free?: () => void }
const short = (p: string) => p.slice(p.lastIndexOf('/') + 1), words = (e: unknown) => e instanceof Error ? e.message : String(e);

/** The name of a font of the project is a number: two files may differ only in a sign that a name cannot have, and a font that was saved again is another one. */
let fonts = 0;
export class Files {
  private readonly all = new Map<string, Held>();
  private readonly read: ((path: string) => Promise<Uint8Array>) | undefined;
  private readonly arrived: (id: string) => void;
  constructor(read: ((path: string) => Promise<Uint8Array>) | undefined, arrived: (id: string) => void) { this.read = read; this.arrived = arrived; }
  id(path: string, as: As): string { return `${as} ${path}`; }
  ask(path: string, as: As): Held {
    const id = this.id(path, as);
    let h = this.all.get(id);
    if (!h) {
      const made: Held = h = { value: null, wrong: null, coming: true };
      this.all.set(id, h);
      this.open(path, as, made).then(v => { made.value = v; }, e => { made.wrong = path ? `${short(path)}: ${words(e)}` : words(e); }).finally(() => { made.coming = false; if (this.all.get(id) === made) this.arrived(id); else made.free?.(); });
    }
    return h;
  }
  private async open(path: string, as: As, h: Held): Promise<unknown> {
    if (as === 'letters' && !path) return ourFont();
    if (as === 'font' && !path) return ourFaces();
    if (!this.read) throw new Error('No files can be read here.');
    const bytes = await this.read(path), whole = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    if (as === 'bytes') return bytes;
    if (as === 'svg') return readSvg(svgText(bytes));
    if (as === 'text') return new TextDecoder().decode(bytes);
    if (as === 'letters') return font([whole]);
    if (as === 'font') {
      const f = new FontFace(`ix ${++fonts}`, whole);
      try { await f.load(); } catch { throw new Error('This is no font. TTF, OTF, WOFF and WOFF2 work.'); }
      document.fonts.add(f); h.free = () => { document.fonts.delete(f); };
      return f;
    }
    if (as === 'sky') { const s = await readHdr(whole); h.free = () => s.picture.texture.dispose(); return s; }
    const g = await gltf(whole), mine = this.share(g);
    h.free = () => { letGo(g.scenes); for (const k of mine) { const x = this.same.get(k); if (x && !--x.users) { this.same.delete(k); (x.source.data as { close?: () => void } | null)?.close?.(); } } };
    return g;
  }
  /** Pictures that are the same in several models lie in the memory and on the card once: told by what is in them, not by their names. */
  private readonly same = new Map<string, { source: Pixels; users: number }>();
  private share(g: Awaited<ReturnType<typeof gltf>>): string[] {
    const mine: string[] = [], done = new Map<Pixels, Pixels>(), json = g.parser.json as { textures?: { source?: number; extensions?: Record<string, { source?: number }> }[]; images?: { uri?: string; bufferView?: number }[]; bufferViews?: { byteOffset?: number; byteLength: number }[] }, body = (g.parser.extensions as Record<string, { body?: ArrayBuffer } | undefined>).KHR_binary_glTF?.body;
    for (const [t, at] of g.parser.associations as Map<unknown, { textures?: number }>) {
      const x = t as THREE.Texture; if (!x.isTexture || at?.textures === undefined || done.has(x.source)) continue;
      const own = x.source;
      const def = json.textures?.[at.textures], image = json.images?.[Object.values(def?.extensions ?? {}).find(e => e.source !== undefined)?.source ?? def?.source ?? -1], view = image?.bufferView === undefined ? undefined : json.bufferViews?.[image.bufferView];
      const key = view && body ? printOf(new Uint8Array(body, view.byteOffset ?? 0, view.byteLength)) : image?.uri ? printOf(new TextEncoder().encode(image.uri)) : `alone ${own.uuid}`;
      let s = this.same.get(key); if (!s) this.same.set(key, s = { source: own, users: 0 }); s.users++; mine.push(key); done.set(own, s.source);
    }
    // Also the twins of a picture that the loader has made for a second place in a material.
    const put = (x: THREE.Texture) => { const to = done.get(x.source); if (to) x.source = to; };
    for (const t of g.parser.associations.keys()) if ((t as unknown as THREE.Texture).isTexture) put(t as unknown as THREE.Texture);
    for (const r of g.scenes) r.traverse(o => { for (const m of [(o as THREE.Mesh).material].flat()) if (m) for (const v of Object.values(m)) if ((v as THREE.Texture | null)?.isTexture) put(v as THREE.Texture); });
    for (const [own, to] of done) if (own !== to) (own.data as { close?: () => void } | null)?.close?.();
    return mine;
  }
  /** Saved again: the next who asks reads it again. */
  changed(paths: readonly string[]): string[] { const gone = [...this.all.keys()].filter(id => paths.includes(id.slice(id.indexOf(' ') + 1))); for (const id of gone) this.drop(id); return gone; }
  /** Only these are still used. Our font stays: it is small. */
  keep(used: Set<string>): void { for (const id of [...this.all.keys()]) if (!used.has(id) && id !== 'letters ' && id !== 'font ') this.drop(id); }
  private drop(id: string): void { const h = this.all.get(id)!; this.all.delete(id); if (!h.coming) h.free?.(); }
  dispose(): void { for (const id of [...this.all.keys()]) this.drop(id); }
}

async function gltf(bytes: ArrayBuffer) {
  const head = new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength)), binary = String.fromCharCode(...head) === 'glTF';
  let about: { extensionsRequired?: string[]; buffers?: { uri?: string }[]; images?: { uri?: string }[] };
  try { about = JSON.parse(new TextDecoder().decode(binary ? new Uint8Array(bytes, 20, new DataView(bytes).getUint32(12, true)) : new Uint8Array(bytes))); } catch { throw new Error('This is no 3D model. Save it as glb.'); }
  const needs = about.extensionsRequired ?? [];
  if (needs.includes('KHR_draco_mesh_compression')) throw new Error('This model is compressed (Draco). Save it as glb without compression.');
  if (needs.includes('KHR_texture_basisu')) throw new Error('The pictures of this model are compressed (KTX2). Save it as glb with PNG or JPEG pictures.');
  if ([...about.buffers ?? [], ...about.images ?? []].some(x => x.uri && !x.uri.startsWith('data:'))) throw new Error('This model needs other files beside it. Save it as one glb file.');
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
  // A model never asks the network.
  const manager = new THREE.LoadingManager(); manager.setURLModifier(u => { if (!/^(blob|data):/.test(u)) throw new Error('This model asks for something outside its file.'); return u; });
  const model = await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, ''); for (const s of model.scenes) floats(s); return Object.assign(model, { whole: wholeOf(model.scene) });
}
/** Whole numbers that a shader reads as they are (the bones of a skin, mostly) become fractions. Direct3D cannot read them so, and Chromium then writes the shader a second time, in the middle of the first image that shows it: 30 ms for each. */
export function floats(root: THREE.Object3D): void {
  root.traverse(o => {
    const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if (!g?.attributes) return;
    for (const [name, a] of Object.entries(g.attributes)) {
      const from = (a as THREE.InterleavedBufferAttribute).data?.array ?? a.array; if (a.normalized || from instanceof Float32Array || !ArrayBuffer.isView(from)) continue;
      const to = new THREE.BufferAttribute(new Float32Array(a.count * a.itemSize), a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) to.setComponent(i, k, a.getComponent(i, k)); g.setAttribute(name, to);
    }
  });
}
/** The bytes of a picture in one short text: two sums that go different ways, and the length. */
function printOf(b: Uint8Array): string {
  let p = 0x811c9dc5, q = 0x9e3779b9; const n = b.byteLength >> 2, v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let i = 0; i < n; i++) { const x = v.getUint32(i * 4, true); p = Math.imul(p ^ x, 0x01000193); p ^= p >>> 15; q = Math.imul(q + x, 0x85ebca6b); q ^= q >>> 13; }
  for (let i = n * 4; i < b.byteLength; i++) { p = Math.imul(p ^ b[i]!, 0x01000193); q = Math.imul(q + b[i]!, 0x85ebca6b); }
  return `${b.byteLength} ${p >>> 0} ${q >>> 0}`;
}
/** Everything a model holds on the graphics card. Its pictures themselves may be those of another model too. */
export function letGo(roots: THREE.Object3D[]): void {
  const things = new Set<{ dispose(): void }>();
  for (const r of roots) r.traverse(o => {
    const m = o as THREE.SkinnedMesh; if (m.geometry) things.add(m.geometry); if (m.skeleton) things.add(m.skeleton);
    for (const x of [m.material].flat()) if (x) { things.add(x); for (const v of Object.values(x)) if ((v as THREE.Texture | null)?.isTexture) { things.add(v as THREE.Texture); } }
  });
  for (const t of things) t.dispose();
}

const plain = (data: string) => Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), c => c.charCodeAt(0)).buffer;
let ours: Promise<Font> | null = null, faces: Promise<FontFace> | null = null;
/** The same font for Canvas 2D: one family, "ix Plex", in two weights. Each half has its own letters, as in the CSS of fontsource. */
const ourFaces = () => faces ??= (async () => {
  const [a, b, c, d] = await Promise.all([import('@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff2?inline'), import('@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-ext-600-normal.woff2?inline'), import('@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-700-normal.woff2?inline'), import('@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-ext-700-normal.woff2?inline')]);
  const usual = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD', rest = 'U+0100-0130, U+0132-0151, U+0154-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF';
  const all = ([[a, '600', usual], [b, '600', rest], [c, '700', usual], [d, '700', rest]] as const).map(([m, weight, unicodeRange]) => new FontFace('ix Plex', plain(m.default), { weight, unicodeRange }));
  await Promise.all(all.map(f => f.load()));
  for (const f of all) document.fonts.add(f);
  return all[0]!;
})();
/** IBM Plex Sans SemiBold (SIL Open Font License 1.1), the font of the app: with the letters of western and central Europe. In the code, so nothing is fetched. */
const ourFont = () => ours ??= (async () => {
  const both = await Promise.all([import('@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff?inline'), import('@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-ext-600-normal.woff?inline')]);
  return font(both.map(m => plain(m.default)));
})();
/** The letters for 3D text: of these files, or our own. */
export const letters = (file?: ArrayBuffer): Promise<Font> => (file ? font([file]) : ourFont());
async function font(files: ArrayBuffer[]): Promise<Font> {
  const [{ TTFLoader }, { Font }] = await Promise.all([import('three/addons/loaders/TTFLoader.js'), import('three/addons/loaders/FontLoader.js')]), loader = new TTFLoader();
  const all = files.map(f => loader.parse(f) as unknown as { glyphs: Record<string, unknown> });
  for (const more of all.slice(1)) all[0]!.glyphs = { ...more.glyphs, ...all[0]!.glyphs };
  return new Font(all[0] as never);
}
