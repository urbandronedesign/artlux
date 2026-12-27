// Many copies of one thing at points, told in a few numbers, so that the graphics card can place them (card.ts). The same sums stand here two times:
// `placeOf` for the processor (a finger, few copies, a card that cannot do it) and `PLACE` for the card. Whoever changes one changes the other:
// test/crowd-real.cjs compares them number by number.
import * as THREE from 'three';
import { begin, next } from './scatter.ts';
import { KNOTS, MOST_IN_ROW, type Spots } from './spots.ts';

// ── Movement ──
export const MOVES = ['None', 'Wind', 'Wave', 'Noise', 'Swirl', 'Lean Away', 'Push Away'] as const;
/** These two hear of places and not of a time. */
export const LEAN = 5, PUSH = 6;
/** How points move, as it is in this image. `amount`: degrees for Wind and Lean Away, else units. `turns`: how far each of its waves is, 0 to 1; the page counts them, because a card has too few digits for the hours of a day. */
export interface Move { kind: number; amount: number; scale: number; x: number; z: number; turns: [number, number, number, number]; /** The places that push; `scale` is then how far they reach, and `most` the strongest that any of them can be. */ spots?: Spots; most?: number }
/** Four waves with different speeds never meet again: nobody sees where a movement repeats. */
const RATES = [[0, 0, 0, 0], [1, 0.37, 2.3, 5], [1, 1, 1, 1], [1, 0.61, 1.37, 0.83], [1, 1, 1, 1]] as const;
const rest = (v: number): number => v - Math.floor(v);
/** `phase`: how often its first wave has passed. */
export const moveOf = (kind: number, amount: number, scale: number, degrees: number, phase: number): Move => { const a = degrees * Math.PI / 180, r = RATES[kind] ?? RATES[0]; return { kind, amount, scale: Math.max(1, scale), x: Math.cos(a), z: -Math.sin(a), turns: [rest(phase * r[0]), rest(phase * r[1]), rest(phase * r[2]), rest(phase * r[3])] }; };
export const awayOf = (kind: number, amount: number, reach: number, spots: Spots, most: number): Move => ({ kind, amount, scale: Math.max(1, reach), x: 0, z: 0, turns: [0, 0, 0, 0], spots, most });
/** So many after each other are counted; one more is not used, and that is said. */
export const MOST_MOVES = 4;
/** How far a point can go from its place. */
const reach = (m: Move): number => m.kind === 2 || m.kind === 4 ? Math.abs(m.amount) : m.kind === 3 ? Math.abs(m.amount) * 1.7321 : m.kind === PUSH ? Math.abs(m.amount) * (m.most ?? 1) : 0;

// ── A crowd ──
/** The places of a crowd: 16 numbers for each, column by column. The last row of a matrix is always 0 0 0 1, so its room holds four numbers of chance: for the size, for the turn, two for the movement. Never changed after it was made: another object is other points. */
export interface Seats { a: Float32Array; count: number; ids: Uint32Array; tint: Float32Array | null; box: THREE.Box3; ball: THREE.Sphere; /** The longest side of a place. */ wide: number; /** Particles: only the card knows where they are, here from this place on. Then `a` is empty. */ live?: { buffer: WebGLBuffer; from: number } }
export interface Crowd {
  seats: Seats; /** Where all of them went together, without a change of size. */ over: Float32Array | null;
  /** Lists: size, turn, offset of each; else one number for all. */ own: Float32Array | null; size: number; /** Radians. */ turn: number; offset: number; most: number; far: number;
  vary: number; spin: number; upright: boolean; /** The ground of the thing lies so far below its middle. */ lift: number; moves: Move[];
}
const V = new THREE.Vector3(), M = new THREE.Matrix4();
/** `which`: these points alone, in this order. */
export function seatsOf(m: Float32Array, ids: Uint32Array, tint: Float32Array | null, seed: number, which: Uint32Array | null, count: number): Seats {
  const n = which?.length ?? count, a = new Float32Array(n * 16), own = which ? new Uint32Array(n) : ids.length === n ? ids : ids.subarray(0, n), colour = tint && which ? new Float32Array(n * 3) : tint, box = new THREE.Box3(); let wide = 0, r2 = 0;
  for (let k = 0; k < n; k++) {
    const p = which ? which[k]! : k, o = k * 16, i = p * 16, id = ids[p]!; for (let j = 0; j < 16; j++) a[o + j] = m[i + j]!;
    begin(seed + 0x5bd1, id); next(); a[o + 3] = next(); a[o + 7] = next(); begin(0x3a7f, id); a[o + 11] = next(); a[o + 15] = next();
    if (which) { own[k] = id; if (colour) for (let j = 0; j < 3; j++) colour[k * 3 + j] = tint![p * 3 + j]!; }
    box.expandByPoint(V.set(a[o + 12]!, a[o + 13]!, a[o + 14]!)); for (let c = 0; c < 12; c += 4) wide = Math.max(wide, a[o + c]! ** 2 + a[o + c + 1]! ** 2 + a[o + c + 2]! ** 2);
  }
  const c = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3()); for (let o = 12; o < a.length; o += 16) r2 = Math.max(r2, (a[o]! - c.x) ** 2 + (a[o + 1]! - c.y) ** 2 + (a[o + 2]! - c.z) ** 2);
  return { a, count: n, ids: own, tint: colour, box, ball: new THREE.Sphere(c, Math.sqrt(r2)), wide: Math.sqrt(wide) };
}

