// What the puck designer does is ordinary edits: each one is accepted, undone and seen on the canvas like any other. The pages of the running piece follow.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins, pucksOf } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, checkProject } from '@artlux/ix-project';
import { changeProject, playFrame, startPlay, TEST_TABLE, testFeet, touchable } from '@artlux/ix-play';
import { addGroup, addPage, addPuckUI, addThing, automatic, copy, leadingTo, leadsTo, leadTo, locks, move, pagesOf, paste, placeAt, regroup, removePage, renameItem, renamePage, resize, snap } from '../../packages/ix-puck/src/design.ts';
import { create } from '../../packages/ix-puck/src/new.ts';
import { arrange, doubts, nearestSide, pageAngle, thingsOf } from '../../packages/ix-puck/src/layout.ts';
import { createGlide } from '../../packages/ix-puck/src/glide.ts';
import { laid, overlap, together } from '../../packages/ix-puck/src/pair.ts';
import { createShown } from '../../packages/ix-puck/src/shown.ts';
import type { Shown } from '../../packages/ix-puck/src/shown.ts';

const T = { w: 1660, h: 930 };
function put(p: Project, edits: Edit[]): Project { const r = applyEdits(p, edits, libraryPins); if (!r.ok) assert.fail(`${JSON.stringify(edits[r.index])}: ${r.reason}`); return r.project; }
const errors = (p: Project) => checkProject(p, libraryPins).filter(x => x.level === 'error').map(x => x.text);
const menu = (p: Project) => p.pucks.menu!, on = (p: Project, page: string, part = 'menu') => arrange(thingsOf(p, p.pucks[part]!.graph, page));

