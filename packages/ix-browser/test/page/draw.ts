// The painter alone, in a hidden window: pictures.mts gives it the cases that the native engine gets, and compares.
import { layOf, machineOf } from '../../src/child.ts';
import { read } from '../../src/pieces.ts';
import { Painter, plain } from '../../src/page/gl.ts';
import type { BakedMap, Tex } from '../../src/page/gl.ts';

const canvas = new OffscreenCanvas(16, 16), gl = canvas.getContext('webgl2', { alpha: false, antialias: false })!, paint = new Painter(gl), text = async (px: Uint8Array) => { const r = new FileReader(); await new Promise(ok => { r.onload = ok; r.readAsDataURL(new Blob([px as Uint8Array<ArrayBuffer>])); }); return (r.result as string).split(',')[1]!; };
const load = async (url: string) => { const b = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }), t = paint.texture(b.width, b.height); paint.put(t, b); return t; };
const bytes = async (url: string) => (await fetch(url)).arrayBuffer();

export interface Case { name: string; output: Record<string, unknown>; pieces?: Record<string, unknown>[]; baked?: { w: number; h: number; uv: string; alpha?: { w: number; h: number; file: string } } }
Object.assign(window, {
  adapter: () => gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')!.UNMASKED_RENDERER_WEBGL),
  async draw(job: { width: number; height: number; picture: string; cases: Case[] }) {
    const { width: w, height: h } = job, main = await load(job.picture), files = new Map<string, Tex>(), out: { name: string; rgba: string; why?: object }[] = [];
    for (const c of job.cases) {
      for (const p of c.pieces ?? []) { const f = p.picture as string; if (!files.has(f)) files.set(f, await load(f)); p.surfaceId = f; }
      const r = read(c as never, s => files.has(s)), m = machineOf(c.output);
      if (r?.pieces) { const all = r.pieces.map(p => ({ p, tex: files.get(p.surface)! })); if (all.length === 1 && plain(all[0]!.p)) paint.warp(c.name, all[0]!.tex, all[0]!.p, m, null, w, h); else paint.stack(c.name, all, m, w, h); }
      else if (c.baked) { const b: BakedMap = paint.bakedMap(c.baked.w, c.baked.h, new Float32Array(await bytes(c.baked.uv)), c.baked.alpha ? { w: c.baked.alpha.w, h: c.baked.alpha.h, px: new Uint8Array(await bytes(c.baked.alpha.file)) } : null); paint.baked(c.name, main, b, layOf(c.output), m, r?.mask ?? null, w, h); }
      else paint.warp(c.name, main, layOf(c.output), m, r?.mask ?? null, w, h);
      out.push({ name: c.name, rgba: await text(paint.read(w, h)), ...r && { why: r.why } });
    }
    if (gl.getError()) throw new Error('WebGL has an error');
    return out;
  },
  ready: () => true,
});
