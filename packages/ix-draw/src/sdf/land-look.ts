// What the land is made of, seen from the air and from close by: rock, scree, grass, wood, sand, snow, chosen by height, slope and where water runs. The large differences come from the
// pictures of the land (land-pictures.ts), the small ones from two pictures of a stone face and of tree tops, made once on the card and laid in many sizes and turns, so no pattern is seen.
// `mix32` is by Chris Wellons, public domain; the rest but for the noise is our own.
//
// THIRD-PARTY NOTICE. Gradient noise (`noise` in Tiles) is written after Inigo Quilez, https://iquilezles.org/articles/gradientnoise/
// The MIT License. Copyright © 2017 Inigo Quilez
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the
// "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish,
// distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
// following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
// Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
// MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
// CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
// SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import * as THREE from 'three';
import { pass } from '../core/pass.ts';
import type { Colour, LandBiomes, LandKind } from '@artlux/ix-contracts';

export type Rgb = readonly [number, number, number];
/** Heights are shares of the height of its kind. Colours are light, as a stone or a leaf gives it back in the sun. */
export interface Biomes { /** Snow lies above, in the shade lower. More than 1.4: none. */ snow: number; /** Trees grow below. Less than 0: none. */ trees: number; /** 0 to 1: how much of the ground is green. */ green: number; /** Sand up to here. */ sand: number; /** 0 to 1: layers in the stone. */ layers: number; rock: Rgb; rock2: Rgb; earth: Rgb; grass: Rgb; dry: Rgb; wood: Rgb; beach: Rgb }
const GREEN = { grass: [0.095, 0.122, 0.042], dry: [0.2, 0.178, 0.085], wood: [0.028, 0.045, 0.018], earth: [0.2, 0.165, 0.12], beach: [0.5, 0.42, 0.3] } as const;
const BIOMES: Record<LandKind, Biomes> = {
  hills: { ...GREEN, snow: 1.5, trees: 0.8, green: 0.95, sand: 0.004, layers: 0.15, rock: [0.25, 0.235, 0.21], rock2: [0.16, 0.15, 0.135] },
  mountains: { ...GREEN, snow: 0.6, trees: 0.36, green: 0.9, sand: 0, layers: 0.35, rock: [0.285, 0.262, 0.232], rock2: [0.15, 0.143, 0.138], earth: [0.2, 0.172, 0.135] },
  dunes: { ...GREEN, snow: 1.5, trees: -1, green: 0, sand: 9, layers: 0, rock: [0.3, 0.22, 0.15], rock2: [0.2, 0.15, 0.11], beach: [0.56, 0.345, 0.17] },
  islands: { ...GREEN, snow: 1.5, trees: 0.7, green: 0.95, sand: 0.013, layers: 0.2, rock: [0.17, 0.155, 0.14], rock2: [0.075, 0.07, 0.066], beach: [0.62, 0.53, 0.38] },
  canyon: { ...GREEN, snow: 1.5, trees: -1, green: 0.6, sand: 0.02, layers: 1, rock: [0.4, 0.2, 0.1], rock2: [0.2, 0.075, 0.042], earth: [0.27, 0.15, 0.08], dry: [0.13, 0.12, 0.06], beach: [0.42, 0.27, 0.16] },
};

const lit = (v: number): number => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
/** White changes nothing; grey makes it darker; a colour takes over the hue and leaves the light and dark of the ground. */
function dyed(c: Rgb, by: Colour): Rgb {
  const t = [lit(by.r), lit(by.g), lit(by.b)] as const, most = Math.max(...t, 1e-6), hue = 1 - Math.min(...t) / most, l = (c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1) * 1.7;
  return [0, 1, 2].map(k => c[k]! * t[k]! * (1 - hue) + l * t[k]! * hue) as unknown as Rgb;
}
const from = (v: number, none: number, own: number, all: number): number => { const x = Math.min(1, Math.max(0, v)) * 2; return x < 1 ? none + (own - none) * x : own + (all - own) * (x - 1); };
/** What the author says of 0 to 1, in the middle as the kind has it. `trees`: where they end; `wooded`: how many. */
export function biomesOf(kind: LandKind, b: LandBiomes): Biomes & { wooded: number; /** Grass ends by itself. */ grassy: number } {
  const o = BIOMES[kind] ?? BIOMES.mountains, bush = o.trees < 0, t = Math.min(1, Math.max(0, b.trees));
  return { snow: from(b.snow, -0.35, o.snow, 1.6), trees: bush ? -1 : from(t, 0, o.trees, Math.min(1.2, o.trees * 2.2)), wooded: Math.min(1, t * 5), grassy: o.trees, green: from(b.green, 0, o.green, o.green ? 1 : 0.7) * (bush ? Math.min(1, t * 2) : 1), sand: o.sand, layers: from(b.layers, 0, o.layers, 1),
    rock: dyed(o.rock, b.rock), rock2: dyed(o.rock2, b.rock), earth: dyed(o.earth, b.rock), grass: dyed(o.grass, b.plants), dry: dyed(o.dry, b.plants), wood: dyed(o.wood, b.plants), beach: dyed(o.beach, b.sand) };
}

