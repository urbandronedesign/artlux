// The code of the first nodes. Names, pins and texts come from the contracts, so the canvas and the check see the same ones.
import { dateParts, DRAW, LIBRARY, MAX_COPIES, NOON, PICTURE_UNITS, pictureOf, PINS_BY_SETTINGS, PUCKS, THREE_CODE } from '@artlux/ix-contracts';
import { WIDGET_CODE } from './widgets.ts';
import { clock, clockFrom } from './clock.ts';
import type { Clock, Fire } from './clock.ts';
import { drawCode, threeOut } from './draw.ts';
import { made, own } from './convert.ts';
import { GIVEN, held, LAYER, ownPins } from './given.ts';
import type { Held } from './given.ts';
import { each, LIST_CODE } from './lists.ts';
import { cosSin, turn } from './circle.ts';
import { DAMPER_CODE } from './damper.ts';
import { ease } from './ease.ts';
import { SMALL_CODE, SMALL_STEADY } from './small.ts';
import { TOUCHES_CODE } from './touches.ts';
import { TRAVEL_CODE, TRAVEL_STEADY } from './travel.ts';
import { ACTOR_CODE, ACTOR_STEADY } from './actor.ts';
import { PARTS_CODE } from './parts.ts';
import { WORLD_CODE, WORLD_STEADY } from './worlds.ts';
import { AV_CODE } from './av.ts';
import { PD_CODE } from './pd.ts';
import { MADE_CODE } from './sound-fx.ts';
import { TALK_CODE } from './talk.ts';
import { OBJECTS_CODE, shortWay } from './objects.ts';
import { PEOPLE_CODE } from './people.ts';
import { TRACKING_CODE } from './tracking.ts';
import { createTimeline, updateTimeline } from './timeline.ts';
import type { Colour, Ms, NodeDef, Picture, Point, Registry, Transform, Value } from '@artlux/ix-contracts';

type Code<M> = Pick<NodeDef<M>, 'create' | 'update' | 'live'>;
const code = <M>(c: Code<M>): Code<M> => c;
const num = (v: Value | undefined): number => v as number;   // the host has converted and limited every input

/** From `a` to `b`, exact at 0 and at 1: `a + (b - a)` alone may miss `b` by a rounding, and `above 1` would then be true at the end. */
const between = (a: number, b: number, u: number): number => u < 0.5 ? a + (b - a) * u : b - (b - a) * (1 - u);

/** The one node whose output is known before its input: the evaluation treats it apart. */
export const DELAY = 'artlux/framedelay@1';
const NOTHING = { Text: '', Switch: false, Colour: { r: 0, g: 0, b: 0 }, Point: { x: 0, y: 0 }, List: [] } satisfies Record<string, Value>;
/** The setting Easing of *Animator*; Straight is none of them. The curves are those of the Timeline. */
const CURVES: Record<string, string> = { Soft: 'easeInOutCubic', 'Soft start': 'easeInCubic', 'Soft end': 'easeOutCubic', Overshoot: 'easeOutBack', Bounce: 'easeOutBounce' };
/** One wave, from 0 to 1. Each begins where Sine does, in the middle and on its way up, but for the Sawtooth, which is Phase. */
const SHAPES: Record<string, (u: number) => number> = { Triangle: u => (u < 0.25 ? 0.5 + 2 * u : u < 0.75 ? 1.5 - 2 * u : 2 * u - 1.5), Square: u => (u < 0.5 ? 1 : 0), Sawtooth: u => u }, sine = (u: number): number => 0.5 + 0.5 * Math.sin(2 * Math.PI * u);

/** 0 would make a thing without a back and a front, and dividing by it breaks light and touch: it becomes a millionth, which nobody sees. */
const size = (v: number): number => Math.abs(v) < 1e-6 ? (v < 0 ? -1e-6 : 1e-6) : v;
/**
 * Scale, turn round Z, X, Y, move; then `carrier`. Clockwise from the end of each axis: the opposite sign of three.js, the sign of a puck.
 * With lists, one for each copy. Written out, because a scene moves thousands of them in one image: an angle that is the same for all is calculated once.
 */
