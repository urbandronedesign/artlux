// The graphics card places the copies of a crowd (crowd.ts): a small program without a picture reads the points, which lie on the card, and writes the
// matrices of an InstancedMesh right there (transform feedback, a part of WebGL2). After that three.js draws them as all others: every material, shadow and
// effect works as before, no material needs to know of it, and the sums are done once for an image and not for each corner and each lamp.
import * as THREE from 'three';
import { awayOf, LEAN, moveOf, MOST_MOVES, PLACE, placeOf, PUSH, seatsOf, type Crowd } from './crowd.ts';
import { times } from './entity.ts';
import type { Cells } from './seen.ts';
import { KNOTS, MOST_IN_ROW } from './spots.ts';

/** One set of matrices around or inside a crowd: 16 numbers for each. */
export interface Mats { m: Float32Array; count: number }
/** What one mesh needs: around the crowd, in it, and its own order (clear things, from back to front). */
export interface Job { crowd: Crowd; outer: Mats | null; inner: Mats; /** Turned to who looks, as three.js tells it. */ look: Float32Array | null; order: Uint32Array | null; /** Its points lie in cells (`order` says how), and only these pieces are drawn: which set, from which point, how many. */ cut?: { cells: Cells; pieces: Uint32Array } | null }
/** `false`: the processor does it all. For tests that compare the two. */
export const CARD = { use: true };
/** Below this many copies the processor is as quick, and things with the same form can share a mesh. */
export const FROM = 1000;
/** For each copy around the crowd and each part in it the card is asked once more. */
export const MOST_ASKED = 64;

const VERTEX = `#version 300 es
in vec4 a, b, c, d; in vec3 own; uniform mat4 outer, inner; uniform bool faces; uniform mat3 look; out vec4 m0, m1, m2, m3;
${PLACE}
void main() {
  mat4 m = outer * place(a, b, c, d, own) * inner;
  if (faces) m = mat4(vec4(look[0] * length(m[0].xyz), 0.0), vec4(look[1] * length(m[1].xyz), 0.0), vec4(look[2] * length(m[2].xyz), 0.0), m[3]);
  m0 = vec4(m[0].xyz, 0.0); m1 = vec4(m[1].xyz, 0.0); m2 = vec4(m[2].xyz, 0.0); m3 = vec4(m[3].xyz, 1.0); gl_Position = vec4(0.0); gl_PointSize = 1.0;
}`, NOTHING = '#version 300 es\nprecision lowp float; out vec4 o; void main() { o = vec4(0.0); }';
const ONE = new Float32Array(new THREE.Matrix4().elements), KEEP = 300, SPOTS = new Float32Array(MOST_IN_ROW * KNOTS * 4);
type Gl = WebGL2RenderingContext;
interface Made { gl: Gl; program: WebGLProgram; vao: WebGLVertexArrayObject; back: WebGLTransformFeedback; at: Record<string, WebGLUniformLocation | null> }

/** Matrices that only the card knows. three.js takes it for the matrices of an InstancedMesh. */
export type OnCard = THREE.InstancedBufferAttribute & { buffer: WebGLBuffer };

export class Card {
  private renderer: THREE.WebGLRenderer | null = null; private made: Made | null = null; private able: boolean | null = null;
  /** Points and lists that lie on the card, by the numbers they were made of. What no image used for a while goes. */
  private readonly lies = new Map<Float32Array, { buffer: WebGLBuffer; used: number }>(); private image = 0;
  /** How often it was asked, for tests. */ asked = 0;

  /** Its program, which the driver still makes. */ private begun: WebGLProgram | null = null;

