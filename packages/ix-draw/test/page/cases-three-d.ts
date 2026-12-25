// Every node of the shelf 3D with its defaults, then with lists, then together.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { SHADER_STARTERS, shaderPins, type Value } from '@artlux/ix-contracts';
import { files, n, range, rgb, type Case, type Node } from './kit.ts';

export const at = (x: number, y: number, z: number, s = 1, turn = 0): Value => { const a = -turn * Math.PI / 180, c = Math.cos(a) * s, d = Math.sin(a) * s; return { kind: 'transform', m: [c, 0, -d, 0, 0, s, 0, 0, d, 0, c, 0, x, y, z, 1] }; };
export const scene = (all: Node | Node[], more: Record<string, Value | Node> = {}) => n('renderer-3d', { Scene: [all].flat(), Width: 960, Height: 540, ...more });
const ground = (y = -100, more: Record<string, Value> = {}) => n('plane', { Width: 3000, Height: 3000, Transform: at(0, y, 0), Material: n('pbr-material', { Colour: rgb('#5a6070'), Roughness: 0.8 }), ...more });
const ONE = ['box', 'sphere', 'plane', 'cylinder', 'torus', 'capsule', 'quad', 'text-3d', 'curve-3d', 'axis-and-grid'];
const spin = (k: number, r: number) => ({ x: Math.cos(k) * r, z: Math.sin(k) * r }), hue = (h: number) => { const f = (k: number) => { const q = (k + h * 6) % 6; return Math.max(0, Math.min(1, Math.min(q, 4 - q))); }; return { r: f(5), g: f(3), b: f(1) }; };
export const sheet = () => n('renderer-2d', { Layers: [n('circle', { Radius: 380, Paint: [n('fill-paint', { Colour: rgb('#ff5a36') })] }), n('text-2d', { Text: 'Hello', Size: 200 })], Width: 960, Height: 540 });

/** A model as Blender would give it: a part that hangs on another and turns, a picture, light of its own, a bent arm with bones, a ball that changes its form. */
export async function model(): Promise<void> {
  if (files['robot.glb']) return;
  const root = new THREE.Group(), std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o), put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z = 0, to: THREE.Object3D = root) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); to.add(o); return o; };
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#2a6df4'; g.fillRect(0, 0, 64, 32);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.flipY = false;
  put(new THREE.BoxGeometry(0.2, 0.24, 0.14), std({ map, roughness: 0.6 }), 0, 0.12);
  const head = put(new THREE.BoxGeometry(0.12, 0.1, 0.1), std({ color: 0xc0c4cc, metalness: 1, roughness: 0.3 }), 0, 0.3); head.name = 'head';
  put(new THREE.SphereGeometry(0.02), std({ color: 0, emissive: 0xffaa30, emissiveIntensity: 1 }), 0.03, 0.01, 0.05, head); put(new THREE.SphereGeometry(0.02), std({ color: 0, emissive: 0xffaa30 }), -0.03, 0.01, 0.05, head);
  const arm = new THREE.CylinderGeometry(0.025, 0.02, 0.24, 12, 12).translate(0, 0.12, 0), p = arm.attributes.position!, si: number[] = [], sw: number[] = [];
  for (let i = 0; i < p.count; i++) { const k = Math.min(1, Math.max(0, p.getY(i) / 0.24)); si.push(0, 1, 0, 0); sw.push(1 - k, k, 0, 0); }
  arm.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); arm.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const b0 = new THREE.Bone(), b1 = new THREE.Bone(); b1.name = 'hand'; b1.position.y = 0.12; b0.add(b1); const skin = new THREE.SkinnedMesh(arm, std({ color: 0xe5484d })); skin.add(b0); skin.position.set(0.12, 0.2, 0); root.add(skin); skin.updateMatrixWorld(true); skin.bind(new THREE.Skeleton([b0, b1]));
  const ball = new THREE.SphereGeometry(0.05, 24, 12), q = ball.attributes.position!.clone(); for (let i = 0; i < q.count; i++) q.setXYZ(i, 0, q.getY(i) * 1.5, 0); ball.morphAttributes.position = [q]; ball.morphTargetsRelative = true;
  const soft = put(ball, std({ color: 0x46a758 }), -0.17, 0.12); soft.name = 'soft'; soft.updateMorphTargets();
  const turn = (a: number, x: boolean) => new THREE.Quaternion().setFromAxisAngle(x ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1), a).toArray();
  const wave = new THREE.AnimationClip('Wave', 2, [new THREE.QuaternionKeyframeTrack('head.quaternion', [0, 1, 2], [...turn(-0.8, true), ...turn(0.8, true), ...turn(-0.8, true)]), new THREE.QuaternionKeyframeTrack('hand.quaternion', [0, 1, 2], [...turn(0, false), ...turn(-1.4, false), ...turn(0, false)]), new THREE.NumberKeyframeTrack('soft.morphTargetInfluences', [0, 1, 2], [0, 1, 0])]);
  files['robot.glb'] = new Uint8Array(await new GLTFExporter().parseAsync(root, { binary: true, animations: [wave] }) as ArrayBuffer);
}
export const material = (more = {}): Node => n('shader-material', { ...Object.fromEntries(shaderPins(SHADER_STARTERS.material).map(p => [p.name, p.value as never])), Code: SHADER_STARTERS.material, ...more });
const robot = (more: Record<string, Value | Node> = {}) => n('model-file', { File: 'robot.glb', ...more }), bumps = () => n('shader', { Width: 512, Height: 512, Code: 'void main() { vec2 p = fract(uv * 8.0) - 0.5; float r = length(p); vec2 k = r < 0.4 ? p / 0.4 : vec2(0.0); fragColour = vec4(k * 0.5 + 0.5, 1.0, 1.0); }' });