function placed(carrier: Value | undefined, by: readonly (Value | undefined)[], at: Value | undefined, flat: boolean): Value {
  let n = 0, none = false, lists = false;
  const look = (v: Value | undefined): void => { if (Array.isArray(v)) { lists = true; n = Math.max(n, v.length); none ||= !v.length; } };
  look(carrier); look(at); for (const v of by) look(v);
  n = !lists ? 1 : none ? 0 : Math.min(MAX_COPIES, n);
  const of = (v: Value | undefined, k: number): Value | undefined => (Array.isArray(v) ? v[k < v.length ? k : k % v.length] : v), [sx, sy, sz, ax, ay, az, tx, ty, tz] = by, out: Value[] = new Array(n);
  let x = cosSin(num(of(ax, 0))), y = cosSin(num(of(ay, 0))), z = cosSin(num(of(az, 0))), good = true;
  for (let k = 0; k < n; k++) {
    if (k) { if (Array.isArray(ax)) x = cosSin(num(of(ax, k))); if (Array.isArray(ay)) y = cosSin(num(of(ay, k))); if (Array.isArray(az)) z = cosSin(num(of(az, k))); }
    const cx = x[0], nx = x[1], cy = y[0], ny = y[1], cz = z[0], nz = z[1], a = size(num(of(sx, k))), b = size(num(of(sy, k))), c = size(num(of(sz, k))), p = of(at, k) as Point, up = of(carrier, k) as Transform | undefined;
    const f0 = (cy * cz - ny * nx * nz) * a, f1 = -cx * nz * a, f2 = (ny * cz + cy * nx * nz) * a, f4 = (cy * nz + ny * nx * cz) * b, f5 = cx * cz * b, f6 = (ny * nz - cy * nx * cz) * b, f8 = -ny * cx * c, f9 = nx * c, f10 = cy * cx * c;
    const f12 = num(of(tx, k)) + p.x, f13 = flat ? 0 : num(of(ty, k)), f14 = num(of(tz, k)) + p.y;
    // Column by column, as three.js: `carrier` × this. `+ 0`: JSON cannot write -0.
    const g = up?.m, m = !g ? [f0 + 0, f1 + 0, f2 + 0, 0, f4 + 0, f5 + 0, f6 + 0, 0, f8 + 0, f9 + 0, f10 + 0, 0, f12 + 0, f13 + 0, f14 + 0, 1] : over(g, f0, f1, f2, f4, f5, f6, f8, f9, f10, f12, f13, f14);
    if (lists) { let sum = 0; for (let j = 0; j < 16; j++) sum += m[j]!; good &&= Number.isFinite(sum); }
    out[k] = { kind: 'transform', m };
  }
  // A sum too large says nothing about its parts: then each is looked at (`each` in lists.ts does the same).
  return !lists ? out[0]! : good || out.every(v => (v as Transform).m.every(Number.isFinite)) ? made(out, 'transform') : out;
}
function over(g: number[], a: number, b: number, c: number, d: number, e: number, f: number, h: number, i: number, j: number, x: number, y: number, z: number): number[] {
  const p = g[0]!, q = g[4]!, r = g[8]!, s = g[12]!, p1 = g[1]!, q1 = g[5]!, r1 = g[9]!, s1 = g[13]!, p2 = g[2]!, q2 = g[6]!, r2 = g[10]!, s2 = g[14]!, p3 = g[3]!, q3 = g[7]!, r3 = g[11]!, s3 = g[15]!;
  return [
    p * a + q * b + r * c + s * 0 + 0, p1 * a + q1 * b + r1 * c + s1 * 0 + 0, p2 * a + q2 * b + r2 * c + s2 * 0 + 0, p3 * a + q3 * b + r3 * c + s3 * 0 + 0,
    p * d + q * e + r * f + s * 0 + 0, p1 * d + q1 * e + r1 * f + s1 * 0 + 0, p2 * d + q2 * e + r2 * f + s2 * 0 + 0, p3 * d + q3 * e + r3 * f + s3 * 0 + 0,
    p * h + q * i + r * j + s * 0 + 0, p1 * h + q1 * i + r1 * j + s1 * 0 + 0, p2 * h + q2 * i + r2 * j + s2 * 0 + 0, p3 * h + q3 * i + r3 * j + s3 * 0 + 0,
    p * x + q * y + r * z + s + 0, p1 * x + q1 * y + r1 * z + s1 + 0, p2 * x + q2 * y + r2 * z + s2 + 0, p3 * x + q3 * y + r3 * z + s3 + 0];
}

