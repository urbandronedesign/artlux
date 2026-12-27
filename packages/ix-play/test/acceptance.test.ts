// Acceptance tests of `ix-play`, written from build.md §4, §5, §8 and the contracts: whole visits, as a visitor and an author live them.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import type { Hand, Layer, LogLine, PlayOut, Project, PuckId, Snapshot, TableSettings, Value } from '@artlux/ix-contracts';
import { registry } from '@artlux/ix-graph';
import { changeProject, playFrame, restorePlay, savePlay, startPlay } from '../src/index.ts';
import { breath, heldLamps, lamps, nested, WRITER } from './acceptance-projects.ts';

// ---------------------------------------------------------------- a visitor at the table
const SHAPES: TableSettings = { keepMs: 400, maxFingers: 4, pucks: [{ puck: 1, feet: [{ x: -18.3, y: -6.7 }, { x: 15.7, y: -6.7 }, { x: 2.6, y: 13.41 }], tolerance: 2 }, { puck: 2, feet: [{ x: -25.17, y: -6.37 }, { x: 19.83, y: -6.37 }, { x: 5.33, y: 12.75 }], tolerance: 2 }] };
const OPTIONS = { table: SHAPES, registry: { ...registry, [WRITER.use]: WRITER } };
type Play = ReturnType<typeof startPlay>['play'];
type Spot = { x: number; y: number };
type TimedHand = Hand extends infer H ? H extends Hand ? Omit<H, 't'> : never : never;

/** The three feet of a puck, its front to the top. */
const feet = (puck: PuckId, at: Spot) => SHAPES.pucks[puck - 1]!.feet.map((f, i) => ({ id: puck * 100 + i, x: at.x + f.x, y: at.y + f.y }));
const SPOTS: Record<PuckId, Spot> = { 1: { x: 400, y: 450 }, 2: { x: 1200, y: 450 }, 3: { x: 800, y: 700 } };

class Table {
  play: Play; out: PlayOut; t: number; log: LogLine[] = []; on = new Set<PuckId>();
  project: Project; dt: number; origin: number;
  constructor(project: Project, t = 0, hz = 30) {
    this.project = project; this.t = this.origin = t; this.dt = 1000 / hz;
    const s = startPlay(project, t, OPTIONS);
    this.play = s.play; this.out = s.out; this.log.push(...s.out.log);
  }
  frame(t: number, hands: Hand[] = []): PlayOut {
    const r = playFrame(this.play, { t, touch: [...this.on].flatMap(p => feet(p, SPOTS[p])), hands });
    this.play = r.play; this.out = r.out; this.t = t; this.log.push(...r.out.log);
    return r.out;
  }
  /** Frames on the grid of this frame rate, up to and including `to`. */
  until(to: number, each?: () => void) {
    for (let i = Math.floor((this.t - this.origin) / this.dt + 1e-6) + 1; this.origin + i * this.dt <= to + 1e-6; i++) { this.frame(this.origin + i * this.dt); each?.(); }
  }
  wait(ms: number) { this.until(this.t + ms); }
  /** A hand now; the next image shows it, and one more gives the nodes their orders. */
  hand(...hands: TimedHand[]) { this.frame(this.t + this.dt, hands.map(h => ({ ...h, t: this.t + this.dt }) as Hand)); this.frame(this.t + this.dt); }
  put(...pucks: PuckId[]) { for (const p of pucks) this.on.add(p); this.wait(200); }
  lift(puck: PuckId) { this.on.delete(puck); this.wait(700); }
  get visit() { return savePlay(this.play).visit; }
  run(part: string, puck?: PuckId): number {
    const r = Object.values(this.visit.runs).find(x => x.part === part && (puck === undefined || x.puck === puck));
    assert.ok(r, `no run of ${part}${puck ? ` for puck ${puck}` : ''}`);
    return r.id;
  }
  at(machine: string) { return this.visit.machines[machine]?.at; }
  /** Press a button of the block or puck UI that runs now. */
  press(part: string, node: string, puck?: PuckId) { this.hand({ kind: 'press', run: part === 'root' ? 0 : this.run(part, puck), node, pin: 'Pressed' }); }
  menu(node: string, puck: PuckId = 1) { this.press('puck:menu', node, puck); }
  layers(screen: string): Layer[] { return this.out.room.screens[screen] ?? []; }
  /** What the screen shows, as a visitor would say it: the films, by file. */
  films(screen = 'wall') { return this.layers(screen).filter(l => l.opacity > 0).map(l => (l.picture.kind === 'film' ? l.picture.file : l.picture.kind)); }
  film(screen = 'wall') { const p = this.layers(screen).find(l => l.opacity > 0)?.picture; assert.ok(p?.kind === 'film', `no film on ${screen}`); return p; }
  strip() { return this.out.room.strips.strip ?? []; }
  /** The pages shown around the pucks, one per puck here, in their order. */
  pages(): string[] {
    const v = this.out.values['0/table']?.['Puck UI'];
    return (Array.isArray(v) ? v : []).map(p => (p && typeof p === 'object' && 'kind' in p && p.kind === 'page' ? p.page : String(p)));
  }
  enters() { return this.log.filter(l => l.kind === 'enter').map(l => `${l.t.toFixed(3)} ${l.machine} ${l.text}`); }
}
const near = (a: number, b: number, e: number, what = '') => assert.ok(Math.abs(a - b) <= e, `${what} ${a} is not within ${e} of ${b}`);
/** The room without the run numbers, which never start again. */
const seen = (t: Table) => ({ pages: t.pages(), strip: t.strip(), screens: Object.fromEntries(Object.entries(t.out.room.screens).map(([k, ls]) => [k, ls.map(l => [l.picture.kind, 'file' in l.picture ? l.picture.file : '', 'time' in l.picture ? Math.round(l.picture.time * 1000) : 0, l.opacity])])) });
const states = (t: Table) => Object.entries(t.visit.machines).map(([k, m]) => `${k.replace(/^\d+\//, (r: string) => (t.visit.runs[r.slice(0, -1)]?.part ?? r) + '/')}=${m.at}`).sort();

