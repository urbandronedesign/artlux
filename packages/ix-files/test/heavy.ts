// Made-up pictures and models with a real head and nearly no body, so that a test can weigh a picture of 4096 without one.
import { deflateSync } from 'node:zlib';
const u32 = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
/** Not a whole picture unless it is small: only its head is true. `seed` makes two of one size different. */
export function png(width: number, height: number, seed = 0): Buffer {
  const chunk = (t: string, d: Buffer) => Buffer.concat([u32(d.length), Buffer.from(t), d, u32(0)]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', Buffer.concat([u32(width), u32(height), Buffer.from([8, 6, 0, 0, 0])])), chunk('IDAT', deflateSync(Buffer.alloc(16, seed))), chunk('IEND', Buffer.alloc(0))]);
}
/** With a comment in front, as cameras write them. */
export const jpg = (width: number, height: number): Buffer => Buffer.from([0xff, 0xd8, 0xff, 0xfe, 0, 6, 1, 2, 3, 4, 0xff, 0xc2, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0, 0xff, 0xd9]);
export function webp(width: number, height: number): Buffer { const b = Buffer.alloc(30); b.write('RIFF', 0); b.writeUInt32LE(22, 4); b.write('WEBPVP8X', 8); b.writeUInt32LE(10, 16); b.writeUIntLE(width - 1, 24, 3); b.writeUIntLE(height - 1, 27, 3); return b; }
/** A model of `triangles`, whose material uses these pictures in turn; `spare` lie in it and nobody uses them. */
export function glb(triangles: number, pictures: Buffer[], spare: Buffer[] = [], /** Its three sides in metres, and what stands on its node. */ sides?: number[], on: object = {}): Buffer {
  const all = [...pictures, ...spare], pad = (b: Buffer, by: number) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, by)]); let at = 0;
  const bufferViews = all.map(b => { const v = { buffer: 0, byteOffset: at, byteLength: b.length }; at += pad(b, 0).length; return v; }), bin = Buffer.concat(all.map(b => pad(b, 0))), t = (i: number) => (i < pictures.length ? { index: i } : undefined);
  const plan = pad(Buffer.from(JSON.stringify({ asset: { version: '2.0' }, scenes: [{ nodes: [0] }], scene: 0, nodes: [{ mesh: 0, name: 'Body', ...on }], meshes: [{ primitives: [{ attributes: sides ? { POSITION: 1 } : {}, indices: 0, material: 0 }] }], accessors: [{ count: triangles * 3 }, ...(sides ? [{ count: 8, type: 'VEC3', componentType: 5126, min: sides.map(x => -x / 2), max: sides.map(x => x / 2) }] : [])], bufferViews, images: all.map((_, i) => ({ bufferView: i, mimeType: 'image/png' })), textures: all.map((_, source) => ({ source })), buffers: [{ byteLength: bin.length }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: t(0), metallicRoughnessTexture: t(1) }, normalTexture: t(2), occlusionTexture: t(3), emissiveTexture: t(4) }] })), 32);
  const head = (n: number, type: string) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.write(type, 4, 'latin1'); return b; }, top = Buffer.alloc(12); top.write('glTF', 0); top.writeUInt32LE(2, 4); top.writeUInt32LE(28 + plan.length + bin.length, 8);
  return Buffer.concat([top, head(plan.length, 'JSON'), plan, head(bin.length, 'BIN\0'), bin]);
}
