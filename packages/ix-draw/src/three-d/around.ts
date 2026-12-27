// What is around the shapes: groups, things to touch, lights, cameras, the look of the finished picture. All only descriptions; stage.ts hangs them.
import * as THREE from 'three';
import type { Colour, Value } from '@artlux/ix-contracts';
import type { Maker } from '../api.ts';
import type { HdrSky } from '../core/hdr.ts';
import { count, cut, num, tint } from '../core/copies.ts';
import { light, placed, sized, stamp, type Entity, type Eye, type Fill, type Group, type Lamp, type Lamps, type Look, type Mist, type Sky, type SkyPart, type Touchable } from './entity.ts';
import { Fingers } from './fingers.ts';

type Input = Record<string, Value>;
const WHITE = { r: 1, g: 1, b: 1 }, colour = (v: Value | undefined, k = 0, or: Colour = WHITE) => light(tint(v, k, or)), over0 = (v: Value | undefined, k: number, or: number) => Math.max(0, num(v, k, or)), limited = (v: Value | undefined, or: number, min: number, max: number) => Math.min(max, Math.max(min, num(v, 0, or)));
/** More are not good for the card, and nobody sees the difference. */
export const MOST_LAMPS = 32;

const group: Maker<Group> = {
  use: 'artlux/group-3d@1', make: () => ({ is: 'group', stamp: stamp(), kids: [], m: null, count: 1 }), gives: s => s,
  update(ctx, s, i) {
    const n = count(i, ['Transform']), too = cut(i, ['Transform']); if (too) ctx.problem(too);
    s.kids = ctx.all<Entity>(i.Entities); s.count = n;
    if (i.Transform == null) s.m = null; else { s.m = new Float32Array(n * 16); for (let k = 0; k < n; k++) sized(s.m, k * 16, placed(i.Transform, k), 1, 1, 1); }
    s.stamp = stamp();
  },
};
const touch: Maker<{ e: Touchable; fingers: Fingers }> = {
  use: 'artlux/touch-3d@1', offToo: true, gives: s => s.e, free: s => s.fingers.drop(),
  make: ctx => ({ e: { is: 'touch', stamp: stamp(), kids: [], on: null }, fingers: new Fingers(ctx) }),
  update(ctx, s, i) { s.e.kids = ctx.all<Entity>(i.Entities); s.e.on = i.Enabled === false ? null : s.fingers; if (!s.e.on) s.fingers.drop(); s.e.stamp = stamp(); },
};