test('every new thing is there at once, and is no error', () => {
  let p = autumn(); const before = errors(p);
  for (const what of ['button', 'dial', 'slider', 'label', 'picture', 'button'] as const) { const { edits, id } = addThing(p, menu(p), 'Menu', what); p = put(p, edits); assert.ok(on(p, 'Menu').some(t => t.node === id)); assert.ok(!on(p, 'Light').some(t => t.node === id)); }
  assert.deepEqual(errors(p), before);
});
test('a first puck UI in an empty piece, then a second page', () => {
  let p: Project = { ...autumn(), root: { nodes: { table: { use: 'artlux/table@1', at: [400, 0], set: { Output: 'table' } } }, wires: [] }, pucks: {}, blocks: {} };
  const a = addPuckUI(p); p = put(p, a.edits); assert.deepEqual(errors(p), []); assert.deepEqual(pagesOf(p.pucks[a.part]!.graph).names, ['Menu']); assert.equal(p.root.wires.length, 1);
  const b = addPage(p.pucks[a.part]!); p = put(p, b.edits); assert.deepEqual(pagesOf(p.pucks[a.part]!.graph).names, ['Menu', 'Page 2']); assert.deepEqual(errors(p), []);
  const c = addPage(p.pucks[a.part]!); p = put(p, c.edits); assert.deepEqual(pagesOf(p.pucks[a.part]!.graph).names, ['Menu', 'Page 2', 'Page 3']);
  const button = Object.keys(p.pucks[a.part]!.graph.nodes).find(n => p.pucks[a.part]!.graph.nodes[n]!.use.includes('button'))!;
  assert.equal(leadsTo(p.pucks[a.part]!.graph, button), null); p = put(p, leadTo(p.pucks[a.part]!, button, 'Page 3')); assert.equal(leadsTo(p.pucks[a.part]!.graph, button), 'Page 3'); p = put(p, leadTo(p.pucks[a.part]!, button, 'Page 2')); assert.equal(leadsTo(p.pucks[a.part]!.graph, button), 'Page 2'); assert.deepEqual(errors(p), []);
  // And the running piece goes there.
  let { play, out } = startPlay(p, 0, { table: TEST_TABLE }), t = 0; const shown = createShown(), image = (hands: Parameters<typeof playFrame>[1]['hands'] = []) => { t += 1000 / 60; ({ play, out } = playFrame(play, { t, hands, touch: testFeet(1, 800, 400) })); return shown(p, out, T); };
  for (let i = 0; i < 40; i++) image(); const [s] = image(); assert.equal(s!.page, 'Menu'); image([{ t, kind: 'press', run: s!.run, node: button, pin: 'Pressed' }]); image(); assert.equal(image()[0]!.page, 'Page 2');
  assert.equal(image(), image(), 'nothing changed: the same object, and nothing is drawn');
  // A drag while it runs: the same run, the page moves at once.
  p = put(p, addThing(p, p.pucks[a.part]!, 'Page 2', 'button').edits); play = changeProject(play, p); image(); const run = image()[0]!.run, thing = image()[0]!.things[0]!; p = put(p, move(a.part, [thing], [thing.node], 40, 0)); play = changeProject(play, p); image(); const after = image()[0]!; assert.equal(after.run, run); assert.ok(Math.abs(after.things[0]!.x - thing.x - 40) < 0.1);
  p = put(p, leadTo(p.pucks[a.part]!, button, null)); assert.equal(leadsTo(p.pucks[a.part]!.graph, button), null); assert.deepEqual(errors(p), []);
});
test('a second puck UI is on the table too, for puck 2, and pushes nothing off', () => {
  let p: Project = { ...autumn(), root: { nodes: { table: { use: 'artlux/table@1', at: [400, 0], set: { Output: 'table' } } }, wires: [] }, pucks: {}, blocks: {} };
  const made = [1, 2].map(() => { const r = addPuckUI(p); p = put(p, r.edits); return Object.values(p.root.nodes).find(n => n.use === `puck:${r.part}`)!.puck; });
  assert.deepEqual(made, [undefined, 2]); assert.equal(p.root.wires.filter(w => w.to[0] === 'table' && w.to[1] === 'Puck UI').length, 2); assert.deepEqual(checkProject(p, libraryPins).filter(x => /puck/i.test(x.text)).map(x => x.text), []); assert.deepEqual(errors(p), []);
  p = put(p, addPuckUI(p).edits); assert.deepEqual(errors(p), []); assert.deepEqual(pucksOf(p), [1, 2, 3], 'a third one is for the puck to choose from'); p = put(p, addPuckUI(p).edits); assert.match(errors(p).join(), /choose a puck/, 'one more: the author says it');
});
test('a page is renamed with its things, and removed with them', () => {
  let p = autumn(); const before = errors(p), n = on(p, 'Light').length; p = put(p, renamePage(menu(p), 'Light', 'Lamp')); assert.deepEqual(pagesOf(menu(p).graph).names, ['Menu', 'Lamp']); assert.equal(on(p, 'Lamp').length, n);
  p = put(p, removePage(menu(p), 'Menu')); assert.deepEqual(pagesOf(menu(p).graph).names, ['Lamp']); assert.deepEqual(errors(p), before);
});
test('the first drag keeps the others where they were seen; back to automatic', () => {
  let p = autumn(); const was = on(p, 'Menu'), [a, b] = was; p = put(p, move('menu', was, [a!.node], 12, -30)); const now = on(p, 'Menu');
  assert.ok(Math.abs(now[0]!.x - a!.x - 12) < 0.1 && Math.abs(now[0]!.y - a!.y + 30) < 0.1 && Math.abs(now[1]!.x - b!.x) < 0.1); assert.ok(now.every(t => t.placed));
  p = put(p, automatic('menu', now, now.map(t => t.node))); assert.deepEqual(on(p, 'Menu').map(t => [t.x, t.y, t.placed]), was.map(t => [t.x, t.y, false]));
  const t = on(p, 'Menu')[0]!, k = 1.5; p = put(p, resize('menu', p, t, { x: t.w / 2 * k, y: t.h / 2 * k })); assert.ok(Math.abs(on(p, 'Menu')[0]!.h - 33) <= 1);
});
test('copy and paste: beside, on the page one looks at', () => {
  let p = autumn(); p = put(p, move('menu', on(p, 'Menu'), [], 0, 0)); const l = on(p, 'Menu'), r = paste(menu(p), 'Menu', JSON.parse(JSON.stringify(copy(menu(p).graph, l.map(t => t.node)))), l); assert.equal(r.ids.length, 2); p = put(p, r.edits); assert.equal(on(p, 'Menu').length, 4);
  p = put(p, paste(menu(p), 'Light', copy(menu(p).graph, ['start']), on(p, 'Light')).edits); assert.equal(on(p, 'Light').filter(t => t.text === 'Start').length, 1); for (const bad of [null, 3, { nodes: 4 }, { nodes: { a: 1 } }]) assert.deepEqual(paste(menu(p), 'Menu', bad, []).edits, []);
});
test('it catches the ring, 15°, and its neighbours', () => {
  const b = { w: 22, h: 22 }, o = { ...on(autumn(), 'Menu')[0]!, x: 80, y: -40, w: 22, h: 22 };
  const near = (r: { x: number; y: number }, x: number, y: number) => assert.ok(Math.hypot(r.x - x, r.y - y) < 0.01, `${r.x}, ${r.y}`);
  const at = (r: number, a: number) => [Math.sin(a * Math.PI / 180) * r, -Math.cos(a * Math.PI / 180) * r] as const;
  { const [x, y] = at(81, 46), [u, v] = at(80, 45), r = snap(b, x, y, []); near(r, u, v); assert.deepEqual(r.guides, [{ ring: 80 }, { ray: 45 }]); }
  { const r = snap(b, -70, -41, [o]); assert.equal(r.y, -40); assert.ok(r.guides.some(g => g.y === -40)); } { const r = snap(b, 1.5, 78.9, []); near(r, 0, 80); }
});
test('a group around two, another order, out of it and back; a drop on the page and into a group', () => {
  let p = autumn(); const before = errors(p), [a, b] = on(p, 'Menu').map(t => t.node) as [string, string], at = (id: string) => on(p, 'Menu').find(t => t.node === id)!, order = () => on(p, 'Menu').filter(t => !t.group).map(t => t.node);
  const g = addGroup(menu(p), 'Menu', 'Row', on(p, 'Menu'), [a, b]); p = put(p, g.edits); assert.deepEqual([at(a).in, at(b).in], [g.id, g.id]); assert.equal(at(a).y, at(b).y);
  p = put(p, regroup(menu(p), on(p, 'Menu'), [b], g.id, a)); assert.deepEqual(order(), [b, a]); assert.ok(at(b).x < at(a).x); assert.deepEqual(regroup(menu(p), on(p, 'Menu'), [g.id], g.id, null), [], 'not into itself');
  const d = create(p, menu(p), 'Menu', 'button', { things: on(p, 'Menu'), chosen: [], into: null, at: { x: at(g.id).x, y: at(g.id).y } })!; p = put(p, d.edits); assert.equal(at(d.id).in, g.id);
  const e = create(p, menu(p), 'Menu', 'button', { things: on(p, 'Menu'), chosen: [], into: null, at: { x: 120, y: 90 } })!; p = put(p, e.edits); assert.deepEqual([at(e.id).x, at(e.id).y], [120, 90]); assert.equal(create(p, menu(p), 'Menu', 'nonsense', { things: [], chosen: [], into: null }), null);
  p = put(p, placeAt('menu', on(p, 'Menu'), e.id, 90, 100)); assert.ok(Math.hypot(at(e.id).x - 100, at(e.id).y) < 0.1);
  p = put(p, regroup(menu(p), on(p, 'Menu'), [a], null, null)); assert.equal(at(a).in, undefined); assert.deepEqual(errors(p), before);
});
test('what stands in a hidden group cannot be touched', () => {
  let p = autumn(); const l = on(p, 'Menu').map(t => t.node), g = addGroup(menu(p), 'Menu', 'Row', on(p, 'Menu'), [l[0]!, l[1]!]); p = put(p, g.edits);
  const names = (p: Project) => { let { play, out } = startPlay(p, 0, { table: TEST_TABLE }); for (let i = 1; i < 40; i++) ({ play, out } = playFrame(play, { t: i * 1000 / 60, hands: [], touch: testFeet(1, 800, 400) })); return touchable(p, out.visit, out.values).map(t => t.node).sort(); };
  assert.deepEqual(names(p), [...l].sort()); assert.deepEqual(names(put(p, [{ do: 'setInput', graph: 'puck:menu', id: g.id, name: 'Show', input: { value: false } }])), []);
});