/** Rest, a puck, *Start*: the film of the day is on. Returns when the film started. */
function toDay(t: Table) { t.put(1); t.menu('start'); return t.t - t.dt; }
function toQuiz(t: Table) { const s = toDay(t); t.until(s + 10200); assert.equal(t.at('0/logic'), 'quiz'); }
function quizRight(t: Table) { t.press('block:quiz', 'square'); t.wait(4300); assert.equal(t.at('0/logic'), 'rest'); }

// ---------------------------------------------------------------- the whole piece
describe('a whole visit of the autumn table', () => {
  test('rest, day, quiz, rest: what the room shows', () => {
    const t = new Table(autumn());
    assert.equal(t.at('0/logic'), 'rest'); assert.deepEqual(t.films(), []); assert.equal(t.strip().length, 360); assert.deepEqual(t.pages(), []);
    const wave = new Set<number>(); t.until(2000, () => wave.add(t.strip()[0]!));
    assert.ok(wave.size > 12 && Math.max(...wave) - Math.min(...wave) > 150, 'the water breathes on the strip');
    t.put(1); assert.deepEqual(t.pages(), ['Menu']); assert.equal(t.out.pucks.length, 1); near(t.out.pucks[0]!.at.x, 400, 3, 'puck x');
    t.menu('start'); const s = t.t - t.dt;
    assert.equal(t.at('0/logic'), 'day'); assert.deepEqual(t.films(), ['assets/dunes.mp4']); near(t.film().time, 0, 100);
    assert.deepEqual(t.films('side'), []);
    for (const b of t.strip()) near(b, 255 * (1 - Math.cos(Math.PI * 10.9 / 12)) / 2, 1, 'the light of 10.9 h');
    t.until(s + 3000); near(t.film().time, t.t - s, 100, 'film time'); assert.equal(t.film().playing, true);
    const first = t.film().player;
    t.until(s + 7000); assert.deepEqual(t.films(), ['assets/sea.mp4']); near(t.film().time, t.t - s - 5000, 100, 'second film'); assert.notEqual(t.film().player, first);
    t.until(s + 9900); assert.equal(t.at('0/logic'), 'day');
    t.until(s + 10100); assert.equal(t.at('0/logic'), 'quiz'); assert.deepEqual(t.films(), []);
    const q = t.run('block:quiz'); assert.equal(t.at(`${q}/au`), 'ask');
    t.press('block:quiz', 'square');
    assert.equal(t.at(`${q}/au`), 'ok'); assert.equal(t.visit.channels.score, 1); assert.equal(t.at(`${q}/au/ok`), 'p1');
    t.wait(2000); assert.equal(t.at(`${q}/au/ok`), 'p2');
    t.wait(2000); assert.equal(t.at('0/logic'), 'rest'); assert.equal(t.visit.channels.score, 1);
    assert.equal(Object.values(t.visit.runs).filter(r => r.part === 'block:quiz').length, 0, 'the quiz is over');
    t.wait(100); assert.notDeepEqual(t.strip(), new Array(360).fill(t.strip()[0] === 0 ? 1 : 0));
    assert.deepEqual(t.pages(), ['Menu']); assert.deepEqual(t.out.problems, []);
  });

  test('the same block with other films: evening, then day again; the screen switch', () => {
    const t = new Table(autumn()); t.put(1);
    t.menu('light'); assert.deepEqual(t.pages(), ['Light']);
    t.hand({ kind: 'turn', channel: 'hour', value: 18, puck: 1 }); assert.equal(t.visit.channels.hour, 18);
    t.menu('back'); t.menu('start'); const s = t.t - t.dt;
    assert.equal(t.at('0/logic'), 'eve'); assert.deepEqual(t.films(), ['assets/forest.mp4']);
    for (const b of t.strip()) near(b, 127.5, 2, 'the light of 18 h');
    t.hand({ kind: 'set', channel: 'screen', value: 1 }); assert.deepEqual(t.films(), []); assert.deepEqual(t.films('side'), ['assets/forest.mp4']);
    t.until(s + 7000); assert.deepEqual(t.films('side'), ['assets/sea.mp4']); near(t.film('side').time, t.t - s - 5000, 100);
    t.until(s + 10200); assert.equal(t.at('0/logic'), 'quiz'); quizRight(t);
    t.hand({ kind: 'set', channel: 'hour', value: 12 }); t.menu('start');
    assert.equal(t.at('0/logic'), 'day'); assert.deepEqual(t.films('side'), ['assets/dunes.mp4']); near(t.film('side').time, 0, 100);
    for (const b of t.strip()) near(b, 255, 1, 'noon');
  });

  test('the quiz wrong, then right; a score the hands cannot write', () => {
    const t = new Table(autumn()); toQuiz(t); const q = t.run('block:quiz');
    t.press('block:quiz', 'circle'); assert.equal(t.at(`${q}/au`), 'again'); assert.equal(t.visit.channels.score, 0);
    const s = t.t - t.dt;
    t.press('block:quiz', 'square'); assert.equal(t.at(`${q}/au`), 'again', 'a word is never remembered');
    t.until(s + 2900); assert.equal(t.at(`${q}/au`), 'again');
    t.until(s + 3100); assert.equal(t.at(`${q}/au`), 'ask');
    t.press('block:quiz', 'square'); assert.equal(t.at(`${q}/au`), 'ok');
    t.press('block:quiz', 'circle'); assert.equal(t.at(`${q}/au`), 'ok'); assert.equal(t.visit.channels.score, 1);
    const from = t.log.length;
    t.hand({ kind: 'turn', channel: 'score', value: 50 }); assert.equal(t.visit.channels.score, 1);
    assert.ok(t.log.slice(from).some(l => l.kind === 'refused'), 'refused is said');
    t.wait(4200); assert.equal(t.at('0/logic'), 'rest');
  });
});