/** Intensity 1 is a good light, for all three: it is counted where the lamp usually shines, not in the units of physics, which would need millions here. */
function lamps(use: string, kind: Lamp['kind'], own: string[]): Maker<Lamps> {
  const pins = ['X', 'Y', 'Z', 'Target X', 'Target Y', 'Target Z', 'Colour', 'Intensity', ...own], shaded = kind !== 'point';
  return {
    use: `artlux/${use}@1`, make: () => ({ is: 'lamps', stamp: stamp(), lamps: [], shadow: shaded, picture: null }), gives: s => s,
    update(ctx, s, i) {
      const n = Math.min(MOST_LAMPS, count(i, pins));
      if (count(i, pins) > MOST_LAMPS) ctx.problem(`More than ${MOST_LAMPS} lights: the rest is not used.`);
      s.lamps = Array.from({ length: n }, (_, k) => {
        const at = new THREE.Vector3(num(i.X, k, 200), num(i.Y, k, 600), num(i.Z, k, 400)), to = new THREE.Vector3(num(i['Target X'], k, 0), num(i['Target Y'], k, 0), num(i['Target Z'], k, 0)), radius = over0(i.Radius, k, kind === 'point' ? 1500 : 3000);
        if (at.distanceToSquared(to) < 1e-6) at.y += 1;
        const usual = kind === 'point' ? radius / 2 : radius / 4;
        return { kind, colour: colour(i.Colour, k), intensity: over0(i.Intensity, k, 1) * Math.PI * (kind === 'sun' ? 1 : usual * usual), at, to, angle: Math.min(160, Math.max(1, num(i.Angle, k, 40))), soft: Math.min(1, Math.max(0, num(i.Softness, k, 0.3))), radius };
      });
      if (kind === 'sun') { s.fine = i['Shadow Detail'] === 'Fine'; s.blur = limited(i['Shadow Softness'], 0.3, 0, 1); s.area = over0(i['Shadow Area'], 0, 0); }
      s.shadow = shaded ? i.Shadow !== false : i.Shadow === true; s.picture = kind === 'spot' ? ctx.picture(i.Picture, { mips: true }) : null;
      // A slide takes most of the light away: it is given back, so that Intensity 1 is good with it too.
      if (s.picture) for (const l of s.lamps) l.intensity *= 3;
      s.stamp = stamp();
    },
  };
}
const ambient: Maker<Fill> = {
  use: 'artlux/ambient-light@1', make: () => ({ is: 'fill', stamp: 0, sky: new THREE.Color(), ground: new THREE.Color(), intensity: 1 }), gives: s => s,
  update(_, s, i) { s.sky = colour(i.Sky); s.ground = colour(i.Ground, 0, { r: 0.4, g: 0.4, b: 0.5 }); s.intensity = over0(i.Intensity, 0, 0.6) * Math.PI; s.stamp = stamp(); },
};
const sky: Maker<Sky> = {
  use: 'artlux/skybox-light@1', make: () => ({ is: 'sky', stamp: 0, picture: null, intensity: 1, turn: 0, background: false, blur: 0, sun: null, low: null, mixed: null }), gives: s => s,
  update(ctx, s, i) { const wired = ctx.picture(i.Picture), file = wired || !i.File ? null : ctx.file<HdrSky>(i.File, 'sky'); s.picture = wired ?? file?.picture ?? null; s.sun = i.Sun === false ? null : file?.sun ?? null; s.low = file?.low ?? null; s.intensity = over0(i.Intensity, 0, 1); s.turn = num(i.Turn, 0, 0); s.background = i.Background === true; s.blur = limited(i.Blur, 0, 0, 1); s.stamp = stamp(); s.mixed = null;
    const files = wired ? [] : ['', ' 2', ' 3'].flatMap(k => (i[`File${k}`] ? [{ of: ctx.file<HdrSky>(i[`File${k}`], 'sky'), turn: num(i[`Turn${k}`], 0, 0) }] : []));
    if (files.length < 2 && !(files.length && !i.File)) return;
    const all = files.flatMap(({ of, turn }): SkyPart[] => (of ? [{ picture: of.picture, low: of.low, sun: of.sun, turn }] : [])); if (all.length < files.length) { s.picture = null; s.sun = s.low = null; return; }
    const at = limited(i.Mix, 0, 0, all.length - 1), k = Math.min(all.length - 1, Math.floor(at)), a = all[k]!, b = all[k + 1] ?? a; s.mixed = { all, a, b, share: at - k }; s.picture = a.picture; s.turn = a.turn; s.low = a.low; s.sun = i.Sun === false ? null : between(a, b, at - k) ?? (all.some(x => x.sun) ? { way: new THREE.Vector3(0, 1, 0), light: new THREE.Color(0, 0, 0) } /* It is dark now, and comes back: without it every shader would be another. */ : null);
  },
};
/** One sun that goes from one to the other, never two. It stands where the light of both comes from, as the first sky counts. */
export function between(a: SkyPart, b: SkyPart, share: number): HdrSky['sun'] {
  const way = new THREE.Vector3(), light = new THREE.Color(0, 0, 0);
  for (const [p, w] of [[a, 1 - share], [b, share]] as const) if (p.sun && w > 0) { light.add(p.sun.light.clone().multiplyScalar(w)); way.addScaledVector(p.sun.way.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -THREE.MathUtils.degToRad(p.turn - a.turn)), w * Math.max(p.sun.light.r, p.sun.light.g, p.sun.light.b)); }
  return Math.max(light.r, light.g, light.b) > 0 && way.lengthSq() > 1e-12 ? { way: way.normalize(), light } : null;
}
const fog: Maker<Mist> = {
  use: 'artlux/fog@1', make: () => ({ is: 'mist', stamp: 0, colour: new THREE.Color(), near: 0, far: 1, sky: false }), gives: s => s,
  update(_, s, i) { s.colour = colour(i.Colour, 0, { r: 0, g: 0, b: 0 }); s.near = over0(i.Near, 0, 800); s.far = Math.max(s.near + 1, over0(i.Far, 0, 3000)); s.sky = i['From Sky'] === true; s.stamp = stamp(); },
};

