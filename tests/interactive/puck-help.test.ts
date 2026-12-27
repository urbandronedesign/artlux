// The help patches of the shelf Interface, as somebody meets them: the puck is down, a hand does what `tryThis` says, and the page answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { libraryPins, SHELVES } from '@artlux/ix-contracts';
import type { HelpPatch, Id } from '@artlux/ix-contracts';
import { checkProject } from '@artlux/ix-project';
import { handsOf, playFrame, startPlay, TEST_TABLE, testFeet, touchable } from '@artlux/ix-play';
import { PUCK_HANDS, PUCK_HELP } from '../../packages/ix-help/src/widgets.ts';
import { layout } from '../../packages/ix-canvas/src/geometry.ts';
import { arrange, doubts, thingsOf } from '../../packages/ix-puck/src/layout.ts';

const of = (word: string): HelpPatch => PUCK_HELP.find(h => h.use === `artlux/${word}@1`)!;
/** The patch, running. `turn`: degrees, slowly, as a hand does it. */
function run(h: HelpPatch) {
  let t = 0, angle = 0, { play, out } = startPlay(h.project, 0, { table: TEST_TABLE });
  const frame = (hands: object[] = []) => { t += 1000 / 60; ({ play, out } = playFrame(play, { t, hands: hands.map(h => ({ ...h, t })) as never, touch: testFeet(1, 800, 450, angle) })); assert.deepEqual(out.problems, [], h.title); };
  const me = { wait: (s: number) => { for (let i = 0; i < s * 60; i++) frame(); }, turn: (by: number) => { for (let i = 0; i < 30; i++) { angle += by / 30; frame(); } me.wait(0.6); },
    touch: (node: Id, what: Parameters<typeof handsOf>[2] = {}) => { const x = touchable(h.project, out.visit, out.values).find(x => x.node === node); assert.ok(x, `${h.title}: ${node} cannot be touched`); const l = handsOf(h.project, x, what); if (typeof l === 'string') assert.fail(`${h.title}: ${l}`); frame(l); me.wait(0.1); },
    /** What a node gets or gives, wherever it runs. */
    is: (node: Id, pin: string) => { const k = Object.keys(out.values).find(k => k.endsWith(`/${node}`)); assert.ok(k, `${node}: nothing runs`); return (out.values[k] as Record<string, unknown>)[pin]; },
    get out() { return out; } };
  me.wait(0.5); return me;
}
test('each node of the shelf has its patch, in the order of the shelf; short, and the check has nothing to say', () => {
  assert.deepEqual(PUCK_HELP.map(h => h.use), SHELVES.find(s => s.name === 'Interface')!.groups.flatMap(g => g.uses));
  for (const h of PUCK_HELP) {
    assert.deepEqual(checkProject(h.project, libraryPins).map(p => p.text), [], h.title); assert.ok(h.title.length <= 40, h.title); assert.ok(h.tryThis.length <= 160, `${h.title}: ${h.tryThis.length}`);
    const { nodes } = h.project.pucks.ui!.graph, notes = Object.values(nodes).filter(n => n.use === 'artlux/note@1'), rest = Object.values(nodes).filter(n => !['in', 'out', 'artlux/note@1'].includes(n.use));
    assert.ok(notes.length >= 1 && notes.length <= 3); for (const n of notes) assert.ok(String(n.set!.Text).length <= 200, `${h.title}: ${n.set!.Text}`); assert.ok(rest.length >= 3 && rest.length <= 8, `${h.title}: ${rest.length}`); assert.ok(rest.some(n => n.use === h.use), h.title);
    for (const [path, g] of [['root', h.project.root], ['puck:ui', h.project.pucks.ui!.graph]] as const) { const b = [...layout(h.project, path, g)]; b.forEach(([i, a], k) => { for (const [j, c] of b.slice(k + 1)) assert.ok(a.x >= c.x + c.w + 8 || c.x >= a.x + a.w + 8 || a.y >= c.y + c.h + 8 || c.y >= a.y + a.h + 8, `${h.title}: ${i} on ${j}`); }); }
    for (const [use, id] of Object.entries(PUCK_HANDS)) if (use === h.use) assert.ok(nodes[id], id);
    // What a page of the author would be warned of, a page to learn from must not have.
    for (const page of ['Page', 'First', 'Second']) assert.deepEqual(doubts(arrange(thingsOf(h.project, h.project.pucks.ui!.graph, page))).map(d => d.text), [], `${h.title}, ${page}`);
    for (const f of JSON.stringify(h.project).matchAll(/assets\/[\w.-]+/g)) { const url = new URL(`../../packages/ix-help/${f[0]}`, import.meta.url); assert.ok(existsSync(url), f[0]); assert.ok(statSync(url).size < 100_000); }
  }
});
const near = (a: unknown, b: number, by: number, what: string) => assert.ok(typeof a === 'number' && Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);
// Read where it is seen: at the thing that answers, not at the one that was touched.
test('what `tryThis` says is what happens', () => {
  const b = run(of('button')); near(b.is('full', 'Value'), 0, 0, 'before'); b.touch('go'); b.wait(1); near(b.is('full', 'Value'), 0.55, 0.05, 'on the way'); b.touch('go'); near(b.is('full', 'Value'), 0.05, 0.05, 'again'); b.wait(2.2); near(b.is('full', 'Value'), 1, 0, 'full');
  const m = run(of('radial-menu')); assert.equal(m.is('says', 'Text'), 'Spring'); m.touch('menu', { item: 'Autumn' }); assert.equal(m.is('says', 'Text'), 'Autumn');
  const r = run(of('button-ring')); assert.equal(r.is('ring', 'Chosen'), ''); r.touch('ring', { item: 'Wind' }); assert.equal(r.is('says', 'Text'), 'Wind'); r.touch('more', { to: true }); assert.match(String(r.is('ring', 'Words')), /Vent/); assert.equal(r.is('ring', 'Chosen'), 'Wind'); r.touch('ring', { item: 'Wind' }); assert.equal(r.is('ring', 'Chosen'), '');
  const t = run(of('toggle')); near(t.is('lamp', 'Value'), 0, 0, 'off'); t.touch('light', { to: true }); t.wait(0.3); const v = t.is('lamp', 'Value') as number; assert.ok(v > 0.1 && v < 0.95, `softly: ${v}`); t.wait(3); near(t.is('lamp', 'Value'), 1, 0.01, 'on');
  const c = run(of('carousel')); assert.equal(c.is('says', 'Text'), 'Hill'); c.turn(40); assert.notEqual(c.is('says', 'Text'), 'Hill');
  const d = run(of('dial')); d.touch('dial', { to: 0.8 }); near(d.is('tank', 'Value'), 0.8, 0.001, 'the dial');
  const a = run(of('arc-slider')), blue = a.is('lamp', 'Colour') as { r: number }; a.touch('warm', { to: 1 }); assert.ok((a.is('lamp', 'Colour') as { r: number }).r > blue.r + 0.4);
  const y = run(of('time-ring')); y.turn(120); assert.ok((y.is('time', 'Value') as number) > 2); assert.ok(['Empty', 'Half'].includes(y.is('says', 'Text') as string));
  const s = run(of('step-ring')); assert.equal(s.is('dots', 'Done'), 1); s.turn(80); const l = s.is('dots', 'Done') as number; assert.ok(l > 1 && Number.isInteger(l), `${l}`);
  const x = run(of('xy-pad')); near(x.is('x', 'Value'), 0.3, 0.01, 'X'); x.touch('pad', { to: { x: 0.9, y: 0.2 } }); near(x.is('x', 'Value'), 0.9, 0.01, 'X'); near(x.is('y', 'Value'), 0.2, 0.01, 'Y');
  const w = run(of('label')); w.touch('next'); assert.equal(w.is('says', 'Text'), 'Good night'); w.touch('next'); assert.equal(w.is('says', 'Text'), 'Good morning');
  const k = run(of('card')), says = () => [k.is('card', 'Title'), k.is('card', 'Text')], before = says(); assert.equal(before[0], 'The hill'); k.touch('more', { to: true }); assert.equal(k.is('card', 'Title'), 'La colline'); assert.notEqual(says()[1], before[1]); k.touch('more', { to: false }); assert.deepEqual(says(), before);
  const p = run(of('picture')); assert.equal(p.is('moon', 'Show'), false); p.turn(60); assert.equal(p.is('moon', 'Show'), true); p.turn(-60); assert.equal(p.is('moon', 'Show'), false);
  const n = run(of('arc-label')), first = n.is('says', 'Text'); n.wait(2); assert.notEqual(n.is('says', 'Text'), first);
  const g = run(of('gauge')), was = g.is('ring', 'Value') as number; g.wait(0.7); assert.ok(Math.abs(g.is('ring', 'Value') as number - was) > 0.1);
  assert.equal(g.is('one', 'Value'), g.is('ring', 'Value'), 'both gauges'); const z = run(of('countdown')); z.touch('start'); z.wait(5); near(z.is('left', 'Done'), 0.5, 0.03, 'half of the time');
  const f = run(of('badges')); for (let i = 1; i <= 5; i++) { f.touch('found'); f.wait(0.4); assert.equal(f.is('dots', 'Done'), Math.min(4, i)); }
  const q = run(of('puck-page')); q.touch('more'); q.wait(0.7); assert.equal(q.is('page', 'Page'), 'Second'); q.touch('back'); q.wait(0.7); assert.equal(q.is('page', 'Page'), 'First');
  const u = run(of('group')); u.touch('a'); u.touch('all', { to: false }); u.wait(0.6); assert.ok(!touchable(of('group').project, u.out.visit, u.out.values).some(x => x.node === 'a'), 'gone together');
});