test('the canvas is told which events came out, in the frame they came out', () => {
  const t = new Table(autumn()); t.put(1); const run = t.run('puck:menu', 1), at = t.t + t.dt;
  assert.deepEqual(t.frame(at, [{ t: at, kind: 'press', run, node: 'start', pin: 'Pressed' }]).fired, [{ t: at, run, node: 'start', pin: 'Pressed' }]);
  assert.deepEqual(t.frame(at + t.dt).fired, []);
});

describe('a channel locked for the logic', () => {
  // build.md §4: "a node or a hand is refused"; `set` is the author on the canvas (contracts/play.ts).
  test('refuses a visitor, not the author who tries a value', () => {
    const t = new Table(autumn()); t.hand({ kind: 'turn', channel: 'score', value: 50 });
    assert.equal(t.visit.channels.score, 0);
    t.hand({ kind: 'set', channel: 'score', value: 50 });
    assert.equal(t.visit.channels.score, 50);
  });
});

describe('pucks', () => {
  test('lifted in the middle of its page and put back: the menu again', () => {
    const t = new Table(autumn()); t.put(1); const run = t.run('puck:menu', 1);
    t.menu('light'); assert.deepEqual(t.pages(), ['Light']);
    t.lift(1); assert.deepEqual(t.pages(), []); assert.equal(t.out.pucks.length, 0); assert.equal(Object.values(t.visit.runs).filter(r => r.puck === 1).length, 0);
    t.put(1); assert.deepEqual(t.pages(), ['Menu']); assert.ok(t.run('puck:menu', 1) > run, 'a new run');
    const from = t.log.length;
    t.hand({ kind: 'press', run, node: 'light', pin: 'Pressed' }); assert.deepEqual(t.pages(), ['Menu'], 'a late tap on the old page does nothing');
    assert.ok(t.log.length > from, 'and is logged');
  });

  test('a lift shorter than the hold changes nothing', () => {
    const t = new Table(autumn()); t.put(1); t.menu('light'); const run = t.run('puck:menu', 1);
    t.on.delete(1); t.wait(150); t.on.add(1); t.wait(300);
    assert.equal(t.run('puck:menu', 1), run); assert.deepEqual(t.pages(), ['Light']);
  });

  test('its own channels are cleared when it is lifted', () => {
    const t = new Table(lamps()); t.put(1);
    const grey = (v: number) => { for (const b of t.strip()) near(b, 255 * v, 1, 'strip'); };
    grey(0.2); t.press('puck:lamp', 'warm', 1); assert.equal(t.visit.pucks[1]?.channels.tint, 0.8); assert.deepEqual(t.pages(), ['Warm']); grey(0.8);
    t.hand({ kind: 'turn', channel: 'tint', value: 0.4, puck: 1 }); grey(0.4);
    t.lift(1); assert.deepEqual(t.pages(), []);
    t.put(1); assert.deepEqual(t.pages(), ['Home']); grey(0.2);
  });

  test('two pucks at once never hear each other', () => {
    const t = new Table(lamps()); t.put(1); t.put(2);
    assert.equal(t.out.pucks.length, 2); assert.deepEqual(t.pages(), ['Home', 'Home']);
    t.press('puck:lamp', 'warm', 2);
    assert.deepEqual(t.pages(), ['Home', 'Warm']);
    near(t.strip()[0]!, 51, 1); near(t.strip()[9]!, 204, 1);
    t.hand({ kind: 'turn', channel: 'tint', value: 1, puck: 1 }); near(t.strip()[0]!, 255, 1); near(t.strip()[9]!, 204, 1);
    t.lift(1); assert.deepEqual(t.pages(), ['Warm']); for (const b of t.strip()) near(b, 204, 1);
    t.put(1); assert.deepEqual(t.pages(), ['Home', 'Warm']);
  });

  test('two pucks of the autumn table: each its page, both reach the project', () => {
    const t = new Table(autumn()); t.put(1, 2);
    t.menu('light', 2); assert.deepEqual(t.pages(), ['Menu', 'Light']);
    t.menu('start', 1); assert.equal(t.at('0/logic'), 'day'); assert.deepEqual(t.pages(), ['Menu', 'Light']);
    t.wait(20100); assert.deepEqual(t.pages(), ['Menu', 'Menu'], 'the page goes back by itself after 20 s');
  });
});

