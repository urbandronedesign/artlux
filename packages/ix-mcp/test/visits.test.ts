// Visits with people and hands, in a room with a floor, a wall for hands and no table: what a visit tries as it will be, what the rehearsal finds, and the way home of a floor.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { HEARS_SENSOR, libraryPins } from '@artlux/ix-contracts';
import type { Project, Room } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { createTools } from '../src/index.ts';
import { people } from '../src/people.ts';
import { firstAct, makeRest } from '../src/rest.ts';
import { spots } from '../src/visit.ts';
import { Desk, empty, freeze } from './help.ts';

const area = (name: string, kind: 'people' | 'touch', screen: string) => ({ name, kind, from: '', screens: [screen], place: { by: 'numbers', width: 5.825, height: 3.125, x: 0, y: 0, turn: 0, mirror: false } });
const screen = (name: string) => ({ kind: 'screen', name, width: 1920, height: 1080 });
const room = (floor = 'Floor'): Project => ({ ...empty(), room: { format: 1, outputs: { floor: screen(floor), wall: screen('Wall') }, areas: { floor: area(floor, 'people', 'floor'), wall: area('Wall', 'touch', 'wall') } } as unknown as Room });

/** Every answer of these tests: none of them may speak of what this room does not have. */
const said: string[] = [];
const listen = (d: Desk) => { const call = d.tools.call.bind(d.tools); d.tools.call = async (name, args, signal) => { const r = await call(name, args, signal); said.push(r.text); return r; }; return d; };
after(() => { assert.ok(said.length > 20); for (const t of said) assert.doesNotMatch(t, /\b(table|puck)s?\b/i, t); });
const made = async (edits: unknown[], p = room()) => { const d = listen(new Desk(p)); if (edits.length) await d.edit(edits); return d; };
const run = (d: Desk, ...script: object[]) => d.ok('simulate', { script });
const check = (d: Desk, wish = '') => d.ok('check', { visits: true, wish });

const add = (id: string, use: string, more: object = {}) => ({ do: 'addNode', id, use: `artlux/${use}@1`, ...more });
const wire = (from: string, to: string) => ({ do: 'connect', from, to });
const story = (arrows: [string, string, object][], id = 'logic') => ({ do: 'addNode', graph: 'root', id, node: { use: 'automata', name: 'Story time', machine: { first: 'rest', states: { rest: { name: 'Rest' }, story: { name: 'Story' } }, arrows: arrows.map(([from, to, when], i) => ({ id: `a${i}`, from, to, when })) } } });
const zone = (more: object = {}) => add('zone', 'trigger-zone', { in: { At: { x: 0, y: 0 }, Width: 200, Height: 200, ...more } });
/** Somebody stands in the middle, a story begins. */
const stands = (...more: object[]) => [zone(), story([['rest', 'story', { word: 'came' }]]), wire('zone.Comes', 'logic.came'), ...more];
const drawn = (from: string) => [add('dot', 'circle'), add('sheet', 'renderer-2d'), add('out', 'screen'), wire(from, 'dot.At'), wire('dot.Layer', 'sheet.Layers'), wire('sheet.Picture', 'out.Picture')];

test('every node that hears the sensor is reached by a visit, alone in the room', async () => {
  for (const use of HEARS_SENSOR) {
    const d = await made([{ do: 'addNode', id: 'x', use }]), t = await run(d, { wait: 0.5 }, { look: true, values: ['root/x'] }, { person: 'ana', at: [0, 0] }, { down: 'h', at: [0, 0] }, { wait: 1 }, { look: true, values: ['root/x'] });
    // A node that gives nothing but a picture says how many are in it.
    if (/^artlux\/tracking-picture@/.test(use)) { assert.match(t, /root\/x: 1 person in its picture/); assert.match(await check(d), /Only a picture follows who is there/); continue; }
    const seen = [...t.matchAll(/^ *root\/x: (?=.*=)(.*)$/gm)].map(m => m[1]!);
    assert.ok(seen.length >= 2 && seen[0] !== seen.at(-1), `${use}\n${t}`);
  }
});

