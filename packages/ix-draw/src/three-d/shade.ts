// Where things come close to each other, less of the sky reaches them: the dark line under a rail, the foot of a rock. Found from the depth of the picture, at half its size.
import * as THREE from 'three';
import type { Ctx } from '../api.ts';
import { pass } from '../core/pass.ts';

const HEAD = `varying vec2 vUv; uniform sampler2D deep; uniform vec2 px; uniform mat4 back;
vec3 place(vec2 uv, float d) { vec4 p = back * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
vec3 place(vec2 uv) { return place(uv, textureLod(deep, uv, 0.0).r); }`;
export class Shade {
  /** `px` is a pixel of the whole picture. Each pixel looks around in its own turn, 16 in a square: the second pass takes them together. */
  private readonly find = pass(`${HEAD} uniform float reach, tall, wide;
void main() {
  // Half as large, a pixel lies between four of the depth: it takes one of them, or flat ground gets stripes.
  vec2 mid = (floor(vUv / px) + 0.5) * px; float d = textureLod(deep, mid, 0.0).r; gl_FragColor = vec4(1.0); if (d >= 1.0) return;
  vec3 p = place(mid, d), l = p - place(mid - vec2(px.x, 0.0)), r = place(mid + vec2(px.x, 0.0)) - p, b = p - place(mid - vec2(0.0, px.y)), t = place(mid + vec2(0.0, px.y)) - p;
  // The side that belongs to the same surface.
  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
  float size = min(reach * tall / (wide > 0.0 ? 1.0 : -p.z), 0.25); if (size < px.y * 1.5) return;
  ivec2 q = ivec2(gl_FragCoord.xy) & 3; float turn = float((q.x * 5 + q.y * 11 + q.x * q.y * 3) & 15) / 16.0, sum = 0.0;
  for (int i = 0; i < 14; i++) {
    float k = (float(i) + turn) / 14.0, a = (float(i) + turn * 6.2832) * 2.39996; vec2 at = mid + vec2(cos(a) * px.x / px.y, sin(a)) * size * k * k;
    if (at != clamp(at, 0.0, 1.0)) continue;
    at = (floor(at / px) + 0.5) * px; vec3 v = place(at) - p; float far = dot(v, v), up = dot(v, n) - reach * 0.012 + p.z * 0.0006;
    sum += max(0.0, up) / sqrt(far + 1e-4) * max(0.0, 1.0 - far / (reach * reach)) ;
  }
  float free = clamp(1.0 - sum / 14.0 * 2.6, 0.0, 1.0);
  // Far away it is smaller than a pixel, and is let go softly.
  gl_FragColor = vec4(mix(1.0, free, smoothstep(px.y * 1.5, px.y * 5.0, size)));
}`, { deep: { value: null }, px: { value: new THREE.Vector2() }, back: { value: new THREE.Matrix4() }, reach: { value: 60 }, tall: { value: 1 }, wide: { value: 0 } });
  private readonly lay = pass(`${HEAD} uniform sampler2D map, free; uniform float much, reach;
void main() {
  vec4 c = textureLod(map, vUv, 0.0); float d = textureLod(deep, vUv, 0.0).r; gl_FragColor = c; if (d >= 1.0) return;
  float z = place(vUv, d).z, sum = 0.0, all = 0.0;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec2 at = vUv + (vec2(x, y) - 1.5) * 2.0 * px; float w = max(1e-4, 1.0 - abs(place(at).z - z) / (reach * 0.25 - z * 0.004)); sum += textureLod(free, at, 0.0).r * w; all += w; }
  gl_FragColor = vec4(c.rgb * mix(1.0, sum / all, much), c.a);
}`, { map: { value: null }, free: { value: null }, deep: { value: null }, px: { value: new THREE.Vector2() }, back: { value: new THREE.Matrix4() }, much: { value: 1 }, reach: { value: 60 } });
  run(ctx: Ctx, from: THREE.Texture, deep: THREE.Texture, camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, w: number, h: number, much: number, reach: number): THREE.Texture {
    const half = ctx.step(Math.ceil(w / 2), Math.ceil(h / 2), {}), out = ctx.step(w, h, { half: true });
    for (const m of [this.find, this.lay]) { const u = m.uniforms; u.deep!.value = deep; (u.px!.value as THREE.Vector2).set(1 / w, 1 / h); (u.back!.value as THREE.Matrix4).copy(camera.projectionMatrixInverse); u.reach!.value = reach; }
    // How much of the height of the picture one unit takes, one unit before the eye.
    this.find.uniforms.tall!.value = camera.projectionMatrix.elements[5]! / 2; this.find.uniforms.wide!.value = +((camera as THREE.OrthographicCamera).isOrthographicCamera === true);
    ctx.pass(this.find, half);
    const u = this.lay.uniforms; u.map!.value = from; u.free!.value = half.texture; u.much!.value = much; ctx.pass(this.lay, out);
    for (const m of [this.find, this.lay]) for (const k of ['map', 'free', 'deep']) if (m.uniforms[k]) m.uniforms[k].value = null;
    return out.texture;
  }
  get steps(): THREE.Material[] { return [this.find, this.lay]; }
  dispose(): void { this.find.dispose(); this.lay.dispose(); }
}
