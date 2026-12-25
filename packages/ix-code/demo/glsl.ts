// A stand-in for the page that draws shaders (ix-draw): enough to see one move, and to get a fault with its line.
import { shaderPins } from '@artlux/ix-contracts';
import type { CodeProblem } from '../src/index.tsx';

const HEAD = '#version 300 es\nprecision highp float;\nuniform vec2 resolution; uniform float time; in vec2 uv; out vec4 fragColour;\nvec2 middle(vec2 p) { return (p - 0.5) * vec2(resolution.x / resolution.y, 1.0); }\n', LINES = HEAD.split('\n').length - 1;
export class Glsl {
  private readonly gl = document.createElement('canvas').getContext('webgl2', { preserveDrawingBuffer: true })!;
  private program: WebGLProgram | null = null; private code = ''; private told = '';
  problems: CodeProblem[] = []; onProblems: () => void = () => {}; made = 0;
  private part(type: number, text: string) { const s = this.gl.createShader(type)!; this.gl.shaderSource(s, text); this.gl.compileShader(s); return s; }
  load(code: string): void {
    if (code === this.told) return;
    this.told = code; this.problems = [];
    const g = this.gl, f = this.part(g.FRAGMENT_SHADER, HEAD + code);
    if (!g.getShaderParameter(f, g.COMPILE_STATUS)) this.problems = [...(g.getShaderInfoLog(f) ?? '').matchAll(/ERROR: \d+:(\d+): (.*)/g)].map(m => ({ message: m[2]!, line: Number(m[1]) - LINES }));
    else { const p = g.createProgram(); g.attachShader(p, this.part(g.VERTEX_SHADER, '#version 300 es\nout vec2 uv; void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }')); g.attachShader(p, f); g.linkProgram(p); this.program = p; this.code = code; this.made++; }
    this.onProblems();
  }
  draw(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const g = this.gl, p = this.program, at = (n: string) => g.getUniformLocation(p!, n);
    ctx.clearRect(0, 0, w, h); if (!p) return;
    g.canvas.width = w; g.canvas.height = h; g.viewport(0, 0, w, h); g.useProgram(p); g.uniform1f(at('time'), performance.now() / 1000); g.uniform2f(at('resolution'), w, h);
    for (const { name, value: v } of shaderPins(this.code)) { const l = at(name.replaceAll(' ', '_')), o = v as { r: number; g: number; b: number; x: number; y: number }; if (typeof v === 'number') g.uniform1f(l, v); else if (typeof v === 'boolean') g.uniform1i(l, +v); else if (v && 'r' in o) g.uniform3f(l, o.r, o.g, o.b); else if (v && 'x' in o) g.uniform2f(l, o.x, o.y); }
    g.drawArrays(g.TRIANGLES, 0, 3); ctx.drawImage(g.canvas, 0, 0);
  }
}