  /** Whoever draws tells it which card there is: the driver begins at once. */
  on(renderer: THREE.WebGLRenderer | undefined): void { if (!renderer) return; if (renderer !== this.renderer) { this.dispose(); this.renderer = renderer; } if (CARD.use && !this.made && this.able === null) this.begin(renderer.getContext() as Gl); }
  /** False: whoever asks the card now waits for the driver, some 100 ms. */
  get there(): boolean { const gl = this.renderer?.getContext() as Gl | undefined, ext = this.begun && gl && !gl.isContextLost() ? gl.getExtension('KHR_parallel_shader_compile') : null; return !ext || !!gl!.getProgramParameter(this.begun!, ext.COMPLETION_STATUS_KHR); }
  /** Can this card do it? Tried once, with a few copies whose places are known: a driver that counts wrong is not used. */
  get can(): boolean {
    if (!CARD.use || !this.renderer) return false;
    if (this.able === null) { try { this.able = this.trial(); } catch { this.able = false; } if (!this.able) this.free(); }
    return this.able;
  }
  private begin(gl: Gl): WebGLProgram | null {
    if (this.begun || gl.isContextLost()) return this.begun;
    const program = gl.createProgram()!, parts = ([[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, NOTHING]] as const).map(([kind, text]) => { const s = gl.createShader(kind)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(program, s); return s; });
    ['a', 'b', 'c', 'd', 'own'].forEach((n, i) => gl.bindAttribLocation(program, i, n)); gl.transformFeedbackVaryings(program, ['m0', 'm1', 'm2', 'm3'], gl.INTERLEAVED_ATTRIBS); gl.linkProgram(program); for (const s of parts) gl.deleteShader(s);
    return this.begun = program;
  }
  private make(): Made | null {
    const r = this.renderer; if (!r) return null; const gl = r.getContext() as Gl; if (gl.isContextLost()) return null; if (this.made) return this.made;
    const program = this.begin(gl); if (!program) return null; this.begun = null;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { const log = gl.getProgramInfoLog(program); gl.deleteProgram(program); if (!gl.isContextLost()) console.warn(`The card cannot place copies: ${log}`); return null; }
    const at: Made['at'] = {}; for (const n of ['outer', 'inner', 'faces', 'look', 'over', 'upright', 'lists', 'every', 'varies', 'lift', 'moves', 'move', 'turns', 'amounts', 'spots']) at[n] = gl.getUniformLocation(program, n);
    return this.made = { gl, program, vao: gl.createVertexArray()!, back: gl.createTransformFeedback()!, at };
  }
  private lie(gl: Gl, a: Float32Array): WebGLBuffer {
    let x = this.lies.get(a);
    if (!x) { const buffer = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); this.lies.set(a, x = { buffer, used: 0 }); }
    x.used = this.image; return x.buffer;
  }
  /** In another order each time that somebody looks from elsewhere: sent, used once, and written over by the next. */
  private readonly streams: { buffer: WebGLBuffer; a: Float32Array }[] = [];
  private sorted(gl: Gl, which: number, from: Float32Array, wide: number, order: Uint32Array): WebGLBuffer {
    let x = this.streams[which]; if (!x) this.streams[which] = x = { buffer: gl.createBuffer()!, a: new Float32Array(0) }; if (x.a.length < from.length) x.a = new Float32Array(from.length);
    const to = x.a; for (let i = 0, n = order.length; i < n; i++) for (let k = 0, o = order[i]! * wide, t = i * wide; k < wide; k++) to[t + k] = from[o + k]!;
    gl.bindBuffer(gl.ARRAY_BUFFER, x.buffer); gl.bufferData(gl.ARRAY_BUFFER, to, gl.STREAM_DRAW, 0, order.length * wide); return x.buffer;
  }
  /** Room for so many matrices. It belongs to the mesh, and goes with it. */
  room(count: number): OnCard {
    const gl = this.make()!.gl, buffer = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, count * 64, gl.DYNAMIC_COPY); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return Object.assign(new THREE.GLBufferAttribute(buffer, gl.FLOAT, 16, 4, count), { isInstancedBufferAttribute: true, meshPerAttribute: 1, buffer }) as unknown as OnCard;
  }
  /** three.js frees it with the mesh, but only when the mesh was drawn once. */
  drop(a: OnCard): void { const gl = this.made?.gl; if (gl && !gl.isContextLost()) gl.deleteBuffer(a.buffer); }

  /** Writes the matrices: all points of the first part of the first copy around, then of its second part… (`told` says it the other way round). */
  write(j: Job, into: OnCard): void {
    const x = this.make(); if (!x) return; const { gl, at } = x, c = j.crowd, n = c.seats.count, outer = j.outer ?? { m: ONE, count: 1 }; if (!n) return;
    const cut = j.cut, live = c.seats.live, seats = live ? live.buffer : cut ? this.lie(gl, cut.cells.a) : j.order ? this.sorted(gl, 0, c.seats.a, 16, j.order) : this.lie(gl, c.seats.a), lists = c.own && (cut?.cells.own ? this.lie(gl, cut.cells.own) : j.order ? this.sorted(gl, 1, c.own, 3, j.order) : this.lie(gl, c.own));
    // three.js remembers what is set: it finds all as it was. The page itself knows these, so no question goes to the card.
    const was = { program: gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null, vao: gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null };
    gl.bindVertexArray(x.vao); gl.bindBuffer(gl.ARRAY_BUFFER, seats); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, i * 16 + (live ? live.from * 64 : 0)); }
    if (lists) { gl.bindBuffer(gl.ARRAY_BUFFER, lists); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 12, 0); } else gl.disableVertexAttribArray(4);
    gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.useProgram(x.program); const moves = c.moves.slice(0, MOST_MOVES);
    gl.uniformMatrix4fv(at.over!, false, c.over ?? ONE); gl.uniform1i(at.upright!, +c.upright); gl.uniform1i(at.lists!, +!!lists); gl.uniform3f(at.every!, c.size, c.turn, c.offset); gl.uniform2f(at.varies!, c.vary, c.spin); gl.uniform1f(at.lift!, c.lift); gl.uniform1i(at.faces!, +!!j.look); gl.uniformMatrix3fv(at.look!, false, j.look ?? new Float32Array(9)); gl.uniform1i(at.moves!, moves.length);
    if (moves.length) {
      // The places of all of them lie in one row; each is told where its own begin.
      let from = 0; const row = moves.map(m => { if (!m.spots) return [m.x, m.z]; const n = Math.min(m.spots.count, MOST_IN_ROW - from), x = [from, n]; if (n) SPOTS.set(m.spots.at.subarray(0, n * KNOTS * 4), from * KNOTS * 4); from += n; return x; }); if (from) gl.uniform4fv(at.spots!, SPOTS, 0, from * KNOTS * 4);
      gl.uniform4fv(at.move!, moves.flatMap((m, i) => [m.kind, m.scale, row[i]![0]!, row[i]![1]!])); gl.uniform4fv(at.turns!, moves.flatMap(m => m.turns)); gl.uniform1fv(at.amounts!, moves.map(m => m.amount));
    }
    gl.enable(gl.RASTERIZER_DISCARD); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, x.back);
    if (cut) {
      const { pieces: l } = cut; let done = 0, around = -1;
      for (let k = 0; k < l.length;) {
        const set = l[k]!, i = set % j.inner.count, o = (set - i) / j.inner.count; let end = k, many = 0; while (end < l.length && l[end] === set) { many += l[end + 2]!; end += 3; }
        if (o !== around) { gl.uniformMatrix4fv(at.outer!, false, outer.m, o * 16, 16); around = o; }
        gl.uniformMatrix4fv(at.inner!, false, j.inner.m, i * 16, 16); gl.bindBufferRange(gl.TRANSFORM_FEEDBACK_BUFFER, 0, into.buffer, done * 64, many * 64); gl.beginTransformFeedback(gl.POINTS); for (; k < end; k += 3) gl.drawArrays(gl.POINTS, l[k + 1]!, l[k + 2]!); gl.endTransformFeedback(); this.asked++; done += many;
      }
    } else for (let o = 0, k = 0; o < outer.count; o++) {
      gl.uniformMatrix4fv(at.outer!, false, outer.m, o * 16, 16);
      for (let i = 0; i < j.inner.count; i++, k++) { gl.uniformMatrix4fv(at.inner!, false, j.inner.m, i * 16, 16); gl.bindBufferRange(gl.TRANSFORM_FEEDBACK_BUFFER, 0, into.buffer, k * n * 64, n * 64); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, n); gl.endTransformFeedback(); this.asked++; }
    }
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, null); gl.disable(gl.RASTERIZER_DISCARD); gl.useProgram(was.program); gl.bindVertexArray(was.vao);
  }
  /** For tests and the trial: what the card has written. It waits for the card. */
  read(a: OnCard, count: number): Float32Array { const gl = this.made!.gl, out = new Float32Array(count * 16); gl.bindBuffer(gl.COPY_READ_BUFFER, a.buffer); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, out); gl.bindBuffer(gl.COPY_READ_BUFFER, null); return out; }
  private trial(): boolean {
    if (!this.make()) return false;
    const n = 8, m = new Float32Array(n * 16), q = new THREE.Matrix4(); for (let k = 0; k < n; k++) q.makeRotationFromEuler(new THREE.Euler(k, k * 0.7, k * 0.3)).setPosition(k * 30, -k * 7, k * 11).toArray(m, k * 16);
    const crowd: Crowd = { seats: seatsOf(m, Uint32Array.from({ length: n }, (_, k) => k * 3), null, 1, null, n), over: new Float32Array(new THREE.Matrix4().makeRotationY(0.5).setPosition(1, 2, 3).elements), own: null, size: 1.5, turn: 0.4, offset: 6, most: 1.5, far: 6, vary: 0.4, spin: 1, upright: false, lift: 2, moves: [] };
    const job: Job = { crowd, outer: null, inner: { m: new Float32Array(new THREE.Matrix4().makeScale(2, 3, 4).setPosition(5, 6, 7).elements), count: 1 }, look: null, order: null };
    const spots = { count: 2, at: Float32Array.from({ length: 2 * KNOTS * 4 }, (_, i) => i % 4 < 3 ? (i * 37) % 200 : i === 3 ? 1 : i === 23 ? -0.6 : i === 7 ? 1 : i % 20 === 11 ? 400 : 0) };
    return [[1, 2, 3, 4].map(k => moveOf(k, 12, 200, 30, 0.3 * k)), [awayOf(LEAN, 40, 250, spots, 1), awayOf(PUSH, 50, 250, spots, 1)]].every(moves => {
      crowd.moves = moves; const to = this.room(n); this.write(job, to); const got = this.read(to, n), want = matricesOf(job); this.drop(to); this.asked = 0; return got.every((v, i) => Math.abs(v - want[i]!) < 0.05);
    });
  }
  /** After each image. */
  end(): void { this.image++; if (this.image % 60) return; const gl = this.made?.gl; for (const [a, x] of this.lies) if (this.image - x.used > KEEP) { if (gl && !gl.isContextLost()) gl.deleteBuffer(x.buffer); this.lies.delete(a); } }
  private free(): void { const x = this.made; if (x && !x.gl.isContextLost()) { for (const l of [...this.lies.values(), ...this.streams]) x.gl.deleteBuffer(l.buffer); x.gl.deleteProgram(x.program); x.gl.deleteVertexArray(x.vao); x.gl.deleteTransformFeedback(x.back); } this.lies.clear(); this.streams.length = 0; this.made = null; }
  dispose(): void { this.free(); const gl = this.renderer?.getContext(); if (this.begun && gl && !gl.isContextLost()) gl.deleteProgram(this.begun); this.begun = null; this.able = null; }
}

