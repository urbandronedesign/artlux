// `?fit`: pictures and a model that are really there, made here, and the real worker that makes them smaller. `saga.png` says it is a picture and is none.
import type { ContentItem, ContentSide, GraphNode, Project, Weight } from '@artlux/ix-contracts';
import { makeFit } from '../src/make-fit.tsx';

const bytesOf = async (c: OffscreenCanvas, type: string) => new Uint8Array(await (await c.convertToBlob({ type, quality: 0.9 })).arrayBuffer());
function canvas(w: number, h: number, draw: (x: OffscreenCanvasRenderingContext2D) => void) { const c = new OffscreenCanvas(w, h); draw(c.getContext('2d')!); return c; }
const leaf = (s: number) => canvas(s, s, x => { x.fillStyle = 'rgb(120 170 70)'; x.beginPath(); x.ellipse(s / 2, s / 2, s * 0.42, s * 0.2, -0.7, 0, 7); x.fill(); x.strokeStyle = 'rgb(230 240 200)'; x.lineWidth = s / 60; for (let i = 1; i < 8; i++) { x.beginPath(); x.moveTo(s * i / 9, s * (1 - i / 9)); x.lineTo(s * (i / 9 + 0.12), s * (1 - i / 9)); x.stroke(); } });
const skin = (s: number, a: string, b: string) => canvas(s, s, x => { x.fillStyle = a; x.fillRect(0, 0, s, s); x.fillStyle = b; for (let i = 0; i < 16; i++) x.fillRect((i % 4) * s / 4, Math.floor(i / 4) * s / 4 + (i % 2) * s / 8, s / 8, s / 8); });
function glb(pictures: Uint8Array[]): Uint8Array {
  const at: number[] = []; let n = 0; for (const p of pictures) { at.push(n); n += Math.ceil(p.length / 4) * 4; }
  const tex = (index: number) => ({ index }), plan = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [] }], materials: [{ pbrMetallicRoughness: { baseColorTexture: tex(0), metallicRoughnessTexture: tex(2) } }, { pbrMetallicRoughness: { baseColorTexture: tex(1) } }], textures: pictures.map((_, source) => ({ source })), images: pictures.map((_, bufferView) => ({ bufferView, mimeType: 'image/jpeg' })), buffers: [{ byteLength: n }], bufferViews: pictures.map((p, i) => ({ buffer: 0, byteOffset: at[i], byteLength: p.length })) };
  let text = JSON.stringify(plan); while (text.length % 4) text += ' ';
  const o = new Uint8Array(28 + text.length + n), v = new DataView(o.buffer); [0x46546c67, 2, o.length, text.length, 0x4e4f534a].forEach((x, i) => v.setUint32(i * 4, x, true)); o.set(new TextEncoder().encode(text), 20); v.setUint32(20 + text.length, n, true); v.setUint32(24 + text.length, 0x004e4942, true); pictures.forEach((p, i) => o.set(p, 28 + text.length + at[i]!)); return o;
}
const key = (b: Uint8Array) => { let h = b.length; for (const x of b) h = Math.imul(h, 31) + x | 0; return String(h); };
export async function sizeOf(b: Uint8Array) { const i = await createImageBitmap(new Blob([b as Uint8Array<ArrayBuffer>])); try { return { key: key(b), width: i.width, height: i.height }; } finally { i.close(); } }
async function weighed(file: string, b: Uint8Array): Promise<Weight> {
  if (file.endsWith('.hdr')) return { pictures: [{ key: 'sky', width: 8192, height: 4096, hdr: true }] }; if (file.endsWith('saga.png')) return { pictures: [{ key: 'saga', width: 4096, height: 4096 }] };
  if (!file.endsWith('.glb')) return { pictures: [await sizeOf(b)] };
  const v = new DataView(b.buffer, b.byteOffset), n = v.getUint32(12, true), g = JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + n))), all = new Map<string, Weight['pictures'][number]>();
  for (const i of g.images) { const w = g.bufferViews[i.bufferView], p = await sizeOf(b.subarray(28 + n + (w.byteOffset ?? 0), 28 + n + (w.byteOffset ?? 0) + w.byteLength)); all.set(p.key, p); }
  return { triangles: 268, pieces: 2, pictures: [...all.values()] };
}
/** `put`: a new file is there. */
export async function fitDemo(put: (file: string, bytes: number) => void) {
  const wood = await bytesOf(skin(2048, 'rgb(120 90 60)', 'rgb(170 130 90)'), 'image/jpeg'), rough = await bytesOf(skin(2048, 'rgb(0 200 0)', 'rgb(0 60 255)'), 'image/jpeg'), files = new Map<string, Uint8Array>([['assets/pictures/leaf.png', await bytesOf(leaf(2048), 'image/png')], ['assets/kite.glb', glb([wood, wood, rough])], ['assets/pictures/saga.png', new TextEncoder().encode('no picture at all')], ['assets/skies/dusk.hdr', new Uint8Array(9)]]);
  const item = (file: string, bytes: number): ContentItem => ({ file, kind: file.endsWith('.glb') ? 'model' : file.endsWith('.hdr') ? 'sky' : 'image', size: bytes, modified: 1.7e12, inside: file.endsWith('.glb') ? 'GLB, 268 triangles' : file.endsWith('.hdr') ? 'HDR' : 'PNG' });
  const side: Pick<ContentSide, 'weigh' | 'fit'> = {
    weigh: async file => { const b = files.get(file); return b ? weighed(file, b) : null; },
    fit: async (from, to, how, work) => { const r = await makeFit({ bytes: files.get(from)!, ...how, model: from.endsWith('.glb') }, { signal: work.signal, progress: (d, t) => work.progress(d, t, '') }); if (!r.ok) return r; files.set(to, r.is); put(to, r.is.length); return { ok: true, file: to }; },
  };
  return { side, files, item, items: [...files].map(([f, b]) => item(f, b.length)), url: (file: string) => { const b = files.get(file); return b && file.endsWith('.png') ? URL.createObjectURL(new Blob([b as Uint8Array<ArrayBuffer>], { type: 'image/png' })) : null; } };
}
export function withFit(p: Project): Project {
  const n = (use: string, y: number, set: GraphNode['set'], more: Partial<GraphNode> = {}): GraphNode => ({ use: `artlux/${use}@1`, at: [0, y], set, ...more });
  const model = (y: number) => n('model-file', y, { File: 'assets/kite.glb' });
  return { ...p, root: { ...p.root, nodes: { ...p.root.nodes, leaf: n('image-file', 1500, { File: 'assets/pictures/leaf.png' }), saga: n('image-file', 1600, { File: 'assets/pictures/saga.png' }), sky: n('skybox-light', 1650, { File: 'assets/skies/dusk.hdr' }), kite1: model(1700), kite2: model(1800), code: n('three', 1900, { Code: "const m = await assets.gltf('kite.glb');" }, { name: 'Flock' }) } } };
}
