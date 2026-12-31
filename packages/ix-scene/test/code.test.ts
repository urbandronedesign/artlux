import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import type { Picture, Project, Value, Visit } from '@artlux/ix-contracts';
import { evaluateFrame, registry, startFrame } from '@artlux/ix-graph';
import { signOf, tidy } from '../src/code.ts';
import { budget, outOf, plain } from '../src/file.ts';
import { taught, Tint, tinted } from '../src/colour.ts';
import { askedThree, plainly, shortly, Slow } from '../src/plainly.ts';
import { createRare, createSuspects, goodGave, goodPress, grownSet, ownSize } from '../src/link-parts.ts';
import { weigh } from '../src/mix.ts';
import { canTouch, createStudioLink } from '../src/studio-page/link.ts';
import { pack } from '../src/studio-page/pack.ts';
import { refsIn, wantedByTable } from '../src/table-page/read.ts';
import { readTried } from '../src/try-page/say.ts';
import type { TryScene } from '../src/try-page/say.ts';
/** Processor time of this process, in ms: what others do on the PC does not count, slow code does. */
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

const pins = '{"inputs":[],"outputs":[{"name":"Taps","kind":"number","value":0},{"name":"Word","kind":"text","value":""}],"events":["Tapped"]}';
const project = (nodes: Record<string, { use: string; set?: Record<string, Value> }>, wires: unknown[] = []): Project => ({ format: 1, name: 'P', root: { nodes: Object.fromEntries(Object.entries(nodes).map(([k, n]) => [k, { at: [0, 0], ...n }])), wires }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } }) as unknown as Project;
const visit = { visit: 7, now: 5, runs: { 0: { id: 0, part: 'root', since: 0 } }, pucks: {} } as unknown as Visit;
const whole = { format: 1, now: 0, visit: 1, nextRun: 100, runs: { 0: { id: 0, part: 'root', node: null, parent: null, since: 0 } }, machines: {}, channels: {}, pucks: {} } as unknown as Visit;
// A message crosses a port in a turn of the loop, not in a time: after a stall the timer of `ms` comes first. So: the time, and then some turns.
const wait = async (ms = 60) => { await new Promise(q => setTimeout(q, ms)); for (let k = 0; k < 4; k++) await new Promise(q => setImmediate(q)); };

