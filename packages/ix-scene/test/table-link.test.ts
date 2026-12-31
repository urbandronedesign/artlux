import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Project, TableEvent, Visit } from '@artlux/ix-contracts';
import { createFingers, joinTouches, withoutPast } from '../src/table-page/fingers.ts';
import { createTableLink } from '../src/table-page/link.ts';
import type { FromPage, ToPage } from '../src/table-page/link.ts';
import { lean, readImage, sameParts, scenesOf, slim } from '../src/table-page/read.ts';

const f = (phase: 'down' | 'move' | 'up' | 'cancel', id = 1, x = 0): TableEvent => ({ kind: 'finger', id, phase, at: { x, y: 0 } });
const project = (at = 0): Project => ({ format: 1, name: 'P', root: { nodes: { a: { use: 'artlux/layer@1', at: [at, 0], in: { Scene: { value: 'assets/s' } } }, t: { use: 'artlux/table@1', at: [0, 0] }, x: { use: 'artlux/lfo@1', at: [0, 0] } }, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } }) as unknown as Project;
const visit = { visit: 7, now: 5, runs: { 0: { id: 0, part: 'root', since: 3 } }, pucks: {}, machines: { big: 1 } } as unknown as Visit;
const values = { '0/a': { Scene: 'assets/s', '3D Scene': { kind: 'layer', run: 0, node: 'a' }, V: 2 }, '0/t': { Background: { kind: 'layer', run: 0, node: 'a' } }, '0/x': { Value: 1 } } as never;
// A message crosses a port in a turn of the loop, not in a time: after a stall the timer of `ms` comes first. So: the time, and then some turns.
const wait = async (ms = 100) => { await new Promise(q => setTimeout(q, ms)); for (let k = 0; k < 4; k++) await new Promise(q => setImmediate(q)); };

