// On a real disk. Only below a folder of its own.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { addProject, listProjects, makeShow, missingOf, projectFolder, readShow, saveShow } from '../src/folder.ts';
import type { Row, ShowFile } from '../src/index.ts';

const tmp = fs.realpathSync.native(fs.mkdtempSync(join(tmpdir(), 'ix-show-')));
after(() => fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }));
const at = (...p: string[]) => join(tmp, ...p), put = (f: string, text: string | Buffer) => { fs.mkdirSync(join(f, '..'), { recursive: true }); fs.writeFileSync(f, text); return f; };
/** Each file and folder below, with what is in it and when it was written. */
const all = (dir: string, times = false) => Object.fromEntries((fs.readdirSync(dir, { recursive: true }) as string[]).sort().map(f => { const s = fs.statSync(join(dir, f)); return [f.replace(/\\/g, '/'), (s.isFile() ? fs.readFileSync(join(dir, f)).toString('latin1') : 'folder') + (times ? ` ${s.mtimeMs}` : '')]; }));
const film = Buffer.alloc(3 << 20, 7);
const project = (dir: string, word = 'x') => { put(join(dir, 'project.json'), `{"name":"${word}"}`); put(join(dir, 'room.json'), '{}'); put(join(dir, 'pucks/menu.json'), '{}'); put(join(dir, 'assets/films/sea.mp4'), film); put(join(dir, 'assets/fonts/a.woff2'), word); fs.mkdirSync(join(dir, 'assets/empty')); return dir; };
const show = async (name: string) => { const r = await makeShow(at(name)); assert.ok(r.ok, r.ok ? '' : r.reason); return r; };
const row = (id: string, project: string): Row => ({ id, project, stays: { for: 'hand' } });
const halves = (dir: string) => fs.readdirSync(dir).filter(n => n.startsWith('.'));
const link = (to: string, from: string) => fs.symlinkSync(to, from, 'junction');

