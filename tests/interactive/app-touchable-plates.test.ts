// What a finger really finds in every Touchable of the library blocks and of the help: the blocks are played, and the drawing code of the app says what lies under the finger.
// Touchable counts all that it holds. A word, a line or a dot on a card has a number of its own there: Which is then another one, and a finger that comes down on it and leaves beside it taps nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HAND, readCsv, UNITS_PER_MM } from '@artlux/ix-contracts';
import type { Drawn, Project, Value } from '@artlux/ix-contracts';
import { drawn, nothingDrawn } from '@artlux/ix-graph';
import { HELP } from '@artlux/ix-help';
import { twoD } from '../../packages/ix-draw/src/two-d/index.ts';
import { Touch } from '../../packages/ix-draw/src/two-d/layer.ts';
import { touch } from '../../packages/ix-draw/src/two-d/sheet.ts';
import type { Sheet } from '../../packages/ix-draw/src/two-d/sheet.ts';
import { BUILT } from '../../packages/ix-blocks/src/index.ts';
import { Player } from '../../packages/ix-blocks/test/player.ts';
import { alone } from '../../packages/ix-blocks/test/stage.ts';

// Only the width of letters needs a browser: here each is about as wide as in the font of the app.
class Letters { font = ''; textRendering = ''; measureText(s: string) { const px = Number(/([\d.]+)px/.exec(this.font)?.[1] ?? 10); return { width: s.length * px * 0.55, actualBoundingBoxAscent: px * 0.7, actualBoundingBoxDescent: px * 0.2, fontBoundingBoxAscent: px, fontBoundingBoxDescent: px * 0.25 }; } }
Object.assign(globalThis, { OffscreenCanvas: class { getContext() { return new Letters(); } } });

type Any = any;   // eslint-disable-line @typescript-eslint/no-explicit-any
const ofScreen = { width: 1600, height: 1000, image: { width: 1600, height: 1000 } }, SLACK = HAND.slack * UNITS_PER_MM;
/** The 2D sheets of what plays, made by the drawing code itself, image after image. */
class Sheets {
  private readonly made = new Map<string, { m: Any; state: Any; ctx: Any }>(); private state = nothingDrawn(); readonly tapped: string[] = []; readonly touches = new Map<Touch, string>(); private readonly r: Player;
  constructor(r: Player) { this.r = r; }
  image(): Sheet[] {
    const { values } = this.r.now.out, wanted = Object.entries(values).filter(([k]) => k.startsWith('0/')).flatMap(([, v]) => Object.values(v)); this.state = drawn(values, { values: wanted }, this.state, this.r.t).state;
    const all = this.state.all as ReadonlyMap<string, Drawn>, now = new Set<string>(), one = (v: Any): Any => { if (typeof v !== 'object' || v === null || !('node' in v)) return null; const k = `${v.run}/${v.node}`, d = all.get(k), m = d && twoD.makers.find(m => m.use === d.use) as Any; if (!d || !m || d.in.Enabled === false && !m.offToo) return null;
      let x = this.made.get(k); if (!x) { const ctx: Any = { problem() {}, copies() {}, coming: false, hand: UNITS_PER_MM, set: d.set, get: one, all: (v: Any) => [v].flat().map(one).filter(Boolean), picture: () => ofScreen, file: () => null, own: (t: Any) => t, goOn() {}, wait() {}, out() {}, emit: (e: string) => { if (e === 'Tapped') this.tapped.push(k); } }; x = { m, ctx, state: m.make(ctx, d.in) }; this.made.set(k, x); }
      if (!now.has(k)) { now.add(k); x.m.update(x.ctx, x.state, d.in); } const g = x.m.gives(x.state); if (g instanceof Touch) this.touches.set(g, k); return g; };
    return [...all.values()].filter(d => d.use === 'artlux/renderer-2d@1').map(d => one({ run: d.run, node: d.node }) as Sheet).filter(Boolean);
  }
}
/** Every place of every sheet, `by` units apart: which Touchable, and which number in it. Two numbers of one Touchable must lie farther apart than a finger slips in a tap. */
function look(r: Player, by = 5): { parts: Set<string>; bad: string[] } {
  const s = new Sheets(r), sheets = s.image(), parts = new Set<string>(), bad = new Set<string>(), part = (t: Touch) => { const k = s.touches.get(t)!; return r.now.out.visit.runs[Number(k.split('/')[0])]!.part; };
  for (const sheet of sheets) { const W = Math.ceil(1000 / by), H = Math.ceil(600 / by), grid = new Map<string, { t: Touch; which: number }>(), far = Math.ceil(SLACK / by);
    for (let j = -H; j <= H; j++) for (let i = -W; i <= W; i++) for (let k = sheet.layers.length - 1; k >= 0; k--) { const f = sheet.layers[k]!.find(i * by, j * by, [1, 0, 0, 1, 0, 0], 0); if (f) { grid.set(`${i},${j}`, { t: f.touch as Touch, which: f.which }); break; } }
    for (const [at, f] of grid) { parts.add(part(f.t)); const [i, j] = at.split(',').map(Number) as [number, number]; for (const [di, dj] of [[1, 0], [0, 1]] as const) for (let n = 1; n <= far; n++) { const o = grid.get(`${i + di * n},${j + dj * n}`); if (o && o.t === f.t && o.which !== f.which) bad.add(`${part(f.t)}: ${f.which} and ${o.which} beside each other, at ${i * by}, ${j * by}`); } } }
  return { parts, bad: [...bad].slice(0, 3) };
}
const table = { 'assets/q.csv': readCsv(new TextEncoder().encode('Question,A,B,C,Right\nOne?,Yes,No,Perhaps,A\nTwo?,Yes,No,Never,B\n')) };
const WITH: Record<string, Record<string, Value>> = { 'quiz-from-table': { Table: 'assets/q.csv' }, attract: { Words: 'One more line' }, find: { 'Name 1': 'The heron', 'Name 2': 'A boat' } };
const stands = (id: string): Player => new Player(alone(id, WITH[id]), { tables: table });

