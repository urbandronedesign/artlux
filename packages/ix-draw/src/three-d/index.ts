// The 3D part: the Renderer, how a thing is shown alone, and the things for the table.
import * as THREE from 'three';
import { HAND } from '@artlux/ix-contracts';
import type { Value } from '@artlux/ix-contracts';
import type { Ctx, Key, Maker, Part, Send, Surface, View } from '../api.ts';
import { num, tint } from '../core/copies.ts';
import { missing, picturesOf } from '../core/send.ts';
import { Air, MIXED, type Needs } from './air.ts';
import { Card } from './card.ts';
import { around, orbit, PLAIN, usualEye } from './around.ts';
import { lowAt } from '../core/hdr.ts';
import { isObject, light, one, stamp, type Entity, type Eye, type Look, type Part3, type Particles, type Shape, type World } from './entity.ts';
import { backdrop, dome } from './dome.ts';
import { finger3, type Held } from './fingers.ts';
import { flock } from './flock-points.ts';
import { movePoints } from './moves.ts';
import { modelParts } from './parts.ts';
import { particleSystem } from './particle-node.ts';
import type { Hanging } from './particle-dots.ts';
import { Flow } from './particles.ts';
import { landMakers, shown, Worlds, type LandThing } from '../sdf/world.ts';
import { Tiles } from '../sdf/land-look.ts';
import { SdfNodes, type SdfPiece } from '../sdf/nodes.ts';
import { touchPlaces, type Cast, type Ground } from './places.ts';
import { Finish, type Edges } from './finish.ts';
import { Clear } from './clear.ts';
import { foams } from './foam.ts';
import { sea, type Day } from './sea.ts';
import { copyToPoints, pins, scatter, withPoints, type Points } from './points.ts';
import { gridParts, gridSurfaces, Things } from './shapes.ts';
import { ballOf } from './seen.ts';
import { toScreen } from './to-screen.ts';
import { inPicture, middleOf, noPicture, offAxis, point, sides, Stage } from './stage.ts';
import { colourMaterial, EMPTY, fine, glassMaterial, pbrMaterial, ready, tones } from './surface.ts';

type Camera = THREE.PerspectiveCamera | THREE.OrthographicCamera;
/** What the renderer shows when it is asked: its scene, its cameras, what it was told. */
interface Scene3 { stage: Stage; worlds: Worlds; persp: THREE.PerspectiveCamera; ortho: THREE.OrthographicCamera; sun: THREE.DirectionalLight; /** Two skies at once, behind the scene. */ dome: ReturnType<typeof dome>; /** One sky behind the scene, for its shader. */ back: ReturnType<typeof backdrop>; all: Entity[]; eye: Eye | null; look: Look; colour: THREE.Color; opacity: number; edges: Edges; /** On a slow card it may be drawn smaller; and why this scene may not, asked again now and then. */ fits: boolean; coarse: { at: number; why: string | null }; signs: string; /** What draws the shadows of its things, and for which shaders it was made. */ shades: { sign: string; all: THREE.Material[] }; helpers: Helpers | null; fingers: Map<number, Held>; /** Every *TouchPlaces* that heard of a finger here: it hears of its end too, wherever it stands then. */ grounds: Set<Ground>; key: Key; size: { width: number; height: number }; /** What a look from a side was made to hold. */ framed?: THREE.Box3;
  /** What three.js draws behind glass into: one for each scene, and it never frees them. */ behind: Set<THREE.WebGLRenderTarget>;
  /** What comes into it later, by name: it hangs beside the scene, unseen, so that its shaders and shapes stay on the card. */ later: Map<string, Later>; /** How many small steps were made for what is new, and for which shaders that is over. */ steps: number; calm: string }
/** `at`: how many of its meshes were sent. `sign`: for which lamps and materials its shaders were asked. */
interface Later { stage: Stage | null; at: number; /** How many of them the driver was asked to make shaders for. */ asked: number; sign: string; seen: boolean; /** What draws the shadow of each, until all were drawn once. */ deep: THREE.Material[]; /** Those of this step were drawn, and their shadows not yet. */ cast: boolean }
const BEHIND = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
/** What three.js will draw the shadow of this one with (getDepthMaterial there). It asks for that shader only in the middle of a picture, and then all waits for it. */
function deepOf(m: THREE.Mesh): THREE.Material {
  const own = m.customDepthMaterial, d = (own ?? new THREE.MeshDepthMaterial()) as THREE.MeshDepthMaterial, of = m.material as THREE.MeshStandardMaterial;
  d.side = of.shadowSide ?? BEHIND[of.side]; d.alphaMap = of.alphaMap ?? null; d.alphaTest = of.alphaToCoverage ? 0.5 : of.alphaTest; d.map = of.map ?? null; d.displacementMap = of.displacementMap ?? null; if (!own) { noPicture(d); d.userData.mine = true; } return d;
}
const drop = (l: THREE.Material[]): void => { for (const m of l) if (m.userData.mine) m.dispose(); };
/** The driver still makes one of its shaders. All of them: what is clear and has two sides has two, and one that draws several shadows has more. */
const waits = (r: THREE.WebGLRenderer, m: THREE.Material): boolean => [...(r.properties.get(m) as { programs?: Map<string, { isReady(): boolean }> }).programs?.values() ?? []].some(p => !p.isReady());
interface Shot { eye: Eye; look: Look; colour: THREE.Color; opacity: number; edges?: Edges; fits?: boolean; view: View | null; still: boolean }