test('a show is made, saved and read, and to read it changes nothing', async () => {
  const s = await show('My show'); assert.equal(s.file.name, 'My show'); assert.deepEqual(fs.readdirSync(s.dir).sort(), ['projects', 'show.json']);
  const p = await addProject({ dir: s.dir, from: project(at('elsewhere/Night by the sea')) }); assert.deepEqual(p, { ok: true, project: 'projects/Night by the sea', copied: true });
  const file: ShowFile = { ...s.file, rows: [row('a', 'projects/Night by the sea'), row('b', 'projects/Gone')] }, w = await saveShow(s.dir, file, s.text); assert.ok(w.ok);
  const before = all(s.dir, true), r = await readShow(s.dir); assert.ok(r.ok); assert.deepEqual(r.file, file); assert.deepEqual(Object.keys(r.missing), ['b']); assert.match(r.missing.b!, /renamed or moved/); await listProjects(s.dir); assert.deepEqual(all(s.dir, true), before);
  // What did not change is not written.
  assert.ok((await saveShow(s.dir, file, r.text)).ok); assert.deepEqual(all(s.dir, true), before);
});
test('the saved mappings of a project come along, and one that differs makes it another project', async () => {
  const s = await show('mapped'), from = project(at('src-mapped/Piece')), f = (n: string) => join(s.dir, 'projects/Piece/mappings', n); put(join(from, 'mappings/museum.json'), '{"id":"museum"}'); put(join(from, 'mappings/studio.json'), '{"id":"studio"}');
  assert.deepEqual(await addProject({ dir: s.dir, from }), { ok: true, project: 'projects/Piece', copied: true }); assert.deepEqual([fs.readFileSync(f('museum.json'), 'utf8'), fs.readFileSync(f('studio.json'), 'utf8')], ['{"id":"museum"}', '{"id":"studio"}']);
  put(join(from, 'mappings/studio.json'), '{"id":"studio","v":2}'); assert.deepEqual(await addProject({ dir: s.dir, from }), { ok: true, project: 'projects/Piece 2', copied: true });
});
test('what another program has saved is not lost', async () => {
  const s = await show('two'), theirs = put(join(s.dir, 'show.json'), s.text.replace('"two"', '"theirs"')), mine = { ...s.file, name: 'mine' };
  const r = await saveShow(s.dir, mine, s.text); assert.ok(!r.ok && r.changed); assert.match(fs.readFileSync(theirs, 'utf8'), /theirs/);
  assert.ok((await saveShow(s.dir, mine, s.text, true)).ok); assert.match(fs.readFileSync(theirs, 'utf8'), /mine/);
  // Many at once: one wins, the others are told, and the file is whole.
  const now = fs.readFileSync(theirs, 'utf8'), many = await Promise.all(Array.from({ length: 20 }, (_, i) => saveShow(s.dir, { ...mine, name: `n${i}` }, now))); assert.equal(many.filter(m => m.ok).length, 1); assert.ok((await readShow(s.dir)).ok); assert.deepEqual(halves(s.dir), []);
  const bad = await saveShow(s.dir, { ...mine, fade: 99 }, now, true); assert.ok(!bad.ok); assert.equal(fs.readdirSync(s.dir).some(n => n.endsWith('.tmp')), false);
});
test('what can be saved can be opened again, also the largest', async () => {
  const s = await show('large');
  const id = (c: string, i: number) => `${c}${i}`.padEnd(64, 'x'), rows = Array.from({ length: 200 }, (_, i) => row(id('r', i), `projects/${`${i}`.padEnd(220, 'é')}`)), hours = Array.from({ length: 200 }, (_, h) => ({ id: id('h', h), time: '10:00', first: '2026-01-01', last: '2026-12-31', days: [0, 1, 2, 3, 4, 5], do: { start: rows[0]!.id, turns: rows.slice(0, 10).map(r => ({ row: r.id, stays: { for: 'minutes' as const, n: 1234.5678 } })) } }));
  const file: ShowFile = { ...s.file, rows, hours, closed: Array.from({ length: 200 }, () => ({ first: '2026-01-01', last: '2026-12-31' })) }, w = await saveShow(s.dir, file, s.text); assert.ok(w.ok, !w.ok ? w.reason : ''); const r = await readShow(s.dir); assert.ok(r.ok, !r.ok ? r.reason : ''); assert.deepEqual(r.file, file);
});
test('a damaged file is said, and stays as it is', async () => {
  const s = await show('damaged'), f = join(s.dir, 'show.json');
  for (const text of ['', '{', s.text.slice(0, 40), 'null', '[]', '{"format":1}', '{"format":9}', '\0'.repeat(200), ' '.repeat(1.1e6), JSON.stringify({ ...s.file, rows: [row('a', '../outside')] })]) { fs.writeFileSync(f, text); const r = await readShow(s.dir); assert.ok(!r.ok); assert.match(r.reason, /cannot be opened: .+\.$/); assert.doesNotMatch(r.reason, /JSON|undefined|\[object/); assert.equal(fs.readFileSync(f, 'utf8'), text); }
  fs.writeFileSync(f, `\uFEFF${s.text}`); assert.ok((await readShow(s.dir)).ok);
  assert.ok(!(await readShow(at('nowhere'))).ok); assert.ok(!(await readShow(tmp)).ok);
});
test('no show over another one, and none inside a project', async () => {
  const s = await show('here'), text = s.text; assert.ok(!(await makeShow(s.dir, 'again')).ok); assert.equal(fs.readFileSync(join(s.dir, 'show.json'), 'utf8'), text);
  const p = project(at('a project')), before = all(p, true); assert.ok(!(await makeShow(p)).ok); assert.ok(!(await makeShow(join(p, 'assets/show'))).ok); assert.deepEqual(all(p, true), before);
  // A folder that holds projects already becomes a show, and they stay.
  project(at('full/One')); const f = await makeShow(at('full')); assert.ok(f.ok); assert.deepEqual((await listProjects(at('full'))).projects.map(p => p.project), ['One']);
});
test('projects are found as Show finds them', async () => {
  const d = at('find'); for (const p of ['B', 'a', 'hall/deep/C', 'assets/no', 'node_modules/no', '.hidden/no', '1/2/3/4/5/6/far', '1/2/3/4/5/6/7/too far']) put(join(d, p, 'project.json'), '{}'); put(join(d, 'B/inside/project.json'), '{}'); link(at('find/hall'), join(d, 'loop')); link(d, join(d, 'hall/up'));
  const r = await listProjects(d); assert.deepEqual(r.projects.map(p => p.project), ['a', 'B', '1/2/3/4/5/6/far', 'hall/deep/C']); assert.equal(r.more, true); assert.equal(r.projects[3]!.rel, 'hall/deep');
  for (let i = 0; i < 505; i++) put(at('many', `p${i}`, 'project.json'), '{}'); const m = await listProjects(at('many')); assert.equal(m.projects.length, 500); assert.equal(m.more, true);
  assert.ok((await listProjects(at('nowhere'))).away);
});
test('a project is copied whole, never over another one, and never twice', async () => {
  const s = await show('add'), from = project(at('src/Sea')), before = all(from, true); let last: [number, number] = [0, 0];
  put(join(from, 'assets/.keep'), ''); const was = all(from, true);
  const add = (f: string) => addProject({ dir: s.dir, from: f, progress: (a, b) => { last = [a, b]; } });
  assert.deepEqual(await add(from), { ok: true, project: 'projects/Sea', copied: true }); assert.deepEqual(all(join(s.dir, 'projects/Sea')), all(from)); assert.equal(last[0], last[1]); assert.ok(last[1] >= film.length); assert.deepEqual(all(from, true), was); assert.notDeepEqual(was, before);
  assert.deepEqual(await add(from), { ok: true, project: 'projects/Sea', copied: false });
  // Another project of this name, on Windows and macOS also with small letters.
  assert.deepEqual(await add(project(at('src2/sea'), 'other')), { ok: true, project: 'projects/sea 2', copied: true }); assert.match(fs.readFileSync(join(s.dir, 'projects/Sea/project.json'), 'utf8'), /"x"/);
  // It lies in the show, wherever.
  project(join(s.dir, 'more/Own')); assert.deepEqual(await add(join(s.dir, 'more/Own')), { ok: true, project: 'more/Own', copied: false });
  assert.deepEqual(halves(s.dir), []); assert.deepEqual(fs.readdirSync(join(s.dir, 'projects')).sort(), ['Sea', 'sea 2']);
});
test('two at once get two folders', async () => {
  const s = await show('race'), r = await Promise.all(['r1', 'r2', 'r3'].map(d => addProject({ dir: s.dir, from: project(at(d, 'Same'), d) }))); assert.ok(r.every(x => x.ok && x.copied)); assert.deepEqual(r.map(x => x.ok && x.project).sort(), ['projects/Same', 'projects/Same 2', 'projects/Same 3']);
  for (const x of r) if (x.ok) assert.equal(Object.keys(all(join(s.dir, x.project))).length, Object.keys(all(at('r1/Same'))).length); assert.deepEqual(halves(s.dir), []);
});
test('stopped, too full, a link, or not a project: nothing is left', async () => {
  const s = await show('stop'), from = project(at('src3/Long')), clean = () => { assert.deepEqual(halves(s.dir), []); assert.deepEqual(fs.readdirSync(join(s.dir, 'projects')), []); };
  const c = new AbortController(); let seen = 0; const r = await addProject({ dir: s.dir, from, signal: c.signal, progress: d => { seen = d; assert.equal(halves(s.dir).length, 1); c.abort(); } }); assert.deepEqual(r, { ok: false, reason: '' }); assert.ok(seen > 0 && seen < film.length); clean();
  const f = await addProject({ dir: s.dir, from, free: async () => 1e6 }); assert.ok(!f.ok); assert.match(f.reason, /too full/); clean();
  const n = await addProject({ dir: s.dir, from: at('src3') }); assert.ok(!n.ok); assert.match(n.reason, /not a project/);
  const up = await addProject({ dir: s.dir, from: (put(at('stop/../holder/project.json'), '{}'), at('holder')) }); assert.ok(up.ok); fs.rmSync(join(s.dir, 'projects/holder'), { recursive: true });
  fs.mkdirSync(at('outside')); link(at('outside'), join(from, 'assets/linked')); const l = await addProject({ dir: s.dir, from }); assert.ok(!l.ok); assert.match(l.reason, /link/); clean();
  assert.ok(!(await addProject({ dir: s.dir, from: at('nowhere') })).ok);
  // `projects` leads somewhere else.
  fs.rmdirSync(join(s.dir, 'projects')); link(at('outside'), join(s.dir, 'projects')); fs.unlinkSync(join(from, 'assets/linked')); const o = await addProject({ dir: s.dir, from }); assert.ok(!o.ok); assert.deepEqual(fs.readdirSync(at('outside')), []); assert.deepEqual(halves(s.dir), []);
});
test('a project that holds the show is not copied into it', async () => {
  const s = await show('host/show'); put(at('host/project.json'), '{}'); const r = await addProject({ dir: s.dir, from: at('host') }); assert.ok(!r.ok); assert.match(r.reason, /holds the show/);
});
test('a row never leads out of the show', async () => {
  const s = await show('links'); project(at('far/P')); link(at('far/P'), join(s.dir, 'projects/P')); const r = await projectFolder(s.dir, 'projects/P'); assert.ok(!r.ok); assert.match(r.reason, /link/); assert.ok(!(await projectFolder(s.dir, '../far/P')).ok); assert.ok(!(await projectFolder(s.dir, 'projects')).ok);
  assert.deepEqual(Object.keys(await missingOf(s.dir, { ...s.file, rows: [row('a', 'projects/P')] })), ['a']);
});
test('carried to another place, all of it is there', async () => {
  const s = await show('Here/Tour'), rows: Row[] = []; for (const n of ['One', 'Two', 'Pièce']) { const p = await addProject({ dir: s.dir, from: project(at('home', n), n) }); assert.ok(p.ok); rows.push(row(n[0]!, p.project)); }
  assert.ok((await saveShow(s.dir, { ...s.file, rows, hours: [{ id: 'h', time: '09:00', do: { start: 'O' } }] }, s.text)).ok); const was = all(s.dir);
  fs.cpSync(s.dir, at('Elsewhere/Another name'), { recursive: true }); for (const d of ['Here', 'home']) fs.rmSync(at(d), { recursive: true });
  const r = await readShow(at('Elsewhere/Another name')); assert.ok(r.ok); assert.deepEqual(r.missing, {}); assert.equal(r.file.name, 'Tour'); assert.deepEqual(all(r.dir), was);
  for (const w of r.file.rows) { const p = await projectFolder(r.dir, w.project); assert.ok(p.ok && p.path.startsWith(r.dir)); assert.ok(fs.readFileSync(join(p.path, 'assets/films/sea.mp4')).equals(film)); }
  assert.equal(Object.values(was).some(t => t.includes(tmp) || t.includes(tmp.replaceAll('\\', '\\\\'))), false, 'no path of this PC');
});
test('a mapping that is too large to be read goes into the show as it is', async () => {
  const s = await show('huge'), from = project(at('src-huge/Big')), big = Buffer.alloc(33e6, 32); put(join(from, 'mappings/big.json'), big);
  assert.deepEqual(await addProject({ dir: s.dir, from }), { ok: true, project: 'projects/Big', copied: true }); assert.ok(fs.readFileSync(join(s.dir, 'projects/Big/mappings/big.json')).equals(big));
});
