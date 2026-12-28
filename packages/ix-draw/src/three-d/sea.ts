// Sea [3D]: the water of a scene that is cut open like an aquarium. No water stands in the scene. When its picture is drawn, two steps go over it and read
// its depth: the surface as it is seen from above, then everything below the line where the water meets the glass. So each thing gets the colour of the
// water that is really before it, whatever it is made of, and at the line the picture can be bent. The sources of the ideas: plans/artlux-interactive/water.md.
import * as THREE from 'three';
import { BENT, BREATH, WAVES, wavesOf, type Colour, type Value } from '@artlux/ix-contracts';
import type { Ctx, Maker } from '../api.ts';
import { num, tint } from '../core/copies.ts';
import { CODING, pass } from '../core/pass.ts';
import type { Sea } from './entity.ts';
import { FoamSheet, LACE, type Laid } from './foam.ts';
import { REAL_HEAD, REAL_TOP, REAL_UNDER, Ripples } from './sea-real.ts';

const between = (v: Value | undefined, or: number, min: number, max: number) => Math.min(max, Math.max(min, num(v, 0, or)));
const c3 = (v: Value | undefined, or: Colour) => { const c = tint(v, 0, or); return new THREE.Vector3(c.r, c.g, c.b); };
export const sea: Maker<Sea> = {
  use: 'artlux/sea-3d@1', make: () => ({ is: 'sea', level: 0, cut: 0, left: -1e5, right: 1e5, waves: [], height: 0, scale: 300, tick: 0, colour: new THREE.Vector3(), deep: new THREE.Vector3(), sky: new THREE.Vector3(), clear: 500, rich: 1, line: 8, bend: 1, rays: 0.5, net: 0.5, foam: 0.5, specks: 0.5, dark: 0, real: true, ripples: 0.5, drops: 0, time: 0, wind: 0 }), gives: s => s,
  update(_, s, i) {
    const height = between(i['Wave Height'], 30, 0, 1000), scale = between(i.Scale, 300, 10, 10000), time = num(i.Time, 0, 0), speed = between(i.Speed, 1, 0, 10);
    Object.assign(s, { level: num(i.Level, 0, 0), cut: num(i.Cut, 0, 0), left: num(i.Left, 0, -100000), right: num(i.Right, 0, 100000), height, scale, waves: wavesOf({ height, scale, time, speed, direction: num(i.Direction, 0, 0) }),
      // It comes back to 0 where the noise repeats: whole numbers of it have no seam, and the card stays exact after days.
      tick: ((time * speed * 0.05) % 256 + 256) % 256,
      colour: c3(i.Colour, { r: 0.21, g: 0.41, b: 0.4 }), deep: c3(i.Deep, { r: 0.05, g: 0.17, b: 0.2 }), sky: c3(i.Sky, { r: 0.8, g: 0.92, b: 0.97 }), clear: between(i.Clear, 500, 10, 100000), rich: between(i.Richness, 1, 0, 1), line: between(i['Line Width'], 8, 0, 200),
      bend: between(i.Bend, 1, 0, 4), rays: between(i.Rays, 0.5, 0, 1), net: between(i['Light Net'], 0.5, 0, 1), foam: between(i.Foam, 0.5, 0, 1), specks: between(i.Specks, 0.5, 0, 1), dark: between(i.Dark, 0, 0, 1), real: i.Look !== 'Drawn', ripples: between(i.Ripples, 0.5, 0, 1), drops: between(i.Drops, 0, 0, 1), time: time * speed, wind: num(i.Direction, 0, 0) * Math.PI / 180 });
  },
};