test('a fault names the line of the author, and a file by its own name', () => {
  assert.deepEqual(tidy('code:root/code-a', 'x is not defined (code-a/scene.js, line 12)'), { text: 'x is not defined (line 12)', line: 12 });
  assert.deepEqual(tidy('code:root/code-a', 'bad (code-a/other-scene.js, line 3)'), { text: 'bad (other-scene.js, line 3)' });
  assert.deepEqual(tidy('assets/s', 'bad'), { text: 'assets/s: bad' });
});
test('code is new when its text, its pins or its size are; a size means nothing on the table', () => {
  const c = { space: '3D' as const, code: 'a', pins: '', width: 100, height: 50 };
  assert.equal(signOf(c), signOf({ ...c })); assert.notEqual(signOf(c), signOf({ ...c, code: 'b' })); assert.notEqual(signOf(c), signOf({ ...c, pins: 'x' })); assert.notEqual(signOf(c), signOf({ ...c, width: 101 }));
  assert.equal(signOf({ ...c, space: 'Table' }), signOf({ ...c, space: 'Table', width: 101 }));
});
test('small pictures in one: none lies on another, and what does not fit waits', () => {
  const boxes = [[60, 20], [60, 40], [30, 40], [200, 30], [10, 500]].map(([width, height]) => ({ width: width!, height: height! })), p = pack(boxes, 100, 200);
  assert.equal(p.at[4], null);
  const put = p.at.flatMap((a, i) => (a ? [{ ...a, ...boxes[i]! }] : []));
  assert.equal(put.length, 4);
  for (const a of put) { assert.ok(a.x + a.width <= p.width && a.y + a.height <= p.height); for (const b of put) assert.ok(a === b || a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y); }
});
test('the page of the closed test is not believed', () => {
  const scene = { use: 'artlux/three@1', space: '3D', code: '', width: 1, height: 1, inputs: [], outputs: [{ name: 'Height', kind: 'number', value: 0 }], events: [] } as unknown as TryScene;
  assert.deepEqual(readTried(null, scene), { ok: false, problems: [{ text: 'The test ended without a word.' }] });
  const r = readTried({ ok: true, problems: [{ text: 'a', line: -1 }, { text: 5 }, { text: 'b', line: 2 }], png: btoa('<script>'), outputs: { Height: 2, Other: 1 } }, scene);
  assert.deepEqual(r, { ok: true, problems: [{ text: 'a' }, { text: 'b', line: 2 }], outputs: { Height: 2 } });
  assert.deepEqual(readTried({ ok: true, outputs: { Height: 'x' } }, scene).outputs, {});
  assert.equal(readTried({ ok: 'yes' }, scene).ok, false);
});
test('a page can only say what its node has', () => {
  const p = project({ a: { use: 'artlux/three@1', set: { Pins: pins } }, b: { use: 'artlux/lfo@1' } });
  assert.deepEqual(goodGave(p, visit, { run: 0, node: 'a', values: { Taps: 3, Word: 5, More: 1 } }), { Taps: 3 });
  assert.equal(goodGave(p, visit, { run: 0, node: 'b', values: { Value: 1 } }), null);
  assert.equal(goodGave(p, visit, { run: 9, node: 'a', values: { Taps: 3 } }), null);
  assert.equal(goodGave(p, visit, { run: 0, node: 'constructor', values: { Taps: 3 } }), null);
  // A menu: which item a finger chose, and nothing else.
  const m = project({ a: { use: 'artlux/button-ring@1', set: { Items: 'A\nB' } } }); assert.deepEqual(goodGave(m, visit, { run: 0, node: 'a', values: { Chosen: 'A', 'Chosen Number': 7 } }), { Chosen: 'A' }); assert.equal(goodGave(m, visit, { run: 0, node: 'a', values: { Chosen: 4 } }), null);
  assert.equal(goodPress(p, visit, { run: 0, node: 'a', pin: 'Tapped' }), true); assert.equal(goodPress(p, visit, { run: 0, node: 'a', pin: 'Taps' }), false);
});
test('several pictures in the scene of the table are added; what it needs drawn', () => {
  const s = (run: number): Picture => ({ kind: 'scene', run, node: 'n' });
  assert.deepEqual(weigh([s(1), { kind: 'mix', a: s(1), b: s(2), amount: 0.25 }]).seen.map(x => [x.run, x.weight]), [[1, 1], [2, 0.25]]);
  const ref = { kind: 'ref', of: 'entity', run: 0, node: 'g' } as unknown as Value;
  const p = project({ t: { use: 'artlux/table@1' }, a: { use: 'artlux/three@1', set: { Pins: pins } }, b: { use: 'artlux/three@1', set: { Pins: pins } } }, [{ from: ['a', 'Taps'], to: ['x', 'In'] }]);
  const w = wantedByTable(p, visit, { '0/t': { '3D Scene': [ref], Background: null } } as never);
  assert.deepEqual(w, { values: [[ref]], keys: ['0/a'], later: [] }); assert.deepEqual(wantedByTable(p, visit, { '0/t': { '3D Scene': null, Background: s(3) } } as never).values, [s(3)], 'a flat picture is drawn for it too'); assert.equal(refsIn([ref, null] as never).length, refsIn(ref).length);
});

test('can a finger touch something in a picture: through filters and groups, not when it is off, and no ring goes round for ever', () => {
  const d = (node: string, use: string, i: Record<string, unknown> = {}) => [`0/${node}`, { run: 0, node, use: `artlux/${use}@1`, in: i, set: {}, since: 0 }] as const, at = (node: string, kind = 'ref') => ({ kind, of: 'layer', run: 0, node }), all = (...l: ReturnType<typeof d>[]) => new Map(l) as never;
  const under = [d('blur', 'blur-fx', { Picture: { kind: 'mix', amount: 0.5, a: null, b: at('r', 'scene') } }), d('r', 'renderer-2d', { Layers: [at('c'), at('g')] }), d('c', 'circle'), d('g', 'group-2d', { Layers: [at('t')] })];
  assert.equal(canTouch(all(...under, d('t', 'touch-2d')), '0/blur'), true); assert.equal(canTouch(all(...under, d('t', 'touch-2d', { Enabled: false })), '0/blur'), false); assert.equal(canTouch(all(...under), '0/blur'), false); assert.equal(canTouch(all(), '0/x'), false);
  assert.equal(canTouch(all(d('f', 'feedback-fx', { Picture: at('b', 'scene') }), d('b', 'blend-fx', { Picture: at('f', 'scene'), 'Picture 2': at('f', 'scene') })), '0/f'), false);
});

