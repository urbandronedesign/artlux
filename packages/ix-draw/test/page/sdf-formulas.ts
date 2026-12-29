// Each formula on the card (GLSL) and on the processor (TypeScript) at the same 10,000 places; the card writes into a float picture.
import { SHAPES, SKINS, SPACES, joinDistance, last, sdfGlsl } from '../../src/sdf/formulas/index.ts';
import { NOUGHT, SHAPE_CASES, SKIN_CASES, SPACE_CASES, random, type Case } from './sdf-formulas-cases.ts';

const N = 100, canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2')!;
if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('No float target.');
const compile = (type: number, src: string): WebGLShader => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? ''); return s; };
function program(): WebGLProgram {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(float(gl_VertexID & 1) * 4.0 - 1.0, float(gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }'));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float;
${sdfGlsl()}
uniform sampler2D P; uniform vec4 a, b; uniform int kind, what; out vec4 o;
void main() {
  vec4 q = texelFetch(P, ivec2(gl_FragCoord.xy), 0);
  if (what == 0) o = vec4(sdfShape(kind, q.xyz, a, b), 0.0, 0.0, 1.0);
  else if (what == 1) o = vec4(sdfSpace(kind, q.xyz, a, b), 1.0);
  else if (what == 2) o = vec4(sdfSkin(kind, q.w, q.xyz, a, b), 0.0, 0.0, 1.0);
  else o = vec4(sdfJoin(kind, q.x, q.y, a.x), 0.0, 1.0);
}`));
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? '');
  return p;
}

(window as any).ready = Promise.resolve();
(window as any).compare = () => {
  const t0 = performance.now(), p = program(), built = performance.now() - t0;
  gl.useProgram(p); gl.viewport(0, 0, N, N); canvas.width = canvas.height = N;
  const texture = (data: Float32Array | null): WebGLTexture => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, N, 0, gl.RGBA, gl.FLOAT, data); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); return t; };
  const out = texture(null), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out, 0);
  const r = random(5), points = new Float32Array(N * N * 4);
  for (let i = 0; i < points.length; i++) points[i] = (r() * 2 - 1) * (i % 4 === 3 ? 1 : 2.5);
  // Also the places where things go wrong: the origin and the axes.
  points.set([0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, 0, 0, -1, 0]);
  texture(points);
  const got = new Float32Array(N * N * 4), rows: { name: string; worst: number; bad: number; first: string }[] = [];
  const draw = (what: number, kind: number, c: Case): Float32Array => {
    const u = (n: string) => gl.getUniformLocation(p, n);
    gl.uniform1i(u('what'), what); gl.uniform1i(u('kind'), kind); gl.uniform4f(u('a'), ...c[0]); gl.uniform4f(u('b'), ...c[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, N, N, gl.RGBA, gl.FLOAT, got); return got;
  };
  const row = (name: string, what: number, kind: number, cases: Case[], size: number, ts: (x: number, y: number, z: number, w: number, c: Case) => readonly number[], /** Here the other sign is right too. */ seam: (x: number, z: number, c: Case, j: number) => boolean = () => false): void => {
    let worst = 0, bad = 0, first = '';
    for (const c of cases) {
      // The card gets 32-bit settings, so the processor gets the same ones.
      const f: Case = [c[0].map(Math.fround) as any, c[1].map(Math.fround) as any];
      draw(what, kind, c);
      for (let i = 0; i < N * N; i++) {
        const k = i * 4, want = ts(points[k]!, points[k + 1]!, points[k + 2]!, points[k + 3]!, f);
        for (let j = 0; j < size; j++) {
          const have = got[k + j]!, w = want[j]!, d = Math.abs(have - w) / Math.max(1, Math.abs(w));
          if (!(d <= 2e-4) && !(Math.abs(w) >= 1e8 && have === Math.fround(w)) && !(Math.abs(have + w) <= 2e-4 * Math.max(1, Math.abs(w)) && seam(points[k]!, points[k + 2]!, f, j))) { bad++; first ||= `[${c[0]}] at ${[...points.slice(k, k + 4)]}: card ${have}, processor ${w}`; } else worst = Math.max(worst, d);
        }
      }
    }
    rows.push({ name, worst, bad, first });
  };
  // A place just between two copies of a ring that is not mirrored belongs to both: rounding decides.
  const onSeam = (x: number, z: number, [a]: Case, j: number): boolean => { const t = Math.atan2(z, x) * Math.max(1, Math.round(a[0])) / (2 * Math.PI); return j === 2 && a[3] >= 0.5 && Math.abs(Math.abs(t - Math.trunc(t)) - 0.5) < 1e-5; };
  for (const f of SHAPES) row(`shape ${f.name}`, 0, f.kind, [...SHAPE_CASES[f.name]!, NOUGHT], 1, (x, y, z, _w, [a, b]) => [f.ts(x, y, z, a, b)]);
  for (const f of SPACES) row(`space ${f.name}`, 1, f.kind, [...SPACE_CASES[f.name]!, NOUGHT], 3, (x, y, z, _w, [a, b]) => f.ts(x, y, z, a, b), f.name === 'ring' ? onSeam : undefined);
  for (const f of SKINS) row(`skin ${f.name}`, 2, f.kind, [...SKIN_CASES[f.name]!, NOUGHT], 1, (x, y, z, d, [a, b]) => [f.ts(d, x, y, z, a, b)]);
  for (const [mode, name] of ['melt', 'cut', 'intersect'].entries()) row(`join ${name}`, 3, mode, [[[0, 0, 0, 0], [0, 0, 0, 0]], [[0.3, 0, 0, 0], [0, 0, 0, 0]], [[2, 0, 0, 0], [0, 0, 0, 0]]], 2, (x, y, _z, _w, [a]) => { const d = joinDistance(mode, x, y, a[0]); return [d, last.share]; });
  // A kind that is not there changes nothing.
  const none = [draw(0, 0, NOUGHT)[0]!, draw(1, 0, NOUGHT)[4]!, draw(2, 99, NOUGHT)[3]!];
  return { rows, none, built, error: gl.getError(), card: String(gl.getParameter((gl.getExtension('WEBGL_debug_renderer_info') as any)?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)) };
};