/** The piece at 60 images a second with two pucks, as the table draws it, with visitors at the bottom: what is shown, and where each thing is now. */
function two(p: Project) {
  let { play, out } = startPlay(p, 0, { table: TEST_TABLE }), t = 0, all: Shown[] = [], last = new Map<string, { x: number; y: number; seen: number }>(), most = 0;
  const shown = createShown(), glide = createGlide(), at = { 1: { x: 500, y: 465 }, 2: { x: 1300, y: 465 } }, held = new Set<number>(), key = (s: Shown) => `${s.run}/${s.page}${s.waits}`;
  const image = (hands: Parameters<typeof playFrame>[1]['hands'] = []) => {
    t += 1000 / 60; ({ play, out } = playFrame(play, { t, hands, touch: ([1, 2] as const).flatMap(k => testFeet(k, at[k].x, at[k].y)) })); all = shown(p, out, T, ['bottom'], { t, held });
    const now = new Map<string, { x: number; y: number; seen: number }>();
    for (const s of all) { glide.step(key(s), s.things, 1000 / 60, held.has(s.run)); for (const b of s.things) { const n = glide.at(key(s), b.node)!, k = `${key(s)}/${b.node}`, o = last.get(k); now.set(k, { x: n.x, y: n.y, seen: n.seen }); /* What goes far goes out, and comes in there. */ if (o?.seen && n.seen) most = Math.max(most, Math.hypot(n.x - o.x, n.y - o.y)); } }
    last = now; return all;
  };
  const rest = (n = 90) => { for (let i = 0; i < n; i++) image(); }, of = (k: 1 | 2) => all.find(s => s.puck === k)!, seen = (k: 1 | 2) => { const s = of(k); return s.things.map(b => ({ ...b, ...(({ x, y }) => ({ x, y }))(glide.at(key(s), b.node)!) })); };
  const lie = (k: 1 | 2) => ({ bare: [], at: at[k], angle: 0 }), apart = () => !overlap(seen(1), lie(1), seen(2), lie(2));
  return { at, held, image, rest, of, seen, apart, get most() { return most; }, get out() { return out; }, press: (k: 1 | 2, node: string) => image([{ t, kind: 'press', run: of(k).run, node, pin: 'Pressed' }]), again: () => createShown()(p, out, T, ['bottom']) };
}
test('one puck is carried past the other: nothing jumps, what lies stays, and at rest the pages are apart', () => {
  for (const light of [false, true]) {
    const w = two(autumn()); w.rest(); if (light) { w.press(1, 'light'); w.press(2, 'light'); w.rest(); assert.equal(w.of(1).page, 'Light'); }
    const first = JSON.stringify(w.seen(1)), own = JSON.stringify(w.seen(2));
    // 8 mm in each image, closely past it, and on: nobody's page changes its places.
    for (let i = 0; i <= 150; i++) { w.at[2] = { x: 1300 - i * 8, y: 375 }; w.image(); assert.equal(JSON.stringify(w.seen(1)), first); assert.equal(JSON.stringify(w.seen(2)), own); }
    // Back, and it is put down beside the first one, at several places; it trembles as a real one does.
    for (const [x, y] of [[640, 465], [500, 600], [420, 380], [590, 520]] as const) {
      const from = { ...w.at[2] }; for (let i = 1; i <= 40; i++) { w.at[2] = { x: from.x + (x - from.x) * i / 40, y: from.y + (y - from.y) * i / 40 }; w.image(); }
      w.rest(); assert.equal(w.of(1).waits, false, 'the first one stays'); if (!w.of(2).waits) assert.ok(w.apart(), `apart at ${x}, ${y}`);
      const plain = (l: Shown[]) => JSON.stringify(l.sort((a, b) => a.puck - b.puck).map(s => [s.puck, s.waits, s.things])); assert.equal(plain([...w.again()]), plain([w.of(1), w.of(2)]), 'the same after a restart');
      const still = w.of(1).things; for (let i = 0; i < 60; i++) { w.at[2] = { x: x + Math.sin(i * 2.3) * 0.8, y: y + Math.cos(i * 1.7) * 0.8 }; w.image(); assert.equal(w.of(1).things, still, 'trembling moves nothing'); }
    }
    // It goes away again: the first page is as it was.
    w.at[2] = { x: 1300, y: 465 }; w.rest(120); assert.equal(JSON.stringify(w.seen(1)), first); assert.ok(w.most <= 3, `${w.most} mm in one image`); assert.ok(w.most > 1, 'something did move');
  }
});
test('nothing moves under a finger, and its press counts', () => {
  const w = two(autumn()); w.rest(); const run = w.of(1).run, was = JSON.stringify(w.seen(1)); w.held.add(run);
  w.at[2] = { x: 600, y: 420 }; for (let i = 0; i < 90; i++) { w.image(); assert.equal(JSON.stringify(w.seen(1)), was); }
  w.press(1, 'light'); w.held.delete(run); w.rest(); assert.equal(w.of(1).page, 'Light'); assert.ok(w.of(2).waits || w.apart()); assert.ok(w.most <= 3);
});

