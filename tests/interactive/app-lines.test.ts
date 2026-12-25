// The calibration files of the projectors lie in the project: real files in a temporary folder, no window and no dialog.
import '../../packages/ix-map/test/hook.ts';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import type { Line, Project, SavedMapping } from '@artlux/ix-contracts';
import { openProject } from '@artlux/ix-project';
import type * as C from '../../packages/ix-map/src/calibration.ts';
import { readFolder } from '../../src/interactive/main/files.ts';
import { openDropped, openRecovery, openState } from '../../src/interactive/main/keep.ts';
import { bringLine, lineAt } from '../../src/interactive/main/lines.ts';
import { createProjects } from '../../src/interactive/main/projects.ts';
import type * as S from '../../src/interactive/main/saved.ts';
import { withLines } from '../../src/interactive/preload/lines.ts';

const SHOW = '../../src/main/mpcdi.ts', { buildMpcdi } = await import(SHOW) as { buildMpcdi(r: object[], date?: string): Buffer }, { readCalibration } = await import('../../packages/ix-map/src/calibration.ts') as typeof C, { mappingIn, mappingOut } = await import('../../src/interactive/main/saved.ts') as typeof S;
const region = (id: string, by = 0) => ({ id, projW: 40, projH: 20, geo: { w: 40, h: 20, xyz: Float32Array.from({ length: 2400 }, (_, i) => (i % 3 === 2 ? 0 : (i % 7) / 7 + by)), kind: 'uv' }, alpha: { w: 4, h: 2, data: new Uint8Array(8).fill(200) } });
const north = buildMpcdi([region('P1'), region('P2', 0.1)], '2026-01-01'), other = buildMpcdi([region('P1', 0.3)], '2026-01-01');
function bench(t: TestContext) {
  const tmp = realpathSync.native(mkdtempSync(join(tmpdir(), 'ix-lines-'))), root = join(tmp, 'Pièce'), from = join(tmp, 'Mes mesures', 'North.mpcdi');
  t.after(() => rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  mkdirSync(root); mkdirSync(join(from, '..')); writeFileSync(from, north);
  return { tmp, root, from, calibrations: (r = root) => (existsSync(join(r, 'assets/calibration')) ? readdirSync(join(r, 'assets/calibration')).sort() : []) };
}
const project = (calibrated?: Line | true, name = 'Pièce'): Project => ({ format: 1, name, root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080, ...calibrated && { calibrated } } } } });
const wall = (p: Project) => { const o = p.room.outputs.wall!; return o.kind === 'screen' ? o.calibrated : undefined; };
const FILE = 'assets/calibration/North.mpcdi';

test('copied into the project: the same once, another one of this name beside it, the original as it was', async t => {
  const b = bench(t); assert.deepEqual(await bringLine(b.root, b.from), { ok: true, file: FILE }); assert.deepEqual(await bringLine(b.root, b.from), { ok: true, file: FILE }); assert.deepEqual(b.calibrations(), ['North.mpcdi']);
  writeFileSync(b.from, other); const r = await bringLine(b.root, b.from); assert.ok(r.ok && r.file !== FILE); assert.equal(b.calibrations().length, 2); assert.ok(readFileSync(join(b.root, FILE)).equals(north), 'nothing is written over'); assert.ok(readFileSync(b.from).equals(other));
});
test('what the engine gets is the same for the copy as for the file at its old place', async t => {
  const b = bench(t); await bringLine(b.root, b.from); const get = (f: string, id: string, to: string) => { const r = readCalibration(f); assert.ok(r.ok); const c = r.ready(id, join(b.tmp, to)); assert.ok(typeof c !== 'string'); return c; };
  const keys = new Set<string>();
  for (const id of ['P1', 'P2']) {
    const was = get(b.from, id, 'one'), is = get(lineAt(b.root, FILE), id, 'one'), far = get(lineAt(b.root, FILE), id, 'two'); assert.deepEqual(is, was); keys.add(is.key);
    assert.deepEqual([far.key, far.w, far.h], [was.key, was.w, was.h]); assert.ok(readFileSync(far.uv).equals(readFileSync(was.uv))); assert.ok(readFileSync(far.alpha!.file).equals(readFileSync(was.alpha!.file)));
  }
  assert.equal(keys.size, 2);
});
test('only a file that lies in the project itself is played; the rest is said in words', async t => {
  const b = bench(t); assert.throws(() => lineAt(b.root, FILE), /^Error: The calibration file North\.mpcdi is not in the folder of the project$/); await bringLine(b.root, b.from); assert.equal(lineAt(b.root, FILE), join(b.root, 'assets', 'calibration', 'North.mpcdi'));
  for (const f of ['assets/../../Mes mesures/North.mpcdi', '../x.mpcdi', 'assets/calibration/../calibration/North.mpcdi', 'assets//North.mpcdi', 'assets\\calibration\\North.mpcdi', `${b.from}`]) assert.throws(() => lineAt(b.root, f), /is not in the/, f);
  assert.equal(readFileSync(lineAt(b.root, 'assets/calibration/north.mpcdi')).length, north.length, 'large and small letters');
  symlinkSync(join(b.tmp, 'Mes mesures'), join(b.root, 'assets', 'away'), 'junction'); assert.throws(() => lineAt(b.root, 'assets/away/North.mpcdi'), /behind a link/);
});