test('a stop of the graphics card: the shader changed last goes back to its last good text; a page that was still silent blames nobody', async () => {
  let t = 0; const said: { text: string; node?: string | undefined }[][] = [];
  const link = createStudioLink({ files: { list: async () => [], read: async () => new Uint8Array() }, now: () => t, problems: p => said.push(p) });
  const page = () => { const c = new MessageChannel(), got: Record<string, any>[] = []; c.port2.onmessage = e => { got.push(e.data); }; link.connect(c.port1 as never); return { got, close: () => c.port2.close(), say: (m: object) => c.port2.postMessage({ session: got[0]!.session, ...m }), codes: () => got.filter(m => m.kind === 'image').flatMap(m => m.changed).map(d => d.set.Code) }; };
  let state = startFrame();
  const image = (Code: string) => { const p = project({ s: { use: 'artlux/shader@1', set: { Code } } }); link.project(p, { width: 100, height: 50 }); link.look(0, 's'); const f = evaluateFrame(p, registry, whole, state, { t, orders: [], pucks: [], touches: [] }); state = f.state; link.image({ visit: whole, pucks: [], room: { t } as never, values: f.values }); };
  let a: ReturnType<typeof page> | undefined, b: typeof a, c: typeof a;
  try {
    link.start({ strict: false }); a = page(); image('good'); await wait();
    assert.deepEqual(a.codes(), ['good']);
    a.say({ kind: 'drawn', n: 1, waiting: [] }); t += 5000; await wait(); image('bad'); await wait(); assert.deepEqual(a.codes(), ['good', 'bad']);
    a.say({ kind: 'card' }); await wait();
    b = page(); await wait(); image('bad'); await wait();
    assert.deepEqual(new Set(b.codes()), new Set(['good'])); assert.match(said.at(-1)!.find(x => x.node === 's')!.text, /too heavy/);
    b.say({ kind: 'drawn', n: 1, waiting: [] }); await wait(); image('better'); await wait(); assert.equal(b.codes().at(-1), 'better'); assert.equal(said.at(-1)!.length, 0);
    // Another project, and the page dies before it has said a word: it was still busy with the one before.
    link.start({ strict: false }); c = page(); image('innocent'); link.lost(); await wait(); assert.deepEqual(said.at(-1), []);
  } finally { link.stop(); for (const x of [a, b, c]) x?.close(); }
});

/** One list thirty times in a list, and that one again: small in memory, without an end on a wire. */
const shared = (deep: number): unknown => { let v: unknown = [1]; for (let k = 0; k < deep; k++) v = Array(30).fill(v); return v; };
test('what travels has an end: lists that hold one another are refused quickly, also many small ones together', () => {
  const p = project({ a: { use: 'artlux/three@1', set: { Pins: '{"inputs":[],"outputs":[{"name":"L","kind":"list","value":[]}],"events":["Tapped"]}' } } }), at = cpu();
  for (const deep of [4, 6, 8]) {
    assert.equal(plain(shared(deep)), false); assert.equal(outOf(shared(deep), { name: 'L', kind: 'list' } as never), undefined);
    assert.equal(goodPress(p, visit, { run: 0, node: 'a', pin: 'Tapped', data: shared(deep) }), false); assert.deepEqual(goodGave(p, visit, { run: 0, node: 'a', values: { L: shared(deep) } }) ?? {}, {});
  }
  assert.equal(plain('x'.repeat(1e8)), false);
  const left = budget(300_000); let taken = 0; for (let k = 0; k < 1000; k++) if (plain(shared(2), left)) taken++;
  assert.ok(taken > 100 && taken < 400, `${taken}`); assert.ok(cpu() - at < 500);
  assert.equal(plain(shared(2)), true); assert.equal(plain(Array(20_000).fill(0.5)), true);
});

