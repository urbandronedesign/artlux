import * as THREE from 'three';
import { eachVenueMesh } from './projectorBake';

// THE PLANNED PICTURE ON A MODEL, as a map: which place of the picture each pixel of a placed projector shows, and how much of
// its light it may give, so that overlaps on the model are as bright as the rest (packages/projection/src/wrap.ts says why).
//
// Made like the map of a calibration file (projectorBake.ts, which has the reasons for a WebGL renderer of its own and for a pass
// instead of rays), but from the PLANNED place, and it is never exported or counted as a calibration. Two passes: the
// distance to the venue from every projector, then for each one the uv of its model and its share. The share of a projector is its
// distance to the edge of its picture against that of every neighbour that really reaches this point: the depth maps know
// which one is in the shadow of a column, and there the other gives all the light.

export interface WrapJob {
  id: string;
  /** beamMatrix(..., gpu = false) from the place where the picture was fitted. */
  viewProj: number[];
  modelId: string;
  aspect: number;
  /** stacks(): projectors of one number add up, the numbers share. */
  stack: number;
}
export interface WrapMap {
  w: number; h: number;
  /** w*h*4, BOTTOM row first: u, v (up), share of the light 0..1, 1 where the model is. */
  data: Float32Array;
  texture: THREE.DataTexture;
}

/** One depth map each, and a WebGL stage promises 16. */
export const MAX_WRAPS = 15;
const DEPTH_BIAS = 0.03;   // metres, and what one texel covers on a slant on top

class GivenCamera extends THREE.Camera { updateProjectionMatrix(): void { /* the matrix is the projector's own: projectorBake.ts */ } }

const VERT = /* glsl */`varying vec3 vAt; varying vec2 vUvAt; void main() { vec4 q = modelMatrix * vec4(position, 1.0); vAt = q.xyz; vUvAt = uv; gl_Position = projectionMatrix * viewMatrix * q; }`;
const depthMaterial = () => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, toneMapped: false,
  vertexShader: 'varying float vFar; void main() { gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); vFar = gl_Position.w; }',
  fragmentShader: 'precision highp float; varying float vFar; void main() { gl_FragColor = vec4(vFar, 0.0, 0.0, 1.0); }',
});

function wrapMaterial(jobs: WrapJob[], self: number, depths: THREE.Texture[], texel: number): THREE.ShaderMaterial {
  // Only those that show the same model share its light.
  const near = jobs.map((j, i) => ({ j, i })).filter(({ j }) => j.modelId === jobs[self].modelId), groups = [...new Set(near.map(({ j }) => j.stack))];
  const uniforms: Record<string, { value: unknown }> = { uTurn: { value: 0 }, uWears: { value: 0 } };
  for (const { j, i } of near) { uniforms[`uM${i}`] = { value: new THREE.Matrix4().fromArray(j.viewProj) }; uniforms[`uD${i}`] = { value: depths[i] }; }
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, toneMapped: false, uniforms, vertexShader: VERT,
    fragmentShader: /* glsl */`
precision highp float; varying vec3 vAt; varying vec2 vUvAt; uniform float uTurn, uWears;
${near.map(({ i }) => `uniform mat4 uM${i}; uniform sampler2D uD${i};`).join('\n')}
// How far inside its picture the point lies, 0 at the frame; 0 too where something nearer stands in its light.
float reach(mat4 m, sampler2D d, bool self, vec3 dx, vec3 dy) {
  vec4 c = m * vec4(vAt, 1.0); if (c.w < 1e-4 || c.z < -c.w) return 0.0;
  vec2 p = c.xy / c.w * 0.5 + 0.5; if (p.x <= 0.0 || p.x >= 1.0 || p.y <= 0.0 || p.y >= 1.0) return 0.0;
  if (!self) {
    vec2 a = vec2((m * vec4(dx, 0.0)).w, (m * vec4(dy, 0.0)).w);   // how fast the distance changes over this pixel
    float seen = texture2D(d, p).r; if (seen > 0.0 && c.w > seen + ${DEPTH_BIAS.toFixed(3)} + ${(texel * 2).toFixed(6)} * c.w + 2.0 * (abs(a.x) + abs(a.y))) return 0.0;
  }
  return max(1e-5, min(p.x, 1.0 - p.x) * min(p.y, 1.0 - p.y));
}
void main() {
  vec2 q = uTurn > 0.5 ? vec2(vUvAt.x, 1.0 - vUvAt.y) : vUvAt; vec3 dx = dFdx(vAt), dy = dFdy(vAt);
  if (uWears < 0.5 || q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) { gl_FragColor = vec4(0.0); return; }
  float ${groups.map((g) => `g${g} = 0.0`).join(', ')};
  ${near.map(({ j, i }) => `g${j.stack} = max(g${j.stack}, reach(uM${i}, uD${i}, ${i === self}, dx, dy));`).join('\n  ')}
  // The whole stack has one share, so the machines of a stack fade together and add up.
  gl_FragColor = vec4(q, clamp(g${jobs[self].stack} / max(${groups.map((g) => `g${g}`).join(' + ')}, 1e-6), 0.0, 1.0), 1.0);
}`,
  });
}