async function app(t: TestContext, lines: (b: ReturnType<typeof bench>) => Record<string, unknown>) {
  const b = bench(t), profile = join(b.tmp, 'profile'); mkdirSync(profile); const { saveProject } = await import('@artlux/ix-project');
  for (const [f, text] of Object.entries(saveProject(project(true)))) writeFileSync(join(b.root, f), text);
  writeFileSync(join(profile, 'state.json'), JSON.stringify({ lines: { [b.root]: lines(b) } }));
  const keeper = await openState(profile), recovery = openRecovery(profile), all = createProjects(keeper, recovery, openDropped(profile), { opened() {}, moved() {} }); t.after(() => keeper.flush());
  const o = await all.open(b.root); assert.ok(o.ok);
  return { b, all, o: o.opened, disk: async (r = b.root) => { const p = openProject(await readFolder(r)); assert.ok(p.ok); return p.project; }, kept: () => (keeper.state.lines[b.root] as object | undefined),
    save: async (to: string | null, p = o.opened.project) => { const r = await all.save({ session: o.opened.session, project: p, as: to !== null, force: false, without: false }, to); assert.ok(r.ok, !r.ok ? r.reason : ''); return r; } };
}
const old = (b: { from: string }) => ({ wall: { file: b.from, region: 'P2' } }), want: Line = { file: FILE, region: 'P2' };

test('an older project: opening changes nothing; saving takes its file in, and the document says where', async t => {
  const a = await app(t, old), before = await readFolder(a.b.root); assert.equal(wall(a.o.project), true); assert.equal(a.o.project, a.o.saved, 'it is not unsaved'); assert.deepEqual(a.b.calibrations(), []);
  const r = await a.save(null); assert.deepEqual(r.lines, { wall: want }); assert.deepEqual(wall(await a.disk()), want); assert.deepEqual(a.b.calibrations(), ['North.mpcdi']); assert.notDeepEqual(await readFolder(a.b.root), before); assert.ok(readFileSync(a.b.from).equals(north));
  const p = withLines(a.o.project, r.lines!); assert.deepEqual(wall(p), want); assert.equal(withLines(p, r.lines!), p); assert.equal((await a.save(null, p)).lines, undefined, 'once');
  // Carried to a PC that knows nothing of it.
  const far = join(a.b.tmp, 'Far'); cpSync(a.b.root, far, { recursive: true }); rmSync(a.b.root, { recursive: true }); assert.ok(readFileSync(lineAt(far, FILE)).equals(north));
});
test('Save As: the new folder has the file, and the old project is as it was', async t => {
  const a = await app(t, old), before = await readFolder(a.b.root), to = join(a.b.tmp, 'Copy'), r = await a.save(to);
  assert.deepEqual(r.lines, { wall: want }); assert.deepEqual(wall(await a.disk(to)), want); assert.deepEqual(a.b.calibrations(to), ['North.mpcdi']); assert.deepEqual(a.b.calibrations(), []); assert.deepEqual(await readFolder(a.b.root), before);
  // What it says on the disk is what it knows: the next save asks nothing.
  await a.save(null, withLines({ ...a.o.project, name: 'Copy' }, r.lines!));
});
test('its file is not there: the save goes on, the sign stays, and so does what this PC knows', async t => {
  const a = await app(t, b => ({ wall: { file: join(b.tmp, 'gone.mpcdi'), region: 'P1' } })), warn = console.warn; console.warn = () => {}; t.after(() => { console.warn = warn; });
  assert.equal((await a.save(null)).lines, undefined); assert.equal(wall(await a.disk()), true); assert.ok(a.kept());
  assert.equal((await a.save(join(a.b.tmp, 'Copy'))).lines, undefined); assert.equal(wall(await a.disk(join(a.b.tmp, 'Copy'))), true);
});

