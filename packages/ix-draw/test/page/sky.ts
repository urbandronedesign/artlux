// What test/sky-real.cjs asks: skies made here, one colour to each side, so that one sees where they stand and how they mix.
import type { Value } from '@artlux/ix-contracts';
import { scene } from './cases-three-d.ts';
import { files, key, n, rgb, tree, type Node } from './kit.ts';

await import('./main.ts');
const ix = window.ix;
/** A Radiance file: `at` gives the light for a place, 0 to 1 across and down. */
const hdr = (w: number, h: number, at: (x: number, y: number) => [number, number, number]) => {
  const head = new TextEncoder().encode(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`), out = new Uint8Array(head.length + w * h * 4); out.set(head);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = at((x + 0.5) / w, (y + 0.5) / h), m = Math.max(...c), e = m > 0 ? Math.ceil(Math.log2(m) + 1e-9) : 0, k = head.length + (y * w + x) * 4; if (m > 0) { for (let q = 0; q < 3; q++) out[k + q] = Math.min(255, Math.floor(c[q]! / 2 ** e * 256)); out[k + 3] = e + 128; } }
  return out;
};
const four: [number, number, number][] = [[0.6, 0.05, 0.05], [0.05, 0.6, 0.05], [0.05, 0.05, 0.6], [0.5, 0.5, 0.05]];
files['four.hdr'] = hdr(1024, 512, x => four[Math.floor(x * 4)]!); files['grey.hdr'] = hdr(512, 256, () => [0.2, 0.2, 0.2]); files['light.hdr'] = hdr(1024, 512, (_, y) => (y < 0.5 ? [0.8, 0.7, 0.5] : [0.1, 0.1, 0.1]));
type Img = { data: Uint8ClampedArray; width: number; height: number };
const pbr = (r: number, m = 0) => n('pbr-material', { Colour: rgb('#ffffff'), Roughness: r, Metalness: m });
const look = async (sky: Record<string, Value>, o: { sea?: boolean; way?: [number, number]; fog?: boolean; more?: Record<string, Value> } = {}): Promise<Img> => {
  const [x, z] = o.way ?? [0, -1], all: Node[] = [n('skybox-light', { Background: true, ...sky })];
  if (o.sea) all.push(n('plane', { Width: 40000, Height: 40000, Transform: { kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -900, 0, 1] } }), n('sea-3d', { Level: 0, 'Wave Height': 0, Ripples: 0, Foam: 0, Cut: 1e5 })); else all.push(n('sphere', { Radius: 60, Transform: { kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x * 500 - z * 100, 0, z * 500 + x * 100, 1] }, Material: pbr(1) }), n('sphere', { Radius: 60, Transform: { kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x * 500 + z * 100, 0, z * 500 - x * 100, 1] }, Material: pbr(0.05, 1) }));
  if (o.fog) all.push(n('fog', { 'From Sky': true, Near: 1, Far: 100 }));
  const s = scene(all, { Camera: n('camera', { X: 0, Y: o.sea ? 60 : 0, Z: 0, 'Target X': x * 500, 'Target Y': o.sea ? 60 : 0, 'Target Z': z * 500, Angle: 40 }), Width: 480, Height: 270, Effects: n('effects', { Tone: 'Film' }), ...o.more }), i = ix.pixels((await ix.draw(s))!); if (ix.drawer.said().problems.length) throw new Error(JSON.stringify(ix.drawer.said().problems)); ix.drawer.tell([], tree(s).map(key)); return i as Img;
};
const at = (i: Img, x: number, y: number) => { const k = (Math.floor(y * i.height) * i.width + Math.floor(x * i.width)) * 4; return [i.data[k]!, i.data[k + 1]!, i.data[k + 2]!]; };
(window as unknown as { sky: unknown }).sky = { look, at, apart: (a: Img, b: Img) => { let m = 0, sum = 0; for (let k = 0; k < a.data.length; k++) { const d = Math.abs(a.data[k]! - b.data[k]!); m = Math.max(m, d); sum += d; } return { most: m, mean: sum / a.data.length }; }, url: (i: Img) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(i.data), i.width, i.height), 0, 0); return c.toDataURL(); } };