/** Pages that run what they may, until the loop in `bad` comes. Gives how many stops it took. */
function hunt(names: string[], bad: string[], after = 2000, most = 40) {
  let t = 0, stops = 0; const s = createSuspects(() => t), all = new Map(names.map(n => [n, null])), aside = () => s.list().map(x => x[0]);
  while (stops < most) {
    const held = new Set([...s.held(all), ...aside()]), runs = bad.some(b => !held.has(b));
    let ran = 0, next = false;
    while (!next && !(runs && ran >= after) && ran < 120_000) { t += 400; ran += 400; next = s.well(400, true); }
    if (next) continue;
    if (!runs) { assert.equal(s.looking, false); return { stops, aside: aside() }; }
    stops++; t += 5000; s.stopped(null, false, all);
  }
  return { stops, aside: aside() };
}
test('a loop that nobody names is found by leaving out: only the guilty one is set aside, wherever it stands', () => {
  const names = Array.from({ length: 9 }, (_, k) => `s${k}`);
  for (const bad of names) { const r = hunt(names, [bad]); assert.deepEqual(r.aside, [bad]); assert.ok(r.stops <= 8, `${bad}: ${r.stops} stops`); }
  assert.deepEqual(hunt(['only'], ['only']).aside, ['only']);
  // Two of them, and one that comes late: later than the first look, within the second.
  assert.deepEqual(hunt(names, ['s2', 's7']).aside.sort(), ['s2', 's7']);
  assert.deepEqual(hunt(['a', 'b'], ['b'], 12_000).aside, ['b']);
  // Later than that is not found: then nobody is blamed.
  assert.deepEqual(hunt(['a', 'b'], ['b'], 60_000, 12).aside, []);
});
test('named twice in a row is enough, a guess is not; another text is tried', () => {
  let t = 0; const s = createSuspects(() => t), c = (code: string) => ({ space: '2D' as const, code, pins: '', width: 1, height: 1 }), all = new Map([['a', c('1')], ['b', c('1b')]]);
  assert.equal(s.stopped('a', false, all), 'counts'); t += 6000; assert.equal(s.stopped('b', false, all), 'counts'); t += 6000; assert.equal(s.stopped('b', false, all), 'aside');
  assert.deepEqual(s.list().length, 1); s.keep(new Map([['a', c('1')], ['b', c('2')]])); assert.deepEqual(s.list(), []);
  // Seen while `a` was being loaded, but it was a timer of `b`: a is looked at first, alone, and is well.
  const g = createSuspects(() => t); g.stopped('a', true, all); t += 6000; assert.equal(g.stopped('a', true, all), 'looking'); assert.deepEqual(g.held(all), ['b']); assert.equal(g.well(5000, true), true); assert.deepEqual(g.held(all), ['a']);
  assert.equal(g.stopped(null, false, all), 'looking', 'once can be chance'); assert.equal(g.stopped(null, false, all), 'aside'); assert.equal(g.blamed, 'b');
});
/* When a process dies is chance: between two images nobody has a name, within one the code has. A search that a name ended began again each time, for ever and without a word. */
test('a page that dies again and again: with a name, without one or with a guess, in every order it is found, and a good one beside it is not blamed', () => {
  const orders = Array.from({ length: 3 ** 7 }, (_, i) => Array.from({ length: 7 }, (_, k) => ['none', 'name', 'guess'][Math.floor(i / 3 ** k) % 3]!));
  for (const names of [['bad'], ['bad', 'good'], ['good', 'bad'], ['x', 'good', 'bad', 'y']]) for (const order of orders) {
    let t = 1e6, deaths = 0, counts = 0; const s = createSuspects(() => t), all = new Map(names.map(n => [n, null])), say = `${names}: ${order}`;
    for (;;) {
      // Without the bad one the page is well, so the next part gets its turn.
      while (s.held(all).includes('bad')) { t += 5000; s.well(5000, true); }
      assert.ok(deaths < 10, `${say}: never found`);
      const how = order[deaths++ % order.length]!; t += 2000;
      const v = s.stopped(how === 'none' ? null : 'bad', how === 'guess', all, false);
      if (v === 'aside') { assert.deepEqual(s.list().map(x => x[0]), ['bad'], say); assert.ok(deaths > 1, 'never on one death alone'); break; }
      // After three that only count the page rests, and what is said then names no code.
      counts = v === 'counts' ? counts + 1 : 0; assert.ok(counts < 3, `${say}: it rests`);
    }
  }
});
test('what was found without proof is "perhaps", and gets another try: after 10 minutes, then 30, and with another text', () => {
  let t = 0; const s = createSuspects(() => t), all = new Map([['a', null]]), min = 60_000, die = () => { t += 6000; return s.stopped(null, false, all); };
  assert.deepEqual([die(), die(), die()], ['counts', 'looking', 'looking']); assert.equal(s.list().length, 0); assert.equal(die(), 'aside'); assert.match(s.list()[0]![1], /perhaps this code is the reason/);
  t += 9 * min; assert.equal(s.due(), false); t += min; assert.equal(s.due(false), false, 'a hand is there'); assert.equal(s.due(), true); assert.deepEqual(s.list(), []);
  // It was that one.
  assert.equal(die(), 'aside'); t += 29 * min; assert.equal(s.due(), false); t += 7 * min; assert.equal(s.due(false), true, 'but not for ever');
  // It was not: well for a minute, so the next stop begins from the start.
  t += 2 * min; assert.equal(die(), 'counts');
  // Its process has died twice while it ran: not proven either. No answer twice: that is a loop.
  const d = createSuspects(() => t); d.stopped('a', false, all, false); assert.equal(d.stopped('a', false, all, false), 'aside'); assert.match(d.list()[0]![1], /perhaps/); t += 11 * min; assert.equal(d.due(), true);
  const l = createSuspects(() => t); l.stopped('a', false, all); assert.equal(l.stopped('a', false, all), 'aside'); assert.match(l.list()[0]![1], /never came to an end/); t += 1000 * min; assert.equal(l.due(), false);
});