// ── what loses work, and what is not as one sees it ─────────────────
type Set = Record<string, unknown>;
const btn = (y: number, name: string, set: Set = {}, more: Set = {}) => ({ use: 'artlux/button@1', name, at: [0, y], set: { 'On Page': 'Menu', ...set }, ...more });
const grp = (y: number, Layout: string, set: Set = {}) => ({ use: 'artlux/group@1', name: 'Group', at: [0, y], set: { 'On Page': 'Menu', Layout, ...set } });
/** A puck UI with one page and only these on it. */
function page(nodes: Set): Project {
  const p = structuredClone(autumn()), g = p.pucks.menu!.graph;
  p.pucks.menu!.graph = { nodes: { page: { use: 'artlux/puck-page@1', at: [600, 0], in: { Page: { value: 'Menu' } } }, out: g.nodes.out!, ...nodes }, wires: [{ from: ['page', 'Puck UI'], to: ['out', 'Puck UI'] }] } as typeof g;
  return p;
}
const abc = (In?: string) => ({ a: btn(0, 'One', In ? { In } : {}), b: btn(100, 'Two', In ? { In } : {}), c: btn(200, 'Three and more', In ? { In } : {}) });
const spots = (p: Project) => Object.fromEntries(on(p, 'Menu').map(t => [t.node, [Math.round(t.x), Math.round(t.y)]]));

