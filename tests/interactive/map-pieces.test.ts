// Several objects under one projector: what the editor makes of them, as edits of a real project.
import '../../packages/ix-map/test/hook.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Mapping, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, checkProject, openProject, pinsOfNode, saveProject } from '@artlux/ix-project';
import { playFrame, startPlay } from '@artlux/ix-play';
import { frameToEngine, startMemory, toEngine } from '@artlux/ix-engine';
import type * as M from '../../packages/ix-map/src/mapping.ts';
import type * as P from '../../packages/ix-map/src/pieces.ts';
const { flat, setEdge } = await import('../../packages/ix-map/src/mapping.ts') as typeof M;
const { addPiece, asMapping, editsFor, hidePiece, removePiece, renamePiece } = await import('../../packages/ix-map/src/pieces.ts') as typeof P;

const bent: Mapping = setEdge({ cornerPin: { tl: [0.1, 0.1], tr: [0.6, 0.05], br: [0.65, 0.9], bl: [0.05, 0.8] }, gamma: 1.4 }, 'left', 0.2);
const wall = (p: Project) => p.room.outputs.wall as M.Screen;
const does = (p: Project, c: P.Change): Project => { const r = applyEdits(p, editsFor('wall', wall(p), c), libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const into = (p: Project) => p.root.wires.filter(w => w.to[0] === 'wall').map(w => `${w.from.join('.')} > ${w.to[1]}`), pins = (p: Project) => pinsOfNode(p, 'root', 'wall', libraryPins)!.in.map(x => x.name);
const wire = (p: Project, pin: string) => { const from = p.root.wires.find(w => w.to[0] === 'side')!.from, r = applyEdits(p, [{ do: 'connect', graph: 'root', from, to: ['wall', pin] }], libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };

test('+ and away again: the screen is what it was, to the letter, and its wire never left', () => {
  const p = does(autumn(), { mapping: bent }), before = into(p); assert.equal(before.length, 1);
  const two = does(p, addPiece(wall(p))!); assert.deepEqual(pins(two), ['Picture 2', 'Picture']); assert.deepEqual(into(two), before); assert.deepEqual(asMapping(wall(two), 'Picture'), bent); assert.deepEqual(wall(two).mapping, { ...flat(), gamma: 1.4 });
  assert.deepEqual(checkProject(two, libraryPins).filter(x => x.level === 'error'), checkProject(p, libraryPins).filter(x => x.level === 'error'));
  const file = openProject(saveProject(two)); assert.ok(file.ok); assert.deepEqual(wall(file.project!), wall(two));
  const back = does(two, removePiece(wall(two), 'Picture 2')!); assert.deepEqual(saveProject(back), saveProject(p));
  const straight = does(does(autumn(), addPiece(wall(autumn()))!), removePiece(wall(does(autumn(), addPiece(wall(autumn()))!)), 'Picture 2')!); assert.deepEqual(saveProject(straight), saveProject(autumn()));
});
test('a name is a pin: it takes its wire along', () => {
  let p = does(autumn(), addPiece(wall(autumn()))!); p = wire(p, 'Picture 2'); const [first, second] = into(p) as [string, string];
  const named = renamePiece(wall(p), 'Picture 2', '  The   Column '); assert.ok(typeof named !== 'string'); p = does(p, named); assert.deepEqual(pins(p), ['The Column', 'Picture']); assert.deepEqual(into(p).sort(), [first, second.replace('Picture 2', 'The Column')].sort());
  for (const bad of ['', '   ', 'a/b', 'x'.repeat(41), 'toString', 'Picture']) assert.equal(typeof renamePiece(wall(p), 'The Column', bad), 'string', bad);
  // The first one goes: the other takes the plain form, and its own wire, not that of the one that went.
  const alone = does(p, removePiece(wall(p), 'Picture')!); assert.ok(!wall(alone).pieces); assert.deepEqual(into(alone), [second.replace('Picture 2', 'Picture')]);
});

test('from the graph to the engine: + changes nothing on the wall, a wire lights the new one, the eye keeps its film ready', () => {
  const displays = { wall: { x: 0, y: 0, width: 1920, height: 1080 } }, media = (file: string) => ({ path: `C:/a/${file}`, kind: 'mp4' as const, alpha: false });
  const run = (p: Project) => { let r = startPlay(p, 0); for (let t = 20; t < 200; t += 20) r = playFrame(r.play, { t, touch: [], hands: [] }); const o = { media, displays, can: ['pieces', 'mask'] }, m = frameToEngine(toEngine(p, o), startMemory(), r.out.room, 200, o), doc = m.doc!.doc as any; return { room: r.out.room, doc, wall: doc.projectors.find((x: any) => x.id === 'wall') }; };
  // Two timelines that play from the first frame, in place of the switch.
  const films = applyEdits(autumn(), [{ do: 'removeNode', graph: 'root', id: 'switch' }, ...[['dunes', 'wall'], ['sea', 'side']].flatMap(([film, to]): Edit[] => [{ do: 'addNode', graph: 'root', id: `t${to}`, node: { use: 'artlux/timeline@1', at: [0, 0] } }, { do: 'connect', graph: 'root', from: [film!, 'Film'], to: [`t${to}`, 'Film 1'] }, { do: 'connect', graph: 'root', from: [`t${to}`, 'Picture'], to: [to!, 'Picture'] }])], libraryPins); assert.ok(films.ok, films.ok ? '' : films.reason);
  const p = does(films.project, { mapping: bent }), one = run(p); assert.ok(one.room.screens.wall!.length > 0 && !one.room.pieces);
  const plus = does(p, addPiece(wall(p))!), two = run(plus); assert.deepEqual(two.room.pieces!.wall!.Picture, one.room.screens.wall); assert.deepEqual(two.room.pieces!.wall!['Picture 2'], []); assert.deepEqual(two.room.screens.wall, []);
  assert.equal(two.wall.pieces.length, 1, 'without a picture it covers nothing'); const { id, surfaceId, ...shape } = two.wall.pieces[0], { gamma, ...plain } = one.wall.output; assert.equal(id, 'Picture'); assert.deepEqual(shape, plain); assert.deepEqual(two.wall.output, { gamma });
  assert.deepEqual(two.doc.sources[surfaceId].layers.map((l: any) => l.key), one.doc.sources['screen:wall'].layers.map((l: any) => l.key));
  const lit = wire(plus, 'Picture 2'), both = run(lit); assert.deepEqual(both.wall.pieces.map((x: any) => x.id), ['Picture', 'Picture 2']); assert.deepEqual(both.room.pieces!.wall!['Picture 2'], both.room.screens.side);
  const shut = run(does(lit, hidePiece(wall(lit), 'Picture'))); assert.deepEqual(shut.wall.pieces.map((x: any) => x.id), ['Picture 2']); assert.deepEqual(shut.room.pieces, both.room.pieces); assert.deepEqual(shut.doc.sources[surfaceId], both.doc.sources[surfaceId]);
});