const ROWS = 320, COLUMNS = 640, FAR = 60000;
/** What both steps know. `tick` is 1 after 20 seconds. */
const HEAD = `${CODING}
uniform vec4 wave[${WAVES}], across[${WAVES}]; uniform float level, cut, left, right, tall, long_, tick, clear, rich, line, bend, rays, net, foam, specks, night; uniform vec3 colour, deepColour, sky, eye; uniform vec4 mist; uniform vec3 mistColour, ahead; uniform bool flatEye; uniform mat4 back, onto;
const float TURN = 6.28318531;
/** One wave with its bent crests: height, and how steep along x and z. The same sums as waveAt in ix-contracts. */
vec3 oneWave(int i, vec2 p) { vec4 w = wave[i], b = across[i]; float o = dot(b.xy, p) - b.z, s = sin(o), c = cos(o), a = dot(w.xy, p) - w.z + ${BENT.toFixed(3)} * s, g = 1.0 + ${BREATH.toFixed(3)} * c, h = w.w * cos(a) + b.w * cos(2.0 * a), d = -g * (w.w * sin(a) + 2.0 * b.w * sin(2.0 * a)); return vec3(g * h, d * w.xy + (d * ${BENT.toFixed(3)} * c - ${BREATH.toFixed(3)} * s * h) * b.xy); }
/** Height, and how steep along x and z. */
vec3 waveAt(vec2 p) { vec3 h = vec3(0.0); for (int i = 0; i < ${WAVES}; i++) h += (1.0 - smoothstep(1.5, 10.0, (cut - p.y) * length(wave[i].xy) / TURN)) * oneWave(i, p); return h * smoothstep(0.0, long_ * 0.4, p.x - left) * smoothstep(0.0, long_ * 0.4, right - p.x); }
float dice(vec2 p) { p = mod(p, 256.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float soft(vec2 p) { vec2 c = floor(p), f = p - c; f = f * f * (3.0 - 2.0 * f); return mix(mix(dice(c), dice(c + vec2(1.0, 0.0)), f.x), mix(dice(c + vec2(0.0, 1.0)), dice(c + 1.0), f.x), f.y); }
vec3 place(vec2 uv, float d) { vec4 q = back * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return q.xyz / q.w; }
/** The Fog of the scene, as things have it. */
vec3 hazy(vec3 c, vec3 way) { return mix(c, mistColour, mist.z * smoothstep(mist.x, mist.y, dot(way, ahead))); }
/** Pale like a drawing, or rich. */
vec3 pale(vec3 c, float much) { return mix(mix(vec3(1.0), c, much), c, rich); }
`;
/** Only where a pixel is drawn: a corner of the net has no size. */
const SEEN = `/** What one pixel covers of the calm water: across the look and along it. Counted, not measured from the net: at a crest the corners of the net jump, and it would get a feathered edge. */
vec2 footX = vec2(1.0), footY = vec2(1.0);
void foot(vec2 uv, vec3 way, float s, vec2 px) { vec3 a = place(uv, 0.5); float one = length(place(uv + vec2(0.0, px.y), 0.5) - a) * (flatEye ? 1.0 : s / max(length(a - eye), 1e-6)); vec2 l = length(way.xz) > 1e-4 ? normalize(way.xz) : vec2(0.0, -1.0); footX = vec2(-l.y, l.x) * one; footY = l * one / max(abs(way.y), 0.02); }
/** The same waves as one sees them, from any height: each goes out only where it is smaller than a pixel, and the last number says how rough the water is there instead. */
vec4 waveSeen(vec2 p) {
  vec4 h = vec4(0.0); vec2 x = footX, y = footY, o = p;
  // The open sea behind the land has its waves again.
  float shore = max(smoothstep(0.0, long_ * 0.4, p.x - left) * smoothstep(0.0, long_ * 0.4, right - p.x), smoothstep(3.0, 12.0, (cut - p.y) / long_));
  // From high up one sees hundreds of crests at once, and any order in them. There nobody sees which wave is which: so they are pushed about.
  float high = smoothstep(0.004, 0.018, sqrt(length(x) * length(y)) / long_), gust = 1.0;
  if (high > 0.0) { vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * p / long_; o = p + high * long_ * (vec2(soft(q * 0.31 + 13.0), soft(q * 0.31 + 131.0)) - 0.5) * 0.8; p += high * long_ * (vec2(soft(q * 0.37), soft(q * 0.37 + 77.0)) - 0.5) * 0.8; gust = mix(1.0, 0.45 + 1.1 * soft(q * 0.23 + 31.0), high); }
  for (int i = 0; i < ${WAVES}; i++) { vec2 k = wave[i].xy; float f = 1.0 - smoothstep(0.12, 0.5, (abs(dot(k, x)) + abs(dot(k, y))) / TURN), s = wave[i].w * length(k); h += vec4(f * oneWave(i, i % 2 == 0 ? p : o), (1.0 - f * f) * 0.5 * s * s); }
  return h * vec4(vec3(gust), gust * gust) * shore;
}
`;
const SUN = 'normalize(vec3(-0.35, 0.8, -0.5))';

