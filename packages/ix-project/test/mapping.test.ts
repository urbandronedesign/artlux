import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Edit, Mapping, Output, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { libraryPins } from '@artlux/ix-contracts';
import { applyEdits, checkProject, openProject, saveProject } from '../src/index.ts';
import { project } from './help.ts';

const flat: Mapping = { cornerPin: { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] } };
const net = (f: (x: number, y: number) => [number, number] = (x, y) => [x, y]) => ({ points: Array.from({ length: 16 }, (_, i) => f(i % 4 / 3, Math.floor(i / 4) / 3)) });
const full: Mapping = { cornerPin: { tl: [0.1, 0.05], tr: [0.93, 0.02], br: [0.97, 0.95], bl: [0.02, 0.88] }, warp: net(), softEdge: { left: 0, right: 0.12, top: 0, bottom: 0, gamma: 2.2 }, gamma: 1.4, colorGain: [1, 0.9, 0.8], blackLift: [0.02, 0.03, 0.01], projMask: { polys: [[[0, 0], [0.2, 0], [0, 0.2]]] } };
const wall = () => project().room.outputs.wall as Extract<Output, { kind: 'screen' }>;
const put = (mapping: unknown) => applyEdits(project(), [{ do: 'setOutput', id: 'wall', output: { ...wall(), mapping } as Output }], libraryPins);
const says = (m: Mapping) => { const r = put(m); assert.ok(r.ok, r.ok ? '' : r.reason); return checkProject(r.project, libraryPins).filter(p => p.output === 'wall').map(p => `${p.level}: ${p.text}`); };

test('a mapping is saved and comes back the same; a project without one is written as before', () => {
  assert.ok(!saveProject(project())['room.json']!.includes('mapping'));
  for (const m of [flat, full, { ...full, warp: null }]) {
    const r = put(m); assert.ok(r.ok, r.ok ? '' : r.reason);
    const files = saveProject(r.project), o = openProject(files); assert.ok(o.ok, o.ok ? '' : o.reason);
    assert.deepEqual((o.project.room.outputs.wall as typeof wall extends () => infer W ? W : never).mapping, m); assert.deepEqual(saveProject(o.project), files);
  }
});

test('a damaged mapping is refused, and the place is named', () => {
  const bad: [unknown, RegExp][] = [[{}, /cornerPin is missing/], [{ cornerPin: { ...flat.cornerPin, tl: [null, 0] } }, /tl must be two numbers/], [{ cornerPin: { ...flat.cornerPin, br: [NaN, 0] } }, /br/], [{ cornerPin: { ...flat.cornerPin, br: [1, Infinity] } }, /br/],
    [{ ...flat, warp: { points: net().points.slice(1) } }, /16 places/], [{ ...flat, gamma: 0 }, /gamma/], [{ ...flat, softEdge: { ...full.softEdge, left: 2 } }, /left/], [{ ...flat, colorGain: [1, 1] }, /colorGain/], [{ ...flat, blackLift: [0, 0, -1] }, /blackLift/], [{ ...flat, projMask: { polys: [[[0]]] } }, /polys/], [{ ...flat, coners: 1 }, /coners/]];
  for (const [m, why] of bad) { const r = put(m); assert.ok(!r.ok, JSON.stringify(m)); assert.match(r.reason, why); }
  const files = saveProject(project()), room = JSON.parse(files['room.json']!); room.outputs.wall.mapping = { cornerPin: { ...flat.cornerPin, tl: [null, 0] } };
  const o = openProject({ ...files, 'room.json': JSON.stringify(room) }); assert.ok(!o.ok); assert.match(o.reason, /room\.json.*mapping\.cornerPin\.tl/);
});

