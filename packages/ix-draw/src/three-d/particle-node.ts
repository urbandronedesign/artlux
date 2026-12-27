// ParticleSystem: the node around particles.ts. What is wired to it becomes places, and what it gives is one thing with two faces: dots for a Renderer,
// and points for CopyToPoints. Each face is made only when somebody asks for it.
import * as THREE from 'three';
import { MAX_PARTICLES, type Value } from '@artlux/ix-contracts';
import type { Maker, Texture } from '../api.ts';
import { num, tint } from '../core/copies.ts';
import { light, stamp, type Particles } from './entity.ts';
import { rocksOf } from './flock-points.ts';
import { placesOf } from './moves.ts';
import { MOST_BORN, MOST_PLACES, Swarm, type Flow, type World } from './particles.ts';
import { living, pointsOf } from './points.ts';

/** How one dot looks. `colours`: one for each, or `through` them as it lives. */
export interface DotLook { size: number; opacity: number; soft: number; light: boolean; colours: THREE.Color[]; through: boolean; picture: Texture | null; columns: number; rows: number; film: boolean; /** Radians in a second. */ turn: number }
export const MOST_COLOURS = 8;
interface State { swarm: Swarm; e: Particles; at: number; /** How many bursts there were. */ bursts: number; sign: string }
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v)), FRESH = 250;

export const particleSystem = (flow: Flow): Maker<State> => ({
  use: 'artlux/particle-system@1', moves: true, gives: s => s.e, free: s => s.swarm.dispose(),
  make: () => { const swarm = new Swarm(flow); return { swarm, e: { is: 'particles', stamp: stamp(), swarm, look: null, points: living(swarm), ready: false }, at: NaN, bursts: -1, sign: '' }; },
  update(ctx, s, i: Record<string, Value>) {
    flow.on(ctx.renderer); const can = flow.can; if (can === 'wait') { ctx.wait(); return; } if (can === 'no') { s.e.look = null; s.e.ready = true; ctx.problem('This graphics card cannot compute particles.'); return; }
    const n = (k: string, or: number, a = -1e6, b = 1e6) => clamp(num(i[k], 0, or), a, b), wired = (k: string) => { const v = i[k]; return Array.isArray(v) ? v.length > 0 : v != null; }, picture = i.Picture == null ? null : ctx.picture(i.Picture, { mips: true });
    const places = (k: string) => { const all = placesOf(ctx, i[k], 1); if (all.length > MOST_PLACES) ctx.problem(`${k} takes ${MOST_PLACES} places: the others do not count.`); return all; }, laid = (k: string) => { if (!wired(k)) return null; const p = pointsOf(ctx, i[k]); if (p && p.count > MOST_BORN) ctx.problem(`${k} takes the first ${MOST_BORN} of ${p.count} points.`); return p; };
    const from = laid('From'), to = laid('To'); if (to && !from) ctx.problem('A stream needs both ends: wire a place to From too.');
    const w: World = {
      count: Math.round(n('Count', 500, 0, MAX_PARTICLES)), life: n('Life', 8, 0.05, 3600), vary: n('Life Spread', 0.3, 0, 0.9), seed: Math.round(n('Seed', 0)), mid: [n('X', 0), n('Y', 0), n('Z', 0)], room: [n('Size X', 1000, 0) / 2, n('Size Y', 600, 0) / 2, n('Size Z', 600, 0) / 2], stays: i['Stay In Space'] !== false && !to,
      from, to, wide: n('Width', 10, 0), bow: n('Bow', 0.2, -4, 4), speed: n('Speed', 10, 0), cone: n('Spread', 180, 0, 180) * Math.PI / 180, drift: [n('Drift X', 0), n('Drift Y', 0), n('Drift Z', 0)], gravity: n('Gravity', 0), turbulence: n('Turbulence', 20, 0), scale: n('Scale', 300, 1),
      come: places('Come To'), pull: n('Pull', 100, 0), vanish: i['Vanish There'] === true, flee: places('Flee From'), push: n('Push', 200, 0), reach: n('Reach', 250, 1), rocks: rocksOf(ctx, i.Obstacles, i.Radius, MOST_PLACES), ground: n('Floor', -100_000),
      fade: n('Fade', 0.2, 0, 0.5), density: n('Density', 1, 0, 1), endSize: n('End Size', 1, 0, 100), spread: n('Size Spread', 0.4, 0, 0.9), size: n('Size', 6, 0),
    };
    // A burst that nobody saw is over: only one of the last moments counts, also when this thing was switched on by the same button.
    const [bursts, when] = (Array.isArray(i['#burst']) ? i['#burst'] : [0, 0]) as [number, number], fresh = s.bursts >= 0 ? bursts - s.bursts : bursts > 0 ? 1 : 0, many = Math.round(n('Burst Count', 50, 0, 20_000)), burst = fresh > 0 && ctx.now.t - when < FRESH && !(from && !from.count) ? Math.min(fresh, 8) * many : 0; s.bursts = bursts;
    s.swarm.go(w, Number.isNaN(s.at) ? 0 : Math.max(0, ctx.now.t - s.at) / 1000, burst, Math.max(many, Math.min(many * 8, 40_000))); s.at = ctx.now.t; ctx.copies(s.swarm.count);
    const list = Array.isArray(i.Colour) ? i.Colour : [i.Colour ?? null], opacity = n('Opacity', 0.7, 0, 1);
    s.e.look = !w.density || !list.length || !w.size || !opacity || i.Picture != null && !picture ? null : { size: w.size, opacity, soft: n('Softness', 0.7, 0, 1), light: i.Blend === 'Light', colours: list.slice(0, MOST_COLOURS).map((_, k) => light(tint(list as Value, k, { r: 1, g: 1, b: 1 }), new THREE.Color())), through: i.Colours === 'Through life', picture, columns: Math.round(n('Columns', 1, 1, 64)), rows: Math.round(n('Rows', 1, 1, 64)), film: i.Frames === 'Through life', turn: n('Turn', 0) * Math.PI / 180 };
    if (list.length > MOST_COLOURS) ctx.problem(`Only the first ${MOST_COLOURS} colours are used.`);
    // Who hangs it asks only this: is it larger, is it there.
    const b = s.swarm.box, sign = `${!!s.e.look} ${b.min.x} ${b.min.y} ${b.min.z} ${b.max.x} ${b.max.y} ${b.max.z}`; if (sign !== s.sign) { s.sign = sign; s.e.stamp = stamp(); }
    s.e.ready = true;
  },
});