test('two images become one: a tap is whole, the middle of a movement goes', () => {
  assert.deepEqual(joinTouches([f('down'), f('move', 1, 1)], [f('move', 1, 2), f('up', 1, 2), f('down', 2)]), [f('down'), f('move', 1, 2), f('up', 1, 2), f('down', 2)]);
  assert.deepEqual(joinTouches([f('up')], [f('down'), f('up')]).length, 3);
  assert.deepEqual(withoutPast([f('move', 9), f('up', 9), f('down', 1), f('down', 2), f('move', 1), f('up', 1)]), [f('move', 9), f('up', 9), f('down', 2)]);
});
test('who gets a finger: page, band, scene; who has it keeps it', () => {
  const got: string[] = [], g = createFingers({ down: e => e.at.x < 10, rest: e => { got.push(`${e.id}${e.phase}`); } }), pucks = [{ puck: 1, at: { x: 100, y: 0 }, angle: 0, turned: 0, state: 'here' }] as never, who: string[] = [], told = (e: { id: number }, o: string) => { who.push(`${e.id}${o}`); };
  assert.deepEqual(g.sort([f('down', 1, 5), f('down', 2, 100), f('down', 3, 300)], pucks, told), [f('down', 3, 300)]);
  assert.deepEqual(g.sort([f('move', 1, 300), f('move', 2, 300), f('move', 3, 5), f('up', 1), f('up', 2), f('up', 3)], pucks, told), [f('move', 3, 5), f('up', 3)]);
  assert.deepEqual([who, got], [['1page', '2band', '3scene'], ['1move', '1up']]);
  // What lies on the table hears that a puck is held there, and lets it pass.
  const held: boolean[] = [], h = createFingers({ down: (_, near) => { held.push(near); return !near; }, rest: () => {} }), owns: string[] = []; h.sort([f('down', 1, 100), f('down', 2, 145), f('down', 3, 300)], pucks, (_, o) => { owns.push(o); }); assert.deepEqual([held, owns], [[true, true, false], ['band', 'band', 'page']]);
});
test('what goes to the page: moving a node changes nothing; its values are those it reads', () => {
  const a = slim(project(0)), b = slim(project(99)); assert.deepEqual(a, b); assert.equal(sameParts(a, b), a); assert.deepEqual(scenesOf(a), ['assets/s']);
  assert.deepEqual(Object.keys(lean(a, visit, values)), ['0/a', '0/t']);
  const i = readImage(a, visit, values); assert.deepEqual(i.layers, [{ run: 0, node: 'a', file: 'assets/s', since: 3, inputs: { V: 2 } }]); assert.deepEqual(i.background, { kind: 'layer', run: 0, node: 'a' });
});
test('the link: all of it again on a new port, at most three images ahead, no touch lost, no harm in a pause', async () => {
  let t = 0, dead = 0; const link = createTableLink({ files: { list: async () => ['a'], read: async n => { if (n === 'assets/no') throw new Error('gone'); return new Uint8Array([1, 2]); } }, hands: () => {}, dead: () => { dead++; }, now: () => t });
  const page = () => { const c = new MessageChannel(), got: ToPage[] = []; c.port2.onmessage = e => { got.push(e.data as ToPage); }; return { c, got, say: (m: unknown) => c.port2.postMessage(m as FromPage), images: () => got.filter(m => m.kind === 'image') }; };
  const image = (touches: TableEvent[] = []) => { link.project(project(), { width: 100, height: 50 }, ['bottom']); link.image({ visit, values, pucks: [], touches, room: { t: 5 } as never }); };
  try {
    const a = page(); link.connect(a.c.port1 as never); link.start({ points: 'app', strict: true });
    for (let k = 0; k < 5; k++) image([f('down', k)]); await wait();
    assert.deepEqual(a.got.map(m => m.kind), ['start', 'project', 'image', 'image', 'image']);
    const answer = (p: ReturnType<typeof page>, n: number) => p.say({ kind: 'drawn', session: (p.got[0] as { session: number }).session, n, ready: true, ending: [], view: null, waiting: [] });
    answer(a, 3); await wait(); assert.deepEqual(a.images()[3]!.touches.map(e => 'id' in e && e.id), [3, 4]); assert.equal(link.ready, true);
    // Files: only of the project, and the reason in words.
    const session = (a.got[0] as { session: number }).session; for (const [ask, file] of ['assets/a', 'assets/no', 'assets/../x', 'project.json'].entries()) a.say({ kind: 'read', session, ask, file }); await wait();
    assert.deepEqual(a.got.filter(m => m.kind === 'file').sort((x, y) => x.ask - y.ask).map(m => m.bytes ? m.bytes.byteLength : m.why), [2, 'gone', '"assets/../x" is not in the assets of this project.', '"project.json" is not in the assets of this project.']);
    // Hidden: nothing is sent, silence is no fault, and the newest image comes at once.
    link.pause(true); for (let k = 0; k < 100; k++) image([f('down', k), f('up', k)]); t += 1e5; await wait(600); t += 1e5; await wait(600); assert.equal(dead, 0); assert.equal(a.images().length, 4);
    link.pause(false); await wait(); assert.equal(a.images().length, 5); assert.deepEqual(a.images()[4]!.touches, []);
    // A new port: from the beginning, without the fingers of before.
    const b = page(); link.connect(b.c.port1 as never); await wait(); assert.deepEqual(b.got.map(m => m.kind), ['start', 'project', 'image']); assert.equal((b.got[0] as { session: number }).session, session + 1); assert.equal(link.ready, false);
    // An answer to the start before is not heard.
    b.say({ kind: 'drawn', session, n: 1, ready: true, ending: [], view: null, waiting: [] }); await wait(); assert.equal(link.ready, false);
    b.say({ kind: 'drawn', session: session + 1, n: 1, ready: true, ending: [], view: null, waiting: [] }); await wait(); image(); image();
    for (let k = 0; k < 8 && !dead; k++) { t += 750; await wait(510); } assert.equal(dead, 1);
    a.c.port2.close(); b.c.port2.close();
  } finally { link.stop(); }
});

