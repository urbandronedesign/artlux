// The library of widgets, from the palette to a visit: what one click adds is edits like any other, it works at once, and the check has nothing to say about it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, SHELVES, SWAPS, WIDGETS, libraryPins } from '@artlux/ix-contracts';
import type { Channel, Edit, GraphNode, Id, Part, Project, Value } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, checkProject } from '@artlux/ix-project';
import { handsOf, playFrame, shownPage, startPlay, TEST_TABLE, testFeet, touchable } from '@artlux/ix-play';
import type { Touchable } from '@artlux/ix-play';
import { addPuckUI, pagesOf } from '../../packages/ix-puck/src/design.ts';
import { create } from '../../packages/ix-puck/src/new.ts';
import { KINDS } from '../../packages/ix-puck/src/layout.ts';
import { arrange, doubts, thingsOf, touches } from '../../packages/ix-puck/src/layout.ts';
import { addKept, addWidget, isKept, keep, swap, whyNot } from '../../packages/ix-puck/src/widgets/add.ts';
import { OUTMOST } from '../../packages/ix-puck/src/widgets/room.ts';
import { sizeAt } from '../../packages/ix-puck/src/widgets/size.ts';
import { addStarter, STARTERS } from '../../packages/ix-puck/src/widgets/starters.ts';

const T = { w: 1660, h: 930 }, WORDS = Object.keys(WIDGETS).map(u => /\/(.+)@/.exec(u)![1]!);
function put(p: Project, edits: Edit[]): Project { const r = applyEdits(p, edits, libraryPins); if (!r.ok) assert.fail(`${JSON.stringify(edits[r.index])}: ${r.reason}`); return r.project; }
const said = (p: Project) => checkProject(p, libraryPins).map(x => `${x.level}: ${x.text}`), on = (p: Project, part: Id, page: string) => arrange(thingsOf(p, p.pucks[part]!.graph, page));
/** What the check says now and did not say before. */
const news = (a: Project, b: Project) => { const was = said(a); return said(b).filter(x => !was.includes(x)); };
/** A project with one puck UI that has one empty page. */
function clean(): { p: Project; part: Id; page: string } {
  const p = autumn(), bare: Project = { ...p, root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {} }, a = addPuckUI(bare), q = put(bare, a.edits), page = pagesOf(q.pucks[a.part]!.graph).names[0]!;
  return { p: put(q, on(q, a.part, page).map((t): Edit => ({ do: 'removeNode', graph: `puck:${a.part}`, id: t.node }))), part: a.part, page };
}
const none = { chosen: [], into: null };