test('library: no Touchable holds two things that lie on each other', () => {
  const holds = BUILT.filter(b => Object.values(b.blocks).some(x => Object.values(x.graph.nodes).some(n => n.use === 'artlux/touch-2d@1'))).map(b => b.card.id).sort(), bad: string[] = [], had: string[] = [];
  for (const id of holds) { const r = stands(id).go(3000), l = look(r); if (l.parts.size) had.push(id); bad.push(...l.bad.map(x => `${id}, ${x}`)); }
  assert.deepEqual(had, holds, 'a finger finds something in each of them'); assert.deepEqual(bad, []);
});
test('library: a tap that begins on the words and ends beside them, while things move below the finger', () => {
  // Places along a line, each some units farther than the last. Down there, up a little to the right, 100 ms later.
  const taps = (id: string, places: [number, number][]) => { const r = stands(id).go(3000), s = new Sheets(r), missed: string[] = []; for (const [x, y] of places) { const n = s.tapped.length; for (const l of s.image()) touch(l, { x, y }, 'down', 1, SLACK); r.go(100); for (const l of s.image()) touch(l, { x: x + SLACK * 0.8, y }, 'up', 1, SLACK); if (s.tapped.length !== n + 1) missed.push(`${id} ${Math.round(x)},${y}`); r.go(150); } return missed; };
  const line = (x0: number, x1: number, y: number, n = 60): [number, number][] => Array.from({ length: n }, (_, i) => [x0 + (x1 - x0) * i / n, y]);
  assert.deepEqual([...taps('attract', [...line(-500, 480, -50), ...line(-300, 280, 325), ...line(-460, -380, 0)]), ...taps('story', line(700, 860, 442)), ...taps('find', line(300, 370, -247))], []);
});
test('help: a Touchable holds one shape, or shapes that lie apart', () => {
  const holds = Object.entries(HELP).filter(([, h]) => [h.project.root, ...Object.values(h.project.blocks).map(b => b.graph)].some(g => Object.values(g.nodes).some(n => n.use === 'artlux/touch-2d@1')));
  assert.ok(holds.length); for (const [use, h] of holds) { const l = look(new Player(h.project as Project).go(500)); assert.ok(l.parts.size, use); assert.deepEqual(l.bad, [], use); }
});
