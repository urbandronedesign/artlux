// The widgets in a running piece: a puck that turns, somebody else who writes the channel, a puck that is lost, a page that is not shown.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Channel, GraphNode, Project, Value } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { handsOf, touchable } from '../src/index.ts';
import { feet, runOf, Stage } from './help.ts';

const CH = (kind: Channel['kind'], start: Value, more: Partial<Channel> = {}): Channel => ({ name: 'pick', kind, start, of: 'table', write: 'all', ...more });
function piece(use: string, set: Record<string, Value> = {}, channel: Channel | null = null, more: Partial<GraphNode> = {}): Project {
  const p = autumn(), g = p.pucks.menu!.graph; g.nodes.w = { use: `artlux/${use}@1`, name: 'W', at: [0, 900], set: { 'On Page': 'Menu', ...set, ...(channel && { Channel: 'pick' }) }, ...more }; if (channel) p.channels.pick = channel; return p;
}
/** A table with puck 1 on it, and what the widget says. */
class Seat extends Stage {
  angle = 0;
  constructor(p: Project) { super(p); this.turnTo(0); this.wait(500); }
  turnTo(a: number) { this.angle = a; this.touch = feet(1, 700, 450, a); return this; }
  /** By hand: some degrees in each image. */
  sweep(by: number, dt = 1000 / 60, speed = 120) { for (const to = this.angle + by; Math.abs(to - this.angle) > 1e-6;) { const d = Math.sign(by) * Math.min(Math.abs(to - this.angle), speed * dt / 1000); this.turnTo(this.angle + d).frame(dt); } return this.wait(300, dt); }
  get run() { return runOf(this.play.visit, 'puck:menu', 1)!; }
  get says() { return this.out.values[`${this.run.id}/w`]!; }
  get pick() { return this.play.visit.channels.pick as Value | undefined; }
  get thing() { return touchable(this.play.project, this.play.visit, this.out.values).find(t => t.node === 'w'); }
  do(does: Parameters<typeof handsOf>[2]) { const h = handsOf(this.play.project, this.thing!, does); assert.ok(Array.isArray(h), String(h)); for (const x of h) this.hands.push({ ...x, t: this.t } as never); return this.frame().frame(); }
}
const ITEMS = { Items: 'One\nTwo\nThree\nFour' };