/** Upright, and still turned as its surface is turned around the vertical: of its whole turn only that part stays. x, y, z are its three sides. */
function straight(b: Float64Array): void {
  const cross = b[0]! * (b[4]! * b[8]! - b[5]! * b[7]!) - b[1]! * (b[3]! * b[8]! - b[5]! * b[6]!) + b[2]! * (b[3]! * b[7]! - b[4]! * b[6]!), sx = Math.hypot(b[0]!, b[1]!, b[2]!) * (cross < 0 ? -1 : 1), sy = Math.hypot(b[3]!, b[4]!, b[5]!), sz = Math.hypot(b[6]!, b[7]!, b[8]!);
  const ax = b[0]! / sx, az = b[2]! / sx, by = b[4]! / sy, cx = b[6]! / sz, cz = b[8]! / sz, a = 1 + ax + by + cz, d = 1 - ax + by - cz;
  // The same turn told in two ways; the larger one has the better digits.
  let w = a >= d ? a : cx - az, y = a >= d ? cx - az : d; const l = Math.hypot(w, y); if (l > 1e-5) { w /= l; y /= l; } else { w = 1; y = 0; }
  const c = w * w - y * y, s = 2 * w * y; b[0] = c * sx; b[1] = 0; b[2] = -s * sx; b[3] = 0; b[4] = sy; b[5] = 0; b[6] = s * sz; b[7] = 0; b[8] = c * sz;
}
const TAU = Math.PI * 2, wave = (t: number): number => Math.sin((t - Math.floor(t)) * TAU);
/** Which way the places push from here, along the surface (`x`, `y`, `z` is its normal), and how much: into WAY. The nearest part of a trail counts most, but softly: the way never jumps. */
const WAY = new Float64Array(3);
function away(m: Move, p: Float64Array, x: number, y: number, z: number): number {
  const { at, count } = m.spots!, R = m.scale; WAY.fill(0); let top = 0;
  for (let i = 0; i < count; i++) {
    const o = i * KNOTS * 4, s = at[o + 3]!, flat = at[o + 7]! > 0.5, far = R + at[o + 11]!, X = p[0]!, Y = flat ? at[o + 1]! : p[1]!, Z = p[2]!; if ((X - at[o]!) ** 2 + (Y - at[o + 1]!) ** 2 + (Z - at[o + 2]!) ** 2 >= far * far) continue;
    // Drawn to a place, a copy must not fly past it.
    const pull = m.kind === PUSH && m.amount * s < 0 ? Math.abs(m.amount * s) : 0, e = Math.max(0.2 * R, pull); let most = 0, sum = 0, ux = 0, uy = 0, uz = 0;
    for (let k = 0; k < KNOTS - 1; k++) {
      const a = o + k * 4, ax = at[a]!, ay = at[a + 1]!, az = at[a + 2]!, bx = at[a + 4]! - ax, by = at[a + 5]! - ay, bz = at[a + 6]! - az, l = bx * bx + by * by + bz * bz, h = l > 1e-6 ? Math.min(1, Math.max(0, ((X - ax) * bx + (Y - ay) * by + (Z - az) * bz) / l)) : 0;
      const dx = X - ax - bx * h, dy = Y - ay - by * h, dz = Z - az - bz * h, r = (dx * dx + dy * dy + dz * dz) / (R * R); if (r >= 1) continue;
      const w = (1 - r) * (1 - r) * (1 - (k + h) / (KNOTS - 1)), g = w * w * w * w, n = dx * x + dy * y + dz * z, tx = dx - x * n, ty = dy - y * n, tz = dz - z * n, q = g / Math.sqrt(tx * tx + ty * ty + tz * tz + e * e); most = Math.max(most, w); sum += g; ux += tx * q; uy += ty * q; uz += tz * q;
    }
    if (sum < 1e-20) continue; const f = most * s / sum; WAY[0]! += ux * f; WAY[1]! += uy * f; WAY[2]! += uz * f; top = Math.max(top, most * Math.abs(s));
  }
  // Two fingers push together, but never more than the stronger one.
  const l = Math.hypot(WAY[0]!, WAY[1]!, WAY[2]!); if (l > top) { for (let c = 0; c < 3; c++) WAY[c]! *= top / l; return top; } return l;
}
function turn3(b: Float64Array, ax: number, ay: number, az: number, angle: number): void {
  const c = Math.cos(angle), si = Math.sin(angle);
  for (let i = 0; i < 9; i += 3) { const u = b[i]!, v = b[i + 1]!, w = b[i + 2]!, d = (ax * u + ay * v + az * w) * (1 - c); b[i] = u * c + (ay * w - az * v) * si + ax * d; b[i + 1] = v * c + (az * u - ax * w) * si + ay * d; b[i + 2] = w * c + (ax * v - ay * u) * si + az * d; }
}
/** One movement of one place: `b` its three sides, `p` where it is, `r` and `q` its own chance. */
function moved(m: Move, b: Float64Array, p: Float64Array, r: number, q: number): void {
  const { amount, scale, turns: t } = m, x = (p[0]! * m.x + p[2]! * m.z) / scale;
  if (m.kind === 1) {
    // Gusts that come over the ground, and a little trembling of each by itself.
    const y = (p[2]! * m.x - p[0]! * m.z) / scale, gust = 0.55 + 0.3 * wave(x - t[0] + 0.1 * wave(y * 0.7 + t[1])) + 0.15 * wave(x * 2.3 + y * 1.3 - t[2] + r) + 0.1 * wave(t[3] + q), angle = amount * Math.PI / 180 * gust * (0.75 + 0.5 * r);
    const l = Math.hypot(b[3]!, b[4]!, b[5]!) || 1, ny = b[4]! / l, nx = b[3]! / l, nz = b[5]! / l; let ax = ny * m.z, ay = nz * m.x - nx * m.z, az = -ny * m.x; const s = Math.hypot(ax, ay, az);
    if (s < 1e-4) return; // It already lies along the wind. The nearer to that, the less it is pushed.
    turn3(b, ax / s, ay / s, az / s, angle * s);
  } else if (m.kind === 2) {
    const l = Math.hypot(b[3]!, b[4]!, b[5]!) || 1, h = amount * wave(x - t[0]) / l; for (let i = 0; i < 3; i++) p[i]! += b[3 + i]! * h;
  } else if (m.kind === 3) {
    const X = p[0]! / scale, Y = p[1]! / scale, Z = p[2]! / scale;
    p[0]! += amount * (0.6 * wave(Y + t[0] + r) + 0.4 * wave(Z * 1.7 - t[1] + q)); p[1]! += amount * (0.6 * wave(Z + t[3] + q) + 0.4 * wave(X * 1.7 - t[2] + r)); p[2]! += amount * (0.6 * wave(X + t[1] + r * 3) + 0.4 * wave(Y * 1.7 - t[0] + q * 3));
  } else if (m.spots) {
    const l = Math.hypot(b[3]!, b[4]!, b[5]!) || 1, nx = b[3]! / l, ny = b[4]! / l, nz = b[5]! / l, d = away(m, p, nx, ny, nz); if (d < 1e-6) return;
    if (m.kind === PUSH) for (let i = 0; i < 3; i++) p[i]! += WAY[i]! * amount;
    else { const [x, y, z] = WAY as unknown as [number, number, number]; turn3(b, (ny * z - nz * y) / d, (nz * x - nx * z) / d, (nx * y - ny * x) / d, amount * Math.PI / 180 * d * (0.85 + 0.3 * r)); }
  } else if (m.kind === 4) {
    const a = x + t[0] + r, l = Math.hypot(b[0]!, b[1]!, b[2]!) || 1, k = Math.hypot(b[6]!, b[7]!, b[8]!) || 1, d = amount * (0.5 + 0.5 * q), u = wave(a + 0.25) * d / l, v = wave(a) * d / k; for (let i = 0; i < 3; i++) p[i]! += b[i]! * u + b[6 + i]! * v;
  }
}
const SIDES = new Float64Array(9), AT = new Float64Array(3);
/** The place of a point, moved, before anything stands on it. */
function seat(s: Float32Array, o: number, g: Float32Array | null, upright: boolean, moves: readonly Move[], n: Float64Array | null): void {
  for (let c = 0; c < 4; c++) {
    let x = s[o + c * 4]!, y = s[o + c * 4 + 1]!, z = s[o + c * 4 + 2]!; const to = c < 3 ? SIDES : AT, i = c < 3 ? c * 3 : 0;
    if (g) { const X = g[0]! * x + g[4]! * y + g[8]! * z, Y = g[1]! * x + g[5]! * y + g[9]! * z; z = g[2]! * x + g[6]! * y + g[10]! * z; x = X; y = Y; if (c === 3) { x += g[12]!; y += g[13]!; z += g[14]!; } }
    to[i] = x; to[i + 1] = y; to[i + 2] = z;
  }
  if (n) { const l = Math.hypot(SIDES[3]!, SIDES[4]!, SIDES[5]!) || 1; n[0] = SIDES[3]! / l; n[1] = SIDES[4]! / l; n[2] = SIDES[5]! / l; }
  if (upright) straight(SIDES);
  for (const m of moves) moved(m, SIDES, AT, s[o + 11]!, s[o + 15]!);
}
const N = new Float64Array(3);
/** Copy `k` of a crowd, into out[at…]. */
export function placeOf(c: Crowd, k: number, out: Float32Array, at: number): void {
  const s = c.seats.a, o = k * 16, own = c.own, b = SIDES, size = own ? own[k * 3]! : c.size, turn = own ? own[k * 3 + 1]! : c.turn, off = own ? own[k * 3 + 2]! : c.offset; seat(s, o, c.over, c.upright, c.moves, N);
  const f = Math.max(0, size) * (1 + c.vary * (s[o + 3]! * 2 - 1)) || 1e-4, angle = -(turn + c.spin * s[o + 7]! * TAU), co = Math.cos(angle) * f, si = Math.sin(angle) * f;
  // Turned around its own y, sized, and lifted until its foot is at the point.
  for (let r = 0; r < 3; r++) { const x = b[r]!, y = b[3 + r]! * f, z = b[6 + r]!; out[at + r] = x * co - z * si; out[at + 4 + r] = y; out[at + 8 + r] = x * si + z * co; out[at + 12 + r] = AT[r]! + y * c.lift + N[r]! * off; }
  out[at + 3] = out[at + 7] = out[at + 11] = 0; out[at + 15] = 1;
}
export function placesOf(c: Crowd): Float32Array { const out = new Float32Array(c.seats.count * 16); for (let k = 0; k < c.seats.count; k++) placeOf(c, k, out, k * 16); return out; }
/** Points where they are now, for all who want plain matrices. */
export function seatsNow(seats: Seats, over: Float32Array | null, moves: readonly Move[]): Float32Array {
  const n = seats.count, out = new Float32Array(n * 16);
  for (let k = 0, o = 0; k < n; k++, o += 16) { seat(seats.a, o, over, false, moves, null); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) out[o + c * 4 + r] = SIDES[c * 3 + r]!; out[o + 12] = AT[0]!; out[o + 13] = AT[1]!; out[o + 14] = AT[2]!; out[o + 15] = 1; }
  return out;
}

