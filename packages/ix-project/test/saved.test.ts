// Mappings that are kept by name: on the disk, on the screens, and as a file that a stranger made.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Id, Mapping, Output, Project, SavedMapping } from '@artlux/ix-contracts';
import { applyEdits, checkProject, keepMapping, mappingFreeId, mappingNow, mappingWith, mappingWould, openProject, pairScreens, putMapping, savedFrom, savedText, saveProject, takeMapping, takenIn, withFiles, withoutLine } from '../src/index.ts';

const pin = (a: number): Mapping['cornerPin'] => ({ tl: [a, a], tr: [1 - a, a], br: [1 - a, 1 - a], bl: [a, 1 - a] }), AT = '2026-12-25T10:00:00.000Z';
type Screen = Extract<Output, { kind: 'screen' }>;
const screen = (name: string, more: Partial<Screen> = {}): Screen => ({ kind: 'screen', name, width: 1920, height: 1080, ...more });
const half = (name: string, x: number, input = 'Picture') => ({ name, input, part: [x, 0, 0.5, 1] as [number, number, number, number], cornerPin: pin(0.1 + x / 5) });
const sliced = screen('Wall', { mapping: { cornerPin: pin(0), gamma: 1.2, colorGain: [1, 0.9, 1], blackLift: [0, 0.1, 0] }, pieces: [half('A', 0), { ...half('B', 0.5), softEdge: { left: 0.1, right: 0, top: 0, bottom: 0, gamma: 2 }, projMask: { polys: [[[0, 0], [1, 0], [1, 1]]], keep: true } }], picture: { width: 3840, height: 1080 } });
const table: Output = { kind: 'table', name: 'Table', widthMm: 1000, heightMm: 600 }, lamp: Output = { kind: 'strip', name: 'Lamp', count: 10, host: '127.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet' };
/** Two films, each on a Screen node of its own. */
const project = (outputs: Record<Id, Output>, wires: [Id, string][] = []): Project => ({ format: 1, name: 'P', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs },
  root: { nodes: { film: { use: 'artlux/timeline@1', at: [0, 0] }, ...Object.fromEntries(Object.entries(outputs).filter(([, o]) => o.kind === 'screen').map(([id], i) => [`on-${id}`, { use: 'artlux/screen@1', at: [300, i * 200] as [number, number], set: { Output: id } }])) }, wires: wires.map(([id, pin]) => ({ from: ['film', 'Picture'], to: [`on-${id}`, pin] })) } });
