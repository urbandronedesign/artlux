// Pictures in between and pictures of nodes: taken from a pool by size, because making one costs more than drawing into it.
import * as THREE from 'three';

export interface Want { half?: boolean; mips?: boolean }
/** What nobody uses is kept this long, and never more than this together: who drags the size of a picture leaves a set of targets behind at every step. */
const KEEP_MS = 4000, KEEP_BYTES = 128e6, name = (w: number, h: number, o: Want) => `${w}x${h}${o.half ? 'h' : ''}${o.mips ? 'm' : ''}`;
interface Free { t: THREE.WebGLRenderTarget; since: number; bytes: number }

export class Targets {
  private readonly free = new Map<string, Free[]>();
  private readonly names = new Map<THREE.WebGLRenderTarget, string>();
  private readonly lent: THREE.WebGLRenderTarget[] = [];
  /** Of all that lie in the pool. */ private bytes = 0;
  private readonly most: number;
  constructor(most = KEEP_BYTES) { this.most = most; }
  take(w: number, h: number, o: Want = {}): THREE.WebGLRenderTarget {
    const n = name(w, h, o), old = this.free.get(n)?.pop();
    if (old) { this.bytes -= old.bytes; return old.t; }
    const t = new THREE.WebGLRenderTarget(w, h, { type: o.half ? THREE.HalfFloatType : THREE.UnsignedByteType, colorSpace: THREE.NoColorSpace, depthBuffer: false, generateMipmaps: !!o.mips, minFilter: o.mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, anisotropy: o.mips ? 8 : 1 });
    this.names.set(t, n);
    return t;
  }
  give(t: THREE.WebGLRenderTarget | null | undefined): void {
    const n = t && this.names.get(t);
    if (!n) return; t!.scissorTest = false;
    let l = this.free.get(n); if (!l) this.free.set(n, l = []);
    if (l.some(x => x.t === t)) return;
    const bytes = weight(t); this.bytes += bytes; l.push({ t, since: performance.now(), bytes });
  }
  /** Until the end of this image. */
  step(w: number, h: number, o?: Want): THREE.WebGLRenderTarget { const t = this.take(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), o); this.lent.push(t); return t; }
  /** How many are lent: who has drawn its picture gives back what it took since then, and the next picture is made in the same ones. At 4K one step is 66 MB. */
  get lentNow(): number { return this.lent.length; }
  back(since: number): void { for (const t of this.lent.splice(since)) { this.used.add(t); this.give(t); } }
  /** This step has been read for the last time. Nothing happens for a texture that is no step. */
  done(x: THREE.Texture): void { const k = this.lent.findLastIndex(t => t.texture === x); if (k >= 0) { const [t] = this.lent.splice(k, 1); this.used.add(t!); this.give(t); } }
  private readonly used = new Set<THREE.WebGLRenderTarget>();
  /** The steps of this image come back: the next one needs them again, so they do not count as left over. */
  end(): void {
    this.back(0); let steps = 0; const now = new Set(this.used); this.used.clear(); for (const t of now) if (this.names.has(t)) steps += weight(t);
    if (this.bytes <= this.most + steps) return;
    const old = [...this.free.values()].flat().filter(x => !now.has(x.t)).sort((a, b) => a.since - b.since), gone = new Set<Free>();
    for (const x of old) { if (this.bytes <= this.most + steps) break; gone.add(x); this.drop(x); }
    this.keep(x => !gone.has(x));
  }
  sweep(): void { const now = performance.now(); this.keep(x => { if (now - x.since < KEEP_MS) return true; this.drop(x); return false; }); }
  private drop(x: Free): void { this.bytes -= x.bytes; x.t.dispose(); this.names.delete(x.t); }
  private keep(f: (x: Free) => boolean): void { for (const [n, l] of this.free) { const k = l.filter(f); if (k.length) this.free.set(n, k); else this.free.delete(n); } }
  dispose(): void { for (const t of this.names.keys()) t.dispose(); this.names.clear(); this.free.clear(); this.lent.length = 0; this.bytes = 0; }
}
export const weight = (t: THREE.WebGLRenderTarget): number => t.width * t.height * (t.texture.type === THREE.HalfFloatType ? 8 : 4) * (t.texture.generateMipmaps ? 4 / 3 : 1);
