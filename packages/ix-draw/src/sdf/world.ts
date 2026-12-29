// World: a land in a scene of somebody else. Each Renderer that shows it has a land of its own around its own eye (and one more while the author looks from elsewhere): what lies close to one eye is far from the other.
import * as THREE from 'three';
import { BIOMES_NODE, ERODE, LAND, LAND_NODE, landIn, landOf, WORLD, type LandNow, type Value } from '@artlux/ix-contracts';
import type { Ctx, Maker, View } from '../api.ts';
import { num } from '../core/copies.ts';
import { stamp, type Eye, type Sea, type World } from '../three-d/entity.ts';
import type { Stage } from '../three-d/stage.ts';
import { Land } from './land.ts';
import { LandAir, sunlight } from './land-air.ts';
import { Tiles } from './land-look.ts';

/** What Land, Erode and Biomes are here: only what the pointer on a wire shows. */
export interface LandThing { is: 'land'; now: LandNow }
export const landMakers: Maker<any>[] = [
  ...[LAND_NODE, ERODE, BIOMES_NODE].map((use): Maker<LandThing> => ({ use, make: () => ({ is: 'land', now: LAND }), gives: s => s, update(_, s, i) { s.now = landOf(use, i); } })),
  { use: WORLD, make: (): World => worldOf(LAND), gives: s => s, free: s => { s.gone = true; }, update(_: Ctx, s: World, i: Record<string, Value>) { Object.assign(s, { now: landIn(i.Land) ?? LAND, haze: Math.min(1, Math.max(0, num(i.Haze, 0, 0.5))), sky: i.Sky !== false, shadow: i.Shadow !== false, fast: i.Quality === 'Fast', stamp: stamp() }); } } satisfies Maker<World>,
];
/** What a Land, Erode or Biomes looks like: one world for each of these nodes, that goes along with it. A new one each time would be a new land on the card. */
const shownOf = new WeakMap<LandThing, World>(); export const shown = (l: LandThing): World => { let w = shownOf.get(l); if (!w) shownOf.set(l, w = worldOf(l.now)); if (w.now !== l.now) { w.now = l.now; w.stamp = stamp(); } return w; };
export const worldOf = (now: LandNow, fast = false): World => ({ is: 'world', stamp: stamp(), now, haze: 0.5, sky: true, shadow: true, fast, gone: false });

/** Pages for one image: while nothing is seen yet or all is new, and later. */ const FILL = 192, GO = 24;
/** Where the sun of a World stands when the scene has none. */ const SUN = new THREE.Vector3(-0.62, 0.55, 0.42).normalize();
const V = new THREE.Vector3(), M = new THREE.Matrix4(), CLEAR = new THREE.Color(0.7, 0.79, 0.9);
let names = 0; const ids = new WeakMap<object, number>(), idOf = (o: object): number => { let i = ids.get(o); if (!i) ids.set(o, i = ++names); return i; };
interface One { land: Land; of: World; used: number; stamp: number; /** All of it was there once. */ full: boolean }

