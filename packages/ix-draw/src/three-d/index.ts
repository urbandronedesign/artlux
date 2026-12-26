// The 3D part: the Renderer, how a thing is shown alone, and the things for the table.
import * as THREE from 'three';
import { HAND } from '@artlux/ix-contracts';
import type { Point, Value } from '@artlux/ix-contracts';
import type { Ctx, Finger, Key, Maker, Part, Surface, View } from '../api.ts';
import { num, tint } from '../core/copies.ts';
import { Air } from './air.ts';
import { Card } from './card.ts';
import { around, orbit, PLAIN, usualEye } from './around.ts';
import { light, one, stamp, type Entity, type Eye, type Look, type Shape } from './entity.ts';
import { finger3, type Held } from './fingers.ts';
import { movePoints } from './moves.ts';
import { modelParts } from './parts.ts';
import { touchPlaces, type Cast, type Ground } from './places.ts';
import { Finish, type Edges } from './finish.ts';
import { copyToPoints, pins, scatter, withPoints, type Points } from './points.ts';
import { gridParts, gridSurfaces, Things } from './shapes.ts';
import { inPicture, middleOf, offAxis, point, sides, Stage } from './stage.ts';
import { colourMaterial, EMPTY, glassMaterial, pbrMaterial, ready, tones } from './surface.ts';

type Camera = THREE.PerspectiveCamera | THREE.OrthographicCamera;
/** What the renderer shows when it is asked: its scene, its cameras, what it was told. */
interface Scene3 { stage: Stage; persp: THREE.PerspectiveCamera; ortho: THREE.OrthographicCamera; sun: THREE.DirectionalLight; all: Entity[]; eye: Eye | null; look: Look; colour: THREE.Color; opacity: number; edges: Edges; signs: string; helpers: Helpers | null; fingers: Map<number, Held>; /** Every *TouchPlaces* that heard of a finger here: it hears of its end too, wherever it stands then. */ grounds: Set<Ground>; key: Key; size: { width: number; height: number }; /** What a look from a side was made to hold. */ framed?: THREE.Box3;
  /** What three.js draws behind glass into: one for each scene, and it never frees them. */ behind: Set<THREE.WebGLRenderTarget> }
interface Shot { eye: Eye; look: Look; colour: THREE.Color; opacity: number; edges?: Edges; view: View | null; still: boolean }

