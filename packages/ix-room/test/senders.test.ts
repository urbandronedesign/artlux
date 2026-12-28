// A picture for other programs: its layers stand where those of a screen stand, and what only it needs is marked, so that nobody draws it while nothing is sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GraphNode, Output, Picture, Project, Value } from '@artlux/ix-contracts';
import { evaluateRoom } from '../src/index.ts';

const sender = (name: string, by: 'ndi' | 'spout'): Output => ({ kind: 'sender', name, by, width: 1280, height: 720 });
const node = (use: string, Output: string): GraphNode => ({ use: `artlux/${use}@1`, at: [0, 0], set: { Output } });
const piece = (outputs: Project['room']['outputs'], nodes: Project['root']['nodes']): Project => ({ format: 1, name: 'Piece', root: { nodes, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs } });
const scene = (id: string): Picture => ({ kind: 'scene', run: 0, node: id, width: 1920, height: 1080 }), film: Picture = { kind: 'film', player: '0/f/1', file: 'f.mp4', time: 0, playing: true };
const pictures = (l: Record<string, unknown>) => Object.fromEntries(Object.entries(l).map(([k, Picture]) => [`0/${k}`, { Picture: Picture as Value }]));

test('its layers are in `screens`, also those of one that nothing is wired to', () => {
  const p = piece({ wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, stream: sender('Stream', 'ndi'), feed: sender('Feed', 'spout'), free: sender('Free', 'ndi') }, { wall: node('screen', 'wall'), a: node('ndi-sender', 'stream'), b: node('spout-sender', 'feed') });
  const f = evaluateRoom(p, pictures({ wall: null, a: film, b: { kind: 'mix', a: film, b: null, amount: 0.25 } }), 0);
  assert.deepEqual(f.problems, []); assert.deepEqual(f.screens.stream!.map(l => [l.key, l.opacity]), [['film:0/f/1', 1]]); assert.deepEqual(f.screens.feed!.map(l => l.opacity), [1, 0.25]);
  assert.deepEqual([f.screens.wall, f.screens.free], [[], []]); assert.equal(f.pieces, undefined);
});
test('a scene that only a sender needs is marked; one that a screen shows too is not, and stays one', () => {
  const p = piece({ wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, stream: sender('Stream', 'ndi') }, { wall: node('screen', 'wall'), a: node('ndi-sender', 'stream') });
  const both = evaluateRoom(p, pictures({ wall: scene('sea'), a: { kind: 'stack', layers: [{ picture: scene('sea'), opacity: 1 }, { picture: scene('words'), opacity: 1 }] } }), 0);
  assert.deepEqual(both.scenes!.map(s => [s.key, s.sent, s.shown]), [['0/sea', undefined, true], ['0/words', true, true]]);
  // Silent on the wall, seen by the sender.
  assert.deepEqual(evaluateRoom(p, pictures({ wall: { kind: 'mix', a: film, b: scene('sea'), amount: 0 }, a: scene('sea') }), 0).scenes!.map(s => [s.key, s.sent, s.shown]), [['0/sea', undefined, true]]);
});
test('a node for the other way, or for a screen, is told so and sends nothing', () => {
  const p = piece({ wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, stream: sender('Stream', 'ndi') }, { a: node('spout-sender', 'stream'), b: node('ndi-sender', 'wall') });
  const f = evaluateRoom(p, pictures({ a: film, b: film }), 0);
  assert.deepEqual(f.problems.map(x => x.text).sort(), ['NDISender cannot use "Wall": it is a screen.', 'SpoutSender cannot use "Stream": it sends by NDI.']); assert.deepEqual(f.screens, { wall: [], stream: [] });
});
