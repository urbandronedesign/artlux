// The child in the clothes of the native engine, with a false page and false windows.
import './hook.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Host, ToPage, Wanted } from '../src/index.ts';
const { createBrowserChild } = await import('../src/child.ts');

const stage = () => {
  let say!: Parameters<Host['page']>[0]['say']; const said: ToPage[] = [], lists: Wanted[][] = [], files: [number, string][][] = [];
  const host: Host = {
    page: on => { say = on.say; return { post: m => { said.push(m); }, port() {}, close() {} }; },
    windows: { set(list) { lists.push(list); return { sizes: Object.fromEntries(list.map(w => [w.id, { w: w.place.width, h: w.place.height }])), refused: {} }; }, first() {}, front() {}, close() {} },
    lamps: { push: () => {}, configure() {}, stats: () => ({ pps: 0, universes: 0 }), why: '' }, files: all => { files.push([...all]); }, hidden: true, log() {},
  };
  const c = createBrowserChild(host); let rev = 0;
  const doc = (projectors: object[], sources: object = {}) => c.stdin.write(`${JSON.stringify({ type: 'doc', doc: { rev: ++rev, gamma: 2.2, port: 7000, defaults: { protocol: 'artnet', ip: '127.0.0.1', broadcast: false }, surfaces: [], lights: [], projectors, sources } })}\n`);
  const paths = () => Object.values((said.findLast(m => m.kind === 'doc') as Extract<ToPage, { kind: 'doc' }>).doc.sources).map(s => ('path' in s ? s.path : ''));
  return { c, say, doc, lists, files, paths, end: () => c.stdin.end() };
};
const at = (x: number, width = 1920) => ({ x, y: 0, width, height: 1080 });

test('a screen that goes to another monitor gets a new window; one with a title bar keeps its own', () => {
  const s = stage(), names = () => s.lists.at(-1)!.map(w => w.name);
  s.doc([{ id: 'a', bounds: at(0) }, { id: 'b', window: at(10) }]); const [a, b] = names();
  s.doc([{ id: 'a', bounds: at(0), title: 'other' }, { id: 'b', window: at(50) }]); assert.deepEqual(names(), [a, b], 'the same monitor');
  // Some systems leave a window in full screen where it is, whatever place it is given.
  s.doc([{ id: 'a', bounds: at(1920) }, { id: 'b', window: at(50) }]); assert.notEqual(names()[0], a); assert.equal(names()[1], b);
  s.end();
});
test('a file that comes back has its old address, so the page still has its picture; only what is shown can be read', () => {
  const s = stage(), one = { a: { kind: 'image', path: '/p/one.png' } };
  s.doc([], one); const [was] = s.paths(); s.doc([], { b: { kind: 'image', path: '/p/two.png' } });
  assert.deepEqual(s.files.at(-1)!.map(([, p]) => p), ['/p/two.png']); s.doc([], one); assert.equal(s.paths()[0], was); s.end();
});
test('a page that falls over a frame: the reason is said before the end, and nothing after it', async () => {
  const s = stage(), out: any[] = []; s.c.stdout.on('data', d => out.push(...String(d).trim().split('\n').map(l => JSON.parse(l))));
  const code = new Promise(r => { s.c.on('exit', r); }); s.say({ kind: 'up', adapter: 'x' }); s.say({ kind: 'failed', why: 'no texture' }); s.say({ kind: 'drew', n: 1, drawn: true });
  assert.equal(await code, 1); assert.deepEqual(out.map(m => m.type), ['hello', 'ends']); assert.match(out[1].why, /cannot draw them: no texture/);
});