const TURN = Math.PI * 2;
/** As far as an orbit goes: `yaw` and `pitch` in turns. Clockwise seen from above, as a puck turns. */
export function orbit(yaw: number, pitch: number, away: number, to: THREE.Vector3): THREE.Vector3 { const p = Math.min(0.2499, Math.max(-0.2499, pitch)) * TURN, y = -yaw * TURN; return new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(away).add(to); }
const eye = (): Eye => ({ at: new THREE.Vector3(), to: new THREE.Vector3(), angle: 45, flat: false, roll: 0, shift: { x: 0, y: 0 } }), target = (i: Input) => new THREE.Vector3(num(i['Target X'], 0, 0), num(i['Target Y'], 0, 0), num(i['Target Z'], 0, 0));
/** Without a wire: 1000 units high in the middle, a little from above and from the right, so the first Box is seen to be a box. */
export const usualEye = (): Eye => ({ ...eye(), at: orbit(-0.07, 0.05, 1200, new THREE.Vector3()) });
const camera: Maker<Eye> = {
  use: 'artlux/camera@1', make: eye, gives: s => s,
  update(_, s, i) { s.at.set(num(i.X, 0, 0), num(i.Y, 0, 300), num(i.Z, 0, 1200)); s.to.copy(target(i)); s.angle = limited(i.Angle, 45, 1, 160); s.flat = i.Flat === true; s.roll = num(i.Roll, 0, 0); s.shift.x = limited(i['Shift X'], 0, -2, 2); s.shift.y = limited(i['Shift Y'], 0, -2, 2); },
};
const orbitCamera: Maker<Eye> = {
  use: 'artlux/orbit-camera@1', make: eye, gives: s => s,
  update(_, s, i) { s.to.copy(target(i)); s.at.copy(orbit(num(i.Yaw, 0, 0), num(i.Pitch, 0, 0.05), Math.max(1, num(i.Distance, 0, 1200)), s.to)); s.angle = limited(i.Angle, 45, 1, 160); },
};
const effects: Maker<Look> = {
  use: 'artlux/effects@1', make: () => ({ ...PLAIN }), gives: s => s, moves: i => num(i.Grain, 0, 0) > 0,
  update(_, s, i) { Object.assign(s, { exposure: over0(i.Exposure, 0, 1), bloom: limited(i.Bloom, 0, 0, 1), from: over0(i['Bloom From'], 0, 0.8), focus: over0(i.Focus, 0, 0), blur: limited(i.Blur, 0, 0, 1), vignette: limited(i.Vignette, 0, 0, 1), grain: limited(i.Grain, 0, 0, 1), contrast: limited(i.Contrast, 1, 0, 2), saturation: limited(i.Saturation, 1, 0, 2), film: i.Tone === 'Film', warmth: limited(i.Warmth, 0, -1, 1), shade: limited(i.Shade, 0, 0, 1), reach: Math.max(1, num(i['Shade Size'], 0, 60)), clear: i['Blur Clear'] === true }); },
};
export const PLAIN: Look = { exposure: 1, bloom: 0, from: 0.8, focus: 0, blur: 0, vignette: 0, grain: 0, contrast: 1, saturation: 1, film: false, warmth: 0, shade: 0, reach: 60, clear: false };
export const around: Maker<any>[] = [group, touch, lamps('directional-light', 'sun', []), lamps('point-light', 'point', ['Radius']), lamps('spot-light', 'spot', ['Angle', 'Softness', 'Radius']), ambient, sky, fog, camera, orbitCamera, effects];