const go = (p: Project, ...edits: Edit[]) => { const r = applyEdits(p, edits, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const no = (p: Project, ...edits: Edit[]) => { const r = applyEdits(p, edits, libraryPins); assert.ok(!r.ok); return r.reason; };
const keep = (p: Project, id: Id, name = id): Project => { const m = takeMapping(p.room, { id, name, at: AT })!; return go(p, { do: 'setMapping', id, mapping: m }, { do: 'useMapping', id, on: Object.fromEntries(Object.keys(m.screens).map(k => [k, k])) }); };
const again = (p: Project) => { const r = openProject(saveProject(p)); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };

test('a project without one has the same files as before, and one with two gets a file for each', () => {
  const p = project({ wall: sliced, table, lamp }), before = saveProject(p); assert.ok(!Object.keys(before).some(f => f.startsWith('mappings')) && !before['room.json']!.includes('mapped'));
  const q = keep(keep(p, 'museum', 'Museum'), 'studio', 'Studio'), files = saveProject(q); assert.deepEqual(Object.keys(files).filter(f => !(f in before)), ['mappings/museum.json', 'mappings/studio.json']);
  assert.deepEqual(again(q), q); assert.deepEqual(saveProject(again(q)), files); assert.equal(files['project.json'], before['project.json']);
  // An older version reads the three files and knows nothing of the others.
  assert.deepEqual(JSON.parse(files['room.json']!).outputs, JSON.parse(before['room.json']!).outputs);
  const none = go(q, { do: 'removeMapping', id: 'museum' }, { do: 'removeMapping', id: 'studio' }); assert.deepEqual(saveProject(none), before, 'all of them gone: as if there had never been one');
});
test('it holds how each screen lies, and nothing else', () => {
  const m = takeMapping({ outputs: { wall: { ...sliced, calibrated: { file: 'assets/calibration/n.mpcdi', region: 'P1' } }, table, lamp } }, { id: 'm', name: 'M', at: AT })!;
  assert.deepEqual(Object.keys(m.screens), ['wall']); assert.deepEqual(Object.keys(m.screens.wall!).sort(), ['calibrated', 'height', 'mapping', 'name', 'picture', 'pieces', 'width']); assert.ok(!JSON.stringify(m).includes('127.0.0.1'));
  assert.equal(takeMapping({ outputs: { table, lamp } }, { id: 'm', name: 'M', at: AT }), null);
});
test('to another one and back: every field, one edit, and the sign beside it', () => {
  const a = project({ wall: sliced, side: screen('Side'), table, lamp }, [['wall', 'Picture'], ['side', 'Picture']]), kept = keep(a, 'museum', 'Museum');
  assert.deepEqual(mappingNow(kept), { id: 'museum', changed: false, without: [] });
  const moved = go(kept, { do: 'setOutput', id: 'wall', output: screen('Wall', { width: 1280, height: 800, mapping: { cornerPin: pin(0.2) } }) }); assert.deepEqual(mappingNow(moved), { id: 'museum', changed: true, without: [] });
  const studio = keep(moved, 'studio', 'Studio'); assert.equal(mappingNow(studio)!.id, 'studio');
  const back = go(studio, { do: 'useMapping', id: 'museum' }); assert.deepEqual(back.room.outputs, a.room.outputs); assert.deepEqual(back.root, a.root, 'the wire to the picture that all slices read stays'); assert.deepEqual(mappingNow(back), { id: 'museum', changed: false, without: [] });
  assert.equal(back.room.outputs.table, a.room.outputs.table); assert.deepEqual(mappingNow(again(back)), mappingNow(back));
  // The name of a screen is not how it lies; a new screen is not in it.
  const named = go(back, { do: 'setOutput', id: 'wall', output: { ...sliced, name: 'North wall' } }, { do: 'setOutput', id: 'third', output: screen('Third') }); assert.deepEqual(mappingNow(named), { id: 'museum', changed: false, without: ['Third'] });
  assert.equal(mappingNow(go(back, { do: 'removeMapping', id: 'museum' })), null); assert.ok(!('mapped' in go(back, { do: 'removeMapping', id: 'museum' }).room));
});
test('screens find each other by name, never a table or a strip, and one lies on one', () => {
  const m = takeMapping({ outputs: { a: screen('Wall'), b: screen('Éclair  2'), c: screen('Table'), d: screen('Twin'), e: screen('Twin') } }, { id: 'm', name: 'M', at: AT })!;
  assert.deepEqual(pairScreens(m, { x: screen('eclair 2'), y: screen('Wall'), t: table, l: { ...lamp, name: 'Wall' } }), { a: 'y', b: 'x' });
  assert.deepEqual(pairScreens(m, { e: screen('Twin'), d: screen('Twin') }), { d: 'd', e: 'e' }); assert.deepEqual(pairScreens(m, { a: screen('WALL'), z: screen('Wall') }), { a: 'z' }, 'the exact name first');
  const p = go(project({ y: screen('Wall'), z: screen('Zed'), table }), { do: 'setMapping', id: 'm', mapping: m });
  assert.match(no(p, { do: 'useMapping', id: 'm', on: { a: 'y', b: 'y' } }), /same one/); assert.match(no(p, { do: 'useMapping', id: 'm', on: { a: 'table' } }), /no screen "table"/); assert.match(no(p, { do: 'useMapping', id: 'm', on: { nope: 'y' } }), /has no screen "nope"/); assert.match(no(p, { do: 'useMapping', id: 'm', on: {} }), /No screen of "M"/); assert.match(no(p, { do: 'useMapping', id: 'ghost' }), /no saved mapping/);
  assert.ok(go(p, { do: 'useMapping', id: 'm', on: { a: 'z' } }).room.mapped!.on.a === 'z');
});
test('one mapping on the rooms of several projects, without touching them', () => {
  const m = takeMapping({ outputs: { wall: sliced, side: screen('Side', { mapping: { cornerPin: pin(0.3) } }) } }, { id: 'm', name: 'M', at: AT })!;
  for (const outputs of [{ w1: screen('Wall'), table, lamp }, { left: screen('Side'), right: screen('Other', { mapping: { cornerPin: pin(0.4) } }) }] as Record<Id, Output>[]) {
    const room = { format: 1, outputs, future: 1 }, was = structuredClone(room), r = putMapping(m, room); assert.deepEqual(room, was);
    assert.equal(r.future, 1); assert.ok(!('mapped' in r)); for (const [id, o] of Object.entries(r.outputs)) { const s = Object.values(m.screens).find(x => x.name === o.name); if (s && o.kind === 'screen') assert.deepEqual(o, { kind: 'screen', ...s }); else assert.equal(o, outputs[id]); }
    assert.equal(putMapping(m, r), r, 'once more changes nothing');
  }
});
test('before it is used it says what changes, which screens are left, and which wires go', () => {
  const two = screen('Wall', { pieces: [{ name: 'Door', cornerPin: pin(0.1) }, { name: 'Window', cornerPin: pin(0.2) }] }), a = keep(project({ wall: two, side: screen('Side') }), 'objects', 'Objects');
  const p = go(a, { do: 'setOutput', id: 'wall', output: sliced }, { do: 'connect', graph: 'root', from: ['film', 'Picture'], to: ['on-wall', 'Picture'] }, { do: 'setOutput', id: 'third', output: screen('Third') });
  const saved = p.mappings!.objects!, look = (on: Record<Id, Id>) => { const r = applyEdits(p, [{ do: 'useMapping', id: 'objects', on }], libraryPins); return mappingWould(p, r.ok ? r.project : p, saved, on); }, w = look({ wall: 'wall', side: 'side' });
  assert.deepEqual(w.rows[0], { from: 'side', name: 'Side', on: 'side', says: [] }); assert.equal(w.rows[1]!.says[0], '2 slices → 2 pictures'); assert.ok(w.rows[1]!.says.includes('other masks') && w.rows[1]!.says.includes('other soft edges') && w.rows[1]!.says.includes('other colour or black'));
  assert.deepEqual(w.stay, ['Third']); assert.equal(w.lost.length, 1); assert.match(w.lost[0]!, /→ “Picture” of “Wall”$/); assert.deepEqual(w.empty, ['“Door” of “Wall”', '“Window” of “Wall”']);
  assert.equal(go(p, { do: 'useMapping', id: 'objects' }).root.wires.length, 0);
  const left = look({ side: 'side' }); assert.deepEqual([left.rows[1]!.on, left.lost, left.stay], [null, [], ['Third', 'Wall']]); assert.deepEqual(look({}).lost, []);
});
test('a damaged one is said, is never in the way, and is written back as it was', () => {
  const p = keep(project({ wall: sliced }), 'good'), files = saveProject(p);
  for (const [text, why] of [['{ "format": 1,', /damaged/], ['[]', /object/], ['', /damaged/], [files['mappings/good.json']!.replace('"good"', '"other"'), /id says "other"/], [files['mappings/good.json']!.replace('"format": 1', '"format": 9'), /newer version/], [files['mappings/good.json']!.replace(/"width": 1920/, '"width": "x"'), /width/], ['{"format":1,"id":"bad","name":"B","at":"2026-01-01T00:00:00.000Z","screens":{}}', /no screen/], ['{"format":1,"__proto__":{"x":1}}', /./]] as [string, RegExp][]) {
    const r = openProject({ ...files, 'mappings/bad.json': text }); assert.ok(r.ok, text); assert.deepEqual(Object.keys(r.project.mappings!), ['good']); assert.match(r.project.mappingsUnread!.bad!.why, why);
    assert.ok(r.problems.some(x => x.level === 'warning' && /cannot be read, and stays as it is/.test(x.text))); assert.equal(saveProject(r.project)['mappings/bad.json'], text);
    const next = keep(r.project, 'more'); assert.equal(saveProject(next)['mappings/bad.json'], text); assert.match(no(r.project, { do: 'setMapping', id: 'BAD', mapping: { ...p.mappings!.good!, id: 'BAD' } }), /already/); assert.equal(mappingFreeId(r.project, 'Bad'), 'bad-2');
    assert.ok(!('mappingsUnread' in go(r.project, { do: 'removeMapping', id: 'bad' })));
  }
  // A sign that points nowhere, or is nonsense, is no sign.
  for (const mapped of [null, 7, {}, { id: 'good' }, { id: 'ghost', on: {} }, { id: 'good', on: { wall: 'gone' } }, { id: 'good', on: { wall: 5 } }]) { const r = openProject({ ...files, 'room.json': JSON.stringify({ ...p.room, mapped }) }); assert.ok(r.ok); const now = mappingNow(r.project); assert.ok(now === null || now.changed); go(r.project, { do: 'removeMapping', id: 'good' }); }
  assert.ok(!checkProject(p, libraryPins).some(x => /mapping cannot/.test(x.text)));
});
test('names and ids', () => {
  const p = keep(project({ wall: sliced }), 'museum', 'Musée d’été'); assert.equal(mappingWith(p, 'Musée')?.id, undefined); assert.equal(mappingWith(p, ' MUSEE  d’ete')?.id, 'museum');
  assert.deepEqual(['Museum', '12', 'Con', '  ', 'été à la mer', '展覧会', 'x'.repeat(99)].map(n => mappingFreeId(p, n)), ['museum-2', 'mapping', 'mapping', 'mapping', 'ete-a-la-mer', 'mapping', 'x'.repeat(40)]);
  assert.match(no(p, { do: 'setMapping', id: 'long', mapping: { ...p.mappings!.museum!, id: 'long', name: 'x'.repeat(81) } }), /80 letters/);
});
const line = (file: string) => ({ calibrated: { file, region: 'P1' } });
test('one file for another project, and nothing in it is trusted', () => {
  const m: SavedMapping = { ...takeMapping({ outputs: { wall: { ...sliced, ...line('assets/calibration/n.mpcdi') }, old: screen('Old', { calibrated: true }) } }, { id: 'm', name: 'M', at: AT })! }, file = savedText(m, { 'assets/calibration/n.mpcdi': 'AAAA' }), r = savedFrom('m.ixmap', file);
  assert.ok(r.ok, r.ok ? '' : r.reason); assert.deepEqual(r.files, { 'assets/calibration/n.mpcdi': 'AAAA' }); const { calibrated: _, ...old } = m.screens.old!; assert.deepEqual(r.mapping, { ...m, screens: { ...m.screens, old } });
  assert.deepEqual(withFiles(r.mapping, { 'assets/calibration/n.mpcdi': 'assets/calibration/n-2.mpcdi' }).screens.wall!.calibrated, { file: 'assets/calibration/n-2.mpcdi', region: 'P1' }); assert.ok(savedFrom('x', savedText({ ...m, screens: { old } }, {})).ok);
  const with_ = (f: (j: Record<string, any>) => void) => { const j = JSON.parse(file); f(j); const x = savedFrom('m.ixmap', JSON.stringify(j)); return x.ok ? x : x.reason; };
  for (const [bad, why] of [[(j: any) => { j.kind = 'other'; }, /not a mapping of/], [(j: any) => { j.format = 2; }, /newer version/], [(j: any) => { j.screens.wall.calibrated.file = 'assets/../../x.mpcdi'; }, /calibration file in the project/], [(j: any) => { j.screens.wall.calibrated.file = 'C:/x.mpcdi'; }, /calibration file/], [(j: any) => { j.files = {}; }, /missing in it/], [(j: any) => { j.files['assets/calibration/n.mpcdi'] = 'A?=='; }, /missing/], [(j: any) => { j.files = null; }, /damaged/], [(j: any) => { j.screens.wall.pieces = Array.from({ length: 17 }, (_, i) => half(`p${i}`, 0)); }, /16/], [(j: any) => { j.screens = Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`s${i}`, screen('S')])); }, /more than 64/], [(j: any) => { j.id = '../up'; }, /id/], [(j: any) => { j.id = 'aux'; }, /id/], [(j: any) => { j.screens.wall.width = -1; }, /width/]] as [(j: any) => void, RegExp][]) assert.match(String(with_(bad)), why);
  const plus = with_(j => { j.screens.wall.host = '10.0.0.1'; j.extra = 1; j.files['../../evil'] = 'AAAA'; }); assert.ok(typeof plus !== 'string'); assert.ok(!('host' in plus.mapping.screens.wall!) && !('extra' in plus.mapping)); assert.deepEqual(Object.keys(plus.files), ['assets/calibration/n.mpcdi']);
  for (const t of ['', 'PK\u0003\u0004', '[]', 'null', '{"kind":"artlux-interactive-mapping"}']) assert.ok(!savedFrom('x', t).ok);
});
test('saved again from a room with less: the screens that are not here stay in it, until somebody removes the mapping', () => {
  const a = project({ left: screen('Left'), middle: screen('Middle'), right: screen('Right', { width: 1280 }) }), kept = keep(a, 'museum', 'Museum'), { right: _, ...rest } = kept.room.outputs, less: Project = { ...kept, room: { ...kept.room, outputs: rest } }, as = { id: 'museum', name: 'Museum', at: AT };
  const k = keepMapping(less, as, less.mappings!.museum)!; assert.deepEqual(k.stay, ['Right']); assert.deepEqual(k.mapping.screens.right, kept.mappings!.museum!.screens.right); assert.deepEqual(Object.keys(k.mapping.screens).sort(), ['left', 'middle', 'right']);
  // Its id is another screen by now: both are kept.
  const other = go(less, { do: 'setOutput', id: 'right', output: screen('Floor') }), o = keepMapping(other, as, less.mappings!.museum)!; assert.deepEqual(Object.values(o.mapping.screens).map(s => s.name).sort(), ['Floor', 'Left', 'Middle', 'Right']); assert.equal(o.mapping.screens.right!.name, 'Floor');
  // Another name here: nobody can say that it is the same one, so the old one stays too. Left out in Use, it is the one with its name.
  const named = go(kept, { do: 'setOutput', id: 'right', output: screen('Door') }); assert.deepEqual(keepMapping(named, as, kept.mappings!.museum)!.stay, ['Right']);
  const out = go(kept, { do: 'useMapping', id: 'museum', on: { left: 'left' } }); assert.deepEqual(keepMapping(out, as, out.mappings!.museum), { mapping: { ...takeMapping(out.room, as)! }, stay: [] });
  assert.deepEqual(keepMapping(less, as)!.stay, [], 'a new one takes only this room');
});
test('a file with too much in it, or with numbers no projector has, is refused in words', () => {
  const with_ = (more: object) => savedFrom('a.ixmap', JSON.stringify({ kind: 'artlux-interactive-mapping', format: 1, id: 'a', name: 'A', at: AT, screens: { w: { name: 'Wall', width: 1920, height: 1080, ...more } }, files: {} })), many = (n: number) => Array.from({ length: n }, (_, i) => [i / n, i % 2]);
  assert.ok(with_({ mapping: { cornerPin: pin(-0.5), projMask: { polys: Array(32).fill(many(256)) } } }).ok, 'the most that the outputs take');
  for (const [more, says] of [[{ width: 1e9 }, /size that no projector has/], [{ height: 0.5 }, /size that no projector has/], [{ mapping: { cornerPin: { ...pin(0), tl: [1e300, 0] } } }, /too far outside/], [{ pieces: [{ ...half('A', 0), warp: { points: Array(16).fill([1e40, 0]) } }] }, /too far outside/], [{ mapping: { cornerPin: pin(0), projMask: { polys: [many(257)] } } }, /too many points/], [{ pieces: [{ ...half('A', 0), projMask: { polys: Array(33).fill(many(3)) } }] }, /too many points/], [{ mapping: { cornerPin: pin(0), projMask: { polys: [many(700000)] } } }, /too large to be a mapping/]] as [object, RegExp][]) { const r = with_(more); assert.ok(!r.ok); assert.match(r.reason, says); }
  assert.deepEqual(withoutLine({ format: 1, id: 'a', name: 'A', at: AT, screens: { w: { ...screen('Wall'), calibrated: true } as never } }), ['Wall']);
});
test('what was read and is not taken in is known, so that no save removes it: the project itself says what it holds', () => {
  const p = keep(project({ wall: sliced }), 'museum', 'Museum'), files = saveProject(p), good = files['mappings/museum.json']!, odd = ['constructor', 'prototype', 'toString', 'valueOf', '2nd'].map(n => `mappings/${n}.json`);
  const all = { ...files, 'mappings/broken.json': '{', 'mappings/huge.json': 'too large for a mapping: 33 MB (33000000)\n', ...Object.fromEntries(odd.map(f => [f, good])), 'notes/a.json': '1' }, r = openProject(all); assert.ok(r.ok, r.ok ? '' : r.reason);
  const t = takenIn(all, r.project); assert.deepEqual(t.left, [...odd, 'notes/a.json'].sort()); assert.deepEqual(Object.keys(t.files).sort(), [...Object.keys(files), 'mappings/broken.json', 'mappings/huge.json'].sort());
  // A block or a puck is a part of the piece: with one that cannot be taken in the project does not open, so nothing is written either.
  for (const f of ['blocks/constructor.json', 'pucks/valueOf.json']) { const no = openProject({ ...files, [f]: good }); assert.ok(!no.ok); assert.ok(no.reason.startsWith(f)); }
  // Exactly what a save writes again, whatever the reason was: nothing that was read can fall between the two.
  assert.deepEqual(Object.keys(saveProject(r.project)).sort(), Object.keys(t.files).sort()); assert.match(r.project.mappingsUnread!.huge!.why, /too large to be a mapping: 33 MB/); assert.match(r.project.mappingsUnread!.broken!.why, /damaged/);
});
