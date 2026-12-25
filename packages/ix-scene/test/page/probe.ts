// What scene-check asks of the things in a layer: where a finger would meet each one, and what exactly is different in two layers that should be the same.
import * as THREE from 'three';
import type { Point } from '@artlux/ix-contracts';
import { drawn, nameOf } from '../../src/inspect.ts';

export interface Aim { /** On the table, in mm; the best guess first. */ at: Point[]; /** Seen from above, in mm; null: there is nothing to see. */ size: { width: number; height: number } | null; hidden: boolean }
const seen = (o: THREE.Object3D): boolean => { for (let x: THREE.Object3D | null = o; x; x = x.parent) if (!x.visible) return false; return true; };

/** Points on the thing itself, not on the box around it: the middle of a ring is a hole. */
export function aimAt(thing: THREE.Object3D, camera: THREE.Camera, table: { width: number; height: number }): Aim {
  const at: Point[] = [], box = new THREE.Box2(), v = new THREE.Vector3(), p = new THREE.Vector3(), m = new THREE.Matrix4();
  let any = false, open = false;
  const onTable = (q: THREE.Vector3): Point => { q.project(camera); return { x: (q.x + 1) / 2 * table.width, y: (1 - q.y) / 2 * table.height }; };
  thing.traverse(o => {
    if (!drawn(o) || !o.geometry?.attributes.position) return;
    any = true;
    if (!seen(o)) return;
    open = true;
    const many = o as unknown as THREE.InstancedMesh, count = many.isInstancedMesh ? many.count : 1, index = o.geometry.index, n = index?.count ?? o.geometry.attributes.position.count, corners = o.isMesh ? 3 : 1, faces = Math.floor(n / corners);
    for (let i = 0; i < count; i += Math.max(1, Math.floor(count / 40))) {
      if (many.isInstancedMesh) { many.getMatrixAt(i, m); m.premultiply(o.matrixWorld); } else m.copy(o.matrixWorld);
      for (let f = 0; f < faces; f += Math.max(1, Math.floor(faces / 60))) {
        p.set(0, 0, 0);
        for (let c = 0; c < corners; c++) { const k = index ? index.getX(f * corners + c) : f * corners + c; if (o.isMesh) o.getVertexPosition(k, v); else v.fromBufferAttribute(o.geometry.attributes.position!, k); p.add(v); const w = onTable(v.clone().applyMatrix4(m)); box.expandByPoint(new THREE.Vector2(w.x, w.y)); }
        at.push(onTable(p.divideScalar(corners).applyMatrix4(m)));
      }
    }
  });
  if (box.isEmpty()) return { at, size: null, hidden: any && !open };
  const mid = box.getCenter(new THREE.Vector2());
  return { at: [{ x: mid.x, y: mid.y }, ...at], size: { width: box.max.x - box.min.x, height: box.max.y - box.min.y }, hidden: false };
}
/** Why no finger can meet it. `under`: what a finger meets there instead. */
export function whyNot(a: Aim, under: THREE.Object3D | null, table: { width: number; height: number }): string {
  if (a.hidden) return 'it is hidden (visible = false)';
  if (!a.size) return 'there is no shape in it';
  if (!a.at.some(p => p.x >= 0 && p.y >= 0 && p.x <= table.width && p.y <= table.height)) return `it stands outside the table, near x = ${Math.round(a.at[0]!.x)}, z = ${Math.round(a.at[0]!.y)}`;
  if (under) return `${nameOf(under)} lies over it`;
  const { width, height } = a.size;
  if (Math.min(width, height) < 1) return `seen from above it is only ${width.toFixed(1)} × ${height.toFixed(1)} mm`;
  return 'it shows its back to the camera: turn it over, or write side: THREE.DoubleSide in its material';
}

