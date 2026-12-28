// Writes assets/mill.glb: node packages/ix-help/scripts/make-mill.ts. A small windmill whose wheel turns once in 4 seconds, computed here so that it belongs to nobody else.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

type P = [number, number, number];
const bin: Buffer[] = []; let size = 0;
const accessors: object[] = [], bufferViews: object[] = [];
function put(data: Float32Array, type: 'VEC3' | 'VEC4' | 'SCALAR', target?: number): number {
  const width = { VEC3: 3, VEC4: 4, SCALAR: 1 }[type], of = (f: typeof Math.min) => Array.from({ length: width }, (_, k) => f(...Array.from({ length: data.length / width }, (_, i) => data[i * width + k]!)));
  bufferViews.push({ buffer: 0, byteOffset: size, byteLength: data.byteLength, ...(target && { target }) });
  bin.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength)); size += data.byteLength;
  return accessors.push({ bufferView: bufferViews.length - 1, componentType: 5126, count: data.length / width, type, min: of(Math.min), max: of(Math.max) }) - 1;
}
/** Flat sides: each triangle has its own corners and its own normal. */
function mesh(sides: P[][], material: number) {
  const at: number[] = [], up: number[] = [];
  for (const s of sides) for (let i = 1; i < s.length - 1; i++) {
    const [a, b, c] = [s[0]!, s[i]!, s[i + 1]!], u = b.map((v, k) => v - a[k]!), v = c.map((v, k) => v - a[k]!), n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], l = Math.hypot(...n) || 1;
    for (const p of [a, b, c]) { at.push(...p); up.push(...n.map(x => x / l)); }
  }
  return { primitives: [{ attributes: { POSITION: put(new Float32Array(at), 'VEC3', 34962), NORMAL: put(new Float32Array(up), 'VEC3', 34962) }, material }] };
}
/** Around Y, from radius `a` at `y0` to `b` at `y1`. */
function tower(a: number, b: number, y0: number, y1: number, n = 8): P[][] {
  const ring = (r: number, y: number): P[] => Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n * 2 * Math.PI; return [Math.sin(t) * r, y, Math.cos(t) * r]; }), low = ring(a, y0), high = ring(b, y1);
  return [...low.map((p, i): P[] => [p, low[(i + 1) % n]!, high[(i + 1) % n]!, high[i]!]), high, [...low].reverse()];
}
function box([x0, y0, z0]: P, [x1, y1, z1]: P): P[][] {
  return [[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]];
}
const quarter = (sides: P[][], k: number): P[][] => sides.map(s => s.map(([x, y, z]): P => ([[x, y, z], [-y, x, z], [-x, -y, z], [y, -x, z]] as P[])[k]!));
const paint = (name: string, r: number, g: number, b: number) => ({ name, pbrMetallicRoughness: { baseColorFactor: [r, g, b, 1], metallicFactor: 0, roughnessFactor: 0.8 } });
const wings = [0, 1, 2, 3].flatMap(k => quarter([...box([-0.03, 0, 0], [0.03, 1.25, 0.05]), ...box([0.03, 0.3, 0.01], [0.32, 1.2, 0.04])], k));
const meshes = [mesh([...tower(0.62, 0.4, 0, 1.7)], 0), mesh(tower(0.5, 0, 1.7, 2.2), 1), mesh([...wings, ...box([-0.1, -0.1, -0.25], [0.1, 0.1, 0.1])], 2), mesh(box([-0.14, 0, 0.45], [0.14, 0.45, 0.6]), 1)];
const turns = [0, 1, 2, 3, 4], input = put(new Float32Array(turns), 'SCALAR'), output = put(new Float32Array(turns.flatMap(k => [0, 0, Math.sin(-k * Math.PI / 4), Math.cos(k * Math.PI / 4)])), 'VEC4');
const json = { asset: { version: '2.0', generator: 'ix-help' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: 'Mill', children: [1, 2, 3, 4] }, { name: 'Tower', mesh: 0 }, { name: 'Roof', mesh: 1 }, { name: 'Wheel', mesh: 2, translation: [0, 1.65, 0.66] }, { name: 'Door', mesh: 3 }],
  meshes, materials: [paint('Wall', 0.9, 0.84, 0.72), paint('Roof', 0.55, 0.14, 0.08), paint('Wood', 0.95, 0.6, 0.18)], animations: [{ name: 'Turn', samplers: [{ input, output, interpolation: 'LINEAR' }], channels: [{ sampler: 0, target: { node: 3, path: 'rotation' } }] }], accessors, bufferViews, buffers: [{ byteLength: size }] };
const pad = (b: Buffer, fill: number) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, fill)]), chunk = (type: number, b: Buffer) => { const h = Buffer.alloc(8); h.writeUInt32LE(b.length, 0); h.writeUInt32LE(type, 4); return Buffer.concat([h, b]); };
const body = Buffer.concat([chunk(0x4e4f534a, pad(Buffer.from(JSON.stringify(json)), 0x20)), chunk(0x004e4942, pad(Buffer.concat(bin), 0))]), head = Buffer.alloc(12);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(body.length + 12, 8);
writeFileSync(fileURLToPath(new URL('../assets/mill.glb', import.meta.url)), Buffer.concat([head, body]));