const TILE = 1024;
/** Two pictures without a seam: `x` height, `yz` how steep, `w` a colour. Whole numbers for the chance, as everywhere here. */
export class Tiles {
  readonly rock = tile(); readonly tops = tile(); private made = false;
  private readonly paint = pass(`varying vec2 vUv; uniform bool tops;
uint mix32(uint h) { h = (h ^ (h >> 16)) * 0x7feb352du; h = (h ^ (h >> 15)) * 0x846ca68bu; return h ^ (h >> 16); }
uint hash(ivec2 c, int n, int s) { c = ((c % n) + n) % n; return mix32(((uint(c.x) * 1597334677u) ^ (uint(c.y) * 3812015801u)) + uint(s)); }
vec2 grad(uint h) { return vec2(float(h & 65535u), float(h >> 16)) / 32767.5 - 1.0; }
float noise(vec2 p, int n, int s) { p *= float(n); vec2 b = floor(p), f = p - b, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); ivec2 c = ivec2(b); return 1.5 * mix(mix(dot(grad(hash(c, n, s)), f), dot(grad(hash(c + ivec2(1, 0), n, s)), f - vec2(1.0, 0.0)), u.x), mix(dot(grad(hash(c + ivec2(0, 1), n, s)), f - vec2(0.0, 1.0)), dot(grad(hash(c + 1, n, s)), f - 1.0), u.x), u.y); }
float fbm(vec2 p, int n, int s) { float a = 0.5, r = 0.0; for (int k = 0; k < 6; k++) { r += a * noise(p, n, s + k); n *= 2; a *= 0.52; } return r; }
float stone(vec2 p) { p += 0.025 * vec2(fbm(p, 5, 91), fbm(p, 5, 131)); float a = 0.42, r = 0.0; int n = 5; for (int k = 0; k < 7; k++) { r += a * (1.0 - 2.4 * abs(noise(p, n, 7 + k))); n = n * 2 + 1; a *= 0.56; } return r * 0.5 + 0.2 + 0.3 * fbm(p, 4, 55); }
vec2 wood(vec2 p) { const int N = 26; p *= float(N); vec2 b = floor(p), f = p - b; float top = 0.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { uint h = hash(ivec2(b) + ivec2(x, y), N, 5); vec2 d = f - vec2(float(x), float(y)) - 0.5 - (vec2(float(h & 255u), float((h >> 8) & 255u)) / 255.0 - 0.5) * 0.85; float r = 0.42 + 0.34 * float((h >> 16) & 255u) / 255.0, t = r * r - dot(d, d); if (t > 0.0) { t = sqrt(t) * (0.8 + 0.5 * float(h >> 24) / 255.0); if (t > top) { top = t; id = float((h >> 12) & 255u) / 255.0; } } } return vec2(top, id); }
float high(vec2 p) { return tops ? wood(p).x + 0.12 * fbm(p, 60, 23) : stone(p); }
void main() { const float E = 1.0 / ${TILE}.0; float h = high(vUv), x = high(vUv + vec2(E, 0.0)) - high(vUv - vec2(E, 0.0)), y = high(vUv + vec2(0.0, E)) - high(vUv - vec2(0.0, E)), k = tops ? 1.6 : 3.2; gl_FragColor = clamp(vec4(h, 0.5 + vec2(x, y) * k, tops ? wood(vUv).y : 0.5 + 0.75 * fbm(vUv, 3, 201)), 0.0, 1.0); }`, { tops: { value: false } });
  get materials(): THREE.Material[] { return this.made ? [] : [this.paint]; }
  make(r: THREE.WebGLRenderer, run: (m: THREE.Material, into: THREE.WebGLRenderTarget) => void): void {
    if (this.made) return; this.made = true; const m = this.paint;
    // Their smaller sizes are made when three.js leaves the target.
    for (const t of [this.rock, this.tops]) { m.uniforms.tops!.value = t === this.tops; t.texture.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy()); run(m, t); }
    m.dispose();
  }
  dispose(): void { this.rock.dispose(); this.tops.dispose(); this.paint.dispose(); }
}
const tile = (): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(TILE, TILE, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });

