// Sea [3D] as on a photograph: the small waves, the sky in the water, and what a lens sees that is half under water. How the two steps go together: sea.ts.
import * as THREE from 'three';
import type { Ctx } from '../api.ts';
import { pass } from '../core/pass.ts';

const SIZE = 512, TURN = Math.PI * 2, /** After so much of its own time the small water begins again, without a seam: an hour at Scale 300. */ AGAIN = 200;
/** The small waves on one square that repeats: how steep along x and z, how high, and how steep in the square, so that a far pixel still knows how rough it is there.
 *  Every wave that fits on the square is in it, each with its own speed, and a Fourier transform on the card adds them up. Then their crests are pressed together, as gravity does it.
 *  The way of nalu.js (MIT, Copyright (c) 2026 Kyle McDonald, https://github.com/kylemcdonald/nalu.js): its butterfly and how its short waves lose their direction. */
export class Ripples {
  private seeds: THREE.DataTexture | null = null;
  /** Each wave where it is now, and with it which way it pushes the water. */
  private readonly start = pass(`uniform sampler2D seeds; uniform float now;
vec2 wave(ivec2 c) { vec4 s = texelFetch(seeds, c, 0); float a = -s.z * now; return mat2(cos(a), sin(a), -sin(a), cos(a)) * s.xy; }
void main() { ivec2 c = ivec2(gl_FragCoord.xy), k = (c + ${SIZE / 2}) % ${SIZE} - ${SIZE / 2}; vec2 d = vec2(k) / max(1.0, length(vec2(k))), h = 0.5 * (wave(c) + wave((${SIZE} - c) % ${SIZE}) * vec2(1.0, -1.0));
  gl_FragColor = vec4(h, -d.x * h.y - d.y * h.x, d.x * h.x - d.y * h.y); }`, { seeds: { value: null }, now: { value: 0 } });
  private readonly add = pass(`uniform sampler2D map; uniform int wide; uniform bool up;
void main() { ivec2 c = ivec2(gl_FragCoord.xy), way = up ? ivec2(0, 1) : ivec2(1, 0); int i = up ? c.y : c.x, j = i % wide, k = i / wide * (wide / 2) + j % (wide / 2); vec4 a = texelFetch(map, c + way * (k - i), 0), b = texelFetch(map, c + way * (k + ${SIZE / 2} - i), 0);
  float turn = ${TURN} * float(j) / float(wide); gl_FragColor = a + cos(turn) * b + sin(turn) * b.yxwz * vec4(-1.0, 1.0, -1.0, 1.0); }`, { map: { value: null }, wide: { value: 2 }, up: { value: false } });
  /** Which water lies here now: it came from beside, pushed to the crest. From there its height, and how steep it became. */
  private readonly press = pass(`varying vec2 vUv; uniform sampler2D map; uniform float push;
void main() { vec2 q = vUv; for (int i = 0; i < 4; i++) q = vUv - push * texture2D(map, q).zw; float e = 1.0 / ${SIZE}.0;
  vec4 h = texture2D(map, q), x = (texture2D(map, q + vec2(e, 0.0)) - texture2D(map, q - vec2(e, 0.0))) * 0.5 / e, y = (texture2D(map, q + vec2(0.0, e)) - texture2D(map, q - vec2(0.0, e))) * 0.5 / e;
  vec2 a = vec2(1.0, 0.0) + push * x.zw, b = vec2(0.0, 1.0) + push * y.zw; float all = max(a.x * b.y - a.y * b.x, 0.3); vec2 s = vec2(b.y * x.x - a.y * y.x, a.x * y.x - b.x * x.x) / all / ${TURN}; s *= min(1.0, 5.0 / max(length(s), 1e-5));
  gl_FragColor = vec4(s, h.x, dot(s, s)); }`, { map: { value: null }, push: { value: 0.055 } });
  private target: THREE.WebGLRenderTarget | null = null; private time = NaN;
  private seed(): THREE.DataTexture {
    // Always the same waves. Each octave is as steep as the next, or a little less; the long ones go with the wind, the short ones go everywhere.
    const to = new Float32Array(SIZE * SIZE * 4); let seed = 11, sum = 0; const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const a = chance() * TURN, g = Math.sqrt(-2 * Math.log(chance())), kx = x < SIZE / 2 ? x : x - SIZE, kz = y < SIZE / 2 ? y : y - SIZE, k = Math.hypot(kx, kz); if (k < 2 || k > 170) continue;
      const loose = Math.min(0.93, 0.62 * (0.24 + 0.3 * Math.log(k / 2))), off = Math.atan2(kz, kx), with_ = Math.exp(-0.5 * (off / 0.62) ** 2) / (0.62 * Math.sqrt(TURN)), steep = g * Math.pow(k, -1.18) * Math.sqrt(with_ * (1 - loose) + loose / TURN) * Math.exp(-((k / 150) ** 4)), n = (y * SIZE + x) * 4;
      to[n] = steep / k * Math.cos(a); to[n + 1] = steep / k * Math.sin(a); to[n + 2] = Math.round(0.9 * Math.sqrt(300 * k) * AGAIN / TURN) * TURN / AGAIN; if (k <= 52) sum += steep * steep / 2;
    }
    for (let n = 0; n < to.length; n += 4) { to[n]! /= Math.sqrt(sum); to[n + 1]! /= Math.sqrt(sum); }
    const t = new THREE.DataTexture(to, SIZE, SIZE, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t;
  }
  /** `long`: how wide the square is. In deep water long waves go faster, but swing slower. */
  take(ctx: Ctx, time: number, long: number): THREE.Texture {
    const t = this.target ??= new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 }), now = (time / Math.sqrt(long) % AGAIN + AGAIN) % AGAIN;
    if (now === this.time) return t.texture;
    this.time = now; const sheet = () => new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.FloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), two = this.sheets ??= [sheet(), sheet()], u = this.add.uniforms; let at = 0;
    this.start.uniforms.seeds!.value = this.seeds ??= this.seed(); this.start.uniforms.now!.value = now; ctx.pass(this.start, two[0]);
    for (const up of [false, true]) for (let wide = 2; wide <= SIZE; wide *= 2) { u.map!.value = two[at]!.texture; u.wide!.value = wide; u.up!.value = up; at = 1 - at; ctx.pass(this.add, two[at]!); }
    this.press.uniforms.map!.value = two[at]!.texture; ctx.pass(this.press, t); return t.texture;
  }
  private sheets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null;
  get steps(): THREE.Material[] { return [this.start, this.add, this.press]; }
  dispose(): void { for (const m of this.steps) m.dispose(); for (const t of [this.target, this.seeds, ...this.sheets ?? []]) t?.dispose(); this.target = this.seeds = this.sheets = null; this.time = NaN; }
}