/** One list thirty times in a list, and that one again: small in memory, without an end on a wire. */
const shared = (deep: number): unknown => { let v: unknown = [1]; for (let k = 0; k < deep; k++) v = Array(30).fill(v); return v; };
/** A link whose clock is ours: `pass` lets time go by in the steps in which the link looks at it. */
function clocked(mock: { timers: { enable(o: { apis: ['setInterval'] }): void; tick(ms: number): void } }, p = project(), v = visit, vals = values) {
  mock.timers.enable({ apis: ['setInterval'] });
  let t = 0, dead = 0; const said: string[][] = [], hands: unknown[] = [], starts: { session: number; scenes: boolean; aside: [string, string][]; held: string[] }[] = [], ports: MessageChannel[] = [];
  const link = createTableLink({ files: { list: async () => [], read: async () => new Uint8Array() }, hands: h => { hands.push(...h); }, problems: x => { said.push(x.map(y => y.text)); }, dead: () => { dead++; }, now: () => t });
  const c = {
    link, hands, starts, answers: false, get dead() { return dead; }, get said() { return said.at(-1) ?? []; }, get on() { return starts.at(-1)!.scenes; },
    page() { const m = new MessageChannel(); ports.push(m); m.port2.onmessage = e => { const x = e.data as ToPage; if (x.kind === 'start') starts.push(x); else if (x.kind === 'image' && c.answers) void c.say({ kind: 'drawn', n: x.n, ready: true, ending: [], view: null, waiting: [] }); }; link.connect(m.port1 as never); return wait(5); },
    say: (m: object) => { ports.at(-1)!.port2.postMessage({ session: starts.at(-1)!.session, ...m }); return wait(5); },
    image(touches: TableEvent[] = []) { link.project(p, { width: 100, height: 50 }, ['bottom']); link.image({ visit: v, values: vals, pucks: [], touches, room: { t } as never }); },
    pass(ms: number) { for (let k = 0; k < ms; k += 500) { t += 500; mock.timers.tick(500); } },
    ready: () => c.say({ kind: 'drawn', n: 1, ready: true, ending: [], view: null, waiting: [] }),
    /** It works, then stops; the page is loaded again. */
    async stopsAgain() { await c.ready(); c.image(); c.pass(5500); await c.page(); },
    end() { link.stop(); for (const m of ports) { m.port1.close(); m.port2.close(); } },
  };
  return c;
}

