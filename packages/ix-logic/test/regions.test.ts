// The logic starts no run for a frame: the graph does that by itself (packages/ix-graph/src/regions.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Part, Project } from '@artlux/ix-contracts';
import { auto, n, part, Play, proj, sound } from './helper.ts';

const frame = (p: Part): Part => ({ ...p, format: 2, inputs: [{ name: 'Go', kind: 'event' }], region: { kind: 'each', size: [168, 72] } });
const inner = part('small', { b: n('artlux/button@1') }), each = frame(part('each', { x: n('block:small') }));
const p = (more: Project['root']['nodes'] = {}, w = ''): Project => proj({ e: n('block:each'), s: n('block:small'), b: n('artlux/button@1'), ...more }, w, { blocks: [each, inner] });

test('no run for a frame, and none for what stands in it', () => { const s = new Play(p()); assert.deepEqual(s.runs('e'), []); assert.equal(s.runs('s').length, 1); assert.deepEqual(s.runs('x'), []); sound(s.p, s.v); s.time(1000); assert.deepEqual(s.runs('e'), []); });
test('an event to a frame is handed to the graph, for its node', () => { const s = new Play(p({}, 'b.Pressed > e.Go')); s.fire('b', 'Pressed'); assert.deepEqual(s.said(), ['0/e.Go']); s.quiet('unheard', 'refused'); });
test('an edit makes a block a frame and back: the run goes and comes', () => { const s = new Play({ ...p(), blocks: { small: inner, each: { ...part('each', { x: n('block:small') }), inputs: each.inputs } } }); assert.equal(s.runs('e').length, 1); s.edit(p()); assert.deepEqual(s.runs('e'), []); assert.deepEqual(s.runs('x'), []); sound(s.p, s.v); s.edit({ ...p(), blocks: { small: inner, each: { ...part('each', { x: n('block:small') }), inputs: each.inputs } } }); assert.equal(s.runs('e').length, 1); sound(s.p, s.v); });
test('no state plays a frame, also when a file says so', () => { const s = new Play(p({ a: auto({ one: { play: 'e' } }) })); assert.deepEqual(s.runs('e'), []); });
