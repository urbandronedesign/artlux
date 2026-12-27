// What lies on the table for somebody who looks down at it: each thing, where it is, whether a finger can take it, and how much of it is seen. For the rehearsal before "done": code can hide its own things, and nothing else would notice.
import * as THREE from 'three';
import type { Id, RunId } from '@artlux/ix-contracts';
import type { TableSize } from './camera.ts';
import { MOST } from './things-read.ts';
import type { Thing } from './things-read.ts';

export interface Rooted { run: RunId | null; node: Id | null; group: THREE.Object3D }
/** Larger is no thing any more but a row, a ground or a frame. */
const ONE = 400, GRID = 9, COPIES = 24;

type Shape = THREE.Mesh & { isInstancedMesh?: true; count: number; getMatrixAt(i: number, m: THREE.Matrix4): void };
const materials = (o: THREE.Object3D): THREE.Material[] => { const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined; return m ? Array.isArray(m) ? m : [m] : []; };
/** Something one sees, and that hides what is below it. */
const solid = (o: THREE.Object3D): boolean => materials(o).some(m => m.visible && m.colorWrite && !(m.transparent && m.opacity < 0.5));
const round = (v: number) => Math.round(v * 10) / 10;

export function thingsOf(roots: readonly Rooted[], camera: THREE.Camera, table: TableSize, now: () => number, ms: number): { things: Thing[]; /** Not all were looked at. */ cut: boolean } {
  const end = now() + ms, ray = new THREE.Raycaster(), box = new THREE.Box3(), one = new THREE.Matrix4(), v = new THREE.Vector3(); ray.camera = camera; camera.updateMatrixWorld();
  interface Part { o: Shape; i: number | null }
  interface Found { root: Rooted; top: THREE.Object3D; key: string; parts: Part[]; touch: boolean }
  const found = new Map<string, Found>(), shapes: Shape[] = []; let cut = false;
  const flat = (b: THREE.Box3) => { let l = Infinity, r = -Infinity, t = Infinity, u = -Infinity; for (let k = 0; k < 8; k++) { v.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).project(camera); const x = (v.x + 1) / 2 * table.width, y = (1 - v.y) / 2 * table.height; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); u = Math.max(u, y); } return { l, r, t, u }; };
  const partBox = (p: Part): THREE.Box3 => { const g = p.o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox!.clone(); if (p.i !== null) { p.o.getMatrixAt(p.i, one); b.applyMatrix4(one); } return b.applyMatrix4(p.o.matrixWorld); };
  const spans = new Map<THREE.Object3D, number>(), span = (o: THREE.Object3D): number => { let s = spans.get(o); if (s === undefined) { const f = flat(box.setFromObject(o)); spans.set(o, s = Math.max(f.r - f.l, f.u - f.t)); } return s; };
  for (const root of roots) {
    root.group.updateWorldMatrix(true, true);
    const walk = (o: THREE.Object3D, path: string, marked: boolean): void => {
      if (!o.visible) return; marked ||= o.userData.touch === true;
      const m = o as Shape;
      if ((m.isMesh || (o as THREE.Object3D & { isSprite?: true }).isSprite) && m.geometry && materials(o).length) {
        shapes.push(m); const n = m.isInstancedMesh ? m.count : 0;
        if (n > COPIES) cut ||= marked;
        else if (n) for (let i = 0; i < n; i++) found.set(`${path}#${i}`, { root, top: o, key: `${path}#${i}`, parts: [{ o: m, i }], touch: marked });
        else { let top: THREE.Object3D = o, at = path; while (top.parent && top.parent !== root.group && top !== root.group && span(top.parent) <= ONE) { top = top.parent; at = at.slice(0, at.lastIndexOf('.')); } const f = found.get(at) ?? { root, top, key: at, parts: [], touch: false }; f.parts.push({ o: m, i: null }); f.touch ||= marked; found.set(at, f); }
      }
      o.children.forEach((c, i) => walk(c, `${path}.${i}`, marked));
    };
    walk(root.group, `${root.run ?? 'patch'}/${root.node ?? ''}`, false);
  }
  const blocks = shapes.filter(solid), owner = new Map<string, Found>(); for (const f of found.values()) for (const p of f.parts) owner.set(`${p.o.id}/${p.i ?? ''}`, f);
  const sizeOf = (f: Found) => { const b = new THREE.Box3(); for (const p of f.parts) b.union(partBox(p)); return flat(b); };
  const wide = (p: Part) => { const b = partBox(p).getSize(v); return b.x * b.z + b.y * 0.01; };
  const nameOf = (f: Found): string => { const own = f.top.name || f.parts.find(p => p.o.name)?.o.name || Object.values(f.top.userData).find((x): x is string => typeof x === 'string' && x.length < 40), g = f.parts.reduce((a, b) => (wide(b) > wide(a) ? b : a)).o.geometry.type.replace(/Geometry$/, ''); return (own || (f.parts.length > 1 ? `group of ${f.parts.length} shapes` : '') || g.replace(/^Buffer$/, 'shape').toLowerCase()).slice(0, 40); };
  const things: Thing[] = [];
  // Those that a finger can take come first, when the time is short.
  for (const f of [...found.values()].sort((a, b) => Number(b.touch) - Number(a.touch))) {
    if (things.length >= MOST || now() > end) { cut = true; break; }
    const s = sizeOf(f); if (!(s.r > 0 && s.l < table.width && s.u > 0 && s.t < table.height)) { if (![s.l, s.r, s.t, s.u].every(Number.isFinite)) continue; }
    const mine = [...new Set(f.parts.map(p => p.o))], isMine = (h: THREE.Intersection) => owner.get(`${h.object.id}/${(h.object as Shape).isInstancedMesh ? h.instanceId : ''}`) === f, by = new Map<string, number>(); const free = new Map<number, { x: number; y: number }>(); let all = 0;
    for (let a = 0; a < GRID; a++) for (let b = 0; b < GRID; b++) {
      const x = s.l + (s.r - s.l) * (a + 0.5) / GRID, y = s.t + (s.u - s.t) * (b + 0.5) / GRID; ray.far = Infinity;
      ray.setFromCamera(new THREE.Vector2(x / table.width * 2 - 1, 1 - y / table.height * 2), camera);
      const hit = ray.intersectObjects(mine, false).find(isMine); if (!hit) continue; all++;
      if (x < 0 || y < 0 || x > table.width || y > table.height) { by.set('edge', (by.get('edge') ?? 0) + 1); continue; }
      ray.far = hit.distance + 0.01; /* What lies in the same height hides it too, or the two flicker. */ const over = ray.intersectObjects(blocks, false).find(h => !isMine(h));
      if (over) { const q = owner.get(`${over.object.id}/${(over.object as Shape).isInstancedMesh ? over.instanceId : ''}`), n = q ? q.key : 'many'; by.set(n, (by.get(n) ?? 0) + 1); continue; }
      free.set(a * GRID + b, { x: round(x), y: round(y) });
    }
    if (!all) continue;
    // In the middle of the largest free place: a finger at an edge may meet its neighbour.
    const seen = free.size, worth = (k: number) => { let n = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = k % GRID + j; if (c >= 0 && c < GRID && free.has((Math.floor(k / GRID) + i) * GRID + c)) n++; } return n * 10 - Math.hypot(Math.floor(k / GRID) - 4, k % GRID - 4); }, tap = [...free].reduce<{ w: number; at: Thing['tap'] }>((m, [k, at]) => { const w = worth(k); return w > m.w ? { w, at } : m; }, { w: -Infinity, at: null }).at;
    const top = [...by].sort((a, b) => b[1] - a[1])[0], pose = f.parts.map(p => { const e = (p.i === null ? p.o.matrixWorld : (p.o.getMatrixAt(p.i, one), one)).elements; return `${Array.from(e, x => Math.round(x * 20)).join()} ${materials(p.o).map(m => `${(m as THREE.MeshStandardMaterial).color?.getHexString() ?? ''}${(m as THREE.MeshStandardMaterial).emissive?.getHexString() ?? ''}${(m as THREE.MeshStandardMaterial).emissiveIntensity ?? ''} ${Math.round(m.opacity * 50)}`).join()}`; }).join(';'); let h = 0; for (let i = 0; i < pose.length; i++) h = Math.imul(h, 31) + pose.charCodeAt(i) | 0;
    things.push({ key: f.key, run: f.root.run, node: f.root.node, name: nameOf(f), touch: f.touch, x: Math.round((s.l + s.r) / 2), y: Math.round((s.t + s.u) / 2), high: Math.round(f.parts.reduce((b, p) => b.union(partBox(p)), new THREE.Box3()).getSize(new THREE.Vector3()).y), w: Math.round(s.r - s.l), h: Math.round(s.u - s.t), seen: Math.round(seen / all * 100) / 100, tap, ...(top && { by: top[0] }), ...(!mine.some(solid) && { ghost: true as const }), pose: h.toString(36) });
  }
  return { things, cut };
}
