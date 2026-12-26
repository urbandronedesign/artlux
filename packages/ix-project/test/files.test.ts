import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openProject, saveProject } from '../src/index.ts';
import { project, sortWires } from './help.ts';

const saved = () => saveProject(project());
function open(files: Record<string, string>) {
  const r = openProject(files);
  assert.ok(r.ok, r.ok ? '' : r.reason);
  return r;
}
function no(path: string, change: (data: any) => any, reason: RegExp) {
  const files = saved(), out = change(JSON.parse(files[path]!));
  const r = openProject({ ...files, [path]: typeof out === 'string' ? out : JSON.stringify(out) });
  assert.ok(!r.ok, `accepted: ${reason}`);
  assert.match(r.reason, reason);
}

test('open gives back what was saved, byte for byte', () => {
  const files = saved(), r = open(files);
  assert.deepEqual(sortWires(r.project), sortWires(project()));
  assert.deepEqual(r.problems, []);
  assert.deepEqual(saveProject(r.project), files);
  assert.deepEqual(Object.keys(files), ['project.json', 'channels.json', 'room.json', 'blocks/quiz.json', 'blocks/stones.json', 'blocks/water.json', 'pucks/menu.json']);
  for (const text of Object.values(files)) assert.ok(text.endsWith('}\n') && !text.includes('\r'));
});

test('the text does not depend on the order of keys, and arrows keep theirs', () => {
  const turned = (v: any): any => Array.isArray(v) ? v.map(turned) : typeof v === 'object' && v ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, turned(x)])) : v;
  assert.deepEqual(saveProject(turned(project())), saved());
  const p: any = structuredClone(project());
  p.root.nodes.logic.machine.arrows.reverse();
  assert.deepEqual(open(saveProject(p)).project.root.nodes.logic!.machine!.arrows.map(a => a.id), ['a5', 'a4', 'a3', 'a2', 'a1']);
});

test('one moved node changes one line', () => {
  const p: any = structuredClone(project());
  p.root.nodes.water.at = [1, 2];
  const a = saved()['project.json']!.split('\n'), b = saveProject(p)['project.json']!.split('\n');
  assert.equal(a.length, b.length);
  assert.equal(a.filter((line, i) => line !== b[i]).length, 1);
});

test('a BOM and backslashes are fine; other files are left alone', () => {
  const files = Object.fromEntries(Object.entries(saved()).map(([k, v]) => [k.replace('/', '\\'), '\uFEFF' + v]));
  assert.deepEqual(open({ ...files, 'assets/x.txt': 'not json', 'blocks/water.json.bak': '{' }).project.root.nodes, project().root.nodes);
});

test('fields of a newer version are kept', () => {
  const files = saved();
  const add = (path: string, f: (d: any) => void) => { const d = JSON.parse(files[path]!); f(d); files[path] = JSON.stringify(d); };
  add('project.json', d => { d.later = { a: [1] }; d.root.nodes.water.colour = 'blue'; });
  add('channels.json', d => { d.folders = ['x']; d.channels.hour.glow = 1; });
  add('room.json', d => { d.light = 2; });
  add('blocks/water.json', d => { d.licence = 'free'; });
  const out = saveProject(open(files).project);
  assert.deepEqual(JSON.parse(out['project.json']!).later, { a: [1] });
  assert.match(out['project.json']!, /"colour": "blue"/);
  assert.deepEqual(JSON.parse(out['channels.json']!).folders, ['x']);
  assert.match(out['channels.json']!, /"glow": 1/);
  assert.equal(JSON.parse(out['room.json']!).light, 2);
  assert.equal(JSON.parse(out['blocks/water.json']!).licence, 'free');
  assert.deepEqual(saveProject(open(out).project), out);
});

test('formats: newer refused, older upgraded', () => {
  for (const path of Object.keys(saved())) no(path, d => ({ ...d, format: /^(blocks|pucks)/.test(path) ? 3 : 2 }), new RegExp(`${path}: it was made by a newer version`));
  no('project.json', d => ({ ...d, format: 0 }), /too old/);
  no('project.json', d => ({ ...d, format: '1' }), /format is missing/);
  const files = saved(), old = JSON.parse(files['project.json']!);
  old.title = old.name; delete old.name; old.format = 0;
  files['project.json'] = JSON.stringify(old);
  const r = openProject(files, { upgrades: { 0: (kind, d) => { assert.equal(kind, 'project'); const { title, ...rest } = d; return { ...rest, name: title }; } } });
  assert.ok(r.ok);
  assert.deepEqual(sortWires(r.project), sortWires(project()));
  const bad = openProject(files, { upgrades: { 0: () => { throw new Error('boom'); } } });
  assert.ok(!bad.ok);
});

test('hostile files get a reason with the file and the place, never a throw', () => {
  for (const path of ['project.json', 'channels.json', 'room.json']) {
    const files = saved(); delete files[path];
    const r = openProject(files);
    assert.ok(!r.ok && r.reason.includes(`${path}: this file is missing`));
  }
  for (const text of ['', '{', 'null', '[]', '1', '"x"', '['.repeat(100000), `{"format":1,"a":${'['.repeat(5000)}${']'.repeat(5000)}}`]) no('blocks/water.json', () => text, /^blocks\/water\.json: /);
  no('project.json', d => { delete d.root; return d; }, /project\.json: root is missing/);
  no('project.json', d => { d.root.nodes.water.at = [1]; return d; }, /root\.nodes\.water\.at must be two numbers/);
  no('project.json', d => { d.root.nodes.water.use = 'block:..'; return d; }, /root\.nodes\.water\.use/);
  no('project.json', d => { d.root.nodes['a.b'] = d.root.nodes.water; return d; }, /"a\.b" cannot be used/);
  no('project.json', d => { d.root.wires[0] = { from: ['a'], to: 1 }; return d; }, /root\.wires\[0\]\.from/);
  no('project.json', d => { d.blocks = {}; return d; }, /"blocks" does not belong/);
  no('project.json', d => JSON.stringify(d).replace('"nodes":{', '"nodes":{"__proto__":{"use":"in","at":[0,0]},'), /reserved name "__proto__"/);
  no('project.json', d => { d.root.nodes.constructor = d.root.nodes.water; return d; }, /reserved name "constructor"/);
  no('project.json', d => JSON.stringify(d).replace('"at":[208,104]', '"at":[1e999,0]'), /finite/);
  no('channels.json', d => { d.channels.hour.kind = 'event'; return d; }, /channels\.hour\.kind/);
  no('room.json', d => { d.outputs.wall.kind = 'laser'; return d; }, /outputs\.wall: the kind/);
  no('blocks/quiz.json', d => { d.graph.nodes.au.machine.arrows[0].when = {}; return d; }, /arrows\[0\]\.when must have one of/);
  no('blocks/water.json', d => { d.id = 'fire'; return d; }, /named "water" but its id says "fire"/);
  const files = saved();
  const twin = openProject({ ...files, 'blocks/Water.json': files['blocks/water.json']!.replace('"id": "water"', '"id": "Water"') });
  assert.ok(!twin.ok && /capitals/.test(twin.reason));
  assert.equal(Object.prototype.hasOwnProperty.call(Object.prototype, 'use'), false);
});

test('a broken pointer opens, and is shown as a problem', () => {
  const files = saved(); delete files['blocks/water.json'];
  assert.ok(open(files).problems.some(p => /is missing/.test(p.text)));
});