// ── What differs ──
type State = Map<string, { label: string; v: unknown }>;
/** Those of three.js itself: they are not the author's. */
const THEIRS = new Set(['ixShare', ...Object.values(THREE.UniformsLib).flatMap(l => Object.keys(l)), ...Object.values(THREE.ShaderLib).flatMap(s => Object.keys((s as { uniforms: object }).uniforms))]);
const pictures = new WeakMap<object, number>();
let next = 1;
/** What stands in a texture. A canvas is read, small; of anything else only which one it is. */
function picture(t: THREE.Texture): unknown {
  const i = t.image as object | null;
  if (i instanceof HTMLCanvasElement && i.width && i.height) { const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(i, 0, 0, 48, 48); return [...g.getImageData(0, 0, 48, 48).data]; }
  if (!i || typeof i !== 'object') return null;
  if (!pictures.has(i)) pictures.set(i, next++);
  return pictures.get(i);
}
export function stateOf(group: THREE.Object3D, renderer: THREE.WebGLRenderer): State {
  const all: State = new Map();
  const walk = (o: THREE.Object3D, path: string): void => {
    const put = (what: string, v: unknown) => all.set(`${path} ${what}`, { label: `${nameOf(o)}: ${what}`, v });
    const value = (what: string, x: unknown): void => {
      const q = x as { isColor?: boolean; isTexture?: boolean; isVector2?: boolean; isVector3?: boolean; isVector4?: boolean; elements?: number[] } & Record<string, unknown>;
      if (typeof x === 'number' || typeof x === 'boolean') put(what, x);
      else if (q?.isColor) for (const k of ['r', 'g', 'b']) put(`${what}.${k}`, q[k]);
      else if (q?.isVector2 || q?.isVector3 || q?.isVector4) for (const k of ['x', 'y', 'z', 'w']) { if (typeof q[k] === 'number') put(`${what}.${k}`, q[k]); }
      else if (q?.isTexture) { put(`the picture in ${what}`, picture(x as THREE.Texture)); for (const k of ['offset', 'repeat']) value(`${what}.${k}`, q[k]); }
      else if (Array.isArray(q?.elements)) put(what, [...q.elements]);
    };
    put('is there', true); put('visible', o.visible);
    value('position', o.position); for (const k of ['x', 'y', 'z'] as const) put(`rotation.${k}`, o.rotation[k]); value('scale', o.scale);
    if ((o as THREE.Light).isLight) { value('intensity', (o as THREE.Light).intensity); value('color', (o as THREE.Light).color); }
    if (drawn(o)) {
      const inst = o as unknown as THREE.InstancedMesh;
      if (o.geometry?.attributes.position) put('the points of its shape', Array.from(o.geometry.attributes.position.array as Float32Array));
      if (inst.isInstancedMesh) { put('count', inst.count); put('the places of its instances', Array.from(inst.instanceMatrix.array)); if (inst.instanceColor) put('the colours of its instances', Array.from(inst.instanceColor.array)); }
      for (const mat of [o.material].flat()) if (mat) {
        for (const [k, x] of Object.entries(mat)) if (!k.startsWith('_') && !['id', 'version', 'uniforms'].includes(k)) value(`material.${k}`, x);
        // Also those that `onBeforeCompile` has added: only the renderer still knows them.
        const theirs = (renderer.properties.get(mat) as { uniforms?: Record<string, THREE.IUniform> }).uniforms;
        for (const [k, u] of Object.entries(theirs ?? (mat as THREE.ShaderMaterial).uniforms ?? {})) if (!THEIRS.has(k)) value(`the uniform "${k}"`, u?.value);
      }
    }
    o.children.forEach((c, i) => walk(c, `${path}/${i}`));
  };
  walk(group, '');
  return all;
}
const show = (v: unknown): string => typeof v === 'number' ? String(+v.toPrecision(4)) : String(v);
/** In words, for a sentence: the first things that are not the same. Empty: nothing was found here, so it is in something we do not read. */
export function whatDiffers(now: State, fresh: State, most = 2): string {
  const far = (a: unknown, b: unknown): boolean => typeof a === 'number' && typeof b === 'number' ? !(Math.abs(a - b) <= 1e-5 * Math.max(1, Math.abs(a), Math.abs(b))) : a !== b, out: string[] = [];
  for (const [k, a] of now) {
    const b = fresh.get(k);
    if (!b) { if (k.endsWith(' is there')) out.push(`${a.label.replace(/: is there$/, '')} is there, and not in a new layer`); }
    else if (Array.isArray(a.v) && Array.isArray(b.v)) { if (a.v.length !== b.v.length || a.v.some((x, i) => far(x, (b.v as unknown[])[i]))) out.push(`${a.label} ${/s of its /.test(a.label) ? 'are' : 'is'} not the same`); }
    else if (far(a.v, b.v)) out.push(typeof a.v === 'number' && typeof b.v === 'number' && !a.label.includes('the picture') || typeof a.v === 'boolean' ? `${a.label} is ${show(a.v)}, and ${show(b.v)} in a new layer` : `${a.label} is another one`);
  }
  for (const [k, b] of fresh) if (!now.has(k) && k.endsWith(' is there')) out.push(`${b.label.replace(/: is there$/, '')} is missing`);
  return out.length ? `${out.slice(0, most).join('; ')}${out.length > most ? `; and ${out.length - most} more` : ''}` : '';
}

/** three.js says nothing: such a material simply never gets a shadow. */
export function noShadow(o: THREE.Object3D): string | null {
  if (!drawn(o) || !o.receiveShadow) return null;
  for (const m of [o.material].flat()) {
    const s = m as THREE.ShaderMaterial, own = s?.isShaderMaterial === true;
    if (own ? s.lights && /shadowmap_pars_fragment|getShadow/.test(s.fragmentShader) : !/^Mesh(Basic|Normal|Matcap|Depth|Distance)Material$/.test(m?.type ?? '')) continue;
    return `${nameOf(o)} has receiveShadow = true, but a ${m.type} never shows a shadow. ${own ? 'Paint your shader on a MeshStandardMaterial: README.md, "Water with shadows".' : 'Take a MeshStandardMaterial.'}`;
  }
  return null;
}