test('a copied group brings all that stands in it, at any depth, and only the group is chosen then', () => {
  let p = page({ o: grp(-90, 'Free', { Place: { x: 90, y: 0 } }), r: grp(-50, 'Row', { In: 'o' }), a: btn(0, 'One', { In: 'r' }), b: btn(100, 'Two', { In: 'r' }), c: btn(200, 'Three', { In: 'o', Place: { x: 0, y: 40 } }), d: btn(300, 'Alone') });
  const clip = JSON.parse(JSON.stringify(copy(menu(p).graph, ['o']))); assert.deepEqual(Object.keys(clip.nodes), ['a', 'b', 'c', 'o', 'r']);
  const r = paste(menu(p), 'Menu', clip, on(p, 'Menu')); assert.equal(r.ids.length, 1); p = put(p, r.edits);
  const { nodes } = menu(p).graph, of = (id: string) => Object.keys(nodes).filter(n => nodes[n]!.set?.In === id); assert.equal(of(r.ids[0]!).length, 2); const row = of(r.ids[0]!).find(n => nodes[n]!.use === 'artlux/group@1')!; assert.deepEqual(of(row).map(n => nodes[n]!.name).sort(), ['One', 'Two']);
  // Cut and pasted on another page: nothing is lost.
  p = put(p, ['o', 'r', 'a', 'b', 'c'].map(id => ({ do: 'removeNode', graph: 'puck:menu', id }))); p = put(p, paste(menu(p), 'Menu', clip, on(p, 'Menu')).edits); assert.equal(on(p, 'Menu').length, 11);
});
test('what is locked is not changed, nor what stands in it; a group with something locked in it is not removed', () => {
  const p = page({ g: grp(-50, 'Row'), ...abc('g'), h: grp(250, 'Row'), d: btn(300, 'Four', { In: 'h' }), e: btn(400, 'Five') }), l = on(p, 'Menu');
  assert.deepEqual(locks(l, []), { still: [], stays: [] }); assert.deepEqual(locks(l, ['g']).still, ['g', 'a', 'b', 'c']); const { still, stays } = locks(l, ['d']); assert.deepEqual(still, ['d']); assert.deepEqual([...stays].sort(), ['d', 'h']);
});
test('a hidden thing takes no room, on the page of the designer as on the table; it does not get a place either', () => {
  for (const L of [null, 'Row', 'Stack', 'Ring']) {
    const nodes = { ...(L && { g: grp(-50, L) }), ...abc(L ? 'g' : undefined) }; (nodes.b as Set).in = { Show: { value: false } };
    const p = page(nodes), all = laid(thingsOf(p, menu(p).graph, 'Menu')); assert.equal(all.length, L ? 4 : 3, 'the tree still has it');
    let { play, out } = startPlay(p, 0, { table: TEST_TABLE }); for (let i = 1; i < 40; i++) ({ play, out } = playFrame(play, { t: i * 1000 / 60, hands: [], touch: testFeet(1, 830, 465) }));
    const seen = createShown()(p, out, T)[0]!.things; for (const t of seen) { const d = all.find(o => o.node === t.node)!; assert.ok(Math.hypot(d.x - t.x, d.y - t.y) < 0.01, `${L} ${t.node}`); }
    if (!L) assert.ok(!JSON.stringify(move('menu', all, ['a'], 5, 0)).includes('"b"'));
  }
});
test('the preview of a place and the table say the same everywhere', () => {
  const cases: Record<string, Project> = { auto: page(abc()), placed: page({ a: btn(0, 'One', { Place: { x: -60, y: -70 } }), b: btn(100, 'Two', { Place: { x: 60, y: -70 } }), c: btn(200, 'Three', { Place: { x: 0, y: 90 } }) }), ring: page({ g: grp(-50, 'Ring'), ...abc('g') }), arc: page({ g: grp(-50, 'Arc'), ...abc('g') }), row: page({ g: grp(-50, 'Row'), ...abc('g') }), stack: page({ g: grp(-50, 'Stack', { Place: { x: 80, y: 0 } }), ...abc('g') }), free: page({ g: grp(-50, 'Free', { Place: { x: 20, y: 10 } }), a: btn(0, 'One', { In: 'g', Place: { x: 60, y: -60 } }), b: btn(100, 'Two', { In: 'g', Place: { x: -90, y: 0 } }) }), dial: page({ d: { use: 'artlux/dial@1', name: 'Hour', at: [0, 0], set: { 'On Page': 'Menu', Channel: 'hour' } }, ...abc() }) };
  for (const [name, p] of Object.entries(cases)) {
    const { play, out } = startPlay(p, 0, { table: TEST_TABLE }); let now = { play, out }; for (let i = 1; i < 40; i++) now = playFrame(now.play, { t: i * 1000 / 60, hands: [], touch: testFeet(1, 800, 450) });
    for (let i = 0; i < 150; i++) {
      const at = { x: 36 + ((i * 7919) % 15880) / 10, y: 36 + ((i * 104729) % 8580) / 10 }, side = nearestSide(at, T), f = { ...now.out, pucks: now.out.pucks.map(q => ({ ...q, at })) };
      // Exactly to the side: a page that looks left is turned by 90°, not by something near it.
      const angle = pageAngle('Nearest side', { angle: 0, turned: 0 }, side); assert.equal(angle % 90, 0);
      assert.deepEqual(createShown()(p, f, T)[0]!.things.map(t => [t.node, t.x, t.y, t.w]), together([{ bare: thingsOf(p, menu(p).graph, 'Menu'), at, angle }], T)[0]!.things.map(t => [t.node, t.x, t.y, t.w]), `${name} at ${at.x}, ${at.y}`);
    }
  }
});
test('free groups in each other: what stands in them goes with them, and stays when a new group is made', () => {
  let p = page({ o: grp(-100, 'Free', { Place: { x: 100, y: 0 } }), i: grp(-50, 'Free', { In: 'o', Place: { x: 10, y: 0 } }), a: btn(0, 'One', { In: 'i', Place: { x: 5, y: 60 } }), b: btn(100, 'Two', { In: 'o', Place: { x: 5, y: -60 } }) });
  assert.deepEqual([spots(p).a, spots(p).b], [[115, 60], [105, -60]]);
  p = put(p, move('menu', on(p, 'Menu'), ['o'], 50, 0)); assert.deepEqual([spots(p).a, spots(p).b], [[165, 60], [155, -60]]); p = put(p, move('menu', on(p, 'Menu'), ['i'], 0, 20)); assert.deepEqual([spots(p).a, spots(p).b], [[165, 80], [155, -60]]);
  // Out of both, it stays where one sees it.
  p = put(p, regroup(menu(p), on(p, 'Menu'), ['a'], null, null)); assert.deepEqual(spots(p).a, [165, 80]);
  const free = () => page({ f: grp(-60, 'Free', { Place: { x: 40, y: 0 } }), a: btn(0, 'One', { In: 'f', Place: { x: 0, y: 80 } }), b: btn(100, 'Two', { In: 'f', Place: { x: 50, y: 80 } }) });
  for (const L of ['Row', 'Free'] as const) { let q = free(); const was = spots(q), r = addGroup(menu(q), 'Menu', L, on(q, 'Menu'), ['a', 'b']); q = put(q, r.edits); const now = spots(q); assert.equal(menu(q).graph.nodes[r.id]!.set!.In, 'f'); assert.ok(Math.abs((now.a![0]! + now.b![0]!) / 2 - (was.a![0]! + was.b![0]!) / 2) <= 12 && Math.abs(now.a![1]! - was.a![1]!) <= 1, `${L}: ${JSON.stringify([was, now])}`); }
});
test('an arrow on what has no place of its own changes nothing at all', () => {
  for (const L of ['Row', 'Ring']) { const p = page({ g: grp(-50, L), a: btn(0, 'One', { In: 'g' }), c: btn(200, 'Three') }); assert.deepEqual(move('menu', on(p, 'Menu'), ['a'], 1, 0), []); }
  const p = page({ d: { use: 'artlux/dial@1', at: [0, 0], set: { 'On Page': 'Menu', Channel: 'hour' } }, c: btn(200, 'Three') }); assert.deepEqual(move('menu', on(p, 'Menu'), ['d'], 1, 0), []); assert.equal(move('menu', on(p, 'Menu'), ['c'], 1, 0).length, 1);
});

