// How many bytes lie on the graphics card. The driver tells nobody, so what is asked of it is counted where it is asked: textures, targets and shapes, whoever makes them.
type Gl = WebGL2RenderingContext;
/** Of one pixel, by its format. Three parts lie there as four; what is not named here takes four bytes. */
const FORMATS = { 1: ['R8', 'R8UI', 'R8I'], 2: ['RG8', 'R16F', 'R16UI', 'DEPTH_COMPONENT16', 'RGB565', 'RGBA4', 'RGB5_A1'], 8: ['RGBA16F', 'RGB16F', 'RG32F', 'RGBA16UI', 'RGBA16I', 'DEPTH32F_STENCIL8'], 16: ['RGBA32F', 'RGB32F', 'RGBA32UI', 'RGBA32I'] };
const levels = (n: number, w: number, h: number, d = 1): number => { let all = 0; for (let k = 0; k < n; k++) all += Math.max(1, w >> k) * Math.max(1, h >> k) * d; return all; };

export class Bytes {
  private readonly lies = new Map<object, number>(); private sum = 0;
  get all(): number { return this.sum; }
  private put(o: object | null, bytes: number): void { if (!o) return; this.sum += bytes - (this.lies.get(o) ?? 0); this.lies.set(o, bytes); }
  private gone(o: object | null): void { if (!o) return; this.sum -= this.lies.get(o) ?? 0; this.lies.delete(o); }
  /** Another context, or the same after it was lost: nothing lies there. */
  empty(): void { this.lies.clear(); this.sum = 0; }
  private constructor(gl: Gl) {
    const G = gl, known = new Map(Object.entries(FORMATS).flatMap(([n, l]) => l.map(k => [(gl as unknown as Record<string, number>)[k]!, +n] as const))), each = (format: number): number => known.get(format) ?? 4;
    const own = gl as unknown as Record<string, (...a: never[]) => unknown>, after = (name: string, f: (...a: any[]) => void) => { const was = own[name]!; own[name] = function (this: Gl, ...a: never[]) { const r = was.apply(gl, a); f(...a); return r; }; };
    const flat = (at: number) => at === G.TEXTURE_2D ? gl.getParameter(G.TEXTURE_BINDING_2D) as object | null : at === G.TEXTURE_3D ? gl.getParameter(G.TEXTURE_BINDING_3D) as object | null : at === G.TEXTURE_2D_ARRAY ? gl.getParameter(G.TEXTURE_BINDING_2D_ARRAY) as object | null : gl.getParameter(G.TEXTURE_BINDING_CUBE_MAP) as object | null;
    after('texStorage2D', (at, n, f, w, h) => this.put(flat(at), levels(n, w, h) * each(f) * (at === G.TEXTURE_CUBE_MAP ? 6 : 1)));
    after('texStorage3D', (at, n, f, w, h, d) => this.put(flat(at), levels(n, w, h, d) * each(f)));
    // A film is laid there anew in each image, and always with the same size.
    after('texImage2D', (...a) => { const [at, level, f] = a as number[], from = a[5] as { videoWidth?: number; naturalWidth?: number; width?: number; videoHeight?: number; naturalHeight?: number; height?: number } | null, [w, h] = a.length > 6 ? [a[3], a[4]] : [from?.videoWidth || from?.naturalWidth || from?.width || 0, from?.videoHeight || from?.naturalHeight || from?.height || 0]; if (level === 0 && at === G.TEXTURE_2D) this.put(flat(at!), w * h * each(f!)); });
    after('renderbufferStorage', (_, f, w, h) => this.put(gl.getParameter(G.RENDERBUFFER_BINDING), w * h * each(f)));
    after('renderbufferStorageMultisample', (_, n, f, w, h) => this.put(gl.getParameter(G.RENDERBUFFER_BINDING), w * h * each(f) * Math.max(1, n)));
    after('bufferData', (at, what) => { const b = at === G.ARRAY_BUFFER ? gl.getParameter(G.ARRAY_BUFFER_BINDING) : at === G.ELEMENT_ARRAY_BUFFER ? gl.getParameter(G.ELEMENT_ARRAY_BUFFER_BINDING) : null; this.put(b, typeof what === 'number' ? what : what?.byteLength ?? 0); });
    for (const k of ['deleteTexture', 'deleteRenderbuffer', 'deleteBuffer']) after(k, o => this.gone(o));
  }
  private static readonly known = new WeakMap<Gl, Bytes>();
  static of(gl: Gl): Bytes { let b = Bytes.known.get(gl); if (!b) Bytes.known.set(gl, b = new Bytes(gl)); return b; }
}
