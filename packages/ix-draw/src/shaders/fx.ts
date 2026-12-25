// A row of GLSL and the pins of the contract make a node.
import { DRAW } from '@artlux/ix-contracts';
import type * as THREE from 'three';
import type { Maker } from '../api.ts';
import { declare, empty, give, HEAD, id, material, MIDDLE, nothing, pinsOf, ready, run } from './pass.ts';
import type { Input, Uniforms } from './pass.ts';

export interface Fx {
  use: string; /** `vec4 pixel(vec2 uv)`: a colour as on the screen, not premultiplied. The pins are uniforms. */ glsl: string;
  /** More of the code, and what its uniforms are for this image. */ extra?: string; more?(input: Input): Record<string, unknown>;
}
export interface Simple { m: THREE.RawShaderMaterial; none: THREE.Texture }
/** `cover` reads a picture of another shape over the whole of this one, without stretching it; what is too much on one side is cut. */
const SAMPLE = `
vec4 at(sampler2D t, vec2 p) { return ixSeen(texture(t, p)); }
vec4 cover(sampler2D t, vec2 size, vec2 p) { if (size.x < 1.0) return vec4(0.0); float a = (size.x / size.y) / (resolution.x / resolution.y); return ixSeen(texture(t, 0.5 + (p - 0.5) * (a > 1.0 ? vec2(1.0 / a, 1.0) : vec2(1.0, a)))); }
`;
export const full = (use: string): string => `artlux/${use}@1`;

export function simple(fx: Fx): Maker<Simple> {
  const use = full(fx.use), pins = pinsOf(use), pictures = pins.filter(p => p.kind === 'picture');
  const code = `${HEAD}${MIDDLE}${declare(pins)}\n${fx.extra ?? ''}\n${pictures.length ? SAMPLE : ''}${fx.glsl}\nvoid main() { ixGive(ixSent(pixel(uv))); }`;
  return {
    use,
    make: ctx => ({ m: ctx.own(material(ctx, code, {}, fx.use)), none: nothing(ctx) }),
    update() {},
    gives: () => null, // its picture is what `draw` made
    draw(ctx, s, input, into) {
      const u = s.m.uniforms as Uniforms;
      give(ctx, s.none, u, pins, input);
      if (!ready(ctx, s.m)) return;
      if (DRAW[use]!.in[0]!.kind === 'picture' && pictures.every(p => (u[`${id(p.name)}_size`]!.value as number[])[0] === 0)) return empty(ctx, into);
      for (const [k, v] of Object.entries(fx.more?.(input) ?? {})) (u[k] ??= { value: v }).value = v;
      run(ctx, s.m, into);
    },
  };
}
