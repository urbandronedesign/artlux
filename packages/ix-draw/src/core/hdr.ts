// A sky with real light: a Radiance .hdr file, a panorama in which the sun is thousands of times brighter than the clouds. The sun is taken out of the picture:
// spread over the pixels of a sky it gives light without a shadow, and white dots in everything that shines. It is told apart, as a lamp: where, which colour, how strong.
import * as THREE from 'three';
import type { Texture } from '../api.ts';

export interface HdrSky { picture: Texture; /** The light close above the horizon, in 16 directions: the colour of haze. */ low: THREE.Color[]; /** `way`: towards it, as the picture stands unturned. `light`: what a surface that faces it gets, times π. */ sun: { way: THREE.Vector3; light: THREE.Color } | null }
/** Half numbers without a sign stand in the order of their size, so they are compared as they are. */
export function skyOf(width: number, height: number, data: Uint16Array): HdrSky['sun'] {
  const half = THREE.DataUtils.toHalfFloat, real = THREE.DataUtils.fromHalfFloat, step = Math.max(1, Math.floor(width / 512)) * 4; let sum = 0, n = 0;
  for (let y = 0; y < height / 2; y += step / 4) for (let x = 0, a = y * width * 4; x < width * 4; x += step, n++) sum += Math.min(20, real(data[a + x + 1]!));
  const most = Math.max(16, sum / Math.max(1, n) * 30), top = half(most), way = new THREE.Vector3(), light = new THREE.Color(0, 0, 0), one = (Math.PI / height) * (2 * Math.PI / width);
  for (let y = 0; y < height; y++) {
    const up = (0.5 - (y + 0.5) / height) * Math.PI, area = one * Math.cos(up);
    for (let x = 0, a = y * width * 4; x < width; x++, a += 4) {
      if (data[a]! <= top && data[a + 1]! <= top && data[a + 2]! <= top) continue;
      const c = [0, 1, 2].map(k => real(data[a + k]!)), k = most / Math.max(...c), w = (1 - k) * area, round = ((x + 0.5) / width - 0.5) * 2 * Math.PI, g = c[1]! * w;
      light.r += c[0]! * w; light.g += g; light.b += c[2]! * w; way.x += Math.cos(round) * Math.cos(up) * g; way.y += Math.sin(up) * g; way.z += Math.sin(round) * Math.cos(up) * g;
      for (let q = 0; q < 3; q++) data[a + q] = half(c[q]! * k);
    }
  }
  // Lamps and bright clouds are no sun.
  return light.g > sum / Math.max(1, n) * 0.3 && way.lengthSq() > 0 ? { way: way.normalize(), light } : null;
}
/** From 0 to 1 degree above the horizon: higher up it is lighter, and the far sea would end in a hard edge. In the evening one side of the sky is much brighter than the other. */
export function lowOf(width: number, height: number, data: Uint16Array): THREE.Color[] {
  const all = Array.from({ length: 16 }, () => new THREE.Color(0, 0, 0)), many = all.map(() => 0), real = THREE.DataUtils.fromHalfFloat, from = Math.floor(height * (0.5 - 1 / 180)), to = Math.max(from + 1, Math.floor(height * (0.5 - 0.1 / 180)));
  for (let y = from; y < to; y++) for (let x = 0; x < width; x += 4) { const a = (y * width + x) * 4, k = Math.floor(x / width * 16), c = all[k]!; many[k]!++; c.r += real(data[a]!); c.g += real(data[a + 1]!); c.b += real(data[a + 2]!); }
  return all.map((c, k) => c.multiplyScalar(1 / Math.max(1, many[k]!)));
}
/** Where one looks, 60 degrees wide: `round` as the picture counts, 0 to 1. */
export function lowAt(all: readonly THREE.Color[], round: number, to: THREE.Color): THREE.Color {
  to.setRGB(0, 0, 0); let n = 0;
  for (const [k, c] of all.entries()) { const d = Math.abs((((round - (k + 0.5) / 16) % 1) + 1.5) % 1 - 0.5), w = Math.max(0, 1 - d * 12); to.r += c.r * w; to.g += c.g * w; to.b += c.b * w; n += w; }
  return to.multiplyScalar(1 / n);
}
export async function readHdr(bytes: ArrayBuffer): Promise<HdrSky> {
  const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js'), l = new HDRLoader(); l.type = THREE.HalfFloatType;
  let r: { width: number; height: number; data: Uint16Array }; try { r = l.parse(bytes) as unknown as typeof r; } catch { throw new Error('This is no sky. Save it as a Radiance .hdr file.'); }
  if (!r?.data || !r.width) throw new Error('This is no sky. Save it as a Radiance .hdr file.');
  const sun = skyOf(r.width, r.height, r.data), t = new THREE.DataTexture(r.data, r.width, r.height, THREE.RGBAFormat, THREE.HalfFloatType);
  t.colorSpace = THREE.NoColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = true; t.needsUpdate = true;
  return { picture: { texture: t, width: r.width, height: r.height, opaque: true, light: true, version: 1 }, low: lowOf(r.width, r.height, r.data), sun };
}
