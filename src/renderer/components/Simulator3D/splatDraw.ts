// G7 (plans/engine-g-gaussian-splats.md §4.6) — THE EDITOR'S OWN SPLAT RENDERER.
//
// Until G7 the editor showed a scan as its PREVIEW — 300 000 centres as little solids — and the true look only in the
// engine's window. That is not enough to place a scan by eye (a wall of dots has no edge to line a truss up against), and
// on macOS/Linux the engine's window does not exist (engine-windows-only): the editor is the only view there is. So the
// editor draws the real thing: every splat a Gaussian, as the engine's Captured look draws it.
//
// What it draws: a FIXED CUT of the cache's LOD tree, at most EDITOR_SPLAT_BUDGET splats (main/splatCache.ts editorCut —
// the whole venue, its detail spread evenly), in the engine's own 48-byte GPU form, unpacked here once into 64 bytes a
// splat (four vec4: centre + opacity, the covariance's six, the colour — linear). Its own coordinates: the mesh is a
// child of the scan's group, so the gizmo, the crop and the model matrix are the preview's and the engine's.
//
// How (three r184 WebGPU, a node material — no compute):
//  - ONE quad, instanced once a splat (`mesh.count`). The vertex stage reads the splat through the SORTED ORDER
//    (`order[instanceIndex]`), projects its 3D covariance to the screen (EWA: Σ' = J W Σ Wᵀ Jᵀ + 0.3 px²), takes the
//    ellipse's two axes from its eigenvalues and spreads the quad's corners (±2 in σ units) along them.
//  - The fragment is the Gaussian: α = opacity · exp(−r²); r² > 4 is cut (the quad's corner).
//  - Blended BACK TO FRONT ("over"), depth-tested against the venue's meshes, writing no depth — the order is a
//    WORKER's radix sort of the centres' view distance (32-bit keys), re-run when the camera or the scan moves. A
//    sort lags the camera by a frame or two while it orbits; a splat drawn a frame out of order is invisible at this size.
// The perspective / orthographic Jacobian is chosen from the projection matrix itself, so the four views' flat panes
// draw it too.
//
// WebGPU only (like the Rendered look): the WebGL fallback keeps the point preview. Picking is the preview's — its
// solids stay in the group, hidden, and answer the ray (the three-click floor and the align tools were tuned on them).
import * as THREE from 'three';
import type { nodes } from './renderer3d';
import type { SplatEditorCut } from '../../../../shared/protocol';

type Mods = NonNullable<ReturnType<typeof nodes>>;
type Crop = { on?: boolean; min: number[]; max: number[] } | null | undefined;

export interface SplatDraw {
  mesh: THREE.Mesh;
  count: number;
  /** Re-sorts when the view of the scan changed (call every frame: cheap when it did not). */
  update(camera: THREE.Camera): void;
  setCrop(c: Crop): void;
  /** G7-2b: the scan's light in the editor — relit (albedo lit by the editor's lights, the capture × house glowing) or as captured. */
  /** (`fill`: the project's Room fill ÷ its default, at most 1 — the engine's fill is that setting alone; the editor's
   *  Rendered look adds its own faint ambient, so a project at 0 is a true blackout only if the scan's share follows it.) */
  setLook(l: { relit: boolean; house: number; exposure: number; shine: number; albedoK: number; fill: number } | null): void;
  dispose(): void;
}

/** The engine's GPU form (splat.rs `pack`): centre f32×3, opacity f32, covariance f32×6, RGBA8 (sRGB), a normal. */
const BYTES = 48;