/** The tones of three.js with ours in it (surface.ts), for light that this shader makes itself. */
export const REAL_HEAD = () => `${THREE.ShaderChunk.tonemapping_pars_fragment!.replace('uniform float toneMappingExposure;', 'uniform float expo;\n#define toneMappingExposure expo')}
uniform sampler2D rip, around, around2; uniform float turn2, share2; uniform vec3 sunWay, sunLit; uniform bool hasAround; uniform float drops, aroundTurn, aroundPower, aroundWide, rough; uniform vec2 wind;
#define tone(c) CustomToneMapping(c)
/** The square of small waves, without its repeat: the plane is cut into triangles, at each corner lies another piece of the square, and between them they go over into each other. The weights keep the waves as steep as they were. */
void pieces(vec2 uv, out vec2 at0, out vec2 at1, out vec2 at2, out vec3 much) {
  vec2 s = mat2(1.0, 0.0, -0.57735, 1.1547) * uv * 1.63, c = floor(s), f = s - c; float z = 1.0 - f.x - f.y; vec2 a, b, d;
  if (z > 0.0) { much = vec3(z, f.y, f.x); a = c; b = c + vec2(0.0, 1.0); d = c + vec2(1.0, 0.0); } else { much = vec3(-z, 1.0 - f.y, 1.0 - f.x); a = c + 1.0; b = c + vec2(1.0, 0.0); d = c + vec2(0.0, 1.0); }
  much = much * much * much; much /= length(much); at0 = vec2(dice(a + 3.0), dice(a + 91.0)); at1 = vec2(dice(b + 3.0), dice(b + 91.0)); at2 = vec2(dice(d + 3.0), dice(d + 91.0));
}
/** Steep along x and z, high, and how rough what is too small for a pixel. */
vec4 square(vec2 uv, vec2 x, vec2 y) {
  // Seen flat along the water a pixel is long and thin. Sharp only across, the ripples would become long hairs: so it is made rounder.
  vec2 a, b, c; float lx = length(x), ly = length(y), least = max(lx, ly) * 1.0; x *= max(1.0, least / max(lx, 1e-9)); y *= max(1.0, least / max(ly, 1e-9)); vec3 m; pieces(uv, a, b, c, m); vec4 p = textureGrad(rip, uv + a, x, y), q = textureGrad(rip, uv + b, x, y), r = textureGrad(rip, uv + c, x, y);
  return vec4(p.xyz * m.x + q.xyz * m.y + r.xyz * m.z, dot(m * m, max(vec3(p.w - dot(p.xy, p.xy), q.w - dot(q.xy, q.xy), r.w - dot(r.xy, r.xy)), 0.0)));
}
/** The small waves at a place: how steep, how high, and how rough what is too small for a pixel. Three sizes of the same square, turned against each other. */
vec4 ripples(vec2 p) {
  mat2 lie = mat2(wind.x, -wind.y, wind.y, wind.x) / long_, second = mat2(0.921, 0.389, -0.389, 0.921) * 4.3, third = mat2(0.78, -0.626, 0.626, 0.78) * 0.173; vec2 a = lie * p, x = lie * footX, y = lie * footY; vec4 s = square(a * 1.15, x * 1.15, y * 1.15), q = square(second * a + 0.37, second * x, second * y);
  // Longer waves below them, and places with less wind: as on every sea.
  vec4 l = square(third * a + 0.11, third * x, third * y); float gust = 0.55 + 0.9 * soft(a * 0.31 + 5.0) * (0.6 + 0.8 * soft(a * 0.083));
  vec2 g = (s.xy * 0.72 + (q.xy * mat2(0.921, 0.389, -0.389, 0.921)) * 0.62) * gust + l.xy * mat2(0.78, -0.626, 0.626, 0.78) * 0.4; g = vec2(dot(g, vec2(wind.x, -wind.y)), dot(g, wind.yx)) * rough;
  return vec4(g, (s.z + q.z * 0.25) * rough, ((s.w * 0.52 + q.w * 0.38) * gust * gust + l.w * 0.16) * rough * rough);
}
vec3 turned(sampler2D sky, vec3 r, float turn, float lod) { float c = cos(turn), s = sin(turn); r.xz = vec2(c * r.x - s * r.z, s * r.x + c * r.z); return textureLod(sky, vec2(atan(r.z, r.x) / TURN + 0.5, asin(clamp(r.y, -1.0, 1.0)) / 3.14159 + 0.5), lod).rgb; }
/** The sky where one looks: of the SkyboxLight, or a clear one with a few clouds. */
vec3 skyAt(vec3 r, float blur) {
  if (hasAround) { float lod = log2(max(blur * aroundWide / TURN, 1.0)); vec3 c = turned(around, r, aroundTurn, lod); if (share2 > 0.0) c = mix(c, turned(around2, r, turn2, lod), share2); return c * aroundPower; }
  float y = clamp(r.y, 0.0, 1.0); vec3 low = toLight(sky), c = mix(low, low * vec3(0.24, 0.42, 0.72), pow(y, 0.55)); vec2 p = r.xz / (y + 0.12) * 1.6; float fuzzy = blur / (y + 0.12) * 1.6, n = 0.5 + (soft(p + 40.0) - 0.5) * 0.6 * exp(-fuzzy * fuzzy) + (soft(p * 2.7 + 9.0) - 0.5) * 0.28 * exp(-fuzzy * fuzzy * 7.0) + (soft(p * 6.1) - 0.5) * 0.12 * exp(-fuzzy * fuzzy * 37.0);
  return mix(c, low * 1.12, smoothstep(0.5, 0.78, n) * 0.75) + sunLit * 0.25 * pow(max(dot(r, sunWay), 0.0), 24.0);
}
`;
export const REAL_TOP = `varying vec3 at; uniform sampler2D map, deep; uniform vec2 px;
HEAD_HERE
/** What stands in the water, seen in it: a ray goes on from the wave and looks into the picture. Far away it takes longer steps. */
vec4 mirrored(vec3 p, vec3 r, float first) {
  float z = first;
  for (int i = 0; i < 10; i++) { vec3 q = p + r * z; vec4 c = onto * vec4(q, 1.0); vec2 uv = c.xy / c.w * 0.5 + 0.5; if (uv.x < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0); float d = texture2D(deep, uv).r;
    if (d < 1.0) { vec3 h = place(uv, d) - q; float behind = dot(h, normalize(q - eye)); if (behind < 0.0 && behind > -z * 0.9 - long_ * 0.1) { // The step was a long one: from how deep it is there follows where the ray really meets it.
      z = max(first, z + behind); vec4 sum = vec4(0.0); for (int j = 0; j < 3; j++) { vec4 o = onto * vec4(p + r * z * (0.7 + 0.35 * float(j)), 1.0); vec2 w2 = o.xy / o.w * 0.5 + 0.5; float d2 = texture2D(deep, w2).r; if (d2 < 1.0 && length(place(w2, d2) - eye) > length(p - eye) - long_) { vec4 c4 = texture2D(map, w2); sum += vec4(c4.rgb * c4.a, c4.a); } } if (sum.a > 0.0) return vec4(sum.rgb / sum.a, sum.a / 3.0 * (1.0 - float(i) / 14.0)); return vec4(0.0); } } z *= 1.65; }
  return vec4(0.0);
}
void main() {
  vec2 uv = gl_FragCoord.xy * px; vec3 from = flatEye ? place(uv, 0.0) : eye, way = at - from; float s = length(way); way /= s; foot(uv, way, s, px);
  if (from.z > cut && way.z < 0.0) { vec3 g = from + way * (cut - from.z) / way.z; if (g.y < level + waveAt(vec2(g.x, cut)).x) discard; }
  float d = texture2D(deep, uv).r, there = d >= 1.0 ? s + 1e6 : length(place(uv, d) - from), through = there - s; if (through < 0.0) discard;
  float away = length(at.xz - from.xz); vec4 big = waveSeen(at.xz); vec3 w = big.xyz; vec4 small = ripples(at.xz); vec2 g = w.yz + small.xy;
  // And the waves that are finer than the square knows, down to the width of a finger: never seen, but they make the sun in the water wide and soft.
  float loose = small.w + big.w + 0.0006 + rough * rough * 0.45, spread = sqrt(loose);
  // From high above there is neither haze nor another colour far away: only when one looks along the water.
  float low = 1.0 - smoothstep(0.12, 0.6, -way.y);
  // A side that turns its back stands behind the one before it. Softly, or its edge would be seen: the slope never goes past the way one looks.
  vec2 own = g; float along = length(way.xz), sharp = 1.7 / sqrt(loose + 0.004); vec2 ahead2 = way.xz / max(along, 1e-4); float turnsAway = dot(g, ahead2) - way.y / max(along, 1e-3); g += ahead2 * (log(1.0 + exp(clamp(turnsAway * sharp, -40.0, 40.0))) / sharp - min(turnsAway, 40.0 / sharp)) * step(turnsAway * sharp, 40.0);
  vec3 n = normalize(vec3(-g, 1.0).xzy); float facing = clamp(dot(n, -way), 0.02, 1.0); vec3 dome = skyAt(vec3(0.0, 1.0, 0.0), 1.2);
  // Far away the waves are smaller than a pixel: there a thing stands in the water as a long, faint, soft stripe.
  float stripe = smoothstep(long_ * 4.0, long_ * 12.0, s); vec3 flatter = normalize(vec3(-g * 0.35, 1.0).xzy); vec3 r3 = reflect(way, normalize(mix(n, flatter, stripe))); r3.y = max(r3.y, 0.004); vec4 seen = low > 0.02 ? mirrored(at, normalize(r3), max(long_ * 0.03, s * 0.006)) : vec4(0.0);
  // Light that comes up out of the water: more of it where a wave is thin, at its crest and towards the sun.
  vec3 day = dome * 0.75 + sunLit * 0.35; float up = w.x / max(tall * 0.5, 1e-3), thin = smoothstep(0.0, 1.1, up + small.z * 0.5) * pow(1.0 - facing, 1.5);
  vec3 body = mix(toLight(deepColour) * 0.75, toLight(colour), 0.3 + 0.25 * facing) * day * 0.62; body = mix(body, dot(body, vec3(0.3, 0.6, 0.1)) * vec3(0.72, 0.95, 1.3), smoothstep(2.0, 22.0, away / long_) * 0.7 * low); body += toLight(colour) * vec3(0.9, 1.15, 1.0) * (sunLit * (0.25 + 0.9 * pow(max(dot(way, sunWay), 0.0), 3.0)) + dome * 0.3) * thin * 0.75;
  // A large sea is never of one colour: deeper and flatter places, gusts that make it rough and show more sky, shadows of clouds. None of it is a wave, so it is only seen from afar.
  vec2 land = mat2(0.93, 0.37, -0.37, 0.93) * at.xz / long_; float vast = smoothstep(4.0, 45.0, s / long_), bed = soft(land * 0.021 + 7.0) * 0.6 + soft(land * 0.057 + 19.0) * 0.28 + soft(land * 0.15 + 3.0) * 0.12, gusty = soft(land * vec2(0.09, 0.16) - vec2(tick * 0.5, 0.0)) * 0.6 + soft(land * vec2(0.24, 0.45) - vec2(tick, 4.0)) * 0.4, cloud = smoothstep(0.42, 0.68, soft(land * 0.034 - vec2(tick * 0.15, 40.0)) * 0.65 + soft(land * 0.09 - vec2(tick * 0.4, 11.0)) * 0.25 + soft(land * 0.23 - vec2(tick, 5.0)) * 0.1);
  body *= mix(vec3(1.0), mix(vec3(0.62, 0.72, 0.85), vec3(1.65, 1.42, 1.12), smoothstep(0.25, 0.75, bed)) * (1.0 - 0.38 * cloud), vast); float lit = 1.0 - 0.75 * cloud * vast;
  // A pixel shows many small sides of the water. Five of them stand for all, along the way one looks: each counts by how much of it is seen, has its own share of mirror, and shows its own piece of sky.
  // (The way of nalu.js, MIT.) A side that would mirror what lies below the horizon shows mostly the next wave.
  vec3 sum = vec3(0.0); float all = 0.0, mirror = 0.0;
  for (int i = 0; i < 5; i++) {
    float o = i == 0 ? 0.0 : (i < 3 ? 1.3556262 : 2.8569700) * (i % 2 == 1 ? 1.0 : -1.0), much1 = i == 0 ? 0.5333333 : i < 3 ? 0.2220759 : 0.0112574; vec2 e = g + ahead2 * o * spread; vec3 m = normalize(vec3(-e, 1.0).xzy); float f = -dot(way, m); if (f <= 0.0) continue;
    much1 *= f / m.y; float share = 0.02 + 0.98 * pow(1.0 - f, 5.0); vec3 r = reflect(way, m); float open = mix(0.35, 1.0, smoothstep(-0.12, 0.06, r.y)); r.y = max(r.y, 0.004);
    sum += much1 * mix(body, mix(body * 1.15, skyAt(normalize(r), spread * 0.8 + 0.02), open), share); mirror += much1 * share; all += much1;
  }
  vec3 c = all > 0.0 ? sum / all : body; mirror = all > 0.0 ? mirror / all : 0.02;
  // Looking down from halfway up, one patch would fill the picture and look like a stain: there only their mean is left.
  float gleam = vast * (0.015 + 0.11 * mix(0.4, smoothstep(0.35, 0.75, gusty), mix(1.0, smoothstep(70.0, 190.0, s / long_), smoothstep(0.25, 0.75, -way.y)))) * (1.0 - mirror); c = mix(c, dome, gleam); mirror += gleam;
  // The sun: each small side of the water that looks the right way is a mirror. "loose" says how many do.
  vec3 h = normalize(sunWay - way); float flat2 = max(h.y, 0.05), t2 = dot(h.xz / flat2 + own, h.xz / flat2 + own), wide = (small.w + big.w) * 2.0 + 0.0024, bare = max(dot(normalize(vec3(-own, 1.0).xzy), -way), 0.0), hidden = 2.0 * bare / (bare + sqrt(wide + 0.02 + bare * bare)), much = hidden * exp(-t2 / wide) / (3.14159 * wide * flat2 * flat2 * flat2 * flat2) * (0.02 + 0.98 * pow(1.0 - clamp(dot(h, -way), 0.0, 1.0), 5.0)) / (4.0 * max(facing, 0.06));
  c += lit * sunLit * 3.14159 * min(much, 60.0) * step(0.0, sunWay.y);
  c = tone(max(c, 0.0)); c = mix(c, seen.rgb, seen.a * max(mirror * smoothstep(0.35, 0.05, spread), 0.6 * stripe * low));
  // Foam: bright where a crest breaks, and behind it what crests left there a moment ago, torn into streaks that thin out. The streaks lie still in the water, the wave runs away under them.
  vec2 p = vec2(dot(at.xz, wind), dot(at.xz, vec2(-wind.y, wind.x))) / long_; float often = soft(p * vec2(0.31, 0.37) - vec2(tick * 0.8, 9.0)) * 0.6 + soft(p * vec2(1.3, 0.9) + vec2(31.0 - tick * 1.5, 0.0)) * 0.4, small2 = smoothstep(0.004, 0.06, sqrt(length(footX) * length(footY)) / long_), needs = mix(2.5, 0.85, foam) + 0.35 * small2 - (often - 0.5) * 3.2, crisp = smoothstep(0.0, 0.9, up - needs), trail = 0.0, torn = 0.0;
  if (foam > 0.0 && often > 0.42 - foam * 0.3) {
    for (int i = 1; i < 5; i++) { vec2 o = at.xz + wind * long_ * 0.1 * float(i); float h = 0.0; for (int k = 0; k < 5; k++) h += oneWave(k, o).x; trail = max(trail, smoothstep(-0.1, 0.8, h * 1.15 / max(tall * 0.5, 1e-3) - needs) * (1.0 - 0.21 * float(i))); }
  }
  float lies = max(crisp * 0.8, trail * 0.5); vec2 own2 = lies > 0.004 || d < 1.0 ? froth(p * vec2(0.55, 1.25), lies) : vec2(0.0); torn = own2.y;
  // Never thinner than a pixel or two, so that far things have a wet foot too.
  float ring = d >= 1.0 ? 0.0 : exp(-through / max(long_ * 0.03, min(length(footY) * 1.1, long_ * 2.0) * low)), white = clamp(own2.x * (0.55 + 0.45 * lies) * (1.0 - 0.8 * small2) * min(1.0, foam * 2.5) + ring * (0.25 + 0.6 * torn) * min(1.0, foam * (1.4 + 1.2 * stripe)), 0.0, 1.0);
  // What an author has laid on the water: pale where air is mixed into it, and lace over it.
  vec2 laid = laidOn(at); if (laid.y > 0.004) { vec2 l2 = froth(at.xz / long_, laid.x); c = mix(c, tone(toLight(colour) * vec3(1.05, 1.35, 1.25) * (dome * 0.6 + sunLit * 0.45)), laid.y * laid.y * (0.3 + 0.5 * soft(at.xz / long_ * 9.0 + tick * 3.0)) * 0.55 * (1.0 - mirror)); torn = max(torn, l2.y * step(white, l2.x)); white = max(white, l2.x * 0.96); }
  c = mix(c, tone((dome * 0.55 + sunLit * max(dot(n, sunWay), 0.0)) * (0.35 + 0.75 * torn)), white);
  // The air before the horizon.
  c = mix(c, tone(skyAt(normalize(vec3(way.x, 0.03, way.z)), 0.06)), (1.0 - exp(-away / 11000.0)) * 0.85 * low * (1.0 - mist.z));
  c = mix(toLight(pale(toScreen(c / max(1.0, max(c.r, max(c.g, c.b)))), 0.42)), c, rich);
  // Where one looks steeply down, one sees what lies close under the surface.
  c = hazy(c, way * s);
  // What is under the surface is seen bent by its slopes, and hardly at all when one looks along the water.
  vec4 q4 = onto * vec4(at + way * through + vec3(g.x, 0.0, g.y) * min(through, long_ * 0.25) * 0.7, 1.0); vec2 uv2 = q4.xy / q4.w * 0.5 + 0.5; if (d < 1.0 && uv2.x > 0.0 && uv2.x < 1.0 && uv2.y > 0.0 && uv2.y < 1.0) { float d2 = texture2D(deep, uv2).r, t3 = d2 >= 1.0 ? 1e6 : length(place(uv2, d2) - from) - s; if (t3 > 0.0) { uv = uv2; d = d2; through = t3; } }
  vec4 below = texture2D(map, uv); vec3 lack = 1.0 - colour / max(max(colour.r, max(colour.g, colour.b)), 1e-3), shows = exp(-through / clear * (2.5 + 3.0 * lack) * (1.0 + 5.0 * low)) * (1.0 - mirror) * (1.0 - white) * step(d, 0.99999);
  float o = 1.0 - smoothstep(30000.0, 54000.0, away); gl_FragColor = vec4(mix(c, below.rgb, shows * below.a) * o, o);
}`;