test('a look tells who is on the floor, whose hand is on the wall, and what each zone says', async () => {
  const d = await made([zone(), add('who', 'people')]), t = await run(d, { person: 'ana', at: [-300, 100] }, { person: 'ben', at: [200, 0] }, { down: 'cleo', at: [0, 0] }, { look: true });
  assert.match(t, /on the floor: ana at -300, 100, ben at 200, 0\n/); assert.match(t, /on the wall: cleo at 0, 0\n/); assert.match(t, /root\/zone: nobody is inside/);
  assert.match(await run(d, { person: 'ana', at: [0, 0] }, { wait: 1 }, { look: true }), /root\/zone: somebody is inside/);
  // Silence of the logic: the count is told, and where it goes.
  const e = await made([add('who', 'people'), ...drawn('who.Points')]), u = await run(e, { person: 'ana' }); assert.match(u, /root\/who: Count = 1, wired to dot\.At/);
});

test('a floor may have any name: Where takes its name in any case, or its id', async () => {
  for (const where of ['Sol', 'sol', 'floor', undefined]) {
    const d = await made([add('who', 'people', { set: { Where: 'Sol' } })], room('Sol')), t = await run(d, { person: 'ana', at: [0, 0], ...(where && { where }) }, { look: true, values: ['root/who'] });
    assert.match(t, /Count = 1\b/, `${where}\n${t}`);
  }
  // A room without areas has one floor for every name. Nobody has said that it watches, so its words are not judged here.
  const bare = new Desk({ ...empty(), room: { format: 1, outputs: { floor: screen('Floor') } } as unknown as Room }); await bare.edit([add('who', 'people', { set: { Where: 'Sol' } })]);
  assert.match(await run(bare, { person: 'ana' }, { look: true, values: ['root/who'] }), /Count = 1\b/);
});

test('a hand on a wall is a finger and a point at once', async () => {
  const d = await made([add('touch', 'touches', { set: { Where: 'wall' } }), add('who', 'people', { set: { Where: 'Wall' } })]);
  const t = await run(d, { tap: [100, 50], hold: 2 }, { wait: 0.5 }, { look: true, values: ['root/touch', 'root/who'] }, { wait: 3 }, { look: true, values: ['root/touch', 'root/who'] });
  assert.match(t, /a finger at 100, 50 on the wall/); assert.match(t, /on the wall: one at 100, 50/);
  assert.match(t, /root\/touch: [^\n]*Count = 1\b/); assert.match(t, /root\/who: [^\n]*Count = 1\b/); assert.match(t, /root\/touch: [^\n]*Count = 0\b/); assert.match(t, /root\/who: [^\n]*Count = 0\b/);
  // A tap that leaves at once is a tap for the touch nodes.
  const e = await made([add('touch', 'touches', { set: { Where: 'wall' } }), add('n', 'counter'), wire('touch.Tapped', 'n.Up')]);
  assert.match(await run(e, { tap: [0, 0] }, { wait: 0.3 }, { look: true, values: ['root/n'] }), /root\/n: [^\n]*= 1\b/);
});

test('what a visit refuses, each with its nearest right move', async () => {
  const d = await made([add('who', 'people'), add('touch', 'touches', { set: { Where: 'wall' } })]), no = (...script: object[]) => d.no('simulate', { script });
  assert.match(await no({ tap: [0, 0], where: 'floor' }), /a floor feels no finger[^\n]*"person"/);
  assert.match(await no({ person: 'ana', where: 'cellar' }), /There is: /);
  assert.match(await no({ tap: [900, 0] }), /beside the wall\. "at" is from \[-889, -500\] to \[889, 500\]/);
  assert.match(await no({ person: 'ana', at: [0, 600] }), /beside the floor/);
  assert.match(await no({ down: 'a' }), /units of the picture/);
  assert.match(await no({ press: 'root/touch' }), /\{"tap": \[0, 0\], "where": "Wall"\}/);
  assert.match(await (await made([])).no('simulate', { script: [{ person: 'ana' }] }), /no node hears who is on the floor\. Add People, or a zone, first\./);
  const crowd = await run(d, ...Array.from({ length: 31 }, (_, i) => ({ person: `p${i}` })), { look: true, values: ['root/who'] });
  assert.match(crowd, /30 people at once are the most/); assert.match(crowd, /Count = 30\b/);
});

