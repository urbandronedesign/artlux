// The code of the first nodes. Names, pins and texts come from the contracts, so the canvas and the check see the same ones.
import { layerPins, LIBRARY, PINS_BY_SETTINGS } from '@artlux/ix-contracts';
import { WIDGET_CODE } from './widgets.ts';
import type { Colour, Ms, NodeCtx, NodeDef, NodeOut, Picture, Point, Registry, Transform, Value } from '@artlux/ix-contracts';

type Code<M> = Pick<NodeDef<M>, 'create' | 'update' | 'live'>;
const code = <M>(c: Code<M>): Code<M> => c;
const num = (v: Value | undefined): number => v as number;   // the host has converted and limited every input

/** Its inputs are read by whoever hosts the 3D scene: `values` holds them beside its outputs. */
export const LAYER = 'artlux/layer@1';

/** What is left of `u` after whole turns: 0 to `size`, never `size` itself, also when a tiny negative number is rounded up to it. */
const turn = (u: number, size: number): number => { const r = u - Math.floor(u / size) * size; return r >= size ? 0 : r; };
/** From `a` to `b`, exact at 0 and at 1: `a + (b - a)` alone may miss `b` by a rounding, and `above 1` would then be true at the end. */
const between = (a: number, b: number, u: number): number => u < 0.5 ? a + (b - a) * u : b - (b - a) * (1 - u);

/** The one node whose output is known before its input: the evaluation treats it apart. */
export const DELAY = 'artlux/framedelay@1';

type Fire = NonNullable<NodeOut<unknown>['fire']>;
interface Clock { start: Ms | null; done: boolean; length: number }
/** Something that plays for `length` ms from its last start. 0: for ever.
 * Without a wire on the pin that starts it, it goes with its run: a film that waits for an event nobody can send looks like a fault, and nothing would say why.
 * `t - dt` is the start of the run, or now if the node was added later. Only here: a wire put or removed while it plays changes nothing. */
const clockFrom = (ctx: NodeCtx, pin: string, length: number): Clock => { const wait = ctx.wired(pin); return { start: wait ? null : ctx.t - ctx.dt, done: wait, length }; };
function clock(ctx: NodeCtx, m: Clock, pin: string, length: number): Clock & { fire: Fire } {
  const fire: Fire = [], ends = length > 0;
  let { start, done } = m;
  // It ended before a restart, or before this frame: at its own moment, whatever the frame.
  // Made shorter than what is already played, it ends now: nothing ended at that past moment.
  if (ends && m.length !== length && start !== null && !done && start + length <= ctx.t - ctx.dt) { fire.push({ pin: 'Finished', t: ctx.t }); done = true; }
  const finish = (now: Ms) => { if (ends && start !== null && !done && start + length <= now) { fire.push({ pin: 'Finished', t: start + length }); done = true; } };
  for (const e of ctx.events) if (e.pin === pin) { finish(e.t); start = e.t; done = false; }
  finish(ctx.t);
  return { start, done, length, fire };
}

/** Angles that are whole quarters give exact numbers: a thing turned by 90 must stand straight, and 0.1 % off shows on a long edge. */
const QUARTERS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
function cosSin(degrees: number): readonly [number, number] {
  const d = turn(degrees, 360);
  return d % 90 === 0 ? QUARTERS[d / 90]! : [Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)];
}
/** 0 would make a thing without a back and a front, and dividing by it breaks light and touch: it becomes a millionth, which nobody sees. */
const size = (v: number): number => Math.abs(v) < 1e-6 ? (v < 0 ? -1e-6 : 1e-6) : v;
/** Column by column, as three.js: `after` × `first`. */
const chain = (after: number[], first: number[]): number[] => first.map((_, i) => { const c = i - i % 4, r = i % 4; return after[r]! * first[c]! + after[r + 4]! * first[c + 1]! + after[r + 8]! * first[c + 2]! + after[r + 12]! * first[c + 3]!; });
type Three = readonly [number, number, number];
/** Scale, turn round Z, X, Y, move; then `carrier`. Clockwise from the end of each axis: the opposite sign of three.js, the sign of a puck. */
function srt(carrier: Value | undefined, [sx, sy, sz]: Three, [ax, ay, az]: Three, [x, y, z]: Three): Value {
  const [cx, nx] = cosSin(ax), [cy, ny] = cosSin(ay), [cz, nz] = cosSin(az), a = size(sx), b = size(sy), c = size(sz);
  const m = [
    (cy * cz - ny * nx * nz) * a, -cx * nz * a, (ny * cz + cy * nx * nz) * a, 0,
    (cy * nz + ny * nx * cz) * b, cx * cz * b, (ny * nz - cy * nx * cz) * b, 0,
    -ny * cx * c, nx * c, cy * cx * c, 0,
    x, y, z, 1];
  return { kind: 'transform', m: (carrier ? chain((carrier as Transform).m, m) : m).map(v => v + 0) };   // `+ 0`: JSON cannot write -0
}