/** The surface from above, laid over the finished scene: at each pixel it asks how far away the scene is there. */
const TOP_VERTEX = `uniform vec4 span; uniform vec2 reach; varying vec3 at;
${HEAD}
void main() {
  // The rows stand close at the cut and far apart at the horizon.
  float k = position.y, away = reach.x * (exp(k * log(1.0 + reach.y / reach.x)) - 1.0), x = mix(span.x - span.y * away, span.z + span.w * away, position.x);
  at = vec3(x, 0.0, cut - away);
  // A wave needs four corners of the net, or its crest gets teeth: the shorter ones are left out where the net is too wide for them. Exactly at the cut all are there.
  float gap = max((span.z - span.x + (span.w + span.y) * away) / ${COLUMNS}.0, (away + reach.x) * log(1.0 + reach.y / reach.x) / ${ROWS}.0), h = 0.0;
  for (int i = 0; i < ${WAVES}; i++) { float n = length(wave[i].xy) / TURN; h += oneWave(i, at.xz).x * (1.0 - smoothstep(1.5, 10.0, away * n)) * mix(1.0, 1.0 - smoothstep(0.12, 0.3, gap * n), smoothstep(0.0, 0.3, away * n)); }
  at.y = level + h * smoothstep(0.0, long_ * 0.4, x - left) * smoothstep(0.0, long_ * 0.4, right - x);
  gl_Position = onto * vec4(at, 1.0); 
  // Its own depth, never cut off at the far end: a crest hides the water behind it, from wherever one looks.
  gl_Position.z = flatEye ? clamp(gl_Position.z * 0.01, -0.999, 0.999) : gl_Position.w - 8.0;
}`;
const TOP = `varying vec3 at; uniform sampler2D map, deep; uniform vec2 px;
${HEAD}${SEEN}${LACE}
void main() {
  vec2 uv = gl_FragCoord.xy * px; vec3 from = flatEye ? place(uv, 0.0) : eye, way = at - from; float s = length(way); way /= s; foot(uv, way, s, px);
  // Below the line the glass is before it.
  if (from.z > cut && way.z < 0.0) { vec3 g = from + way * (cut - from.z) / way.z; if (g.y < level + waveAt(vec2(g.x, cut)).x) discard; }
  float d = texture2D(deep, uv).r, there = d >= 1.0 ? s + 1e6 : length(place(uv, d) - from), through = there - s; if (through < 0.0) discard;
  float away = length(at.xz - from.xz), far = smoothstep(1500.0, 7500.0, away); vec3 w = waveSeen(at.xz).xyz * (1.0 - 0.5 * far); vec2 p = at.xz / long_;
  // Small waves: only in the light, not in the shape. Those that are smaller than a pixel go out.
  float small = length(abs(footX) + abs(footY)) / long_; vec2 grade = vec2(0.0); float heap = 0.0, a = 1.0; mat2 r = mat2(0.8, 0.6, -0.6, 0.8); vec2 q = p * vec2(5.0, 7.0) + w.yz * 0.8;
  for (int i = 0; i < 3; i++) { float see = a * (1.0 - smoothstep(0.12, 0.45, small * 6.0 * exp2(float(i)))); vec2 o = q + vec2(tick * float(3 + i), -tick * float(2 + i)); float n = soft(o); grade += see * vec2(soft(o + vec2(0.35, 0.0)) - n, soft(o + vec2(0.0, 0.35)) - n) / 0.35; heap += see * (n - 0.5); q = r * q * 1.9; a *= 0.62; }
  grade *= mix(0.2, 0.09, smoothstep(0.5, 6.0, away / long_)); vec3 n = normalize(vec3(-w.y - grade.x, 1.0, -w.z - grade.y));
  float up = w.x / max(tall * 0.5, 1e-3), facing = clamp(dot(n, -way), 0.0, 1.0), mirror = 0.03 + 0.97 * pow(1.0 - facing, 4.0);
  // Light comes through the crests, the hollows are deep.
  vec3 body = mix(deepColour * 0.6 + colour * 0.4, colour, smoothstep(-0.9, 0.5, up + heap * 0.9)); body = mix(body, colour * 0.55 + vec3(0.42, 0.45, 0.42), smoothstep(0.35, 1.15, up + heap * 0.6) * 0.55);
  vec3 high = mix(sky, colour * 0.5 + sky * 0.42, 0.55); vec3 c = mix(body, mix(sky, high, clamp(reflect(way, n).y * 1.6, 0.0, 1.0)), mirror * mix(0.75, 0.55, far));
  // The sun on the small waves: more and finer towards the horizon.
  vec3 h = normalize(${SUN} - way); float shine = pow(clamp(dot(n, h), 0.0, 1.0), 90.0); c += vec3(1.0, 0.98, 0.92) * shine * 0.7;
  float glint = smoothstep(0.62, 0.8, soft(vec2(p.x * 9.0 + tick * 2.0, p.y * 34.0 - tick * 5.0)) * soft(vec2(p.x * 17.0 - tick * 3.0, p.y * 21.0)) * 1.75) * (1.0 - smoothstep(0.02, 0.09, small)); c += glint * 0.55 * smoothstep(100.0, 900.0, away);
  // Where single waves are too small to be seen, long stripes of light and shade are left.
  float row = log(away + 1.0) * 9.0, band = soft(vec2(at.x / (away * 0.16 + 60.0) + tick, row * 1.4 - tick)) * 0.6 + soft(vec2(at.x / (away * 0.06 + 30.0) - tick, row * 3.0)) * 0.4 - 0.5; c += band * 0.26 * smoothstep(1200.0, 5000.0, away);
  // Foam: thin lines on the crests, and a wet ring around what stands in the water.
  float web = abs(soft(p * vec2(6.0, 9.0) + vec2(tick * 2.0, heap)) - 0.5) + abs(soft(p * vec2(13.0, 17.0) - vec2(tick, 3.0)) - 0.5) * 0.5, lace = 1.0 - smoothstep(0.0, 0.1 + small, web);
  float white = lace * smoothstep(0.25, 0.95, up) * foam * (1.0 - far);
  float ring = exp(-through / (long_ * 0.045)), beat = 0.5 + 0.5 * sin(through / (long_ * 0.018) - tick * TURN * 8.0); if (d >= 1.0) ring = 0.0;
  white = max(white, clamp(smoothstep(0.62, 0.86, ring) + ring * beat * 0.55, 0.0, 1.0) * min(1.0, foam * 1.8)); c *= 1.0 - 0.28 * ring;
  vec2 laid = laidOn(at); if (laid.x > 0.004) white = max(white, froth(p, laid.x).x);
  c = mix(c, vec3(1.0), clamp(white, 0.0, 1.0) * 0.92);
  c = mix(c, sky, smoothstep(1500.0, 20000.0, away) * 0.85);
  c = pale(c, 0.42);
  // Near the eye one looks a little into it: what lies close under the surface still shows.
  float shows = exp(-through / (clear * 0.09)) * 0.55 * (1.0 - white); vec4 below = texture2D(map, uv);
  float o = 1.0 - smoothstep(12000.0, ${FAR - 6000}.0, away); gl_FragColor = vec4(mix(hazy(toLight(clamp(c, 0.0, 4.0)), way * s), below.rgb, shows * below.a) * o, o);
}`;

