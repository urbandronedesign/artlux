// What the painter asks the card for, with a card that only counts. What it draws is compared elsewhere (pictures.mts).
import './hook.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
const { Painter } = await import('../src/page/gl.ts');

/** Every word of it answers: a constant with its own name, a function with a new thing. */
function card() {
  const made: Record<string, number> = {}, gl = new Proxy({} as Record<string, unknown>, { get: (_, k: string) => (/^[A-Z0-9_]+$/.test(k) ? k : (..._a: unknown[]) => {
    const what = /^(create|delete)(Texture|Renderbuffer|Framebuffer)$/.exec(k); if (what) made[what[2]!] = (made[what[2]!] ?? 0) + (what[1] === 'create' ? 1 : -1);
    return k === 'checkFramebufferStatus' ? 'FRAMEBUFFER_COMPLETE' : {};
  }) });
  return { gl: gl as unknown as WebGL2RenderingContext, made };
}
const lay = { pin: { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] }, bezier: null, soft: [0, 0, 0, 0], blendGamma: 2.2 } as never, machine = { gamma: 1, gain: [1, 1, 1], lift: [0, 0, 0] } as never;
test('projectors of two sizes do not make their buffers new at every picture, and what no window has any more goes', () => {
  const { gl, made } = card(), paint = new Painter(gl), tex = paint.texture(64, 64), piece = { ...lay as object, id: 'p', surface: 's', opacity: 0.5, mask: null, crop: [0, 0, 1, 1] } as never;
  const image = () => { for (const [w, h] of [[640, 360], [800, 600]] as const) { paint.warp('a', tex, lay, machine, null, w, h); paint.stack('b', [{ p: piece, tex }], machine, w, h); } };
  const before = { Renderbuffer: 0, ...made }; image(); const once = { ...made }; image(); image();
  assert.deepEqual(made, once);
  paint.sizes([{ w: 800, h: 600 }]); paint.sizes([]); assert.deepEqual(made, before);
});