const away = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const place = (p: Point): Point => ({ x: p.x, y: p.y });
const sameValue = (a: Value, b: Value): boolean => a === b || typeof a === 'object' && typeof b === 'object' && a !== null && b !== null && Object.keys(a).every(k => (a as unknown as Record<string, Value>)[k] === (b as unknown as Record<string, Value>)[k]);

const TAP_MM = 10, TAP_MS = 500;   // as on a 3D scene (scene-host.md §6)
/** Less than this is a foot that trembles, not a hand. From the last place that counted: who moves slowly gets there too. */
const STILL_MM = 3, STILL_DEGREES = 3;

const CODE: Record<string, Code<any>> = {
  'artlux/video-file@1': code({ update: ctx => ({ out: { Film: ctx.set.File ?? null } }) }),

  // The phase is what is remembered, not the time: a new speed goes on from where the wave is.
  // Speed is a straight line between two frames, so its mean is exact.
  'artlux/lfo@1': code<{ phase: number; speed: number } | null>({
    create: () => null,
    update: (ctx, i, m) => {
      const speed = num(i.Speed), phase = ((m?.phase ?? 0) + ((m?.speed ?? speed) + speed) / 2 * ctx.dt / 1000) % 1;
      return { out: { Wave: 0.5 + 0.5 * Math.sin(2 * Math.PI * phase), Phase: phase }, memory: { phase, speed } };
    },
  }),

  // Exact solution of y' = k (u - y) while u goes in a straight line from its last value to this one: no frame rate in it.
  'artlux/damper@1': code<{ y: number; u: number; time: number } | null>({
    create: () => null,
    update: (ctx, i, m) => {
      const u = num(i.Input), time = num(i.Time);
      let y = u;
      if (m && time > 0) {
        const x = Math.LN10 * ctx.dt / 1000 / ((m.time + time) / 2), a = -Math.expm1(-x);
        y = m.y + (m.u - m.y) * a + (u - m.u) * (x > 0 ? 1 - a / x : 0);
      }
      return { out: { Output: y }, memory: { y, u, time } };
    },
  }),

  'artlux/multiply@1': code({ update: (_, i) => ({ out: { Result: num(i.A) * num(i.B) } }) }),

  // An empty range (In Min = In Max) has no inside: it gives Out Min, in every mode.
  'artlux/map-range@1': code({
    update: (ctx, i) => {
      const a = num(i['In Min']), b = num(i['In Max']), lo = num(i['Out Min']), hi = num(i['Out Max']);
      let u = a === b ? 0 : (num(i.Input) - a) / (b - a);
      switch (ctx.set.Mode) {
        case 'Float': break;
        case 'Wrap': u = turn(u, 1); break;
        case 'Mirror': u = turn(u, 2); if (u > 1) u = 2 - u; break;
        default: u = Math.min(1, Math.max(0, u));   // Clamp, and a word from a newer version: nothing is pushed out of its range
      }
      return { out: { Output: between(lo, hi, u) } };
    },
  }),

  'artlux/add@1': code({ update: (_, i) => ({ out: { Result: num(i.A) + num(i.B) } }) }),
  'artlux/subtract@1': code({ update: (_, i) => ({ out: { Result: num(i.A) - num(i.B) } }) }),
  // By 0 it is no number: the last good one stays (build.md §5), and the author reads why.
  'artlux/divide@1': code<number>({
    create: () => 1,
    update: (_, i, m) => { const b = num(i.B), r = num(i.A) / b; return b === 0 ? { out: { Result: m }, problem: 'B is 0' } : { out: { Result: r }, ...(Number.isFinite(r) && { memory: r }) }; },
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

  'artlux/animator@1': code<Clock>({
    live: true,
    create: ctx => clockFrom(ctx, 'Play', ctx.set.Mode === 'Repeat' ? 0 : num(ctx.set.Seconds) * 1000),
    update: (ctx, _, m) => {
      const mode = ctx.set.Mode, length = num(ctx.set.Seconds) * 1000, { fire, ...memory } = clock(ctx, m, 'Play', mode === 'Repeat' ? 0 : length);
      const x = memory.start === null ? 0 : Math.max(0, ctx.t - memory.start) / length, way = memory.done && memory.start !== null ? 1 : Math.min(1, x);
      return { out: { Value: mode === 'Repeat' ? x % 1 : mode === 'Go and come back' ? 1 - Math.abs(2 * way - 1) : way }, memory, fire };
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
    update: (ctx, i) => {
      const count = Math.round(num(ctx.set.Colours)), at = (k: number) => ctx.set[`Colour ${k + 1}`] as Colour, loop = ctx.set.Loop === true;
      const x = loop ? turn(num(i.Value), 1) * count : Math.min(1, Math.max(0, num(i.Value))) * (count - 1), k = Math.min(Math.floor(x), count - 1), a = at(k), b = at((k + 1) % count);
      return { out: { Colour: { r: between(a.r, b.r, x - k), g: between(a.g, b.g, x - k), b: between(a.b, b.b, x - k) } } };
    },
  }),
  'artlux/fill@1': code({ update: (_, i) => ({ out: { Picture: { kind: 'fill', colour: i.Colour as Colour } } }) }),
  'artlux/image-file@1': code({ update: ctx => ({ out: { Picture: ctx.set.File ? { kind: 'image', file: ctx.set.File as string } : null } }) }),

  'artlux/transform-2d@1': code({ update: (_, i) => { const at = i.At as Point; return { out: { Transform: srt(i['Transform In'], [num(i['Scale X']), 1, num(i['Scale Y'])], [0, num(i.Rotation), 0], [num(i['Translate X']) + at.x, 0, num(i['Translate Y']) + at.y]) } }; } }),
  'artlux/transform-3d@1': code({ update: (_, i) => { const at = i.At as Point, of = (w: string): Three => [num(i[`${w} X`]), num(i[`${w} Y`]), num(i[`${w} Z`])], [x, y, z] = of('Translate'); return { out: { Transform: srt(i['Transform In'], of('Scale'), of('Rotate'), [x + at.x, y, z + at.y]) } }; } }),

  'artlux/scene-file@1': code({ update: ctx => ({ out: { Scene: ctx.set.File || null } }) }),
  // Its other inputs and its events are the affair of the host. A broken text is said here, at every image, or the author would only see pins that are missing.
  [LAYER]: code({
    update: (ctx, i) => {
      const { wrong } = layerPins(ctx.set.Pins);
      return { out: { '3D Scene': i.Scene ? { kind: 'scene', run: ctx.run, node: ctx.node } : null }, ...(wrong && { problem: wrong }) };
    },
  }),

  'artlux/puck@1': code<{ here: boolean; at: Point; angle: number; turns: number } | null>({
    create: () => null,
    update: (ctx, _, m) => {
      const which = ctx.set.Which === '2' ? 2 : ctx.set.Which === '1' ? 1 : ctx.puck ?? 1, p = ctx.pucks.find(x => x.puck === which), here = p !== undefined;
      const now = p ? { here, at: place(p.at), angle: p.angle, turns: p.turned / 360 } : { ...m ?? { at: { x: 0, y: 0 }, angle: 0, turns: 0 }, here };
      // Lifted and put down between two images it was always here: only the table knows. In its own puck UI nobody would hear it: that run ends with the puck.
      const was = m?.here ?? here, moved = was && here && m !== null && ctx.placed.includes(which), fire: Fire = [];
      if (which !== ctx.puck && (was && !here || moved)) fire.push({ pin: 'Lifted' });
      if (!was && here || moved && which !== ctx.puck) fire.push({ pin: 'Placed' });
      return { out: { Here: here, At: now.at, Angle: now.angle, Turns: now.turns }, memory: now, fire };
    },
  }),

  // Oldest finger first. `from`: where and when it came down; null for one that was down before this node lived, or before a restart: it
  // pressed something else. `up`: it came and went between two images, and is there for this one only. Who vanishes without an `up` is no tap.
  'artlux/touches@1': code<{ fingers: { id: number; at: Point; from: (Point & { t: Ms }) | null; up?: true }[]; at: Point } | null>({
    create: () => null,
    update: (ctx, _, m) => {
      const now = new Map(ctx.touches.map(p => [p.id, place(p)])), old = m?.fingers ?? [], stays = old.filter(f => !f.up && now.has(f.id)), known = new Set(stays.map(f => f.id));
      const up = (id: number) => ctx.ups.includes(id) ? { up: true as const } : {};
      const fingers = [...stays.map(f => ({ ...f, at: now.get(f.id)! })), ...[...now].filter(([id]) => !known.has(id)).map(([id, at]) => ({ id, at, from: m && !ctx.resumed ? { ...at, t: ctx.t } : null, ...up(id) }))];
      const fire: Fire = old.filter(f => !known.has(f.id) && (f.up || ctx.ups.includes(f.id)) && f.from && ctx.t - f.from.t <= TAP_MS && away(f.from, f.at) <= TAP_MM).map(f => ({ pin: 'Tapped', data: f.at }));
      const at = fingers[0]?.at ?? m?.at ?? { x: 0, y: 0 };
      return { out: { Count: fingers.length, At: at, Points: fingers.map(f => f.at) }, memory: { fingers, at }, fire };
    },
  }),

  // `seen`: each finger and puck at the last place that counted.
  'artlux/idle@1': code<{ last: Ms; done: boolean; seen: Record<string, Point & { turned: number }> | null }>({
    create: ctx => ({ last: ctx.t - ctx.dt, done: false, seen: null }),
    update: (ctx, _, m) => {
      const length = num(ctx.set.Seconds) * 1000, fire: Fire = [], seen: Record<string, Point & { turned: number }> = {};
      let { last, done } = m, used = false;
      // After a restart the table finds the fingers again, one with a new number: what lay there is not somebody who comes, or goes.
      const look = (key: string, p: Point, turned: number, found = false) => {
        const was = m.seen && Object.hasOwn(m.seen, key) ? m.seen[key]! : null, same = was !== null && away(was, p) <= STILL_MM && Math.abs(turned - was.turned) <= STILL_DEGREES;
        seen[key] = same ? was : { ...place(p), turned };
        if (!same && (was || !found)) used = true;
      };
      for (const p of ctx.pucks) look(`puck ${p.puck}`, p.at, p.turned);
      for (const p of ctx.touches) look(`${p.id}`, p, 0, ctx.resumed);
      if (m.seen && Object.keys(m.seen).some(k => !Object.hasOwn(seen, k) && !ctx.resumed)) used = true;
      if (!m.seen) used = false;   // what lay there before is not somebody who comes
      // Used in the very image in which the time is over: somebody is there, so nothing is said.
      if (!done && last + length <= ctx.t && !(used && last + length === ctx.t)) { fire.push({ pin: 'Goes Idle', t: last + length }); done = true; }
      if (used) { if (done) fire.push({ pin: 'Goes Active' }); last = ctx.t; done = false; }
      return { out: { Active: !done, Since: (ctx.t - last) / 1000 }, memory: { last, done, seen }, fire };
    },
  }),

  [DELAY]: code<number>({ create: () => 0, update: (_, i, m) => ({ out: { Output: m }, memory: num(i.Input) }) }),

  'artlux/timeline@1': code<Clock>({
    live: true,
    create: ctx => clockFrom(ctx, 'Start', num(ctx.set.Length)),
    update: (ctx, i, m) => {
      // A loop has no end (0 for the clock). Switched on after the end, it goes on; switched off, the round it is in was the last.
      const length = num(ctx.set.Length), loop = ctx.set.Loop === true, { fire, ...memory } = clock(ctx, loop && m.start !== null ? { ...m, done: false } : m, 'Start', loop ? 0 : length), { start, done } = memory;
      const past = start === null ? 0 : Math.max(0, ctx.t - start), at = start === null ? 0 : done ? length : loop ? past % length : Math.min(length, past);
      const films = [1, 2].filter(n => i[`Film ${n}`]);
      let picture: Value = null;
      if (start !== null && films.length) {
        const part = length / films.length, k = Math.min(films.length - 1, Math.floor(at / part)), n = films[k]!;
        picture = { kind: 'film', player: `${ctx.run}/${ctx.node}/${n}`, file: i[`Film ${n}`] as string, time: Math.max(0, at - k * part), playing: !done };
      }
      return { out: { Picture: picture, Position: at / 1000 }, memory, fire };
    },
  }),

  'artlux/hour-to-value@1': code({ update: (_, i) => ({ out: { Value: (1 - Math.cos(Math.PI * num(i.Hour) / 12)) / 2 } }) }),
  // What stands on a page is drawn and touched by the app: it reads their inputs in `values`. `live`: a thing moved by the author while the piece runs just moves.
  'artlux/button@1': code({ live: true, update: () => ({ out: {} }) }),
  'artlux/label@1': code({ live: true, update: () => ({ out: {} }) }),
  'artlux/picture@1': code({ live: true, update: () => ({ out: {} }) }),
  'artlux/group@1': code({ live: true, update: () => ({ out: {} }) }),
  'artlux/dial@1': code({ live: true, update: ctx => { const v = ctx.set.Channel ? ctx.channel(ctx.set.Channel as string, ctx.puck) : 0; return { out: { Value: typeof v === 'number' ? v : 0 } }; } }),
  'artlux/puck-page@1': code({ live: true, update: (ctx, i) => ({ out: { 'Puck UI': { kind: 'page', run: ctx.run, page: i.Page as string } } }) }),
  ...WIDGET_CODE,
  'artlux/switch@1': code({ update: (_, i) => { const p = i.In ?? null, right = num(i.Which) >= 0.5; return { out: { Left: right ? null : p, Right: right ? p : null } }; } }),
  'artlux/transform-video@1': code({ update: (_, i) => { const picture = i.Picture as Picture | null ?? null, transform = i.Transform as Transform | null ?? null; return { out: { Picture: picture && transform ? { kind: 'placed', picture, transform } : picture } }; } }),
  'artlux/note@1': code({ live: true, update: () => ({ out: {} }) }),
  // The room reads their inputs; they have nothing to do.
  'artlux/table@1': code({ update: () => ({ out: {} }) }),
  'artlux/screen@1': code({ update: () => ({ out: {} }) }),
  'artlux/led-strip@1': code({ update: () => ({ out: {} }) }),
};

export const registry: Registry = Object.fromEntries(Object.entries(LIBRARY).map(([use, l]) => {
  const c = CODE[use];
  if (!c) throw new Error(`${use} has no code`);
  return [use, { use, name: l.name, category: l.category, about: l.about, tags: l.tags, in: l.in, out: l.out, ...(l.set && { set: l.set }), ...(PINS_BY_SETTINGS[use] && { pins: PINS_BY_SETTINGS[use] }), ...c }];
}));