describe('one visitor after the other', () => {
  test('nothing is inherited', () => {
    const a = new Table(autumn()); a.put(1); a.menu('light');
    a.hand({ kind: 'turn', channel: 'hour', value: 19, puck: 1 }); a.hand({ kind: 'set', channel: 'screen', value: 1 }, { kind: 'set', channel: 'speed', value: 3 });
    a.menu('back'); a.menu('start'); a.wait(10200); quizRight(a); a.menu('start'); a.wait(2000); a.menu('light'); a.lift(1);
    const T = 30000, before = a.visit;
    a.until(T - a.dt); a.frame(T, [{ t: T, kind: 'newVisit' }]); a.origin = T;
    const b = new Table(autumn(), T);
    assert.ok(a.visit.nextRun > before.nextRun, 'run numbers go on');
    const script = (t: Table) => {
      const rows: unknown[] = [];
      t.until(T + 500); t.put(1); rows.push(seen(t), states(t), t.visit.channels);
      t.menu('start'); rows.push(seen(t), states(t));
      t.wait(6000); rows.push(seen(t));
      t.wait(4300); rows.push(states(t), t.visit.channels);
      return rows;
    };
    assert.deepEqual(script(a), script(b));
  });

  test('a new visit with a puck left on the table: menu, a new run, its channels cleared', () => {
    const t = new Table(lamps()); t.put(1); t.press('puck:lamp', 'warm', 1); const run = t.run('puck:lamp', 1);
    t.hand({ kind: 'newVisit' }); t.wait(100);
    assert.ok(t.run('puck:lamp', 1) > run); assert.deepEqual(t.pages(), ['Home']); for (const b of t.strip()) near(b, 51, 1);
    t.press('puck:lamp', 'warm', 1); assert.deepEqual(t.pages(), ['Warm'], 'it works for the next visitor');
  });
});