let toned = false;
export function threeD(): Part {
  if (!toned) { tones(); toned = true; }
  const things = new Things(), card = new Card();
  let finish = new Finish(), air = new Air();
  const start = (): Scene3 => {
    const sun = new THREE.DirectionalLight(0xffffff, 2.4), stage = new Stage(false, card);
    sun.castShadow = true; stage.scene.add(sun, sun.target);
    return { stage, persp: new THREE.PerspectiveCamera(), ortho: new THREE.OrthographicCamera(), sun, all: [], eye: null, look: PLAIN, colour: new THREE.Color(0), opacity: 1, edges: 'Automatic', signs: '', helpers: null, fingers: new Map(), grounds: new Set(), key: '', size: { width: 16, height: 9 }, behind: new Set() };
  };
  const end = (s: Scene3): void => { for (const g of s.grounds) { g.leave(s.key); g.leave(`${s.key}#view`); } for (const h of s.fingers.values()) for (const x of h.holds) x.fingers.drop(); s.fingers.clear(); s.helpers?.dispose(); s.sun.dispose(); s.stage.dispose(); for (const t of s.behind) t.dispose(); };

  /** Which camera, for a picture of this shape. It sees from close before it to behind the last thing. */
  function aim(s: Scene3, eye: Eye, view: View | null, w: number, h: number): Camera {
    const own = view?.camera, angle = own ? view.angle ?? 45 : eye.angle, c: Camera = eye.flat && !own ? s.ortho : s.persp;
    if (own) { new THREE.Matrix4().fromArray(own.m).decompose(c.position, c.quaternion, c.scale); c.scale.setScalar(1); }
    else point(c, eye);
    c.updateMatrixWorld();
    const b = s.stage.bounds, ahead = -b.center.clone().applyMatrix4(c.matrixWorldInverse).z, far = Math.max(10, ahead + b.radius) * 1.02 + 10, most = view?.helpers ? Math.max(far, 20_000) : far;
    if (c === s.ortho) { const half = eye.at.distanceTo(eye.to) * Math.tan(THREE.MathUtils.degToRad(angle / 2)); Object.assign(c, { left: -half * w / h, right: half * w / h, top: half, bottom: -half, near: Math.min(0, ahead - b.radius) - 10, far: most }); }
    else Object.assign(c, { fov: angle, aspect: w / h, near: Math.max(most / 20_000, Math.min(most * 0.5, (ahead - b.radius) * 0.9)), far: most });
    // A place of one's own has a lens of its own.
    offAxis(c, w, h, own ? null : eye.shift, view?.part);
    c.updateProjectionMatrix();
    return c;
  }
  /** Light, when the patch has none: a studio, and a sun with a shadow. */
  function enlighten(ctx: Ctx, s: Scene3, looks: Eye, aspect: number): void {
    const { stage } = s, { scene, sky } = stage, r = ctx.renderer;
    s.sun.visible = s.sun.castShadow = !stage.lit;
    if (!stage.lit) { s.sun.position.set(-600, 900, 420); s.sun.target.position.set(0, 0, 0); }
    if (sky?.picture) {
      const p = air.take(r, sky.picture, true, sky.background && !sky.blur);
      scene.environment = p.soft!.texture; scene.environmentIntensity = sky.intensity;
      scene.background = sky.background ? sky.blur ? p.soft!.texture : p.cube!.texture : null; scene.backgroundBlurriness = sky.blur * 0.6; scene.backgroundIntensity = sky.intensity;
    } else {
      scene.environment = air.studio(r);
      // Beside a lamp of the author only a breath of it, so that metal is not black. With an AmbientLight not even that: then it is they who say how dark it is.
      scene.environmentIntensity = sky ? sky.intensity * 0.4 : !stage.lit ? 0.3 : stage.soft ? 0 : 0.06;
      scene.background = sky?.background ? scene.environment : null; scene.backgroundBlurriness = 0.35; scene.backgroundIntensity = sky?.intensity ?? 1;
      if (!sky && stage.lit && stage.soft) scene.environment = null;
    }
    const turn = -THREE.MathUtils.degToRad(sky?.turn ?? 0); scene.environmentRotation.set(0, turn, 0); scene.backgroundRotation.set(0, turn, 0);
    for (const l of stage.lamps) if (l.lamp.kind === 'spot') { const t = l.light as THREE.SpotLight, p = l.of.picture; t.map = p ? air.take(r, p, false).light.texture : null; }
    const eye = middleOf(looks, aspect); stage.shadows(eye);
    if (!stage.lit) stage.fitted(s.sun, eye);
  }
  /** True: every shader is there. The driver makes them beside us, and the old picture stays meanwhile. */
  function shaders(ctx: Ctx, s: Scene3, camera: Camera, room: THREE.WebGLRenderTarget): boolean {
    const sign = s.stage.sign();
    if (sign === s.signs) return true;
    const r = ctx.renderer, was = r.getRenderTarget(), shine = s.stage.shine(), own = s.stage.materials().map(m => m.userData as { again?(scene: unknown, shine: string): boolean; takes?(program: unknown, scene: unknown, shine: string): boolean });
    // A material that this scene refused is tried again when other lamps shine: it is there in the next image.
    if (own.filter(o => o.again?.(s, shine)).length) return false;
    r.setRenderTarget(room);
    try { r.compile(s.stage.scene, camera); } finally { r.setRenderTarget(was); }
    for (const m of s.stage.materials()) { const p = (r.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram; if (p && !p.isReady()) return false; }
    // A material of an author that does not go together with this scene: it is told, and gives its old surface for the next image. The old picture stays until then.
    let bad = false;
    for (const m of s.stage.materials()) { const o = m.userData as (typeof own)[0], p = o.takes && (r.properties.get(m) as { currentProgram?: unknown }).currentProgram; if (p && !o.takes!(p, s, shine)) bad = true; }
    if (bad) return false;
    s.signs = sign;
    return true;
  }
  /** From a place of the picture through its camera, to the thing of a TouchPlaces. */
  const through = (s: Scene3, c: Camera, g: Ground, w: number, h: number): Cast => at => { const ray = new THREE.Raycaster(); ray.setFromCamera(inPicture(at, w, h), c); return s.stage.meet(g, ray); };
  /** An eye that is not the one of the piece. Out of focus or in the fog would tell nothing, but that is the look of the piece: it stays. */
  function elsewhere(s: Scene3, from: NonNullable<View['from']>, held: boolean, shape: number): Eye {
    const eye: Eye = { ...usualEye(), angle: 45 };
    if (typeof from === 'object') { eye.at.fromArray(from.at); eye.to.fromArray(from.to); if (eye.at.distanceToSquared(eye.to) < 1e-6) eye.at.z += 1; return eye; }
    const box = held && s.framed ? s.framed : s.framed = s.stage.tight(), size = box.getSize(new THREE.Vector3()), way = { front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0], top: [0, 1, 0], corner: [0.6, 0.55, 1] }[from] as [number, number, number], round = Math.max(1, size.length() / 2), across = from === 'left' || from === 'right' ? size.z : size.x, up = from === 'top' ? size.z : size.y, half = Math.tan(17 * Math.PI / 180);
    eye.angle = 34; eye.flat = from !== 'corner'; box.getCenter(eye.to);
    // Flat, the way there changes nothing but the size: half the height of the picture is its length times `half`.
    eye.at.fromArray(way).normalize().multiplyScalar(eye.flat ? Math.max(1, up / 2, across / 2 / shape) * 1.08 / half : round * 1.02 / Math.min(1, shape) / Math.sin(17 * Math.PI / 180)).add(eye.to);
    return eye;
  }
  function shoot(ctx: Ctx, s: Scene3, o: Shot, into: THREE.WebGLRenderTarget): void {
    const r = ctx.renderer, w = into.width, h = into.height, { scene } = s.stage;
    s.size = { width: w, height: h };
    s.stage.hints = !!o.view || o.still;
    s.stage.hang(s.all);
    if (o.view?.from) o = { ...o, eye: elsewhere(s, o.view.from, !!o.view.held, w / h) };
    for (const { text, of } of s.stage.said) ctx.problem(text, undefined, of);
    const room = finish.room(w, h, o.look.blur > 0, o.edges);
    enlighten(ctx, s, o.eye, w / h);
    if (o.view?.helpers) (s.helpers ??= new Helpers(things)).show(s.stage, o.view.camera ? o.eye : null, w / h); else if (s.helpers) s.helpers.root.visible = false;
    const camera = aim(s, o.eye, o.view, w, h);
    s.stage.arrange(camera);
    if (!o.still && s.stage.grounds.size) { const sign = `${w / h} ${camera.matrixWorld.elements.join()} ${[5, 8, 9, 12, 13].map(k => camera.projectionMatrix.elements[k]).join()}`; s.key = ctx.key; for (const g of s.stage.grounds.keys()) { s.grounds.add(g); g.look(o.view ? `${ctx.key}#view` : ctx.key, sign, !!o.view, through(s, camera, g, w, h), false); } }
    const was = { target: r.getRenderTarget(), tone: r.toneMapping, exposure: r.toneMappingExposure, colour: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha() };
    r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = o.look.exposure;
    try {
      if (!o.still && !shaders(ctx, s, camera, room)) { ctx.wait(); return; }
      EMPTY.value = o.opacity < 1; r.setClearColor(o.colour, o.opacity); r.setRenderTarget(room); glass(r, s.behind, () => r.render(scene, camera));
    } finally { r.toneMapping = was.tone; r.toneMappingExposure = was.exposure; r.setClearColor(was.colour, was.alpha); r.setRenderTarget(was.target); }
    finish.run(ctx, room, o.look, camera, o.eye.at.distanceTo(o.eye.to), into);
  }

  const renderer: Maker<Scene3> = {
    use: 'artlux/renderer-3d@1', make: start, gives: () => null, free: end,
    update(ctx, s, i: Record<string, Value>) {
      s.edges = i.Edges === 'Best' || i.Edges === 'Fast' ? i.Edges : 'Automatic';
      s.all = ctx.all<Entity>(i.Scene); s.eye = ctx.get<Eye>(i.Camera); s.look = ctx.get<Look>(i.Effects) ?? PLAIN;
      light(tint(i.Background, 0, { r: 0, g: 0, b: 0 }), s.colour); s.opacity = Math.min(1, Math.max(0, num(i.Opacity, 0, 1)));
    },
    draw(ctx, s, _, into) { shoot(ctx, s, { eye: s.eye ?? usualEye(), look: s.look, colour: s.colour, opacity: s.opacity, edges: s.edges, view: ctx.view, still: false }, into); },
    tap(ctx, s, _, at, kind, finger) {
      // A picture on a Quad comes first: what it does not want goes on as if it were a plain card.
      { const { width: w, height: h } = s.size; if (s.stage.onQuad(finger, kind, inPicture(at, w, h), aim(s, s.eye ?? usualEye(), ctx.view, w, h))) return true; }
      const { width, height } = s.size, grounds = kind === 'down' || kind === 'move' ? s.stage.grounds.keys() : s.grounds; let on = false;
      if (s.stage.grounds.size || s.grounds.size) { const c = aim(s, s.eye ?? usualEye(), ctx.view, width, height); for (const g of grounds) { s.grounds.add(g); if (g.finger(ctx.view ? `${ctx.key}#view` : ctx.key, kind, finger, at, through(s, c, g, width, height))) on = true; } }
      // On an output it may slide onto the thing later; in the view of the author a pull beside it turns the view.
      if (kind === 'down' && !ctx.view && s.stage.grounds.size) on = true;
      return finger3(s.fingers, kind, finger, at, () => { const { width: w, height: h } = s.size; return s.stage.under(inPicture(at, w, h), aim(s, s.eye ?? usualEye(), ctx.view, w, h)); }, HAND.slack * ctx.hand, s.stage.hears) || on; },
  };

  // ── Alone, for the pointer on a wire ──
  let alone: Scene3 | null = null, ground: Shape | null = null, ball: Shape | null = null;
  const show = (ctx: Ctx, all: Entity[], into: THREE.WebGLRenderTarget, look = PLAIN, floor = true): void => {
    const s = alone ??= start(), b = s.stage.bounds;
    ground ??= { is: 'shape', stamp: stamp(), copies: 1, shadow: false, parts: [{ geometry: things.shapes.take('plane 1 true', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), surface: { material: ready(new THREE.MeshStandardMaterial({ color: light({ r: 0.2, g: 0.21, b: 0.24 }), roughness: 0.9 })), clear: true }, m: one(), count: 1 }] };
    s.stage.hints = true; s.stage.hang(all);
    // A light alone is nothing to see: it shines on a ball.
    if (!b.radius) s.stage.hang(all = [...all, round(things.usual(false))]);
    const g = ground.parts[0]!.m;
    const box = new THREE.Box3(); s.stage.root.children.forEach(o => { const x = new THREE.Box3().setFromObject(o); if (!x.isEmpty()) box.union(x); }); const size = box.getBoundingSphere(new THREE.Sphere()), r = Math.max(1, size.radius), c = size.center, low = box.min.y;
    g[0] = g[10] = r * 200; g[12] = c.x; g[13] = low - r * 0.002; g[14] = c.z; ground.stamp = stamp();
    s.all = floor ? [...all, ground] : all;
    // The camera must not take the ground for the scene.
    shoot(ctx, s, { eye: { ...usualEye(), at: orbit(-0.07, 0.06, r / Math.sin(THREE.MathUtils.degToRad(17)), c), to: c, angle: 34 }, look, colour: light({ r: 0.09, g: 0.1, b: 0.115 }), opacity: 1, view: null, still: true }, into);
  };
  const round = (surface: Surface): Shape => { ball ??= { is: 'shape', stamp: 0, copies: 1, shadow: true, parts: [{ geometry: things.shapes.take('sphere 64', () => new THREE.SphereGeometry(1, 64, 32)), surface, m: one(), count: 1 }] }; const p = ball.parts[0]!; p.surface = surface; p.m[0] = p.m[5] = p.m[10] = 100; ball.stamp = stamp(); return ball; };
  /** Without a light of its own: a pin on the dark side must be seen as well. */
  let mark: Surface | null = null;
  const marked = (p: Points): Entity[] => { const surface = mark ??= { material: ready(new THREE.MeshBasicMaterial({ color: light({ r: 1, g: 0.72, b: 0.25 }) }), true), clear: true }; if (p.tint) light({ r: 1, g: 1, b: 1 }, (surface.material as THREE.MeshBasicMaterial).color); else light({ r: 1, g: 0.72, b: 0.25 }, (surface.material as THREE.MeshBasicMaterial).color);
    return pins(p, { geometry: things.shapes.take('pin head', () => new THREE.SphereGeometry(1, 12, 8)), surface }, { geometry: things.shapes.take('pin', () => new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0)), surface }); };
  const look: Part['look'] = {
    entity: (ctx, e, into) => show(ctx, [e as Entity], into),
    points: (ctx, p, into) => show(ctx, marked(p as Points), into),
    material: (ctx, m, into) => { const x = m as Surface | THREE.Material; show(ctx, [round((x as THREE.Material).isMaterial ? { material: x as THREE.Material } : x as Surface)], into); },
    effects: (ctx, l, into) => show(ctx, [round(things.usual(false))], into, l as Look),
  };

  // ── On the table ──
  const tables = new Map<Key, { stage: Stage; used: number }>(), touched = new Map<number, Held>(), over = new Map<number, Stage>(), TABLE = 'table';
  /** One looks at the table from far above: straight down is near enough. */
  const down = (s: Stage, g: Ground): Cast => at => s.meet(g, new THREE.Raycaster(new THREE.Vector3(at.x, 1e5, at.y), new THREE.Vector3(0, -1, 0)));
  return {
    makers: [renderer, ...[...things.makers(), ...around, { ...copyToPoints, update: (ctx: Ctx, s: Parameters<typeof copyToPoints.update>[1], i: Record<string, Value>) => { card.on(ctx.renderer); copyToPoints.update(ctx, s, i); } }, modelParts(things), touchPlaces].map(m => withPoints(m)), colourMaterial, pbrMaterial, glassMaterial, scatter, movePoints], look,
    hang(all, key, now, say) {
      let t = tables.get(key);
      if (!t) tables.set(key, t = { stage: new Stage(true, card), used: 0 });
      t.used = now.t; t.stage.hang(all as Entity[]); for (const g of t.stage.grounds.keys()) g.look(TABLE, key, false, down(t.stage, g), true);
      for (const { text, of } of t.stage.said) say(of, text);
      // Another list of names is another set: the one before is let go at once, as its things may stand in both.
      for (const [k, x] of tables) if (k !== key && Math.abs(now.t - x.used) > 1000) { x.stage.dispose(); tables.delete(k); }
      return [t.stage.root];
    },
    touch: (o, instance, kind, finger, _, at) => {
      const t = [...tables.values()].find(x => x.stage.has(o)); if (t && kind === 'down') over.set(finger, t.stage);
      const on = over.get(finger); if (on) for (const g of on.grounds.keys()) g.finger(TABLE, kind, finger, at, down(on, g)); if (kind === 'up' || kind === 'cancel') over.delete(finger);
      return finger3(touched, kind, finger, at, () => t?.stage.hit(o, instance) ?? null, HAND.slack); },
    end() { finish.end(); air.end(); card.end(); },
    dispose() {
      for (const t of tables.values()) t.stage.dispose(); tables.clear(); touched.clear(); over.clear();
      if (alone) end(alone); ground?.parts[0]!.surface.material.dispose(); mark?.material.dispose(); alone = ground = ball = mark = null;
      things.dispose(); card.dispose(); finish.dispose(); air.dispose(); finish = new Finish(); air = new Air();
    },
  };
}
/** Remembers the targets that three.js makes for glass: nothing else in a scene has mipmaps and many samples. */
function glass(r: THREE.WebGLRenderer, found: Set<THREE.WebGLRenderTarget>, draw: () => void): void {
  const set = r.setRenderTarget;
  r.setRenderTarget = function (this: THREE.WebGLRenderer, t, ...more) { if (t && t.samples > 0 && (t as THREE.WebGLRenderTarget).texture.generateMipmaps) found.add(t as THREE.WebGLRenderTarget); set.call(this, t, ...more); };
  try { draw(); } finally { r.setRenderTarget = set; }
}

