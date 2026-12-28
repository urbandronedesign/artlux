// Places under a finger, asked by test/crowd-real.cjs: a small ball is put where TouchPlaces says that the finger is, and the picture must show it under the finger.
import type { Drawn, Point, Value } from '@artlux/ix-contracts';
import * as THREE from 'three';
import { awayOf, type Move } from '../../src/three-d/crowd.ts';
import { Ground } from '../../src/three-d/places.ts';
import { Trails } from '../../src/three-d/spots.ts';
import { copy, eye, lit, pbr, scatter } from './cases-scatter.ts';
import { at, scene } from './cases-three-d.ts';
import { key, n, rgb, tree, wire, type Node } from './kit.ts';

const change = (x: Node, more: Record<string, Value>) => { Object.assign(x.in, more); const { with: _, ...d } = x; window.ix.drawer.tell([{ ...d, in: { ...d.in } } as Drawn], []); };
const matrix = (m: THREE.Matrix4): Value => ({ kind: 'transform', m: m.toArray() as number[] });
/** Fourteen places that have moved for a while, some flat, some in space, some that attract. */
export const pushes = (kind: number, amount: number, many = 14): Move => {
  const t = new Trails(), place = (k: number, i: number) => ({ x: Math.sin(i * 2.4) * 420 + k * 5, y: i % 3 ? 0 : Math.cos(i) * 150, z: Math.cos(i * 1.7) * 420 - k * 3, strength: i % 4 === 3 ? -0.8 : 1 + i * 0.05, ...(i % 3 && { flat: true }) });
  let s = t.next([], 0, 1, 260); for (let k = 0; k < 12; k++) s = t.next(Array.from({ length: k > 9 ? many - 1 : many }, (_, i) => place(k, i)), 1 / 60, 1, 260); return awayOf(kind, amount, 260, s, 1.7);
};
/** Where the magenta ball is, in units from the middle of the picture; and how large it is. */
async function ball(x: Node, view = false): Promise<{ x: number; y: number; n: number }> {
  const ix = window.ix, k = view ? `${key(x)}#view` : key(x); let p = null; for (let i = 0; i < 400; i++) { p = ix.drawer.pictures([k], { t: 5000 + i, dt: 16, seed: 1 }).get(k)!; if (i > 1 && !ix.drawer.waiting().length) break; await ix.wait(5); }
  const { width, height, data } = ix.pixels(p!); let sx = 0, sy = 0, c = 0; for (let i = 0; i < data.length; i += 4) if (data[i]! > 200 && data[i + 1]! < 70 && data[i + 2]! > 200) { const q = i / 4; sx += q % width + 0.5; sy += Math.floor(q / width) + 0.5; c++; }
  return { x: (sx / c - width / 2) * 1000 / height, y: (sy / c - height / 2) * 1000 / height, n: c };
}
export async function places() {
  const ix = window.ix, out: Record<string, { off: number[]; count: number[]; said: string[] }> = {}, table = [1600, 900] as never as Value;
  const hill = () => n('sphere', { Radius: 420, Material: pbr('#4a6a3a'), Transform: matrix(new THREE.Matrix4().makeScale(1, 0.4, 1).setPosition(0, -120, 0)) }), ground = () => n('plane', { Width: 1400, Height: 1400, Material: pbr('#4a6a3a') });
  const grass = (g: Node) => copy(n('cylinder', { Radius: 4, Top: 0, Height: 60, Detail: 5, Material: pbr('#8fc05a') }), n('move-points', { Points: scatter(g, { Count: 3000 }) }));
  const run = async (name: string, g: Node, more: Record<string, unknown>, o: { round?: THREE.Matrix4; grass?: boolean; at?: Point[]; mm?: boolean; view?: boolean; look?: Node } = {}) => {
    const t = n('touch-places', { Entities: [g] }), mark = n('sphere', { Radius: 9, Material: n('colour-material', { Colour: rgb('#ff00ff') }), Transform: null }), hold = (what: Node[]) => o.round ? [n('group-3d', { Entities: what, Transform: matrix(o.round) })] : what;
    // Seen through everything, or a blade would hide it.
    const x = lit([...hold([t, mark, ...(o.grass ? [grass(g)] : [])])], more as never), tell = () => { for (const { key: k, pin, value } of ix.drawer.said().outs) if (k === key(t)) seen[pin] = value; }, seen: Record<string, Value> = {}, r = { off: [] as number[], count: [] as number[], said: [] as string[] }, k = key(x) + (o.view ? '#view' : '');
    if (o.view) ix.drawer.view(key(x), { camera: { kind: 'transform', m: new THREE.Matrix4().lookAt(new THREE.Vector3(500, 900, 500), new THREE.Vector3(), new THREE.Vector3(0, 1, 0)).setPosition(500, 900, 500).toArray() as number[] }, angle: 50, helpers: false }); await ix.draw(x); if (o.view) await ball(x, true); tell();
    for (const p of o.at ?? [{ x: 0, y: 60 }, { x: -230, y: 130 }, { x: 260, y: 40 }]) {
      if (o.mm) change(t, { Points: [{ x: p.x * 0.9 + 800, y: p.y * 0.9 + 450 }] as never, '#table': table }); else if (!ix.drawer.tap(k, p, 'down', 7)) r.said.push('no hit');
      await ball(x, o.view); tell(); r.count.push(Number(seen.Count)); const l = seen.Places as never as Value[]; change(mark, { Transform: l?.[0] ?? null }); if (o.look && !o.mm) { change(o.look, { Yaw: 0.2, Pitch: 0.12 }); await ball(x, o.view); tell(); change(mark, { Transform: (seen.Places as never as Value[])[0]! }); }
      const b = await ball(x, o.view); r.off.push(+Math.hypot(b.x - p.x, b.y - p.y).toFixed(1)); if (o.look) change(o.look, { Yaw: 0.05, Pitch: 0.1 }); if (!o.mm) { ix.drawer.tap(k, p, 'up', 7); tell(); r.count.push(Number(seen.Count)); } change(mark, { Transform: null });
    }
    r.said.push(...ix.drawer.said().problems.map(q => q.text)); out[name] = r; ix.drawer.tell([], tree(x).map(key));
  };
  await run('a plane, from the side', ground(), { Camera: eye(0.05, 0.1) }); await run('a hill, with grass before the finger', hill(), { Camera: eye(0.05, 0.08) }, { grass: true });
  await run('straight from above', ground(), { Camera: eye(0, 0.25) }); await run('a narrow picture', ground(), { Camera: eye(0.1, 0.12), Width: 500, Height: 900 }, { at: [{ x: -100, y: 200 }, { x: 150, y: 90 }] });
  await run('a camera without depth', hill(), { Camera: n('orbit-camera', { Yaw: 0.1, Pitch: 0.12, Distance: 1250, Projection: 'Flat' }) }); await run('in a Group that is turned and larger', hill(), { Camera: eye(0.05, 0.1) }, { round: new THREE.Matrix4().makeRotationY(0.8).scale(new THREE.Vector3(1.3, 1.3, 1.3)).setPosition(40, -20, 30) });
  await run('a puck in mm', ground(), { Camera: eye(0.05, 0.1) }, { mm: true }); await run('the view of the author', ground(), {}, { view: true }); const cam = eye(0.05, 0.1); await run('the camera turns while the finger rests', ground(), { Camera: cam }, { look: cam, at: [{ x: 40, y: 60 }, { x: -120, y: 130 }] });
  // Beside the thing, onto it, off it; two fingers; switched off; and the scene of the table.
  const g = n('plane', { Width: 300, Height: 300 }), t = n('touch-places', { Entities: [g] }), x = scene([t], { Camera: eye(0, 0.25) } as never), counts: number[] = []; let last = 0; const step = (f: () => void) => { f(); ix.drawer.pictures([key(x)], { t: 9000 + counts.length * 16, dt: 16, seed: 1 }); for (const o of ix.drawer.said().outs) if (o.pin === 'Count') last = Number(o.value); counts.push(last); };
  await ix.draw(x); const tap = (a: number, b: number, kind: 'down' | 'move' | 'up' | 'cancel', id: number) => ix.drawer.tap(key(x), { x: a, y: b }, kind, id); step(() => tap(-450, 0, 'down', 1)); step(() => tap(0, 0, 'move', 1)); step(() => tap(30, 30, 'down', 2)); step(() => tap(450, 0, 'move', 1)); step(() => tap(10, 0, 'move', 1)); step(() => change(t, { Fingers: false })); step(() => change(t, { Fingers: true })); step(() => tap(0, 0, 'cancel', 1)); step(() => tap(0, 0, 'up', 2)); ix.drawer.tell([], tree(x).map(key));
  const h = n('sphere', { Radius: 200, Transform: at(700, 0, 400) as never }), q = n('touch-places', { Entities: [h], Points: [{ x: 700, y: 400 }] as never }), all = () => { ix.drawer.tell([], []); return ix.drawer.entities([wire(q)] as never, { t: 1, dt: 16, seed: 1 }); }; ix.drawer.tell(tree(q), []); const things = all(), outs: Record<string, Value> = {}, hear = () => { for (const o of ix.drawer.said().outs) outs[o.pin] = o.value; }; hear(); const wired = [outs.X, outs.Y, outs.Z];
  let mesh: THREE.Object3D | null = null; for (const o of things) o.traverse(m => { if (m.userData.touch) mesh = m; }); ix.drawer.touch(mesh!, 0, 'down', 3, { x: 760, y: 400 }); hear(); const two = outs.Count, first = [outs.X, outs.Y, outs.Z]; ix.drawer.touch(things[0]!, undefined, 'move', 3, { x: 700, y: 460 }); hear(); const moved = [outs.X, outs.Y, outs.Z]; ix.drawer.touch(things[0]!, undefined, 'up', 3); hear(); ix.drawer.tell([], tree(q).map(key));
  // A scene that stays while blocks with places come and go all day: what has gone is held by nobody.
  const all1: WeakRef<Ground>[] = [], was = Ground.prototype.look, stays = scene([], { Camera: eye(0, 0.25) } as never), put = async (e: Node[]) => { ix.drawer.tell(e.flatMap(q => tree(q)), []); change(stays, { Scene: e.map(wire) as never }); await ball(stays); };
  Ground.prototype.look = function (this: Ground, ...a) { if (!all1.some(r => r.deref() === this)) all1.push(new WeakRef(this)); was.apply(this, a); };
  try { await ix.draw(stays); for (let k = 0; k < 6; k++) { const t = n('touch-places', { Entities: [n('plane', { Width: 300, Height: 300 })] }); await put([t]); ix.drawer.tap(key(stays), { x: 0, y: 0 }, 'down', 9); ix.drawer.tap(key(stays), { x: 0, y: 0 }, 'up', 9); await put([]); ix.drawer.tell([], tree(t).map(key)); await ball(stays); } } finally { Ground.prototype.look = was; }
  for (let i = 0; i < 5; i++) { (window as unknown as { gc(): void }).gc(); await ix.wait(20); } ix.drawer.tell([], [key(stays)]);
  return { out, counts, stay: [all1.length, all1.filter(r => r.deref()).length], table: { wired, first, moved, count: [two, outs.Count] } };
}
