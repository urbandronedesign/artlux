// ModelParts with a model that has all the difficult cases: a part in several pieces, a part whose piece has no name, one that is hidden behind another.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { Drawn, Value } from '@artlux/ix-contracts';
import { at, scene } from './cases-three-d.ts';
import { files, key, n, tree, type Node } from './kit.ts';

const front = () => n('camera', { Y: 0, Z: 1000, Flat: true, Angle: 2 * Math.atan(0.5) * 180 / Math.PI });
async function build(name: string, names: boolean): Promise<void> {
  const grey = new THREE.MeshStandardMaterial({ color: '#808080' }), of = (o: THREE.Object3D, name: string) => { o.name = names ? name : ''; if (!names) delete o.userData.name; return o; };
  const box = (w: number, h: number, x: number, y: number, z = 0, d = 0.1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), grey); m.position.set(x, y, z); return m; };
  const wheel = of(new THREE.Group(), 'Big Wheel'), deep = of(new THREE.Group(), 'Roof'), under = new THREE.Group(); wheel.add(box(0.1, 0.3, -0.2, 0), box(0.1, 0.3, -0.35, 0)); under.add(box(0.2, 0.1, 0.1, 0.3)); deep.add(under);
  const root = of(new THREE.Group(), 'House'); root.add(of(box(0.2, 0.3, 0.1, 0), 'Tower'), of(box(0.1, 0.1, 0.1, 0, -0.3), 'Stove'), wheel, deep, of(box(0.1, 0.1, 0.4, 0), 'Tür 1.a'));
  files[name] = new Uint8Array(await new GLTFExporter().parseAsync(root, { binary: true }) as ArrayBuffer);
}
export const parts = async () => {
  await build('house.glb', true); await build('plain.glb', false); const { ix } = window, out: Record<string, unknown> = {}; let clock = 0, id = 10;
  const now = (dt = 16) => ({ t: clock += dt, dt, seed: 1 }), said = () => ix.drawer.said(), pixel = (k: string, x: number, y: number) => { const i = ix.pixels(ix.drawer.pictures([k], now()).get(k)!), s = i.height / 1000, o = (Math.round(i.height / 2 + y * s) * i.width + Math.round(i.width / 2 + x * s)) * 4; return [...i.data.slice(o, o + 3)]; };
  const answers = (s = said()) => s.outs.filter(o => o.pin === 'Answer').map(o => (o.value as (string | number)[]).slice(0, 7).join(' '));
  const tap = (k: string, x: number, y: number, tx = x, ty = y, after = 1000) => { const f = ++id; clock += after; ix.drawer.pictures([k], now()); ix.drawer.tap(k, { x, y }, 'down', f); if (tx !== x || ty !== y) ix.drawer.tap(k, { x: tx, y: ty }, 'move', f); ix.drawer.tap(k, { x: tx, y: ty }, 'up', f); return answers(); };
  const tell = (x: Node, more: Record<string, Value>) => { const { with: _, ...d } = x; ix.drawer.tell([{ ...d, in: { ...d.in, ...more } } as Drawn], []); };
  const lamp = () => n('sun-light', {});
  // The numbers of the file are metres, here 1:1000.
  const one = n('model-file', { File: 'house.glb', Size: 0, Transform: at(0, 0, 0) }), p = n('model-parts', { Entities: [one] }), x = scene([p, lamp()], { Camera: front(), Width: 1000, Height: 1000 }), k = key(x); await ix.draw(x);
  out.names = said().outs.filter(o => o.pin === 'Parts').at(-1)?.value;
  out.taps = [[100, 0], [100, -300], [-200, 0], [-350, 100], [400, 0], [0, 450], [-275, 0]].map(([a, b]) => tap(k, a!, b!));
  out.pull = tap(k, 100, 0, 140, 20); out.shake = tap(k, 100, 0, 104, 4); out.twice = tap(k, 100, 0, 100, 0, 100); out.third = tap(k, 100, 0, 100, 0, 100);
  // By logic: another colour, the rest darker, its place; nothing of the shared material is changed.
  const grey = pixel(k, 100, 0); tell(p, { '#part': 'Tower', '#which': -1, Others: 0.3 }); out.chosen = [grey, pixel(k, 100, 0), pixel(k, -200, 0)]; out.place = answers();
  tell(p, { '#part': 'Big Wheel', '#which': -1, Others: 0.3 }); out.wheel = [pixel(k, -200, 0), pixel(k, -350, 0), pixel(k, 100, 0)]; out.placeWheel = answers();
  tell(p, { '#part': 'House', '#which': -1 }); pixel(k, 0, 0); out.wrong = said().problems.map(q => q.text);
  tell(p, { '#part': '', '#which': -1 }); out.after = [pixel(k, 100, 0), pixel(k, -200, 0)]; out.quiet = answers();
  tell(p, { Enabled: false }); pixel(k, 0, 0); /* On a busy PC the picture from before stays, with its touch, until the new one is ready. */ for (const end = performance.now() + 30_000; ix.drawer.waiting().length && performance.now() < end;) { await ix.wait(10); pixel(k, 0, 0); } out.off = tap(k, 100, 0);
  // From other sides: each time the part in the middle of the look is the one that is hit, and what stands before hides what is behind.
  tell(p, {}); const see = (yaw: number, to: number[], pitch = 0) => { const c = n('orbit-camera', { Yaw: yaw, Pitch: pitch, Distance: 900, 'Target X': to[0]!, 'Target Y': to[1]!, 'Target Z': to[2]! }), y = scene([p, lamp()], { Camera: c, Width: 600, Height: 600 }); ix.drawer.tell(tree(y), []); ix.drawer.pictures([key(y)], now()); said(); const r = tap(key(y), 0, 0).map(t => t.split(' ')[0]).join(); ix.drawer.tell([], [key(y), key(c)]); return r; };
  out.sides = { roof: [0, 0.12, 0.88, 0.5, 0.4].map(w => see(w, [100, 300, 0], 0.03)), tower: [0, 0.05, 0.95].map(w => see(w, [100, 0, 50])), stove: [0, 0.5, 0.45].map(w => see(w, [100, 0, -300])) };
  // Two copies share their materials: only the one that was touched lights up.
  const two = n('model-file', { File: 'house.glb', Transform: [at(-250, 200, 0), at(250, -200, 0)], Size: 400 }), q = n('model-parts', { Entities: [two] }), y = scene([q, lamp()], { Camera: front(), Width: 1000, Height: 1000 }), l = key(y); await ix.draw(y); said();
  out.copies = [tap(l, -200, -200), tap(l, 300, 200)]; const before = [pixel(l, -200, -200), pixel(l, 300, 200)]; tell(q, { '#part': 'Tower', '#which': 1 }); out.second = [before, pixel(l, -200, -200), pixel(l, 300, 200)]; out.placeSecond = answers(); out.afterSplit = [tap(l, -200, -200), tap(l, 300, 200)];
  tell(q, { '#part': 'Tower', '#which': -1 }); out.both = [pixel(l, -200, -200), pixel(l, 300, 200)]; said();
  // In a group that is there twice, and through another picture.
  const g = n('group-3d', { Entities: [n('box', { 'Size X': 60, 'Size Y': 60, Transform: at(0, 150, 0) }), n('model-file', { File: 'house.glb', Size: 300 })], Transform: [at(-250, 0, 0), at(250, 0, 0)] }), r = n('model-parts', { Entities: [g] }), z = scene([r, lamp()], { Camera: front(), Width: 1000, Height: 1000 }), f = n('blur-fx', { Picture: z }); await ix.draw(f); said();
  out.group = [tap(key(f), -217, 0), tap(key(f), 283, 0), tap(key(f), 250, -150)]; tell(r, { '#part': 'Tower', '#which': 3 }); pixel(key(f), 0, 0); out.placeGroup = answers();
  // On a sheet, half as large and moved, below words, and that sheet through a filter: a finger goes down into it.
  const over = n('renderer-2d', { Layers: [n('draw-picture', { Picture: x, Height: 500, At: { x: 100, y: 0 } }), n('text-2d', { Text: 'Words', At: { x: 0, y: 460 } })], Width: 1000, Height: 1000 }), blur = n('blur-fx', { Picture: over }); tell(p, { '#part': '', '#which': -1, Others: 1 }); await ix.draw(blur); said();
  out.sheet = [tap(key(blur), 150, 0), tap(key(blur), 0, 0), tap(key(blur), 150, 0, 210, 0), tap(key(blur), -300, 0)];
  const bare = n('model-parts', { Entities: [n('model-file', { File: 'plain.glb', Size: 0 })] }), v = scene([bare], { Camera: front() }); await ix.draw(v); out.bare = [said().outs.filter(o => o.pin === 'Parts').at(-1)?.value, tap(key(v), 100, 0)];
  // A selection held for long must not make new things of the card in every image.
  tell(p, { '#part': 'Tower', '#which': -1, Others: 0.3 }); pixel(k, 0, 0); const m0 = { ...ix.renderer.info.memory, programs: ix.renderer.info.programs!.length }; for (let i = 0; i < 60; i++) { tell(one, { Transform: at(i % 5, 0, 0) }); pixel(k, 0, 0); } const m1 = { ...ix.renderer.info.memory, programs: ix.renderer.info.programs!.length }; out.memory = [m0, m1];
  tell(one, { Transform: at(0, 0, 0) }); pixel(k, 0, 0); said(); const c = document.createElement('canvas'), im = ix.pixels(ix.drawer.pictures([k], now()).get(k)!); c.width = im.width; c.height = im.height; c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(im.data), im.width, im.height), 0, 0); out.url = c.toDataURL('image/png');
  return out;
};