/** Bytes of its pictures, and 2 MB for each shader: from here on a scene is not drawn in one go. */ const HEAVY = 16e6, MOST_STEPS = 300;
const UP = new THREE.Vector3(0, 1, 0);
let toned = false;
export function threeD(): Part {
  if (!toned) { tones(); toned = true; }
  const things = new Things(), card = new Card(), flow = new Flow();
  let finish = new Finish(), air = new Air(), clear = new Clear();
  const sdf = new SdfNodes();
  /** Stone and tree tops, for all lands. */ let tiles: Tiles | null = null;
  /** All that live. */ const scenes = new Set<Scene3>();
  const start = (little = false): Scene3 => {
    const sun = new THREE.DirectionalLight(0xffffff, 2.4), stage = new Stage(false, card), both = dome();
    sun.castShadow = true; stage.scene.add(sun, sun.target, both);
    const s: Scene3 = { stage, worlds: new Worlds(() => tiles ??= new Tiles(), little), persp: new THREE.PerspectiveCamera(), ortho: new THREE.OrthographicCamera(), sun, dome: both, back: backdrop(), all: [], eye: null, look: PLAIN, colour: new THREE.Color(0), opacity: 1, edges: 'Automatic', fits: true, coarse: { at: -Infinity, why: null }, signs: '', shades: { sign: '', all: [] }, helpers: null, fingers: new Map(), grounds: new Set(), key: '', size: { width: 16, height: 9 }, behind: new Set(), later: new Map(), steps: 0, calm: '' }; scenes.add(s); return s;
  };
  const leave = (s: Scene3, g: Ground): void => { g.leave(s.key); g.leave(`${s.key}#view`); s.grounds.delete(g); };
  const end = (s: Scene3): void => { for (const g of s.grounds) leave(s, g); for (const h of s.fingers.values()) for (const x of h.holds) x.fingers.drop(); s.fingers.clear(); s.helpers?.dispose(); s.sun.dispose(); s.dome.geometry.dispose(); s.dome.material.dispose(); s.back.geometry.dispose(); s.back.material.dispose(); drop(s.shades.all); s.stage.dispose(); s.worlds.dispose(); for (const t of s.behind) t.dispose(); for (const l of s.later.values()) l.stage?.dispose(); s.later.clear(); scenes.delete(s); };

  /** Which camera, for a picture of this shape. It sees from close before it to behind the last thing. */
  function aim(s: Scene3, eye: Eye, view: View | null, w: number, h: number): Camera {
    const own = view?.camera, angle = own ? view.angle ?? 45 : eye.angle, c: Camera = eye.flat && !own ? s.ortho : s.persp;
    if (own) { new THREE.Matrix4().fromArray(own.m).decompose(c.position, c.quaternion, c.scale); c.scale.setScalar(1); }
    else point(c, eye);
    c.updateMatrixWorld();
    const b = s.stage.land ? s.stage.land.box(LAND_BOX).union(s.stage.bounds.getBoundingBox(BOX)).getBoundingSphere(ROUND2) : s.stage.bounds, ahead = -b.center.clone().applyMatrix4(c.matrixWorldInverse).z, far = Math.max(10, ahead + b.radius) * 1.02 + 10, most = view?.helpers ? Math.max(far, 20_000) : far;
    if (c === s.ortho) { const half = eye.at.distanceTo(eye.to) * Math.tan(THREE.MathUtils.degToRad(angle / 2)); Object.assign(c, { left: -half * w / h, right: half * w / h, top: half, bottom: -half, near: Math.min(0, ahead - b.radius) - 10, far: most }); }
    else Object.assign(c, { fov: angle, aspect: w / h, near: Math.max(most / 20_000, Math.min(most * 0.5, (ahead - b.radius) * 0.9)), far: most });
    // A place of one's own has a lens of its own.
    offAxis(c, w, h, own ? null : eye.shift, view?.part);
    c.updateProjectionMatrix();
    return c;
  }
  /** Light, when the patch has none: a studio, and a sun with a shadow. */
  function enlighten(ctx: Ctx, s: Scene3, looks: Eye, aspect: number, exposure: number, film: boolean): void {
    const { stage } = s, { scene, sky } = stage, r = ctx.renderer;
    const own = sky?.sun && !stage.lamps.some(l => l.lamp.kind === 'sun') ? sky.sun : null; stage.sunny = !!own;
    s.sun.visible = s.sun.castShadow = !stage.lit || !!own; s.sun.userData.shadow = own ? { fine: true, blur: 0.3 } : undefined;
    if (!stage.lit) { s.sun.position.set(-600, 900, 420); s.sun.target.position.set(0, 0, 0); s.sun.color.set(0xffffff); s.sun.intensity = 2.4; }
    else if (own) { const most = Math.max(own.light.r, own.light.g, own.light.b, 1e-6); s.sun.color.copy(own.light).multiplyScalar(1 / most); s.sun.intensity = most * sky!.intensity; s.sun.position.copy(own.way).applyAxisAngle(UP, -THREE.MathUtils.degToRad(sky!.turn)).multiplyScalar(1000); s.sun.target.position.set(0, 0, 0); }
    s.sun.userData.way = own ? s.sun.position.clone() : undefined;
    const mix = sky?.mixed; s.dome.visible = !!mix && sky.background;
    if (mix) {
      const p = air.mix(r, sky, mix), u = s.dome.material.uniforms; scene.environment = p.soft; scene.environmentIntensity = sky.intensity; scene.background = null;
      u.a!.value = p.a; u.b!.value = p.b; u.share!.value = mix.share; u.power!.value = sky.intensity; u.soft!.value = sky.blur; (u.turn!.value as THREE.Vector2).set(mix.a.turn / 360, mix.b.turn / 360); u.wide!.value = mix.a.picture.width;
    } else if (sky?.picture) {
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
    const turn = -THREE.MathUtils.degToRad(mix ? 0 /* These are turned already. */ : sky?.turn ?? 0); scene.environmentRotation.set(0, turn, 0); scene.backgroundRotation.set(0, turn, 0);
    for (const l of stage.lamps) if (l.lamp.kind === 'spot') { const t = l.light as THREE.SpotLight, p = l.of.picture; t.map = p ? air.take(r, p, false).light.texture : null; }
    // three.js lays fog over what is finished, so its colour goes the same way as the light of a thing.
    if (stage.mist?.sky && sky?.low) { const round = Math.atan2(looks.to.z - looks.at.z, looks.to.x - looks.at.x) / (2 * Math.PI) + 0.5, c = lowAt(sky.low, round - sky.turn / 360, (scene.fog as THREE.Fog).color); if (mix) c.lerp(lowAt(mix.b.low, round - mix.b.turn / 360, new THREE.Color()), mix.share); c.multiplyScalar(sky.intensity * exposure); const most = Math.max(c.r, c.g, c.b); if (!film && most > 1) c.multiplyScalar(1 / most); }
    const eye = middleOf(looks, aspect); stage.shadows(eye);
    if (s.sun.visible) stage.fitted(s.sun, eye);
  }
  /** For the water: the first sun of the scene, and the picture of its sky. */
  function day(ctx: Ctx, s: Scene3, exposure: number): Day {
    const sun = (s.sun.visible ? s.sun : s.stage.lamps.find(l => l.lamp.kind === 'sun')?.light) as THREE.DirectionalLight | undefined, sky = s.stage.sky;
    const way = sun ? new THREE.Vector3().setFromMatrixPosition(sun.matrixWorld).sub(new THREE.Vector3().setFromMatrixPosition(sun.target.matrixWorld)) : new THREE.Vector3(0, 1, 0); if (way.lengthSq() < 1e-9) way.set(0, 1, 0);
    const mix = sky?.mixed, two = mix && air.mix(ctx.renderer, sky, mix);
    return { way: way.normalize(), sun: sun ? sun.color.clone().multiplyScalar(sun.intensity / Math.PI) : new THREE.Color(0), second: two ? { around: two.b, turn: THREE.MathUtils.degToRad(mix.b.turn), share: mix.share } : null, around: two ? two.a : sky?.picture ? air.take(ctx.renderer, sky.picture, true, sky.background && !sky.blur).light.texture : null, turn: THREE.MathUtils.degToRad(sky?.turn ?? 0), power: sky?.intensity ?? 1, exposure, haze: s.stage.scene.fog as THREE.Fog | null, foam: s.stage.foam };
  }
  /** What throws a shadow, when a lamp here lets it. A point lamp has other shaders for that, and they are not asked for beforehand. */
  const throwers = (s: Scene3, ...all: Stage[]): THREE.Mesh[] => ![s.sun, ...all.flatMap(g => g.lamps.map(l => l.light))].some(l => l.visible && l.castShadow && !(l as THREE.PointLight).isPointLight) ? [] : all.at(-1)!.root.children.filter(o => { const m = o as THREE.Mesh; return m.isMesh && m.visible && m.castShadow && !Array.isArray(m.material); }) as THREE.Mesh[];
  /** True: every shader is there. The driver makes them beside us, and the old picture stays meanwhile. */
  function shaders(ctx: Ctx, s: Scene3, camera: Camera, room: THREE.WebGLRenderTarget): boolean {
    const sign = s.stage.sign() + (s.dome.visible ? ' two skies' : '') + (s.stage.scene.background ? ' sky' : '');
    if (sign === s.signs) return true;
    const r = ctx.renderer, was = r.getRenderTarget(), shine = s.stage.shine(), own = s.stage.materials().map(m => m.userData as { again?(scene: unknown, shine: string): boolean; takes?(program: unknown, scene: unknown, shine: string): boolean });
    // A material that this scene refused is tried again when other lamps shine: it is there in the next image.
    if (own.filter(o => o.again?.(s, shine)).length) return false;
    r.setRenderTarget(room);
    /* three.js makes shaders for what is not seen too: the dome of a scene without two skies would be made for nothing, and thrown away half made. */ const { dome } = s, up = dome.visible ? null : dome.parent; if (up) dome.removeFromParent(); const sky = s.stage.scene.background as THREE.Texture | null, { back } = s; if (sky) { back.material.uniforms.envMap!.value = sky; s.stage.scene.add(back); }
    try { s.stage.steady(() => r.compile(s.stage.scene, camera)); } finally { r.setRenderTarget(was); if (up) up.add(dome); if (sky) { back.removeFromParent(); back.material.uniforms.envMap!.value = null; } }
    if (s.shades.sign !== sign) {
      // three.js takes other materials for the shadows, and would ask for their shaders in the middle of the picture. They stay until there are others: only so the shaders do.
      const old = s.shades.all, own = throwers(s, s.stage), was2 = own.map(m => m.material); s.shades = { sign, all: own.map(deepOf) };
      r.setRenderTarget(ctx.step(16, 16)); try { own.forEach((m, k) => { m.material = s.shades.all[k]!; /* One by one: the whole scene here would get shaders for this other target too. */ r.compile(m, camera, s.stage.scene); }); } finally { r.setRenderTarget(was); own.forEach((m, k) => { m.material = was2[k]!; }); }
      drop(old); // Only now: what both use is not made twice.
    }
    if (s.shades.all.some(m => waits(r, m))) return false;
    if (sky && (r.properties.get(back.material) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() === false) return false;
    for (const m of s.stage.materials()) { const p = (r.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram; if (p && !p.isReady()) return false; }
    if (s.dome.visible && (r.properties.get(s.dome.material) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() === false) return false;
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
  const coarse = (s: Scene3): string | null => { const t = performance.now(); if (t - s.coarse.at > 500) s.coarse = { at: t, why: s.stage.coarse() }; return s.coarse.why; };
  function shoot(ctx: Ctx, s: Scene3, o: Shot, into: THREE.WebGLRenderTarget): void {
    const r = ctx.renderer, w = into.width, h = into.height, { scene } = s.stage, /* Below 0: no curve now, it comes at the end. */ exposure = o.look.film ? -Math.max(1e-6, o.look.exposure) : o.look.exposure;
    s.size = { width: w, height: h }; if (!o.still && !card.there) { ctx.wait(); return; }
    s.stage.hints = !!o.view || o.still;
    s.stage.hang(s.all);
    if (o.view?.from) o = { ...o, eye: elsewhere(s, o.view.from, !!o.view.held, w / h) };
    for (const { text, of } of s.stage.said) ctx.problem(text, undefined, of);
    if (!s.worlds.step(ctx, s.stage, o.eye, o.view, o.still)) { ctx.wait(); return; }
    // How large it is drawn. The camera, and all that asks where something is, go by the whole picture. A little one is cheap, and would only get coarse.
    const scale = o.fits && ctx.smaller && !o.view && Math.max(w, h) >= 640 ? ctx.smaller(coarse(s)) : 1, sw = Math.round(w * scale), sh = Math.round(h * scale);
    const room = finish.room(sw, sh, o.look.blur > 0 || o.look.shade > 0 || !!s.stage.sea || dotted(s.stage).length > 0, s.stage.sea && o.edges !== 'Best' ? 'Fast' /* The water is drawn after the samples are gone: the edges in it need the pass anyway. */ : o.edges, w * h);
    // The light around first: without it nobody knows which shaders the things need.
    if (!o.still && !air.ready(r, s.stage.sky, s.stage.lamps.some(l => !!l.of.picture), ctx.sent)) { ctx.wait(); return; }
    enlighten(ctx, s, o.eye, w / h, o.look.exposure, o.look.film);
    if (o.view?.helpers) (s.helpers ??= new Helpers(things)).show(s.stage, o.view.camera ? o.eye : null, w / h); else if (s.helpers) s.helpers.root.visible = false;
    const camera = aim(s, o.eye, o.view, w, h);
    s.stage.arrange(camera, s.sun.visible ? s.sun : null);
    // Blocks come and go all day: what does not stand here any more, and has no finger to be lifted, is forgotten.
    if (!o.still) for (const g of s.grounds) if (!s.stage.grounds.has(g) && !g.held) leave(s, g);
    if (!o.still && s.stage.grounds.size) { const sign = `${w / h} ${camera.matrixWorld.elements.join()} ${[5, 8, 9, 12, 13].map(k => camera.projectionMatrix.elements[k]).join()}`; s.key = ctx.key; for (const g of s.stage.grounds.keys()) { s.grounds.add(g); g.look(o.view ? `${ctx.key}#view` : ctx.key, sign, !!o.view, through(s, camera, g, w, h), false); } }
    const sharp = o.look.blur > 0 && o.look.clear, was = { target: r.getRenderTarget(), tone: r.toneMapping, exposure: r.toneMappingExposure, colour: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha() };
    r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = exposure;
    try {
      if (!o.still && !o.view) { const sign = s.stage.sign(); if (sign !== s.calm && sign !== s.signs.slice(0, sign.length) && !calm(ctx, s, sign)) { ctx.wait(); return; } }
      if (!o.still && [shaders(ctx, s, camera, room), allReady(ctx, s.stage), finish.ready(ctx, o.look, room, s.stage.sea, dotted(s.stage).length > 0), !sharp || clear.ready(r, scene, camera, sw, sh)].includes(false)) { ctx.wait(); return; }
      EMPTY.value = o.opacity < 1; fine(scale); r.setClearColor(o.colour, o.opacity); r.setRenderTarget(room); s.stage.steady(() => glass(r, s.behind, () => r.render(scene, camera)));
      // A thing with a quicker shader for just what it is now (sdf/thing.ts) lets the driver make it, now that the picture is there.
      if (!o.still && !o.view) for (const m of s.stage.root.children) { const beside = ((m as THREE.Mesh).material as THREE.Material | undefined)?.userData?.beside; if (beside) beside(r, m, camera, scene, room, () => ctx.step(16, 16)); }
    } finally { fine(1); r.toneMapping = was.tone; r.toneMappingExposure = was.exposure; r.setClearColor(was.colour, was.alpha); r.setRenderTarget(was.target); }
    const glassy = sharp ? clear.run(r, scene, camera, sw, sh) : null;
    finish.run(ctx, room, o.look, camera, o.eye.at.distanceTo(o.eye.to), into, s.stage.sea, s.stage.sea && day(ctx, s, exposure), clouds(s.stage, exposure), glassy);
  }
  /** What all scenes that live have around them, also what was made ready for later. */
  const needs = (): Needs => {
    const skies = new Set<THREE.Texture>(), wide = new Set<number>();
    for (const s of scenes) for (const { sky } of [s.stage, ...[...s.later.values()].flatMap(l => l.stage ?? [])]) if (sky?.mixed) { wide.add(MIXED); for (const x of sky.mixed.all) skies.add(x.picture.texture); } else if (sky?.picture) { wide.add(sky.picture.width); skies.add(sky.picture.texture); }
    return { skies, wide };
  };
  const clouds = (s: Stage, exposure: number) => { const all = dotted(s); return all.length ? { all, fog: s.scene.fog as THREE.Fog | null, exposure } : null; };
  /** The dots of all particles have one shader; each node has its own programs to begin with. */
  const allReady = (ctx: Ctx, s: Stage): boolean => s.clouds.every(c => c.of.ready);

  /** Draws what is not seen yet into a picture that nobody looks at, some of its meshes in each image. */
  const measured = new WeakSet<THREE.BufferGeometry>();
  /** Shaders that something was drawn with. */ const drawn = new WeakSet<object>();
  const undeep = (l: Later): void => { drop(l.deep); l.deep = []; };
  function ahead(ctx: Ctx, s: Scene3, i: Record<string, Value>, things: unknown[] | null, name: string, send: Send): boolean | 'wait' {
    const r = ctx.renderer, all = things ? (things as Entity[]).filter(e => isObject(e) || typeof e?.is === 'string') : s.all; let l = s.later.get(name);
    if (!l) { l = { stage: things && new Stage(false, card), at: 0, asked: 0, sign: '', seen: false, deep: [], cast: false }; s.later.set(name, l); if (l.stage) { l.stage.scene.visible = false; s.stage.scene.add(l.stage.scene); } }
    if (!card.there) return 'wait';
    const stage = l.stage ?? s.stage, was = l.sign;
    // How far something with bones reaches is counted once for each model. For all animals of a scene at once that held up an image.
    if (!was) { const t = performance.now(); for (const p of moving(all)) if (!measured.has(p.geometry)) { if (performance.now() - t > 4) return false; measured.add(p.geometry); ballOf(p, ROUND); } }
    stage.hang(all);
    if (!s.worlds.step(ctx, stage, s.eye ?? usualEye(), null, false)) return false;
    const materials = stage.materials().flatMap(m => [m]);
    for (const h of stage.root.children) for (const m of [(h as THREE.Mesh).customDepthMaterial, (h as THREE.Mesh).customDistanceMaterial]) if (m) materials.push(m);
    if (!send(new Set([...air.wants(stage.sky), ...picturesOf(materials)]))) return false;
    if (!air.ready(r, stage.sky ?? s.stage.sky, stage.lamps.some(l => !!l.of.picture), l => send(l))) return 'wait';
    // Its own air lies over that of the scene, as it will.
    const main = s.stage, air0 = { sky: main.sky, mist: main.mist, lit: main.lit, soft: main.soft }, fog = main.scene.fog, seen = main.root.visible;
    if (l.stage) { main.sky = stage.sky ?? main.sky; main.lit ||= stage.lit; if (stage.mist) { main.mist = stage.mist; main.scene.fog = stage.scene.fog; } main.root.visible = false; stage.scene.visible = true; }
    const w = 64, h = 36, real = (num(ctx.set.Width, 0, 1920)) * num(ctx.set.Height, 0, 1080) <= 4.5e6, meshes = stage.root.children.filter(o => (o as THREE.Mesh).isMesh && o.visible) as THREE.Mesh[], culled = meshes.filter(m => m.frustumCulled);
    const old = { target: r.getRenderTarget(), tone: r.toneMapping, exposure: r.toneMappingExposure }, eye = s.eye ?? usualEye();
    try {
      const room = finish.room(w, h, s.look.blur > 0 || s.look.shade > 0 || !!main.sea || !!stage.sea || dotted(stage).length > 0, main.sea && s.edges !== 'Best' || !real && s.edges === 'Automatic' ? 'Fast' : s.edges);
      enlighten(ctx, s, eye, w / h, s.look.exposure, s.look.film); if (l.stage) { stage.shadows(middleOf(eye, w / h)); }
      const camera = aim(s, eye, null, w, h); stage.arrange(camera);
      r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = s.look.film ? -Math.max(1e-6, s.look.exposure) : s.look.exposure; r.setRenderTarget(room);
      l.sign = `${main.shine()} ${stage.sign()}`; const throwing = throwers(s, main, stage);
      if (l.sign !== was) {
        l.at = l.asked = 0; l.cast = false; undeep(l); l.deep = throwing.map(deepOf);
        // What changes again and again would begin for ever: the others go first.
        if (was) return 'wait';
      }
      // To write a shader takes a millisecond, and a scene has twenty of them. First those of the picture, then those of the shadows.
      for (const own = stage.root.children, t = performance.now(); l.asked < own.length + throwing.length; l.asked++) {
        if (performance.now() - t > 4) return false;
        const m = throwing[l.asked - own.length]; if (!m) { stage.steady(() => r.compile(own[l!.asked]!, camera, main.scene)); continue; }
        const before = m.material; m.material = l.deep[l.asked - own.length]!; r.setRenderTarget(ctx.step(16, 16)); try { r.compile(m, camera, main.scene); } finally { m.material = before; r.setRenderTarget(room); }
      }
      if ([...stage.materials(), ...l.deep].some(m => waits(r, m))) return 'wait';
      const sea = stage.sea ?? main.sea; if ([finish.ready(ctx, s.look, room, sea, dotted(stage).length > 0), allReady(ctx, stage)].includes(false)) return 'wait';
      if (l.at < meshes.length) {
        // The driver finishes a shader when it is drawn with for the first time, in some 30 ms: one new one in an image, and that of the shadow in the next.
        const from = l.at, using = (m: THREE.Material): object | undefined => (r.properties.get(m) as { currentProgram?: object }).currentProgram; let bytes = 0, to = from, fresh = 0;
        for (; to < meshes.length && (to === from || bytes < 2e6); to++) {
          const m = meshes[to]!, g = m.geometry, deep = l.deep[throwing.indexOf(m)], mine = [m.material].flat().map(using), shade = deep && using(deep); if (mine.some(p => p && !drawn.has(p)) || shade && !drawn.has(shade)) fresh++;
          if (fresh > 1) break;
          for (const a of [...Object.values(g.attributes), g.index]) if (a) bytes += (a as THREE.BufferAttribute).array?.byteLength ?? 0;
        }
        const now = meshes.slice(from, to), shades = now.flatMap(m => { const d = l!.deep[throwing.indexOf(m)], p = d && using(d); return p && !drawn.has(p) ? [p] : []; }), cast = l.cast || !shades.length;
        meshes.forEach((m, k) => { m.visible = k >= from && k < to; }); for (const m of culled) m.frustumCulled = false; if (!cast) for (const m of throwing) m.castShadow = false;
        try { stage.steady(() => glass(r, s.behind, () => r.render(main.scene, camera))); } finally { for (const m of meshes) m.visible = true; for (const m of culled) m.frustumCulled = true; for (const m of throwing) m.castShadow = true; }
        for (const m of now) for (const x of [m.material].flat()) { const p = using(x); if (p) drawn.add(p); } if (cast) for (const p of shades) drawn.add(p);
        l.cast = !cast; if (cast) l.at = to; return false;
      }
      undeep(l);
      // Its glow, its water and its last steps have shaders too.
      if ((!l.stage || dotted(stage).length > 0) && !l.seen) { l.seen = true; finish.run(ctx, room, s.look, camera, eye.at.distanceTo(eye.to), ctx.step(w, h), main.sea, main.sea && day(ctx, s, s.look.exposure), clouds(stage, s.look.exposure)); }
      return true;
    } finally {
      r.toneMapping = old.tone; r.toneMappingExposure = old.exposure; r.setRenderTarget(old.target);
      if (l.stage) { Object.assign(main, air0); main.scene.fog = fog; main.root.visible = seen; stage.scene.visible = false; }
    }
  }

  /** Much of a scene is new and was not made ready: the same small steps, while the old picture stays. All at once its pictures and shaders held up one image for a quarter of a second. True: draw it. */
  function calm(ctx: Ctx, s: Scene3, sign: string): boolean {
    const r = ctx.renderer, begun = performance.now();
    if (!s.steps) { const all = s.stage.materials(); if (missing(r, picturesOf(all)) + 2e6 * all.filter(m => !(r.properties.get(m) as { programs?: object }).programs).length < HEAVY) return true; }
    // What never comes to an end is shown all the same.
    while (s.steps++ < MOST_STEPS) {
      let sent = true; const done = ahead(ctx, s, {}, null, `${ctx.key} `, all => sent = ctx.sent(all));
      // Its things stand as this small picture needed them: drawn for real in the next image.
      if (done === true) { s.steps = 0; s.calm = sign; return false; }
      if (done === 'wait' || !sent || performance.now() - begun > 8) return false;
    }
    s.steps = 0; s.calm = sign; return true;
  }

  const renderer: Maker<Scene3> = {
    ahead, forget(s, name) { const l = s.later.get(name); if (l) { undeep(l); l.stage?.scene.removeFromParent(); l.stage?.dispose(); s.later.delete(name); } },
    use: 'artlux/renderer-3d@1', make: () => start(), gives: () => null, free: end,
    update(ctx, s, i: Record<string, Value>) {
      s.edges = i.Edges === 'Best' || i.Edges === 'Fast' ? i.Edges : 'Automatic'; s.fits = i.Resolution !== 'Full';
      s.all = ctx.all<Entity>(i.Scene); s.eye = ctx.get<Eye>(i.Camera); s.look = ctx.get<Look>(i.Effects) ?? PLAIN;
      light(tint(i.Background, 0, { r: 0, g: 0, b: 0 }), s.colour); s.opacity = Math.min(1, Math.max(0, num(i.Opacity, 0, 1)));
    },
    draw(ctx, s, _, into) { shoot(ctx, s, { eye: s.eye ?? usualEye(), look: s.look, colour: s.colour, opacity: s.opacity, edges: s.edges, fits: s.fits, view: ctx.view, still: false }, into); },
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
    const s = alone ??= start(true), b = s.stage.bounds;
    // A land has no end to stand back from: it is seen as a Renderer sees it.
    s.stage.hints = true; s.stage.hang(all); if (!s.stage.world) s.stage.put(null); // The land of the look before is no part of this one.
    // Its shaders are large: made at once they would hold up every output of this page for seconds. So it comes when it is ready, as in a Renderer.
    else { s.all = all; shoot(ctx, s, { eye: usualEye(), look, colour: light({ r: 0.09, g: 0.1, b: 0.115 }), opacity: 1, view: null, still: false }, into); return; }
    ground ??= { is: 'shape', stamp: stamp(), copies: 1, shadow: false, parts: [{ geometry: things.shapes.take('plane 1 true', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), surface: { material: ready(new THREE.MeshStandardMaterial({ color: light({ r: 0.2, g: 0.21, b: 0.24 }), roughness: 0.9 })), clear: true }, m: one(), count: 1 }] };
    // A light alone is nothing to see: it shines on a ball.
    if (!b.radius && !s.stage.clouds.length) s.stage.hang(all = [...all, round(things.usual(false))]);
    const g = ground.parts[0]!.m;
    const box = new THREE.Box3(); s.stage.root.children.forEach(o => { const x = new THREE.Box3().setFromObject(o); if (!x.isEmpty()) box.union(x); }); for (const c of s.stage.clouds) if (c.of.look) box.union(c.of.swarm.box); const size = box.getBoundingSphere(new THREE.Sphere()), r = Math.max(1, size.radius), c = size.center, low = box.min.y;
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
    land: (ctx, l, into) => show(ctx, [shown(l as LandThing)], into),
    sdf: (ctx, p, into) => sdf.look(ctx, p as SdfPiece, into, all => show(ctx, all, into)),
    points: (ctx, p, into) => show(ctx, (p as Points | Particles).is === 'particles' ? [p as Particles] : marked(p as Points), into),
    material: (ctx, m, into) => { const x = m as Surface | THREE.Material; show(ctx, [round((x as THREE.Material).isMaterial ? { material: x as THREE.Material } : x as Surface)], into); },
    effects: (ctx, l, into) => show(ctx, [round(things.usual(false))], into, l as Look),
  };

  // ── On the table ──
  const tables = new Map<Key, { stage: Stage; used: number }>(), touched = new Map<number, Held>(), over = new Map<number, Stage>(), TABLE = 'table';
  /** One looks at the table from far above: straight down is near enough. */
  const down = (s: Stage, g: Ground): Cast => at => s.meet(g, new THREE.Raycaster(new THREE.Vector3(at.x, 1e5, at.y), new THREE.Vector3(0, -1, 0)));
  return {
    makers: [renderer, ...[...things.makers(), ...around, { ...copyToPoints, update: (ctx: Ctx, s: Parameters<typeof copyToPoints.update>[1], i: Record<string, Value>) => { card.on(ctx.renderer); copyToPoints.update(ctx, s, i); } }, modelParts(things), touchPlaces, sdf.thing, ...foams].map(m => withPoints(m)), colourMaterial, pbrMaterial, glassMaterial, scatter, movePoints, flock, particleSystem(flow), toScreen, sea, ...sdf.makers, ...landMakers], look,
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
    end(keep) { for (const s of scenes) s.worlds.end(keep && s !== alone, s.stage.world, [...s.later.values()].map(l => l.stage?.world ?? null)); finish.end(); clear.end(); air.end(needs(), keep); card.end(); },
    dispose() {
      for (const t of tables.values()) t.stage.dispose(); tables.clear(); touched.clear(); over.clear();
      if (alone) end(alone); ground?.parts[0]!.surface.material.dispose(); mark?.material.dispose(); alone = ground = ball = mark = null;
      tiles?.dispose(); tiles = null; sdf.dispose(); things.dispose(); card.dispose(); flow.dispose(); finish.dispose(); air.dispose(); clear.dispose(); finish = new Finish(); air = new Air(); clear = new Clear();
    },
  };
}
const ROUND = new THREE.Sphere(), LAND_BOX = new THREE.Box3(), BOX = new THREE.Box3(), ROUND2 = new THREE.Sphere();
/** The parts with bones or forms in these, however deep. */
function* moving(all: readonly Entity[]): Generator<Part3> { for (const e of all) { if (isObject(e)) continue; if (e.is === 'shape') { for (const p of e.parts) if (p.skin || p.forms) yield p; } else if (e.is === 'copies') for (const x of e.sets) yield* moving(x.kids); else if (e.is === 'group' || e.is === 'touch') yield* moving(e.kids); } }
const dotted = (s: Stage): Hanging[] => s.clouds.filter(c => c.of.look);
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
