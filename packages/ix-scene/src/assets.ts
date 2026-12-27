// What a scene file may read: the files of its own folder, nothing else.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { Font } from 'three/addons/loaders/FontLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { direct, letters } from '@artlux/ix-draw';
import { importsOf, inside, relink } from './file.ts';
import { Film, type Screen } from './film.ts';

/** Given by the app, so that nothing here knows Electron. Paths are those of the project: `assets/scenes/stones/scene.js`. */
export interface SceneFiles {
  /** Every file of this folder, also in folders inside, as paths from it. Null: nobody is told which there are; one is read by its name, or it is not there. */
  list: ((folder: string) => Promise<string[]>) | null;
  read(path: string): Promise<Uint8Array>;
  /** An address the page can play a large film from, without reading it whole. Absent: films are read into memory. */
  url?(path: string): string;
}
const TYPES: Record<string, string> = { js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm', wasm: 'application/wasm' };
const typeOf = (name: string): string => TYPES[name.split('.').at(-1)!.toLowerCase()] ?? 'application/octet-stream';

/** For an `<img>`: the picture itself, written as an address. One of `URL.createObjectURL` lets the page stand still until the browser has noted it, 0.2 s when it is busy. It is the same `<img>`, so a drawing or a turned photo looks the same. A very large one takes longer to write than to wait. `free`: when it is no longer shown. */
export async function pictureUrl(bytes: Uint8Array<ArrayBuffer>, type: string): Promise<{ url: string; free: () => void }> {
  const b = new Blob([bytes], { type }); if (b.size > 8e6) { const url = URL.createObjectURL(b); return { url, free: () => URL.revokeObjectURL(url) }; }
  return { url: await new Promise<string>((yes, no) => { const r = new FileReader(); r.onload = () => yes(r.result as string); r.onerror = () => no(r.error ?? new Error('It could not be read.')); r.readAsDataURL(b); }), free() {} };
}

export class Assets {
  private readonly urls: string[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly models: THREE.Object3D[] = [];
  private readonly films: Film[] = [];
  /** The films lent to the layer that is being made. */
  private lent: Screen[] | null = null;
  private listed: Promise<Set<string> | null> | null = null;
  /** What was read: when one of these is saved, the code that stands in a node is made again too. */
  readonly used = new Set<string>();
  /** Of a node *ThreeJS*: its text, and the name it has in a trace. Its folder is then all of `assets`. */
  private readonly own: { code: string; name: string } | null;
  private readonly files: SceneFiles;
  private readonly folder: string;
  constructor(files: SceneFiles, folder: string, own: { code: string; name: string } | null = null) { this.files = files; this.folder = folder; this.own = own; }
  private get where(): string { return this.own ? 'the assets of this project' : 'the folder of this scene'; }
  /** Asked for only when a file is wanted: a project may have thousands, and code is made again at each pause of the author. */
  private get names(): Promise<Set<string> | null> { return this.listed ??= this.files.list ? this.files.list(this.folder).then(l => new Set(l)) : Promise.resolve(null); }

  /** In a node one may write the path as it stands in the project, `assets/…`. */
  private in(name: string, from?: string): string | null { return inside(this.own && from === undefined ? name.replace(/^assets\//, '') : name, from); }
  private async path(name: string, from?: string): Promise<string> {
    const p = this.in(name, from);
    if (p === null) throw new Error(`"${name}" is not inside ${this.where}. A scene reads only ${this.own ? 'files of its project' : 'its own files'}, never the network.`);
    const names = await this.names;
    if (names && !names.has(p)) {
      const all = [...names], near = all.find(n => n.toLowerCase() === p.toLowerCase()) ?? all.find(n => n.split('/').at(-1) === p.split('/').at(-1));
      throw new Error(`There is no file "${p}" in ${this.where}. ${near ? `Did you mean "${near}"?` : all.length ? `It has: ${all.slice(0, 12).join(', ')}${all.length > 12 ? ', …' : ''}.` : 'It has no files yet.'}`);
    }
    this.used.add(`${this.folder}/${p}`);
    return p;
  }
  async has(name: string): Promise<boolean> { const p = this.in(name); const names = await this.names; return p !== null && (names ? names.has(p) : this.files.read(`${this.folder}/${p}`).then(() => true, () => false)); }
  async bytes(name: string): Promise<Uint8Array<ArrayBuffer>> { return new Uint8Array(await this.files.read(`${this.folder}/${await this.path(name)}`)); }
  async text(name: string): Promise<string> { return new TextDecoder().decode(await this.bytes(name)); }
  async json(name: string): Promise<unknown> { return JSON.parse((await this.text(name)).replace(/^\uFEFF/, '')); }
  private keep(data: BlobPart, name: string): string { const u = URL.createObjectURL(new Blob([data], { type: typeOf(name) })); this.urls.push(u); return u; }
  /** An address for this page: for an image, or the `src` of a film. */
  async url(name: string): Promise<string> { const p = await this.path(name); return this.files.url?.(`${this.folder}/${p}`) ?? this.keep(await this.bytes(p), p); }
  /** `data`: heights, normals or masks. Their numbers are not colours, and must not be changed as colours are. */
  async texture(name: string, { data = false } = {}): Promise<THREE.Texture> {
    const { url, free } = await pictureUrl(await this.bytes(name), typeOf(name)); let t: THREE.Texture; try { t = await new THREE.TextureLoader().loadAsync(url); } finally { free(); }
    t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8;
    this.textures.push(t);
    return t;
  }
  /** The letters of a font of the project, for textShape(). */
  async font(name: string): Promise<Font> {
    const bytes = await this.bytes(name);
    try { return await letters(bytes.buffer); } catch { throw new Error(`"${name}" is no font that can be used here. TTF, OTF and WOFF work, WOFF2 does not.`); }
  }
  async gltf(name: string): Promise<GLTF> {
    const path = await this.path(name), bytes = await this.bytes(path), near = new Map<string, Uint8Array<ArrayBuffer>>(), manager = new THREE.LoadingManager();
    // A model points to files beside it: they are read first, because the loader only knows addresses, and tells only the console what it did not find.
    const text = String.fromCharCode(...bytes.subarray(0, 4)) === 'glTF' ? bytes.subarray(20, 20 + new DataView(bytes.buffer).getUint32(12, true)) : bytes;
    const j = JSON.parse(new TextDecoder().decode(text)) as { buffers?: { uri?: string }[]; images?: { uri?: string }[] };
    for (const { uri } of [...j.buffers ?? [], ...j.images ?? []]) if (uri && !uri.startsWith('data:')) {
      const p = await this.path(decodeURIComponent(uri), path).catch(e => { throw new Error(`The model ${name} needs "${uri}". ${(e as Error).message}`); });
      near.set(uri, await this.bytes(p));
    }
    manager.setURLModifier(u => { if (!/^(blob|data):/.test(u)) throw new Error(`The model ${name} asks for "${u}", which is not in ${this.where}.`); return u; });
    const g = await new GLTFLoader(manager).register(direct(near)).parseAsync(bytes.buffer, '');
    this.models.push(...g.scenes);
    return g;
  }
  /** A film, ready on its first image. In layer(): `const screen = film.screen()`, then `screen.texture`, and `screen.at(seconds)` in each update. */
  async film(name: string): Promise<Film> {
    const f = new Film(await this.url(name), name, s => { if (!this.lent) { throw new Error('Call screen() of a film in layer(), once, and keep it: in update() it would open a new player for each image.'); } this.lent.push(s); });
    this.films.push(f);
    return f.open();
  }
  /** For the host: the films that `work` takes are noted in `list`, to be given back with that layer. */
  lending<T>(list: Screen[], work: () => T): T { const before = this.lent; this.lent = list; try { return work(); } finally { this.lent = before; } }
  /** A copy of a model, with its skeleton: `clone()` of three.js would leave the copy on the bones of the first one. Shapes and materials stay shared. */
  copy<T extends THREE.Object3D>(o: T): T { return clone(o) as T; }

  /** The code: `scene.js` and what it imports from its folder, run from memory under its own name, so that a fault gives a file and a line. */
  async code(name = 'scene.js', open: string[] = []): Promise<string> {
    if (open.includes(name)) throw new Error(`${[...open, name].join(' → ')}: these files import each other.`);
    const mine = this.own && !open.length ? this.own.code : null, who = mine === null ? name : 'The code', code = mine ?? await this.text(name), to = new Map<string, string>();
    for (const i of importsOf(code)) {
      if (i.startsWith('three/')) throw new Error(`${who} imports "${i}". There are no addons of three.js here. Models come by assets.gltf(…), films by assets.film(…), copies by assets.copy(…); the rest is in THREE, from make({ THREE }).`);
      if (i === 'three') throw new Error(`${who} imports "${i}". Take THREE from make({ THREE }): two copies of three.js do not know each other's objects.`);
      if (!i.startsWith('.')) throw new Error(`${who} imports "${i}". A scene can only import files of ${this.own ? 'the assets of its project' : 'its own folder'}.`);
      to.set(i, await this.code(await this.path(i, name), [...open, name]));
    }
    return this.keep(`${relink(code, p => to.get(p))}\n//# sourceURL=${encodeURI(`${this.own?.name ?? this.folder.split('/').at(-1)}/${name}`)}`, name);
  }
  dispose(): void {
    for (const f of this.films) f.dispose();
    for (const u of this.urls) URL.revokeObjectURL(u);
    for (const m of this.models) release(m);
    for (const t of this.textures) t.dispose();
    this.films.length = this.urls.length = this.textures.length = this.models.length = 0;
  }
}

/** What was made until now, by the numbers three.js gives. */
export interface Mark { object: number; geometry: number; material: number; texture: number }
/** three.js has it, its types do not. */
const idOf = (m: THREE.Material): number => (m as unknown as { id: number }).id;
export const mark = (): Mark => ({ object: new THREE.Object3D().id, geometry: new THREE.BufferGeometry().id, material: idOf(new THREE.Material()), texture: new THREE.Texture().id });

/**
 * Gives back to the graphics card everything that hangs on `root` and was made after `since`. So a student who forgets
 * `dispose` leaves nothing behind, and what the file made once for all its layers stays. (If it takes too much, three.js sends it again.)
 */
export function release(root: THREE.Object3D, since: Mark = { object: 0, geometry: -1, material: -1, texture: -1 }): void {
  const materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>(), geometries = new Set<THREE.BufferGeometry>();
  const look = (v: unknown): void => {
    const x = v as { isTexture?: boolean; isWebGLRenderTarget?: boolean; dispose?: () => void; texture?: THREE.Texture } | null | undefined;
    if (x?.isTexture) textures.add(v as THREE.Texture);
    else if (x?.isWebGLRenderTarget && x.texture && x.texture.id > since.texture) x.dispose!();
    else if (Array.isArray(v)) v.forEach(look);
  };
  root.traverse(x => {
    const o = x as THREE.Mesh & { skeleton?: THREE.Skeleton; isInstancedMesh?: boolean; isBatchedMesh?: boolean; dispose?: () => void };
    if (o.geometry) geometries.add(o.geometry);
    for (const m of [o.material, o.customDepthMaterial, o.customDistanceMaterial].flat()) if (m) materials.add(m);
    if (o.skeleton && o.id > since.object) o.skeleton.dispose();
    // Instances and shadow maps of lights have a `dispose` of their own.
    if (o.id > since.object && (o.isInstancedMesh || o.isBatchedMesh || (x as THREE.Light).isLight)) o.dispose?.();
  });
  for (const m of materials) { for (const v of Object.values(m)) look(v); for (const u of Object.values((m as THREE.ShaderMaterial).uniforms ?? {})) look(u?.value); if (idOf(m) > since.material) m.dispose(); }
  for (const g of geometries) if (g.id > since.geometry) g.dispose();
  for (const t of textures) if (t.id > since.texture) t.dispose();
}