test('Carousel: 30 degrees bring the next card, the way back starts at the catch, and it goes round', () => {
  for (const fps of [30, 60, 144]) {
    const s = new Seat(piece('carousel', ITEMS, CH('text', 'One'))), dt = 1000 / fps; assert.equal(s.says.Chosen, 'One');
    s.sweep(-20, dt); assert.equal(s.says.Chosen, 'One', `${fps}: not yet`); assert.ok(Math.abs(s.says.Between as number - 0.66) < 0.06, `${fps}: between ${s.says.Between as number}`);
    s.sweep(-14, dt); assert.equal(s.says.Chosen, 'Two'); assert.equal(s.pick, 'Two');
    // A hand that trembles at the border changes nothing.
    for (let i = 0; i < 8; i++) s.sweep(i % 2 ? 5 : -5, dt); assert.equal(s.says.Chosen, 'Two', `${fps}: it flickers`);
    s.sweep(-90, dt); assert.equal(s.says.Chosen, 'One', 'four cards go round'); s.sweep(34, dt); assert.equal(s.says.Chosen, 'Four');
  }
});
test('a number channel gets the place of the item; two cards have an end, and there the way back starts at once', () => {
  const s = new Seat(piece('carousel', { Items: 'No\nYes' }, CH('number', 1, { min: 1, max: 2 }))); s.sweep(-200); assert.equal(s.says.Chosen, 'Yes'); assert.equal(s.pick, 2); assert.equal(s.says.Between, 0); s.sweep(33); assert.equal(s.pick, 1);
});
test('without a channel a Carousel keeps its place for itself, and a menu lights nothing', () => {
  const s = new Seat(piece('carousel', ITEMS)); s.sweep(-64); assert.equal(s.says.Chosen, 'Three'); assert.equal(new Seat(piece('radial-menu', ITEMS)).says.Chosen, '');
});
test('somebody else writes the channel: it is lit, and turning goes on from there', () => {
  const s = new Seat(piece('carousel', ITEMS, CH('text', 'One'))); s.hands.push({ t: s.t, kind: 'set', channel: 'pick', value: 'Three' }); s.wait(100); assert.equal(s.says.Chosen, 'Three'); s.sweep(-33); assert.equal(s.says.Chosen, 'Four');
  for (const use of ['radial-menu', 'button-ring']) { const p = piece(use, ITEMS, CH('text', 'Two')); p.pucks.menu!.graph.wires.push({ from: ['w', 'Four'], to: ['out', 'Start'] }); const m = new Seat(p), was = m.at(); assert.equal(m.says.Chosen, 'Two'); m.do({ item: 'Four' }); assert.equal(m.pick, 'Four'); assert.equal(m.says.Chosen, 'Four'); assert.notEqual(m.at(), was, 'its event goes out and the logic answers'); }
});
test('StepRing: from notch to notch, it stops at both ends', () => {
  const s = new Seat(piece('step-ring', { Steps: 5, Min: 1, Max: 5 }, CH('number', 1, { min: 1, max: 5 }))); s.sweep(-100); assert.equal(s.pick, 1); s.sweep(33); assert.equal(s.pick, 2); s.sweep(300); assert.equal(s.pick, 5); s.sweep(-33); assert.equal(s.pick, 4);
});
test('a page that is not shown does not turn; a puck that comes back has not turned meanwhile', () => {
  const p = piece('carousel', ITEMS, CH('text', 'One')), s = new Seat(p); s.press('puck:menu', 'light', 1).wait(900); s.sweep(-90); assert.equal(s.pick, 'One'); assert.equal(s.thing, undefined);
  const l = new Seat(p); l.sweep(-15); l.touch = []; l.wait(300); l.turnTo(-24).wait(300); assert.equal(l.says.Chosen, 'One'); l.sweep(-12); assert.equal(l.says.Chosen, 'Two');
  const off = new Seat(piece('carousel', ITEMS, CH('text', 'One'), { in: { Enabled: { value: false } } })); off.sweep(-90); assert.equal(off.says.Chosen, 'One'); assert.equal(off.thing, undefined);
});
test('a finger: a switch, a field, a slider; each only what its channel can hold', () => {
  const t = new Seat(piece('toggle', {}, CH('switch', false))); t.do({ to: true }); assert.equal(t.pick, true); assert.equal(t.says.On, true); assert.match(String(handsOf(t.play.project, t.thing!, { to: 3 })), /true or false/);
  const x = new Seat(piece('xy-pad', {}, CH('point', { x: 0, y: 0 }))); x.do({ to: { x: 0.25, y: 0.75 } }); assert.equal(x.says.X, 0.25); assert.equal(x.says.Y, 0.75);
  const a = new Seat(piece('arc-slider', {}, CH('number', 0, { min: 0, max: 10 }))); a.do({ to: 7 }); assert.equal(a.says.Value, 7);
  const c = new Seat(piece('carousel', ITEMS)); assert.match(String(handsOf(c.play.project, c.thing!, { item: 'Three' })), /in front/); c.do({ item: 'One' });
});
test('saved and opened again in the middle of a turn: the same card, and the turn begins again', () => {
  const s = new Seat(piece('carousel', ITEMS, CH('text', 'One'))); s.sweep(-50); assert.equal(s.says.Chosen, 'Two'); s.restore(); s.wait(300); assert.equal(s.says.Chosen, 'Two'); s.sweep(-33); assert.equal(s.says.Chosen, 'Three');
});
const near = (a: unknown, b: number, say = '') => assert.ok(typeof a === 'number' && Math.abs(a - b) < 0.6, `${say} ${String(a)}, not ${b}`), HOUR = CH('number', 6, { min: 0, max: 24 });
test('Dial: without the choice only a finger changes it, as in every project from before', () => {
  const s = new Seat(piece('dial', {}, HOUR)); s.sweep(200); assert.equal(s.pick, 6); assert.equal(s.says.Value, 6); s.do({ to: 9 }); assert.equal(s.pick, 9);
});
test('Dial turned by the puck: one turn is its whole way, it goes on past 360 degrees, and at a limit the way back starts at once', () => {
  for (const fps of [30, 60, 144]) {
    const s = new Seat(piece('dial', { 'Turned By': 'The puck' }, HOUR)), dt = 1000 / fps; assert.equal(s.pick, 6, 'put down: nothing changes');
    s.sweep(90, dt); near(s.pick, 12, `${fps}:`); near(s.says.Value, 12); s.sweep(-150, dt); near(s.pick, 2, 'below 0 degrees'); s.sweep(-200, dt); near(s.pick, 0); s.sweep(45, dt); near(s.pick, 3, 'back at once');
    s.sweep(345, dt); near(s.pick, 24); s.sweep(-90, dt); near(s.pick, 18); s.do({ to: 3 }); near(s.pick, 3, 'a finger too'); s.sweep(30, dt); near(s.pick, 5);
  }
});
test('Dial, on purpose: away for less than a second, the turn counts, because the table also loses a puck for a moment while somebody turns it; away for longer it goes on from where it was', () => {
  for (const [ms, right] of [[100, 12], [900, 12], [1100, 6], [3000, 6]] as const) { const s = new Seat(piece('dial', { 'Turned By': 'The puck' }, HOUR)); s.touch = []; s.wait(ms); s.turnTo(90).wait(600); near(s.pick, right, `${ms} ms:`); }
});
test('Dial turned by the puck: a puck that is put down turned after a while jumps nowhere; what another writes stays; its own Min and Max hold; hidden it does nothing', () => {
  const s = new Seat(piece('dial', { 'Turned By': 'The puck', Min: 10, Max: 20 }, HOUR)); s.hands.push({ t: s.t, kind: 'set', channel: 'pick', value: 15 }); s.wait(100); s.touch = []; s.wait(1500); s.turnTo(170).wait(600); assert.equal(s.pick, 15, 'put down again');
  s.sweep(72); near(s.pick, 17); s.hands.push({ t: s.t, kind: 'set', channel: 'pick', value: 12 }); s.wait(100); assert.equal(s.pick, 12); s.sweep(36); near(s.pick, 13); s.sweep(500); near(s.pick, 20);
  const h = new Seat(piece('dial', { 'Turned By': 'The puck' }, HOUR, { in: { Show: { value: false } } })); h.sweep(90); assert.equal(h.pick, 6);
});
const RING = { ...ITEMS, Tap: 'Choose or let go' };
test('a ring that keeps the choice by itself: a tap chooses, the same again lets go; with a channel it is the same, and Press is as before', () => {
  for (const use of ['radial-menu', 'button-ring']) for (const ch of [null, CH('text', ''), CH('number', 0, { min: 0, max: 4 })]) {
    const s = new Seat(piece(use, RING, ch)), is = () => [s.says.Chosen, s.says['Chosen Number']], what = `${use} ${ch?.kind}`; assert.deepEqual(is(), ['', 0], what);
    s.do({ item: 'Two' }); assert.deepEqual(is(), ['Two', 2], what); s.hands.push(...(handsOf(s.play.project, s.thing!, { item: 'Two' }) as object[]).map(x => ({ ...x, t: s.t })) as never[]); for (let i = 0; i < 2; i++) { s.frame(); assert.deepEqual(s.out.problems, [], what); } s.do({ item: 'Two' }); s.wait(500); assert.deepEqual(is(), ['Two', 2], what); s.do({ item: 'Four' }); assert.deepEqual(is(), ['Four', 4], what);
    s.do({ item: 'Four' }); assert.deepEqual(is(), ['', 0], what); s.do({ item: 'Four' }); assert.deepEqual(is(), ['Four', 4], what); if (ch) assert.equal(s.pick, ch.kind === 'number' ? 4 : 'Four', what);
    const k = new Seat(piece(use, { ...RING, Tap: 'Choose' }, ch)); k.do({ item: 'Two' }); k.do({ item: 'Two' }); assert.equal(k.says.Chosen, 'Two', `${what}: Choose never lets go`);
  }
  const p = new Seat(piece('button-ring', ITEMS)); p.do({ item: 'Two' }); assert.equal(p.says.Chosen, '');
});
test('the logic chooses and lets go; a finger chooses another one afterwards', () => {
  for (const ch of [null, CH('text', '')]) {
    const pr = piece('button-ring', RING, ch, { in: { Choose: { channel: 'say' } } }); pr.channels.say = { name: 'say', kind: 'text', start: '', of: 'table', write: 'all' }; const s = new Seat(pr), say = (value: string) => { s.hands.push({ t: s.t, kind: 'set', channel: 'say', value }); s.wait(100); };
    say('Three'); assert.equal(s.says.Chosen, 'Three'); s.do({ item: 'One' }); s.wait(300); assert.equal(s.says.Chosen, 'One'); say('2'); assert.equal(s.says.Chosen, 'Two', 'a number is a place'); say('nobody'); assert.equal(s.says.Chosen, ''); say('four'); assert.equal(s.says.Chosen, 'Four'); say(''); assert.equal(s.says.Chosen, '');
  }
});
test('Changed goes out once for each change, also when it is let go; the event of an item only when it is chosen', () => {
  const count = (pin: string) => { const p = piece('button-ring', RING); p.pucks.menu!.graph.wires.push({ from: ['w', pin], to: ['out', 'Start'] }); const s = new Seat(p); let n = 0; for (const item of ['Two', 'Two', 'Two']) { const was = JSON.stringify(s.at()); s.do({ item }); s.wait(100); if (JSON.stringify(s.at()) !== was) n++; if (n) break; } return n; };
  assert.equal(count('Changed'), 1); assert.equal(count('Two'), 1); assert.equal(count('Three'), 0);
});