/** The lands of one Renderer. */
export class Worlds {
  private readonly all = new Map<string, One>(); private air: LandAir | null = null; /** The land of the last image, and that of the last one from where its author looks. */ private last: One | null = null; private viewed: One | null = null; private ctx: Ctx | null = null; private readonly water = {} as Sea; private readonly tiles: () => Tiles;
  /** `little`: only for the pointer on a wire. The land is always the small one, and nobody keeps it. */ private readonly little: boolean;
  constructor(tiles: () => Tiles, little = false) { this.tiles = tiles; this.little = little; }
  /** Brings the land of this scene to the eye, with its sky and its haze. False: not all is there yet, so the old picture stays. */
  step(ctx: Ctx, stage: Stage, eye: Eye, view: View | null, still: boolean): boolean {
    const w = stage.world; if (!w) { stage.put(null); return true; }
    const r = ctx.renderer, fast = w.fast || this.little, away = !!(view?.camera || view?.from), key = `${idOf(w)} ${fast}${away ? ' view' : ''}`; this.ctx = ctx; let o = this.all.get(key);
    if (!o) this.all.set(key, o = { land: new Land(w.now, { tiles: this.tiles(), ...(fast && { pictures: 1024, fine: 2048 }) }), of: w, used: 0, stamp: 0, full: false });
    const { land } = o; o.used = performance.now(); if (view) this.viewed = away ? o : null; if (!away) this.last = o; if (o.stamp !== w.stamp) { o.stamp = w.stamp; land.set(w.now); }
    const sky = this.around(ctx, stage, w, still);
    if (!still && [land.ready(r), ctx.passes(this.tiles().materials), sky].includes(false)) return false;
    const at = view?.camera ? V.setFromMatrixPosition(M.fromArray(view.camera.m)) : eye.at, p = land.pictures; const sea = stage.base.sea;
    // A Sea that nobody cut open: in a land it is no aquarium, so its glass goes far behind the eye, and the water reaches the horizon. It goes in large steps: so far away no wave stands on it, and nobody sees them.
    stage.sea = sea && !sea.cut ? Object.assign(this.water, sea, { cut: Math.ceil((at.z + 10_000) / 10_000) * 10_000 }) : sea; land.sea = sea?.level ?? null; /* Of a sun, the land itself asks on the way over the land. The light of a lamp stops at a mountain only in a shadow picture. */ land.object.castShadow = w.shadow && (stage.casters.radius > 0 || stage.lamps.some(l => l.lamp.kind !== 'sun' && l.light.castShadow));
    land.follow(r, at, still ? undefined : !o.full || p.due > 64 ? FILL : GO);
    if (!o.full) { if (p.due) return false; o.full = true; p.grown(); }
    if (p.due || p.growing) ctx.goOn();
    stage.put(land); return true;
  }
  /** Its own sky and haze, where the scene has none. True: nothing has to be waited for. */
  private around(ctx: Ctx, stage: Stage, w: World, still: boolean): boolean {
    const { sky, mist } = stage.base, sun = stage.lamps.find(l => l.lamp.kind === 'sun'), own = w.sky && !sky?.picture; let there = true; stage.sky = sky; stage.mist = mist; if (sun) sun.light.color.copy(sun.lamp.colour);
    if (own) {
      const a = this.air ??= new LandAir(), way = sun ? new THREE.Vector3().copy(sun.light.userData.way as THREE.Vector3).normalize() : SUN; there = still || ctx.passes(a.materials);
      if (there) {
        const picture = a.at(way, (m, into) => ctx.pass(m, into)), c = sunlight(way, new THREE.Color());
        if (sun) sun.light.color.multiply(c);
        stage.sky = { is: 'sky', stamp: 0, picture, intensity: sky?.intensity ?? 1, turn: 0, background: true, blur: 0, sun: sun ? null : { way, light: c.multiplyScalar(Math.PI) }, low: a.low, mixed: null }; stage.lit = true;
      }
    }
    if (!mist) stage.mist = { is: 'mist', stamp: 0, colour: CLEAR, near: 0, far: w.now.size * 8 * (0.5 / Math.max(w.haze, 1e-3)) ** 2, sky: true };
    const m = stage.mist!, f = stage.scene.fog as THREE.Fog | null; if (f) { f.near = m.near; f.far = m.far; f.color.copy(m.colour); } else stage.scene.fog = new THREE.Fog(m.colour.clone(), m.near, m.far);
    return there;
  }
  /** After each image: a land takes much of the card, so what nobody holds goes. A scene that stands still is not drawn again, and holds its land all the same: `now` and `later` are the worlds that stand in it, and those that are made ready for it.
   * `keep`: the last two of worlds that are only hidden may stay, for a block that comes back. */
  end(keep: boolean, now: World | null, later: readonly (World | null)[]): void {
    if (!this.all.size) return; const t = performance.now(), l = [...this.all].sort((a, b) => b[1].used - a[1].used), seen = this.ctx?.viewed;
    l.forEach(([k, o], n) => { if (t - o.used <= 5000 || !this.little && (o === this.last && o.of === now || o === this.viewed && o.of === now && seen || later.includes(o.of) && o !== this.viewed) || keep && n < 2 && !o.of.gone && o !== this.viewed) return; o.land.dispose(); this.all.delete(k); if (this.last === o) this.last = null; if (this.viewed === o) this.viewed = null; });
  }
  dispose(): void { for (const o of this.all.values()) o.land.dispose(); this.all.clear(); this.last = this.viewed = this.ctx = null; this.air?.dispose(); this.air = null; }
}
/** To look at the land from its sides: a piece of it around the middle, for it has no end. */
export function piece(land: Land, to: THREE.Box3): THREE.Box3 { const s = land.now.size / 2; to.makeEmpty(); for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { V.set(i * s / 4, 0, j * s / 4); V.y = land.heightAt(V.x, V.z).y; to.expandByPoint(V); } return to; }