// ── The same job on the processor ──
const A = new Float32Array(16), B = new Float32Array(16);
/** One matrix of a job: copy `o` around, part `i` inside, point `k`. */
export function matrixOf(j: Job, o: number, i: number, k: number, out: Float32Array, at: number): void {
  placeOf(j.crowd, k, A, 0); if (j.outer) { times(B, 0, j.outer.m, o * 16, A, 0); times(out, at, B, 0, j.inner.m, i * 16); } else times(out, at, A, 0, j.inner.m, i * 16);
  if (j.look) for (let c = 0; c < 3; c++) { const s = Math.hypot(out[at + c * 4]!, out[at + c * 4 + 1]!, out[at + c * 4 + 2]!); for (let r = 0; r < 3; r++) out[at + c * 4 + r] = j.look[c * 3 + r]! * s; }
}
/** All of them, as the card writes them. */
export function matricesOf(j: Job): Float32Array {
  const n = j.crowd.seats.count, outer = j.outer?.count ?? 1, out = new Float32Array(outer * j.inner.count * n * 16); let at = 0;
  for (let o = 0; o < outer; o++) for (let i = 0; i < j.inner.count; i++) for (let k = 0; k < n; k++, at += 16) matrixOf(j, o, i, j.order ? j.order[k]! : k, out, at);
  return out;
}
/** The card writes point after point for each part; everybody else counts part after part for each point. From the one number to the other. */
export function told(j: Job, drawn: number): number { const n = j.crowd.seats.count, k = drawn % n, set = (drawn - k) / n, i = set % j.inner.count, o = (set - i) / j.inner.count; return (o * n + (j.order ? j.order[k]! : k)) * j.inner.count + i; }
