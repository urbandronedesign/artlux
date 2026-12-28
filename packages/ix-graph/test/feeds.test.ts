// Running of NDIReceiver and SpoutReceiver, which the caller tells (`FrameIn.feeds`), and which senders must be open for it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateFrame, feedsOf, registry, startFrame } from '../src/index.ts';
import { n, part, project, visit } from './help.ts';

const rx = (source: string, kind = 'ndi') => n(`${kind}-receiver`, { set: { Source: source } });

test('Running: true while the caller says that pictures of this very sender arrive; nobody can tell: each chosen one counts', () => {
  const p = project({ a: rx(' PC (Cam) '), b: rx('PC (Cam)', 'spout'), c: rx('') });
  const at = (feeds?: string[]) => { const { values } = evaluateFrame(p, registry, visit(), startFrame(), { t: 10, orders: [], pucks: [], touches: [], ...(feeds && { feeds }) }); return ['a', 'b', 'c'].map(k => values[`0/${k}`]!.Running); };
  assert.deepEqual(at(), [true, true, false]);
  assert.deepEqual(at([]), [false, false, false]);
  assert.deepEqual(at(['ndi/PC (Cam)']), [true, false, false], 'the same name by Spout is another sender');
  assert.deepEqual(at(['spout/PC (Cam)', 'ndi/other']), [false, true, false]);
});

test('it goes on and off with what is told, and the picture stays', () => {
  const p = project({ a: rx('Cam'), s: n('switch') }, 'a.Running > s.Which'); let state = startFrame();
  const got = [[], ['ndi/Cam'], ['ndi/Cam'], []].map((feeds, i) => { const r = evaluateFrame(p, registry, visit(), state, { t: (i + 1) * 10, orders: [], pucks: [], touches: [], feeds }); state = r.state; assert.ok(r.values['0/a']!.Picture); return r.values['0/a']!.Running; });
  assert.deepEqual(got, [false, true, true, false]);
});

test('to open: all chosen ones of what is played, or only those whose Running is wired', () => {
  const inner = part('b', [], [], { r: rx('inner'), s: n('switch'), quiet: rx('quiet') }, 'r.Running > s.Which; quiet.Picture > out.P');
  const p = project({ used: rx('a'), plain: rx('a', 'spout'), sink: n('switch'), here: n('block:b'), ui: n('puck:u') }, 'used.Running > sink.Which', { blocks: { b: inner, unused: part('unused', [], [], { r: rx('never'), s: n('switch') }, 'r.Running > s.Which') }, pucks: { u: part('u', [], [], { r: rx('page'), s: n('switch') }, 'r.Running > s.Which') } });
  assert.deepEqual(feedsOf(p).sort(), ['ndi/a', 'ndi/inner', 'ndi/page', 'ndi/quiet', 'spout/a']);
  assert.deepEqual(feedsOf(p, true).sort(), ['ndi/a', 'ndi/inner', 'ndi/page']);
});
