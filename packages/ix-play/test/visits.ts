// Random visits of the test project: a visitor who puts pucks down, taps, turns, leaves; an author who edits; images that are lost or long.
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import type { Hand, LogLine, Output, PlayIn, PlayOut, Project, PuckId } from '@artlux/ix-contracts';
import { changeProject, playFrame, restorePlay, savePlay, startPlay } from '../src/index.ts';
import type { Play } from '../src/index.ts';
import { TABLE, feet, freeze, json, rng } from './help.ts';
import type { P } from './help.ts';

type Edit = (p: Project) => void;
const EDITS: Edit[] = [() => {}, p => { p.blocks.stones!.graph.nodes.tl!.set = { Length: 3000 }; }, p => { p.root.nodes.dunes!.set = { File: 'assets/other.mp4' }; },
  p => { const m = p.root.nodes.logic!.machine!; delete m.states.eve; m.arrows = m.arrows.filter(a => a.from !== 'eve' && a.to !== 'eve'); },
  p => { const m = p.blocks.quiz!.graph.nodes.au!.machine!; m.arrows = [{ id: 'new', from: 'ask', to: 'ok', when: { after: 700 } }, ...m.arrows]; delete m.states.ok!.inside; },
  p => { delete p.pucks.menu!.graph.nodes.hour; p.pucks.menu!.graph.nodes.extra = { use: 'artlux/damper@1', at: [0, 0], in: { Input: { channel: 'hour' } } }; },
  p => { p.root.nodes.logic!.machine!.states.rest!.play = 'day'; }, p => { delete p.root.nodes.puck; p.root.wires = p.root.wires.filter(w => w.from[0] !== 'puck'); }];
const PROJECTS = EDITS.map(e => { const p = autumn(); e(p); return freeze(p); });

/** What happens before an image: an edit, then the image itself. */
export interface Moment { edit?: Project; in: PlayIn }
interface Seat { on: boolean; x: number; y: number; angle: number; id: number; blind: number }
export interface Film { moments: Moment[]; plays: Play[]; outs: PlayOut[]; /** Images after which the table has nothing pending, and sees its pucks in the next one too: a new table is then no difference. */ calm: number[] }

const BUTTONS: Record<string, string[]> = { 'puck:menu': ['start', 'light', 'back'], 'block:quiz': ['square', 'circle'] };
/** `even`: images only at this distance, and edits just after an image, none that makes a film shorter
 * (it then ends at the next image): so the rate may be changed. */