test('no code to blame: the 3D is off after three stops, tried again after 2, 5, 15, 15 minutes, not under a hand, and all is forgotten after 10 good ones', async x => {
  const p = project(); delete p.root.nodes.a;
  const c = clocked(x.mock as never, p); try {
    c.link.start({ points: 'app', strict: false }); c.image(); await c.page();
    for (let k = 0; k < 3; k++) { assert.equal(c.on, true); await c.stopsAgain(); }
    assert.equal(c.on, false); assert.match(c.said[0]!, /stopped 3 times in a minute.*again in 2 minutes/); await c.ready();
    for (const [min, next] of [[2, 5], [5, 15], [15, 15], [15, 15]] as const) {
      c.pass(min * 60_000 - 3000); await wait(5); assert.equal(c.on, false);
      c.pass(3500); await wait(5); assert.equal(c.on, true, `after ${min} minutes`); assert.deepEqual(c.said, []);
      // One stop is enough now.
      await c.stopsAgain(); assert.equal(c.on, false); assert.match(c.said[0]!, new RegExp(`stopped again.*in ${next} minutes`)); await c.ready();
    }
    // A hand is there: later; but not for ever.
    c.answers = true; const held = async (ms: number) => { for (let k = 0; k < ms; k += 4000) { c.image([f('move')]); await wait(5); c.pass(4000); } await wait(5); };
    c.pass(15 * 60_000 - 1000); await held(4 * 60_000); assert.equal(c.on, false); await held(70_000); assert.equal(c.on, true); c.answers = false;
    // Well for ten minutes: it takes three stops again, and begins with 2 minutes.
    await c.ready(); c.link.pause(true); c.pass(11 * 60_000); c.link.pause(false); c.pass(500);
    await c.stopsAgain(); assert.equal(c.on, true); await c.stopsAgain(); await c.stopsAgain(); assert.equal(c.on, false); assert.match(c.said[0]!, /in 2 minutes/);
    // Saved: at once.
    c.link.changed(['assets/s/scene.js']); await wait(5); assert.equal(c.on, true); assert.deepEqual(c.said, []);
  } finally { c.end(); }
});
test('30 s for the first whole image, 5 s after it; a scene that takes too long is named', async x => {
  const c = clocked(x.mock as never); try {
    c.link.start({ points: 'app', strict: false }); c.image(); await c.page(); await c.say({ kind: 'busy', file: 'assets/slow' });
    c.pass(29_000); assert.equal(c.dead, 0); c.pass(1500); assert.equal(c.dead, 1); await c.page(); assert.equal(c.on, true);
    await c.say({ kind: 'busy', file: 'assets/slow' }); c.pass(30_500); assert.equal(c.dead, 2); await c.page(); assert.equal(c.on, false);
    assert.match(c.said[0]!, /"assets\/slow" took too long to load: more than 30 s/); assert.doesNotMatch(c.said[0]!, /loop/);
    await c.ready(); c.image(); c.pass(4000); assert.equal(c.dead, 2); c.pass(1500); assert.equal(c.dead, 3);
  } finally { c.end(); }
});
test('from the page only what a hand can do: a button, and a dial that lies on the table', async x => {
  const p = { ...project(), pucks: { ui: { graph: { wires: [], nodes: { b: { use: 'artlux/button@1', at: [0, 0] }, page: { use: 'artlux/puck-page@1', at: [0, 0] }, d: { use: 'artlux/dial@1', at: [0, 0], set: { Channel: 'hour', 'On Page': 'Light' } }, e: { use: 'artlux/dial@1', at: [0, 0], set: { Channel: 'wind', 'On Page': 'Home' } } } } } } } as unknown as Project;
  const v = { ...visit, runs: { ...visit.runs, 4: { id: 4, part: 'puck:ui', since: 0, puck: 1 } }, pucks: { 1: { here: true } } } as unknown as Visit, vals = { ...(values as object), '4/page': { 'Puck UI': { kind: 'ui', page: 'Light' } } } as never;
  const c = clocked(x.mock as never, p, v, vals), turn = (channel: string, more = {}) => ({ kind: 'turn', channel, value: 3, ...more }), press = { kind: 'press', run: 4, node: 'b', pin: 'Pressed' };
  try {
    c.link.start({ points: 'app', strict: false }); c.image(); await c.page();
    await c.say({ kind: 'hands', hands: [press, turn('hour', { puck: 1 }), turn('hour')] }); assert.equal(c.hands.length, 3); assert.deepEqual(c.said, []);
    // On another page of the puck: honest, but too late.
    await c.say({ kind: 'hands', hands: [turn('wind', { puck: 1 }), turn('hour', { puck: 2 })] }); assert.equal(c.hands.length, 3); assert.deepEqual(c.said, []);
    await c.say({ kind: 'hands', hands: [{ kind: 'newVisit' }, press, { kind: 'set', channel: 'hour', value: 1 }, { kind: 'go', machine: 'm', state: 's' }, null, turn('secret'), { kind: 'press' }, { ...press, data: [NaN] }, { ...press, node: 'd' }, { ...press, pin: 'Other' }, { ...press, node: 'constructor' }, { ...press, data: shared(6) }, turn('hour', { value: shared(6) })] });
    assert.equal(c.hands.length, 4); assert.equal(c.said.length, 1); assert.match(c.said[0]!, /"newVisit"/);
    await c.say({ kind: 'hands' }); await c.say({ kind: 'newVisit' }); await c.say({ kind: 'drawn', n: 1e9, ready: true, ending: [], waiting: [] }); assert.equal(c.link.ready, false); assert.equal(c.said.length, 1);
    // The dial has gone.
    c.pass(3000); await c.say({ kind: 'hands', hands: [turn('hour')] }); assert.equal(c.hands.length, 4);
  } finally { c.end(); }
});
test('a button of a block that plays is pressed too, one inside a puck UI is not; the page is told of it with its words', async x => {
  const ask = { graph: { wires: [], nodes: { b: { use: 'artlux/button@1', name: 'Yes', at: [5, 5] }, l: { use: 'artlux/radial-menu@1', at: [0, 0], set: { Items: 'One' } } } } }, base = project(), p = { ...base, blocks: { ...base.blocks, ask }, pucks: { ui: { graph: { wires: [], nodes: {} } } } } as unknown as Project;
  const v = { ...visit, runs: { ...visit.runs, 7: { id: 7, part: 'block:ask', parent: 0, since: 0 }, 8: { id: 8, part: 'puck:ui', parent: 0, since: 0, puck: 1 }, 9: { id: 9, part: 'block:ask', parent: 8, since: 0 } } } as unknown as Visit, press = (run: number, node = 'b', pin = 'Pressed') => ({ kind: 'press', run, node, pin });
  assert.equal(slim(p).blocks.ask!.graph.nodes.b!.name, 'Yes'); assert.deepEqual(lean(p, v, { '7/b': { Show: true } })['7/b'], { Show: true });
  const c = clocked(x.mock as never, p, v, values as never); try {
    c.link.start({ points: 'app', strict: false }); c.image(); await c.page();
    await c.say({ kind: 'hands', hands: [press(7), press(9), press(12), press(7, 'l', 'One'), press(7, 'b', 'Other')] }); assert.deepEqual(c.hands.map(h => (h as { run: number }).run), [7]);
  } finally { c.end(); }
});
test('a scene that never ends is set aside alone after two stops, the rest of the 3D stays; saved, it runs again', async x => {
  const c = clocked(x.mock as never); try {
    c.link.start({ points: 'app', strict: false }); c.image(); await c.page();
    for (let k = 0; k < 2; k++) { await c.ready(); c.image(); await c.say({ kind: 'busy', file: 'assets/s' }); c.pass(5500); await c.page(); assert.equal(c.on, true); assert.equal(c.starts.at(-1)!.aside.length, k); }
    assert.equal(c.starts.at(-1)!.aside[0]![0], 'assets/s'); assert.match(c.starts.at(-1)!.aside[0]![1], /never came to an end/); assert.deepEqual(c.said, []);
    c.link.changed(['assets/s/scene.js']); c.link.lost(); await c.page(); assert.deepEqual(c.starts.at(-1)!.aside, []);
  } finally { c.end(); }
});
test('the graphics card is not back: a new page, counted, no scene is blamed', async x => {
  const c = clocked(x.mock as never); try {
    c.link.start({ points: 'app', strict: false }); c.image(); await c.page();
    for (let k = 1; k <= 3; k++) { await c.ready(); await c.say({ kind: 'busy', file: 'assets/s' }); await c.say({ kind: 'card' }); assert.equal(c.dead, k); await c.page(); assert.deepEqual(c.starts.at(-1)!.aside, []); }
    assert.equal(c.on, false); assert.match(c.said[0]!, /the graphics card gave up/);
  } finally { c.end(); }
});
test('a page that loads itself again is counted, and found: it does not go on for ever', async x => {
  const c = clocked(x.mock as never); try {
    c.link.start({ points: 'app', strict: false }); c.image(); await c.page(); await c.ready();
    // Nobody has asked for it: a second HELLO while the first page is open, or the wish for a new page.
    for (let k = 0; k < 4; k++) { await c.page(); await c.ready(); }
    assert.equal(c.starts.at(-1)!.aside[0]?.[0], 'assets/s'); assert.equal(c.on, true);
  } finally { c.end(); }
});