test('each item of a menu leads somewhere, and takes that with it under another name', () => {
  let p = autumn(); const r = create(p, menu(p), 'Menu', 'radial-menu', { things: on(p, 'Menu'), chosen: [], into: null })!; p = put(p, r.edits); p = put(p, [{ do: 'setSetting', graph: 'puck:menu', id: r.id, name: 'Items', value: 'One\nTwo\nThree' }]);
  const to = (pin: string) => leadsTo(menu(p).graph, r.id, pin), go = (pin: string, page: string | null) => { p = put(p, leadTo(menu(p), r.id, page, pin)); };
  go('One', 'Light'); go('Two', 'Light'); assert.deepEqual(['One', 'Two', 'Three'].map(to), ['Light', 'Light', null]);
  assert.ok(leadingTo(menu(p).graph, 'Light').includes('Two'));
  // Two events on one word: the other one keeps it.
  const w = menu(p).graph.wires.find(w => w.from[1] === 'One')!; p = put(p, [{ do: 'connect', graph: 'puck:menu', from: [r.id, 'Three'], to: w.to }]);
  if (menu(p).graph.wires.some(x => x.from[1] === 'One' && x.to[1] === w.to[1])) { go('Three', null); assert.equal(to('One'), 'Light'); assert.equal(to('Three'), null); }
  go('Two', null); assert.equal(to('Two'), null); go('One', 'Light');
  p = put(p, renameItem(p, menu(p), r.id, 'One', ' First ') as Edit[]); assert.equal(menu(p).graph.nodes[r.id]!.set!.Items, 'First\nTwo\nThree'); assert.equal(to('First'), 'Light');
  assert.match(renameItem(p, menu(p), r.id, 'Two', 'First') as string, /twice/); assert.match(renameItem(p, menu(p), r.id, 'Two', 'a/b') as string, /cannot have/); assert.deepEqual(renameItem(p, menu(p), r.id, 'Two', '  '), []);
  // A channel that begins with this item goes on beginning with it.
  p = put(p, [{ do: 'setChannel', id: 'which', channel: { name: 'which', kind: 'text', start: 'Two', of: 'table', write: 'all' } }, { do: 'setSetting', graph: 'puck:menu', id: r.id, name: 'Channel', value: 'which' }]); p = put(p, renameItem(p, menu(p), r.id, 'Two', 'Second') as Edit[]); assert.equal(p.channels.which!.start, 'Second');
  assert.deepEqual(errors(p), errors(autumn()));
});
test('a new row stands on nothing, wherever the things were', () => {
  for (const [a, b, c] of [[[-120, 0], [120, 0], [0, -70]], [[-100, -80], [100, -80], [0, -80]], [[0, 90], [0, -90], [90, 0]]] as const) for (const layout of ['Row', 'Stack'] as const) {
    let p = autumn(); const ids = ['x1', 'x2', 'x3'];
    p = put(p, [...Object.keys(menu(p).graph.nodes).filter(i => menu(p).graph.nodes[i]!.set?.['On Page'] === 'Menu').map((id): Edit => ({ do: 'removeNode', graph: 'puck:menu', id })), ...[a, b, c].map(([x, y], i): Edit => ({ do: 'addNode', graph: 'puck:menu', id: ids[i]!, node: { use: 'artlux/button@1', name: `Button ${i}`, at: [0, 400 + i * 96], set: { 'On Page': 'Menu', Place: { x: x || 0.1, y } } } }))]);
    p = put(p, addGroup(menu(p), 'Menu', layout, on(p, 'Menu'), ['x1', 'x2']).edits); assert.deepEqual(doubts(on(p, 'Menu')).map(d => d.text), [], `${layout} ${a} ${b}`);
  }
});