// ---------------------------------------------------------------- crash and restore
describe('a crash, then restore', () => {
  const script: [number, (t: Table) => void][] = [
    [100, t => t.on.add(1)], [700, t => t.menu('light')], [1500, t => t.menu('back')], [2000, t => t.menu('start')], [13000, t => t.press('block:quiz', 'circle')],
    [17000, t => t.press('block:quiz', 'square')], [22500, t => t.menu('start')],
  ];
  const live = (crashAt: number | null) => {
    let t = new Table(autumn()), next = 0;
    const rows: string[] = [];
    for (let i = 1; i * t.dt <= 25000; i++) {
      const now = i * t.dt;
      if (next < script.length && now >= script[next]![0]) script[next++]![1](t);
      if (t.t < now - 1e-6) t.frame(now);
      rows.push(JSON.stringify([Math.round(t.t), seen(t), states(t), t.visit.channels]));
      if (crashAt !== null && t.t >= crashAt) {
        const save = JSON.parse(JSON.stringify(savePlay(t.play))) as Snapshot, log = t.log.length;
        const r = restorePlay(autumn(), save, OPTIONS);
        assert.ok(r.ok, `restore at ${crashAt}: ${r.ok ? '' : r.reason}`);
        t.play = r.play; crashAt = null; t.log.length = log;
      }
    }
    return { rows, enters: t.enters() };
  };
  const whole = live(null);
  for (const [at, when] of [[720, 'on a page'], [2000, 'as Start is pressed'], [6500, 'mid film'], [11990, 'at the end of the film'], [14000, 'waiting after a wrong answer'], [19000, 'between two pages of the quiz'], [21000, 'just before rest']] as const) {
    test(`crash ${when} (${at} ms): the same goes on`, () => {
      const again = live(at);
      assert.deepEqual(again.enters, whole.enters);
      const i = again.rows.findIndex((r, k) => r !== whole.rows[k]);
      assert.equal(i < 0 ? '' : again.rows[i], i < 0 ? '' : whole.rows[i], `differs first at row ${i}`);
    });
  }
  test('a puck channel and a Damper half way come back as they were', () => {
    const back = (t: Table) => { const r = restorePlay(t.project, JSON.parse(JSON.stringify(savePlay(t.play))), OPTIONS); assert.ok(r.ok); t.play = r.play; };
    const run = (project: () => Project, begin: (t: Table) => void, crash: boolean) => {
      const t = new Table(project()), rows: unknown[] = [];
      begin(t); if (crash) back(t);
      t.until(t.t + 2000, () => rows.push([t.strip(), t.pages(), t.visit.channels, t.visit.pucks]));
      return rows;
    };
    for (const [project, begin] of [
      [lamps, (t: Table) => { t.put(1); t.press('puck:lamp', 'warm', 1); }],
      [breath, (t: Table) => { t.hand({ kind: 'set', channel: 'level', value: 1 }); t.wait(150); }],
    ] as const) assert.deepEqual(run(project, begin, true), run(project, begin, false));
  });
  test('saved in the very image of a tap: the order that waits is not lost', () => {
    const t = new Table(autumn()); t.put(1); const run = t.run('puck:menu', 1), at = t.t + t.dt;
    t.frame(at, [{ t: at, kind: 'press', run, node: 'start', pin: 'Pressed' }]);
    const r = restorePlay(t.project, JSON.parse(JSON.stringify(savePlay(t.play))), OPTIONS); assert.ok(r.ok);
    t.play = r.play; t.wait(100);
    assert.deepEqual(t.films(), ['assets/dunes.mp4']); near(t.film().time, t.t - at, 100);
  });
  test('the file of a newer format is refused, with a reason', () => {
    const t = new Table(autumn()); t.wait(100);
    const r = restorePlay(autumn(), { ...savePlay(t.play), format: 99 }, OPTIONS);
    assert.equal(r.ok, false); assert.ok(!r.ok && r.reason.length > 0);
  });
  test('a puck taken away while the app was down is not shown, and can come back', () => {
    const t = new Table(autumn()); t.put(1); t.menu('light');
    const r = restorePlay(autumn(), JSON.parse(JSON.stringify(savePlay(t.play))), OPTIONS); assert.ok(r.ok);
    t.play = r.play; t.on.delete(1); t.wait(1000);
    assert.equal(t.out.pucks.length, 0); assert.deepEqual(t.pages(), []);
    t.put(1); assert.equal(t.out.pucks.length, 1); assert.deepEqual(t.pages(), ['Menu'], 'the next visitor finds the menu');
  });
});

// ---------------------------------------------------------------- the author, while it plays
describe('an author edits while it plays', () => {
  const change = (t: Table, edit: (p: Project) => void) => { const p = structuredClone(t.project); edit(p); t.project = p; t.play = changeProject(t.play, p); t.wait(70); };
  const undoTo = (t: Table, p: Project) => { t.project = p; t.play = changeProject(t.play, p); t.wait(70); };
  const filming = () => { const t = new Table(autumn()), s = toDay(t); t.until(s + 2000); return { t, s }; };

  test('a film node deleted during the film, then undone: the film is where it would be', () => {
    const { t, s } = filming(), original = t.project;
    change(t, p => { delete p.root.nodes.dunes; p.root.wires = p.root.wires.filter(w => w.from[0] !== 'dunes'); });
    assert.deepEqual(t.films(), ['assets/sea.mp4'], 'one film alone has the whole length');
    undoTo(t, original); assert.deepEqual(t.films(), ['assets/dunes.mp4']); near(t.film().time, t.t - s, 100);
  });

  test('the Timeline deleted and brought back by undo: it continues', () => {
    const { t, s } = filming(), original = t.project;
    change(t, p => { const g = p.blocks.stones!.graph; delete g.nodes.tl; g.wires = g.wires.filter(w => w.from[0] !== 'tl' && w.to[0] !== 'tl'); });
    assert.deepEqual(t.films(), []);
    t.wait(1000); undoTo(t, original);
    assert.deepEqual(t.films(), ['assets/dunes.mp4']); near(t.film().time, t.t - s, 100);
    t.until(s + 10200); assert.equal(t.at('0/logic'), 'quiz');
  });

  test('a longer film: it goes on, and ends at the new length', () => {
    const { t, s } = filming();
    change(t, p => { p.blocks.stones!.graph.nodes.tl!.set = { Length: 20000 }; });
    near(t.film().time, t.t - s, 100, 'not restarted');
    t.until(s + 19800); assert.equal(t.at('0/logic'), 'day');
    t.until(s + 20200); assert.equal(t.at('0/logic'), 'quiz');
  });

  test('another block in the active state: the old one stops, the new one starts', () => {
    const { t } = filming(), old = t.run('block:stones');
    change(t, p => { p.root.nodes.logic!.machine!.states.day!.play = 'eve'; });
    assert.deepEqual(t.films(), ['assets/forest.mp4']); near(t.film().time, 0, 150); assert.ok(t.run('block:stones') > old);
  });

  test('the active state deleted: the first state, and it is logged', () => {
    const { t } = filming(), from = t.log.length;
    change(t, p => { const m = p.root.nodes.logic!.machine!; delete m.states.day; m.arrows = m.arrows.filter(a => a.from !== 'day' && a.to !== 'day'); });
    assert.equal(t.at('0/logic'), 'rest'); assert.deepEqual(t.films(), []); assert.ok(t.log.slice(from).some(l => l.kind === 'edited'));
  });

  test('a new time arrow counts from the edit', () => {
    const { t } = filming();
    change(t, p => { p.root.nodes.logic!.machine!.arrows.push({ id: 'z', from: 'day', to: 'rest', when: { after: 1000 } }); });
    t.wait(800); assert.equal(t.at('0/logic'), 'day');
    t.wait(400); assert.equal(t.at('0/logic'), 'rest');
  });

  test('a channel added while it plays has its first value', () => {
    const t = new Table(autumn()); t.wait(100);
    change(t, p => { p.channels.extra = { name: 'x/extra', kind: 'number', start: 3, of: 'table', write: 'all' }; });
    t.hand({ kind: 'set', channel: 'extra', value: 4 }); assert.equal(t.visit.channels.extra, 4);
  });
});