/** All that is seen through the glass, and the line itself. */
const UNDER = `varying vec2 vUv; uniform sampler2D map, above, inner, deep; uniform vec2 px;
${HEAD}
/** Light that the waves gather: thin bright lines that part and meet. Three rows of waves over each other are 0 along such lines. */
float web(vec2 p) {
  p += 0.55 * vec2(sin(p.y * 1.3 + tick * TURN * 2.0), cos(p.x * 1.1 - tick * TURN * 2.0)); p += 0.35 * vec2(sin(p.y * 2.7 - tick * TURN * 3.0), sin(p.x * 2.3 + tick * TURN * 3.0));
  float a = sin(p.x + 0.4 * p.y) + sin(dot(p, vec2(-0.55, 0.9)) + 1.7) + sin(dot(p, vec2(-0.5, -0.95)) + tick * TURN);
  float b = sin(1.7 * p.x - 0.5 * p.y + 2.0) + sin(dot(p, vec2(-0.6, 1.63)) - tick * TURN) + sin(dot(p, vec2(-1.1, -1.4)) + 0.6);
  return pow(1.0 - min(1.0, abs(a) * 0.55), 5.0) * 0.75 + pow(1.0 - min(1.0, abs(b) * 0.5), 5.0) * 0.55;
}
void main() {
  vec4 over = texture2D(above, vUv); gl_FragColor = over;
  vec3 a = place(vUv, 0.0), from = flatEye ? a : eye, way = normalize(place(vUv, 0.5) - from); bool glass = from.z > cut; if (glass && way.z > -1e-4) return;
  float t = glass ? (cut - from.z) / way.z : 0.0; vec3 g = from + way * t;
  if (glass && (g.x < left || g.x > right) && g.y > level - 1.0) return;
  vec3 w = waveAt(vec2(g.x, glass ? cut : g.z)); float slope = sqrt(1.0 + w.y * w.y), e = (level + w.x - g.y) / slope, unit = glass ? length(vec2(dFdy(g.y), dFdx(g.y))) : 1.0;
  // The line gets thicker and thinner along its way, as water that climbs on glass.
  float wide = line * (0.8 + 0.45 * soft(vec2(g.x / (line * 9.0 + 1.0) + tick * 2.0, 7.0)) + 0.35 * abs(w.y)); bool lined = glass && line > 0.0;
  #ifdef LINE
  if (e < (lined ? -wide * 1.6 : 0.0) - unit) return;
#else
  // A little more than is seen: the line bends the picture, and may look for it above itself.
  if (e < (glass ? -unit * 2.0 - long_ * 0.012 : 0.0)) return;
#endif
  float d = texture2D(deep, vUv).r, s = d >= 1.0 ? t + 1e6 : length(place(vUv, d) - from);
  // What stands before the glass, or in it, as the land does, stays as it is.
  float wet = smoothstep(0.0, 2.5, s - t); if (glass && wet <= 0.0) return;
  float inside = glass ? clamp(0.5 + e / unit, 0.0, 1.0) : step(0.0, e);
  vec3 c = over.rgb; float alpha = over.a;
#ifdef LINE
  if (!glass) { gl_FragColor = texture2D(inner, vUv); return; }
  if (inside > 0.0) {
    // The waves bend what is behind them, but only just under the line: farther down steel looks like steel. Close behind the glass there is less water to do it.
    float down = max(e, 0.0), near = exp(-down / (long_ * 0.06)), rest = mix(0.05, 1.0, near);
    vec2 shift = bend * smoothstep(0.0, long_ * 0.12, s - t) * vec2(w.y * long_ * 0.06 * near + rest * (soft(vec2(g.x / long_ * 9.0 + tick * 3.0, g.y / long_ * 14.0 - tick * 4.0)) - 0.5) * long_ * 0.012, rest * (soft(vec2(g.x / long_ * 11.0 - tick * 3.0, g.y / long_ * 9.0 + 9.0)) - 0.5) * long_ * 0.008);
    vec4 q = onto * vec4(g + vec3(shift, 0.0), 1.0); vec2 uv = clamp(q.xy / q.w * 0.5 + 0.5, 0.0, 1.0); float d2 = texture2D(deep, uv).r; if (d2 < 1.0 && length(place(uv, d2) - from) < t + 1.0) uv = vUv;
    vec4 x = texture2D(inner, uv); c = x.rgb; alpha = x.a;
  }
#endif
#ifndef LINE
  {
    float down = max(e, 0.0);
    vec3 at = place(vUv, d); float far = d >= 1.0 ? 1e6 : s - t; vec4 seen = over;
    vec3 hue = pale(colour, 0.16), dark = pale(deepColour, 0.13), lit = pale(colour * 0.45 + 0.6, 0.3), sun = normalize(vec3(0.42, 1.0, -0.12));
    // The light net, where the light of the sun comes down to; and less light the deeper it is.
    float under = max(level - at.y, 0.0), strong = mix(0.22, 1.0, rich);
    vec2 lay = (at.xz + sun.xz * under + vec2(0.2, 0.55) * under) / (long_ * 0.036); float size = length(fwidth(lay)), spots = d >= 1.0 ? 0.0 : web(lay) * (1.0 - smoothstep(0.5, 2.0, size)) * exp(-under / (clear * 1.6)) * smoothstep(0.0, long_ * 0.08, under);
    vec3 shine = mix(1.0, 0.45 + 0.55 * exp(-under / (clear * 1.2)), rich) * vec3(1.0 + spots * net * 2.6 * strong), glow = toLight(vec3(0.95, 1.0, 0.9)) * spots * net * 0.05 * strong, silver = vec3(0.0);
    // The surface from below. An eye above the water would never see it: then it is shown as from a little under the line, as an aquarium is.
    float low = max(level - from.y, long_ * 0.3), dive = glass ? smoothstep(0.3, 0.9, (level - from.y) / long_) : 1.0, run = mix(long_ * 1.6, max(t, 1.0), dive), there = 1e6;
    if (glass) { float rise = level + w.x - g.y; if (rise < low) there = run * rise / (low - rise); }
    else if (way.y > 0.0) there = (level - from.y) / way.y;
    bool roof = there < clear * 6.0; if (roof && far > there) {
      vec2 hit = glass ? vec2(g.x + way.x / -way.z * there, cut - there * 0.5) : (from + way * there).xz; vec3 v = waveAt(hit);
      // Its small waves are told apart evenly from the glass to the haze: in true perspective all but the first would be smaller than a pixel.
      vec2 p = vec2(hit.x / long_, log(1.0 + there / (long_ * 0.35)) * 1.1 + 0.25 * v.x / max(tall, 1e-3)); float fine = 1.0 - smoothstep(0.12, 0.5, unit * 16.0 * run * low / (pow(max(low - (level + w.x - g.y), low * 0.02), 2.0) * (there + long_ * 0.35))), rip = (soft(p * vec2(4.0, 4.0) + vec2(tick * 3.0, 0.0) + v.yz * 0.35) - 0.5) + fine * (soft(p * vec2(12.0, 9.0) - vec2(tick * 4.0, tick * 2.0)) - 0.5) * 0.7;
      float window = smoothstep(-0.12, 0.45, v.z * 0.7 + v.y * 0.4 + rip * 0.9), vein = 1.0 - smoothstep(0.0, 0.12, abs(rip + 0.03)), streak = max(smoothstep(0.2, 0.6, rip + v.y * 0.3), vein * 0.55 * fine) * exp(-there / (clear * 1.5));
      // For an eye in the water: light from the sky comes only through a round window of 97 degrees, outside it is a mirror.
      if (way.y > 0.0) { float k = dot(normalize(vec3(-v.y - rip * 0.3, 1.0, -v.z - rip * 0.2)), way); window = max(window * 0.4, 1.0 - smoothstep(0.92, 1.05, sqrt(max(1.0 - k * k, 0.0)) * 1.333)); }
      silver = toLight(clamp(mix(mix(hue, dark, 0.35), lit, window * 0.85) + streak * 0.35, 0.0, 1.0));
    } else roof = false;
    // Red goes first, then green: as much as this water has less of them.
    vec3 lack = 1.0 - colour / max(max(colour.r, max(colour.g, colour.b)), 1e-3);
    // What swims just behind the glass is not hidden by a surface that one could not see from here.
    vec3 thing = seen.rgb * shine + glow * seen.a; float f = far; if (d >= 1.0) under = 0.0;
    if (roof) { float hides = smoothstep(0.0, long_ * 0.12 + there * 1.2, f - there) * mix(smoothstep(long_ * 0.3, long_ * 0.9, f), 1.0, dive); thing = mix(thing, silver, hides); f = mix(min(f, clear * 6.0), there, hides); seen.a = max(seen.a, hides); under *= 1.0 - hides; }
    float dim = f / clear, veil = exp(-dim * (0.7 + 0.3 * dim));
    float middle = max(level - (g.y + way.y * min(far, clear) * 0.5), 0.0); vec3 water = mix(hue, dark, 1.0 - exp(-middle / (clear * 0.55)) * exp(-min(far, clear * 3.0) / (clear * 7.0)));
    water = mix(water, lit, 0.55 * exp(-down / (long_ * 0.26)));
    // Rays: on four sheets, one behind the other, and only before what is seen. They start where the waves gather the light, and go with them.
    float beam = 0.0;
    if (rays > 0.0) for (int i = 0; i < 4; i++) { float z = clear * (0.08 + 0.22 * float(i)); if (z > far) break; vec3 q = g + way * z; float k = max(level - q.y, 0.0), x = q.x + k * sun.x, y = q.z - k * 0.12; vec3 v = waveAt(vec2(x, y));
      float r = soft(vec2(x / long_ * 5.5 + tick * 2.0, float(i) * 17.0 + tick)) * 0.62 + soft(vec2(x / long_ * 15.0 - tick * 3.0, float(i) * 31.0 - tick * 2.0)) * 0.38; r = smoothstep(0.42, 0.82, r + 0.16 * v.x / max(tall * 0.5, 1e-3)); beam += r * exp(-k / (clear * 0.55)) * (1.0 - 0.16 * float(i)) * smoothstep(0.0, clear * 0.08, far - z); }
    water += lit * beam * rays * 0.34 * mix(0.35, 1.0, rich);
    c = thing * exp(-dim * (0.7 + 0.3 * dim + 1.1 * lack * mix(0.3, 1.0, rich))) + toLight(clamp(water, 0.0, 1.0)) * (1.0 - veil); alpha = 1.0 - veil + veil * seen.a;
    c *= exp(-night * 5.0 / clear * mix(middle, under, veil));
    // Dust that hangs in it, on three sheets. Each grain has a cell for itself.
    if (specks > 0.0 && glass) for (int i = 0; i < 3; i++) { float z = clear * (0.05 + 0.16 * float(i)); if (z > far) break; vec3 q = g + way * z; float cell = long_ * 0.11; vec2 p = q.xy / cell + vec2(tick * float(i + 1), -tick * float(2 - i) + 0.12 * sin(tick * TURN * 2.0 + float(i))) + float(i) * 37.0, k = floor(p), f = p - k - 0.5; vec2 o = vec2(dice(k + 3.0), dice(k + 71.0)) - 0.5;
      float big = mix(0.008, 0.02, dice(k + 11.0)), blur = max(big * 0.8, unit / cell), x = length(f - o * 0.8); c += toLight(lit) * (1.0 - smoothstep(big, big + blur, x)) * step(0.45, dice(k + 29.0)) * specks * 0.35 * min(1.0, big / blur * 1.6) * exp(-down / (clear * 1.4)) * mix(0.3, 1.0, rich); }
    gl_FragColor = vec4(c, alpha); return;
  }
#else
  if (lined) {
    // The water that climbs on the glass: a rod of water. It turns what is behind it upside down and presses it together; dark at its lower edge, bright at its upper one.
    float k = e / wide, body = smoothstep(-0.32 - unit / wide, -0.32 + unit / wide, k) * (1.0 - smoothstep(0.6, 1.05, k));
    c = mix(over.rgb, c, inside);
    if (body > 0.0) {
      float m = clamp((k + 0.32) / 1.25, 0.0, 1.0); vec4 q = onto * vec4(g + vec3(w.y * wide * 1.2 * bend, (m - 0.42) * wide * 5.0 * bend, 0.0), 1.0); vec2 uv = q.xy / q.w * 0.5 + 0.5;
      vec3 bent = mix(c, texture2D(above, uv).rgb, smoothstep(0.34, 0.5, m)); vec3 hue = pale(colour, 0.35), film = mix(bent, toLight(hue), 0.5);
      float gleam = soft(vec2(g.x / (line * 5.0) - tick * 4.0, 3.0)); film = mix(film, toLight(vec3(1.0)), mix(0.45, 1.0, gleam) * smoothstep(0.02, 0.14, m) * (1.0 - smoothstep(0.16, 0.26 + 0.24 * gleam, m)));
      film = mix(film, toLight(pale(deepColour, 0.5)), 0.62 * smoothstep(0.5, 0.72, m) * (1.0 - smoothstep(0.86, 1.0, m)));
      c = mix(c, film, body * 0.94); alpha = mix(alpha, 1.0, body);
    }
    // Small bubbles hang under it, and a few drops stay on the glass above.
    if (foam > 0.0) for (int i = 0; i < 2; i++) { float cell = line * (i == 0 ? 1.5 : 3.1), x = g.x / cell + (i == 0 ? 0.0 : 40.0), id = floor(x), r = dice(vec2(id, 5.0 + float(i))); vec2 f = vec2((x - id - 0.5) * cell, e - (i == 0 ? wide * (0.8 + 0.9 * dice(vec2(id, 9.0))) : -wide * (0.75 + 0.7 * r))); float big = line * (0.12 + 0.2 * dice(vec2(id, 13.0))) * step(1.0 - foam * (i == 0 ? 0.75 : 0.3), r), x2 = length(f) - big;
      if (big > unit * 0.5) { float on = 1.0 - smoothstep(-unit, unit, x2), rim = smoothstep(-big * 0.55, 0.0, x2), spot = 1.0 - smoothstep(big * 0.18, big * 0.42, length(f - big * vec2(-0.3, -0.35))); vec3 drop = mix(c * 1.12, i == 0 ? toLight(pale(vec3(0.8, 0.96, 1.0), 0.5)) : toLight(pale(deepColour, 0.5)), rim * (i == 0 ? 0.5 : 0.35)); c = mix(c, drop + spot * 0.6, on * 0.85); } }
  }
  gl_FragColor = vec4(mix(over.rgb, c, wet), mix(over.a, alpha, wet));
#endif
}`;