test('the table too: a page that lives 40 s before each stop is told once, stays on, and no scene is blamed', async x => {
  const c = clocked(x.mock as never), rare = () => c.said.filter(t => /now and then/.test(t)); try {
    c.link.start({ points: 'app', strict: true }); c.answers = true; await c.page(); let first = 0;
    for (let k = 1; k <= 7; k++) {
      for (let ms = 0; ms < 40_000; ms += 500) { const was = c.dead; c.image(); await wait(5); c.pass(500); if (c.dead > was) { await c.page(); ms = 0; } }
      c.link.lost(); await c.page(); assert.equal(c.on, true); assert.deepEqual(c.starts.at(-1)!.aside, []);
      if (rare().length) first ||= k; assert.equal(rare().length, first ? 1 : 0);
    }
    assert.ok(first >= 3 && first <= 4, `said after ${first}`); assert.deepEqual(c.starts.at(-1)!.held, []); assert.match(rare()[0]!, /^The page of the table/); assert.equal(c.said.length, 1);
    c.answers = false; c.link.pause(true); c.pass(10 * 60_000); assert.deepEqual(rare(), []);
  } finally { c.end(); }
});

test('the link asks what each node takes, and a new page is asked again', async () => {
  const link = createTableLink({ files: { list: async () => [], read: async () => new Uint8Array() }, hands: () => {} }), ports: MessagePort[] = [];
  const page = () => { const c = new MessageChannel(), got: ToPage[] = []; c.port2.onmessage = e => { got.push(e.data as ToPage); }; ports.push(c.port2); return { c, asked: () => got.flatMap(m => (m.kind === 'probe' ? [m.on] : [])) }; };
  try {
    const a = page(); link.connect(a.c.port1 as never); link.start({ points: 'app', strict: true }); link.probe(true); link.probe(true); await wait(); assert.deepEqual(a.asked(), [true]);
    const b = page(); link.connect(b.c.port1 as never); await wait(); assert.deepEqual(b.asked(), [true]);
    link.probe(false); await wait(); assert.deepEqual(b.asked(), [true, false]);
  } finally { link.stop(); for (const p of ports) p.close(); }
});