/** The same with a list on a wire, as from Relations. */
const wired = (use: string, pin: string, list: string, set: Record<string, Value> = {}, channel: Channel | null = null, more: Partial<GraphNode> = {}) => {
  const p = piece(use, set, channel, more), g = p.pucks.menu!.graph; g.nodes.l = { use: 'artlux/io-box@1', at: [-300, 900], set: { Kind: 'List', List: list } }; g.wires.push({ from: ['l', 'Output'], to: ['w', pin] }); return p;
};
const lists = (s: Seat, list: string) => { const p = structuredClone(s.play.project); p.pucks.menu!.graph.nodes.l!.set = { Kind: 'List', List: list }; return s.edit(p).wait(100); };
test('Possible: what is not there is faint and dead, an empty list is none, and a chosen one that is not possible any more is let go', () => {
  const s = new Seat(wired('button-ring', 'Possible', 'two, Four, Something else', { ...ITEMS, Tap: 'Choose or let go' }));
  assert.deepEqual([s.thing!.items, s.thing!.faint], [['Two', 'Four'], ['One', 'Three']]); assert.match(String(handsOf(s.play.project, s.thing!, { item: 'One' })), /faint/);
  assert.equal(s.do({ item: 'Two' }).says.Chosen, 'Two'); assert.equal(s.do({ item: 'Two' }).says.Chosen, '', 'tapped again'); assert.equal(s.do({ item: 'Four' }).says.Chosen, 'Four'); lists(s, 'One, Two'); assert.equal(s.says.Chosen, ''); lists(s, ''); assert.deepEqual([s.thing!.items, s.thing!.faint!.length], [[], 4]);
  // A finger that landed before it became faint tells it all the same: the logic says no.
  s.hands.push({ kind: 'gave', run: s.run.id, node: 'w', values: { Chosen: 'One' }, t: s.t } as never); s.frame().frame(); assert.equal(s.says.Chosen, '');
  const c = new Seat(wired('button-ring', 'Possible', 'One', { ...ITEMS, Tap: 'Choose' }, CH('text', 'Two'))); assert.equal(c.pick, '', 'also in the channel');
});
test('empty, the new inputs change nothing', () => {
  for (const [use, pins] of [['button-ring', ['Possible']], ['radial-menu', ['Possible']], ['carousel', ['Things', 'Pictures', 'Choose']]] as const) for (const ch of [null, CH('text', 'Two')]) {
    const go = (more: Partial<GraphNode>) => { const s = new Seat(piece(use, { ...ITEMS, Tap: 'Choose' }, ch, more)); s.sweep(-50); const all = [s.says, s.pick, s.thing]; s.do({ item: String(s.thing!.front ?? 'Three') }); return JSON.stringify([...all, s.says, s.pick]); };
    const empty = JSON.parse(go({ in: Object.fromEntries(pins.map(k => [k, { value: '' }])) })), none = JSON.parse(go({})); assert.deepEqual(empty, none, use);
  }
});
test('Things: a list from a wire is turned and tapped like cards; when it changes under the standing puck, the one in front stays', () => {
  const MANY = Array.from({ length: 20 }, (_, k) => `Boat ${k + 1}`).join(', ');
  for (const ch of [null, CH('text', '')]) {
    const s = new Seat(wired('carousel', 'Things', MANY, {}, ch)); assert.deepEqual([s.says.Chosen, s.says['Chosen Number'], s.thing!.items!.length], ['Boat 1', 1, 20]);
    assert.equal(s.pick, ch ? '' : undefined, 'the beginning of a channel is left alone');
    s.sweep(-64); assert.equal(s.says.Chosen, 'Boat 3'); s.do({ item: 'Boat 9' }); assert.equal(s.says.Chosen, 'Boat 9'); if (ch) assert.equal(s.pick, 'Boat 9');
    assert.deepEqual(handsOf(s.play.project, s.thing!, { item: 'Boat 9' }), [{ kind: 'press', run: s.run.id, node: 'w', pin: 'Tapped' }]);
    const b = s.says.Between; lists(s, 'Pier, Boat 9, Boat 2'); assert.deepEqual([s.says.Chosen, s.says['Chosen Number'], s.says.Between], ['Boat 9', 2, b]);
    lists(s, 'Pier, Boat 2, Crane'); assert.equal(s.says.Chosen, 'Boat 2', 'gone: its neighbour'); if (ch) assert.equal(s.pick, 'Boat 2');
    lists(s, ''); assert.deepEqual([s.says.Chosen, s.thing!.items], ['', []]); lists(s, 'Crane, Boat 2'); assert.equal(s.says.Chosen, 'Boat 2', 'and it is back');
  }
  const k = new Seat(wired('carousel', 'Things', MANY, {}, CH('number', 9, { min: 0, max: 60 }))); assert.equal(k.says.Chosen, 'Boat 9'); lists(k, 'Pier, Boat 9'); assert.deepEqual([k.says.Chosen, k.pick], ['Boat 9', 2], 'its number is another one now');
  const c = new Seat(piece('carousel', ITEMS, null, { in: { Choose: { value: 'Three' } } })); assert.equal(c.says.Chosen, 'Three'); c.sweep(-33); assert.equal(c.says.Chosen, 'Four', 'a hand turns on from there');
});
test('a ButtonRing by a list: each can be tapped and is let go, Tapped says so, and what is not possible stays dead', () => {
  const p = wired('button-ring', 'Things', 'Look, Hear, Meet', { Tap: 'Choose or let go' }, null, { in: { Possible: { value: 'Look\nMeet' } } }), s = new Seat(p);
  assert.deepEqual([s.thing!.items, s.thing!.faint], [['Look', 'Meet'], ['Hear']]); assert.deepEqual([s.do({ item: 'Meet' }).says.Chosen, s.says['Chosen Number']], ['Meet', 3]); assert.equal(s.do({ item: 'Meet' }).says.Chosen, '');
  s.do({ item: 'Look' }); lists(s, 'Hear, Meet'); assert.equal(s.says.Chosen, '', 'it is not there any more'); lists(s, ''); assert.deepEqual(s.thing!.items, []);
});
test('Later: it can be tapped and says so; Left out is dead, and the channel still gets the place in the whole list', () => {
  const later = (ch: Channel | null, set: Record<string, Value> = {}) => { const p = wired('button-ring', 'Possible', 'Two', { ...ITEMS, Tap: 'Choose or let go', 'Not Possible': 'Left out', ...set }, ch, { in: { Later: { value: 'Two\nFour' } } }); p.pucks.menu!.graph.wires.push({ from: ['w', 'Later Chosen'], to: ['out', 'Start'] }); return new Seat(p); };
  const s = later(null), was = JSON.stringify(s.at()); assert.deepEqual([s.thing!.items, s.thing!.faint], [['Two', 'Four'], ['One', 'Three']]);
  s.do({ item: 'Two' }); assert.equal(s.says.Chosen, 'Two'); s.wait(100); assert.equal(JSON.stringify(s.at()), was, 'possible now: nothing is said'); s.do({ item: 'Four' }); assert.equal(s.says.Chosen, 'Four'); s.wait(100); assert.notEqual(JSON.stringify(s.at()), was, 'possible later: it says so');
  lists(s, 'Two, Four'); assert.equal(s.says.Chosen, 'Four', 'the time has changed, and it stays chosen');
  const c = later(CH('number', 0, { min: 0, max: 4 })); c.do({ item: 'Four' }); c.wait(100); assert.deepEqual([c.says.Chosen, c.pick], ['Four', 4]);
});
