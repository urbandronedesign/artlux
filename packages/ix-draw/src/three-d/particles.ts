// Small things that are born, drift and go: dust, snow, plankton, a stream from one place to another. Where each of them is lies on the graphics card and
// nowhere else: a program without a picture reads the state and writes the next one (transform feedback, as card.ts). The page sends some numbers.
//
//   state 0   place, and how much of its life is over (below 0: it waits; IDLE: it is not used)
//   state 1   the speed it was born with (in a stream: which two ends it belongs to), and which life of this slot it is (0: it never lived)
//   state 2   how it really goes, for the picture between two steps, and how long its life is
//
// The part of a life that is over is kept, not the seconds: so another Life changes the pace, and never do many of them die at once.
import * as THREE from 'three';
import type { Seats } from './crowd.ts';
import type { Rock } from './flock.ts';
import { found, type Points } from './points.ts';
import type { Place } from './spots.ts';

export const STEP = 1 / 60, MOST_STEPS = 4, GAP = 0.5, WARM = 24, MOST_PLACES = 16, MOST_BORN = 16_384, MOST_KINDS = 15;
/** `false`: as if the card could not do it. For tests. */
export const FLOW = { use: true };
const WIDE = 256, IDLE = -1000;

/** Whole numbers, so that chance is the same on each card. */
export const CHANCE = `uniform uint seed; uint slot;
uvec3 stir(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 dice(uint salt, float life) { return vec3(stir(uvec3(slot + seed * 7919u, uint(life), salt)) >> 8u) / 16777216.0; }`;
/** How much of one is seen: it comes and goes softly, at the ends of its life, at the sides of its space, and with Density. */
export const SEEN = `uniform float fade, density, endSize, spread; uniform vec3 mid, room; uniform bool stays;
float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
float shown(float over, vec3 p) {
  if (over < 0.0 || over > 1.0) return 0.0; float f = fade > 0.0 ? ease(over / fade) * ease((1.0 - over) / fade) : 1.0;
  f *= ease((density * 1.15 - dice(21u, 0.0).x) / 0.15);
  if (stays) { vec3 e = mix(vec3(1.0), (room - abs(p - mid)) / max(room * 0.12, 1e-6), step(1e-3, room)); f *= ease(min(e.x, min(e.y, e.z))); }
  return f;
}
float large(float over, float life) { return (1.0 + spread * (dice(22u, life).x * 2.0 - 1.0)) * mix(1.0, endSize, clamp(over, 0.0, 1.0)); }`;