/** What only the author sees: axis and grid, where lights stand and look, and what the camera of the patch sees. */
class Helpers {
  readonly root = new THREE.Group();
  private readonly lines = new THREE.LineSegments(new THREE.BufferGeometry(), ready(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, fog: false, depthTest: false }), true));
  private readonly owned: { dispose(): void }[] = [];
  constructor(things: Things) {
    const m = gridSurfaces(t => { this.owned.push(t); return t; });
    for (const p of gridParts(things.shapes, m, 4000, () => null, 1, 2)) { const x = new THREE.InstancedMesh(p.geometry, p.surface.material, 1); x.instanceMatrix.array.set(p.m); x.frustumCulled = false; this.root.add(x); this.owned.push(x); }
    this.lines.frustumCulled = false; this.lines.renderOrder = 1000; this.root.add(this.lines);
  }
  show(stage: Stage, eye: Eye | null, aspect: number): void {
    if (this.root.parent !== stage.scene) stage.scene.add(this.root);
    this.root.visible = true;
    const p: number[] = [], c: number[] = [], put = (a: THREE.Vector3, b: THREE.Vector3, k: THREE.Color) => { p.push(a.x, a.y, a.z, b.x, b.y, b.z); c.push(k.r, k.g, k.b, k.r, k.g, k.b); }, ring = (at: THREE.Vector3, r: number, x: THREE.Vector3, y: THREE.Vector3, k: THREE.Color) => { for (let i = 0; i < 24; i++) { const q = (j: number) => at.clone().addScaledVector(x, Math.cos(j / 12 * Math.PI) * r).addScaledVector(y, Math.sin(j / 12 * Math.PI) * r); put(q(i), q(i + 1), k); } };
    const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
    for (const { lamp, light: l } of stage.lamps) {
      const k = lamp.colour.clone().lerp(new THREE.Color(1, 0.9, 0.5), 0.3), at = l.position;
      if (lamp.kind === 'point') { ring(at, 20, X, Y, k); ring(at, 20, X, Z, k); ring(at, 20, Y, Z, k); continue; }
      const to = (l as THREE.SpotLight).target.position, way = to.clone().sub(at).normalize(), a = new THREE.Vector3().crossVectors(way, Math.abs(way.y) > 0.99 ? X : Y).normalize(), b = new THREE.Vector3().crossVectors(way, a);
      if (lamp.kind === 'sun') { const s = to.clone().addScaledVector(way, -Math.min(700, at.distanceTo(to))); ring(s, 30, a, b, k); for (let i = 0; i < 4; i++) { const o = s.clone().addScaledVector(i % 2 ? a : b, i < 2 ? 30 : -30); put(o, o.clone().addScaledVector(way, 120), k); } }
      else { const far = Math.min(at.distanceTo(to), lamp.radius), r = Math.tan(THREE.MathUtils.degToRad(lamp.angle / 2)) * far, end = at.clone().addScaledVector(way, far); ring(end, r, a, b, k); for (let i = 0; i < 4; i++) put(at, end.clone().addScaledVector(i % 2 ? a : b, i < 2 ? r : -r), k); }
    }
    if (eye) {
      const k = new THREE.Color(0.45, 0.65, 1), way = eye.to.clone().sub(eye.at), far = Math.min(way.length(), 300); way.normalize();
      const { right: a, up: b } = sides(eye), up = Math.tan(THREE.MathUtils.degToRad(eye.angle / 2)) * far, at = eye.at.clone().addScaledVector(way, far).addScaledVector(a, eye.shift.x * 2 * up * aspect).addScaledVector(b, eye.shift.y * 2 * up), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => at.clone().addScaledVector(a, x! * up * aspect).addScaledVector(b, y! * up));
      q.forEach((v, i) => { put(eye.at, v, k); put(v, q[(i + 1) % 4]!, k); }); put(q[2]!, at.clone().addScaledVector(b, up * 1.4), k); put(q[3]!, at.clone().addScaledVector(b, up * 1.4), k);
    }
    this.lines.geometry.dispose(); this.lines.geometry = new THREE.BufferGeometry(); this.lines.visible = p.length > 0;
    this.lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.lines.geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  }
  dispose(): void { this.root.removeFromParent(); this.lines.geometry.dispose(); (this.lines.material as THREE.Material).dispose(); for (const o of this.owned) o.dispose(); }
}