test('said once when it stops three times in 10 minutes and nobody knows why; gone after 10 quiet ones', () => {
  let t = 0; const min = 60_000, r = createRare(() => t, 'The page');
  // Too far apart, then near enough. While the search goes on it is counted, and not said.
  for (let k = 0; k < 6; k++) { t += 6 * min; assert.equal(r.stopped(false), false); }
  t += min; assert.equal(r.stopped(true), false); assert.equal(r.problems.length, 0); t += min; assert.equal(r.stopped(false), true); const said = r.problems;
  assert.match(said[0]!.text, /now and then: 3 times or more in 10 minutes/); assert.equal(said[0]!.level, 'warning'); assert.equal(said[0]!.node, undefined);
  for (let k = 0; k < 9; k++) { t += 9 * min; assert.equal(r.quiet(), false); assert.equal(r.stopped(false), false, 'not again'); assert.deepEqual(r.problems, said); }
  t += 10 * min - 1; assert.equal(r.quiet(), false); t++; assert.equal(r.quiet(), true); assert.deepEqual(r.problems, []); assert.equal(r.quiet(), false);
  // It begins from the start, also when the reason was found.
  assert.equal(r.stopped(false), false); assert.equal(r.stopped(false), false); assert.equal(r.clear(), false); assert.equal(r.stopped(false), false);
});