test('every widget: a click and a drop are accepted, it is seen, and the check has nothing to say', () => {
  assert.equal(WORDS.length, 13);
  for (const word of WORDS) for (const at of [undefined, { x: 90, y: 60 }]) {
    const { p, part, page } = clean(), r = create(p, p.pucks[part]!, page, word, { ...none, things: [], at })!, q = put(p, r.edits), [t] = on(q, part, page);
    assert.equal(t!.node, r.id, word); assert.deepEqual(news(p, q), [], word); assert.deepEqual(said(q), [], word);
    if (at && t!.placed) assert.deepEqual([t!.x, t!.y], [90, 60], word);
    assert.deepEqual(doubts(on(q, part, page)), [], `${word}: a doubt at once`);
  }
});
test('a corner is pulled: it stays under the hand, out and in, as far as the widget can', () => {
  // In a column of text the height is what the words need: only its side can follow. Letters grow in half millimetres on both sides of a ring.
  const far: string[] = []; let slowest = 0;
  for (const word of WORDS) for (const look of word === 'gauge' || word === 'countdown' ? ['Ring', 'Round'] : ['']) {
    const { p: p0, part, page } = clean(), r = create(p0, p0.pucks[part]!, page, word, { ...none, things: [] })!; let p = put(p0, [...r.edits, ...(look === 'Round' ? [{ do: 'setSetting', graph: `puck:${part}`, id: r.id, name: 'Look', value: look } as Edit] : [])]);
    for (const by of [20, 20, -15]) {
      const [t] = on(p, part, page), ring = t!.band !== undefined, out = (t: ReturnType<typeof on>[number]) => (ring ? t.w / 2 + t.band! : Math.hypot(t.w, t.h) / 2), k = (out(t!) + by) / out(t!), want = ring ? { x: 0, y: out(t!) + by } : { x: t!.w / 2 * k, y: t!.h / 2 * k };
      const node = p.pucks[part]!.graph.nodes[r.id]!, a = performance.now(), size = sizeAt(p, t!, node, want)!; slowest = Math.max(slowest, performance.now() - a); p = put(p, [{ do: 'setSetting', graph: `puck:${part}`, id: r.id, name: 'Size', value: size }]);
      const now = on(p, part, page)[0]!, off = ring ? Math.abs(out(now) - out(t!) - by) : word === 'card' ? Math.abs(now.w / 2 - want.x) : Math.hypot(now.w / 2 - want.x, now.h / 2 - want.y), spec = libraryPins(node.use, node.set ?? {})!.set!.find(s => s.name === 'Size')!;
      // The name of these does not grow with them, so their form changes: the corner comes to the nearest point, a little beside the hand.
      if (off > (ring || word === 'card' ? 2 : 5.5) && size !== spec.max && size !== spec.min) far.push(`${word} ${look} ${by}: ${off.toFixed(1)} mm from the hand, Size ${size}`);
    }
  }
  assert.deepEqual(far, []); assert.ok(slowest < (process.env.CI ? 240 : 60), `${slowest.toFixed(0)} ms for one step of the hand`); assert.equal(sizeAt(autumn(), { node: 'x' }, { use: 'automata', at: [0, 0] }, { x: 1, y: 1 }), null);
});
test('all thirteen on one page, then on a page the author has placed: each has its own name, id and channel', () => {
  let { p, part, page } = clean(); for (const w of [...WORDS, ...WORDS]) p = put(p, addWidget(p, p.pucks[part]!, page, w).edits);
  const l = Object.values(p.pucks[part]!.graph.nodes).filter(n => Object.hasOwn(WIDGETS, n.use)), names = l.map(n => n.name); assert.equal(l.length, 26); assert.equal(new Set(names).size, 26, names.join()); const ch = l.map(n => n.set!.Channel).filter(Boolean); assert.equal(new Set(ch).size, ch.length); assert.equal(new Set(Object.values(p.channels).map(c => c.name)).size, ch.length);
});