// THE SORT, IN A WORKER (a Blob URL: one file, no bundler worker plumbing, the same in dev and packaged). It keeps the
// centres; each request carries the model-view matrix's depth row and gets the order back (transferred, no copy).
// A radix sort of 32-bit keys (the distance's float bits): 1M splats in ~20 ms, off the UI thread.
const WORKER = `
let pos = null;
onmessage = (e) => {
  const d = e.data;
  if (d.pos) { pos = d.pos; return; }
  const n = pos.length / 3, m = d.m;
  // The key: the DISTANCE in front of the eye as a float's bits (a positive float's bits sort as the float does), so
  // every depth keeps full precision. (16-bit buckets over the depth RANGE were tried first: a real capture's floaters
  // span kilometres — the truck's −833 m … +7 340 m — and a bucket was 12 cm wide: near splats unordered.) Far first:
  // the key inverted. Behind the eye = distance 0 (culled in the shader anyway).
  const f = new Float32Array(1), u = new Uint32Array(f.buffer);
  const key = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const z = m[0] * pos[3 * i] + m[1] * pos[3 * i + 1] + m[2] * pos[3 * i + 2] + m[3];
    f[0] = z < 0 ? -z : 0; key[i] = 0xffffffff - u[0];
  }
  // Two passes of a 16-bit LSD radix sort (stable): 1M splats in ~20 ms, off the UI thread.
  const B = 65536, cnt = new Uint32Array(B);
  const tmp = new Uint32Array(n), order = new Uint32Array(n);
  for (let i = 0; i < n; i++) cnt[key[i] & 0xffff]++;
  for (let i = 1; i < B; i++) cnt[i] += cnt[i - 1];
  for (let i = n - 1; i >= 0; i--) tmp[--cnt[key[i] & 0xffff]] = i;
  cnt.fill(0);
  for (let i = 0; i < n; i++) cnt[key[i] >>> 16]++;
  for (let i = 1; i < B; i++) cnt[i] += cnt[i - 1];
  for (let i = n - 1; i >= 0; i--) { const t = tmp[i]; order[--cnt[key[t] >>> 16]] = t; }
  postMessage({ order, id: d.id }, [order.buffer]);
};`;