export const cases = async (): Promise<Case[]> => { await model(); return all(); };
const all = (): Case[] => [
  { name: '3D: Renderer alone', of: scene([]) },
  ...ONE.map(u => ({ name: `3D default: ${u}`, of: scene(n(u)) })),
  ...['colour-material', 'pbr-material', 'glass-material'].map(m => ({ name: `3D default: ${m}`, of: scene(n('sphere', { Radius: 200, Material: n(m) })) })),
  { name: '3D: glass on a background', of: scene([n('sphere', { Radius: 200, Material: n('glass-material') }), n('box', { Transform: at(-200, 0, -300), Material: n('pbr-material', { Colour: rgb('#e5484d') }) }), ground()], { Background: rgb('#20242c') }) },
  { name: '3D: glass, see-through', of: scene([n('sphere', { Radius: 200, Material: n('glass-material') })], { Opacity: 0 }) },
  { name: '3D: see-through', of: scene([n('box', { Round: 20 })], { Opacity: 0 }) },
  ...['directional-light', 'point-light', 'spot-light', 'ambient-light', 'skybox-light', 'fog'].map(l => ({ name: `3D default: ${l}`, of: scene([n(l), n('box'), n('sphere', { Transform: at(250, 0, 0) }), ground()]) })),
  { name: '3D default: camera', of: scene([n('box'), ground()], { Camera: n('camera') }) },
  { name: '3D: camera, flat', of: scene([n('box'), ground()], { Camera: n('camera', { Flat: true, X: 800, Y: 800, Z: 800 }) }) },
  { name: '3D default: orbit-camera', of: scene([n('box'), ground()], { Camera: n('orbit-camera') }) },
  { name: '3D default: effects', of: scene([n('box'), ground()], { Effects: n('effects') }) },
  { name: '3D: bloom', of: scene([n('sphere', { Transform: range(5, -400, 400).map(x => at(x, 0, 0)), Radius: 60, Material: n('pbr-material', { Glow: [0, 0.2, 0.4, 0.6, 0.8].map(hue), 'Glow Amount': 4 }) }), ground()], { Effects: n('effects', { Bloom: 0.6 }) }) },
  { name: '3D: focus', of: scene([n('box', { 'Size X': 100, 'Size Y': 100, 'Size Z': 100, Transform: range(9, 0, 8).map(k => at(k * 90 - 360, 0, 500 - k * 250)) }), ground()], { Effects: n('effects', { Blur: 0.7 }) }) },
  { name: '3D: vignette, grain, contrast', of: scene([n('torus'), ground()], { Background: rgb('#506080'), Effects: n('effects', { Vignette: 0.8, Grain: 0.6, Contrast: 1.3, Saturation: 0.3 }) }) },
  { name: '3D: 200 boxes', of: scene([n('box', { Transform: range(200, 0, 199).map(k => { const p = spin(k * 0.35, 80 + k * 2.2); return at(p.x, 0, p.z, 0.3, k * 20); }), 'Size Y': range(200, 100, 900), Material: n('pbr-material', { Colour: range(200, 0, 1).map(hue), Roughness: 0.35 }) }), ground()], { Camera: n('orbit-camera', { Pitch: 0.09, Distance: 1300 }) }) },
  { name: '3D: metal and rough', of: scene(n('sphere', { Radius: 45, Transform: Array.from({ length: 24 }, (_, k) => at((k % 8 - 3.5) * 110, (Math.floor(k / 8) - 1) * -110, 0)), Material: n('pbr-material', { Colour: rgb('#ffc070'), Metalness: range(24, 0, 23).map(k => Math.floor(k / 8) / 2), Roughness: range(24, 0, 23).map(k => k % 8 / 7) }) })) },
  { name: '3D: clear copies', of: scene([n('box', { Transform: range(9, 0, 8).map(k => at((k - 4) * 60, 0, (4 - k) * 60)), 'Size X': 160, Material: n('pbr-material', { Colour: range(9, 0, 0.8).map(hue), Opacity: 0.35 }) }), ground()], { Background: rgb('#20242c') }) },
  { name: '3D: text, accents, depth', of: scene([n('text-3d', { Text: 'Été, garçon, cœur\nŁódź 123', Size: 110, Depth: 40, Material: n('pbr-material', { Colour: rgb('#7cb7ff') }) }), ground(-220)]) },
  { name: '3D: words in a list', of: scene(n('text-3d', { Text: ['One', 'Two', 'Three'], Transform: [at(0, 200, 0), at(0, 0, 0), at(0, -200, 0)], Size: [60, 100, 140], Depth: 10 })) },
  { name: '3D: picture on quad, box', of: scene([n('quad', { Picture: sheet(), Transform: at(-250, 50, 0) }), n('box', { Transform: at(250, 50, 0, 1, 30), 'Size X': 300, 'Size Y': 300, 'Size Z': 300, Material: n('pbr-material', { Picture: sheet(), Colour: rgb('#88aaff') }) }), ground()]) },
  { name: '3D: quads to the camera', of: scene(n('quad', { Picture: sheet(), Size: 120, Facing: 'Camera', Transform: range(12, 0, 11).map(k => { const p = spin(k / 12 * 6.283, 350); return at(p.x, 0, p.z); }) }), { Camera: n('orbit-camera', { Pitch: 0.12, Yaw: 0.05 }) }) },
  { name: '3D: ring, part', of: scene([n('torus', { Radius: [100, 200, 300], Thickness: [30, 40, 50], Part: [0.25, 0.5, 0.75] })]) },
  { name: '3D: curve, part', of: scene(n('curve-3d', { X: range(60, 0, 59).map(k => Math.cos(k * 0.3) * 300), Y: range(60, -250, 250), Z: range(60, 0, 59).map(k => Math.sin(k * 0.3) * 300), Thickness: 20, Part: 0.8, Material: n('pbr-material', { Metalness: 1, Roughness: 0.25, Colour: rgb('#ffb070') }) })) },
  { name: '3D: group in group, touch', of: (() => { const tree = n('group-3d', { Entities: [n('cylinder', { Radius: 14, Top: 8, Height: 80, Transform: at(0, 40, 0), Material: n('pbr-material', { Colour: rgb('#8a5a3a') }) }), n('cylinder', { Radius: 50, Top: 0, Height: 140, Transform: at(0, 140, 0), Material: n('pbr-material', { Colour: rgb('#3c9a5f') }) })] }); return scene([n('touch-3d', { Entities: [n('group-3d', { Entities: [n('group-3d', { Entities: [tree], Transform: [at(-60, 0, 0), at(60, 0, 0, 0.7)] })], Transform: range(9, 0, 8).map(k => at((k % 3 - 1) * 300, -100, (Math.floor(k / 3) - 1) * 300)) })] }), ground()], { Camera: n('orbit-camera', { Pitch: 0.08 }) }); })() },
  { name: '3D: one thing twice', of: (() => { const b = n('box', { 'Size X': 120, 'Size Y': 120, 'Size Z': 120, Transform: at(-150, 0, 0) }); return scene([b, n('group-3d', { Entities: [b], Transform: at(300, 0, 0, 1.5) }), ground()]); })() },
  { name: '3D: many lamps', of: scene([n('point-light', { X: range(6, -500, 500), Y: 80, Z: 100, Radius: 500, Colour: range(6, 0, 0.9).map(hue) }), n('ambient-light', { Intensity: 0.1 }), n('box', { Transform: range(11, -500, 500).map(x => at(x, -50, 0, 0.3)) }), ground()]) },
  { name: '3D: slide from a spot', of: scene([n('spot-light', { X: 0, Y: 500, Z: 700, Picture: sheet(), Angle: 50 }), n('box', { Transform: at(0, 0, -100) }), ground()]) },
  { name: '3D: panorama', of: (() => { const g = n('gradient-fx', { From: rgb('#ffb070'), To: rgb('#203a70'), Angle: 90, Width: 1024, Height: 512 }); return scene([n('skybox-light', { Picture: g, Background: true }), n('sphere', { Radius: 200, Material: n('pbr-material', { Metalness: 1, Roughness: 0.05 }) })]); })() },
  { name: '3D: large scene', of: scene([ground(0, { Width: 40000, Height: 40000 }), n('box', { 'Size Y': range(60, 300, 2400), Transform: range(60, 0, 59).map(k => { const p = spin(k * 2.4, 300 + k * 90); return at(p.x, 300, p.z, 1, k * 30); }) })], { Camera: n('camera', { X: 3000, Y: 3500, Z: 7000 }) }) },
  { name: '3D: tiny scene', of: scene([ground(0, { Width: 40, Height: 40 }), n('box', { 'Size X': 5, 'Size Y': 5, 'Size Z': 5, Transform: at(0, 2.5, 0) })], { Camera: n('camera', { X: 5, Y: 10, Z: 25 }) }) },
  { name: '3D default: quad, for the author', of: scene([n('quad'), n('curve-3d', { Transform: at(0, 300, 0) })]), view: { helpers: true } },
  { name: '3D default: model-file', of: scene([robot({ Transform: at(0, -100, 0) }), ground()]) },
  { name: '3D: models, sizes, time', of: scene([robot({ Transform: [at(-350, -100, 0), at(0, -100, 0, 1, 30), at(350, -100, 0, 1, -30)], Size: [200, 300, 400], Time: 1 }), ground()]) },
  { name: '3D: model, other material', of: scene([robot({ Transform: at(0, -100, 0), Size: 500, Material: n('pbr-material', { Picture: sheet(), Metalness: 0.2 }) }), ground()]) },
  { name: '3D: quad lit, up', of: scene([n('quad', { Picture: sheet(), Lit: true, Size: 300, Transform: at(-100, 60, -200) }), n('quad', { Picture: sheet(), Facing: 'Up', Size: 300, Transform: at(200, -95, 150) }), n('quad', { Picture: sheet(), Size: 200, Opacity: [1, 0.5, 0.2], Transform: [at(-450, 0, 100), at(-350, 0, 150), at(-250, 0, 200)] }), ground()]) },
  { name: '3D: shader material, 9 copies', of: scene([n('sphere', { Radius: 60, Detail: 96, Transform: range(9, 0, 8).map(k => at((k % 3 - 1) * 220, 0, (Math.floor(k / 3) - 1) * 220)), Material: material() }), ground()], { Camera: n('orbit-camera', { Pitch: 0.09 }) }), t: 1500 },
  { name: '3D: normal map, repeat', of: scene([n('sphere', { Radius: 150, Transform: at(-180, 60, 0), Material: n('pbr-material', { 'Normal Map': bumps(), Repeat: 3, Colour: rgb('#c08040') }) }), n('box', { Transform: at(200, 50, 0, 1.4), Material: n('pbr-material', { Picture: sheet(), 'Roughness Map': n('checkerboard-fx', { Width: 512, Height: 512 }), Metalness: 0.6, Repeat: 2 }) }), ground()]) },
  { name: '3D: the author looks', of: scene([n('box'), n('directional-light', { X: 400 }), n('spot-light', { X: -500 }), n('point-light', { X: 300, Y: 200, Z: 200 }), ground()], { Camera: n('camera', { X: 300, Z: 700 }) }), view: { helpers: true, camera: { kind: 'transform', m: [0.8, 0, -0.6, 0, -0.2, 0.94, -0.27, 0, 0.564, 0.342, 0.752, 0, 1100, 700, 1500, 1] } } },
  ...['box', 'quad', 'curve-3d', 'group-3d', 'point-light', 'axis-and-grid'].map((u): Case => ({ name: `3D alone: ${u}`, of: n(u, u === 'group-3d' ? { Entities: [n('box', { 'Size X': 60 }), n('sphere', { Transform: at(200, 0, 0) })] } : {}), look: true })),
  ...[n('pbr-material', { Colour: rgb('#e5484d') }), n('colour-material', { Colour: rgb('#3e7bfa') }), n('glass-material'), material(), n('effects', { Bloom: 0.5 }), n('camera')].map((of): Case => ({ name: `3D alone: ${of.use.split('/')[1]}`, of, look: true })),
];