/** The link of the studio with shaders and a page that is played here. */
function bench(texts: Record<string, string>, more: Parameters<typeof project>[0] = {}) {
  let t = 0, state = startFrame(), dead = 0; const said: { text: string; node?: string | undefined }[][] = [[]], pages: { got: Record<string, any>[]; c: MessageChannel }[] = [];
  const link = createStudioLink({ files: { list: async () => [], read: async () => new Uint8Array() }, now: () => t, problems: p => said.push(p), dead: () => { dead++; } });
  const b = {
    link, texts, get dead() { return dead; }, get said() { return said.at(-1)!; }, get page() { return pages.at(-1)!; },
    open() { link.start({ strict: false }); state = startFrame(); },
    async load() { const c = new MessageChannel(), got: Record<string, any>[] = []; c.port2.onmessage = e => { got.push(e.data); }; pages.push({ got, c }); link.connect(c.port1 as never); await b.image(); },
    async image() { const p = project({ ...Object.fromEntries(Object.entries(texts).map(([k, Code]) => [k, { use: 'artlux/shader@1', set: { Code } }])), ...more }); link.project(p, { width: 100, height: 50 }); for (const k in texts) link.look(0, k); const f = evaluateFrame(p, registry, whole, state, { t, orders: [], pucks: [], touches: [] }); state = f.state; link.image({ visit: whole, pucks: [], room: { t } as never, values: f.values }); await wait(20); },
    say: (m: object) => { b.page.c.port2.postMessage({ session: b.page.got.findLast(x => x.kind === 'start')!.session, ...m }); return wait(20); },
    drawn: () => b.say({ kind: 'drawn', n: b.page.got.findLast(x => x.kind === 'image')!.n, waiting: [] }),
    codes: () => b.page.got.filter(m => m.kind === 'image').flatMap(m => m.changed).map(d => `${d.node} ${d.set.Code}`),
    go(ms: number) { t += ms; }, end() { link.stop(); for (const p of pages) p.c.port2.close(); },
  };
  return b;
}
test('a lost card: shaders that came with the project or drew well are not blamed; then it rests and says that it was the card', async () => {
  const b = bench({ a: 'A', b: 'B' }); try {
    b.open(); await b.load();
    for (let k = 1; k <= 3; k++) { await b.drawn(); b.go(2000); await b.say({ kind: 'busy', file: `0/${k % 2 ? 'a' : 'b'}` }); await b.say({ kind: 'card' }); assert.equal(b.dead, k); if (k < 3) await b.load(); }
    // The page that was given up speaks on until it is gone.
    await b.say({ kind: 'drawn', n: 1, waiting: [], problems: [{ level: 'error', text: 'The graphics card was lost.' }] });
    assert.equal(b.link.rests, true); assert.equal(b.said.length, 1); assert.match(b.said[0]!.text, /The graphics card gave up 3 times/); assert.doesNotMatch(b.said[0]!.text, /never/);
    b.link.again(); await b.load(); assert.equal(b.link.rests, false); assert.deepEqual(new Set(b.codes()), new Set(['a A', 'b B']));
  } finally { b.end(); }
});
test('a shader that ran at two losses in a row is set aside, and tried again once by itself; one edited long ago is not', async () => {
  const b = bench({ a: 'A', b: 'B' }); try {
    b.open(); await b.load(); await b.drawn(); b.go(5000); b.texts.b = 'B2'; await b.image(); await b.drawn(); b.go(20_000); await b.image(); await b.drawn(); await wait(900);
    for (let k = 0; k < 2; k++) { await b.say({ kind: 'busy', file: '0/a' }); await b.say({ kind: 'card' }); if (!k) assert.equal(b.said.length, 0); await b.load(); await b.drawn(); }
    assert.equal(b.said.length, 1); assert.equal(b.said[0]!.node, 'a'); assert.match(b.said[0]!.text, /once more in 60 seconds/); assert.deepEqual(new Set(b.codes()), new Set(['a ', 'b B2']));
    b.go(61_000); await wait(900); await b.image(); assert.ok(b.codes().includes('a A')); assert.equal(b.said.length, 0);
    // Too heavy again at once: now it waits for a hand.
    await b.say({ kind: 'card' }); assert.match(b.said[0]!.text, /when its code is another one, and when the project is opened again/); b.go(61_000); await wait(900); await b.load(); assert.equal(b.said.length, 1);
    await b.drawn(); b.link.again(); await b.image(); assert.ok(b.codes().includes('a A'));
  } finally { b.end(); }
});
test('a new page that nobody asked for is counted: a second HELLO, or the wish for one when nothing was edited', async () => {
  const b = bench({ a: 'A' }); try {
    for (const how of ['again', 'reload']) {
      b.open(); await b.load();
      for (let k = 0; k < 3; k++) { assert.equal(b.link.rests, false); await b.drawn(); if (how === 'again') await b.say({ kind: 'again' }); await b.load(); b.go(1000); }
      assert.equal(b.link.rests, true); assert.match(b.said[0]!.text, /The page that draws stopped 3 times/);
    }
  } finally { b.end(); }
});

