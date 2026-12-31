// Sends pictures to the graphics card a piece at a time, before anybody sees them: a large one at once would hold up an image, and forty of them a second.
import * as THREE from 'three';

/** For one image. */ const EACH = 4e6;
interface Going { t: THREE.Texture; row: number }
const there = (r: THREE.WebGLRenderer, t: THREE.Texture): boolean => { const p = r.properties.get(t) as { __version?: number; __webglTexture?: unknown }; return !!p.__webglTexture && p.__version === t.version; };
const sizeOf = (t: THREE.Texture): { w: number; h: number } => { const i = t.image as { width?: number; height?: number } | null; return { w: i?.width ?? 0, h: i?.height ?? 0 }; };
const smooth = (t: THREE.Texture): boolean => t.generateMipmaps && t.minFilter !== THREE.NearestFilter && t.minFilter !== THREE.LinearFilter;

export class Sender {
  private readonly r: THREE.WebGLRenderer; private going: Going | null = null; private left = 0;
  constructor(r: THREE.WebGLRenderer) { this.r = r; }
  /** So much may be sent in this image. */
  begin(): void { this.left = EACH; }
  /** True: all of these are there. */
  send(all: Iterable<THREE.Texture>): boolean {
    if (this.going && !this.step()) return false;
    for (const t of all) {
      if (there(this.r, t) || !t.version || t.isRenderTargetTexture) continue;
      const { w, h } = sizeOf(t); if (!w || !h) continue;
      if (this.left <= 0) return false;
      const data = (t as THREE.DataTexture).isDataTexture, parts = w * h * 4 > EACH / 2 && Math.max(w, h) <= this.r.capabilities.maxTextureSize && !(t as THREE.CompressedTexture).isCompressedTexture && !(t as THREE.VideoTexture).isVideoTexture && !(t as THREE.CubeTexture).isCubeTexture && !t.mipmaps?.length
        && (data ? t.format === THREE.RGBAFormat && (t.type === THREE.HalfFloatType || t.type === THREE.UnsignedByteType) || t.type === THREE.UnsignedInt5999Type : typeof ImageBitmap !== 'undefined' && t.image instanceof ImageBitmap && t.format === THREE.RGBAFormat && t.type === THREE.UnsignedByteType);
      // One that cannot be cut goes alone.
      if (!parts) { if (this.left < EACH && w * h * 4 > this.left) return false; this.r.initTexture(t); this.left -= w * h * 4; continue; }
      // Its place first, empty. Who shares the picture with another may find it there already.
      const s = t.source, was = s.dataReady, many = this.r.info.memory.textures;
      s.dataReady = false; try { this.r.initTexture(t); } finally { s.dataReady = was; }
      if (this.r.info.memory.textures === many) continue;
      this.going = { t, row: 0 }; if (!this.step()) return false;
    }
    return true;
  }
  /** Somebody wants to see it now: the rest at once. */
  finish(): void { if (this.going) { this.left = Infinity; this.step(); this.left = 0; } }
  /** Something was sent in this image: shaders and first drawings wait for the next. */
  get used(): boolean { return this.left < EACH; }
  get busy(): THREE.Texture | null { return this.going?.t ?? null; }
  /** What is under way is a sky: who draws with one asks first whether it is there, so nobody must finish it. */
  get sky(): boolean { const t = this.going?.t as THREE.DataTexture | undefined; return !!t?.isDataTexture && t.type === THREE.HalfFloatType; }
  private step(): boolean {
    const g = this.going!, { t } = g, r = this.r, gl = r.getContext() as WebGL2RenderingContext, p = r.properties.get(t) as { __webglTexture?: WebGLTexture }, { w, h } = sizeOf(t);
    // It was thrown away meanwhile.
    if (!p.__webglTexture || !w) { this.going = null; return true; }
    const data = (t as THREE.DataTexture).isDataTexture ? (t.image as unknown as { data: ArrayBufferView }).data : null, nine = t.type === THREE.UnsignedInt5999Type, one = nine ? 4 : t.type === THREE.HalfFloatType ? 8 : 4;
    const rows = Math.min(h - g.row, Math.max(1, Math.floor(this.left / (w * one)))), type = nine ? gl.UNSIGNED_INT_5_9_9_9_REV : t.type === THREE.HalfFloatType ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, format = nine ? gl.RGB : gl.RGBA, state = r.state as THREE.WebGLState & { pixelStorei(name: number, value: number | boolean): void };
    if (this.left <= 0) return false;
    state.activeTexture(gl.TEXTURE0); state.bindTexture(gl.TEXTURE_2D, p.__webglTexture);
    state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!data && t.flipY); state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!data && t.premultiplyAlpha); state.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    state.pixelStorei(gl.UNPACK_ROW_LENGTH, w); state.pixelStorei(gl.UNPACK_SKIP_ROWS, g.row); state.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    try {
      if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, t.flipY ? h - g.row - rows : g.row, w, rows, format, type, data); else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, g.row, w, rows, format, type, t.image as ImageBitmap);
      g.row += rows; this.left -= rows * w * one;
      if (g.row >= h) { if (smooth(t)) gl.generateMipmap(gl.TEXTURE_2D); this.going = null; t.onUpdate?.(t); /* As three.js does after a whole one. */ }
    } finally { state.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); state.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); state.unbindTexture(); }
    return !this.going;
  }
  dispose(): void { this.going = null; }
}
/** So many bytes of these are not on the card yet. */
export const missing = (r: THREE.WebGLRenderer, all: Iterable<THREE.Texture>): number => { let n = 0; for (const t of all) if (t.version && !t.isRenderTargetTexture && !there(r, t)) { const { w, h } = sizeOf(t); n += w * h * 4; } return n; };
/** The pictures of these materials, each once. */
export function picturesOf(all: Iterable<THREE.Material>): Set<THREE.Texture> {
  const out = new Set<THREE.Texture>(), put = (v: unknown) => { if ((v as THREE.Texture | null)?.isTexture) out.add(v as THREE.Texture); };
  for (const m of all) { for (const k in m) put((m as unknown as Record<string, unknown>)[k]); for (const u of Object.values((m as THREE.ShaderMaterial).uniforms ?? {})) put(u?.value); }
  return out;
}