const away = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const place = (p: Point): Point => ({ x: p.x, y: p.y });
const sameValue = (a: Value, b: Value): boolean => a === b || typeof a === 'object' && typeof b === 'object' && a !== null && b !== null && Object.keys(a).every(k => (a as unknown as Record<string, Value>)[k] === (b as unknown as Record<string, Value>)[k]);

/** How long the node *Show* says what it would do. */
const SAID_MS = 5000;
/** Less than this is a foot that trembles, not a hand. From the last place that counted: who moves slowly gets there too. */
const STILL_MM = 3, STILL_DEGREES = 3;

const receiver = (from: 'ndi' | 'spout') => code({ live: true, update: ctx => { const source = typeof ctx.set.Source === 'string' ? ctx.set.Source.trim() : ''; return { out: { Picture: source ? { kind: 'live', from, source } satisfies Picture : null, Running: source !== '' && (ctx.feeds?.includes(`${from}/${source}`) ?? true) } }; } });

const CODE: Record<string, Code<any>> = {
  'artlux/film-info@1': code({ update: (ctx, i) => ({ out: { Length: (typeof i.Film === 'string' ? own(ctx.films, i.Film.toLowerCase()) ?? 0 : 0) / 1000 } }) }),
  'artlux/video-file@1': code({ update: ctx => ({ out: { Film: ctx.set.File ?? null } }) }),

  // The phase is what is remembered, not the time: a new speed goes on from where the wave is.
  // Speed is a straight line between two frames, so its mean is exact.
  'artlux/lfo@1': code<{ phase: number; speed: number } | null>({
    create: () => null,
    update: (ctx, i, m) => {
      const speed = num(i.Speed), sum = (m?.phase ?? 0) + ((m?.speed ?? speed) + speed) / 2 * ctx.dt / 1000, phase = sum % 1;
      // One event for each round, at its moment. Several rounds in one image are one event. The same `sum` as the phase: with another one, a rounding would lose a round.
      const seconds = ctx.dt / 1000, was = m?.speed ?? speed, left = 1 - (m?.phase ?? 0), fire: Fire = [];
      if (m && sum >= 1 && ctx.leads('New Wave')) fire.push({ pin: 'New Wave', t: ctx.t - ctx.dt + Math.min(ctx.dt, 2000 * left / (was + Math.sqrt(Math.max(0, was * was + 2 * (speed - was) / seconds * left)))) });
      const by = { Shift: i.Shift ?? 0 }, shape = SHAPES[String(ctx.set.Shape)];
      return { out: { Wave: each(by, r => (shape ? shape(turn(phase + num(r.Shift), 1)) : sine(phase + num(r.Shift)))), Phase: each(by, r => turn(phase + num(r.Shift), 1)) }, memory: { phase, speed }, fire };
    },
  }),

  'artlux/multiply@1': code({ update: (_, i) => ({ out: { Result: each(i, i => num(i.A) * num(i.B)) } }) }),

  // An empty range (In Min = In Max) has no inside: it gives Out Min, in every mode.
  'artlux/map-range@1': code({
    update: (ctx, all) => ({ out: { Output: each(all, i => {
      const a = num(i['In Min']), b = num(i['In Max']), lo = num(i['Out Min']), hi = num(i['Out Max']);
      let u = a === b ? 0 : (num(i.Input) - a) / (b - a);
      switch (ctx.set.Mode) {
        case 'Float': break;
        case 'Wrap': u = turn(u, 1); break;
        case 'Mirror': u = turn(u, 2); if (u > 1) u = 2 - u; break;
        default: u = Math.min(1, Math.max(0, u));   // Clamp, and a word from a newer version: nothing is pushed out of its range
      }
      return between(lo, hi, u);
    }) } }),
  }),

  'artlux/add@1': code({ update: (_, i) => ({ out: { Result: each(i, i => num(i.A) + num(i.B)) } }) }),
  'artlux/subtract@1': code({ update: (_, i) => ({ out: { Result: each(i, i => num(i.A) - num(i.B)) } }) }),
  // By 0 it is no number: the last good one stays (build.md §5), and the author reads why.
  'artlux/divide@1': code<number>({
    create: () => 1,
    update: (_, i, m) => {
      // In a list each one stands for itself: there it gives 0, for it has no last good one.
      if (Array.isArray(i.A) || Array.isArray(i.B)) { const none = Array.isArray(i.B) ? i.B.includes(0) : i.B === 0; return { out: { Result: each(i, i => i.B === 0 ? 0 : num(i.A) / num(i.B)) }, memory: m, ...(none && { problem: 'B is 0' }) }; }
      const b = num(i.B), r = num(i.A) / b; return b === 0 ? { out: { Result: m }, problem: 'B is 0' } : { out: { Result: r }, ...(Number.isFinite(r) && { memory: r }) };
    },
  }),

  // No remembered answer here: these are used on lists, where each stands for itself.
  'artlux/modulo@1': code({ update: (_, i) => ({ out: { Result: each(i, i => { const a = num(i.A), b = num(i.B), r = b === 0 ? 0 : a - Math.floor(a / b) * b; return b === 0 || Math.abs(r) >= Math.abs(b) || !Number.isFinite(r) ? 0 : r; }) } }) }),
  'artlux/power@1': code({ update: (_, i) => ({ out: { Result: each(i, i => { const r = num(i.A) ** num(i.B); return Number.isFinite(r) ? r : 0; }) } }) }),
  'artlux/absolute@1': code({ update: (_, i) => ({ out: { Output: each(i, i => Math.abs(num(i.Input))) } }) }),
  // As an angle, whole quarters are exact: a wave that should come back to 0 does.
  'artlux/sine@1': code({ update: (_, i) => ({ out: { Output: each(i, i => cosSin(turn(num(i.Input), 1) * 360)[1]) } }) }),
  'artlux/cosine@1': code({ update: (_, i) => ({ out: { Output: each(i, i => cosSin(turn(num(i.Input), 1) * 360)[0]) } }) }),
  'artlux/format-number@1': code({ update: (_, i) => ({ out: { Text: each(i, i => { const v = num(i.Value), s = Math.abs(v).toFixed(Math.round(num(i.Decimals))), [whole, rest] = s.split('.') as [string, string?], minus = v < 0 && Number(s) !== 0 ? '-' : ''; return `${i.Before}${minus}${whole.padStart(Math.round(num(i.Digits)), '0')}${rest === undefined ? '' : `.${rest}`}${i.After}`; }) } }) }),
  'artlux/point-join@1': code({ update: (_, i) => ({ out: { Point: each(i, i => ({ x: num(i.X), y: num(i.Y) })) } }) }),
  'artlux/point-split@1': code({ update: (_, i) => ({ out: { X: each(i, i => (i.Point as Point).x), Y: each(i, i => (i.Point as Point).y) } }) }),
  'artlux/from-hsl@1': code({ update: (_, i) => ({ out: { Colour: each(i, i => { const h = turn(num(i.Hue), 1) * 12, l = num(i.Lightness), a = num(i.Saturation) * Math.min(l, 1 - l), f = (n: number) => { const k = (n + h) % 12; return Math.min(1, Math.max(0, l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return { r: f(0), g: f(8), b: f(4) }; }) } }) }),
  // It adds up, as the LFO does: a new speed goes on from the time that is there. Speed is a straight line between two frames.
  'artlux/stopwatch@1': code<{ time: number; speed: number } | null>({
    create: () => null,
    update: (ctx, i, m) => {
      const speed = num(i.Speed), was = m?.speed ?? speed, reset = ctx.events.at(-1);
      let time = (m?.time ?? 0) + (was + speed) / 2 * ctx.dt / 1000;
      // Counted from the moment of the event, not from the frame that hears of it, which is a little later.
      if (reset) { const since = Math.max(0, ctx.t - reset.t), here = Math.min(since, ctx.dt), then = ctx.dt ? speed + (was - speed) * here / ctx.dt : speed; time = ((then + speed) / 2 * here + was * (since - here)) / 1000; }
      return { out: { Time: time }, memory: { time: time + 0, speed } };   // never -0: a save would change it
    },
  }),
  'artlux/local-time@1': code({
    update: ctx => {
      const c = ctx.clock, ms = c && Number.isFinite(c.ms) ? turn(c.ms, 86_400_000) : 43_200_000, two = (v: number) => String(Math.floor(v)).padStart(2, '0'), hours = ms / 3_600_000, minutes = ms / 60_000 % 60, date = c ? c.date : NOON.date, on = dateParts(date);
      return { out: { Hours: hours, Minutes: minutes, Seconds: ms / 1000 % 60, Day: c && Number.isInteger(c.day) && c.day >= 1 && c.day <= 7 ? c.day : 1, Time: `${two(hours)}:${two(minutes)}`, Date: on ? date! : '', Year: on?.year ?? 0, Month: on?.month ?? 0, 'Day Of Month': on?.day ?? 0 },
        ...(!c ? { problem: 'nobody has said what time it is, so it shows 12:00 on a Monday' } : !on && { problem: 'this visit was kept without a date: Date is empty, and Year, Month and Day Of Month are 0' }) };
    },
  }),

  // The player may refuse, as while it is paused: this only asks. `there` null: the first image, in which nothing starts (node-standard.md, rule 20).
  'artlux/show@1': code<{ there: boolean | null; says: string; until: Ms }>({
    create: () => ({ there: null, says: '', until: 0 }),
    update: (ctx, i, m) => {
      const s = ctx.show, e = ctx.events.at(-1), wish = typeof i['Go To'] === 'string' ? i['Go To'].trim() : '', to = s?.names.find(x => x.trim().toLowerCase() === wish.toLowerCase());
      const no = e?.pin !== 'Go' ? '' : !wish ? 'Go To is empty: write the name of a project of the show' : s && to === undefined ? `the show has no project "${wish}"` : '';
      const says = !e ? m.says : no || (s ? '' : `no show plays now. In a show, ${e.pin === 'Next' ? 'the next project' : e.pin === 'Back' ? 'the project before' : `"${wish}"`} would come`), until = e ? ctx.t + SAID_MS : m.until;
      return { out: { Name: s?.name ?? '', Row: s?.row ?? 0, 'Time Left': Math.max(0, s?.left ?? 0) / 1000, Playing: s?.playing === true }, memory: { there: s?.there ?? false, says, until },
        ...(s?.there && m.there === false && { fire: [{ pin: 'Started' }] }), ...(says && ctx.t < until && { problem: says }), ...(e && s && !no && { show: e.pin === 'Next' ? { do: 'next' as const } : e.pin === 'Back' ? { do: 'back' as const } : { do: 'go' as const, to: to! } }) };
    },
  }),

  // Value, Limit and Margin are straight lines between two frames, so the moment of the crossing is exact, however the time is cut.
  // `over`: how far above the limit, `under`: how far above the place where it goes off.
  'artlux/threshold@1': code<{ above: boolean; over: number; under: number } | null>({
    create: () => null,
    update: (ctx, i, m) => {
      const over = num(i.Value) - num(i.Limit), under = over + num(i.Margin), fire: Fire = [];
      const above = m?.above ? under > 0 : over > 0;
      if (m && above !== m.above) { const [a, b] = above ? [m.over, over] : [m.under, under]; fire.push({ pin: above ? 'Goes Above' : 'Goes Below', t: ctx.t - ctx.dt * b / (b - a) }); }
      return { out: { Above: above }, memory: { above, over, under }, fire };
    },
  }),

  'artlux/animator@1': code<Clock | null>({
    live: true,
    create: () => null,
    update: (ctx, i, m) => {
      const mode = ctx.set.Mode, length = num(ctx.set.Seconds) * 1000, plays = mode === 'Repeat' ? 0 : length, delay = num(i.Delay) * 1000, { fire, ...memory } = clock(ctx, m ?? clockFrom(ctx, 'Play', plays, delay), 'Play', plays, delay), curve = CURVES[String(ctx.set.Easing)];
      const x = memory.start === null ? 0 : Math.max(0, ctx.t - memory.start) / length, way = memory.done && memory.start !== null ? 1 : Math.min(1, x);
      const v = mode === 'Repeat' ? x % 1 : mode === 'Go and come back' ? 1 - Math.abs(2 * way - 1) : way;
      return { out: { Value: v <= 0 || v >= 1 ? v : ease(curve, v) }, memory, fire };
    },
  }),

  // One change at a time, so what is shown never jumps: at the end of one, From of the next is what stands there.
  // `input` is what came last frame: a change that waited since then starts at the exact end of the one before.
  'artlux/transition@1': code<{ from: Value; to: Value; start: Ms | null; input: Value } | null>({
    create: () => null,
    update: (ctx, i, m) => {
      const input = i.Input!, length = num(ctx.set.Seconds) * 1000;
      let { from, to, start } = m ?? { from: input, to: input, start: null };
      const waited = m !== null && sameValue(m.input, input);
      if (start !== null && start + length <= ctx.t) { const end = start + length; start = null; if (waited && !sameValue(input, to)) { from = to; to = input; start = end; } }
      if (start === null) { if (!sameValue(input, to)) { from = to; to = input; start = ctx.t; } }
      else if (sameValue(input, from) && !sameValue(input, to)) { [from, to] = [to, from]; start = 2 * ctx.t - length - start; }
      return { out: { From: from, To: to, Amount: start === null || length === 0 ? 1 : Math.min(1, Math.max(0, (ctx.t - start) / length)) }, memory: { from, to, start, input } };
    },
  }),

  'artlux/value-to-colour@1': code({
    update: (ctx, all) => {
      const count = Math.round(num(ctx.set.Colours)), at = (k: number) => ctx.set[`Colour ${k + 1}`] as Colour, loop = ctx.set.Loop === true;
      return { out: { Colour: each(all, i => {
      const x = loop ? turn(num(i.Value), 1) * count : Math.min(1, Math.max(0, num(i.Value))) * (count - 1), k = Math.min(Math.floor(x), count - 1), a = at(k), b = at((k + 1) % count);
      return { r: between(a.r, b.r, x - k), g: between(a.g, b.g, x - k), b: between(a.b, b.b, x - k) };
      }) } };
    },
  }),
  'artlux/fill@1': code({ update: (_, i) => ({ out: { Picture: { kind: 'fill', colour: i.Colour as Colour } } }) }),
  'artlux/image-file@1': code({ update: ctx => ({ out: { Picture: ctx.set.File ? { kind: 'image', file: ctx.set.File as string } : null } }) }),

  'artlux/transform-2d@1': code({ update: (_, i) => ({ out: { Transform: placed(i['Transform In'], [i['Scale X'], 1, i['Scale Y'], 0, i.Rotation, 0, i['Translate X'], 0, i['Translate Y']], i.At, true) } }) }),
  'artlux/transform-3d@1': code({ update: (_, i) => ({ out: { Transform: placed(i['Transform In'], [i['Scale X'], i['Scale Y'], i['Scale Z'], i['Rotate X'], i['Rotate Y'], i['Rotate Z'], i['Translate X'], i['Translate Y'], i['Translate Z']], i.At, false) } }) }),

  'artlux/scene-file@1': code({ update: ctx => ({ out: { Scene: ctx.set.File || null } }) }),
  // Its other inputs and its events are the affair of the host. A broken text is said here, at every image, or the author would only see pins that are missing.
  // `live`: a pin more or less must not put back the outputs that stay.
  [LAYER]: code<Held | undefined>({
    live: true,
    update: (ctx, i, m) => { const p = ownPins(ctx.set), g = held(ctx, p.out, m, p.wrong !== null); return { ...g, out: { ...g.out, '3D Scene': i.Scene ? { kind: 'scene', run: ctx.run, node: ctx.node } : null }, ...(p.wrong && { problem: p.wrong }) }; },
  }),
  [THREE_CODE]: code<Held | undefined>({
    live: true,
    update: (ctx, _, m) => { const p = ownPins(ctx.set), g = held(ctx, p.out, m, p.wrong !== null); return { ...g, out: { ...g.out, ...threeOut(ctx) }, ...(p.wrong && { problem: p.wrong }) }; },
  }),
  ...Object.fromEntries(Object.keys(DRAW).map(use => [use, drawCode(use)])),
  ...WORLD_CODE,
  ...PARTS_CODE,
  ...AV_CODE,
  ...MADE_CODE,
  ...PD_CODE,
  ...TALK_CODE,
  ...OBJECTS_CODE,
  ...PEOPLE_CODE,
  ...TRACKING_CODE,
  ...LIST_CODE,
  'artlux/preview@1': code({ update: (_, i) => ({ out: { Picture: i.Picture ?? null } }) }),

  'artlux/puck@1': code<{ here: boolean; at: Point; angle: number; turns: number; /** What it had turned when it was lifted, in its own puck UI: that one goes on when the puck comes back. */ before?: number } | null>({
    create: () => null,
    update: (ctx, _, m) => {
      const which = PUCKS.find(p => String(p) === ctx.set.Which) ?? ctx.puck ?? 1, p = ctx.pucks.find(x => x.puck === which), here = p !== undefined, waits = ctx.waiting?.find(x => x.puck === which);
      const mine = which === ctx.puck, before = !mine || !m ? 0 : here && (!m.here || ctx.placed.includes(which)) ? m.turns : m.before ?? 0;
      const now = p ? { here, at: place(p.at), angle: p.angle, turns: before + p.turned / 360, ...(before && { before }) } : waits ? { here, at: place(waits.at), angle: waits.angle, turns: 0 } : { ...m ?? { at: { x: 0, y: 0 }, angle: 0, turns: 0 }, here };
      // Lifted and put down between two images it was always here: only the table knows. In its own puck UI it is silent: that run ends with the puck, or goes on as if nothing had been.
      const was = m?.here ?? here, moved = was && here && m !== null && ctx.placed.includes(which), fire: Fire = [];
      if (!mine && (was && !here || moved)) fire.push({ pin: 'Lifted' });
      if (!mine && (!was && here || moved)) fire.push({ pin: 'Placed' });
      // It remembers mm: so the setting may change while the puck is away.
      return { out: { Here: here, At: ctx.set.Units === PICTURE_UNITS ? place(pictureOf(ctx.table).to(now.at)) : now.at, Angle: now.angle, Turns: now.turns, Waiting: waits !== undefined }, memory: now, fire };
    },
  }),

  // `seen`: each finger and puck at the last place that counted.
  'artlux/idle@1': code<{ last: Ms; done: boolean; seen: Record<string, Point & { turned: number }> | null }>({
    create: ctx => ({ last: ctx.t - ctx.dt, done: false, seen: null }),
    update: (ctx, i, m) => {
      const length = num(ctx.set.Seconds) * 1000, fire: Fire = [], seen: Record<string, Point & { turned: number }> = {};
      let { last, done } = m, used = false;
      // After a restart the table finds the fingers again, one with a new number: what lay there is not somebody who comes, or goes.
      const look = (key: string, p: Point, turned: number, found = false) => {
        const was = m.seen && Object.hasOwn(m.seen, key) ? m.seen[key]! : null, same = was !== null && away(was, p) <= STILL_MM && Math.abs(turned - was.turned) <= STILL_DEGREES;
        seen[key] = same ? was : { ...place(p), turned };
        if (!same && (was || !found)) used = true;
      };
      for (const p of [...ctx.pucks, ...ctx.waiting ?? []]) look(`puck ${p.puck}`, p.at, p.turned);
      // Nobody counts its turns, so 359 and 1 must not be a whole turn apart.
      for (const p of ctx.objects ?? []) { const key = `object ${p.object}`, was = m.seen && Object.hasOwn(m.seen, key) ? m.seen[key]!.turned : p.angle; look(key, p.at, was + shortWay(was, p.angle)); }
      for (const p of ctx.touches) look(`${p.id}`, p, 0, ctx.resumed);
      if (m.seen && Object.keys(m.seen).some(k => !Object.hasOwn(seen, k) && !ctx.resumed)) used = true;
      if (!m.seen) used = false;   // what lay there before is not somebody who comes
      // Told from outside, such as by People: a level, not a moment. While it is on the time never runs out, and turning on wakes like a hand.
      const somebody = i.Somebody === true;
      if (somebody) used = true;
      // A film plays, or somebody reads: the time begins when that is over. It wakes nobody: the film of the rest itself may hold it.
      if (i.Busy === true && !done) last = ctx.t;
      // Used in the very image in which the time is over: somebody is there, so nothing is said.
      if (!done && !somebody && last + length <= ctx.t && !(used && last + length === ctx.t)) { fire.push({ pin: 'Goes Idle', t: last + length }); done = true; }
      if (used) { if (done) fire.push({ pin: 'Goes Active' }); last = ctx.t; done = false; }
      return { out: { Active: !done, Since: (ctx.t - last) / 1000 }, memory: { last, done, seen }, fire };
    },
  }),

  [DELAY]: code<Value>({ create: ctx => NOTHING[ctx.set.Kind as keyof typeof NOTHING] ?? 0, update: (_, i, m) => ({ out: { Output: m }, memory: i.Input! }) }),

  // `live`: an edit of Length, Loop or the tracks changes what plays, it does not start it again.
  'artlux/timeline@1': code({ live: true, create: createTimeline, update: updateTimeline }),
  // Whoever sends is another program: only the caller knows if its pictures arrive (`feeds`). Without a name nothing is asked for.
  'artlux/ndi-receiver@1': receiver('ndi'),
  'artlux/spout-receiver@1': receiver('spout'),

  'artlux/hour-to-value@1': code({ update: (_, i) => ({ out: { Value: each(i, i => (1 - Math.cos(Math.PI * num(i.Hour) / 12)) / 2) } }) }),
  // What stands on a page is drawn and touched by the app: it reads their inputs in `values`. `live`: a thing moved by the author while the piece runs just moves.
  'artlux/button@1': code({ live: true, update: () => ({ out: {} }) }),
  'artlux/label@1': code({ live: true, update: () => ({ out: {} }) }),
  'artlux/picture@1': code({ live: true, update: () => ({ out: {} }) }),
  'artlux/group@1': code({ live: true, update: () => ({ out: {} }) }),
  'artlux/puck-page@1': code({ live: true, update: (ctx, i) => { const name = i.Page as string; return ctx.away?.includes(ctx.puck!) ? { out: { 'Puck UI': null } } : { out: { 'Puck UI': { kind: 'page', run: ctx.run, page: name && (ctx.pageNamed(name) ?? (ctx.set.Otherwise as string || name)) } } }; } }),
  ...WIDGET_CODE,
  ...DAMPER_CODE,
  ...SMALL_CODE,
  ...TOUCHES_CODE,
  ...TRAVEL_CODE,
  ...ACTOR_CODE,
  'artlux/switch@1': code({ update: (_, i) => { const p = i.In ?? null, right = num(i.Which) >= 0.5; return { out: { Left: right ? null : p, Right: right ? p : null } }; } }),
  'artlux/transform-video@1': code({ update: (_, i) => { const picture = i.Picture as Picture | null ?? null, transform = i.Transform as Transform | null ?? null; return { out: { Picture: picture && transform ? { kind: 'placed', picture, transform } : picture } }; } }),
  'artlux/note@1': code({ live: true, update: () => ({ out: {} }) }),
  // The room reads their inputs; they have nothing to do.
  'artlux/table@1': code({ update: () => ({ out: {} }) }),
  'artlux/screen@1': code({ update: () => ({ out: {} }) }),
  'artlux/ndi-sender@1': code({ update: () => ({ out: {} }) }),
  'artlux/spout-sender@1': code({ update: () => ({ out: {} }) }),
  'artlux/led-strip@1': code({ update: () => ({ out: {} }) }),
  'artlux/dmx-light@1': code({ update: () => ({ out: {} }) }),
};

export const registry: Registry = Object.fromEntries(Object.entries(LIBRARY).map(([use, l]) => {
  const c = CODE[use];
  if (!c) throw new Error(`${use} has no code`);
  return [use, { use, name: l.name, category: l.category, about: l.about, tags: l.tags, in: l.in, out: l.out, ...(l.set && { set: l.set }), ...(PINS_BY_SETTINGS[use] && { pins: PINS_BY_SETTINGS[use] }), ...c }];
}));

/** The code of these looks at nothing but inputs, settings and what it remembers, which stays as it is as long as the inputs do: with the same ones, the frame before is right again. */
export const STEADY: WeakSet<NodeDef<any>> = new WeakSet([...Object.keys(DRAW).filter(use => !GIVEN.has(use)), ...Object.keys(LIST_CODE), ...SMALL_STEADY, ...TRAVEL_STEADY, ...ACTOR_STEADY, ...WORLD_STEADY,
  ...['video-file', 'image-file', 'fill', 'multiply', 'add', 'subtract', 'divide', 'modulo', 'power', 'absolute', 'sine', 'cosine', 'format-number', 'point-join', 'point-split', 'from-hsl', 'map-range', 'value-to-colour', 'hour-to-value', 'transform-2d', 'transform-3d', 'transform-video', 'switch', 'preview', 'scene-file'].map(n => `artlux/${n}@1`)].map(use => registry[use]!));
