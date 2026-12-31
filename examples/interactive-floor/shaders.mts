// The two shaders of the example. A Shader node draws its picture pixel by pixel: `uv` goes from 0 to 1, x to the right and y up; a `uniform` is an input of the node.

/** The floor: deep water with light that moves on its bed, koi under the surface, and rings where somebody walks. */
export const FLOOR_WATER = `// Water with depth, seen from above. Marks: where somebody walked (white on black). Fish: the koi alone, they swim under the surface.
uniform sampler2D Marks;
uniform sampler2D Fish;

float grain(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(grain(i), grain(i + vec2(1.0, 0.0)), f.x), mix(grain(i + vec2(0.0, 1.0)), grain(i + vec2(1.0, 1.0)), f.x), f.y); }
float clouds(vec2 p) { return 0.6 * soft(p) + 0.3 * soft(p * 2.1) + 0.1 * soft(p * 4.3); }
// The net of light that the waves throw on the bed.
float net(vec2 p, float t) {
  vec2 i = p; float c = 1.0, k = 0.0052;
  for (int n = 1; n < 5; n++) {
    float s = t * (1.0 - 3.5 / float(n + 1));
    i = p + vec2(cos(s - i.x) + sin(s + i.y), sin(s - i.y) + cos(s + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + s) / k), p.y / (cos(i.y + s) / k)));
  }
  c = 1.17 - pow(c / 4.0, 1.4);
  return pow(abs(c), 8.0);
}
float mark(vec2 at) { return max(0.0, texture(Marks, at).r - 0.07); }

void main() {
  vec2 px = 1.0 / resolution;
  float wide = resolution.x / resolution.y;
  // The waves of those who walk: the slope of the marks bends what lies below.
  float h = mark(uv);
  vec2 slope = vec2(mark(uv + vec2(7.0, 0.0) * px) - mark(uv - vec2(7.0, 0.0) * px), mark(uv + vec2(0.0, 7.0) * px) - mark(uv - vec2(0.0, 7.0) * px));
  // And a slow swell of its own.
  vec2 p = vec2(uv.x * wide, uv.y);
  vec2 swell = vec2(soft(p * 3.0 + time * 0.11) - 0.5, soft(p * 3.0 - time * 0.09 + 7.0) - 0.5);
  vec2 bend = slope * 0.09 + swell * 0.018;
  vec2 q = p + bend;

  // Depth: a dark middle, shallows with sand near the banks.
  float edge = length((uv - 0.5) * vec2(1.0, 1.15)) * 1.55 + (clouds(p * 2.2 + 4.0) - 0.5) * 0.55;
  float shallow = smoothstep(0.45, 1.1, edge);
  vec3 bed = mix(vec3(0.004, 0.055, 0.092), vec3(0.015, 0.17, 0.19), smoothstep(0.1, 0.75, edge));
  bed = mix(bed, vec3(0.16, 0.25, 0.2), shallow * 0.7);
  // Stones and plants far down, only dim.
  bed *= 0.78 + 0.45 * clouds(q * 5.0);
  bed += vec3(0.02, 0.07, 0.03) * smoothstep(0.55, 0.8, clouds(q * 2.6 + 9.0));
  float light = net(mod(q * 5.2, 6.2831) - 250.0, time * 0.32 + 23.0);
  vec3 colour = bed + vec3(0.16, 0.46, 0.45) * light * (0.3 + 0.55 * shallow);

  // The koi: their shadow on the bed, then themselves, a little bent and dimmed by the water above them.
  float shadow = texture(Fish, uv + bend * 0.4 + vec2(-0.014, 0.03)).a;
  colour *= 1.0 - 0.5 * shadow;
  vec4 koi = texture(Fish, uv + bend * 0.45);
  colour = mix(colour, mix(koi.rgb, vec3(0.03, 0.22, 0.27), 0.3), koi.a * 0.92);

  // The light on the surface: where one walks it shines, and the slopes glint.
  float glint = pow(max(0.0, dot(normalize(vec3(-slope * 6.0, 1.0)), normalize(vec3(-0.5, 0.65, 0.6)))), 24.0) * smoothstep(0.02, 0.2, length(slope));
  colour += vec3(0.3, 0.75, 0.82) * pow(h, 0.85) * 0.72 + vec3(0.8, 0.95, 1.0) * glint * 0.55;
  colour += vec3(0.05, 0.11, 0.13) * pow(max(0.0, soft(p * 2.0 + vec2(time * 0.07, -time * 0.05))), 4.0);
  colour *= 1.0 - 0.45 * pow(length((uv - 0.5) * vec2(1.0, 1.1)), 3.0);
  fragColour = vec4(colour * 1.14, 1.0);
}
`;