/** Somebody comes: puts the puck down, and presses, turns and waits until nothing new is left to do. Returns the pages they saw. */
function visit(p: Project, part: Id): Set<string> {
  let t = 0, angle = 0; const touch = () => testFeet(1, 800, 450, angle); let { play, out } = startPlay(p, 0, { table: TEST_TABLE }); const seen = new Set<string>(), done = new Map<string, number>();
  const frame = (hands: object[] = []) => { t += 1000 / 60; ({ play, out } = playFrame(play, { t, hands: hands.map(h => ({ ...h, t })) as never, touch: touch() })); assert.deepEqual(out.problems, [], `${t} ms`); for (const r of Object.values(out.visit.runs)) { const s = r.part === `puck:${part}` && shownPage(p, out.visit, out.values, r); if (s) seen.add(s); } };
  for (let i = 0; i < 40; i++) frame();
  for (let n = 0; n < 42; n++) {
    const can = touchable(p, out.visit, out.values).filter(x => p.pucks[part]!.graph.nodes[x.node]).flatMap((x): [string, Touchable, Parameters<typeof handsOf>[2]][] => x.kind === 'items' ? (x.front ? [x.front] : x.items!).map(item => [`${x.node}/${item}`, x, { item }]) : x.kind === 'dial' ? [0, 0.7, 1].map(to => { const c = p.channels[x.channel!]!; return [`${x.node}/${to}`, x, { to: (c.min ?? 0) + to * ((c.max ?? 1) - (c.min ?? 0)) }]; }) : [[x.node, x, x.kind === 'toggle' ? { to: n % 2 === 0 } : x.kind === 'pad' ? { to: { x: 0.2, y: 0.9 } } : {}]]);
    // What was done least comes next; in between the puck is turned, and now and then they only wait.
    can.sort((a, b) => (done.get(a[0]) ?? 0) - (done.get(b[0]) ?? 0)); const next = can[0];
    if (next) { done.set(next[0], (done.get(next[0]) ?? 0) + 1); const h = handsOf(p, next[1], next[2]); if (typeof h === 'string') assert.fail(h); frame(h); }
    for (let i = 0; i < 40; i++) frame();
    for (let i = 0; i < 20; i++) { angle -= 1.8; frame(); }
    if (n % 7 === 6) for (let i = 0; i < 60 * 32; i++) frame();
  }
  return seen;
}
test('every starter, on an empty page: no doubt, no word of the check, and a visit reaches each of its pages', () => {
  assert.deepEqual(Object.keys(STARTERS), ['menu', 'quiz', 'hour', 'timer', 'story', 'gallery']);
  for (const which of Object.keys(STARTERS)) {
    const { p, part, page } = clean(), r = addStarter(p, p.pucks[part]!, page, which)!, q = put(p, r.edits); assert.equal(r.page, page); assert.deepEqual(said(q), [], which);
    const all = pagesOf(q.pucks[part]!.graph).names; for (const s of all) { assert.ok(on(q, part, s).length, `${which}: ${s} is empty`); assert.deepEqual(doubts(on(q, part, s)), [], `${which}, ${s}`); }
    assert.deepEqual([...visit(q, part)].sort(), [...all].sort(), which);
  }
});
test('every starter where something stands already: what was there stays, a door leads in and back out', () => {
  for (const which of Object.keys(STARTERS)) {
    const { p: p0, part, page } = clean(), p = put(p0, addWidget(p0, p0.pucks[part]!, page, 'toggle').edits), old = p.pucks[part]!.graph.nodes, q = put(p, addStarter(p, p.pucks[part]!, page, which)!.edits), g = q.pucks[part]!.graph; assert.deepEqual(said(q), [], which);
    for (const [id, n] of Object.entries(old)) if (n.use !== 'artlux/puck-page@1' && n.use !== 'automata') assert.deepEqual(g.nodes[id], n, which); assert.equal(on(q, part, page).length, 2, `${which}: a door`);
    const seen = visit(q, part); assert.deepEqual([...seen].sort(), [...pagesOf(g).names].sort(), which); assert.ok(seen.has(page));
  }
  // All six, one after the other, in one puck.
  let { p, part, page } = clean(); for (const which of [...Object.keys(STARTERS), 'menu']) p = put(p, addStarter(p, p.pucks[part]!, page, which)!.edits); assert.deepEqual(said(p), []); const names = pagesOf(p.pucks[part]!.graph).names; assert.equal(new Set(names).size, names.length);
});
test('a starter in the example, on its pages, and on a part whose PuckPage is gone', () => {
  const p = autumn(); for (const which of Object.keys(STARTERS)) for (const page of ['Menu', 'Light']) assert.deepEqual(news(p, put(p, addStarter(p, p.pucks.menu!, page, which)!.edits)), [], `${which} on ${page}`);
  for (const which of Object.keys(STARTERS)) { const { p, part, page } = clean(), g = p.pucks[part]!.graph, ui = Object.entries(g.nodes).filter(([, n]) => n.use === 'artlux/puck-page@1' || n.use === 'automata').map(([id]) => id), q = put(p, ui.map((id): Edit => ({ do: 'removeNode', graph: `puck:${part}`, id }))); for (const at of [page, '']) { const r = put(q, addStarter(q, q.pucks[part]!, at, which)!.edits), names = pagesOf(r.pucks[part]!.graph).names; assert.deepEqual(said(r), [], `${which} at "${at}"`); if (at === '') assert.equal(visit(r, part).size, names.length || 1, `${which} at "${at}"`); } }
});
test('another one of its family, and back: id, name, items, channel and wires stay', () => {
  const g = 'puck:menu', like = (p: Project) => { const n = p.pucks.menu!.graph.nodes.w!; return { name: n.name, items: n.set!.Items, channel: n.set!.Channel, wires: p.pucks.menu!.graph.wires.filter(w => w.from[0] === 'w' || w.to[0] === 'w').map(w => JSON.stringify(w)).sort() }; };
  let base = put(autumn(), [{ do: 'setChannel', id: 'pick', channel: { name: 'pick', kind: 'text', start: 'A', of: 'table', write: 'all' } satisfies Channel }, { do: 'addNode', graph: g, id: 'w', node: { use: 'artlux/radial-menu@1', name: 'Mine', at: [0, 900], set: { 'On Page': 'Menu', Items: 'A\nB\nC', Channel: 'pick' } } satisfies GraphNode }, { do: 'connect', graph: g, from: ['w', 'B'], to: ['out', 'Start'] }, { do: 'connect', graph: g, from: ['w', 'C'], to: ['out', 'Start'] }]);
  const was = like(base); assert.equal(was.wires.length, 2);
  for (const use of ['artlux/carousel@1', 'artlux/button-ring@1', 'artlux/radial-menu@1']) { const e = swap(base, base.pucks.menu!, 'w', use).edits; assert.ok(e.length); const q = put(base, e); assert.equal(q.pucks.menu!.graph.nodes.w!.use, use); assert.deepEqual(like(q), was, use); assert.deepEqual(news(autumn(), q), [], use); base = q; }
  for (const family of SWAPS) for (const a of family) for (const b of family) if (a !== b) { const { p, part, page } = clean(), word = /\/(.+)@/.exec(a)![1]!, r = create(p, p.pucks[part]!, page, word, { ...none, things: [] })!, q = put(p, r.edits), x = put(q, swap(q, q.pucks[part]!, r.id, b).edits); assert.deepEqual(said(x), [], `${a} to ${b}`); assert.equal(x.pucks[part]!.graph.nodes[r.id]!.set?.Channel, q.pucks[part]!.graph.nodes[r.id]!.set?.Channel); }
  assert.deepEqual(swap(base, base.pucks.menu!, 'w', 'artlux/gauge@1').edits, [], 'not of its family');
});
test('Keep as widget: once through a file, into another project, with its channels and what computes for it', () => {
  const { p, part, page } = clean(), full = put(p, addStarter(p, p.pucks[part]!, page, 'hour')!.edits), seen = on(full, part, page).map(t => t.node), k = keep(full, full.pucks[part]!, seen)!, file: unknown = JSON.parse(JSON.stringify(k)); assert.ok(isKept(file)); assert.deepEqual(file, k);
  assert.equal(Object.values(k.channels).length, 1); assert.ok(Object.values(k.nodes).some(n => n.use.includes('hour-to-value')), 'the node between them comes along');
  const other = autumn(), r = addKept(other, other.pucks.menu!, 'Light', file), q = put(other, r.edits); assert.deepEqual(news(other, q), []); assert.equal(r.ids.length, seen.length); assert.ok(r.ids.every(id => q.pucks.menu!.graph.nodes[id]!.set!['On Page'] === 'Light'));
  // Twice in one project: the same channel, new nodes.
  const again = put(q, addKept(q, q.pucks.menu!, 'Light', file).edits); assert.equal(Object.keys(again.channels).length, Object.keys(q.channels).length); assert.deepEqual(news(other, again), []);
  // A channel of the same id that is something else is left alone.
  const id = Object.keys(k.channels)[0]!, taken = put(p, [{ do: 'setChannel', id, channel: { name: 'other', kind: 'text', start: '', of: 'table', write: 'all' } }]), t = put(taken, addKept(taken, taken.pucks[part]!, page, file).edits); assert.equal(t.channels[id]!.kind, 'text'); assert.equal(Object.keys(t.channels).length, 2); assert.deepEqual(said(t).filter(x => !said(taken).includes(x)), []);
  // From the palette, by a click, as a widget of one's own.
  const c = create(p, p.pucks[part]!, page, `mine:${JSON.stringify(k)}`, { ...none, things: [] })!; assert.deepEqual(said(put(p, c.edits)), []);
  assert.equal(keep(full, full.pucks[part]!, []), null); assert.equal(keep(full, full.pucks[part]!, ['nobody']), null);
  for (const bad of [null, 3, [], {}, { ...k, format: 2 }, { ...k, nodes: {} }, { ...k, nodes: { a: null } }, { ...k, nodes: { a: { use: 'artlux/card@1' } } }, { ...k, wires: [1] }, { ...k, channels: { a: 1 } }]) { assert.equal(isKept(bad), false, JSON.stringify(bad)); assert.equal(create(p, p.pucks[part]!, page, `mine:${JSON.stringify(bad)}`, { ...none, things: [] }), null); }
});