test('a page that lives 32 s before each stop: the search ends, one calm message, nobody is blamed, the page goes on', async x => {
  x.mock.timers.enable({ apis: ['setInterval'] });
  const code = (Code: string) => ({ use: 'artlux/three@1', set: { Code } }), b = bench({ s: 'x' }, { a: code('1'), b: code('2') }), rare = () => b.said.filter(p => /now and then/.test(p.text));
  const starts = () => b.page.got.filter(m => m.kind === 'start');
  /** So long its images come and are drawn; when the search wants a new page, it gets one. */
  const lives = async (ms: number) => { for (let k = 0; k < ms; k += 600) { const was = b.dead; await b.image(); await b.drawn(); b.go(600); x.mock.timers.tick(400); if (b.dead > was) { await b.load(); k = 0; } } };
  try {
    b.open(); await b.load(); let first = 0;
    for (let k = 1; k <= 5; k++) {
      await lives(32_000); b.link.lost(); await b.load();
      assert.equal(starts().length, 1, 'no rest'); assert.deepEqual(starts()[0]!.aside, []);
      if (rare().length) first ||= k; assert.equal(rare().length, first ? 1 : 0);
    }
    assert.ok(first >= 3 && first <= 4, `said after ${first}`); assert.deepEqual(starts()[0]!.held, [], 'all of it runs'); assert.equal(rare()[0]!.node, undefined);
    assert.equal(b.said.some(p => /stopped 3 times/.test(p.text)), false);
    for (let k = 0; k < 10 * 60_000; k += 400) { b.go(400); x.mock.timers.tick(400); } assert.deepEqual(rare(), []);
  } finally { b.end(); }
});