/** The wall: a view across the pond. Five pictures in one program: 0 quiet, 1 lilies, 2 moon, 3 fireflies, 4 all of them. */
export const WALL_PICTURES = `// A view across the pond. 0: a quiet evening. 1: water lilies. 2: the moon. 3: fireflies in the reeds. 4: all of them.
// From and To say which pictures, Amount how far the change is. Touch: where a hand is (white on black), it makes waves.
uniform float From; // 0, 0 to 4
uniform float To; // 0, 0 to 4
uniform float Amount; // 1, 0 to 1
uniform sampler2D Touch;

const float HORIZON = 0.44;
float grain(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(grain(i), grain(i + vec2(1.0, 0.0)), f.x), mix(grain(i + vec2(0.0, 1.0)), grain(i + vec2(1.0, 1.0)), f.x), f.y); }
float clouds(vec2 p) { return 0.55 * soft(p) + 0.3 * soft(p * 2.0 + 3.1) + 0.15 * soft(p * 4.0 + 9.2); }

vec3 sky(int k, vec2 p, float wide) {
  float up = clamp((p.y - HORIZON) / (1.0 - HORIZON), 0.0, 1.0);
  vec3 low = vec3(0.16, 0.34, 0.42), high = vec3(0.02, 0.06, 0.16);
  if (k == 1) { low = vec3(1.0, 0.62, 0.52); high = vec3(0.19, 0.16, 0.4); }
  if (k == 2) { low = vec3(0.12, 0.23, 0.45); high = vec3(0.008, 0.015, 0.07); }
  if (k == 3) { low = vec3(0.1, 0.36, 0.27); high = vec3(0.01, 0.075, 0.08); }
  if (k == 4) { low = vec3(0.5, 0.22, 0.46); high = vec3(0.015, 0.02, 0.11); }
  vec3 c = mix(low, high, pow(up, 0.65));
  vec2 at = vec2(p.x * wide, p.y);
  // Long thin clouds that travel slowly.
  float veil = smoothstep(0.5, 0.85, clouds(vec2(at.x * 1.2 + time * 0.012, p.y * 9.0)));
  c += veil * mix(low, vec3(1.0), 0.15) * (k == 1 ? 0.22 : 0.13) * (1.0 - up);
  // Stars, few and large.
  if (k != 1) {
    vec2 cell = floor(at * 11.0), in_ = fract(at * 11.0) - 0.5;
    vec2 off = vec2(grain(cell), grain(cell + 5.0)) - 0.5;
    float d = length(in_ - off * 0.6);
    float on = step(0.82, grain(cell + 11.0));
    c += vec3(0.85, 0.9, 1.0) * on * smoothstep(0.09, 0.0, d) * (0.45 + 0.55 * sin(time * 0.7 + grain(cell) * 30.0) * 0.5 + 0.25) * smoothstep(0.1, 0.5, up) * (k == 0 ? 0.6 : 1.0);
  }
  if (k == 1) { float d = length(at - vec2(0.3 * wide, HORIZON + 0.07)); c += vec3(1.0, 0.72, 0.45) * (smoothstep(0.12, 0.11, d) * 0.9 + 0.55 * exp(-d * 5.0)); }
  if (k == 2 || k == 4) {
    vec2 m = vec2((k == 2 ? 0.64 : 0.78) * wide, k == 2 ? 0.73 : 0.8);
    float r = k == 2 ? 0.17 : 0.11, d = length(at - m);
    vec3 face = vec3(1.0, 0.87, 0.55) * (0.82 + 0.22 * clouds(at * 17.0)) ;
    c = mix(c, face, smoothstep(r, r - 0.006, d));
    c += vec3(1.0, 0.74, 0.34) * 0.34 * exp(-max(0.0, d - r) * 9.0) * step(r - 0.003, d);
  }
  if (k == 4) {
    // Ribbons of light.
    for (int i = 0; i < 3; i++) {
      float y = 0.66 + 0.085 * float(i) + 0.05 * sin(at.x * 2.4 + time * 0.25 + float(i) * 2.0) + 0.03 * sin(at.x * 5.0 - time * 0.18);
      float d = p.y - y;
      vec3 tint = i == 0 ? vec3(1.0, 0.42, 0.62) : i == 1 ? vec3(1.0, 0.76, 0.32) : vec3(0.3, 0.95, 0.7);
      c += tint * exp(-d * d * (d > 0.0 ? 700.0 : 3500.0)) * 0.34 * (0.5 + 0.5 * clouds(vec2(at.x * 3.0 - time * 0.06, float(i))));
    }
  }
  return c;
}

// Everything above the water, so that the water can mirror it.
vec3 above(int k, vec2 p, float wide) {
  vec3 c = sky(k, p, wide);
  float x = p.x * wide;
  float far = HORIZON + 0.035 + 0.11 * clouds(vec2(x * 1.6 + float(k), 1.0));
  // The colour of the air at the far shore: taken at one side, or a low sun would shine through the hills.
  vec3 haze = sky(k, vec2(0.97, HORIZON + 0.012), wide);
  c = mix(c, haze * 0.42, smoothstep(far + 0.004, far - 0.004, p.y));
  float near = HORIZON + 0.005 + 0.09 * clouds(vec2(x * 3.1 + 7.0 + float(k), 4.0)) * smoothstep(0.1, 0.8, abs(p.x - 0.5) * 2.0);
  c = mix(c, haze * 0.17, smoothstep(near + 0.003, near - 0.003, p.y));
  return c;
}

// Reeds at both banks, moved by a little wind.
float reeds(vec2 p, float wide) {
  float cover = 0.0, x = p.x * wide;
  for (int i = 0; i < 18; i++) {
    float f = float(i), side = i < 9 ? 0.0 : 1.0;
    float base = side < 0.5 ? (0.015 + 0.03 * f + 0.02 * grain(vec2(f, 1.0))) * wide : (0.985 - 0.03 * (f - 9.0) - 0.02 * grain(vec2(f, 1.0))) * wide;
    float tall = 0.45 + 0.34 * grain(vec2(f, 2.0)) - 0.035 * mod(f, 9.0), foot = -0.06 + 0.04 * grain(vec2(f, 3.0));
    float up = (p.y - foot) / tall;
    if (up < 0.0 || up > 1.0) continue;
    float lean = (grain(vec2(f, 4.0)) - 0.5) * 0.16 + 0.018 * sin(time * 0.6 + f);
    float d = abs(x - base - lean * up * up);
    cover = max(cover, smoothstep(0.0075 * (1.0 - up) + 0.0018, 0.0, d - 0.001));
    if (mod(f, 3.0) == 0.0) cover = max(cover, smoothstep(0.004, 0.0, length(vec2((x - base - lean * 0.64) * 1.0, max(0.0, abs(p.y - foot - tall * 0.78) - 0.045))) - 0.014));
  }
  return cover;
}

// One leaf of a water lily with its flower, seen flat from the bank. at: its middle; s: how large.
vec3 lily(vec3 c, vec2 p, float wide, vec2 at, float s, float flower) {
  vec2 d = vec2(p.x * wide - at.x * wide, p.y - at.y - 0.004 * sin(time * 0.8 + at.x * 20.0)) / s;
  vec2 pad = vec2(d.x, d.y * 2.7);
  float r = length(pad), a = atan(pad.y, pad.x);
  float notch = smoothstep(0.1, 0.16, abs(a + 1.9) + (1.0 - r) * 0.12);
  float leaf = smoothstep(1.0, 0.98, r) * notch;
  c *= 1.0 - 0.45 * smoothstep(1.25, 0.85, length(vec2(d.x, (d.y + 0.07) * 2.7)));
  vec3 green = mix(vec3(0.03, 0.2, 0.15), vec3(0.16, 0.44, 0.24), clamp(0.55 + d.y * 1.6 - d.x * 0.2, 0.0, 1.0));
  green += vec3(0.08, 0.14, 0.05) * pow(max(0.0, cos(a * 11.0)), 18.0) * r;
  green += vec3(0.2, 0.3, 0.2) * smoothstep(0.9, 0.99, r) * step(0.0, pad.y);
  c = mix(c, green, leaf);
  if (flower < 0.5) return c;
  // Three rows of petals, the inner ones smaller and brighter, standing up from the leaf.
  for (int row = 0; row < 3; row++) {
    float n = 9.0 - float(row) * 2.0, len = 0.76 - float(row) * 0.17;
    for (int i = 0; i < 9; i++) {
      if (float(i) >= n) break;
      float turn = (float(i) + 0.5 * float(row)) / n * 6.2831;
      vec2 dir = vec2(cos(turn), sin(turn) * 0.46 + 0.22 + 0.17 * float(row));
      float l = length(dir); dir /= l; l *= len;
      vec2 rel = d - vec2(0.0, 0.1 + 0.075 * float(row));
      float along = dot(rel, dir) / l, across = dot(rel, vec2(-dir.y, dir.x));
      if (along < 0.0 || along > 1.0) continue;
      float half_ = 0.14 * sin(3.14159 * pow(along, 0.8)) * (1.0 - 0.15 * float(row));
      float in_ = smoothstep(half_, half_ - 0.018, abs(across));
      vec3 petal = mix(vec3(0.93, 0.25, 0.53), vec3(1.0, 0.86, 0.9), along * 0.75 + 0.14 * float(row));
      petal *= 0.82 + 0.25 * smoothstep(half_, 0.0, abs(across));
      c = mix(c, petal, in_);
    }
  }
  float heart = length((d - vec2(0.0, 0.29)) * vec2(1.0, 1.6));
  c = mix(c, vec3(1.0, 0.78, 0.2), smoothstep(0.12, 0.09, heart));
  return c;
}

vec3 flies(vec3 c, vec2 p, float wide, float much) {
  for (int i = 0; i < 16; i++) {
    float f = float(i);
    vec2 at = vec2(grain(vec2(f, 7.0)) * wide, 0.2 + 0.58 * grain(vec2(f, 8.0)));
    at += 0.07 * vec2(sin(time * (0.17 + 0.02 * f) + f), cos(time * (0.23 + 0.013 * f) + f * 2.0));
    float d = length(vec2(p.x * wide, p.y) - at), beat = 0.6 + 0.4 * sin(time * 1.3 + f * 2.3);
    float big = 0.6 + 0.7 * grain(vec2(f, 9.0));
    c += (vec3(1.0, 0.96, 0.55) * smoothstep(0.011 * big, 0.005 * big, d) + vec3(0.62, 0.95, 0.3) * 0.5 * exp(-d * 42.0 / big)) * beat * much;
  }
  return c;
}

vec3 picture(int k, vec2 p, vec2 bend, float wide) {
  vec3 c;
  if (p.y > HORIZON) c = above(k, p, wide);
  else {
    // The water: what is above, upside down and broken by small waves that get larger towards us.
    float near = (HORIZON - p.y) / HORIZON, x = p.x * wide;
    float wave = sin(p.y * 190.0 / (0.35 + near) + time * 1.1 + 4.0 * soft(vec2(x * 3.0, p.y * 14.0 - time * 0.2))) * 0.5 + soft(vec2(x * 5.0 + time * 0.08, p.y * 40.0)) - 0.5;
    vec2 m = vec2(p.x + wave * 0.008 * (0.3 + near) + bend.x, 2.0 * HORIZON - p.y + wave * 0.035 * near + bend.y);
    c = above(k, m, wide) * mix(0.82, 0.38, near) + vec3(0.0, 0.025, 0.05) * near;
    c += sky(k, vec2(p.x, HORIZON + 0.02), wide) * smoothstep(0.55, 0.95, soft(vec2(x * 2.2 - time * 0.06, p.y * 60.0))) * 0.22 * (1.0 - near * 0.6);
    // The road of the moon on the water.
    if (k == 2 || k == 4) {
      float road = exp(-pow((p.x - (k == 2 ? 0.64 : 0.78)) * wide / (0.05 + 0.22 * near), 2.0));
      c += vec3(1.0, 0.78, 0.4) * road * smoothstep(0.1, 0.75, wave + soft(vec2(x * 9.0, p.y * 90.0 + time * 0.5)) - 0.2) * 0.75;
    }
  }
  vec2 q = p + bend;
  if (k == 0) {
    c += vec3(0.1, 0.2, 0.24) * smoothstep(0.14, 0.0, abs(p.y - HORIZON)) * (0.3 + 0.7 * clouds(vec2(p.x * wide * 2.0 - time * 0.03, p.y * 8.0)));
    c = lily(c, q, wide, vec2(0.16, 0.13), 0.14, 0.0); c = lily(c, q, wide, vec2(0.84, 0.2), 0.11, 0.0);
  }
  if (k == 1) {
    c = lily(c, q, wide, vec2(0.79, 0.34), 0.13, 1.0);
    c = lily(c, q, wide, vec2(0.58, 0.29), 0.1, 0.0);
    c = lily(c, q, wide, vec2(0.11, 0.3), 0.1, 0.0);
    c = lily(c, q, wide, vec2(0.25, 0.17), 0.24, 1.0);
    c = lily(c, q, wide, vec2(0.93, 0.08), 0.2, 0.0);
    c = lily(c, q, wide, vec2(0.62, 0.11), 0.21, 1.0);
  }
  if (k == 2) { c = lily(c, q, wide, vec2(0.14, 0.14), 0.17, 0.0); c = lily(c, q, wide, vec2(0.27, 0.07), 0.12, 0.0); }
  if (k == 3) {
    c = mix(c, vec3(0.005, 0.03, 0.025), reeds(p, wide));
    c = lily(c, q, wide, vec2(0.45, 0.13), 0.15, 0.0); c = lily(c, q, wide, vec2(0.61, 0.24), 0.09, 0.0);
    c = flies(c, p, wide, 1.0);
  }
  if (k == 4) {
    c = mix(c, vec3(0.012, 0.008, 0.035), reeds(p, wide) * 0.95);
    // The flowers in front of the reeds, and where the second picture has them, so that they do not double while one becomes the other.
    c = lily(c, q, wide, vec2(0.79, 0.34), 0.13, 1.0); c = lily(c, q, wide, vec2(0.25, 0.17), 0.24, 1.0); c = lily(c, q, wide, vec2(0.62, 0.11), 0.21, 1.0);
    c = flies(c, p, wide, 0.9);
  }
  return c;
}

float mark(vec2 at) { return max(0.0, texture(Touch, at).r - 0.04); }

void main() {
  vec2 px = 1.0 / resolution;
  float wide = resolution.x / resolution.y;
  float h = mark(uv);
  vec2 slope = vec2(mark(uv + vec2(8.0, 0.0) * px) - mark(uv - vec2(8.0, 0.0) * px), mark(uv + vec2(0.0, 8.0) * px) - mark(uv - vec2(0.0, 8.0) * px));
  vec2 bend = slope * 0.07;
  vec3 c = picture(int(To + 0.5), uv, bend, wide);
  if (Amount < 0.999) c = mix(picture(int(From + 0.5), uv, bend, wide), c, smoothstep(0.0, 1.0, Amount));
  c += vec3(0.55, 0.85, 0.95) * h * 0.5 + vec3(0.9, 0.97, 1.0) * max(0.0, slope.y - slope.x) * 0.7;
  c *= 1.0 - 0.35 * pow(length((uv - 0.5) * vec2(1.0, 1.15)), 3.0);
  c += (grain(uv * resolution) - 0.5) / 255.0;
  fragColour = vec4(c, 1.0);
}
`;