test('a story that stays for ever is a fault that names it; a way back ends the fault and every word of nothing', async () => {
  const stuck = await check(await made(stands()), 'somebody stands in the middle and a story begins');
  assert.match(stuck, /REHEARSED: 1 fault\./); assert.match(stuck, /After everybody has left, "Story time" stays in "Story" for ever\. Give it an arrow back, such as \{"do":"makeRest"\}\./);
  assert.match(stuck, /Played on a copy: one person through 1 zone; two people at once; all left\./); assert.match(stuck, /NOT TRIED: real people and a real sensor\./);
  const idle = [add('rest', 'idle', { set: { Seconds: 20 } }), { do: 'addArrow', machine: { graph: 'root', node: 'logic' }, arrow: { id: 'back', from: 'story', to: 'rest', when: { word: 'nobody' } } }, wire('rest.Goes Idle', 'logic.nobody'), wire('zone.Inside', 'rest.Somebody')];
  const t = await check(await made(stands(...idle)), 'somebody stands in the middle and a story begins');
  assert.match(t, /no fault found/, t); assert.doesNotMatch(t, /no state[^\n]*changes/, t);
});

test('the leaving of a zone is a way home: Goes, and Goes Out of a zone behind People', async () => {
  const back = { do: 'addArrow', machine: { graph: 'root', node: 'logic' }, arrow: { id: 'back', from: 'story', to: 'rest', when: { word: 'gone' } } };
  for (const edits of [stands(back, wire('zone.Goes', 'logic.gone')),
    [add('who', 'people'), add('zone', 'hit-zone'), wire('who.Points', 'zone.Points'), story([['rest', 'story', { word: 'came' }]]), wire('zone.Goes In', 'logic.came'), back, wire('zone.Goes Out', 'logic.gone')]]) {
    const d = await made(edits); assert.deepEqual(people(d.now).filter(h => h.key.startsWith('home')), []);
    assert.equal(makeRest(d.now, {})?.edits.some(e => e.do === 'addArrow') ?? false, false);
  }
  // Without it the hint is there.
  assert.equal(people((await made(stands())).now).filter(h => h.key.startsWith('home')).length, 1);
});

test('a zone in a corner, or whose middle comes by a wire, is found by walking there', async () => {
  const count = [add('n', 'counter'), wire('zone.Comes', 'n.Up')];
  assert.match(await check(await made([zone({ At: { x: -889, y: -500 } }), ...count])), /no fault found\. Played on a copy: one person through 1 zone/);
  const by = await check(await made([zone(), add('there', 'point-join', { in: { X: 500, Y: 300 } }), wire('there.Point', 'zone.At'), ...count]));
  assert.match(by, /no fault found\. Played on a copy: one person through 15 places/, by);
});

test('a zone that nobody can reach is a fault; one that asks for many is not', async () => {
  const count = [add('n', 'counter'), wire('zone.Comes', 'n.Up')];
  assert.match(await check(await made([zone({ At: { x: 3000, y: 0 } }), ...count])), /Nobody can bring "TriggerZone" to life: it changes nothing anywhere on the floor\./);
  assert.doesNotMatch(await check(await made([zone({ 'People Needed': 6 }), ...count])), /Nobody can bring/);
});

test('a state that comes and goes at the edge of a zone is a fault, and not with the usual waits', async () => {
  const back = [{ do: 'addArrow', machine: { graph: 'root', node: 'logic' }, arrow: { id: 'back', from: 'story', to: 'rest', when: { word: 'gone' } } }, wire('zone.Goes', 'logic.gone')];
  const edits = (waits: object) => [zone(waits), story([['rest', 'story', { word: 'came' }]]), wire('zone.Comes', 'logic.came'), ...back];
  assert.match(await check(await made(edits({ 'In After': 0, 'Out After': 0 }))), /"Story time"|Story[^\n]*begins and ends within half a second at the edge of "TriggerZone": give the zone In After 0\.3 and Out After 0\.5\./);
  assert.doesNotMatch(await check(await made(edits({}))), /half a second/);
});

