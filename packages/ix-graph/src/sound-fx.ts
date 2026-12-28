// The nodes whose sound is computed, and SoundPlace. Here is only what should sound: how strong the gust is, where the rotor stands, how far it has faded. The samples: make-sound.ts.
// Gusts, swell and rotor are counted here and not beside the samples, so that the picture moves with what one hears, and a visit that is played again is the same.
import { MADE_NODES, MAKES, SOUND_PLACE } from '@artlux/ix-contracts';
import type { Drawn, MadeKind, Making, NodeCtx, NodeDef, NodeOut, Transform, Value } from '@artlux/ix-contracts';
import { fits } from './convert.ts';
import { chance } from './lists.ts';
import { lensOf } from './screen.ts';
import type { Lens } from './screen.ts';

type Values = Record<string, Value>;
const num = (v: Value | undefined): number => v as number, lim = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v)), mod = (a: number, n: number): number => { const r = a % n; return (r < 0 ? r + n : r) % n + 0; }; // + 0: a save knows no -0
/** Between -1 and 1: another place at each whole number, softly from one to the next. */
const wander = (seed: number, x: number): number => { const k = Math.floor(x), u = x - k, a = chance(seed, k), b = chance(seed, k + 1); return 2 * (a + (b - a) * u * u * (3 - 2 * u)) - 1; };
const SHAPES = ['Sine', 'Triangle', 'Saw', 'Square'];
/** How soon the speed of a rotor that somebody else turns is believed, in s. */
const BELIEVE = 0.25;

/** What each of them tells its maker, what it counts, and what it gives besides Playing. `own`: as it left it, `dt` in s. */
type Say = (ctx: NodeCtx, i: Values, own: number[], dt: number, seed: number) => { p: number[]; own: number[]; out?: Values; /** It stands, so one hears nothing. */ still?: boolean };
const hits = (ctx: NodeCtx, i: Values, own: number[]): number[] => [ctx.wired('Play') ? 1 : 0, own[0] ?? 0, num(i.Attack), num(i.Length)];
/** How often it was played, and the ms since then. A count that only grows would be another number after a day in the 32 bits of the sound card. */
const count = (ctx: NodeCtx, own: number[], dt: number): number[] => { const l = ctx.events.filter(e => e.pin === 'Play'); return l.length ? [((own[0] ?? 0) + l.length) % 1e6 || 1, ctx.t - l.at(-1)!.t] : [own[0] ?? 0, (own[1] ?? 0) + dt * 1000]; };
const SAYS: Record<MadeKind, Say> = {
  wind(_, i, own, dt, seed) {
    const t = (own[0] ?? 0) + dt, s = num(i.Strength), g = num(i.Gusts), now = lim(s * (1 + g * (0.6 * wander(seed, t / 6.5) + 0.3 * wander(seed + 7, t / 2.3) + Math.max(0, s - 0.4) * 0.5 * wander(seed + 13, t / 0.9))), 0, 1);
    return { p: [now, num(i.Howl)], own: [t], out: { Gust: now } };
  },
  turbine(ctx, i, own, dt) {
    let at = own[0] ?? 0, speed = own[1] ?? 0; const led = ctx.given('Rotor') === 'wire' || ctx.given('Rotor') === 'channel';
    if (led) { const to = mod(num(i.Rotor) / 360, 1), by = own.length ? to - at - Math.round(to - at) : 0; if (dt > 0 && own.length) speed += (lim(by / dt, -1, 1) - speed) * (1 - Math.exp(-dt / BELIEVE)); at = to; }
    else { const was = own.length ? speed : num(i.Speed) / 60; speed = num(i.Speed) / 60 + 0; at = mod(at + (was + speed) / 2 * dt, 1); }
    return { p: [at, speed, num(i.Swish), num(i.Hum), num(i.Distance)], own: [at, speed], out: { Angle: at * 360 }, still: Math.abs(speed) < 1e-4 };
  },
  water(_, i, own, dt, seed) {
    const t = (own[0] ?? chance(seed, 0) * 600) + dt, sea = num(i.Sea), rise = sea ** 0.7 * (0.55 * Math.sin(t * 1.02) + 0.3 * Math.sin(t * 1.53 + 1) + 0.15 * Math.sin(t * 2.4 + 2)) + 0;
    return { p: [sea, rise, num(i.Lapping), num(i.Rush)], own: [t], out: { Rise: rise } };
  },
  deep: (_, i) => ({ p: [num(i.Water), num(i.Depth), num(i.Crackle), num(i.Fish), num(i.Bubbles)], own: [] }),
  engine: (ctx, i) => ({ p: [num(i.Speed), num(i.Load), num(ctx.set.Cylinders)], own: [], still: num(i.Speed) < 150 }),
  noise(ctx, i, own, dt) { const o = count(ctx, own, dt); return { p: [num(i.Low), num(i.High), num(i.Dark), num(i.Flutter), ...hits(ctx, i, o)], own: o }; },
  tone(ctx, i, own, dt) { const o = count(ctx, own, dt); return { p: [num(i.Pitch), Math.max(0, SHAPES.indexOf(String(ctx.set.Shape))), 0, 0, ...hits(ctx, i, o)], own: o }; },
};

