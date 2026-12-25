// Pictures for the code of a scene, on its inputs: each a THREE.Texture as from a file, so `material.map = inputs.Film` shows it right.
// Those between our nodes are coded for a screen and premultiplied (ix-draw, api.ts), which no material of three.js knows.
import * as THREE from 'three';
import type { Picture } from '@artlux/ix-contracts';
import type { Ctx } from '@artlux/ix-draw/api';
import type { Pictures } from './pictures.ts';

/** The pictures of one node, by the name of the input. */
export type Copies = Map<string, { target: THREE.WebGLRenderTarget; from: THREE.Texture | null; version: number | undefined }>;
export const freeCopies = (all: Copies): void => { for (const c of all.values()) c.target.dispose(); all.clear(); };
/** Is something in it that a node of the patch draws? */
export const holdsScene = (p: Picture | null | undefined, deep = 0): boolean => !!p && deep < 32 && (p.kind === 'scene' || p.kind === 'mix' && (holdsScene(p.a, deep + 1) || holdsScene(p.b, deep + 1)) || p.kind === 'placed' && holdsScene(p.picture, deep + 1) || p.kind === 'stack' && p.layers.some(l => holdsScene(l.picture, deep + 1)));

export class Lender {
  private readonly pictures: Pictures;
  /** The card codes the colours again when it writes into an sRGB target, so nothing is lost between. */
  private readonly decode = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { map: { value: null } }, vertexShader: 'in vec3 position; in vec2 uv; out vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'precision highp float; uniform sampler2D map; in vec2 at; out vec4 c; void main() { vec4 t = texture(map, at); vec3 s = t.a > 0.0 ? min(t.rgb / t.a, 1.0) : vec3(0.0); c = vec4(mix(s / 12.92, pow((s + 0.055) / 1.055, vec3(2.4)), step(0.04045, s)), t.a); }' });
  constructor(pictures: Pictures) { this.pictures = pictures; }
  give(ctx: Ctx, copies: Copies, name: string, p: Picture): THREE.Texture | null {
    if (p.kind === 'image' || p.kind === 'film' || p.kind === 'live') return this.pictures.single(p, text => ctx.problem(text))?.texture ?? null;
    const t = ctx.picture(p, { mips: true });
    if (!t) return null;
    let c = copies.get(name);
    if (!c || c.target.width !== t.width || c.target.height !== t.height) {
      c?.target.dispose();
      const target = new THREE.WebGLRenderTarget(t.width, t.height, { depthBuffer: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });
      Object.assign(target.texture.userData, { width: t.width, height: t.height });
      copies.set(name, c = { target, from: null, version: undefined });
    }
    if (c.from !== t.texture || t.version === undefined || c.version !== t.version) { this.decode.uniforms.map!.value = t.texture; ctx.pass(this.decode, c.target); c.from = t.texture; c.version = t.version; }
    return c.target.texture;
  }
  dispose(): void { this.decode.dispose(); }
}
