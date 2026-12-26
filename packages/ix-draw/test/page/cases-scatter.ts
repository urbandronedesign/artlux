// Points on surfaces, and things on points: what one does with them first, one after the other.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { at, model, scene } from './cases-three-d.ts';
import { files, n, range, rgb, type Case, type Node } from './kit.ts';
import type { Value } from '@artlux/ix-contracts';

type More = Record<string, Value | Node | Node[]>;
/** A tree of three meshes, its foot at 0: what one gets from a modelling program. */
export async function tree3(): Promise<void> {
  await model(); if (files['tree.glb']) return;
  const root = new THREE.Group(), put = (g: THREE.BufferGeometry, color: number, y: number) => { const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.9 })); o.position.y = y; root.add(o); };
  put(new THREE.CylinderGeometry(0.05, 0.07, 0.3, 8), 0x6b4a30, 0.15); put(new THREE.ConeGeometry(0.28, 0.5, 9), 0x2f7d4a, 0.5); put(new THREE.ConeGeometry(0.2, 0.42, 9), 0x3f9a5a, 0.79);
  files['tree.glb'] = new Uint8Array(await new GLTFExporter().parseAsync(root, { binary: true }) as ArrayBuffer);
}
export const pbr = (hex: string, more: More = {}) => n('pbr-material', { Colour: rgb(hex), Roughness: 0.75, ...more } as never), scatter = (on: Node | Node[], more: More = {}) => n('scatter', { Entities: [on].flat(), ...more }), copy = (what: Node | Node[], points: Node | Value, more: More = {}) => n('copy-to-points', { Entities: [what].flat(), Points: points, ...more });
export const eye = (yaw = 0.06, pitch = 0.07, more: More = {}) => n('orbit-camera', { Yaw: yaw, Pitch: pitch, Distance: 1250, ...more }), lit = (all: Node[], more: More = {}) => scene([...all, n('directional-light', { X: 700, Y: 900, Z: 500 }), n('ambient-light')], { Camera: eye(), Background: rgb('#10131c'), ...more } as never);
const ball = (more: More = {}) => n('sphere', { Radius: 300, Material: pbr('#8a93a6'), ...more }), tree = (size = 130) => n('model-file', { File: 'tree.glb', Size: size }), robot = (more: More = {}) => n('model-file', { File: 'robot.glb', Size: 700, ...more }), stone = (hex = '#d9b48a', r = 22) => n('sphere', { Radius: r, Detail: 8, Material: pbr(hex) });
/** Bright on the left, dark on the right, with a ring that is dark. */
export const mask = () => n('shader', { Width: 512, Height: 512, Code: 'void main() { float r = length(uv - 0.5); float on = step(0.36, r) + step(r, 0.2); fragColour = vec4(vec3(on), 1.0); }' });
const ground = (more: More = {}) => n('plane', { Width: 900, Height: 900, Material: pbr('#5a6070'), ...more }), RAINBOW = ['#ff5a36', '#ffc83d', '#46a758', '#3e8ed0', '#a45ad0'].map(rgb) as unknown as Value;

export const cases = async (): Promise<Case[]> => { await tree3(); return all(); };
const all = (): Case[] => {
  const s = ball(), hill = n('sphere', { Radius: 420, Transform: { kind: 'transform', m: [1, 0, 0, 0, 0, 0.45, 0, 0, 0, 0, 1, 0, 0, -120, 0, 1] }, Material: pbr('#6f8f4e') }), t = n('torus', { Radius: 260, Thickness: 150, Material: pbr('#8a93a6') }), word = n('text-3d', { Text: 'HELLO', Size: 260, Depth: 90, Material: pbr('#3a4152') }), man = robot({ Size: 480, Transform: at(0, -250, 0) }), dancer = robot({ Size: 480, Transform: at(0, -250, 0), Time: 0.95 }), g = ground();
  return [
    { name: 'Scatter: what one sees on its wire', of: scatter(ball(), { Count: 300 }), look: true },
    { name: 'Scatter: 20 points on a box, on its wire', of: scatter(n('box', { 'Size X': 400 }), { Count: 20 }), look: true },
    { name: 'stones on a ball, by chance', of: lit([s, copy(stone(), scatter(s, { Count: 400 }), { 'Random Size': 0.5 })]) },
    { name: 'the same with Distance 45', of: lit([s, copy(stone(), scatter(s, { Count: 400, Distance: 45 }), { 'Random Size': 0.3 })]) },
    { name: 'needles: along the surface', of: lit([s, copy(n('cylinder', { Radius: 9, Top: 0, Height: 110, Detail: 8, Material: pbr('#e8c15a') }), scatter(s, { Count: 700, Distance: 22 }))]) },
    { name: 'trees on a hill: Upright, Slope 50, random', of: lit([hill, copy(tree(), scatter(hill, { Count: 160, Slope: 50, Distance: 42 }), { Upright: true, 'Random Size': 0.4, 'Random Turn': 1 })]) },
    { name: 'the same without Upright', of: lit([hill, copy(tree(), scatter(hill, { Count: 160, Slope: 50, Distance: 42 }), { 'Random Size': 0.4, 'Random Turn': 1 })]) },
    { name: 'three things by chance, a list of colours', of: lit([t, copy([n('box', { 'Size X': 40, 'Size Y': 40, 'Size Z': 40, Round: 6, Material: n('pbr-material', { Colour: RAINBOW }) }), stone('#ffffff', 26), n('cylinder', { Radius: 20, Top: 0, Height: 70, Material: pbr('#e5484d') })], scatter(t, { Count: 350, Distance: 30 }), { 'Random Turn': 1 })]) },
    { name: 'on a text: colours from the points', of: lit([word, copy(n('sphere', { Radius: 9, Detail: 8 }), scatter(word, { Count: 1600, Distance: 11, Colour: RAINBOW }))]) },
    { name: 'on a model with bones, at rest', of: lit([man, copy(stone('#ffd35c', 8), scatter(man, { Count: 700 }))]) },
    { name: 'on a model with bones, bent', of: lit([dancer, copy(stone('#ffd35c', 8), scatter(dancer, { Count: 700 }))]) },
    { name: 'a picture says where', of: lit([g, copy(tree(90), scatter(g, { Count: 420, Density: mask(), Distance: 24 }), { 'Random Size': 0.4, 'Random Turn': 1 })], { Camera: eye(0.05, 0.13) } as never) },
    { name: 'points in Transform of a Box', of: lit([s, n('box', { 'Size X': 30, 'Size Y': 90, 'Size Z': 30, Transform: scatter(s, { Count: 200, Distance: 45 }), Material: pbr('#3e8ed0') })]) },
    { name: 'places of a grid: trees in rows', of: lit([g, copy(tree(110), range(49, 0, 48).map(k => ({ x: (k % 7 - 3) * 125, y: (Math.floor(k / 7) - 3) * 125 })) as never, { 'Random Turn': 1 })], { Camera: eye(0.05, 0.13) } as never) },
    { name: 'copies on copies: a tree of balls', of: lit((() => { const a = copy(n('sphere', { Radius: 70, Material: pbr('#3e8ed0') }), scatter(s, { Count: 30, Distance: 130 })); return [s, a, copy(stone('#ffc83d', 12), scatter(a, { Count: 900, Distance: 16 }))]; })()) },
    { name: '10,000 on a ball', of: lit([s, copy(n('box', { 'Size X': 6, 'Size Y': 60, 'Size Z': 6, Material: n('pbr-material', { Colour: RAINBOW }) }), scatter(s, { Count: 10_000 }), { 'Random Size': 0.6 })]) },
  ];
};
export { at };