/** How large the largest copy can be, and how far it can be from its point. `thing`: how far the thing goes from its own middle. */
export const roomOf = (c: Crowd, thing: number): number => { const big = c.seats.wide * c.most * (1 + c.vary); return big * (thing + Math.abs(c.lift)) + Math.abs(c.far) + c.moves.reduce((n, m) => n + reach(m), 0); };
const EDGE = new THREE.Box3();
/** Around all copies, wherever the movement takes them. Without a look at each: from the box and from the ball of the points, whichever is smaller. */
export function boxOf(c: Crowd, thing: number, out: THREE.Box3): THREE.Box3 {
  const { box, ball } = c.seats; if (box.isEmpty()) return out.makeEmpty();
  out.copy(box); if (c.over) { out.applyMatrix4(M.fromArray(c.over)); const p = V.copy(ball.center).applyMatrix4(M); EDGE.min.copy(p).subScalar(ball.radius); EDGE.max.copy(p).addScalar(ball.radius); out.intersect(EDGE); }
  return out.expandByScalar(roomOf(c, thing));
}

/** The same for the card: `sides` and `at` of one copy. */
export const PLACE = `const float TAU = 6.283185307179586;
uniform mat4 over; uniform bool upright, lists; uniform vec3 every; uniform vec2 varies; uniform float lift; uniform int moves; uniform vec4 move[${MOST_MOVES}], turns[${MOST_MOVES}]; uniform float amounts[${MOST_MOVES}]; uniform vec4 spots[${MOST_IN_ROW * KNOTS}];
float wave(float t) { return sin(fract(t) * TAU); }
mat3 straight(mat3 b) {
  vec3 s = vec3(length(b[0]) * (determinant(b) < 0.0 ? -1.0 : 1.0), length(b[1]), length(b[2]));
  float ax = b[0].x / s.x, az = b[0].z / s.x, by = b[1].y / s.y, cx = b[2].x / s.z, cz = b[2].z / s.z, a = 1.0 + ax + by + cz, d = 1.0 - ax + by - cz;
  vec2 q = a >= d ? vec2(a, cx - az) : vec2(cx - az, d); float l = length(q); q = l > 1e-5 ? q / l : vec2(1.0, 0.0);
  float c = q.x * q.x - q.y * q.y, n = 2.0 * q.x * q.y; return mat3(vec3(c, 0.0, -n) * s.x, vec3(0.0, s.y, 0.0), vec3(n, 0.0, c) * s.z);
}
vec3 away(int from, int count, float R, float pushes, vec3 at, vec3 n) {
  vec3 way = vec3(0.0); float top = 0.0;
  for (int i = from; i < from + count; i++) {
    int o = i * ${KNOTS}; vec4 a0 = spots[o]; float s = a0.w, far = R + spots[o + 2].w; vec3 p = at; if (spots[o + 1].w > 0.5) p.y = a0.y; vec3 v = p - a0.xyz; if (dot(v, v) >= far * far) continue;
    float e = max(0.2 * R, pushes * s < 0.0 ? abs(pushes * s) : 0.0), most = 0.0, sum = 0.0; vec3 u = vec3(0.0);
    for (int k = 0; k < ${KNOTS - 1}; k++) {
      vec3 a = spots[o + k].xyz, b = spots[o + k + 1].xyz - a; float l = dot(b, b), h = l > 1e-6 ? clamp(dot(p - a, b) / l, 0.0, 1.0) : 0.0; vec3 d = p - a - b * h; float r = dot(d, d) / (R * R); if (r >= 1.0) continue;
      float w = (1.0 - r) * (1.0 - r) * (1.0 - (float(k) + h) / ${KNOTS - 1}.0), g = w * w * w * w; vec3 t = d - n * dot(d, n); most = max(most, w); sum += g; u += t * (g / sqrt(dot(t, t) + e * e));
    }
    if (sum < 1e-20) continue; way += u * (most * s / sum); top = max(top, most * abs(s));
  }
  float l = length(way); return l > top ? way * (top / l) : way;
}
void moved(int i, inout mat3 b, inout vec3 p, float r, float q) {
  int kind = int(move[i].x); float amount = amounts[i], scale = move[i].y; vec2 way = move[i].zw; vec4 t = turns[i]; float x = dot(p.xz, way) / scale;
  if (kind >= 5) {
    vec3 n = b[1] / max(length(b[1]), 1e-20), w = away(int(way.x), int(way.y), scale, kind == 6 ? amount : 0.0, p, n); float d = length(w); if (d < 1e-6) return; if (kind == 6) { p += w * amount; return; }
    vec3 a = cross(n, w) / d; float angle = radians(amount) * d * (0.85 + 0.3 * r), c = cos(angle), si = sin(angle); for (int k = 0; k < 3; k++) b[k] = b[k] * c + cross(a, b[k]) * si + a * dot(a, b[k]) * (1.0 - c); return;
  }
  if (kind == 1) {
    float y = (p.z * way.x - p.x * way.y) / scale, gust = 0.55 + 0.3 * wave(x - t.x + 0.1 * wave(y * 0.7 + t.y)) + 0.15 * wave(x * 2.3 + y * 1.3 - t.z + r) + 0.1 * wave(t.w + q), angle = radians(amount) * gust * (0.75 + 0.5 * r);
    vec3 n = b[1] / max(length(b[1]), 1e-20), a = cross(n, vec3(way.x, 0.0, way.y)); float s = length(a); if (s < 1e-4) return; a /= s; angle *= s; float c = cos(angle), si = sin(angle);
    for (int k = 0; k < 3; k++) b[k] = b[k] * c + cross(a, b[k]) * si + a * dot(a, b[k]) * (1.0 - c);
  } else if (kind == 2) p += b[1] / max(length(b[1]), 1e-20) * amount * wave(x - t.x);
  else if (kind == 3) { vec3 s = p / scale; p += amount * vec3(0.6 * wave(s.y + t.x + r) + 0.4 * wave(s.z * 1.7 - t.y + q), 0.6 * wave(s.z + t.w + q) + 0.4 * wave(s.x * 1.7 - t.z + r), 0.6 * wave(s.x + t.y + r * 3.0) + 0.4 * wave(s.y * 1.7 - t.x + q * 3.0)); }
  else if (kind == 4) { float a = x + t.x + r, d = amount * (0.5 + 0.5 * q); p += b[0] / max(length(b[0]), 1e-20) * wave(a + 0.25) * d + b[2] / max(length(b[2]), 1e-20) * wave(a) * d; }
}
mat4 place(vec4 a, vec4 b, vec4 c, vec4 d, vec3 own) {
  mat3 s = mat3(over) * mat3(a.xyz, b.xyz, c.xyz); vec3 p = (over * vec4(d.xyz, 1.0)).xyz, n = s[1] / max(length(s[1]), 1e-20); vec3 o = lists ? own : every;
  if (upright) s = straight(s);
  for (int i = 0; i < moves; i++) moved(i, s, p, c.w, d.w);
  float f = max(0.0, o.x) * (1.0 + varies.x * (a.w * 2.0 - 1.0)); if (f == 0.0) f = 1e-4; float angle = -(o.y + varies.y * b.w * TAU), co = cos(angle) * f, si = sin(angle) * f; vec3 y = s[1] * f;
  return mat4(vec4(s[0] * co - s[2] * si, 0.0), vec4(y, 0.0), vec4(s[0] * si + s[2] * co, 0.0), vec4(p + y * lift + n * o.z, 1.0));
}`;