export const REAL_UNDER = `varying vec2 vUv; uniform sampler2D map, above, inner, deep; uniform vec2 px;
HEAD_HERE
/** Where the waves gather the light at a depth: how much a small piece of the surface is pressed together on its way down. Fine and sharp under the surface, wide and faint far below. */
float gathered(vec2 p, float k) {
  float sum = 1.0;
  for (int i = 0; i < 2; i++) { float f = i == 0 ? 1.1 : 2.9, e = 1.0 / 64.0, lod = clamp(2.6 + log2(1.0 + k / long_ * f * 0.5), 2.6, 6.0); vec2 q = (i == 0 ? p : mat2(0.8, 0.6, -0.6, 0.8) * p) / long_ * f + float(i) * 0.31;
    vec2 at[3]; vec3 m; pieces(q, at[0], at[1], at[2], m); vec2 x = vec2(0.0), z = vec2(0.0);
    for (int j = 0; j < 3; j++) { vec2 r = q + at[j], o = textureLod(rip, r, lod).xy; float n = j == 0 ? m.x : j == 1 ? m.y : m.z; x += n * (textureLod(rip, r + vec2(e, 0.0), lod).xy - o) / e; z += n * (textureLod(rip, r + vec2(0.0, e), lod).xy - o) / e; }
    float focus = min(k / long_ * f, 0.7) * 0.03; sum *= 1.0 / max(abs((1.0 + focus * x.x) * (1.0 + focus * z.y) - focus * focus * x.y * z.x), 0.22); }
  return sum;
}
void main() {
  vec4 over = texture2D(above, vUv); gl_FragColor = over;
  vec3 a = place(vUv, 0.0), from = flatEye ? a : eye, way = normalize(place(vUv, 0.5) - from); bool glass = from.z > cut; if (glass && way.z > -1e-4) return;
  float t = glass ? (cut - from.z) / way.z : 0.0; vec3 g = from + way * t; if (glass && (g.x < left || g.x > right) && g.y > level - 1.0) return;
  vec3 w = waveAt(vec2(g.x, glass ? cut : g.z)); float slope = sqrt(1.0 + w.y * w.y), e = (level + w.x - g.y) / slope, unit = glass ? length(vec2(dFdy(g.y), dFdx(g.y))) : 1.0;
  // It climbs higher at one place than at the next, and is nearly gone in between.
  float swell = 0.6 * soft(vec2(g.x / (line * 13.0 + 1.0) + tick * 2.0, 7.0)) + 0.28 * soft(vec2(g.x / (line * 4.7 + 1.0) - tick * 3.0, 11.0)) + 0.12 * soft(vec2(g.x / (line * 1.9 + 1.0) + tick * 5.0, 23.0)), rises = smoothstep(0.34, 0.78, swell), wide = line * (0.045 + 0.55 * rises * rises + 0.08 * abs(w.y)); bool lined = glass && line > 0.0;
  #ifdef LINE
  if (e < (lined ? -line * 16.0 : 0.0) - unit) return;
#else
  // A little more than is seen: the line bends the picture, and may look for it above itself.
  if (e < (glass ? -unit * 2.0 - long_ * 0.012 : 0.0)) return;
#endif
  float d = texture2D(deep, vUv).r, s = d >= 1.0 ? t + 1e6 : length(place(vUv, d) - from), wet = smoothstep(0.0, 2.5, s - t); if (glass && wet <= 0.0) return;
  float inside = glass ? clamp(0.5 + e / unit, 0.0, 1.0) : step(0.0, e); vec3 c = over.rgb; float alpha = over.a;
  vec3 dome = skyAt(vec3(0.0, 1.0, 0.0), 1.2), day = dome * 0.75 + sunLit * 0.35, lack = 1.0 - colour / max(max(colour.r, max(colour.g, colour.b)), 1e-3); day = mix(vec3(1.0), day, rich);
#ifdef LINE
  if (!glass) { gl_FragColor = texture2D(inner, vUv); return; }
  if (inside > 0.0) {
    // The waves bend what is behind them, but only just under the line: farther down steel looks like steel. Close behind the glass there is less water to do it.
    float down = max(e, 0.0), near = exp(-down / (long_ * 0.05)), rest = mix(0.04, 1.0, near);
    vec2 shift = bend * smoothstep(0.0, long_ * 0.12, s - t) * vec2(w.y * long_ * 0.055 * near + rest * (soft(vec2(g.x / long_ * 9.0 + tick * 3.0, g.y / long_ * 14.0 - tick * 4.0)) - 0.5) * long_ * 0.012, rest * (soft(vec2(g.x / long_ * 11.0 - tick * 3.0, g.y / long_ * 9.0 + 9.0)) - 0.5) * long_ * 0.008);
    vec4 q = onto * vec4(g + vec3(shift, 0.0), 1.0); vec2 uv = clamp(q.xy / q.w * 0.5 + 0.5, 0.0, 1.0); float d2 = texture2D(deep, uv).r; if (d2 < 1.0 && length(place(uv, d2) - from) < t + 1.0) uv = vUv;
    vec4 x = texture2D(inner, uv); c = x.rgb; alpha = x.a;
  }
#endif
#ifndef LINE
  {
    float down = max(e, 0.0);
    vec3 at = place(vUv, d); float far = d >= 1.0 ? 1e6 : s - t; vec4 seen = over;
    vec3 hue = toLight(pale(colour, 0.16)) * day, dark = toLight(pale(deepColour, 0.13)) * day, sun = normalize(vec3(-sunWay.x, 1.333 * sqrt(max(1.0 - dot(sunWay.xz, sunWay.xz) / 1.777, 0.2)), -sunWay.z)) ; float under = max(level - at.y, 0.0), strong = mix(0.3, 1.0, rich);
    // The sun comes down through the waves: bent to the steep, so its way back up is found from here.
    vec2 lay = at.xz - sun.xz / sun.y * under; float spots = d >= 1.0 ? 1.0 : gathered(lay, under); float fine = length(fwidth(lay)) / long_; vec3 side = normalize(cross(dFdx(at), dFdy(at)) + 1e-9); spots = mix(1.0, 0.62 + 0.38 * min(spots, 7.0), (0.4 + 0.6 * clamp(side.y * 1.5 + 0.3, 0.0, 1.0)) * net * 1.8 * strong * exp(-under / (clear * 0.9)) * smoothstep(0.0, long_ * 0.05, under) * (1.0 - smoothstep(0.01, 0.05, fine)));
    // Each unit down takes light away, red before green: that is why it turns blue-green.
    vec3 lose = (0.22 + 0.75 * lack) / clear * mix(0.4, 1.0, rich), shine = exp(-under * lose) * mix(1.0, spots, 0.62), glow = vec3(0.0), silver = vec3(0.0);
    float low = max(level - from.y, long_ * 0.3), dive = glass ? smoothstep(0.3, 0.9, (level - from.y) / long_) : 1.0, run = mix(long_ * 1.6, max(t, 1.0), dive), there = 1e6, rise = level + w.x - g.y;
    if (glass) { if (rise < low) there = run * rise / (low - rise); } else if (way.y > 0.0) there = (level - from.y) / way.y;
    bool roof = there < clear * 6.0;
    if (roof && far > there) {
      // The surface from below: outside a round window of 97 degrees it is a mirror, and shows the water itself. Its waves break it into pieces of both.
      vec3 to = glass ? normalize(vec3(way.x / -way.z, max(rise, 0.0) / max(there, 1.0) + 0.05, -1.0)) : way; vec2 hit = glass ? vec2(g.x + way.x / -way.z * there, cut - there) : (from + way * there).xz; footX = dFdx(hit); footY = dFdy(hit); vec4 small = ripples(hit * vec2(1.0, glass ? 0.6 : 1.0)); vec3 v = waveAt(hit); vec3 n = normalize(vec3(-v.y - small.x * 1.6, 1.0, -v.z - small.y * 1.6)); float k = abs(dot(n, to)), out1 = 1.0 - smoothstep(0.86, 1.04, sqrt(max(1.0 - k * k, 0.0)) * 1.333);
      vec3 r = reflect(to, n), o = normalize(vec3(to.x + n.x * 0.6, to.y + 0.35, to.z + n.z * 0.6)); vec3 water = mix(hue * 1.75, dark, smoothstep(0.1, -0.8, r.y)); silver = tone(mix(water, skyAt(o, 0.1) * vec3(0.72, 0.9, 0.92), out1)); // Where a wave turns its side to the sun, its light breaks through: small and very bright.
      silver += tone(sunLit * vec3(0.85, 1.0, 0.9)) * (0.5 * pow(max(small.x * 2.2 + v.y, 0.0), 2.0) + 1.6 * smoothstep(0.42, 0.75, small.x * 1.3 + v.y * 0.7 + small.z * 1.5)) * exp(-there / (clear * 1.2));
    } else roof = false;
    // What swims just behind the glass is not hidden by a surface that one could not see from here.
    vec3 thing = seen.rgb * shine; float f = far; if (d >= 1.0) under = 0.0;
    if (roof) { float hides = smoothstep(0.0, long_ * 0.1 + there * 0.8, f - there) * mix(smoothstep(long_ * 0.3, long_ * 0.9, f), 1.0, dive); thing = mix(thing, silver, hides); f = mix(min(f, clear * 6.0), there, hides); seen.a = max(seen.a, hides); under *= 1.0 - hides; }
    float veil = exp(-f / clear);
    // The water itself: bright where one looks up, dark below, and brighter towards the sun.
    float middle = max(level - (g.y + way.y * min(far, clear)), 0.0), hang = exp(-middle / (clear * 0.8)); vec3 water = mix(dark, hue, hang) * (0.78 + 0.9 * clamp(way.y + 0.12, 0.0, 1.0)) * mix(vec3(1.0), exp(-middle * lose * 0.6), rich); water *= 1.0 + 0.75 * exp(-down / (long_ * 0.3)); water = mix(water, dot(water, vec3(0.3, 0.6, 0.1)) * vec3(0.55, 0.98, 1.25), 0.45 * smoothstep(clear * 0.4, clear * 3.0, min(f, clear * 6.0)));
    float beam = 0.0;
    if (rays > 0.0) { for (int i = 0; i < 12; i++) { float z = clear * (0.04 + 0.1 * float(i)); if (z > far) break; vec3 q = g + way * z; float k = max(level - q.y, 0.0); vec2 x = q.xz - sun.xz / sun.y * k; vec2 b0, b1, b2, u = x / long_ * 0.62 + 0.2; vec3 n; pieces(u, b0, b1, b2, n); vec4 m = textureLod(rip, u + b0, 3.7) * n.x + textureLod(rip, u + b1, 3.7) * n.y + textureLod(rip, u + b2, 3.7) * n.z; beam += 0.42 / (1.0 + exp(1.2 - m.z * 16.0)) * exp(-k / (clear * 0.7)) * exp(-z / clear * 0.8) * (1.0 - exp(-k / (long_ * 0.25)) * 0.4); } beam /= 12.0; }
    water *= 1.0 + beam * rays * 8.0 * mix(0.4, 1.0, rich);
    c = thing * exp(-f / clear * (1.0 + 1.3 * lack * mix(0.3, 1.0, rich))) + tone(water) * (1.0 - veil); alpha = 1.0 - veil + veil * seen.a; c *= exp(-night * 5.0 / clear * mix(middle, under, veil));
    // Air that the waves pushed under: small bubbles below the crests that break, and around what stands in the water.
    if (foam > 0.0 && glass && down < long_ * 0.3) {
      float post = 0.0, ragged = 0.4 + 1.2 * soft(vec2(g.x / long_ * 23.0, g.y / long_ * 31.0 - tick * 6.0)); for (int i = 0; i < 9; i++) { float side = float(i) / 4.0 - 1.0, o = side * long_ * 0.075 * ragged; vec4 q = onto * vec4(g + vec3(o, 0.0, 0.0), 1.0); float k = textureLod(deep, q.xy / q.w * 0.5 + 0.5, 0.0).r, z = k >= 1.0 ? 1e6 : length(place(q.xy / q.w * 0.5 + 0.5, k) - from) - t; post = max(post, (1.0 - 0.9 * abs(side)) * smoothstep(long_ * 0.5, long_ * 0.1, z) * smoothstep(0.0, 2.0, z)); }
      float crest = smoothstep(0.35, 1.1, w.x / max(tall * 0.5, 1e-3) + (soft(vec2(g.x / long_ * 3.0 - tick * 2.0, 21.0)) - 0.5) * 1.4), cloud = max(crest * 0.8, post) * foam * 1.5, reach = long_ * mix(0.03, 0.16, soft(vec2(g.x / long_ * 11.0 - tick * 3.0, tick * 2.0))) * (0.4 + cloud);
      float many = cloud * exp(-down / reach); c = mix(c, tone(hue * 1.6 + day * 0.35), many * 0.4 * soft(vec2(g.x / long_, g.y / long_ + tick * 0.9) * 34.0));
      for (int i = 0; i < 2; i++) { float cell = long_ * (i == 0 ? 0.0075 : 0.016); vec2 p = vec2(g.x / cell, g.y / cell - tick * float(i == 0 ? 128 : 110)) + float(i) * 51.0, k = floor(p), f = p - k - 0.5; float r = dice(k + 17.0); if (r > many * 1.1) continue;
        float size = mix(0.07, 0.4, pow(dice(k + 41.0), 4.0)); vec2 v = (f - (vec2(dice(k + 5.0), dice(k + 9.0)) - 0.5) * (1.0 - 2.0 * size)) / vec2(1.0 + 0.35 * dice(k + 61.0), 1.0); float l = length(v), blur = max(unit / cell, size * 0.25); // Air in water is a mirror: the bright surface in its upper half, the dark deep in its rim.
        c = mix(c, mix(c * 0.5, tone(hue * 1.1 + day * 0.35), smoothstep(-0.25, 0.75, v.y / size) * (1.0 - smoothstep(0.65, 1.0, l / size))), (1.0 - smoothstep(size, size + blur, l)) * min(1.0, size / blur * 0.8) * 0.8); }
    }
    // What drifts in it. Close to the glass it is out of focus: large and faint.
    if (specks > 0.0 && glass) for (int i = 0; i < 4; i++) { float z = clear * (0.015 + 0.09 * float(i * i)); if (z > far) break; vec3 q = g + way * z; float cell = long_ * (i == 0 ? 0.2 : 0.075); vec2 p = q.xy / cell + vec2(tick * float(i + 1) * 0.7, -tick * float(3 - i) * 0.5 + 0.1 * sin(tick * TURN * 2.0 + float(i))) + float(i) * 37.0, k = floor(p), f = p - k - 0.5; vec2 o = vec2(dice(k + 3.0), dice(k + 71.0)) - 0.5;
      float size = dice(k + 11.0), big = i == 0 ? mix(0.03, 0.11, size * size) : mix(0.006, 0.022, size * size), blur = max(i == 0 ? big * 0.35 : big, unit / cell), x = length((f - o * 0.7) * (i == 0 ? vec2(1.0) : vec2(1.0, 0.7 + size))); c += tone(hue * 1.3 + day * 0.12) * (1.0 - smoothstep(big, big + blur, x)) * step(i == 0 ? 0.72 : 0.5, dice(k + 29.0)) * specks * (i == 0 ? 0.045 : 0.26) * min(1.0, big / blur * 1.4) * exp(-down / (clear * 2.0)) * mix(0.3, 1.0, rich); }
    gl_FragColor = vec4(c, alpha); return;
  }
#else
  if (lined) {
    c = mix(over.rgb, c, inside);
    // The water that climbs on the lens: a thin rod. It shows what is above it upside down and pressed together, up to the sky, and at its lower lip the water; between them it is dark.
    float k = e / wide, body = smoothstep(-0.75, -0.35, k) * (1.0 - smoothstep(0.7, 1.5, k)) * smoothstep(-0.05, 0.35, rises + abs(w.y) * 0.15);
    if (body > 0.0) {
      float m = clamp((k + 0.75) / 2.25, 0.0, 1.0); vec3 bent = vec3(0.0);
      float shake = dice(gl_FragCoord.xy + 7.0) - 0.5; for (int i = 0; i < 8; i++) { float o = (float(i) + shake) * 0.5 - 1.75; vec4 q = onto * vec4(g + vec3((w.y * 1.4 + o * 0.5) * wide * bend, level + w.x - g.y + 0.3 * wide + (0.01 + m * m * (1.0 + o * 0.1)) * (line * 26.0 + wide * 40.0), 0.0), 1.0); bent += textureLod(above, q.xy / q.w * 0.5 + 0.5, 0.0).rgb * 0.125; }
      vec4 p = onto * vec4(g + vec3(w.y * wide * 2.0, level + w.x - g.y - (0.4 + (1.0 - m) * 14.0) * wide, 0.0), 1.0); vec3 film = mix(mix(c, bent, smoothstep(0.05, 0.25, m)), textureLod(inner, p.xy / p.w * 0.5 + 0.5, 0.0).rgb * 1.15, smoothstep(0.62, 0.78, m)); film *= mix(vec3(1.0), vec3(0.16, 0.27, 0.3), smoothstep(0.3, 0.56, m) * (1.0 - smoothstep(0.6, 0.9, m)) * (0.45 + 0.8 * swell));
      float shine = soft(vec2(g.x / (line * 14.0) - tick * 4.0, 3.0)); film += tone(dome + sunLit * 0.4) * 0.35 * smoothstep(0.35, 0.8, shine + w.y * 0.5) * smoothstep(0.1, 0.24, m) * (1.0 - smoothstep(0.26, 0.42, m)); c = mix(c, film, body); alpha = mix(alpha, 1.0, body);
    }
    // Drops that stayed on the lens above it: each is a small lens too, and shows the picture upside down.
    if (drops > 0.0 && inside < 1.0) for (int i = 0; i < 3; i++) {
      float cell = line * (i == 0 ? 7.0 : i == 1 ? 3.4 : 1.7); vec2 p = vec2(g.x, -e * slope + w.x) / cell + float(i) * 19.0, id = floor(p), f = p - id - 0.5; float r = dice(id + 5.0), high = -e / (line * 16.0); if (r > drops * 0.5 * (1.0 - high)) continue;
      float big = mix(0.1, 0.32, dice(id + 13.0)); vec2 o = f - (vec2(dice(id + 23.0), dice(id + 31.0)) - 0.5) * (0.9 - 2.0 * big); o.y *= o.y > 0.0 ? 1.25 : 0.85; o.x += 0.12 * big * sin(o.y * 14.0 / big * 0.3 + r * 40.0); float l = length(o) / big, on = (1.0 - smoothstep(0.55, 1.0 + unit / (cell * big), l)) * step(line * 1.2, -e); if (on <= 0.0) continue;
      vec4 q = onto * vec4(g + vec3(-o * cell * (1.6 + 3.0 * l * l), 0.0), 1.0); vec3 drop = textureLod(above, q.xy / q.w * 0.5 + 0.5, 0.0).rgb; drop *= 1.0 - 0.45 * smoothstep(0.55, 1.0, l) * (0.55 + 0.45 * sign(o.y)); drop += tone(dome + sunLit) * 0.5 * (1.0 - smoothstep(0.08, 0.2, length(o / big - vec2(-0.3, 0.42)))); c = mix(c, drop, on * 0.9);
    }
  }
  gl_FragColor = vec4(mix(over.rgb, c, wet), mix(over.a, alpha, wet));
#endif
}`;