export function film(seed: number, images: number, even?: number): Film {
  const r = rng(seed), chance = (p: number) => r() < p, some = (n: number) => Math.floor(r() * n);
  let { play, out } = startPlay(PROJECTS[0]!, 0, { table: TABLE }), t = 0, ids = 1000, quiet = 0, still = false;
  const seats: Seat[] = [0, 1].map(i => ({ on: false, x: 300 + 700 * i, y: 400, angle: some(360), id: 0, blind: 0 })), fingers: P[] = [], f: Film = { moments: [], plays: [play], outs: [out], calm: [] };
  for (let i = 0; i < images; i++) {
    const x = r(), dt = even ?? (x < 0.9 ? 1000 / 60 : x < 0.97 ? 1000 / 60 * (2 + some(6)) : x < 0.995 ? 500 + some(2500) : 8000 + some(20000)), from = t; t = even ? (i + 1) * even : t + dt;
    let stir = false;
    for (const s of seats) {
      if (chance(s.on ? 0.004 : 0.04)) { s.on = !s.on; s.id = ids + 1; ids += 3; stir = true; }
      if (s.on && chance(0.01)) s.blind = 1 + some(20);      // the glass loses it for a moment
      if (s.blind) { s.blind--; stir = true; }
      if (s.on && chance(0.1)) { s.x += 4 * (r() - 0.5); s.angle += 10 * (r() - 0.5); }
    }
    if (fingers.length < 3 && chance(0.05)) fingers.push({ id: ++ids, x: 1300 + 90 * fingers.length, y: 100 + some(500) }); else if (chance(0.05)) fingers.shift();
    const hands: Hand[] = [], when = () => even ? from + r() * dt : chance(0.9) ? from + r() * dt : chance(0.5) ? from - 50 * r() : t + 50 * r(), runs = Object.values(play.visit.runs);
    if (chance(0.12)) { const run = runs[some(runs.length)]!, b = BUTTONS[run.part]; if (b) hands.push({ t: when(), kind: 'press', run: chance(0.95) ? run.id : some(play.visit.nextRun), node: b[some(b.length)]!, pin: 'Pressed' }); }
    for (let n = chance(0.05) ? 1 + some(4) : 0; n; n--) hands.push({ t: when(), kind: 'turn', channel: 'hour', value: Math.round(r() * 480) / 20, puck: 1 });
    if (!even && chance(0.05)) hands.push({ t: when(), kind: chance(0.5) ? 'set' : 'turn', channel: ['screen', 'score', 'speed', 'gone'][some(4)]!, value: chance(0.05) ? NaN : some(5) });
    if (chance(0.004)) hands.push({ t: when(), kind: 'newVisit' });
    if (chance(0.004)) hands.push({ t: when(), kind: 'go', machine: '0/logic', state: ['rest', 'day', 'eve', 'quiz'][some(4)]! });
    const touch = [...fingers.map(p => ({ ...p })), ...seats.flatMap((s, n) => s.on && !s.blind ? feet((n + 1) as PuckId, s.x, s.y, s.angle, s.id) : [])];
    const m: Moment = freeze({ ...(chance(0.006) && { edit: PROJECTS[even ? 2 + some(PROJECTS.length - 2) : some(PROJECTS.length)]! }), in: { t, touch, hands } });
    f.moments.push(m);
    ({ play, out } = image(play, m, !!even)); f.plays.push(play); f.outs.push(out);
    quiet = stir ? 0 : quiet + dt;
    if (still && !stir) f.calm.push(i - 1);
    still = quiet > 1200 && !out.pucks.some(p => p.state === 'lost');
  }
  return f;
}
export function image(play: Play, m: Moment, after = false) {
  if (m.edit && !after) play = changeProject(play, m.edit);
  const r = playFrame(play, m.in);
  return m.edit && after ? { ...r, play: changeProject(r.play, m.edit) } : r;
}

/** No matter what happened, a visit holds together, can be saved, and does not grow (8 = `set` and `clamped` for each of the 4 channels). */
function sound(p: Play, o: PlayOut): void {
  const { visit: v, project } = p;
  assert.ok(v.now <= p.t && p.t >= p.frame.t);
  for (const r of Object.values(v.runs)) { assert.ok(r.id < v.nextRun); if (r.parent !== null) assert.ok(v.runs[r.parent], `run ${r.id} has no living parent`); if (r.by) assert.ok(v.machines[r.by]); }
  for (const k of Object.keys(v.machines)) assert.ok(v.runs[k.split('/')[0]!], `${k} without a run`);
  assert.ok(Object.keys(v.runs).length <= 5 && Object.keys(p.frame.memory).length <= 10 && Object.keys(p.frame.last).length <= 60 && p.orders.length <= 60 && p.said.lines.size <= 200 && p.said.values.size <= 8, 'it grows');
  for (const [id, out] of Object.entries(project.room.outputs) as [string, Output][]) if (out.kind === 'strip') { const b = o.room.strips[id]!; assert.equal(b.length, 3 * out.count); assert.ok(b.every(x => Number.isInteger(x) && x >= 0 && x <= 255)); } else if (out.kind === 'screen') assert.ok(o.room.screens[id]!.length <= 1);
}
const strict = (o: PlayOut) => ({ ...o, pucks: o.pucks.map(p => p.puck), touches: [],      // the table starts afresh: `turned` and the fingers begin again
  log: o.log.filter(l => l.kind === 'enter' || l.kind === 'leave') });      // and a trouble that goes on is said once more