// ---------------------------------------------------------------- hands, nodes, time
describe('a hand and a node on the same channel', () => {
  test('the hand wins in its frame, the node in the next', () => {
    const t = new Table(breath()); t.wait(100);
    t.frame(t.t + t.dt, [{ t: t.t + t.dt, kind: 'set', channel: 'smooth', value: 0.9 }]);
    assert.equal(t.visit.channels.smooth, 0.9); assert.equal(t.at('0/au'), 'bright');
    t.frame(t.t + t.dt); assert.equal(t.visit.channels.smooth, 0); assert.equal(t.at('0/au'), 'dim');
  });
  test('a held dial is written in every frame and stays', () => {
    const t = new Table(breath());
    for (let i = 0; i < 20; i++) { const at = t.t + t.dt; t.frame(at, [{ t: at, kind: 'turn', channel: 'smooth', value: 0.9 }]); assert.equal(t.visit.channels.smooth, 0.9); }
    assert.equal(t.visit.channels.lit, 1);
  });
  test('a new visit: what the old nodes still gave is thrown away, and the Damper starts afresh', () => {
    const t = new Table(breath()); t.hand({ kind: 'set', channel: 'level', value: 1 }); t.wait(3000); assert.ok(t.visit.channels.smooth as number > 0.95);
    t.frame(t.t + t.dt, [{ t: t.t + t.dt, kind: 'newVisit' }]);
    assert.equal(t.visit.channels.smooth, 0); assert.equal(t.at('0/au'), 'dim'); assert.equal(t.visit.channels.lit, 0);
    t.wait(100); assert.deepEqual(t.strip(), new Array(12).fill(0));
  });
});

describe('two taps in one image', () => {
  test('are heard in the order they came, not in the order of their names', () => {
    const t = new Table(autumn()); toQuiz(t); const q = t.run('block:quiz'), at = t.t + 100;
    t.frame(at, [{ t: at - 10, kind: 'press', run: q, node: 'circle', pin: 'Pressed' }, { t: at - 50, kind: 'press', run: q, node: 'square', pin: 'Pressed' }]);
    assert.equal(t.at(`${q}/au`), 'ok');
  });
  test('a tap, then a dial: the tap is decided with the value of before', () => {
    const t = new Table(autumn()); t.put(1); const run = t.run('puck:menu', 1), at = t.t + 100;
    t.frame(at, [{ t: at - 10, kind: 'turn', channel: 'hour', value: 19, puck: 1 }, { t: at - 50, kind: 'press', run, node: 'start', pin: 'Pressed' }]);
    assert.equal(t.at('0/logic'), 'day'); assert.equal(t.visit.channels.hour, 19);
  });
  test('a hand on the channel of one puck does not hold back the node of the other', () => {
    const t = new Table(heldLamps()); t.put(1, 2);
    t.frame(t.t + t.dt, [{ t: t.t + t.dt, kind: 'turn', channel: 'tint', value: 0.3, puck: 2 }]);
    const at = t.t + t.dt; t.frame(at, [{ t: at, kind: 'turn', channel: 'tint', value: 0.1, puck: 1 }]);
    assert.equal(t.visit.pucks[1]?.channels.tint, 0.1); assert.equal(t.visit.pucks[2]?.channels.tint, 0.6);
    t.wait(100); assert.equal(t.visit.pucks[1]?.channels.tint, 0.6);
  });
});

