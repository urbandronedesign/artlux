// The form of the land for the card. It says, bit by bit nearly, what landAt of ix-contracts/src/land.ts says for the processor: change both, or neither.
// Not ours are the noise with its slopes and the smooth minimum (see the notice below) and `mix32`; the rest is our own code.
// The gully technique follows Clay John, Fewes and Rune Skovbo Johansen; no code of theirs is used. `mix32` is by Chris Wellons, public domain.
//
// THIRD-PARTY NOTICE. Gradient noise together with its slopes (`noise`), and the smooth minimum with which two dunes and two rivers meet, are written after
// Inigo Quilez, https://iquilezles.org/articles/gradientnoise/ and https://iquilezles.org/articles/smin/
// The MIT License. Copyright © 2017 Inigo Quilez
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the
// "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish,
// distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
// following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
// Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
// MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
// CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
// SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import { LAND_FRAMES as FRAMES, LAND_PARTS, LAND_ROUGH, LAND_SIZE } from '@artlux/ix-contracts';

const { gully: GULLY, gullies: GULLIES, rock: ROCK, rocks: ROCKS, waves: WAVES } = LAND_PARTS;
/** Needs: `ixM[FRAMES]` cells for each step of this picture, `ixKeep`, `ixLong`; `cellOf(i)` gives where the piece begins: whole cells, and the rest in parts of 2^24. */
export const FORM = `
uniform vec4 ixM[${FRAMES}]; uniform float ixKeep[${FRAMES}], ixLong[${FRAMES}], ixPitch, ixTall; uniform int ixKind, ixSalt;
uint mix32(uint h) { h = (h ^ (h >> 16)) * 0x7feb352du; h = (h ^ (h >> 15)) * 0x846ca68bu; return h ^ (h >> 16); }
uint hash(ivec2 c, int salt) { return mix32(((uint(c.x) * 1597334677u) ^ (uint(c.y) * 3812015801u)) + uint(salt)); }
float wave(float x) { x -= floor(x + 0.5); float t = 1.0 - abs(1.0 - 4.0 * abs(x)), q = t * t, y = t * (1.5707963 + q * (0.0707963 * q - 0.6415927)); return x < 0.0 ? -y : y; }
vec2 inCell(int i, vec2 p, out ivec2 c) { ivec4 k = cellOf(i); vec4 m = ixM[i]; vec2 q = vec2(k.zw) * 5.9604644775390625e-8 + vec2(dot(m.xy, p), dot(m.zw, p)), b = floor(q); c = k.xy + ivec2(b); return q - b; }
vec2 grad(uint h) { return vec2(float(h & 65535u), float(h >> 16)) / 32767.5 - 1.0; }
/** p in steps of the picture; the slope comes for one unit. */
vec3 noise(int i, vec2 p) {
  ivec2 c; vec2 f = inCell(i, p, c); int s = ixSalt + i * 1013; vec2 a = grad(hash(c, s)), b = grad(hash(c + ivec2(1, 0), s)), d = grad(hash(c + ivec2(0, 1), s)), e = grad(hash(c + 1, s));
  float va = dot(a, f), vb = dot(b, f - vec2(1.0, 0.0)), vc = dot(d, f - vec2(0.0, 1.0)), vd = dot(e, f - 1.0), w = va - vb - vc + vd; vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  vec2 g = a + u.x * (b - a) + u.y * (d - a) + u.x * u.y * (a - b - d + e) + du * (u.yx * w + vec2(vb, vc) - va); vec4 m = ixM[i];
  return 1.5 * vec3(va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * w, (m.xy * g.x + m.zw * g.y) / ixPitch);
}
vec2 gullies(int i, vec2 p, vec2 u) {
  ivec2 c; vec2 f = inCell(i, p, c); vec4 m = ixM[i]; vec2 e = vec2(dot(m.xy, u), dot(m.zw, u)) / length(m.xy), z = vec2(0.0); float sum = 0.0, deep = 0.0; int s = ixSalt + i * 1013;
  for (int q = -1; q <= 1; q++) for (int r = -1; r <= 1; r++) {
    uint h = hash(c + ivec2(r, q), s); vec2 d = f - vec2(float(r), float(q)) - 0.25 - vec2(float(h & 1023u), float((h >> 10) & 1023u)) / 2046.0; float t = max(0.0, 1.0 - dot(d, d) * 0.64), n = t * t, o = dot(d, e) * ${WAVES};
    z += n * vec2(wave(o + 0.25), wave(o)); sum += n; deep += n * float((h >> 20) & 1023u);
  }
  z /= sum; return z * (0.25 + deep / sum * 1.5 / 1023.0) / (length(z) + 0.3);
}
float near0(float x, float e) { return sqrt(x * x + e); }
struct Bent { vec2 p; mat2 j; };
vec3 layer(int i, Bent b) { vec3 n = noise(i, b.p); return vec3(n.x, n.yz * b.j); }
vec3 crest(vec3 n, float e) { float r = near0(n.x, e); return vec3(1.0 - 2.0 * r, -2.0 * n.x / r * n.yz); }
vec3 soft0(vec3 t, float e) { float d = near0(t.x, e); return vec3((t.x + d) * 0.5, t.yz * (1.0 + t.x / d) * 0.5); }
vec3 dune(int i, Bent b, vec3 o, vec3 size, float much, float by) {
  ivec2 c; float t = fract(inCell(i, b.p, c).x + by * o.x); vec2 v = ixM[i].xy / ixPitch * b.j + by * o.yz; const float C = 0.7; float up = t / C, dn = (1.0 - t) / (1.0 - C);
  float y0 = up * up * (1.9 - 0.9 * up), y1 = dn * (1.0 - 0.7 * dn * (1.0 - dn)), k = 0.03 + 34.0 * length(ixM[i].xy), e = clamp(0.5 + 0.5 * (y1 - y0) / k, 0.0, 1.0), y = mix(y1, y0, e) - k * e * (1.0 - e), g = up * (3.8 - 2.7 * up) / C * e - (1.0 - 0.7 * (2.0 * dn - 3.0 * dn * dn)) / (1.0 - C) * (1.0 - e), q = 0.55 + 0.75 * size.x, l = near0(q, 0.02), m = (q + l) * 0.5 * much, md = 0.375 * (1.0 + q / l) * much;
  return vec3(y * m, g * m * v + y * md * size.yz);
}
/** What stone does with a height: layers of hard and soft, and where it is steep it is broken. */
vec3 stand(vec3 t, float place, float above, float rock) {
  if (ixKind == 4) {
    float x0 = max(0.0, t.x / ixTall), q = x0 * 1.6 + 0.17, v = x0 * 6.5 + 0.55 * wave(q), along = 6.5 + 0.55 * 1.6 * 6.2831853 * wave(q + 0.25), c = floor(v), f = v - c; uint r = mix32(uint(int(c) + ixSalt)); float least = 5.0 * ixPitch * along / ixTall * length(t.yz), wide = max(0.16 + 0.34 * float((r >> 8) & 255u) / 255.0, min(1.0, least)), a = min(0.08 + 0.4 * float((r >> 16) & 255u) / 255.0, 1.0 - wide), hard = 0.3 + 0.66 * float(r & 255u) / 255.0;
    float there = hard * (1.0 - smoothstep(0.5, 1.0, least)) * smoothstep(-0.55, 0.1, place + (float(r >> 24) / 255.0 - 0.5) * 0.9) * smoothstep(0.0, 0.04, x0), x = clamp((f - a) / wide, 0.0, 1.0); t = vec3(t.x + (c + x * x * (3.0 - 2.0 * x) - v) * there / along * ixTall, t.yz * (1.0 + there * (6.0 * x * (1.0 - x) / wide - 1.0)));
  }
  float broken = ${LAND_ROUGH} * (0.3 + 0.7 * above) * (0.12 + 0.88 * smoothstep(0.25, 0.95, length(t.yz))); return vec3(t.x + rock * broken, t.yz);
}
/** \`before\`: how high it was without rain. x: how high it is. yzw: how wet, the edge of a gully (−1 to 1), how steep without the finest. */
vec4 landAt(vec2 p, out float before) {
  float bend = ${LAND_SIZE}.0 * (ixKind == 4 ? 0.3 : 0.16); vec3 a = noise(0, p) * bend, b = noise(1, p) * bend, t = vec3(0.0); vec2 way = vec2(0.0); Bent B = Bent(p + vec2(a.x, b.x) / ixPitch, mat2(1.0 + a.y, b.y, a.z, 1.0 + b.z)); float place = 0.0;
  #define L(i) layer(i, B)
  if (ixKind == 0) {
    t = vec3(0.42, 0.0, 0.0) + L(2) * 0.42 + L(3) * 0.2 + L(4) * 0.085 * ixKeep[4] + L(5) * 0.03 * ixKeep[5]; t = soft0(t, 0.004); t = vec3(t.x * (0.45 + 0.55 * t.x), t.yz * (0.45 + 1.1 * t.x)); way = t.yz;
  } else if (ixKind == 1) {
    vec3 n = L(2), o = L(3); t = vec3(0.37, 0.0, 0.0) + n * 0.6 + o * 0.24 + L(4) * 0.07 * ixKeep[4] + L(5) * 0.02 * ixKeep[5]; way = t.yz; t += crest(n, 0.02) * 0.19 + crest(o, 0.02) * 0.13; way *= 0.5 + 0.5 * t.x / near0(t.x, 0.006); t = soft0(t, 0.006);
  } else if (ixKind == 2) { vec3 n = L(2), o = L(4), q = L(6); t = dune(3, B, o, n, 0.82 * ixKeep[3], 1.15) + dune(5, B, q, q, 0.12 * ixKeep[5], 2.6) + 0.1 * n;
  } else if (ixKind == 3) {
    vec3 n = L(3); t = vec3(-0.16, 0.0, 0.0) + L(2) * 0.72 + n * 0.34 + L(5) * 0.05 * ixKeep[5] + L(6) * 0.018 * ixKeep[6]; vec3 o = L(4); t += o * 0.12 * ixKeep[4]; way = t.yz; t += crest(n, 0.01) * 0.09; n = o;
    float flat_ = smoothstep(-0.1, 0.3, n.x), r = near0(t.x, 1.5e-4), up = 0.035 * (1.0 - flat_); t = vec3(t.x + up * t.x / r, t.yz * (1.0 + up * 1.5e-4 / (r * r * r))); float d = near0(t.x, 1e-6), w = 0.0003 + 0.045 * flat_; r = d * (d + 2.0 * w) / ((d + w) * (d + w)); t = vec3(t.x * d / (d + w), t.yz * r); way *= r;
  } else {
    vec3 n = L(2); float r = near0(n.x, 0.0006); vec3 x = vec3(r, n.x / r * n.yz); n = L(3); r = near0(n.x, 0.0006); vec3 y = vec3(r * 0.62 + 0.05, n.x / r * 0.62 * n.yz);
    float e = clamp(0.5 + 0.5 * (y.x - x.x) / 0.09, 0.0, 1.0); vec3 c = mix(y, x, e); c.x -= 0.09 * e * (1.0 - e); float v = c.x + 0.13; t = vec3(c.x / v * 1.22 - 0.06, 0.13 / (v * v) * 1.22 * c.yz); way = t.yz * smoothstep(0.0, 0.14, c.x) * (1.0 - 3.2 * e * (1.0 - e)); n = L(4); place = n.x; n = n * 0.05 * ixKeep[4] + L(5) * 0.02 * ixKeep[5]; t += n; way += n.yz;
  }
  t *= ixTall; way *= ixTall; vec3 dry_ = t;
  float wet = 0.0, edge = 0.0, all = 0.0, weight = 1.0, dry = ixKind == 2 ? 0.0 : ixKind == 0 ? 0.75 : ixKind == 4 ? 1.5 : 1.0, above = smoothstep(-0.004 * ixTall, 0.075 * ixTall, t.x), sharp = ixKind == 0 ? -0.5 : 0.55, much = ixKind == 1 ? 0.31 : 0.22, steepness = length(t.yz);
  if (dry > 0.0) for (int k = 0; k < ${GULLIES}; k++) {
    int i = ${GULLY} + k; float there = ixKeep[i]; if (there <= 0.0) break;
    float l = length(way) + 1e-9, A = dry * there * above * much * ixLong[i] * l * l / ((l + 0.19) * sqrt(1.0 + l * l * 1.6)); vec2 u = vec2(-way.y, way.x) / l, z = gullies(i, p, u);
    float c = z.x, r = sqrt(max(0.0, sharp > 0.0 ? (1.0 - c) * 0.5 : (1.0 + c) * 0.5) + 0.015 + 49.0 * ixPitch * ixPitch / (ixLong[i] * ixLong[i])), v = sharp > 0.0 ? 1.27 - 2.0 * r : 2.0 * r - 1.27, o = abs(sharp), dq = -z.y * 6.2831853 / ixLong[i];
    t += vec3(A * mix(c, v, o), A * (1.0 + (0.5 / r - 1.0) * o) * dq * u); way += A * dq * u; float m = weight * there; edge += c * m; all += m; wet += max(0.0, -c - 0.2) * m * min(1.0, l * 3.0); weight *= 0.72; much *= 0.9; if (k < 5) steepness = length(t.yz);
  }
  if (all > 0.0) { edge /= all; wet = min(1.0, wet / all * 1.6); }
  float rock = 0.0; if (ixKind != 2) for (int k = 0; k < ${ROCKS}; k++) { int i = ${ROCK} + k; if (ixKeep[i] <= 0.0) break; rock += (0.3 - 1.5 * near0(noise(i, p).x, 0.002 + 9.0 * ixPitch * ixPitch / (ixLong[i] * ixLong[i]))) * ixKeep[i] * 0.26 * ixLong[i]; }
  before = stand(dry_, place, above, rock).x; t = stand(t, place, above, rock); if (ixKind == 4) steepness = length(t.yz);
  return vec4(t.x, wet, edge, steepness);
}
`;