test('squeezed to nothing and folded are said; bent, turned and mirrored are right', () => {
  const pin = (tl: [number, number], tr: [number, number], br: [number, number], bl: [number, number]): Mapping => ({ cornerPin: { tl, tr, br, bl } });
  for (const good of [flat, full, pin([1, 0], [0, 0], [0, 1], [1, 1]), pin([1, 1], [0, 1], [0, 0], [1, 0]), pin([0.49, 0.49], [0.51, 0.49], [0.51, 0.51], [0.49, 0.51]), { ...flat, warp: net((x, y) => [x, y + 0.1 * x * (1 - x)]) }]) assert.deepEqual(says(good), []);
  assert.match(says(pin([0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]))[0]!, /^error: .*nothing/); assert.match(says(pin([0, 0], [1, 0], [1, 0], [0, 0]))[0]!, /nothing/);
  assert.match(says(pin([1, 0], [0, 0], [1, 1], [0, 1]))[0]!, /^warning: .*folded/); assert.match(says(pin([0, 0], [1, 0], [0.2, 0.2], [0, 1]))[0]!, /folded/);
  assert.match(says({ ...flat, warp: net((x, y) => [x > 0.3 && x < 0.4 ? 0.9 : x, y]) })[0]!, /folded/);
});

// ── several objects ──
const FLAT = { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] }, OUT = () => autumn().room.outputs.wall as Extract<Output, { kind: 'screen' }>, into = (p: Project) => p.root.wires.filter(w => w.to[0] === 'wall').map(w => `${w.from.join('.')} > ${w.to[1]}`);
const two = (wired = false): Project => { const p = autumn(), r = applyEdits(p, [{ do: 'setOutput', id: 'wall', output: { ...OUT(), pieces: ['Picture', 'Picture 2'].map(name => ({ name, cornerPin: FLAT })) } as Output }, ...wired ? [{ do: 'connect', graph: 'root', from: p.root.wires.find(w => w.to[0] === 'side')!.from, to: ['wall', 'Picture 2'] } as Edit] : []], libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
test('the edit itself refuses what would break a pin', () => {
  const p = two(), why = (e: object) => { const r = applyEdits(p, [e as never], libraryPins); return r.ok ? '' : r.reason; };
  assert.match(why({ do: 'renamePiece', output: 'wall', from: 'Picture', to: 'Picture 2' }), /already/); assert.match(why({ do: 'renamePiece', output: 'wall', from: 'X', to: 'Y' }), /no object/); assert.match(why({ do: 'renamePiece', output: 'nowhere', from: 'X', to: 'Y' }), /no output/); assert.match(why({ do: 'renamePiece', output: 'wall', from: 'Picture', to: 'a/b' }), /cannot be a name/);
  for (const pieces of [[], [{ name: 'A', cornerPin: FLAT }, { name: 'A', cornerPin: FLAT }], [{ name: '', cornerPin: FLAT }], Array.from({ length: 17 }, (_, i) => ({ name: `P${i}`, cornerPin: FLAT }))]) assert.ok(why({ do: 'setOutput', id: 'wall', output: { ...OUT(), pieces } }));
});
test('a Screen node that is pointed elsewhere keeps its wires, and it is said', () => {
  let p = two(true); const had = into(p), r = applyEdits(p, [{ do: 'setSetting', graph: 'root', id: 'wall', name: 'Output', value: 'side' }], libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); p = r.project;
  assert.deepEqual(into(p), had); assert.ok(checkProject(p, libraryPins).some(x => x.level === 'error' && x.text.includes('Picture 2')), JSON.stringify(checkProject(p, libraryPins)));
  const back = applyEdits(p, [{ do: 'setSetting', graph: 'root', id: 'wall', name: 'Output', value: 'wall' }], libraryPins); assert.ok(back.ok); assert.deepEqual(into(back.project), had); assert.equal(back.project.root.nodes.wall!.set!.Output, 'wall');
});

test('a picture nobody can see is said; one that is only partly outside is not', () => {
  const off = (x: number): Mapping => ({ cornerPin: { tl: [x, 0], tr: [x + 0.5, 0], br: [x + 0.5, 1], bl: [x, 1] } });
  assert.match(says(off(1))[0]!, /^warning: .*beside the light/); assert.match(says(off(-0.5))[0]!, /beside/); assert.deepEqual(says(off(0.8)), []); assert.deepEqual(says(off(-0.2)), []);
  assert.match(says({ ...flat, projMask: { polys: [[[0.5, 0.5], [0.501, 0.5], [0.5, 0.501]]], keep: true } })[0]!, /leaves nothing/); assert.deepEqual(says({ ...flat, projMask: { polys: [[[0.5, 0.5], [0.501, 0.5], [0.5, 0.501]]] } }), []); assert.deepEqual(says({ ...flat, projMask: { polys: [[[0, 0], [1, 0], [1, 1]]], keep: true } }), []);
  assert.match(says({ ...flat, colorGain: [0, 0, 0] })[0]!, /light is at 0/); assert.deepEqual(says({ ...flat, colorGain: [0, 1, 0] }), []);
  const p = two(); (p.room.outputs.wall as { pieces: { hidden?: true }[] }).pieces = (p.room.outputs.wall as { pieces: object[] }).pieces.map(x => ({ ...x, hidden: true })); assert.ok(checkProject(p, libraryPins).some(x => x.output === 'wall' && /all its objects are hidden/.test(x.text)));
});
test('mirrored, as from behind a screen, is not folded; a calibration file lies in the project, and an older sign still opens', () => {
  assert.deepEqual(says({ cornerPin: { tl: [1, 0], tr: [0, 0], br: [0, 1], bl: [1, 1] } }), []); assert.match(says({ cornerPin: { tl: [0, 0], tr: [1, 1], br: [1, 0], bl: [0, 1] } })[0]!, /folded/);
  const r = applyEdits(project(), [{ do: 'setOutput', id: 'wall', output: { ...wall(), calibrated: true } }], libraryPins); assert.ok(r.ok); const o = openProject(saveProject(r.project)); assert.ok(o.ok && (o.project.room.outputs.wall as { calibrated?: true }).calibrated); assert.ok(!applyEdits(project(), [{ do: 'setOutput', id: 'wall', output: { ...wall(), calibrated: 'x' } as never }], libraryPins).ok);
  const line = (file: string, region = 'P1') => applyEdits(project(), [{ do: 'setOutput', id: 'wall', output: { ...wall(), calibrated: { file, region } } }], libraryPins), good = line('assets/calibration/left.mpcdi'); assert.ok(good.ok); const back = openProject(saveProject(good.project)); assert.ok(back.ok); assert.deepEqual((back.project.room.outputs.wall as { calibrated?: object }).calibrated, { file: 'assets/calibration/left.mpcdi', region: 'P1' });
  for (const bad of ['C:/room/left.mpcdi', 'C:\\room\\left.mpcdi', '/room/left.mpcdi', 'left.mpcdi', 'assets/../left.mpcdi', 'assets/./left.mpcdi', 'assets//left.mpcdi', 'assets/a\\left.mpcdi', 'assets/left.mp4', 'assets/.mpcdi/']) assert.ok(!line(bad).ok, bad); assert.ok(!line('assets/left.mpcdi', '').ok);
});

// ── slices ──
type Slice = { name: string; input?: string; part?: [number, number, number, number] };
const cut = (pieces: Slice[] | undefined, more: object = {}, p = autumn()): Edit => { const { pieces: _, ...o } = p.room.outputs.wall as Extract<Output, { kind: 'screen' }>; return { do: 'setOutput', id: 'wall', output: { ...o, ...more, ...pieces && { pieces: pieces.map(x => ({ ...x, cornerPin: FLAT })) } } as Output }; };
const edit = (p: Project, ...e: Edit[]) => { const r = applyEdits(p, e, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const rename = (from: string, to: string): Edit => ({ do: 'renamePiece', output: 'wall', from, to }), objects = (p: Project) => (p.room.outputs.wall as { pieces?: Slice[] }).pieces?.map(x => `${x.name}<${x.input ?? '-'}`);
test('a slice and the size of its picture are saved; what lies outside, or is no size, is refused', () => {
  const p = edit(autumn(), cut([{ name: 'Slice 1', input: 'Picture', part: [0, 0, 1 / 3, 1] }, { name: 'Slice 2', input: 'Picture', part: [2 / 3, 0, 1 / 3 + 1e-9, 1] }], { picture: { width: 3840, height: 1080 } }));
  const o = openProject(saveProject(p)); assert.ok(o.ok, o.ok ? '' : o.reason); assert.deepEqual(o.project.room, p.room); assert.ok(edit(autumn(), cut(undefined, { picture: { width: 1, height: 8192 } })));
  const why = (e: Edit) => { const r = applyEdits(autumn(), [e], libraryPins); return r.ok ? '' : r.reason; };
  for (const part of [[0, 0, 1, 1.01], [-0.1, 0, 1, 1], [0, 0, 0, 1], [0, 0, 0.0005, 1], [0.5, 0, 0.6, 1], [0, 0, 1], [0, 0, NaN, 1], null]) assert.match(why(cut([{ name: 'A', part: part as never }])), /part/, String(part));
  for (const input of ['', 7, ' ']) assert.match(why(cut([{ name: 'A', input: input as never }])), /input/);
  for (const picture of [{ width: 0, height: 5 }, { width: 8193, height: 5 }, { width: 1.5, height: 5 }, { width: 5 }]) assert.match(why(cut(undefined, { picture })), /picture/, JSON.stringify(picture));
});
test('a plain screen becomes slices and plain again: the wire of its picture stays, and goes with the last one that reads it', () => {
  const was = into(autumn()); assert.equal(was.length, 1);
  const s = (n: number, input = 'Picture') => ({ name: `Slice ${n}`, input }), p = edit(autumn(), cut([s(1), s(2), s(3)])); assert.deepEqual(into(p), was);
  assert.deepEqual(into(edit(p, cut([s(3)]))), was, 'one is left'); assert.deepEqual(into(edit(p, cut(undefined))), was, 'plain again');
  assert.deepEqual(into(edit(p, cut([s(1, 'Other'), s(2)]))), was); assert.deepEqual(into(edit(p, cut([s(1, 'Other')]))), [], 'nobody reads it');
  // Two pictures, and the last slice of the second is taken off: one batch, as the editor sends it.
  const two = edit(p, cut([s(1), s(2, 'Sea')]), { do: 'connect', graph: 'root', from: autumn().root.wires.find(w => w.to[0] === 'wall')!.from, to: ['wall', 'Sea'] } as Edit); assert.equal(into(two).length, 2);
  assert.deepEqual(into(edit(two, cut([{ name: 'Sea' }]), rename('Sea', 'Picture'), cut(undefined))), was);
});
test('a slice is called otherwise: what a wall shows never changes', () => {
  const both: Slice[] = [{ name: 'Picture' }, { name: 'Left', input: 'Picture' }], p = edit(autumn(), cut(both)), was = into(p);
  const a = edit(p, rename('Picture', 'Right')); assert.deepEqual(objects(a), ['Right<Picture', 'Left<Picture']); assert.deepEqual(into(a), was);
  const b = edit(a, rename('Left', 'Picture')); assert.deepEqual(objects(b), ['Right<Picture', 'Picture<-']); assert.deepEqual(into(b), was, 'its own name again');
  const alone = edit(autumn(), cut([{ name: 'Picture' }]), rename('Picture', 'Door')); assert.deepEqual(objects(alone), ['Door<-']); assert.deepEqual(into(alone), [was[0]!.replace('Picture', 'Door')]);
  // "Sea" is somebody else's input: a new name must not join it.
  const sea = edit(autumn(), cut([{ name: 'Picture' }, { name: 'Left', input: 'Sea' }]), rename('Picture', 'Sea')); assert.deepEqual(objects(sea), ['Sea<Picture', 'Left<Sea']); assert.deepEqual(into(sea), was);
});
test('a mask with more points than an output takes is said: the output leaves it out, and the whole box is lit', () => {
  const round = (n: number) => Array.from({ length: n }, (_, i): [number, number] => [0.5 + 0.5 * Math.cos(i / n * 2 * Math.PI), 0.5 + 0.5 * Math.sin(i / n * 2 * Math.PI)]), says = (polys: [number, number][][]) => { const p = autumn(); Object.assign(p.room.outputs.wall!, { mapping: undefined, pieces: [{ name: 'Door', input: 'Picture', part: [0, 0, 0.5, 1], cornerPin: { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] }, projMask: { polys, keep: true } }] }); return checkProject(p, libraryPins).filter(x => /mask/.test(x.text)).map(x => x.text); };
  assert.deepEqual(says([round(256)]), []); assert.deepEqual(says(Array(32).fill(round(4))), []); assert.match(says([round(257)])[0]!, /^The mask of "Door" on ".+" is not used: 32 shapes at most, each with 256 points at most$/); assert.equal(says(Array(33).fill(round(4))).length, 1);
});