describe('a Damper into a value arrow and a strip', () => {
  test('the strip follows softly, the arrow leaves when the value becomes true', () => {
    const t = new Table(breath(), 0, 60); t.wait(200);
    t.hand({ kind: 'set', channel: 'level', value: 1 }); const s = t.t - t.dt;
    let entered = 0, last = 0; t.until(s + 2000, () => { assert.ok(t.strip()[0]! >= last); last = t.strip()[0]!; if (!entered && t.at('0/au') === 'bright') entered = t.t - s; });
    near(entered, 301, 60, 'half way');
    near(t.visit.channels.smooth as number, 0.99, 0.005, '90 % after each second'); near(t.strip()[0]!, 252, 2);
    t.hand({ kind: 'set', channel: 'level', value: 0 }); t.wait(2000);
    assert.equal(t.at('0/au'), 'dim'); assert.equal(t.visit.channels.lit, 1);
  });
});

describe('blocks inside blocks', () => {
  test('each level finishes at its time, and the project once', () => {
    const t = new Table(nested()); t.wait(100);
    t.press('root', 'go'); const s = t.t - t.dt;
    const outer = t.run('block:outer'), one = t.run('block:inner');
    assert.equal(t.at(`${outer}/au`), 'a'); assert.equal(t.at(`${one}/au`), 'work'); assert.equal(t.at(`${one}/au/work`), 'x');
    t.until(s + 400); assert.equal(t.at(`${outer}/au`), 'a');
    t.until(s + 600); assert.equal(t.at(`${outer}/au`), 'b'); assert.ok(t.run('block:inner') > one, 'a second run of the same block');
    assert.equal(t.at(`${one}/au`), undefined, 'the first is gone');
    t.until(s + 1100); assert.equal(t.at('0/au'), 'after'); assert.equal(t.visit.channels.count, 1);
    assert.equal(Object.keys(t.visit.runs).length, 1); assert.deepEqual(Object.keys(t.visit.machines), ['0/au']);
    t.wait(300); assert.equal(t.at('0/au'), 'idle'); t.press('root', 'go'); t.wait(1100); assert.equal(t.visit.channels.count, 2);
    assert.deepEqual(t.out.problems, []);
  });
});

describe('the PC sleeps three hours', () => {
  const sleep = (t: Table) => { const to = t.t + 3 * 3600_000; t.origin = to; t.frame(to); t.frame(to + t.dt); t.frame(to + 2 * t.dt); };
  test('during the film: the quiz waits, the page is back on the menu, and it goes on', () => {
    const t = new Table(autumn()); toDay(t); t.menu('light'); const from = t.log.length;
    sleep(t);
    assert.equal(t.at('0/logic'), 'quiz'); assert.deepEqual(t.films(), []); assert.deepEqual(t.pages(), ['Menu']);
    assert.ok(t.log.length - from < 100, `${t.log.length - from} lines`);
    quizRight(t);
  });
  test('between timers only: all are played at their own time', () => {
    const t = new Table(nested()); t.wait(100); t.press('root', 'go'); t.wait(100); sleep(t);
    t.wait(1000); assert.equal(t.at('0/au'), 'idle'); assert.equal(t.visit.channels.count, 1);
  });
});

describe('a tap in the last image', () => {
  test('of the quiz pages: the timer goes first, the tap is heard by the new state', () => {
    const t = new Table(autumn()); toQuiz(t); const s = t.t + t.dt; t.press('block:quiz', 'square');
    t.until(s + 3980); assert.equal(t.at('0/logic'), 'quiz'); const run = t.run('puck:menu', 1);
    t.frame(s + 4040, [{ t: s + 4020, kind: 'press', run, node: 'start', pin: 'Pressed' }]);
    assert.equal(t.at('0/logic'), 'day');
  });
  test('a tap just before the end is lost, and nothing is remembered', () => {
    const t = new Table(autumn()); toQuiz(t); const s = t.t + t.dt; t.press('block:quiz', 'square');
    t.until(s + 3980); const run = t.run('puck:menu', 1);
    t.frame(s + 4040, [{ t: s + 3990, kind: 'press', run, node: 'start', pin: 'Pressed' }]); t.wait(200);
    assert.equal(t.at('0/logic'), 'rest');
  });
  test('of a film: the quiz still comes, unanswered', () => {
    const t = new Table(autumn()), s = toDay(t); t.until(s + 9980); const run = t.run('puck:menu', 1);
    t.frame(s + 10020, [{ t: s + 10010, kind: 'press', run, node: 'start', pin: 'Pressed' }]); t.wait(200);
    assert.equal(t.at('0/logic'), 'quiz'); assert.equal(t.at(`${t.run('block:quiz')}/au`), 'ask'); assert.deepEqual(t.films(), []);
  });
});