export function makeSplatDraw(mods: Mods, cut: SplatEditorCut): SplatDraw {
  const gpu = cut.gpu;
  const n = Math.floor(gpu.byteLength / BYTES);
  const dv = new DataView(gpu.buffer, gpu.byteOffset, gpu.byteLength);
  const data = new Float32Array(Math.max(1, n) * 16);
  const centres = new Float32Array(Math.max(1, n) * 3);
  for (let i = 0; i < n; i++) {
    const o = i * BYTES, d = i * 16;
    for (let k = 0; k < 10; k++) data[d + k] = dv.getFloat32(o + k * 4, true);   // centre, opacity, covariance
    // The colour as stored — DISPLAY values: the SH is added to it there (as the engine and the trainer do), then made linear.
    data[d + 12] = gpu[o + 40] / 255; data[d + 13] = gpu[o + 41] / 255; data[d + 14] = gpu[o + 42] / 255;
    // G7-2b: its NORMAL (the cache's octahedral word — splat.rs oct_normal), for the Relit look: C.z, C.w, D.w.
    const w = dv.getUint32(o + 44, true);
    const ex = (w & 0xffff) / 65535 * 2 - 1, ey = (w >>> 16) / 65535 * 2 - 1;
    let nx = ex, ny = ey; const nz = 1 - Math.abs(ex) - Math.abs(ey);
    if (nz < 0) { const t = -nz; nx += nx >= 0 ? -t : t; ny += ny >= 0 ? -t : t; }
    const nl = Math.hypot(nx, ny, nz) || 1;
    data[d + 10] = nx / nl; data[d + 11] = ny / nl; data[d + 15] = nz / nl;
    centres[i * 3] = data[d]; centres[i * 3 + 1] = data[d + 1]; centres[i * 3 + 2] = data[d + 2];
  }
  const order = new Uint32Array(Math.max(1, n));
  for (let i = 0; i < n; i++) order[i] = i;
  // G7-2: the SH, a splat's bytes padded to whole words (the engine's layout: u8 (x · 128) + 128, [coefficient][rgb]).
  const deg = cut.sh && cut.shBytes ? cut.shDegree : 0;
  const words = deg ? Math.ceil(cut.shBytes / 4) : 1;
  const shWords = new Uint32Array(Math.max(1, n) * words);
  if (deg && cut.sh) { const b = new Uint8Array(shWords.buffer); for (let i = 0; i < n; i++) b.set(cut.sh.subarray(i * cut.shBytes, (i + 1) * cut.shBytes), i * words * 4); }

  const W = mods.webgpu as any;
  const T = mods.tsl as any;
  const { Fn, storage, instanceIndex, modelViewMatrix, cameraProjectionMatrix, positionGeometry, viewportSize, varyingProperty,
    modelWorldMatrixInverse, cameraWorldMatrix,
    vec2, vec3, vec4, mat3, float, uint, uniform, select, sqrt, min, max, exp, dot, normalize, length, abs, clamp, pow, Discard } = T;
  const dataAttr = new W.StorageBufferAttribute(data, 4);
  const orderAttr = new W.StorageBufferAttribute(order, 1);
  const splats = storage(dataAttr, 'vec4', Math.max(1, n) * 4).toReadOnly();
  const sorted = storage(orderAttr, 'uint', Math.max(1, n)).toReadOnly();
  const shAttr = new W.StorageBufferAttribute(shWords, 1);
  const shc = storage(shAttr, 'uint', shWords.length).toReadOnly();
  // The eye in the scan's OWN coordinates (the SH's frame — what the engine's u.eye is), per frame in update().
  const uEye = uniform(new THREE.Vector3());
  const uCropOn = uniform(0);
  const uCropMin = uniform(new THREE.Vector3(-1e9, -1e9, -1e9));
  const uCropMax = uniform(new THREE.Vector3(1e9, 1e9, 1e9));
  const vCorner = varyingProperty('vec2', 'vSplatCorner');
  const vColour = varyingProperty('vec4', 'vSplatColour');
  const vAlbedo = varyingProperty('vec3', 'vSplatAlbedo');
  const vNormal = varyingProperty('vec3', 'vSplatNormal');
  // G7-2b: the Relit look's uniforms — [house, exposure ÷ the capture's albedo scale, roughness] (the engine's u.look).
  const uHouse = uniform(1), uAlb = uniform(1), uRough = uniform(0.8), uFill = uniform(1);

  // ONE vertex stage, two ends. As captured (`clip`): the quad's corners straight into clip space (vertexNode). Relit
  // (`local`, G7-2b): the same corners turned back into the scan's OWN coordinates (positionNode) — so three's lit
  // material places them itself and lights each pixel where it lies: the rig's spotlights, their shadows, the room's
  // environment, all three's own. (A culled splat is a quad of no size: all four corners at its centre.)
  const stage = (end: 'clip' | 'local') => Fn(() => {
    const at = sorted.element(instanceIndex).mul(uint(4));
    const A = splats.element(at), B = splats.element(at.add(uint(1))), C = splats.element(at.add(uint(2))), D = splats.element(at.add(uint(3)));
    const centre = A.xyz;
    const view = modelViewMatrix.mul(vec4(centre, 1)).toVar();
    const clip = cameraProjectionMatrix.mul(view).toVar();
    // The covariance into view space: Σv = W Σ Wᵀ, W the model-view's 3×3 (its scale and turn — a scaled scan's splats grow with it).
    const m0 = modelViewMatrix.element(0).xyz, m1 = modelViewMatrix.element(1).xyz, m2 = modelViewMatrix.element(2).xyz;
    const Wm = mat3(m0, m1, m2);
    const S = mat3(vec3(B.x, B.y, B.z), vec3(B.y, B.w, C.x), vec3(B.z, C.x, C.y));
    const V = Wm.mul(S).mul(Wm.transpose()).toVar();
    // The Jacobian of view → NDC at the centre: perspective (P[3][3] = 0) or orthographic.
    const p00 = cameraProjectionMatrix.element(0).x, p11 = cameraProjectionMatrix.element(1).y;
    const persp = cameraProjectionMatrix.element(3).w.lessThan(0.5);
    const z = min(view.z, float(-1e-4));
    const j1 = select(persp, vec3(p00.negate().div(z), 0, p00.mul(view.x).div(z.mul(z))), vec3(p00, 0, 0));
    const j2 = select(persp, vec3(0, p11.negate().div(z), p11.mul(view.y).div(z.mul(z))), vec3(0, p11, 0));
    // …in pixels (NDC × half the viewport), with the 0.3 px² low-pass every 3DGS renderer adds (a splat never drops
    // under a pixel and shimmers).
    const h = viewportSize.mul(0.5);
    const a = dot(j1, V.mul(j1)).mul(h.x.mul(h.x)).add(0.3);
    const b = dot(j1, V.mul(j2)).mul(h.x.mul(h.y));
    const c = dot(j2, V.mul(j2)).mul(h.y.mul(h.y)).add(0.3);
    const mid = a.add(c).mul(0.5);
    const rad = length(vec2(a.sub(c).mul(0.5), b));
    const l1 = mid.add(rad), l2 = max(mid.sub(rad), float(0.1));
    const dv2 = vec2(b, l1.sub(a));
    const dir = select(length(dv2).greaterThan(1e-12), normalize(dv2), vec2(1, 0));
    const major = dir.mul(min(sqrt(l1.mul(2)), float(1024)));
    const minor = vec2(dir.y, dir.x.negate()).mul(min(sqrt(l2.mul(2)), float(1024)));
    const corner = positionGeometry.xy;
    const off = major.mul(corner.x).add(minor.mul(corner.y)).div(h);
    vCorner.assign(corner);
    // G7-2: VIEW-DEPENDENT COLOUR — splat.rs sh_colour, line for line: bands 1..deg toward the eye (the direction from the
    // eye TO the splat, in its own coordinates), added to the display colour and clamped as the trainer's rasteriser
    // clamps; then linear (three puts sRGB back on output). Unrolled here for this scan's degree (a constant).
    let col = D.xyz;
    if (deg) {
      const base = sorted.element(instanceIndex).mul(uint(words));
      const shv = (k: number) => float(shc.element(base.add(uint(k >> 2))).shiftRight(uint((k & 3) * 8)).bitAnd(uint(255))).div(128).sub(1);
      const sh3 = (j: number) => vec3(shv(j * 3), shv(j * 3 + 1), shv(j * 3 + 2));
      const dd = normalize(centre.sub(uEye)).toVar();
      const x = dd.x, y = dd.y, zz0 = dd.z;
      let sc = sh3(0).mul(y.negate()).add(sh3(1).mul(zz0)).sub(sh3(2).mul(x)).mul(0.48860251);
      if (deg >= 2) {
        const xx = x.mul(x), yy = y.mul(y), zz = zz0.mul(zz0);
        sc = sc.add(sh3(3).mul(x.mul(y).mul(1.09254843))).sub(sh3(4).mul(y.mul(zz0).mul(1.09254843)))
          .add(sh3(5).mul(zz.mul(2).sub(xx).sub(yy).mul(0.31539157))).sub(sh3(6).mul(x.mul(zz0).mul(1.09254843)))
          .add(sh3(7).mul(xx.sub(yy).mul(0.54627422)));
        if (deg >= 3) {
          sc = sc.add(sh3(8).mul(y.mul(xx.mul(3).sub(yy)).mul(-0.59004359))).add(sh3(9).mul(x.mul(y).mul(zz0).mul(2.89061144)))
            .add(sh3(10).mul(y.mul(zz.mul(4).sub(xx).sub(yy)).mul(-0.4570458))).add(sh3(11).mul(zz0.mul(zz.mul(2).sub(xx.mul(3)).sub(yy.mul(3))).mul(0.37317633)))
            .add(sh3(12).mul(x.mul(zz.mul(4).sub(xx).sub(yy)).mul(-0.4570458))).add(sh3(13).mul(zz0.mul(xx.sub(yy)).mul(1.44530572)))
            .add(sh3(14).mul(x.mul(xx.sub(yy.mul(3))).mul(-0.59004359)));
        }
      }
      col = col.add(sc);
    }
    const cd = clamp(col, vec3(0), vec3(1));
    const lin = select(cd.lessThanEqual(vec3(0.04045)), cd.div(12.92), pow(cd.add(0.055).div(1.055), vec3(2.4)));
    vColour.assign(vec4(lin, A.w));
    if (end === 'local') {
      // The albedo (the BASE colour — no view-dependent shine: the engine estimates it from that): linear, × exposure ÷
      // the capture's albedo scale, at most 1. The normal into view space, turned toward the eye (its sign is free).
      const bd = D.xyz;
      vAlbedo.assign(min(select(bd.lessThanEqual(vec3(0.04045)), bd.div(12.92), pow(bd.add(0.055).div(1.055), vec3(2.4))).mul(uAlb), vec3(1)));
      const nv = normalize(Wm.mul(vec3(C.z, C.w, D.w))).toVar();
      vNormal.assign(select(dot(nv, view.xyz).greaterThan(0), nv.negate(), nv));
    }
    // Not drawn: behind the eye, faint, well off screen, or outside the crop (the engine's crop: its own coordinates).
    const ndc = clip.xy.div(max(clip.w, float(1e-6)));
    const outCrop = uCropOn.greaterThan(0.5).and(
      centre.x.lessThan(uCropMin.x).or(centre.y.lessThan(uCropMin.y)).or(centre.z.lessThan(uCropMin.z))
        .or(centre.x.greaterThan(uCropMax.x)).or(centre.y.greaterThan(uCropMax.y)).or(centre.z.greaterThan(uCropMax.z)));
    const cull = clip.w.lessThanEqual(0).or(A.w.lessThan(1 / 255)).or(abs(ndc.x).greaterThan(1.3)).or(abs(ndc.y).greaterThan(1.3)).or(outCrop);
    if (end === 'clip') return select(cull, vec4(0, 0, 2, 1), vec4(clip.xy.add(off.mul(clip.w)), clip.z, clip.w));
    // The corner in view space (the NDC offset back through the projection at the centre's depth), then the scan's own.
    const offView = select(persp, vec3(off.x.mul(z.negate()).div(p00), off.y.mul(z.negate()).div(p11), 0), vec3(off.x.div(p00), off.y.div(p11), 0));
    const cv = view.xyz.add(select(cull, vec3(0), offView));
    return modelWorldMatrixInverse.mul(cameraWorldMatrix.mul(vec4(cv, 1))).xyz;
  })();
  const r2 = dot(vCorner, vCorner);
  const alpha = exp(r2.negate()).mul(vColour.w);
  const keep = () => Discard(r2.greaterThan(4).or(alpha.lessThan(1 / 255)));

  const material = new W.MeshBasicNodeMaterial();
  material.transparent = true;
  material.depthWrite = false;
  material.depthTest = true;
  material.side = THREE.DoubleSide;
  material.toneMapped = false;
  material.vertexNode = stage('clip');
  material.colorNode = Fn(() => { keep(); return vColour.xyz; })();
  material.opacityNode = alpha;

  // G7-2b: RELIT (the Rendered look, a scan whose Light is "Relit"): the engine's model in three's terms — the albedo lit
  // by every light three has; the capture × house as EMISSION; the room's fill (environment, ambient) through the AO term
  // at (1 − house) × the project's Room fill (see setLook), as the engine's lighting occludes it (the capture already holds its room's light: at house 1 the fill
  // would light it twice); roughness from Shine (0.9 − 0.7 · shine), metal 0. Not tone-mapped, as the captured look is
  // not: at house 1 it is the capture. Made on first use.
  let lit: any = null;
  const litMaterial = () => {
    if (lit) return lit;
    lit = new W.MeshStandardNodeMaterial();
    lit.transparent = true;
    lit.depthWrite = false;
    lit.depthTest = true;
    lit.side = THREE.DoubleSide;
    lit.toneMapped = false;
    lit.positionNode = stage('local');
    lit.colorNode = Fn(() => { keep(); return vAlbedo; })();
    lit.normalNode = normalize(vNormal);
    lit.emissiveNode = vColour.xyz.mul(uHouse);
    lit.aoNode = float(1).sub(uHouse).mul(uFill);
    lit.roughnessNode = uRough;
    lit.metalnessNode = float(0);
    lit.opacityNode = alpha;
    return lit;
  };

  // The quad: ±2 σ (beyond it the Gaussian is under 2 %).
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-2, -2, 0, 2, -2, 0, 2, 2, 0, -2, 2, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.count = n;
  mesh.frustumCulled = false;
  mesh.name = 'splats';
  mesh.raycast = () => {};   // picking is the preview's (see the header)
  // Drawn after the opaque meshes (three sorts transparent objects after them anyway) — and before the gizmo / handles.
  mesh.renderOrder = 10;

  // The sort.
  const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
  const worker = new Worker(url);
  URL.revokeObjectURL(url);
  worker.postMessage({ pos: centres }, [centres.buffer]);
  let busy = false, id = 0, sorts = 0;
  const dbgRow = [0, 0, 0, 0];
  // Infinity, NOT NaN: the first test below is `d > ε`, and NaN compares false — the first scan shipped with NaN here and
  // was NEVER sorted (drawn in file order: on the owner's truck the floor painted over the truck, as if seen from below).
  const last = new Float32Array(4).fill(Infinity);
  const mv = new THREE.Matrix4(), inv = new THREE.Matrix4();
  worker.onmessage = (e: MessageEvent<{ order: Uint32Array; id: number }>) => {
    busy = false;
    (orderAttr.array as Uint32Array).set(e.data.order);
    orderAttr.needsUpdate = true;
    // DIAGNOSTIC (read-only, like __artluxView3d): sorts applied and the view depth of the first / last splat drawn
    // (test:engine-splats checks the first is the farthest — a scan drawn unsorted looks like it is seen from below).
    const w = window as unknown as { __artluxSplatSort?: unknown };
    const o = e.data.order; const zf = (i: number) => dbgRow[0] * data[i * 16] + dbgRow[1] * data[i * 16 + 1] + dbgRow[2] * data[i * 16 + 2] + dbgRow[3];
    w.__artluxSplatSort = { sorts: ++sorts, firstZ: zf(o[0]), midZ: zf(o[o.length >> 1]), lastZ: zf(o[o.length - 1]), version: orderAttr.version };
  };
  let alive = true;
  return {
    mesh,
    count: n,
    update(camera) {
      if (!alive) return;
      mesh.updateWorldMatrix(true, false);
      // (The eye in the scan's own coordinates, for the SH — every frame, sort or not: an orbit changes the colours.)
      uEye.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv.copy(mesh.matrixWorld).invert());
      if (busy || n < 2) return;
      mv.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
      const e = mv.elements;
      const row = [e[2], e[6], e[10], e[14]];
      // Re-sorted only when the depth row moved (an orbit, a drag): a still view costs nothing.
      let d = 0; for (let k = 0; k < 4; k++) d += Math.abs(row[k] - last[k]);
      if (!(d > 1e-4)) return;
      last.set(row); dbgRow.splice(0, 4, ...row);
      busy = true;
      worker.postMessage({ m: row, id: ++id });
    },
    setLook(l) {
      // Relit only where it is asked AND lit (the Rendered look); otherwise as captured.
      const want = l?.relit ? litMaterial() : material;
      if (mesh.material !== want) mesh.material = want;
      if (l?.relit) { uHouse.value = Math.min(1, Math.max(0, l.house)); uAlb.value = l.exposure / Math.max(1e-3, l.albedoK); uRough.value = 0.9 - 0.7 * l.shine; uFill.value = Math.min(1, Math.max(0, l.fill)); }
      mesh.receiveShadow = !!l?.relit;
    },
    setCrop(c) {
      uCropOn.value = c?.on ? 1 : 0;
      if (c?.on) { uCropMin.value.set(c.min[0], c.min[1], c.min[2]); uCropMax.value.set(c.max[0], c.max[1], c.max[2]); }
    },
    dispose() {
      alive = false;
      worker.terminate();
      geometry.dispose();
      material.dispose();
      lit?.dispose();
    },
  };
}
