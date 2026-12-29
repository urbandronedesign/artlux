// For each of 48³ cells of a thing: which shapes count there. The rest is never asked, and that is what makes many shapes quick.
//
// The way is that of Lipschitz Pruning (Barbier and others, Eurographics 2025), written anew from the idea, no code taken: a distance changes by no more than the way that one goes (times what it lies).
// So when two parts of a join are further apart in the middle of a cell than the softness and what both can change up to its corner, the one behind has no say in the whole cell.
// With groups it can be all that stood before, or a whole group. A cell may keep a shape too many, never one too few.
import * as THREE from 'three';
import { GROUP, GROUPS_AT, LEAF, type List } from './list.ts';
import { CELLS, shapesText } from './march.ts';

const text = () => `precision highp float; precision highp int; precision highp sampler2D;
layout(location = 0) out highp uvec4 ixsA; layout(location = 1) out highp uvec4 ixsB; layout(location = 2) out highp vec2 ixsC;
uniform int ixsMany; uniform vec3 ixsMid; uniform vec3 ixsHalf; uniform bool ixsAll; uniform float ixsLies;
${shapesText()}
uint bits[8]; float sd[5], sl[5]; bool sa[5]; int from[5]; int level; float R;
void drop(int a, int b) { for (int w = 0; w < 8; w++) { int x = clamp(a - w * 32, 0, 32), y = clamp(b - w * 32, 0, 32); if (y > x) bits[w] &= ~((y == 32 ? 0xffffffffu : (1u << uint(y)) - 1u) & ~((1u << uint(x)) - 1u)); } }
/** Shapes a to b meet what stands before them in the group that is open. */
void meet(float k, float lie, int a, int b, int how, float soft) {
  if (!sa[level]) { sd[level] = k; sl[level] = lie; sa[level] = true; return; }
  float x = how == 0 ? sd[level] : -sd[level], y = how == 2 ? -k : k, gap = soft + R * (sl[level] + lie) * 1.001 + R * 1e-3;
  if (y - x > gap) { drop(a, b); return; }
  if (x - y > gap) { drop(from[level], a); sd[level] = how == 1 ? -k : k; sl[level] = lie; return; }
  sd[level] = sdfJoin(how, sd[level], k, soft).x; sl[level] = max(sl[level], lie);
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec3 p = ixsMid + ixsHalf * ((vec3(at.x % ${CELLS}, at.y, at.x / ${CELLS}) + 0.5) * ${(2 / CELLS).toFixed(6)} - 1.0); R = length(ixsHalf) / ${CELLS}.0; ixsPad = R;
  for (int w = 0; w < 8; w++) { int n = clamp(ixsMany - w * 32, 0, 32); bits[w] = n == 32 ? 0xffffffffu : (1u << uint(n)) - 1u; }
  level = 0; sa[0] = false; sl[0] = 1.0;
  if (!ixsAll) {
    from[0] = 0; int group = 0; uint path = 0u;
    for (int i = 0; i <= 256 && i <= ixsMany; i++) {
      bool end = i == ixsMany; vec4 h = end ? vec4(0.0) : ixsRow(i * ${LEAF}); int g = int(h.z);
      if (g != group) {
        uint next = ixsPath(g); int keep = ixsBoth(path, next);
        for (int k = 0; k < 4 && level > keep; k++) {
          int id = int((path >> (24 - 8 * (level - 1))) & 255u), a = from[level]; float v = ixsWhole(id, sd[level], p), l = sl[level]; vec4 r = ixsRow(${GROUPS_AT} + id * ${GROUP});
          level--; meet(v, l, a, i, int(r.z) & 3, r.w);
        }
        for (int k = 0; k < 4 && level < 4; k++) { if (((next >> (24 - 8 * level)) & 255u) == 0u) break; level++; sa[level] = false; from[level] = i; }
        group = g; path = next;
      }
      if (end) break;
      float v = ixsOne(i, h, p); meet(v, ixsToo(i), i, i + 1, (int(h.x) >> 8) & 3, h.w);
    }
  }
  // Air: how far every place of the cell is at least from a wall, and how far its middle is. So a ray goes through it without asking a shape.
  float d = sa[0] ? sd[0] : 1e9; ixsC = ixsAll ? vec2(-1.0) : vec2(d / (sl[0] * 1.001) - R, d / ixsLies);
  ixsA = uvec4(bits[0], bits[1], bits[2], bits[3]); ixsB = uvec4(bits[4], bits[5], bits[6], bits[7]);
}`;

/** The cells of one thing on the graphics card. */
export interface Cells { target: THREE.WebGLRenderTarget; made: number }
/** What makes them: one for all things. */
export class CellMaker {
  readonly material: THREE.RawShaderMaterial;
  private readonly scene = new THREE.Scene(); private readonly eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private readonly mesh: THREE.Mesh; private asked = false;
  constructor() {
    this.material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: text(),
      uniforms: { ixsList: { value: null }, ixsMany: { value: 0 }, ixsMid: { value: new THREE.Vector3() }, ixsHalf: { value: new THREE.Vector3() }, ixsAll: { value: false }, ixsLies: { value: 1 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material); this.mesh.frustumCulled = false; this.scene.add(this.mesh); this.scene.matrixWorldAutoUpdate = false;
  }
  room(): Cells {
    const target = new THREE.WebGLRenderTarget(CELLS * CELLS, CELLS, { count: 3, format: THREE.RGBAIntegerFormat, type: THREE.UnsignedIntType, internalFormat: 'RGBA32UI', minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }), air = target.textures[2]!;
    air.format = THREE.RGFormat; air.type = THREE.FloatType; air.internalFormat = 'RG32F'; return { made: -1, target };
  }
  /** Is its program there? The driver makes it beside the picture. */
  ready(r: THREE.WebGLRenderer): boolean {
    if (!this.asked) { this.asked = true; r.compile(this.scene, this.eye); }
    return (r.properties.get(this.material) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() ?? true;
  }
  /** `all`: every cell keeps every shape, to compare. */
  run(r: THREE.WebGLRenderer, l: List, c: Cells, all = false): void {
    const u = this.material.uniforms, was = r.getRenderTarget(), auto = r.autoClear;
    u.ixsList!.value = l.texture; u.ixsMany!.value = l.shapes; (u.ixsMid!.value as THREE.Vector3).copy(l.mid); (u.ixsHalf!.value as THREE.Vector3).copy(l.half); u.ixsAll!.value = all; u.ixsLies!.value = l.lies;
    r.autoClear = false; r.setRenderTarget(c.target); try { r.render(this.scene, this.eye); } finally { r.setRenderTarget(was); r.autoClear = auto; u.ixsList!.value = null; }
    c.made = l.version;
  }
  dispose(): void { this.material.dispose(); this.mesh.geometry.dispose(); }
}