const STEP_VERTEX = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location = 0) in vec4 s0; layout(location = 1) in vec4 s1; layout(location = 2) in vec4 s2; out vec4 t0, t1, t2;
${CHANCE}
uniform int mode, count, first, pool; uniform ivec2 burst; uniform float dt, life, vary, speed, cone, wide, gravity, bow, ground, pull, push, reach, gone; uniform vec3 mid, room, drift; uniform bool stays, stream;
uniform float noise, cell, fade_; uniform ivec3 whole, turns; uniform vec3 part, dense;
uniform sampler2D now, was; uniform ivec4 ends;
uniform int comes, flees, rocks; uniform vec4 come[${MOST_PLACES}], flee[${MOST_PLACES}], rockAt[${MOST_PLACES}]; uniform mat3 rockIn[${MOST_PLACES}], rockOut[${MOST_PLACES}];
const float TAU = 6.283185307179586;
float lasts(float n) { return life * (1.0 + vary * (dice(1u, n).x * 2.0 - 1.0)); }
vec3 read(sampler2D t, int i) { return texelFetch(t, ivec2(i % ${WIDE}, i / ${WIDE}), 0).xyz; }
bool here(sampler2D t, int i) { return texelFetch(t, ivec2(i % ${WIDE}, i / ${WIDE}), 0).w > 0.5; }
/** Both ends of a stream are places. */
bool open(sampler2D t, ivec2 many, ivec2 mine) { return mine.x < many.x && mine.y < many.y && here(t, mine.x * 2) && here(t, (many.x + mine.y) * 2); }
ivec2 pair() { int k = int(slot % uint(max(max(ends.x, ends.y), 1))); return ivec2(k % max(ends.x, 1), k % max(ends.y, 1)); }
vec3 ball(vec3 d) { float z = d.x * 2.0 - 1.0, a = d.y * TAU, r = sqrt(max(0.0, 1.0 - z * z)); return vec3(r * cos(a), z, r * sin(a)); }
/** The way of a stream. Its ends are those of this moment, or those of the moment before; which of them stays the same for a life. */
vec3 along(sampler2D t, ivec2 many, ivec2 mine, float u) {
  vec3 a = read(t, mine.x * 2), b = read(t, (many.x + mine.y) * 2), c = (a + b) * 0.5 + vec3(0.0, bow * length(b - a), 0.0);
  return mix(mix(a, c, u), mix(c, b, u), u);
}
vec3 beside(float u, float n) { vec3 d = dice(3u, n); return ball(d) * pow(d.z, 0.3333) * wide * (0.15 + 0.85 * sin(3.14159265 * clamp(u, 0.0, 1.0))); }
void born(float u, float n, out vec3 p, out vec3 v) {
  vec3 a = dice(4u, n), b = dice(5u, n), up = vec3(0.0, 1.0, 0.0); v = vec3(0.0);
  if (stream) { ivec2 mine = pair(); v = vec3(mine, 0.0); p = along(now, ends.xy, mine, u) + beside(u, n); return; }
  if (ends.x > 0) { int i = min(int(a.x * float(ends.x)), ends.x - 1) * 2; p = read(now, i); up = read(now, i + 1); }
  else p = mid + (a * 2.0 - 1.0) * room;
  vec3 x = normalize(abs(up.y) < 0.9 ? cross(up, vec3(0.0, 1.0, 0.0)) : cross(up, vec3(1.0, 0.0, 0.0))), z = cross(x, up);
  if (ends.x > 0) { float q = a.y * TAU, r = sqrt(a.z) * wide; p += (x * cos(q) + z * sin(q)) * r; }
  float c = mix(1.0, cos(cone), b.x), s = sqrt(max(0.0, 1.0 - c * c)), q = b.y * TAU; v = (up * c + (x * cos(q) + z * sin(q)) * s) * speed * (0.7 + 0.6 * b.z);
}
/** The curl of a noise: such a flow has no place where it gathers. In a space that they stay in it fits itself at opposite walls: else it would drive them against one. */
vec3 whirl(vec3 p, ivec3 o, ivec3 again, vec3 steep) {
  vec3 c = floor(p), f = p - c, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0) * steep, s = vec3(0.0); ivec3 i = ivec3(c) + o;
  for (int k = 0; k < 8; k++) { ivec3 e = ivec3(k & 1, (k >> 1) & 1, k >> 2), g = ((i + e) % again + again) % again; vec3 w = mix(1.0 - u, u, vec3(e)), d = mix(-du, du, vec3(e)), h = vec3(stir(uvec3(g)) >> 8u) / 8388608.0 - 1.0; s += cross(vec3(d.x * w.y * w.z, w.x * d.y * w.z, w.x * w.y * d.z), h); }
  return s;
}
vec3 curl(vec3 p) { p *= dense; vec3 s = dense * cell; return (whirl(p + part, whole, turns, s) + 0.6 * whirl(p.zxy * 2.0 + part.zxy + 31.4, whole.zyx, turns.zxy * 2, s.zxy).yzx) * 0.436; }
/** Drawn to some places and pushed from others. \`near\`: it has arrived. */
vec3 called(vec3 p, out bool near) {
  vec3 u = vec3(0.0); near = false;
  for (int i = 0; i < comes; i++) { vec3 d = come[i].xyz - p; if (come[i].w > 0.5) d.y = 0.0; float l = length(d); if (l < gone) near = true; if (l >= reach || l < 1e-4) continue; float k = 1.0 - l / reach; u += d / l * min(pull * k * (2.0 - k), l * 8.0); }
  for (int i = 0; i < flees; i++) { vec3 d = p - flee[i].xyz; if (flee[i].w > 0.5) d.y = 0.0; float l = length(d); if (l >= reach) continue; float k = 1.0 - l / reach; u += (l < 1e-3 ? vec3(1.0, 0.0, 0.0) : d / l) * push * k * (2.0 - k); }
  return u;
}
/** Before a body it turns aside. */
vec3 aside(vec3 p, vec3 w) {
  for (int i = 0; i < rocks; i++) { vec3 q = rockIn[i] * (p - rockAt[i].xyz); if (rockAt[i].w > 0.5) q.y = 0.0; float l = length(q); if (l > 1.6 || l < 1e-4) continue; vec3 n = normalize(q * rockIn[i]); float into = dot(w, n); if (into < 0.0) w -= n * into * (1.0 - smoothstep(1.0, 1.6, l)); }
  return w;
}
vec3 outside(vec3 p) {
  for (int i = 0; i < rocks; i++) { bool pole = rockAt[i].w > 0.5; vec3 q = rockIn[i] * (p - rockAt[i].xyz); if (pole) q.y = 0.0; float l = length(q); if (l >= 1.0) continue; vec3 o = rockAt[i].xyz + rockOut[i] * (l > 1e-4 ? q / l : vec3(1.0, 0.0, 0.0)); p = pole ? vec3(o.x, p.y, o.z) : o; }
  return vec3(p.x, max(p.y, ground), p.z);
}
/** How it is carried at a place. What lies on the floor lies still, until somebody pushes it. */
vec3 carried(vec3 p, vec3 v, out bool near) { vec3 u = drift; if (noise > 0.0) u += curl(p) * noise; if (p.y <= ground) u = vec3(0.0, u.y, 0.0); return aside(p, v + u + called(p, near)); }
void main() {
  gl_Position = vec4(0.0); gl_PointSize = 1.0; slot = uint(gl_VertexID); t2 = vec4(0.0);
  vec3 p = s0.xyz, v = s1.xyz; float over = s1.w < 0.5 ? ${IDLE}.0 : s0.w, n = s1.w, d = dt; bool pooled = gl_VertexID >= first, can = !stream || open(now, ends.xy, pair()), may = can && !pooled && gl_VertexID < count, fresh = false;
  if (mode == 1) { if (may) { n = 1.0; over = 0.0; born(0.0, n, p, v); } t0 = vec4(p, over); t1 = vec4(v, n); return; }
  float lives = lasts(n), before = over;
  if (mode == 2) { d = dice(6u, 0.0).x * lives * 0.9999 / ${WARM}.0; over += over < 0.0 ? 0.0 : d / lives; }
  else if (pooled && can && ((gl_VertexID - first - burst.x + pool) % pool) < burst.y) { n += 1.0; over = 0.0; fresh = true; }
  else if (over < -100.0) { if (may) { n += 1.0; over = -dice(7u, n).x; } }
  else {
    over += d / lives;
    if (before < 0.0 && !may) over = ${IDLE}.0;
    else if (before < 0.0 && over >= 0.0) fresh = true;
    else if (over >= 1.0) { if (may) { float late = (over - 1.0) * lives; n += 1.0; over = min(late / lasts(n), 0.9); fresh = true; } else over = ${IDLE}.0; }
  }
  lives = lasts(n);
  if (fresh) { born(over, n, p, v); p = outside(p); t0 = vec4(p, over); t1 = vec4(v, n); t2 = vec4(stream ? vec3(0.0) : v, lives); return; }
  if (over < 0.0) { t0 = vec4(p, over); t1 = vec4(v, n); return; }
  bool near, half_; vec3 q;
  if (stream) {
    ivec2 mine = ivec2(v.xy + 0.5);
    // Its end is no longer there: it drifts on a little and goes.
    if (!open(now, ends.xy, mine)) { q = p + s2.xyz * d; over = max(over, 1.0 - max(fade_, 0.02)); near = false; }
    else {
      // What pushed it out of its way is forgotten, the sooner the nearer it comes to the end.
      float then = clamp(over - d / lives, 0.0, 1.0); bool known = open(was, ends.zw, mine); vec3 off = p - (known ? along(was, ends.zw, mine, then) : along(now, ends.xy, mine, then)) - beside(then, n); float left = max(1.0 - over, 0.0) * lives;
      q = along(now, ends.xy, mine, min(over, 1.0)) + beside(over, n) + off * exp(-d * (1.5 + 3.0 / (left + 0.05))) + carried(p, vec3(0.0), near) * d * smoothstep(0.0, 0.5, left);
    }
  // From the middle of the step: straight steps would carry it out of each whirl, and they would gather between them.
  } else { v.y -= gravity * d; q = p + carried(p + carried(p, v, near) * d * 0.5, v, half_) * d; }
  vec3 o = outside(q); if (o.y > q.y && q.y < ground) { v.y = 0.0; v.xz *= exp(-4.0 * d); } q = o; t2 = vec4((q - p) / max(d, 1e-6), lives);
  if (stays) q = mid + mod(q - mid + room, max(room * 2.0, vec3(1e-3))) - room;
  if (gone > 0.0 && near) over = max(over, 1.0 - max(fade_, 0.02));
  t0 = vec4(q, over); t1 = vec4(v, n);
}`;

/** For things that stand on them: x along the way, y up, as wide as they are to be; and four numbers of chance, as `Seats` has them. */
const POSE_VERTEX = `#version 300 es
precision highp float; precision highp int;
layout(location = 0) in vec4 s0; layout(location = 1) in vec4 s1; layout(location = 2) in vec4 s2; uniform ivec2 which; uniform float rest; out vec4 m0, m1, m2, m3;
${CHANCE}
${SEEN}
void main() {
  gl_Position = vec4(0.0); gl_PointSize = 1.0; slot = uint(gl_VertexID * which.x + which.y); vec3 p = s0.xyz + s2.xyz * rest, r = dice(23u, s1.w), q = dice(24u, s1.w); float a = r.x * 6.283185307179586, over = s1.w < 0.5 ? -1.0 : s0.w;
  // One that hardly moves looks where chance has turned it.
  vec3 x = normalize(s2.xyz + vec3(cos(a), 0.0, sin(a)) * 0.5 + vec3(0.0, 0.0, 1e-4)), side = cross(x, vec3(0.0, 1.0, 0.0)); float l = length(side); vec3 z = l > 1e-4 ? side / l : vec3(0.0, 0.0, 1.0), y = cross(z, x);
  float s = max(shown(over, p) * large(over, s1.w), 1e-6); m0 = vec4(x * s, r.y); m1 = vec4(y * s, r.z); m2 = vec4(z * s, q.x); m3 = vec4(p, q.y);
}`, NOTHING = '#version 300 es\nprecision lowp float; out vec4 o; void main() { o = vec4(0.0); }';

/** All that is told to it, as it is in this image. */
export interface World {
  count: number; life: number; vary: number; seed: number; mid: readonly [number, number, number]; /** Half of each side. */ room: readonly [number, number, number]; stays: boolean;
  /** Null: nothing is wired. Without a place in it: wired, and nobody is there, so none is born. */ from: Points | null; to: Points | null; wide: number; bow: number;
  speed: number; /** Radians. */ cone: number; drift: readonly [number, number, number]; gravity: number; turbulence: number; scale: number;
  come: readonly Place[]; pull: number; vanish: boolean; flee: readonly Place[]; push: number; reach: number; rocks: readonly Rock[]; ground: number;
  fade: number; density: number; endSize: number; spread: number; /** How large one is, to know when it has arrived. */ size: number;
}
type Gl = WebGL2RenderingContext;
interface Program { p: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }
interface Side { buffers: WebGLBuffer[]; vao: WebGLVertexArrayObject; /** The same numbers as three.js reads them. */ shape: THREE.InstancedBufferGeometry }

/** The two programs, for all of them. */
export class Flow {
  private r: THREE.WebGLRenderer | null = null; private gl: Gl | null = null; private step: Program | null = null; private pose: Program | null = null; private begun: { step: WebGLProgram; pose: WebGLProgram; parts: WebGLShader[] } | null = null; private bad = false;
  back: WebGLTransformFeedback | null = null; vao: WebGLVertexArrayObject | null = null; /** How often the card was asked, for tests. */ asked = 0;
  on(r: THREE.WebGLRenderer): void { if (r !== this.r) { this.dispose(); this.r = r; } }
  /** `wait`: the driver still makes the programs. */
  get can(): 'yes' | 'no' | 'wait' {
    const gl = this.r?.getContext() as Gl | undefined; if (!gl || gl.isContextLost()) return 'wait'; if (!FLOW.use || this.bad) return 'no'; if (this.step) return 'yes';
    if (!this.begun) {
      const parts: WebGLShader[] = [], make = (vertex: string, out: string[], mode: number): WebGLProgram => { const p = gl.createProgram()!; for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, NOTHING]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); parts.push(s); } gl.transformFeedbackVaryings(p, out, mode); gl.linkProgram(p); return p; };
      this.begun = { step: make(STEP_VERTEX, ['t0', 't1', 't2'], gl.SEPARATE_ATTRIBS), pose: make(POSE_VERTEX, ['m0', 'm1', 'm2', 'm3'], gl.INTERLEAVED_ATTRIBS), parts };
    }
    const b = this.begun, ext = gl.getExtension('KHR_parallel_shader_compile'); if (ext && [b.step, b.pose].some(p => !gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR))) return 'wait';
    this.begun = null; for (const s of b.parts) gl.deleteShader(s);
    const wrong = [b.step, b.pose].find(p => !gl.getProgramParameter(p, gl.LINK_STATUS)); if (wrong) { if (gl.isContextLost()) return 'wait'; console.warn(`The card cannot move particles: ${gl.getProgramInfoLog(wrong)}`); gl.deleteProgram(b.step); gl.deleteProgram(b.pose); this.bad = true; return 'no'; }
    const told = (p: WebGLProgram): Program => { const all = new Map<string, WebGLUniformLocation | null>(); return { p, at: n => { let x = all.get(n); if (x === undefined) all.set(n, x = gl.getUniformLocation(p, n)); return x; } }; };
    this.gl = gl; this.step = told(b.step); this.pose = told(b.pose); this.back = gl.createTransformFeedback(); return 'yes';
  }
  get context(): Gl { return this.gl!; } get renderer(): THREE.WebGLRenderer { return this.r!; }
  /** three.js remembers what is set: it finds all as it was. */
  run(what: 'step' | 'pose', f: (gl: Gl, at: Program['at']) => void): void {
    const gl = this.gl!, x = this[what]!, was = { program: gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null, vao: gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null };
    gl.useProgram(x.p); gl.enable(gl.RASTERIZER_DISCARD); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.back);
    try { f(gl, x.at); } finally { gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, null); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.disable(gl.RASTERIZER_DISCARD); gl.useProgram(was.program); gl.bindVertexArray(was.vao); }
  }
  write(gl: Gl, into: WebGLBuffer[], count: number): void {
    into.forEach((b, i) => gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, i, b)); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, count); gl.endTransformFeedback(); into.forEach((_, i) => gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, i, null)); this.asked++;
  }
  dispose(): void { const gl = this.gl; if (gl && !gl.isContextLost()) { for (const x of [this.step, this.pose]) if (x) gl.deleteProgram(x.p); gl.deleteTransformFeedback(this.back); } if (gl && !gl.isContextLost()) gl.deleteVertexArray(this.vao); this.gl = this.step = this.pose = this.begun = this.back = this.vao = null; this.bad = false; }
}

/** Places as the card reads them: where, and which way is out of the surface. */
/** Is there a place where one can be born? A stream needs both ends of a pair. */
function born({ from, to }: World): boolean {
  if (!from) return !to; const a = Math.min(MOST_BORN, from.count), b = to ? Math.min(MOST_BORN, to.count) : 1; if (!a || !b) return false;
  for (let k = 0; k < Math.max(a, to ? b : 0); k++) if (found(from.m, k % a) && (!to || found(to.m, k % b))) return true;
  return false;
}
interface Ends { t: THREE.DataTexture; from: Points | null; to: Points | null; a: number; b: number }
const V = new THREE.Vector3(), CORNERS = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3), QUAD = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);

/** Those of one node. */
export class Swarm {
  /** Slots for those that are born one after the other; behind them the ones of the bursts. */ private first = 0; private pool = 0; private head = 0; private sides: [Side, Side] | null = null; private at: 0 | 1 = 0;
  private rest = 0; private tick = 0; private warm = true; private high = 0; private falling = 0; private bursting = 0; private seed = NaN; private stream = false; private ends: [Ends | null, Ends | null] = [null, null]; /** The second of them is where the last step had them. */ private went = false; /** A step has read the first. */ private used = false;
  private readonly boxes = { now: new THREE.Box3(), before: new THREE.Box3(), age: 0 }; readonly box = new THREE.Box3(); private world: World | null = null; private turn = 0;
  private readonly poses = new Map<number, { buffer: WebGLBuffer; seats: Seats[]; turn: number; room: number; count: number }>();
  private readonly flow: Flow;
  constructor(flow: Flow) { this.flow = flow; }
  /** How many slots may hold a living one. */ get count(): number { return this.bursting > 0 ? this.first + this.pool : this.high; }
  /** Seconds since the last step. */ get since(): number { return this.rest; }
  get shape(): THREE.InstancedBufferGeometry | null { const s = this.sides?.[this.at].shape ?? null; if (s) s.instanceCount = this.count; return s; }

  private side(gl: Gl, count: number): Side {
    const buffers = [0, 1, 2].map(() => { const b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, count * 16, gl.DYNAMIC_COPY); return b; }), vao = gl.createVertexArray()!, was = gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null, shape = new THREE.InstancedBufferGeometry();
    gl.bindVertexArray(vao); buffers.forEach((b, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 16, 0); }); gl.bindVertexArray(was); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    shape.setAttribute('position', CORNERS); shape.setIndex(QUAD); buffers.forEach((b, i) => shape.setAttribute(`s${i}`, Object.assign(new THREE.GLBufferAttribute(b, gl.FLOAT, 4, 4, count), { isInstancedBufferAttribute: true, meshPerAttribute: 1 }) as unknown as THREE.BufferAttribute));
    return { buffers, vao, shape };
  }
  private drop(s: Side): void { const gl = this.flow.context; /* The corners belong to all of them. */ s.shape.deleteAttribute('position'); s.shape.setIndex(null); s.shape.dispose(); if (!gl || gl.isContextLost()) return; for (const b of s.buffers) gl.deleteBuffer(b); gl.deleteVertexArray(s.vao); }
  /** Room for more. Those that live go on where they are. */
  private grow(count: number, pool: number): void {
    if (this.sides && count <= this.first && pool <= this.pool) return;
    const gl = this.flow.context, first = count <= this.first ? this.first : Math.ceil(count * 1.25 / 64) * 64, more = Math.max(this.pool, pool), old = this.sides, now = [0, 1].map(() => this.side(gl, first + more)) as [Side, Side];
    if (old) { old[this.at].buffers.forEach((b, i) => { gl.bindBuffer(gl.COPY_READ_BUFFER, b); gl.bindBuffer(gl.COPY_WRITE_BUFFER, now[0].buffers[i]!); gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, 0, 0, this.first * 16); if (this.pool) gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, this.first * 16, first * 16, this.pool * 16); }); gl.bindBuffer(gl.COPY_READ_BUFFER, null); gl.bindBuffer(gl.COPY_WRITE_BUFFER, null); for (const s of old) this.drop(s); }
    this.sides = now; this.at = 0; this.first = first; this.pool = more;
  }
  /** The places it is born at and goes to. As long as they are the same objects nothing is sent. */
  private laid(w: World): void {
    const [now, was] = this.ends; if (now && now.from === w.from && now.to === w.to) { if (this.used) this.went = false; return; }
    // In a stream each keeps its number: who belongs to the third pair stays there. Else only those that are found count.
    const stream = !!w.from && !!w.to, at = (p: Points | null): number[] => { const l: number[] = []; for (let i = 0, n = Math.min(MOST_BORN, p?.count ?? 0); i < n; i++) if (stream || found(p!.m, i)) l.push(i); return l; }, ones = [at(w.from), at(w.to)] as const, a = ones[0].length, b = ones[1].length, high = Math.max(1, Math.ceil((a + b) * 2 / WIDE)), over = !!now && !this.used; let next = over ? now : was;
    if (!next || next.t.image.height !== high) { next?.t.dispose(); const t = new THREE.DataTexture(new Float32Array(WIDE * high * 4), WIDE, high, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; next = { t, from: null, to: null, a: 0, b: 0 }; }
    const o = next.t.image.data as unknown as Float32Array; let k = 0; for (const [p, l] of [[w.from, ones[0]], [w.to, ones[1]]] as const) for (const i of l) { const m = p!.m, j = i * 16; o[k + 3] = +found(m, i); o[k] = m[j + 12]!; o[k + 1] = m[j + 13]!; o[k + 2] = m[j + 14]!; const long = Math.hypot(m[j + 4]!, m[j + 5]!, m[j + 6]!) || 1; o[k + 4] = m[j + 4]! / long; o[k + 5] = m[j + 5]! / long; o[k + 6] = m[j + 6]! / long; k += 8; }
    next.t.needsUpdate = true; Object.assign(next, { from: w.from, to: w.to, a, b }); this.ends = over ? [next, was] : [next, now]; this.used = false;
    this.went = !!this.ends[1];
  }
  /** On to this image. `dt`: seconds since the last. `burst`: so many are born at once. */
  go(w: World, dt: number, burst: number, pool: number): void {
    this.world = w; const stream = !!w.to && !!w.from, none = !born(w), count = none ? 0 : w.count; if (none) burst = 0;
    if (w.seed !== this.seed || stream !== this.stream) { this.seed = w.seed; this.stream = stream; this.warm = true; this.rest = this.bursting = 0; this.tick = 0; this.boxes.now.makeEmpty(); this.boxes.before.makeEmpty(); }
    this.grow(Math.max(count, 1), burst > 0 ? pool : 0); this.laid(w);
    const longest = w.life * (1 + w.vary), span = dt > GAP ? STEP : dt; this.rest += span; let steps = Math.floor(this.rest / STEP + 1e-6); if (steps > MOST_STEPS) { steps = MOST_STEPS; this.rest = 0; } else this.rest = Math.max(0, this.rest - steps * STEP);
    // A burst does not wait for the next step.
    if (burst > 0 && !steps) { steps = 1; this.rest = 0; }
    // Fewer than before: the others live on to their end.
    if (count >= this.high) { this.high = count; this.falling = 0; } else { this.falling += span; if (this.falling > longest + 0.1) { this.high = count; this.falling = 0; } }
    this.bursting = burst > 0 && this.pool ? longest + 0.1 : Math.max(0, this.bursting - span);
    this.around(w, stream, longest, span); this.turn++;
    if (!this.warm && !steps) return;
    this.flow.run('step', (gl, at) => {
      const r = this.flow.renderer, state = r.state, now = this.ends[0], was = this.went ? this.ends[1] : null, set = (n: string, v: number) => gl.uniform1f(at(n)!, v), three = (n: string, v: readonly number[]) => gl.uniform3f(at(n)!, v[0]!, v[1]!, v[2]!), int = (n: string, v: number) => gl.uniform1i(at(n)!, v);
      const cell = Math.max(1e-3, w.scale / 2), far = this.tick; gl.uniform1ui(at('seed'), w.seed >>> 0); int('count', count); int('first', this.first); int('pool', Math.max(1, this.pool));
      for (const [n, v] of Object.entries({ life: w.life, vary: w.vary, speed: w.speed, cone: w.cone, wide: w.wide, gravity: w.gravity, bow: w.bow, ground: w.ground, pull: w.pull, push: w.push, reach: w.reach, gone: w.vanish ? Math.max(w.size, w.reach * 0.04) : 0, fade_: w.fade, noise: w.turbulence, cell })) set(n, v);
      three('mid', w.mid); three('room', w.room); three('drift', w.drift); const stay = w.stays && !w.from, turns = w.room.map(v => stay ? Math.max(1, Math.min(4096, Math.round(v * 2 / cell))) : 1 << 20); gl.uniform3i(at('turns'), turns[0]!, turns[1]!, turns[2]!); three('dense', w.room.map((v, k) => stay && turns[k]! > 1 ? turns[k]! / v / 2 : 1 / cell)); int('stays', +(w.stays && !w.from)); int('stream', +stream); gl.uniform4i(at('ends'), now!.a, now!.b, (was ?? now!).a, (was ?? now!).b);
      const whole = [far * 0.31, far, far * -0.23].map(Math.floor), part = [far * 0.31, far, far * -0.23].map((v, k) => v - whole[k]!); gl.uniform3i(at('whole'), whole[0]!, whole[1]!, whole[2]!); three('part', part);
      for (const [n, l] of [['come', w.come], ['flee', w.flee]] as const) { const some = l.slice(0, MOST_PLACES); int(`${n}s`, some.length); if (some.length) gl.uniform4fv(at(n)!, some.flatMap(p => [p.x, p.y, p.z, +!!p.flat])); }
      const rocks = w.rocks.slice(0, MOST_PLACES); int('rocks', rocks.length); if (rocks.length) { gl.uniform4fv(at('rockAt')!, rocks.flatMap(q => [q.x, q.y, q.z, +q.flat])); gl.uniformMatrix3fv(at('rockIn')!, false, rocks.flatMap(q => [...q.inv])); gl.uniformMatrix3fv(at('rockOut')!, false, rocks.flatMap(q => new THREE.Matrix3().fromArray(q.inv).invert().elements)); }
      for (const [unit, name, e] of [[0, 'now', now!], [1, 'was', was ?? now!]] as const) { if ((r.properties.get(e.t) as { __version?: number }).__version !== e.t.version) r.initTexture(e.t); state.activeTexture(gl.TEXTURE0 + unit); state.bindTexture(gl.TEXTURE_2D, (r.properties.get(e.t) as { __webglTexture: WebGLTexture }).__webglTexture); int(name, unit); }
      const go = (mode: number, dt: number, burst: number): void => { const from = this.sides![this.at], to = this.sides![this.at ? 0 : 1]; int('mode', mode); set('dt', dt); gl.uniform2i(at('burst'), this.head, burst); gl.bindVertexArray(from.vao); this.flow.write(gl, to.buffers, this.count || 1); this.at = this.at ? 0 : 1; };
      if (this.warm) { this.warm = false; go(1, 0, 0); int('was', 0); gl.uniform4i(at('ends'), now!.a, now!.b, now!.a, now!.b); for (let k = 0; k < WARM; k++) go(2, 0, 0); }
      const some = Math.min(burst, this.pool); for (let k = 0; k < steps; k++) { go(0, STEP, k ? 0 : some); if (!k) { int('was', 0); gl.uniform4i(at('ends'), now!.a, now!.b, now!.a, now!.b); } }
      if (some) this.head = (this.head + some) % this.pool;
      for (const unit of [1, 0]) { state.activeTexture(gl.TEXTURE0 + unit); state.unbindTexture(); }
    });
    this.used = true;
    // Whirls that go by as fast as they turn.
    this.tick = (this.tick + steps * STEP * (0.08 + 0.25 * w.turbulence / Math.max(1, w.scale))) % 1e5;
  }
  /** Where they can be. Never too small; the places of those that were born before count as long as one of them may live. */
  private around(w: World, stream: boolean, longest: number, span: number): void {
    const b = this.boxes, now = new THREE.Box3(), drift = Math.hypot(...w.drift), called = (w.come.length ? w.pull : 0) + (w.flee.length ? w.push : 0);
    const put = (p: Points | null) => { if (!p) return; const m = p.m; for (let k = 0, n = Math.min(MOST_BORN, p.count); k < n; k++) if (found(m, k)) now.expandByPoint(V.set(m[k * 16 + 12]!, m[k * 16 + 13]!, m[k * 16 + 14]!)); };
    if (stream) { put(w.from); put(w.to); if (!now.isEmpty()) { const l = now.getSize(V).length(); now.expandByScalar(w.wide + (w.turbulence * 3 + drift + called) / 1.5); now.max.y += Math.max(0, w.bow) * l; now.min.y += Math.min(0, w.bow) * l; } }
    else {
      if (w.from) { put(w.from); if (!now.isEmpty()) now.expandByScalar(w.wide); } else now.set(new THREE.Vector3(...w.mid).sub(V.set(...w.room)), new THREE.Vector3(...w.mid).add(V.set(...w.room)));
      if (!now.isEmpty() && !(w.stays && !w.from)) { now.expandByScalar(longest * (w.speed * 1.3 + w.turbulence * 2 + Math.min(called, w.reach * 2 / longest))); const fall = 0.5 * w.gravity * longest * longest; w.drift.forEach((d, k) => { const s = d * longest - (k === 1 ? fall : 0); if (s > 0) now.max.setComponent(k, now.max.getComponent(k) + s); else now.min.setComponent(k, now.min.getComponent(k) + s); }); now.min.y = Math.max(now.min.y, Math.min(w.ground, now.max.y)); }
    }
    b.age += span; if (b.age > longest) { b.age = 0; b.before.copy(b.now); b.now.makeEmpty(); } b.now.union(now); const all = new THREE.Box3().copy(b.now).union(b.before);
    // In steps, outwards: what hangs on it is not measured again for a hair.
    if (all.isEmpty()) { this.box.makeEmpty(); return; } const one = 2 ** (Math.ceil(Math.log2(Math.max(1, all.getSize(V).length()))) - 5); all.min.divideScalar(one).floor().multiplyScalar(one); all.max.divideScalar(one).ceil().multiplyScalar(one); this.box.copy(all);
  }
  /** The numbers that both the dots and the models are drawn with. */
  get shown(): { fade: number; density: number; endSize: number; spread: number; mid: World['mid']; room: World['room']; stays: boolean; seed: number } { const w = this.world!; return { fade: w.fade, density: w.density, endSize: w.endSize, spread: w.spread, mid: w.mid, room: w.room, stays: w.stays && !w.from, seed: w.seed >>> 0 }; }
  /** Places for `kinds` things that share them, each in a row of its own. They are written only when somebody asks. */
  seats(kinds: number): Seats[] {
    const gl = this.flow.context, n = this.count, w = this.world; if (!w || !this.sides || !n || gl.isContextLost()) return []; const many = Math.min(MOST_KINDS, Math.max(1, kinds)), each = Math.ceil((this.first + this.pool) / many); let x = this.poses.get(many);
    if (!x || x.room < each) { if (x) gl.deleteBuffer(x.buffer); const buffer = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, each * many * 64, gl.DYNAMIC_COPY); gl.bindBuffer(gl.ARRAY_BUFFER, null); this.poses.set(many, x = { buffer, seats: [], turn: -1, room: each, count: 0 }); }
    if (x.count !== n || !x.seats.length) { x.count = n; x.seats = Array.from({ length: many }, (_, k) => ({ a: new Float32Array(0), count: Math.ceil((n - k) / many), ids: Uint32Array.from({ length: Math.ceil((n - k) / many) }, (_, i) => i * many + k), tint: null, box: this.box, ball: new THREE.Sphere(), wide: 1, live: { buffer: x!.buffer, from: k * x!.room } })).filter(s => s.count > 0); }
    for (const s of x.seats) { this.box.getBoundingSphere(s.ball); s.wide = (1 + w.spread) * Math.max(1, w.endSize); }
    if (x.turn !== this.turn) {
      x.turn = this.turn; const { buffers } = this.sides[this.at], pose = x;
      this.flow.run('pose', (gl, at) => {
        const s = this.shown; gl.uniform1ui(at('seed'), s.seed); for (const k of ['fade', 'density', 'endSize', 'spread'] as const) gl.uniform1f(at(k), s[k]); gl.uniform3f(at('mid'), ...s.mid); gl.uniform3f(at('room'), ...s.room); gl.uniform1i(at('stays'), +s.stays); gl.uniform1f(at('rest'), this.rest);
        gl.bindVertexArray(this.flow.vao ??= gl.createVertexArray());
        pose.seats.forEach((seat, k) => { buffers.forEach((b: WebGLBuffer, i: number) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 16 * many, 16 * k); }); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.uniform2i(at('which'), many, k); gl.bindBufferRange(gl.TRANSFORM_FEEDBACK_BUFFER, 0, pose.buffer, seat.live!.from * 64, seat.count * 64); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, seat.count); gl.endTransformFeedback(); this.flow.asked++; });
        for (let i = 0; i < 3; i++) gl.disableVertexAttribArray(i); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
      });
    }
    return x.seats;
  }
  private asked: { buffer: WebGLBuffer; room: number; wait: WebGLSync | null; n: number; t: number } | null = null; private seen: { t: number; each: number[] } | null = null;
  /** Where the first of them were a moment ago, for who puts a word on them: place, speed, and whether it is there, seven numbers each. The card is asked, and the answer taken when it has come: nobody waits for it. */
  peek(most: number, t: number): { t: number; each: number[] } | null {
    const gl = this.flow.context, n = Math.min(most, this.count); if (!this.sides || !n || gl.isContextLost()) return null; let a = this.asked;
    if (a?.wait && gl.getSyncParameter(a.wait, gl.SYNC_STATUS) === gl.SIGNALED) {
      const o = new Float32Array(a.n * 8), each: number[] = []; gl.deleteSync(a.wait); a.wait = null; gl.bindBuffer(gl.COPY_READ_BUFFER, a.buffer); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, o); gl.bindBuffer(gl.COPY_READ_BUFFER, null);
      for (let k = 0; k < a.n; k++) { const p = k * 4, v = (a.n + k) * 4; each.push(o[p]!, o[p + 1]!, o[p + 2]!, o[v]!, o[v + 1]!, o[v + 2]!, +(o[p + 3]! >= 0 && o[p + 3]! <= 1 && o[v + 3]! > 0)); } this.seen = { t: a.t, each };
    }
    if (!a?.wait) {
      if (a && a.room < n) { gl.deleteBuffer(a.buffer); a = null; } if (!a) { a = this.asked = { buffer: gl.createBuffer()!, room: n, wait: null, n, t }; gl.bindBuffer(gl.COPY_WRITE_BUFFER, a.buffer); gl.bufferData(gl.COPY_WRITE_BUFFER, n * 32, gl.STREAM_READ); }
      gl.bindBuffer(gl.COPY_WRITE_BUFFER, a.buffer); for (const [k, i] of [0, 2].entries()) { gl.bindBuffer(gl.COPY_READ_BUFFER, this.sides[this.at].buffers[i]!); gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, 0, k * n * 16, n * 16); }
      gl.bindBuffer(gl.COPY_READ_BUFFER, null); gl.bindBuffer(gl.COPY_WRITE_BUFFER, null); a.n = n; a.t = t - this.rest * 1000; a.wait = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    }
    return this.seen;
  }
  /** For tests: what the card holds. It waits for the card. */
  read(what: 0 | 1 | 2 | 'pose' = 0, kinds = 1): Float32Array { const gl = this.flow.context, n = this.count, x = what === 'pose' ? this.poses.get(kinds)! : null, out = new Float32Array(x ? x.room * kinds * 16 : n * 4); gl.bindBuffer(gl.COPY_READ_BUFFER, x ? x.buffer : this.sides![this.at].buffers[what as number]!); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, out); gl.bindBuffer(gl.COPY_READ_BUFFER, null); return out; }
  dispose(): void { const gl = this.flow.context; if (this.sides) for (const s of this.sides) this.drop(s); if (gl && !gl.isContextLost()) { for (const p of this.poses.values()) gl.deleteBuffer(p.buffer); if (this.asked) { gl.deleteBuffer(this.asked.buffer); gl.deleteSync(this.asked.wait); } } this.asked = this.seen = null; for (const e of this.ends) e?.t.dispose(); this.sides = null; this.poses.clear(); this.ends = [null, null]; }
}