const hall = (calibrated?: Line | true): SavedMapping => ({ format: 1, id: 'hall', name: 'Hall: 1', at: '2026-12-25T10:00:00.000Z', screens: { wall: { name: 'Wall', width: 1920, height: 1080, ...calibrated && { calibrated } } } }), got = (r: Awaited<ReturnType<typeof mappingIn>>) => { assert.ok(r.ok, r.ok ? '' : r.reason); return r.mapping; }, not = (r: { ok: true } | { ok: false; reason: string }) => { assert.ok(!r.ok); return r.reason; };
test('a saved mapping of an older project gets the file of its screen, also when that screen lies otherwise now', async t => {
  const a = await app(t, old), p: Project = { ...project(), mappings: { hall: hall(true) } }, r = await a.save(null, p); assert.deepEqual(r.lines, { wall: want });
  const is = await a.disk(); assert.equal(wall(is), undefined); assert.deepEqual(is.mappings!.hall!.screens.wall!.calibrated, want); assert.deepEqual(withLines(p, r.lines!), is); assert.deepEqual(a.b.calibrations(), ['North.mpcdi']);
  // Save As writes it from the document; a file that nobody can read goes along as it is.
  writeFileSync(join(a.b.root, 'mappings/bad.json'), '{ no'); const o = await a.all.open(a.b.root); assert.ok(o.ok); assert.ok(o.opened.project.mappingsUnread!.bad); const to = join(a.b.tmp, 'Copy'), s = await a.all.save({ session: o.opened.session, project: o.opened.project, as: true, force: false, without: false }, to); assert.ok(s.ok);
  assert.deepEqual(readdirSync(join(to, 'mappings')).sort(), ['bad.json', 'hall.json']); assert.equal(readFileSync(join(to, 'mappings/bad.json'), 'utf8'), '{ no'); assert.deepEqual((await a.disk(to)).mappings, is.mappings);
});
test('a mapping as one file: its calibration file is inside, and lies in the other project', async t => {
  const b = bench(t), f = join(b.tmp, 'hall.ixmap'), far = join(b.tmp, 'Far'); mkdirSync(far); await bringLine(b.root, b.from);
  assert.deepEqual(await mappingOut(b.root, hall(want), f), { ok: true }); assert.ok(!readFileSync(f, 'utf8').includes(b.tmp.replaceAll('\\', '\\\\')), 'no place of this PC');
  const m = got(await mappingIn(far, f)); assert.deepEqual(m, hall(want)); assert.ok(readFileSync(lineAt(far, FILE)).equals(north));
  // The same bytes are there once; another file of that name gets a name of its own, and the mapping says it.
  assert.deepEqual(got(await mappingIn(far, f)), m); assert.deepEqual(b.calibrations(far), ['North.mpcdi']); writeFileSync(join(far, FILE), other); const n = got(await mappingIn(far, f)).screens.wall!.calibrated as Line; assert.notEqual(n.file, FILE); assert.ok(readFileSync(lineAt(far, n.file)).equals(north)); assert.ok(readFileSync(lineAt(far, FILE)).equals(other));
  assert.deepEqual(await mappingOut(null, hall(), f), { ok: true }); assert.deepEqual(got(await mappingIn(null, f)), hall()); assert.match(not(await mappingOut(null, hall(want), f)), /Save the project first/); assert.match(not(await mappingOut(far, hall({ file: 'assets/calibration/no.mpcdi', region: 'P1' }), f)), /not in the folder of the project/);
});
test('a mapping made by a stranger: refused in words, or harmless, and nothing of it lies outside of its place', async t => {
  const b = bench(t), f = join(b.tmp, 'x.ixmap'), data = north.toString('base64'), file = (name: string, bytes = data, region = 'P1') => writeFileSync(f, JSON.stringify({ kind: 'artlux-interactive-mapping', ...hall({ file: name, region }), files: { [name]: bytes } })), before = () => readdirSync(b.tmp).sort(), was = [...before(), 'x.ixmap'].sort();
  for (const [name, bytes, region, why] of [['assets/../../x.mpcdi', data, 'P1', /calibration file in the project/], ['C:/x.mpcdi', data, 'P1', /calibration file/], ['assets/x.mpcdi', 'AAAA', 'P1', /calibration file|cannot be used/], ['assets/x.mpcdi', data, 'P9', /no projector for "Wall"/], ['assets/x.mpcdi', 'not base64!', 'P1', /missing in it/]] as [string, string, string, RegExp][]) { file(name, bytes, region); assert.match(not(await mappingIn(b.root, f)), why); assert.deepEqual(b.calibrations(), []); }
  for (const name of ['assets/con.mpcdi', 'assets/a<b>|?.mpcdi', 'assets/ .mpcdi', `assets/${'x'.repeat(300)}.mpcdi`]) { file(name); const c = got(await mappingIn(b.root, f)).screens.wall!.calibrated as Line; assert.match(c.file, /^assets\/calibration\/[\w .-]+\.mpcdi$/); assert.ok(readFileSync(lineAt(b.root, c.file)).equals(north)); }
  file('assets/x.mpcdi'); assert.match(not(await mappingIn(null, f)), /save the project first/); assert.match(not(await mappingIn(b.root, b.root)), /not a file/); assert.match(not(await mappingIn(b.root, join(b.tmp, 'gone.ixmap'))), /cannot be used/);
  writeFileSync(f, 'PK\0'); assert.match(not(await mappingIn(b.root, f)), /not a mapping/); assert.deepEqual(before(), was);
});
