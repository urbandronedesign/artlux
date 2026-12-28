// A puck UI that comes and goes with a scene: `during` names the block that a state plays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ar, auto, n, num, part, Play, proj, sound } from './helper.ts';

const two = (more = {}) => proj({ a: auto({ x: { play: 'sea' }, y: { play: 'land' }, z: {} }, [ar('x>y', { word: 'go' }), ar('y>z', { word: 'go' }), ar('z>x', { word: 'go' })]), sea: n('block:sea'), land: n('block:land'), b: n('artlux/button@1'),
  one: n('puck:one', { puck: 1, during: 'sea' }), two: n('puck:two', { during: 'land' }), rest: n('puck:rest'), ...more }, 'b.P > a.go', { blocks: [part('sea', {}), part('land', {})], pucks: [part('one', { m: auto({ p: {} }) }), part('two', {}), part('rest', {})], channels: { c: num({ of: 'puck' }) } });
const ui = (p: Play, puck: 1 | 2) => p.v.runs[p.v.pucks[puck]?.run ?? -1]?.node;

test('each scene gives the pucks their UI; what is for no scene fills the gaps', () => {
  const p = new Play(two()); p.place(1).place(2); assert.deepEqual([ui(p, 1), ui(p, 2)], ['one', 'rest'], 'puck 2 has none in this scene'); p.hand('c', 5, 1); const rest = p.v.pucks[2]!.run;
  p.fire('b'); assert.equal(p.at(), 'y'); assert.deepEqual([ui(p, 1), ui(p, 2)], ['two', 'two']); assert.deepEqual(p.runs('one'), []); assert.equal(p.v.runs[rest!], undefined); assert.equal(p.v.pucks[1]!.channels.c, 5, 'what it chose stays'); sound(p.p, p.v);
  p.fire('b'); assert.deepEqual([ui(p, 1), ui(p, 2)], ['rest', 'rest']);
  p.fire('b'); assert.deepEqual([ui(p, 1), ui(p, 2)], ['one', 'rest']); p.lift(1); assert.deepEqual(p.runs('one'), []); p.place(1); assert.equal(ui(p, 1), 'one'); sound(p.p, p.v); p.quiet();
});
test('the same UI goes on in the next scene, an edit and a new visit put it right', () => {
  const p = new Play(two({ two: n('puck:rest', { during: 'land' }) })); p.place(2); const was = p.v.pucks[2]!.run; p.time(100); assert.equal(p.v.pucks[2]!.run, was, 'nothing changes, nothing starts again');
  p.edit(two({ rest: n('puck:rest', { during: 'sea' }) })); assert.equal(ui(p, 2), 'rest'); p.fire('b'); assert.equal(ui(p, 2), 'two'); p.send({ kind: 'newVisit' }); assert.equal(ui(p, 2), 'rest'); sound(p.p, p.v);
  p.edit(two({ rest: n('puck:rest', { during: 'land' }), two: n('puck:two', { puck: 1, during: 'gone' }) })); assert.equal(ui(p, 2), undefined); p.fire('b'); assert.equal(ui(p, 2), 'rest');
});
test('a puck UI that changes the scene as soon as it begins ends after a few turns', () => {
  const start = proj({ a: auto({ x: { play: 'sea' }, y: { play: 'land' } }, [ar('x>y', { word: 'l' }), ar('y>x', { word: 's' })]), sea: n('block:sea'), land: n('block:land'), one: n('puck:one', { during: 'sea' }), two: n('puck:one', { during: 'land' }) },
    'one.Go > a.l; two.Go > a.s', { blocks: [part('sea', {}), part('land', {})], pucks: [part('one', {}, 'in.start > out.Go', [{ name: 'Go', kind: 'event' }])] });
  const p = new Play(start); p.place(1); assert.ok(p.v.runs[0]); p.time(1000); sound(p.p, p.v);
});
test('a page that comes and goes with a state: before that of a scene, and before one that is always there', () => {
  const s = (state: string, graph?: string) => [{ ...(graph && { graph }), node: graph ? 'm' : 'a', state }], p = new Play(two({ two: n('puck:two', { states: [...s('y'), ...s('z')] }), one: n('puck:one', { during: 'sea' }), deep: n('puck:one', { puck: 2, states: s('open', 'block:land') }) }));
  p.place(1).place(2); assert.deepEqual([ui(p, 1), ui(p, 2)], ['one', 'one']); p.fire('b'); assert.deepEqual([ui(p, 1), ui(p, 2)], ['two', 'two']); const run = p.v.pucks[1]!.run; p.fire('b'); assert.deepEqual([ui(p, 1), ui(p, 2)], ['two', 'two']); assert.equal(p.v.pucks[1]!.run, run, 'in the second of its states it goes on'); p.fire('b'); assert.deepEqual([ui(p, 1), ui(p, 2)], ['one', 'one']); sound(p.p, p.v);
});
test('a state inside of a block, and a state inside of a state', () => {
  const p = new Play(proj({ a: auto({ x: { play: 'sea' }, y: { inside: auto({ q: {}, r: {} }, [ar('q>r', { word: 'go' })]).machine! } }, [ar('x>y', { word: 'on' })]), sea: n('block:sea'), b: n('artlux/button@1'), c: n('artlux/button@1'), in1: n('puck:one', { states: [{ graph: 'block:sea', node: 'm', state: 'open' }] }), in2: n('puck:two', { states: [{ node: 'a', inside: ['y'], state: 'r' }] }), rest: n('puck:rest') }, 'b.P > a.go; c.P > a.on',
    { blocks: [part('sea', { m: auto({ shut: {}, open: {} }, [ar('shut>open', { after: 500 })]) })], pucks: [part('one', {}), part('two', {}), part('rest', {})] }));
  p.place(1); assert.equal(ui(p, 1), 'rest'); p.time(600); assert.equal(ui(p, 1), 'in1'); p.fire('c'); assert.equal(ui(p, 1), 'rest', 'the block is gone, and its state with it'); p.fire('b'); assert.equal(ui(p, 1), 'in2'); sound(p.p, p.v);
});