// ── beside what the author has placed ───────────────────────────────
const SPOTS = [{ x: 0, y: -80 }, { x: 95, y: 0 }, { x: -85, y: -70 }, { x: 60, y: 100 }, { x: 0, y: -125 }], BOXES = ['button', 'slider', 'label', 'picture', 'toggle', 'xy-pad', 'badges', 'card'];
/** One thing of the author at a place of their own. */
function placedOne(word: string, at: { x: number; y: number }): { p: Project; part: Id; page: string; old: Id } { const { p, part, page } = clean(), r = create(p, p.pucks[part]!, page, word, { ...none, things: [], at })!; return { p: put(p, r.edits), part, page, old: r.id }; }
/** Judged here by `touches` alone, not by the code that looks for the place. */
const lies = (p: Project, part: Id, page: string, a: Id, b: Id) => { const l = on(p, part, page), x = l.find(t => t.node === a)!, y = l.find(t => t.node === b)!; return touches(x, y, 0.5); };
const setOf = (p: Project, part: Id, id: Id): Record<string, Value> => p.pucks[part]!.graph.nodes[id]!.set ?? {};
test('a new widget never lands on what the author has placed, or a word says that there is no room', () => {
  const bad: string[] = [], told: string[] = []; let pairs = 0, moved = 0, slowest = 0;
  for (const old of BOXES) for (const at of SPOTS) for (const word of [...WORDS, 'dial']) {
    const { p, part, page, old: o } = placedOne(old, at), was = on(p, part, page)[0]!, a = performance.now(), r = create(p, p.pucks[part]!, page, word, { ...none, things: on(p, part, page) })!; slowest = Math.max(slowest, performance.now() - a);
    const q = put(p, r.edits), now = on(q, part, page), me = now.find(t => t.node === r.id)!, name = `${word} beside ${old} ${at.x},${at.y}`; pairs++;
    if (lies(q, part, page, r.id, o)) (r.note ? told : bad).push(name); else assert.equal(r.note, undefined, name);
    assert.deepEqual([now.find(t => t.node === o)!.x, now.find(t => t.node === o)!.y], [was.x, was.y], `${name}: the author's thing has moved`); assert.deepEqual(news(p, q), [], name);
    if (setOf(q, part, r.id).Distance) { moved++; const d = setOf(q, part, r.id).Distance as number; assert.ok(me.w / 2 - me.band! >= d - 0.5 && me.w / 2 + me.band! <= OUTMOST + 0.5, `${name}: ${me.w / 2 - me.band!} for ${d}`); }
  }
  console.log(`# ${pairs} pairs, ${moved} by Distance, ${told.length} without room, slowest ${slowest.toFixed(0)} ms`);
  assert.deepEqual(bad, []); assert.ok(moved > 20, `${moved}: it proves nothing if nothing was in the way`);
  // The deepest one, behind the two highest that stand far out: a hand would not reach it.
  assert.deepEqual(told, ['carousel beside xy-pad 0,-125', 'carousel beside card 0,-125']);
});
test('no room: it is said, and it says on whom it lies', () => {
  // Cards from the hand to where nobody reaches: every ring crosses one of them.
  let { p, part, page } = clean(); for (const [x, y] of [[0, -80], [0, -125], [0, -170], [0, -215]] as const) p = put(p, create(p, p.pucks[part]!, page, 'card', { ...none, things: on(p, part, page), at: { x, y } })!.edits);
  for (const word of ['radial-menu', 'button-ring', 'carousel', 'dial', 'step-ring', 'gauge']) { const r = create(p, p.pucks[part]!, page, word, { ...none, things: on(p, part, page) })!; assert.match(r.note ?? '', /^No free place around the puck: ".+" lies on "A title/, word); assert.deepEqual(said(put(p, r.edits)), [], word); }
});
test('on every page: it finds a place that is free on each of them', () => {
  const p0 = autumn(), part = 'menu', pages = pagesOf(p0.pucks.menu!.graph).names; let p = p0; assert.ok(pages.length > 1);
  pages.forEach((page, i) => { p = put(p, create(p, p.pucks.menu!, page, 'card', { ...none, things: on(p, part, page), at: { x: 0, y: i ? -150 : -90 } })!.edits); });
  const r = addWidget(p, p.pucks.menu!, '', 'radial-menu'), q = put(p, r.edits); if (!r.note) for (const page of pages) for (const t of on(q, part, page)) if (t.node !== r.id && t.placed) assert.ok(!lies(q, part, page, r.id, t.node), `${page}: ${t.text}`);
});
test('another shape beside what the author has placed: it lies on nothing, and the first shape stands again where it stood', () => {
  const bad: string[] = [], told: string[] = [], back: string[] = []; let pairs = 0;
  for (const old of BOXES) for (const at of SPOTS) for (const family of SWAPS) for (const a of family) for (const b of family) if (a !== b) {
    const { p, part, page, old: o } = placedOne(old, at), r = create(p, p.pucks[part]!, page, /\/(.+)@/.exec(a)![1]!, { ...none, things: on(p, part, page) })!, q = put(p, r.edits), s = swap(q, q.pucks[part]!, r.id, b), x = put(q, s.edits), name = `${a} to ${b} beside ${old} ${at.x},${at.y}`; pairs++;
    if (lies(x, part, page, r.id, o)) (s.note ? told : bad).push(name);
    const y = put(x, swap(x, x.pucks[part]!, r.id, a).edits), [t, u] = [q, y].map(p => on(p, part, page).find(t => t.node === r.id)!); if (Math.abs(t!.w - u!.w) > 0.01 || (!r.note && lies(y, part, page, r.id, o))) back.push(`${name}: ${t!.w} then ${u!.w}`);
  }
  console.log(`# ${pairs} swaps`); assert.deepEqual(bad, []); assert.equal(told.length, 4); assert.ok(told.every(s => /to artlux\/carousel@1 beside (card|xy-pad) 0,-125/.test(s)), told.join('\n')); assert.deepEqual(back, []);
});
test('what another shape cannot show stays: signs, pictures, places are there again, and the file does not grow for ever', () => {
  const g = 'puck:menu', at = (p: Project) => p.pucks.menu!.graph.nodes.w!, films = [1, 2, 3].map(i => `pictures/${i}.jpg`);
  const make = (use: string, set: Record<string, Value>) => put(autumn(), [{ do: 'addNode', graph: g, id: 'w', node: { use, name: 'Mine', at: [0, 900], set } }]), to = (p: Project, ...uses: string[]) => uses.reduce((p, u) => put(p, swap(p, p.pucks.menu!, 'w', `artlux/${u}@1`).edits), p);
  const c = make('artlux/carousel@1', { 'On Page': 'Menu', Items: 'A\nB\nC', 'Picture 1': films[0]!, 'Picture 2': films[1]!, 'Picture 3': films[2]! });
  const b = to(c, 'button-ring'); assert.equal(at(b).set!['Picture 2'], films[1]); assert.deepEqual(news(c, b), [], 'nothing to say about what is not seen'); assert.deepEqual(at(to(b, 'carousel')), at(c));
  const signs = put(b, [{ do: 'setSetting', graph: g, id: 'w', name: 'Icon 2', value: 'Film' }]); let round = signs; for (let i = 0; i < 5; i++) round = to(round, 'radial-menu', 'carousel', 'button-ring'); assert.deepEqual(at(round), at(signs), 'five times around: not one setting more');
  // An item goes: what belongs to it goes too, seen or not. One is renamed, or moves up: its picture goes with it.
  const less = put(signs, [{ do: 'setSetting', graph: g, id: 'w', name: 'Items', value: 'B\nC' }]); assert.deepEqual([1, 2, 3].map(i => at(less).set![`Picture ${i}`]), [films[1], films[2], undefined]); assert.equal(at(less).set!['Icon 1'], 'Film');
  // Only of its family, and never by hand: nobody would see what they have set.
  assert.equal(applyEdits(b, [{ do: 'setSetting', graph: g, id: 'w', name: 'Picture 1', value: 'x.jpg' }], libraryPins).ok, false);
  for (const set of [{ 'Picture 4': 'x.jpg' }, { Middle: 3 }, { 'Picture 1': 7 }] as Record<string, Value>[]) assert.equal(applyEdits(autumn(), [{ do: 'addNode', graph: g, id: 'w', node: { use: 'artlux/button-ring@1', at: [0, 0], set: { Items: 'A\nB\nC', ...set } } }], libraryPins).ok, false, JSON.stringify(set));
  // A slider with a place of its own, an arc, a notch: each has settings that the others do not know.
  const d = make('artlux/dial@1', { 'On Page': 'Menu', Look: 'Slider', Place: { x: 90, y: -120 } }); assert.deepEqual(at(to(d, 'step-ring', 'arc-slider', 'dial')).set, at(d).set);
  const arc = make('artlux/arc-slider@1', { 'On Page': 'Menu', Middle: 200, Span: 90 }); assert.deepEqual(at(to(arc, 'step-ring', 'dial', 'arc-slider')).set, at(arc).set);
});
test('a kept widget and the channels of another project: never one of another kind, and other limits are said', () => {
  const { p, part, page } = clean(), full = put(p, create(p, p.pucks[part]!, page, 'arc-slider', { ...none, things: [] })!.edits), id = on(full, part, page)[0]!.node, k = keep(full, full.pucks[part]!, [id])!, [cid, c] = Object.entries(k.channels)[0]!;
  const into = (other: Channel | null, at = cid) => { const base = other ? put(p, [{ do: 'setChannel', id: at, channel: other }]) : p, r = addKept(base, base.pucks[part]!, page, k), q = put(base, r.edits); assert.deepEqual(said(q), []); return { note: r.note, q, uses: q.channels[setOf(q, part, r.ids[0]!).Channel as string]!, id: setOf(q, part, r.ids[0]!).Channel }; };
  assert.deepEqual([into(null).note, into(null).uses.name], [undefined, c.name]);
  const same = into({ ...c }, 'elsewhere'); assert.equal(same.id, 'elsewhere'); assert.equal(same.note, undefined);
  for (const at of [cid, 'elsewhere']) for (const kind of ['text', 'switch', 'colour'] as const) {
    const other: Channel = { name: c.name, kind, start: kind === 'text' ? '' : kind === 'switch' ? false : { r: 1, g: 1, b: 1 }, of: 'table', write: 'all' }, r = into(other, at);
    assert.notEqual(r.id, at, `${kind}: it took the channel of another kind`); assert.equal(r.uses.kind, 'number'); assert.notEqual(r.uses.name, c.name); assert.deepEqual(r.q.channels[at], other, 'the other one is as it was'); assert.match(r.note!, /another kind of channel.+its own/);
  }
  const wide = into({ ...c, max: 10, unit: 'm' }); assert.equal(wide.id, cid); assert.equal(wide.uses.max, 10, 'the project is not changed'); assert.match(wide.note!, /already: 0 to 10 m, not 0 to 1$/);
  assert.match(into({ ...c, of: 'puck' }).note!, /set up otherwise/);
});
test('what cannot be kept says why; a kept ring finds its place too', () => {
  const { p, part, page, old } = placedOne('card', { x: 0, y: -90 }), P = p.pucks[part]!, small = Object.keys(P.graph.nodes).find(id => P.graph.nodes[id]!.use === 'artlux/puck-page@1')!;
  assert.match(whyNot(P, [])!, /^Choose something/); assert.match(whyNot(P, ['gone'])!, /^Choose something/); assert.match(whyNot(P, [small])!, /^Only what one sees/); assert.equal(whyNot(P, [old]), null); assert.equal(whyNot(P, [small, old]), null);
  // The button and what it does never disagree.
  for (const ids of [[], ['gone'], [small], [old], [small, old]]) assert.equal(whyNot(P, ids) === null, keep(p, P, ids) !== null, ids.join());
  for (const word of ['radial-menu', 'button-ring', 'carousel', 'arc-label', 'arc-slider', 'step-ring', 'gauge', 'countdown']) {
    const { p: e, part: a, page: b } = clean(), m = put(e, create(e, e.pucks[a]!, b, word, { ...none, things: [] })!.edits), k = keep(m, m.pucks[a]!, [on(m, a, b)[0]!.node])!, r = addKept(p, P, page, k), q = put(p, r.edits); assert.equal(r.note, undefined, word); assert.ok(!lies(q, part, page, r.ids[0]!, old), word);
  }
});
test('the shelf Interface holds each node of a page once, and nothing else: the palette and the help follow it', () => {
  const uses = SHELVES.find(s => s.name === 'Interface')!.groups.flatMap(g => g.uses); assert.equal(new Set(uses).size, uses.length);
  assert.deepEqual([...uses].sort(), [...Object.keys(KINDS), 'artlux/puck-page@1'].sort()); for (const u of uses) assert.equal(LIBRARY[u]!.category, 'Interface', u);
  // Two things on one screen with one name: nobody would know which one they were told about.
  const names = uses.map(u => LIBRARY[u]!.name); for (const s of Object.values(STARTERS)) assert.ok(!names.includes(s.name), s.name);
});