test('hands on a wall are tried there', async () => {
  const d = await made([add('zone', 'trigger-zone', { set: { Where: 'Wall' }, in: { At: { x: 200, y: 0 } } }), add('n', 'counter'), wire('zone.Comes', 'n.Up')]), t = await check(d);
  assert.match(t, /Played on a copy: one hand on 1 place; two hands at once; all hands gone\./, t); assert.match(t, /NOT TRIED: real people and a real sensor; real hands on the wall\./);
});

test('the chat finishes a floor piece: the words for a floor, and Idle hears of people', async () => {
  const chat = () => { let now: Project | null = null, n = 0; const p = freeze(room()), tools = createTools({ project: () => p, adds: () => 'talk', decided: () => 'waiting', propose: (e, _w, on) => { const r = applyEdits(on, e, libraryPins); if (!r.ok) return r; now = r.project; return { ok: true, id: `p${++n}` }; } }); return { tools, made: () => now! }; };
  const a = chat(), r = await a.tools.call('edit', { edits: [add('who', 'people'), ...drawn('who.Points')] }); assert.equal(r.isError, false, r.text);
  const t = (await a.tools.finish!('Quand on marche sur le sol, une lumière suit les personnes et les accompagne'))!; said.push(t);
  assert.match(t, /"Avance sur le sol" is seen/, t);
  const p = a.made(), idle = Object.keys(p.root.nodes).find(k => p.root.nodes[k]!.use === 'artlux/idle@1')!, into = p.root.wires.find(w => w.to[0] === idle && w.to[1] === 'Somebody')!;
  assert.equal(p.root.nodes[into.from[0]]!.use, 'artlux/threshold@1'); assert.ok(p.root.wires.some(w => w.from[0] === 'who' && w.from[1] === 'Count' && w.to[0] === into.from[0]));
  assert.ok(!Object.values(p.root.nodes).some(n => n.use === 'artlux/touches@1'));
});

test('a floor comes before a wall in the invitation; hands alone get the words of the wall', async () => {
  const floor = (await made(stands())).now; assert.equal(firstAct(floor), 'floor');
  // Also beside a block with touch nodes that nobody plays.
  const unplayed = { ...floor, blocks: { b: { name: 'B', graph: { nodes: { t: { use: 'artlux/touches@1', at: [0, 0] } }, wires: [] }, inputs: [], outputs: [] } } } as unknown as Project;
  assert.equal(firstAct(unplayed), 'floor');
  const hands = (await made([add('who', 'hands'), ...drawn('who.Points')])).now; assert.equal(firstAct(hands), 'wall');
  assert.equal(firstAct((await made([add('who', 'people')])).now), null);
  // A zone's own switch tells Idle who is there.
  const r = makeRest(floor, { text: 'Step onto the floor' })!; assert.ok(r.edits.some(e => e.do === 'connect' && e.from[0] === 'zone' && e.from[1] === 'Inside' && e.to[1] === 'Somebody'), JSON.stringify(r.edits));
});

test('no word of a second one to put down something where there is nowhere to put it', async () => {
  const d = new Desk(empty()); await d.edit([{ do: 'setOutput', id: 'table', output: { kind: 'table', name: 'Table', widthMm: 1600, heightMm: 800 } }, { do: 'makePuck', name: 'Menu', puck: 1, things: [{ use: 'button', name: 'Go' }] }]);
  assert.ok(people(d.now).some(x => x.key === 'alone 2'));
  assert.ok(!people({ ...d.now, room: room().room }).some(x => x.key === 'alone 2'));
});
test('one picture over two screens, side by side or folded: a visit walks on all of it, not on the size of one screen', () => {
  const p = room(), wide = (picture: object) => { const q = structuredClone(p) as any; for (const k of ['floor', 'wall']) q.room.outputs[k].picture = picture; q.room.areas.floor.screens = ['floor', 'wall']; return spots(q)[0]!; };
  assert.equal(spots(p)[0]!.wide, 889); assert.equal(wide({ width: 3840, height: 1080 }).wide, 1778); assert.equal(wide({ width: 1920, height: 2160 }).wide, 444);
});