/** Of the small pictures: how large each is laid, as a share of `size`, and how far turned. 0 to 3 stone, 4 and 5 tree tops, 6 stone close by. */
export const LAID: readonly (readonly [number, number])[] = [[0.83, 0.4], [0.171, 1.9], [0.0293, 0.9], [0.0051, 2.6], [0.047, 0.2], [0.0791, 1.3], [0.00117, 0.7]];

/** Needs `read(lod, p)`, `what(lod, p)` and `lodOf(p)` (land.ts). Gives colour, roughness, normal and how open the sky is there. */
export const GROUND = `
uniform sampler2D ixRock, ixTops; uniform vec4 ixLay[${LAID.length}]; uniform vec2 ixLayAt[${LAID.length}], ixSideAt[${LAID.length}], ixWindAt; uniform vec4 ixGrow, ixGrow2; uniform vec3 ixCol[7]; uniform float ixTall, ixWide;
vec2 laid(int k, vec2 p) { return vec2(dot(ixLay[k].xy, p), dot(ixLay[k].zw, p)) + ixLayAt[k]; }
/** Back from the turned picture: how steep, in the directions of the scene. */
vec2 back(int k, vec2 d) { return normalize(ixLay[k].xy) * d.x + normalize(ixLay[k].zw) * d.y; }
struct Ground { vec3 colour, normal; float rough, open; };
/** The stone on a wall or on flat ground, from three sides. \`d\`: which way it leans. */
vec2 stone(int k, vec3 p, vec3 side, out vec3 d) {
  vec4 a = texture(ixRock, laid(k, p.xz)); vec2 g = back(k, a.yz - 0.5); d = vec3(g.x, 0.0, g.y) * side.y; vec2 r = a.xw * side.y;
  float s = length(ixLay[k].xy); vec4 x = texture(ixRock, vec2(p.z * s + ixSideAt[k].y, p.y * s)), z = texture(ixRock, vec2(p.x * s + ixSideAt[k].x, p.y * s + 0.37));
  d += vec3(0.0, x.z - 0.5, x.y - 0.5) * side.x + vec3(z.y - 0.5, z.z - 0.5, 0.0) * side.z; return r + x.xw * side.x + z.xw * side.z;
}
Ground ground(vec3 p, float pixel) {
  vec2 q = p.xz; float lod = max(lodOf(q), log2(max(pixel / ixStep, 1e-6)) - 0.3), e = ixStep * exp2(max(0.0, lod));
  vec2 slope = vec2(read(lod, q + vec2(e, 0.0)) - read(lod, q - vec2(e, 0.0)), read(lod, q + vec2(0.0, e)) - read(lod, q - vec2(0.0, e))) / (2.0 * e);
  vec4 w = what(lod, q); float wet = w.x, edge = w.y * 2.0 - 1.0, steep = w.z / max(0.02, 1.0 - w.z) * ixUp, high = (p.y / max(ixUp, 1e-3) + ixZero) / ixTall, shore = ixSeaOn > 0.5 ? (p.y - ixSeaAt) / (ixTall * max(ixUp, 0.05)) : high;
  vec4 a = texture(ixRock, laid(0, q)), b = texture(ixRock, laid(1, q)); float far = a.w - 0.5, mid = b.w - 0.5, lean = length(slope); steep = mix(min(steep, lean), steep, min(1.0, ixRain)); wet *= min(1.0, ixRain); edge *= min(1.0, ixRain);
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y)), side = n * n; side *= side; side /= side.x + side.y + side.z;
  vec3 d2, d3, d6; vec2 s2 = stone(2, p, side, d2), s3 = stone(3, p, side, d3), s6 = stone(6, p, side, d6); float grit = s2.x * 0.6 + s3.x * 0.4;
  // How much sky it sees: against the land as it is without its smaller forms.
  float h1 = read(lod + 2.0, q), h2 = read(lod + 3.6, q), e1 = e * 4.0, open = 1.0 - 0.5 * clamp((h1 - p.y) / (e1 * 0.9), 0.0, 1.0) - 0.45 * clamp((h2 - p.y) / (e1 * 2.6), 0.0, 1.0); open *= 1.0 - 0.3 * max(0.0, -edge) * min(1.0, steep * 1.5);
  // Stone.
  float band = texture(ixRock, vec2(p.y / (ixTall * 0.55) + mid * 0.05 + far * 0.1, 0.37 + far * 0.02)).w, fine = texture(ixRock, vec2(p.y / (ixTall * 0.11) + mid * 0.12, 0.71)).w, layer = mix(0.5 + mid * 1.2, clamp((band - 0.5) * 3.6 + 0.5 + (fine - 0.5) * 2.4, 0.0, 1.0), ixGrow2.y);
  // Rust and lichen: the same stone is warmer here and cooler there.
  vec3 rock = mix(ixCol[1], ixCol[0], clamp(layer + (s2.y - 0.5) * 0.8, 0.0, 1.0)) * mix(vec3(0.95, 0.98, 1.02), vec3(1.12, 1.0, 0.86), clamp(0.5 + far * 1.6 + mid * 1.4, 0.0, 1.0)) * (0.62 + 0.55 * grit + 0.5 * (s3.y - 0.5) + 0.35 * (s6.x - 0.45));
  // What fell from it lies below, in fans, paler and finer.
  vec3 earth = mix(ixCol[2], ixCol[0], 0.45) * (0.8 + 0.35 * s3.x + 0.5 * mid);
  float bare = smoothstep(0.4, 0.72, lean * 0.55 + steep * 0.45 + (grit - 0.5) * 0.35 + mid * 0.22 + edge * 0.1);
  vec3 c = mix(earth, rock, bare); float rough = mix(0.96, 0.86, bare), bump = mix(0.4, 1.35, bare); open *= 1.0 - bare * 0.45 * (1.0 - smoothstep(0.15, 0.5, s3.x * 0.6 + s6.x * 0.4));
  // Green, where it is not too steep: fresh where water runs, dry on the backs; less and less up high.
  float grows = ixGrow.z * (1.0 - smoothstep(0.42, 0.72, lean + (grit - 0.5) * 0.3 + mid * 0.25)) * (1.0 - smoothstep(ixGrow2.z * 1.25, ixGrow2.z * 2.0 + 0.02, high + mid * 0.16 + far * 0.1)); if (ixGrow.y < 0.0) grows = ixGrow.z * smoothstep(0.4, 0.8, 0.45 + wet * 1.2 + mid + far * 0.6 - lean * 0.6) * (1.0 - bare);
  float fresh = clamp(0.6 + wet * 0.9 - edge * 0.25 + far * 1.1 + mid * 0.7 - high * 0.6, 0.0, 1.0); vec3 grass = mix(ixCol[4], ixCol[3], fresh) * (0.78 + 0.5 * s2.y) * (0.85 + 0.3 * s3.x); grows = smoothstep(0.25, 0.75, grows + (s2.x - 0.5) * 0.5 + (b.x - 0.5) * 0.25);
  // Where trees cannot grow there are bushes, each alone.
  if (ixGrow.y < 0.0 && ixGrow.z > 0.0) { float bush = smoothstep(0.52, 0.72, texture(ixTops, laid(4, q) * 2.7).x) * smoothstep(0.42, 0.6, 0.5 + mid + far + wet * 0.4) * (1.0 - bare) * 0.8, leafy = smoothstep(0.3, 0.62, texture(ixTops, laid(5, q) * 2.3).x); grass = mix(grass, ixCol[5] * 2.2, 0.6) * (0.5 + 0.8 * leafy); grows = max(grows * leafy, bush); }
  c = mix(c, grass, grows); rough = mix(rough, 0.97, grows); bump = mix(bump, 0.3, grows);
  // Woods: the tops of the trees, each with its own light and shade; from afar only their dark green is left.
  vec4 t4 = texture(ixTops, laid(4, q)), t5 = texture(ixTops, laid(5, q)); float some = smoothstep(0.35, 0.65, b.x + 0.2 * mid); vec4 tops = mix(t4, t5, some); vec2 leaf = mix(back(4, t4.yz - 0.5), back(5, t5.yz - 0.5), some);
  // The tops are painted. From so near that one would see it, only the green of the wood's floor stays.
  float air = smoothstep(0.05, 0.22, pixel / (ixWide * 0.0018)); tops = mix(vec4(0.32 + 0.35 * s3.x, 0.5, 0.5, 0.2 + 0.5 * s2.y), tops, air); leaf *= air;
  float trees = ixGrow.y > 0.0 ? ixGrow2.w * smoothstep(0.42, 0.58, 0.62 + far * 1.5 + mid * 1.3 + wet * 0.45 - edge * 0.12 - smoothstep(0.55, 1.05, high / ixGrow.y + mid * 0.35) - smoothstep(0.38, 0.75, lean) - 0.9 * (1.0 - smoothstep(ixGrow.w * 1.5, ixGrow.w * 4.0 + 0.004, shore))) : 0.0; trees *= smoothstep(0.02, 0.1, tops.x + trees - 0.75 + 0.1); 
  vec3 wood = ixCol[5] * (0.6 + 1.0 * tops.w) * mix(vec3(1.0), vec3(1.5, 1.15, 0.7), clamp(tops.w * 0.8 + far * 0.8 - 0.2, 0.0, 1.0)) * (0.35 + 1.1 * tops.x); c = mix(c, wood, trees); rough = mix(rough, 0.95, trees); bump *= 1.0 - trees; open *= mix(1.0, 0.55 + 0.6 * clamp(tops.x * 1.4, 0.0, 1.0), trees);
  // Sand: on beaches, wet and dark at the water; or everywhere.
  float beach = ixGrow.w <= 0.0 ? 0.0 : (1.0 - smoothstep(0.75, 1.15, shore / (ixGrow.w * (ixGrow.w > 1.0 ? 1.0 : 0.15 + 1.5 * smoothstep(0.42, 0.62, a.w + 0.25 * mid))) + mid * 0.5 + (grit - 0.5) * 0.3)) * (1.0 - smoothstep(0.35, 0.6, lean) * step(ixGrow.w, 1.0)); vec3 sand = ixCol[6] * (0.9 + 0.22 * s3.y + 0.25 * mid) * mix(1.0, 0.42, (1.0 - smoothstep(0.0, 0.0035, shore)) * step(ixGrow.w, 1.0));
  c = mix(c, sand, beach); rough = mix(rough, 0.9, beach); bump = mix(bump, 0.1, beach);
  // Below the water: sand, and darker growth.
  if (ixGrow.w <= 1.0) { float under = ixSeaOn * (1.0 - smoothstep(-0.012, -0.002, shore)); c = mix(c, mix(ixCol[6] * 0.8, ixCol[5] * 2.2, smoothstep(0.45, 0.62, b.x + mid * 0.5)), under); }
  // Snow stays on what is flat and in hollows, longer where the sun of noon does not reach.
  float cold = high - ixGrow.x + mid * 0.16 + far * 0.1 - edge * 0.05 + -n.z * 0.1, snow = smoothstep(-0.03, 0.07, cold) * mix(1.0, smoothstep(0.0, 0.004, shore), ixSeaOn) * (1.0 - smoothstep(0.55, 0.95, lean * (1.15 - 0.45 * clamp(cold * 3.0, 0.0, 1.0)) + (grit - 0.5) * 0.7 + edge * 0.16));
  snow = smoothstep(0.3, 0.62, snow + ((b.x - 0.5) * 0.45 + (s2.x - 0.45) * 0.6 + (s3.x - 0.45) * 0.5 + (s6.x - 0.45) * 0.35) * (1.0 - snow * snow) * smoothstep(0.0, 0.2, snow)); c = mix(c, vec3(0.8, 0.83, 0.87) * (0.94 + 0.08 * s3.x), snow); rough = mix(rough, 0.72, snow); bump = mix(bump, 0.12, snow); open = mix(open, 1.0, snow * 0.45);
  // Wind draws ripples on open sand: long lines across it, which fork.
  float blown = ixGrow.w > 1.0 ? smoothstep(0.62, 0.35, lean) : 0.0; vec2 wind = vec2(0.852, 0.523); if (ixGrow.w > 1.0) { bump = 0.12; c *= 0.9 + 0.2 * smoothstep(0.3, 0.7, mid + far + 0.5) - 0.12 * smoothstep(0.5, 0.65, lean); }
  vec3 g = (d2 * 2.6 + d3 * 2.2 + d6 * 1.4) * bump; g -= n * dot(g, n); vec3 N = normalize(n - g); vec2 l = leaf * trees * 2.4; if (blown > 0.0) { vec2 r = texture(ixRock, vec2(dot(q, wind) * 5.0, dot(q, vec2(-wind.y, wind.x))) / (ixWide * 0.02) + ixWindAt + s2.y * 0.05).yz - 0.5; l += wind * r.x * 0.5 * blown; } N = normalize(N - vec3(l.x, 0.0, l.y));
  return Ground(max(c, 0.004), N, rough, clamp(open, 0.25, 1.0));
}
`;