const maker = (kind: MadeKind): Pick<NodeDef<Making | undefined>, 'live' | 'update'> => ({
  live: true,
  update(ctx, i, m): NodeOut<Making | undefined> {
    const seed = Math.round(num(ctx.set.Seed ?? 1)), on = i.Enabled !== false, began = on && !(m && (m.on || m.fade > 0)), dt = ctx.dt / 1000, struck = kind === 'noise' || kind === 'tone',
      // Switched off, the rotor and the swell of the picture go on; only a press of before is forgotten.
      said = SAYS[kind](ctx, i, began && struck ? [] : m?.own ?? [], dt, seed);
    // A noise or a tone rises by its Attack.
    const up = i['Fade In'] === undefined ? 0 : num(i['Fade In']), down = num(i['Fade Out']), was = began ? 0 : m?.fade ?? 0, fade = on ? (up > 0 ? Math.min(1, was + dt / up) : 1) : down > 0 ? Math.max(0, was - dt / down) : 0;
    const sounds = !(struck && ctx.wired('Play')) || said.own[0]! > 0 && said.own[1]! < num(i.Length) * 1000;
    return {
      out: { ...said.out, Playing: on && sounds && !said.still },
      memory: { is: 'made', kind, n: (m?.n ?? 0) + (began ? 1 : 0), seed, on, fade, fadeOut: down * 1000, volume: num(i.Volume), pan: num(i.Pan), p: said.p, own: said.own },
      ...(ctx.av?.maker && { problem: ctx.av.maker }),
    };
  },
});
export const MADE_CODE: Record<string, Pick<NodeDef<any>, 'live' | 'update'>> = Object.fromEntries(Object.keys(MADE_NODES).filter(use => MAKES[use]).map(use => [use, maker(MAKES[use]!)]));
// The camera of its wire is found by evaluate.ts, in this same image.
MADE_CODE[SOUND_PLACE] = { update: (_, i) => soundPlace(i, null) };

type V3 = [number, number, number];
/** Where a transform or a point is. A point lies on the table: its Y goes to the front. */
const whereIs = (v: Value | undefined): V3 | null => { if (v !== null && fits(v, 'transform')) { const { m } = v as Transform; return [m[12]!, m[13]!, m[14]!]; } const p = v as { x?: unknown; y?: unknown } | null | undefined; return p && typeof p.x === 'number' && typeof p.y === 'number' ? [p.x, 0, p.y] : null; };
/** Volume and Pan of a thing, as one hears it from the camera. */
export function soundPlace(i: Values, camera: Drawn | null): NodeOut<never> {
  const ears = whereIs(i.Listener), eye: Pick<Lens, 'at' | 'right'> = ears ? { at: ears, right: [1, 0, 0] } : lensOf(camera), to = whereIs(i.Place) ?? [0, 0, 0], q: V3 = [to[0] - eye.at[0], to[1] - eye.at[1], to[2] - eye.at[2]];
  const d = Math.hypot(...q), near = num(i.Near), far = Math.max(near * 1.001, num(i.Far)), out = lim((d - near) / (far - near), 0, 1), side = d > 0 ? (q[0] * eye.right[0] + q[1] * eye.right[1] + q[2] * eye.right[2]) / d : 0;
  // Half as loud at twice the distance, as in the open air, and silent at Far. Close by it is around one, and not at one side.
  return { out: { Volume: d <= near ? 1 : near / d * (1 - out * out), Pan: side * Math.min(1, d / near) * 0.85 + 0, Distance: d / num(i.Metre) } };
}