// ---------------------------------------------------------------- frame rates, purity
describe('the same at 30, 60 and 144 images per second', () => {
  type Step = [number, TimedHand | { kind: 'put'; puck: PuckId } | { kind: 'press-run'; part: string; node: string }];
  function lived(project: Project, steps: Step[], end: number, hz: number) {
    const t = new Table(project, 0, hz), rows: ReturnType<typeof seen>[] = [];
    let k = 0;
    for (let i = 1; i * t.dt <= end + 1e-6; i++) {
      const now = i * t.dt, hands: Hand[] = [];
      while (k < steps.length && steps[k]![0] <= now + 1e-6) {
        const [at, s] = steps[k++]!;
        if (s.kind === 'put') t.on.add(s.puck);
        else if (s.kind === 'press-run') hands.push({ t: at, kind: 'press', run: s.part === 'root' ? 0 : t.run(s.part), node: s.node, pin: 'Pressed' });
        else hands.push({ ...s, t: at } as Hand);
      }
      t.frame(now, hands);
      if (i % (hz / 2) === 0) rows.push(seen(t));
    }
    return { enters: t.enters(), rows };
  }
  const press = (part: string, node: string) => ({ kind: 'press-run' as const, part, node });
  const same = (project: () => Project, steps: Step[], end: number) => {
    const [a, b, c] = [30, 60, 144].map(hz => lived(project(), steps, end, hz)) as [ReturnType<typeof lived>, ReturnType<typeof lived>, ReturnType<typeof lived>];
    assert.ok(a.enters.length > 3, 'the script does something');
    for (const [o, hz] of [[b, 60], [c, 144]] as const) {
      // A puck counts from the first image after its feet kept their shape for 120 ms. Which image that is depends on the rate, so its
      // UI starts within one image of the slowest; all that the visit does by itself falls on the same thousandth.
      const placed = (l: string) => / \d+\/pages .*: Menu$/.test(l), first = (l: string[]) => l.findIndex(placed), cut = (l: string[]) => l.map((x, i) => i === first(l) ? x.replace(/^\S+/, '') : x);
      assert.deepEqual(cut(o.enters), cut(a.enters), `states at ${hz}`);
      if (first(a.enters) >= 0) near(parseFloat(o.enters[first(o.enters)]!), parseFloat(a.enters[first(a.enters)]!), 1000 / 30, `the puck at ${hz}`);
      assert.equal(o.rows.length, a.rows.length);
      o.rows.forEach((r, i) => {
        r.strip.forEach((v, n) => near(v, a.rows[i]!.strip[n]!, 1, `strip at ${hz}, ${(i + 1) / 2} s`));
        assert.deepEqual({ ...r, strip: 0 }, { ...a.rows[i]!, strip: 0 }, `room at ${hz}, ${(i + 1) / 2} s`);
      });
    }
  };
  test('the autumn table', () => same(autumn, [
    [500, { kind: 'put', puck: 1 }], [1210, press('puck:menu', 'start')], [12345, press('block:quiz', 'circle')], [16007, press('block:quiz', 'square')], [21013, press('puck:menu', 'start')],
  ], 24000));
  test('blocks inside blocks', () => same(nested, [[217, press('root', 'go')], [2003, press('root', 'go')]], 4000));
});

describe('purity', () => {
  const freeze = <T>(o: T): T => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
  test('a frozen document plays, and the same visit twice gives the same', () => {
    const visit = () => {
      const t = new Table(freeze(autumn())); toQuiz(t); quizRight(t);
      return JSON.stringify([savePlay(t.play), t.log, t.out.room, t.out.values]);
    };
    const project = JSON.stringify(autumn());
    assert.equal(visit(), visit()); assert.equal(JSON.stringify(autumn()), project);
  });
  test('looking does not move: the same play and input give the same, twice', () => {
    const t = new Table(autumn()); toDay(t);
    const input = () => ({ t: t.t + t.dt, touch: feet(1, SPOTS[1]), hands: [] as Hand[] });
    assert.deepEqual(playFrame(t.play, input()).out, playFrame(t.play, input()).out);
  });
  test('a log line that repeats in every frame is passed on once', () => {
    const t = new Table(autumn()); t.wait(100); const from = t.log.length;
    for (let i = 0; i < 60; i++) { const at = t.t + t.dt; t.frame(at, [{ t: at, kind: 'turn', channel: 'score', value: 5 }]); }
    assert.equal(t.log.slice(from).filter(l => l.kind === 'refused').length, 1);
  });
  test('a held dial gives at most one line a second, and its last value', () => {
    const t = new Table(autumn()); t.wait(100); const from = t.log.length;
    for (let i = 0; i < 90; i++) { const at = t.t + t.dt; t.frame(at, [{ t: at, kind: 'turn', channel: 'hour', value: i / 10 }]); }
    t.wait(1500);
    const sets = t.log.slice(from).filter(l => l.kind === 'set' && l.channel === 'hour');
    assert.ok(sets.length >= 3 && sets.length <= 5, `${sets.length} lines`);
    assert.match(sets.at(-1)!.text, /8\.9/);
  });
  test('values are a picture of this frame', () => { const t = new Table(autumn()); const v: Value | undefined = t.out.values['0/strip']?.Colour; assert.ok(v !== undefined); });
});
