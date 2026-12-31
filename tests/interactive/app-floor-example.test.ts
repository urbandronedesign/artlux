// examples/interactive-floor, the pond: the script gives the files of the tree, nothing is wrong in them, the room has no table, and it plays with made-up people and fingers.
// What the two screens look like is not asked here: floor-example.cjs opens it in the app, and keeps pictures for one's own eyes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { libraryPins, type PeopleFacts, type Point, type Project, type Value } from '@artlux/ix-contracts';
import { drawn, nothingDrawn } from '@artlux/ix-graph';
import { playFrame, startPlay } from '@artlux/ix-play';
import { checkProject, openProject } from '@artlux/ix-project';
import { files } from '../../examples/interactive-floor/make-project.mts';

const dir = fileURLToPath(new URL('../../examples/interactive-floor/', import.meta.url));
/** A checkout on Windows may have other line ends: the words are what counts. */
const text = (f: string) => readFileSync(join(dir, f), 'utf8').replace(/\r\n/g, '\n');
const open = (): Project => { const o = openProject(Object.fromEntries(['project.json', 'channels.json', 'room.json'].map(f => [f, text(f)]))); assert.ok('project' in o, JSON.stringify(o)); return o.project; };

test('the pond: as its script writes it, whole, portable, and without a table', () => {
  for (const [f, written] of Object.entries(files)) assert.equal(text(f), written, `${f}: run examples/interactive-floor/make-project.mts again`);
  const listed = readdirSync(dir, { recursive: true }).map(f => String(f).replaceAll('\\', '/')).filter(f => /\.(json|svg)$/.test(f)).sort(); assert.deepEqual(listed, Object.keys(files).sort(), 'no file that the script does not write');
  assert.ok(Object.values(files).reduce((s, t) => s + t.length, 0) < 2_000_000);
  const p = open(); assert.deepEqual(checkProject(p, libraryPins, f => existsSync(join(dir, f))), []);
  assert.deepEqual(Object.values(p.room.outputs).map(o => [o.kind, o.name]), [['screen', 'Floor'], ['screen', 'Wall']]); assert.deepEqual(p.pucks, {}); assert.ok(Object.values(p.root.nodes).every(n => !/puck|artlux\/table@/.test(n.use)));
  for (const [id, n] of Object.entries(p.root.nodes)) assert.ok(n.use === 'artlux/note@1' || p.root.wires.some(w => w.from[0] === id || w.to[0] === id), `${id} has no purpose: no wire`);
  assert.deepEqual(Object.values(p.room.areas ?? {}).map(a => [a.name, a.kind, a.from, a.screens]), [['Floor', 'people', 'SOL', ['floor']], ['Wall', 'touch', 'MUR', ['wall']]]);
});

test('somebody walks, stands on each stone, three of them, a hand on the wall, and nobody for 20 s', () => {
  const p = open(); let { play, out } = startPlay(p, 0), t = 0, told = nothingDrawn();
  /** People by their place in the picture (1000 high, from the middle), as the area of the floor would give them. */
  const facts = (l: [id: number, x: number, y: number][]): PeopleFacts => ({ Floor: { width: 5.825, height: 3.125, heard: true, people: l.map(([id, x, y]) => ({ id, x: x * 0.003125, y: y * 0.003125, speed: 0, direction: 0 })) } });
  const go = (ms: number, l: [number, number, number][], finger?: Point) => { for (let i = 0; i < ms / 50; i++) { t += 50; ({ play, out } = playFrame(play, { t, touch: [], hands: [], people: facts(l), screens: { points: finger ? [{ id: 7, output: 'wall', ...finger }] : [], ups: [] } })); } };
  const value = (node: string, pin: string) => out.values[`0/${node}`]![pin], picture = () => value('shown', 'Value'), state = () => value('logic', 'State');
  /** What a node is told to draw, as the screens get it. */
  const told2d = (screen: 'ground' | 'front', node: string) => { const d = drawn(out.values, { values: [value(screen, 'Picture')!], keys: [] }, told, out.visit.now); told = d.state; const x = d.state.all.get(`0/${node}`); assert.ok(x, `${node} is drawn`); return x.in; };

  go(500, []); assert.deepEqual([picture(), state()], [0, 'Quiet']); assert.deepEqual(value('stones', 'Inside'), [false, false, false]); const calm = value('aside', 'Points') as Point[]; assert.equal(calm.length, 7); assert.deepEqual(calm, value('fishAt', 'Point'), 'with nobody there no fish is pushed');
  // A walker: a ring at their place, and the fish that is there swims aside.
  const fish = (value('fishAt', 'Point') as Point[])[0]!; go(300, [[1, fish.x + 30, fish.y]]); const at = value('who', 'Points') as Point[]; assert.equal(at.length, 1); assert.deepEqual(told2d('ground', 'rings').At, at, 'the ring is where they walk'); assert.deepEqual(told2d('ground', 'wake').At, at);
  const now = (value('aside', 'Points') as Point[])[0]!, would = (value('fishAt', 'Point') as Point[])[0]!; assert.ok(Math.hypot(now.x - at[0]!.x, now.y - at[0]!.y) > Math.hypot(would.x - at[0]!.x, would.y - at[0]!.y) + 50, 'the fish makes room');
  // Each stone: its own picture, only after half a second.
  const places = value('places', 'Point') as Point[]; assert.equal(places.length, 3);
  places.forEach((s, i) => {
    go(1500, []); const was = picture(); go(300, [[10 + i, s.x, s.y]]); assert.equal(picture(), was, 'whoever only walks past changes nothing');
    go(1500, [[10 + i, s.x, s.y]]); assert.deepEqual(value('stones', 'Inside'), places.map((_, k) => k === i)); assert.equal(picture(), i + 1); assert.equal(state(), ['Lilies', 'Moon', 'Fireflies'][i]);
    assert.ok((value('lit', 'Output') as number[])[i]! > 0.8, 'its light is on'); assert.equal(value('soften', 'To'), i + 1);
  });
  go(1500, []); assert.equal(picture(), 3, 'the picture stays when they step off');
  go(2000, places.map((s, i) => [20 + i, s.x, s.y])); assert.deepEqual([picture(), state()], [4, 'All three']);
  go(2000, []); go(1500, [[24, places[0]!.x, places[0]!.y]]); assert.equal(picture(), 1); go(1500, [[24, places[0]!.x, places[0]!.y], [25, places[1]!.x, places[1]!.y]]); assert.equal(picture(), 2, 'two on stones: the one who came last chooses');
  // A hand on the wall: rings at it, and a koi that comes.
  go(1000, [[20, places[0]!.x, places[0]!.y]], { x: 300, y: 100 }); assert.deepEqual(told2d('front', 'handRing').At, [{ x: 300, y: 100 }]); assert.deepEqual(told2d('front', 'tapRing').At, { x: 300, y: 100 });
  go(4000, [[20, places[0]!.x, places[0]!.y]]); const guest = value('come', 'Output') as Point; assert.ok(Math.hypot(guest.x - 300, guest.y - 100) < 120, JSON.stringify(guest)); assert.ok((value('here', 'Output') as number) > 0.9);
  // Somebody who only stands there holds the piece; nobody for 20 s: quiet.
  go(25_000, [[30, 700, -300]]); assert.notEqual(picture(), 0); assert.equal(value('rest', 'Active'), true);
  go(19_000, []); assert.notEqual(picture(), 0); go(2000, []); assert.deepEqual([picture(), state(), value('rest', 'Active')], [0, 'Quiet', false]); assert.ok((value('here', 'Output') as number) < 0.01);
});
