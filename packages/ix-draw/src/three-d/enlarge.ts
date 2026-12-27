// A picture that was drawn smaller, enlarged to the size of its node: AMD FidelityFX Super Resolution 1 (EASU, then RCAS) in GLSL for our pictures, which are premultiplied and may be clear.
// After ffx_fsr1.h, Copyright (c) 2021 Advanced Micro Devices, Inc., MIT licence: LICENSE-fsr1.txt beside this package.
import * as THREE from 'three';
import type { Ctx } from '../api.ts';
import { pass } from '../core/pass.ts';

const HEAD = 'uniform sampler2D map; ivec2 end; vec4 at(ivec2 p) { return texelFetch(map, clamp(p, ivec2(0), end), 0); }';
/** What the last step of a picture ends with: grain and less than half a step of noise, in pixels of the whole picture (finish.ts). */
export const DICE = 'float dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }';
/** How much of the sharpness that RCAS could give. All of it draws bright lines beside dark ones. */ const SHARP = 0.7;

export class Enlarge {
  /** Around each new pixel, twelve of the small picture, weighed along the edge that goes through there. */
  private readonly wide = pass(`varying vec2 vUv; ${HEAD} ${DICE}
float lum(vec4 c) { return dot(c.rgb, vec3(0.5, 1.0, 0.5)) + c.a; }
void feel(inout vec2 dir, inout float len, float w, float a, float b, float c, float d, float e) {
  vec2 way = vec2(d - b, e - a), most = max(max(abs(vec2(d, e) - c), abs(c - vec2(b, a))), 1e-5), k = clamp(abs(way) / most, 0.0, 1.0); dir += way * w; len += dot(k * k, vec2(w));
}
void take(inout vec4 sum, inout float all, vec2 off, vec2 dir, vec2 len, float lob, float clp, vec4 c) {
  vec2 v = vec2(dot(off, dir), dot(off, vec2(-dir.y, dir.x))) * len; float d = min(dot(v, v), clp), b = 0.4 * d - 1.0, a = lob * d - 1.0, w = (25.0 / 16.0 * b * b - 9.0 / 16.0) * a * a; sum += c * w; all += w;
}
void main() {
  end = textureSize(map, 0) - 1; vec2 p = vUv * vec2(end + 1) - 0.5; ivec2 o = ivec2(floor(p)); p -= vec2(o);
  vec4 b = at(o + ivec2(0, -1)), c = at(o + ivec2(1, -1)), e = at(o + ivec2(-1, 0)), f = at(o), g = at(o + ivec2(1, 0)), h = at(o + ivec2(2, 0)), i = at(o + ivec2(-1, 1)), j = at(o + ivec2(0, 1)), k = at(o + 1), l = at(o + ivec2(2, 1)), m = at(o + ivec2(0, 2)), n = at(o + ivec2(1, 2));
  float bL = lum(b), cL = lum(c), eL = lum(e), fL = lum(f), gL = lum(g), hL = lum(h), iL = lum(i), jL = lum(j), kL = lum(k), lL = lum(l), mL = lum(m), nL = lum(n), len = 0.0; vec2 dir = vec2(0.0);
  feel(dir, len, (1.0 - p.x) * (1.0 - p.y), bL, eL, fL, gL, jL); feel(dir, len, p.x * (1.0 - p.y), cL, fL, gL, hL, kL); feel(dir, len, (1.0 - p.x) * p.y, fL, iL, jL, kL, mL); feel(dir, len, p.x * p.y, gL, jL, kL, lL, nL);
  float r = dot(dir, dir); dir = r < 1.0 / 32768.0 ? vec2(1.0, 0.0) : dir * inversesqrt(r); len *= 0.5; len *= len;
  float far = 1.0 / max(abs(dir.x), abs(dir.y)), lob = 0.5 - 0.29 * len, clp = 1.0 / lob, all = 0.0; vec2 as = vec2(1.0 + (far - 1.0) * len, 1.0 - 0.5 * len); vec4 sum = vec4(0.0);
  take(sum, all, vec2(0.0, -1.0) - p, dir, as, lob, clp, b); take(sum, all, vec2(1.0, -1.0) - p, dir, as, lob, clp, c); take(sum, all, vec2(-1.0, 1.0) - p, dir, as, lob, clp, i); take(sum, all, vec2(0.0, 1.0) - p, dir, as, lob, clp, j);
  take(sum, all, -p, dir, as, lob, clp, f); take(sum, all, vec2(-1.0, 0.0) - p, dir, as, lob, clp, e); take(sum, all, vec2(1.0) - p, dir, as, lob, clp, k); take(sum, all, vec2(2.0, 1.0) - p, dir, as, lob, clp, l);
  take(sum, all, vec2(2.0, 0.0) - p, dir, as, lob, clp, h); take(sum, all, vec2(1.0, 0.0) - p, dir, as, lob, clp, g); take(sum, all, vec2(1.0, 2.0) - p, dir, as, lob, clp, n); take(sum, all, vec2(0.0, 2.0) - p, dir, as, lob, clp, m);
  // Never brighter or darker than the four around it: no rings.
  gl_FragColor = clamp(sum / all, min(min(f, g), min(j, k)), max(max(f, g), max(j, k))); gl_FragColor.rgb = clamp(gl_FragColor.rgb + (dice(gl_FragCoord.xy + 7.0) - 0.5) * 0.9 / 255.0 * gl_FragColor.a, 0.0, gl_FragColor.a);
}`, { map: { value: null } });
  /** Sharper again, as far as no pixel leaves what a screen can show. Then what must not be enlarged: the grain. */
  private readonly sharp = pass(`${HEAD} ${DICE} uniform float grain, seed;
void main() {
  end = textureSize(map, 0) - 1; ivec2 o = ivec2(gl_FragCoord.xy); vec4 b = at(o + ivec2(0, -1)), d = at(o + ivec2(-1, 0)), e = at(o), f = at(o + ivec2(1, 0)), h = at(o + ivec2(0, 1));
  vec3 low = min(min(b, d), min(f, h)).rgb, high = max(max(b, d), max(f, h)).rgb, down = min(low, e.rgb) / max(4.0 * high, 1e-5), up = (1.0 - max(high, e.rgb)) / min(4.0 * low - 4.0, -1e-5), k = max(-down, up);
  float lobe = clamp(max(k.r, max(k.g, k.b)), -0.1875, 0.0) * ${SHARP.toFixed(2)}; vec4 c = clamp((lobe * (b + d + f + h) + e) / (4.0 * lobe + 1.0), 0.0, 1.0);
  if (grain > 0.0 && c.a > 0.0) { vec3 x = c.rgb / c.a; c.rgb += (dice(gl_FragCoord.xy + seed) - 0.5) * grain * 0.35 * (1.0 - 0.5 * dot(x, vec3(0.333))) * c.a; }
  gl_FragColor = vec4(clamp(c.rgb + (dice(gl_FragCoord.xy) - 0.5) * 0.9 / 255.0 * c.a, 0.0, c.a), c.a);
}`, { map: { value: null }, grain: { value: 0 }, seed: { value: 0 } });
  get steps(): THREE.Material[] { return [this.wide, this.sharp]; }
  run(ctx: Ctx, from: THREE.Texture, into: THREE.WebGLRenderTarget, grain: number, seed: number): void {
    const t = ctx.step(into.width, into.height), w = this.wide.uniforms, s = this.sharp.uniforms;
    w.map!.value = from; ctx.pass(this.wide, t); ctx.done(from);
    s.map!.value = t.texture; s.grain!.value = grain; s.seed!.value = seed; ctx.pass(this.sharp, into); ctx.done(t.texture); w.map!.value = s.map!.value = null;
  }
  dispose(): void { this.wide.dispose(); this.sharp.dispose(); }
}