export function check(from: number, to: number, images: number): Record<string, number> {
  const seen: Record<string, number> = {};
  for (let seed = from; seed < to; seed++) try {
    const f = film(seed, images);
    f.plays.forEach((p, i) => { sound(p, f.outs[i]!); for (const l of f.outs[i]!.log) seen[l.kind] = (seen[l.kind] ?? 0) + 1; });
    assert.deepEqual(json(savePlay(f.plays.at(-1)!)), savePlay(f.plays.at(-1)!), 'plain JSON');
    // The same visit again.
    let { play, out } = startPlay(PROJECTS[0]!, 0, { table: TABLE });
    f.moments.forEach((m, i) => { ({ play, out } = image(play, m)); if (i % 20 === 0) assert.deepEqual(out, f.outs[i + 1], `image ${i}`); });
    assert.deepEqual(savePlay(play), savePlay(f.plays.at(-1)!)); assert.deepEqual(play.table, f.plays.at(-1)!.table);
    // Closed and opened again at a random image: the same future.
    const at = f.calm[Math.floor(rng(seed + 1e6)() * f.calm.length)];
    if (at === undefined) continue;
    const back = restorePlay(f.plays[at + 1]!.project, json(savePlay(f.plays[at + 1]!)), { table: TABLE }); assert.ok(back.ok);
    seen.restored = (seen.restored ?? 0) + 1; play = back.play;
    f.moments.slice(at + 1).forEach((m, i) => { ({ play, out } = image(play, m)); if (i % 10 === 0 || i < 5) assert.deepEqual(strict(out), strict(f.outs[at + 2 + i]!), `image ${i} after the restore at ${at}`); });
    // The new table measures and smooths the pucks afresh: while one moves, it may be a little ahead or behind.
    const [a, b] = [play, f.plays.at(-1)!].map(p => savePlay(p)) as [ReturnType<typeof savePlay>, ReturnType<typeof savePlay>];
    assert.deepEqual({ ...a, pucks: a.pucks!.map(p => p.puck) }, { ...b, pucks: b.pucks!.map(p => p.puck) }, `restored at ${at}`);
    a.pucks!.forEach((p, i) => { const q = b.pucks![i]!; assert.ok(Math.hypot(p.at.x - q.at.x, p.at.y - q.at.y) < 3 && Math.abs(((p.angle - q.angle) % 360 + 540) % 360 - 180) < 3, `another place after the restore at ${at}: ${JSON.stringify([p, q])}`); });
  } catch (e) { if (e instanceof Error) e.message = `seed ${seed}: ${e.message}`; throw e; }
  return seen;
}

/** 30 and 60 images per second: the same states, entered and left at the same moments. */
export function rates(from: number, to: number, images: number): number {
  const states = (l: LogLine[]) => l.filter(x => x.kind === 'enter' || x.kind === 'leave').map(x => `${x.t.toFixed(3)} ${x.kind} ${x.text}`); let count = 0;
  for (let seed = from; seed < to; seed++) try {
    const f = film(seed, images, 1000 / 30); let { play, out } = startPlay(PROJECTS[0]!, 0, { table: TABLE }), touch: P[] = []; const log = [...out.log];
    for (const m of f.moments) {
      const half = m.in.t - 1000 / 60, early = (h: Hand) => h.t <= half;
      ({ play, out } = playFrame(play, { t: half, touch, hands: m.in.hands.filter(early) })); log.push(...out.log);
      ({ play, out } = image(play, { ...m, in: { ...m.in, hands: m.in.hands.filter(h => !early(h)) } }, true)); log.push(...out.log); touch = m.in.touch;
    }
    const a = states(f.outs.flatMap(o => o.log)); assert.deepEqual(states(log), a); count += a.length;
  } catch (e) { if (e instanceof Error) e.message = `seed ${seed}: ${e.message}`; throw e; }
  return count;
}
