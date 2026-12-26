// VideoIn: the picture of a camera of this PC. The app opens it and sends its newest picture (ix-scene link-parts.ts); here it fills the picture of the node, turned round as in a mirror if one wants.
import { VIDEO_IN } from '@artlux/ix-contracts';
import type { Picture } from '@artlux/ix-contracts';
import type { Maker } from '../api.ts';
import { empty, HEAD, material, nothing, ready, run } from './pass.ts';
import type { Simple } from './fx.ts';

const CODE = `${HEAD}uniform sampler2D seen; uniform vec2 size; uniform bool mirror;
void main() { vec2 p = uv; if (mirror) p.x = 1.0 - p.x; float a = (size.x / size.y) / (resolution.x / resolution.y); p = 0.5 + (p - 0.5) * (a > 1.0 ? vec2(1.0 / a, 1.0) : vec2(1.0, a)); ixOut = vec4(texture(seen, p).rgb, 1.0); }`;
export const videoIn: Maker<Simple> = {
  use: VIDEO_IN, moves: true,
  make: ctx => { const none = nothing(ctx); return { m: ctx.own(material(ctx, CODE, { seen: { value: none }, size: { value: [1, 1] }, mirror: { value: true } }, 'video-in')), none }; },
  update() {},
  gives: () => null,
  draw(ctx, s, input, into) {
    // Not a picture of the document: those know only senders. What is wrong with a camera the graph says, on this node.
    const t = ctx.picture({ kind: 'live', from: 'camera', source: String(ctx.set.Camera ?? '').trim() } as unknown as Picture);
    if (!t) return empty(ctx, into);
    if (!ready(ctx, s.m)) return;
    const u = s.m.uniforms; u.seen!.value = t.texture; u.size!.value = [t.width, t.height]; u.mirror!.value = input.Mirror !== false;
    run(ctx, s.m, into);
  },
};
