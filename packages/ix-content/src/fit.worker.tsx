// Opens the pictures and makes them smaller, beside the window: one of 4096 takes about a second.
import { CannotFit, fitModel, fitPicture } from './shrink.ts';
import type { Pixels, Tools } from './shrink.ts';
import type { FitAnswer, FitAsk } from './make-fit.tsx';

const say = (a: FitAnswer, give: Transferable[] = []) => (self as unknown as { postMessage(m: FitAnswer, t: Transferable[]): void }).postMessage(a, give);
let gl: WebGL2RenderingContext | null = null;
/** Read back from a texture: a 2D canvas gives other numbers where a picture is nearly clear. */
const opener = (colorSpaceConversion: 'none' | 'default') => async (bytes: Uint8Array): Promise<Pixels> => {
  const b = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>]), { premultiplyAlpha: 'none', colorSpaceConversion, imageOrientation: 'from-image' }), { width, height } = b;
  try {
    const g = gl ??= new OffscreenCanvas(1, 1).getContext('webgl2'); if (!g) throw new CannotFit('This PC cannot do it: its graphics did not start.');
    if (Math.max(width, height) > (g.getParameter(g.MAX_TEXTURE_SIZE) as number)) throw new CannotFit('A picture in it is too large for this PC. Save it smaller first.');
    const t = g.createTexture(), f = g.createFramebuffer(), data = new Uint8Array(width * height * 4);
    g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, b); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
    const good = g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE; if (good) g.readPixels(0, 0, width, height, g.RGBA, g.UNSIGNED_BYTE, data); const bad = !good || g.getError() !== g.NO_ERROR || g.isContextLost();
    g.deleteFramebuffer(f); g.deleteTexture(t); if (bad) throw new CannotFit('A picture in it is too large for this PC. Save it smaller first.');
    return { width, height, data };
  } finally { b.close(); }
};
async function jpeg(p: Pixels): Promise<Uint8Array> {
  const c = new OffscreenCanvas(p.width, p.height); c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
  return new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 })).arrayBuffer());
}
self.onmessage = async (e: MessageEvent<FitAsk>) => {
  const { bytes, size, role, model } = e.data;
  try {
    // As the piece shows them: a model gives its pictures without a colour profile, a picture alone is seen through it.
    const tools: Tools = { open: opener(model || role !== 'colour' ? 'none' : 'default'), jpeg }, is = model ? await fitModel(bytes, size, tools, (done, total) => say({ done, total })) : (await fitPicture(bytes, size, role, tools))?.is ?? null;
    if (is) say({ ok: true, is }, [is.buffer]); else say({ ok: false, reason: 'Its pictures are not larger than this.' });
  } catch (x) { say({ ok: false, reason: x instanceof CannotFit ? x.message : x instanceof RangeError ? 'This PC has not enough memory for it.' : `It cannot be made smaller: ${x instanceof Error ? x.message : String(x)}` }); }
};