/** Null: no float targets on this graphics card. `venue`: what stands there, `turned`: models whose own uv counts from the top. */
export function bakeWraps(jobs: WrapJob[], venue: ReadonlyArray<{ id: string; object: THREE.Object3D }>, turned: (id: string, g: THREE.BufferGeometry) => boolean): Map<string, WrapMap> | null {
  const list = jobs.slice(0, MAX_WRAPS), out = new Map<string, WrapMap>();
  if (!list.length) return out;
  // Every pixel of a full HD machine; a large rig gets by with less, because each map is w * h * 16 bytes, twice.
  const w = list.length > 6 ? 1280 : 1920, size = (j: WrapJob): [number, number] => [w, Math.round(w / j.aspect)];
  const trash: Array<{ dispose(): void }> = [], make = (n: [number, number], format: THREE.PixelFormat) => {
    const rt = new THREE.WebGLRenderTarget(n[0], n[1], { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format, type: THREE.FloatType, depthBuffer: true, stencilBuffer: false, generateMipmaps: false });
    rt.texture.colorSpace = THREE.NoColorSpace; trash.push(rt); return rt;
  };
  let renderer: THREE.WebGLRenderer | null = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: false, alpha: true });
    if (!renderer.extensions.has('EXT_color_buffer_float')) return null;
    const scene = new THREE.Scene(), cam = new GivenCamera(), copies: Array<{ mesh: THREE.Mesh; id: string }> = [];
    for (const v of venue) eachVenueMesh(v.object, (src) => {
      const mesh = new THREE.Mesh(src.geometry); mesh.matrixAutoUpdate = false; mesh.matrix.copy(src.matrixWorld); mesh.frustumCulled = false;
      copies.push({ mesh, id: v.id }); scene.add(mesh);
    });
    const draw = (rt: THREE.WebGLRenderTarget, j: WrapJob) => {
      cam.projectionMatrix.fromArray(j.viewProj); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      renderer!.setRenderTarget(rt); renderer!.setClearColor(0x000000, 0); renderer!.clear(true, true, false); renderer!.render(scene, cam);
    };
    const far = depthMaterial(); trash.push(far); for (const c of copies) c.mesh.material = far;
    const depths = list.map((j) => { const rt = make(size(j), THREE.RedFormat); draw(rt, j); return rt.texture; });
    list.forEach((j, n) => {
      // Three materials, not clones: clone() drops a texture that belongs to a render target.
      const [m, off, turn] = [0, 1, 2].map(() => wrapMaterial(list, n, depths, 1 / w));
      m.uniforms.uWears.value = 1; turn.uniforms.uWears.value = 1; turn.uniforms.uTurn.value = 1; trash.push(m, off, turn);
      for (const c of copies) c.mesh.material = c.id !== j.modelId ? off : turned(c.id, c.mesh.geometry) ? turn : m;
      const [tw, th] = size(j), rt = make([tw, th], THREE.RGBAFormat), data = new Float32Array(tw * th * 4);
      draw(rt, j); renderer!.readRenderTargetPixels(rt, 0, 0, tw, th, data); rt.dispose();
      const texture = new THREE.DataTexture(data, tw, th, THREE.RGBAFormat, THREE.FloatType);
      // NEAREST: each pixel of the projector is one place of the picture. Blended, an edge would show a place between column and wall.
      texture.minFilter = texture.magFilter = THREE.NearestFilter; texture.colorSpace = THREE.NoColorSpace; texture.needsUpdate = true;
      out.set(j.id, { w: tw, h: th, data, texture });
    });
    return out;
  } finally {
    for (const t of trash) t.dispose();
    if (renderer) { renderer.dispose(); renderer.forceContextLoss(); }
  }
}

/** The share of the light at a place of the picture, from its left and top. 0: nothing is shown there. */
export const wrapShare = (m: WrapMap, u: number, v: number): number => {
  const x = Math.min(m.w - 1, Math.max(0, Math.floor(u * m.w))), y = Math.min(m.h - 1, Math.max(0, Math.floor((1 - v) * m.h))), i = (y * m.w + x) * 4;
  return m.data[i + 3] > 0.5 ? m.data[i + 2] : 0;
};