test('the words of JavaScript say what to do here, and keep the words one can look up', () => {
  const p = (t: string, gap?: string) => plainly(t, gap);
  assert.equal(p('stage is not defined'), 'stage is not defined. Ask for it: make({ …, stage }).'); assert.equal(p('foo is not defined'), 'foo is not defined');
  assert.match(p('document is not defined'), /leave it out/); assert.match(p("Class constructor Mesh cannot be invoked without 'new'"), /new THREE\.Mesh/);
  assert.match(p("Cannot assign to read only property 'position' of object '#<Mesh>'"), /position\.set\(x, y, z\)/); assert.match(p('Unexpected reserved word'), /async function make/); assert.match(p('Missing initializer in const declaration'), /TypeScript/);
  assert.match(p('g.addAttribute is not a function'), /setAttribute/); assert.match(p("Cannot set properties of undefined (setting 'x')"), /before "\.x" is not there/);
  assert.equal(p('THREE.Foo is not a constructor', 'There is no THREE.Foo.'), 'THREE.Foo is not a constructor. There is no THREE.Foo.'); assert.equal(p('bad', 'There is no THREE.Foo.'), 'bad', 'only when it can be the reason');
});
test('what THREE has not is said and not refused', () => {
  const said: string[] = [], T = askedThree(THREE, x => said.push(x)) as unknown as Record<string, any>, last = (k: string) => { said.length = 0; const v = T[k]; assert.equal(v, (THREE as unknown as Record<string, unknown>)[k]); return said.join(); };
  assert.equal(last('Mesh'), ''); assert.ok(new T.Group() instanceof THREE.Group);
  assert.match(last('MeshStandartMaterial'), /Did you mean THREE\.MeshStandardMaterial\?/); assert.match(last('BoxBufferGeometry'), /THREE\.BoxGeometry now/); assert.match(last('OrbitControls'), /orbit\(/); assert.match(last('FlyControls'), /addon/); assert.match(last('UnrealBloomPass'), /glow/); assert.match(last('mergeGeometries'), /mergeShapes/); assert.match(last('GLTFLoader'), /assets\.gltf/);
  assert.match(last('Math'), /MathUtils/); assert.match(last('sRGBEncoding'), /colorSpace/); assert.match(last('TextureLoader'), /assets\.texture/); assert.equal(last('MathUtils'), '');
});
test('a colour of an input works as it is, and is still { r, g, b }', () => {
  taught(); taught();
  const c = tinted({ r: 1, g: 0.5, b: 0 }) as Tint, right = new THREE.Color().setRGB(1, 0.5, 0, THREE.SRGBColorSpace), hex = right.getHex(), give = c as unknown as THREE.Color;
  assert.deepEqual({ ...c }, { r: 1, g: 0.5, b: 0 }); assert.equal(JSON.stringify(c), '{"r":1,"g":0.5,"b":0}'); assert.deepEqual(structuredClone(c), { r: 1, g: 0.5, b: 0 }); assert.deepEqual(Object.keys(c), ['r', 'g', 'b']);
  assert.equal(new THREE.Color().setRGB(c.r, c.g, c.b, THREE.SRGBColorSpace).getHex(), hex, 'the old form');
  for (const x of [new THREE.Color(give), new THREE.Color().set(give), new THREE.Color().copy(give), new THREE.Color(0).lerp(give, 1), new THREE.Color().lerpColors(new THREE.Color(0), give, 1), new THREE.MeshBasicMaterial({ color: give }).color, new THREE.Color('white').multiply(give)]) assert.equal(x.getHex(), hex);
  assert.ok(right.equals(give)); assert.equal(new THREE.Color().copy(new THREE.Color(0x123456)).getHex(), 0x123456, 'every other colour as before');
  assert.equal(`${c}`, 'rgb(255 127.5 0)'); assert.equal(`${c.alpha(0.25)}`, 'rgb(255 127.5 0 / 0.25)'); assert.equal(`${c.alpha(1)}`, `${c}`); assert.equal(`${tinted({ r: 0, g: 2, b: -1, a: 0.5 })}`, 'rgb(0 255 0 / 0.5)'); assert.throws(() => c.alpha('x' as never), /0 to 1/);
  const l = tinted([{ r: 0, g: 0, b: 1 }, 3, 'x', [{ r: 0, g: 1, b: 0 }], { x: 1, y: 2 }, { r: 1, g: 1, b: 1, name: 'white' }, null]) as unknown[];
  assert.equal(`${l[0]}`, 'rgb(0 0 255)'); assert.equal(`${(l[3] as unknown[])[0]}`, 'rgb(0 255 0)'); assert.ok(!(l[4] instanceof Tint) && !(l[5] instanceof Tint)); assert.equal(l[1], 3);
  assert.equal(plain(l), true, 'and may be sent on'); assert.deepEqual(outOf(c, { name: 'C', kind: 'colour' }), { r: 1, g: 0.5, b: 0 });
});
test('what was given to an output, and an update that takes too long, in words', () => {
  assert.deepEqual([undefined, null, NaN, '3', [1], new THREE.Mesh(), () => 1].map(shortly), ['undefined', 'null', 'NaN', 'the text "3"', 'a list', 'a Mesh', 'a function']);
  const s = new Slow(); let n = 0; for (let i = 0; i < 11; i++) if (s.took(50)) n++; s.took(3); assert.equal(n, 0, 'one quick image, and it counts from the beginning');
  for (let i = 0; i < 100; i++) if (s.took(50)) n++; assert.equal(n, 1);
});
test('for a look a picture is drawn larger or smaller in its own shape, and never finer than anybody sees it', () => {
  const r2 = 'artlux/renderer-2d@1', four = { Width: 3840, Height: 2160, Size: 'Own' }, of = (set: Record<string, Value>, k: number, most?: number) => { const { Width, Height } = grownSet(r2, set, k, most); return [Width, Height]; };
  assert.deepEqual([of(four, 0.25), of(four, 2), of({}, 0.5), of(four, 1, 1568), of({ Width: 400, Height: 200 }, 1, 1568)], [[960, 540], [4096, 2304], [960, 540], [1568, 882], [400, 200]]);
  assert.equal(grownSet(r2, four, 1), four); const own = { Width: 3840, Height: 2160 }; assert.equal(grownSet('artlux/three@1', own, 0.25), own, 'code chose its size itself'); assert.equal(grownSet('artlux/lfo@1', {}, 0.25).Width, undefined);
  assert.deepEqual([ownSize(r2, four), ownSize(r2, {}), ownSize('artlux/three@1', own), ownSize('artlux/lfo@1', {})], [{ width: 3840, height: 2160 }, { width: 1920, height: 1080 }, null, null]);
});