/** The light of the scene, as the water needs it: the sun, and the picture around. */
export interface Day { way: THREE.Vector3; sun: THREE.Color; around: THREE.Texture | null; /** Another sky, on the way to it. */ second: { around: THREE.Texture; turn: number; share: number } | null; turn: number; power: number; exposure: number; /** Its colour is as things show it: exposed already. */ haze: THREE.Fog | null; /** What an author has laid on the water. */ foam: readonly Laid[] }

export class SeaPass {
  private readonly both: Record<string, THREE.IUniform> = { wave: { value: Array.from({ length: WAVES }, () => new THREE.Vector4()) }, across: { value: Array.from({ length: WAVES }, () => new THREE.Vector4()) }, eye: { value: new THREE.Vector3() }, ahead: { value: new THREE.Vector3() }, mist: { value: new THREE.Vector4() }, mistColour: { value: new THREE.Color() }, flatEye: { value: false }, back: { value: new THREE.Matrix4() }, onto: { value: new THREE.Matrix4() }, deep: { value: null }, map: { value: null }, foamed: { value: null }, px: { value: new THREE.Vector2() },
    ...Object.fromEntries(['level', 'cut', 'left', 'right', 'tall', 'long_', 'tick', 'clear', 'rich', 'line', 'bend', 'rays', 'net', 'foam', 'specks', 'night'].map(k => [k, { value: 0 }])), colour: { value: new THREE.Vector3() }, deepColour: { value: new THREE.Vector3() }, sky: { value: new THREE.Vector3() } };
  private readonly span = { span: { value: new THREE.Vector4() }, reach: { value: new THREE.Vector2(400, FAR) } };
  private readonly light = { rip: { value: null }, around: { value: null }, around2: { value: null }, turn2: { value: 0 }, share2: { value: 0 }, sunWay: { value: new THREE.Vector3() }, sunLit: { value: new THREE.Vector3() }, hasAround: { value: false }, aroundTurn: { value: 0 }, aroundPower: { value: 1 }, aroundWide: { value: 1 }, rough: { value: 0 }, drops: { value: 0 }, wind: { value: new THREE.Vector2(1, 0) }, expo: { value: 1 } } as Record<string, THREE.IUniform>;
  private readonly ripples = new Ripples(); private readonly foam = new FoamSheet(HEAD, this.both); private readonly bare = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  /** The two steps in each look. Most patches want one of them: the other is not made. */
  private readonly looks = new Map<boolean, { top: THREE.ShaderMaterial; under: THREE.ShaderMaterial; line: THREE.ShaderMaterial; begun: boolean }>();
  private look(real: boolean) {
    let l = this.looks.get(real); if (l) return l;
    const own = real ? { ...this.both, ...this.light } : this.both, text = (x: string) => real ? x.replace('HEAD_HERE', () => HEAD + SEEN + REAL_HEAD() + LACE) : x;
    const under = () => ({ ...own, above: { value: null }, inner: { value: null } });
    this.looks.set(real, l = { begun: false, under: pass(text(real ? REAL_UNDER : UNDER), under()), line: pass(text(real ? REAL_UNDER : UNDER), under(), { defines: { LINE: 1 } }), top: pass(text(real ? REAL_TOP : TOP), { ...own, ...this.span }, { vertexShader: TOP_VERTEX, transparent: true, depthTest: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide }) });
    return l;
  }
  /** The picture that the surface is laid over, with a depth for the surface. One for each size, at most three. */
  private readonly sheets: THREE.WebGLRenderTarget[] = [];
  private sheet(w: number, h: number): THREE.WebGLRenderTarget {
    const k = this.sheets.findIndex(t => t.width === w && t.height === h), t = k < 0 ? new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: true }) : this.sheets.splice(k, 1)[0]!;
    this.sheets.unshift(t); while (this.sheets.length > 3) this.sheets.pop()!.dispose(); return t;
  }
  private readonly scene = new THREE.Scene(); private readonly eye = new THREE.Camera(); private readonly mesh: THREE.Mesh;
  constructor() {
    // From the farthest row to the nearest: so what is nearer is laid over what is behind it.
    const at: number[] = [], tri: number[] = [], n = COLUMNS + 1;
    for (let y = 0; y <= ROWS; y++) for (let x = 0; x <= COLUMNS; x++) at.push(x / COLUMNS, 1 - y / ROWS, 0);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLUMNS; x++) { const a = y * n + x; tri.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(tri);
    this.mesh = new THREE.Mesh(g); this.mesh.frustumCulled = false; this.scene.add(this.mesh); this.scene.matrixWorldAutoUpdate = false;
  }
  /** The driver makes the shaders beside us; the old picture stays meanwhile. */
  ready(ctx: Ctx, real: boolean): boolean {
    const r = ctx.renderer, l = this.look(real);
    if (!l.begun) { l.begun = true; const s = new THREE.Scene(), was = r.getRenderTarget(); s.add(new THREE.Mesh(this.mesh.geometry, l.top)); r.setRenderTarget(ctx.step(16, 16, { half: true })); try { r.compile(s, this.eye); } finally { r.setRenderTarget(was); } }
    return ctx.passes([l.under, l.line, ...real ? this.ripples.steps : []]) && this.foam.ready(r) && ((r.properties.get(l.top) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() ?? true);
  }
  run(ctx: Ctx, s: Sea, from: THREE.Texture, deep: THREE.Texture, camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, w: number, h: number, day: Day, smooth: (t: THREE.Texture) => THREE.Texture): THREE.Texture {
    const u = this.both, r = ctx.renderer, { top, under, line } = this.look(s.real);
    if (s.real) { const l = this.light, k = day.around ? (day.around.image as { width: number }).width : 1; for (const [n, v] of Object.entries({ rip: this.ripples.take(ctx, s.time, s.scale), around: day.around, around2: day.second?.around ?? day.around, turn2: day.second?.turn ?? 0, share2: day.second?.share ?? 0, hasAround: !!day.around, aroundTurn: day.turn, aroundPower: day.power, aroundWide: k, rough: s.ripples * 0.3, drops: s.drops, expo: day.exposure })) l[n]!.value = v; (l.sunWay!.value as THREE.Vector3).copy(day.way); (l.sunLit!.value as THREE.Vector3).set(day.sun.r, day.sun.g, day.sun.b); (l.wind!.value as THREE.Vector2).set(Math.cos(s.wind), Math.sin(s.wind)); }
    this.mesh.material = top;
    s.waves.forEach((x, i) => { (u.wave!.value as THREE.Vector4[])[i]!.set(x.kx, x.kz, x.phase, x.high); (u.across!.value as THREE.Vector4[])[i]!.set(x.bx, x.bz, x.slow, x.sharp); });
    for (const [k, v] of Object.entries({ level: s.level, cut: s.cut, left: s.left, right: s.right, tall: s.height, long_: s.scale, tick: s.tick, clear: s.clear, rich: s.rich, line: s.line, bend: s.bend, rays: s.rays, net: s.net, foam: s.foam, specks: s.specks, night: s.dark, colour: s.colour, deepColour: s.deep, sky: s.sky, map: from, deep, flatEye: (camera as THREE.OrthographicCamera).isOrthographicCamera === true })) u[k]!.value = v;
    (u.eye!.value as THREE.Vector3).setFromMatrixPosition(camera.matrixWorld); (u.px!.value as THREE.Vector2).set(1 / w, 1 / h);
    const mist = day.haze; (u.mist!.value as THREE.Vector4).set(mist?.near ?? 0, mist?.far ?? 1, mist ? 1 : 0, 0); if (mist) (u.mistColour!.value as THREE.Color).copy(mist.color); camera.getWorldDirection(u.ahead!.value as THREE.Vector3);
    // With the Shift of the camera: it is in this matrix.
    const onto = u.onto!.value as THREE.Matrix4; onto.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); (u.back!.value as THREE.Matrix4).copy(onto).invert();
    this.widen(s, camera);
    this.foam.wind.set(Math.cos(s.wind), Math.sin(s.wind)); this.bare.needsUpdate ||= !this.bare.version; u.foamed!.value = this.foam.run(r, day.foam, camera, w, h) ?? this.bare;
    const above = this.sheet(w, h), within = ctx.step(w, h, { half: true });
    ctx.copy(from, above);
    const was = r.getRenderTarget(), auto = r.autoClear; r.autoClear = false; r.setRenderTarget(above); try { r.clearDepth(); r.render(this.scene, this.eye); } finally { r.setRenderTarget(was); r.autoClear = auto; }
    under.uniforms.above!.value = line.uniforms.above!.value = above.texture; ctx.pass(under, within);
    // The edges are smoothed after the water has coloured them and before the line bends them: a bent stair is not found any more.
    const inner = smooth(within.texture); ctx.done(within.texture); const out = ctx.step(w, h, { half: true });
    line.uniforms.inner!.value = inner; ctx.pass(line, out); ctx.done(inner);
    this.light.around!.value = this.light.around2!.value = under.uniforms.above!.value = line.uniforms.above!.value = line.uniforms.inner!.value = u.map!.value = u.deep!.value = u.foamed!.value = null;
    return out.texture;
  }
  /** How far the surface goes to the left and right: as far as this camera sees it, at the cut and for each unit behind it. */
  private widen(s: Sea, camera: THREE.PerspectiveCamera | THREE.OrthographicCamera): void {
    const e = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), look = new THREE.Vector3(), to = this.span.span.value; camera.getWorldDirection(look);
    if (e.z > s.cut && look.z < -0.5) {
      const at = [Infinity, -Infinity], more = [Infinity, -Infinity];
      for (const x of [-1, 1]) for (const y of [-1, 1]) { const a = new THREE.Vector3(x, y, -1).unproject(camera), b = new THREE.Vector3(x, y, 0.9).unproject(camera).sub(a), k = b.x / Math.max(1e-6, -b.z), q = a.x + k * (a.z - s.cut); at[0] = Math.min(at[0]!, q); at[1] = Math.max(at[1]!, q); more[0] = Math.min(more[0]!, k); more[1] = Math.max(more[1]!, k); }
      const air = (at[1]! - at[0]!) * 0.03 + s.height; to.set(at[0]! - air, 0.02 - more[0]!, at[1]! + air, more[1]! + 0.02);
    } else { const side = 2500 + Math.abs(e.y - s.level) * 2; to.set(e.x - side, 1.5, e.x + side, 1.5); }
  }
  dispose(): void { for (const l of this.looks.values()) { l.under.dispose(); l.line.dispose(); l.top.dispose(); } this.ripples.dispose(); this.foam.dispose(); this.bare.dispose(); for (const t of this.sheets) t.dispose(); this.mesh.geometry.dispose(); }
}
