// Pictures that a hidden page draws: which are wanted, how large, and what is said of those that no output can show.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Picture, Value } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { evaluateRoom } from '../src/index.ts';

const scene = (run: number, node: string, width = 1920, height = 1080): Picture => ({ kind: 'scene', run, node, width, height }), film: Picture = { kind: 'film', player: '0/f/1', file: 'f.mp4', time: 0, playing: true };
const show = (wall: unknown, strip?: unknown) => evaluateRoom(autumn(), { '0/wall': { Picture: wall as Value }, ...strip !== undefined && { '0/strip': { Picture: strip as Value } } }, 5);
const texts = (f: ReturnType<typeof show>) => f.problems.filter(p => p.node === 'wall' || p.node === 'strip').map(p => p.text);
const wall = autumn().room.outputs.wall!.name, strip = autumn().room.outputs.strip!.name;

test('each drawn picture is wanted once, with its size, on whatever output it stands', () => {
  const mix: Picture = { kind: 'mix', a: scene(7, 'a', 100, 200), b: { kind: 'stack', layers: [{ picture: film, opacity: 1 }, { picture: scene(0, 'big', 3840, 2160), opacity: 0 }, { picture: scene(0, 'odd', 9e9, 1), opacity: 1 }] }, amount: 0.5 };
  const f = show(mix, { kind: 'mix', a: scene(0, 'noise', 640, 480), b: scene(0, 'big', 3840, 2160), amount: 0.5 });
  assert.deepEqual(f.scenes, [
    // Silent on the wall, seen by the strip.
    { key: '0/big', run: 0, node: 'big', width: 3840, height: 2160, shown: true }, { key: '0/noise', run: 0, node: 'noise', width: 640, height: 480, shown: true },
    { key: '0/odd', run: 0, node: 'odd', width: 4096, height: 16, shown: true }, { key: '7/a', run: 7, node: 'a', width: 100, height: 200, shown: true }]);
  assert.deepEqual(texts(f), []); assert.deepEqual(f.sampled!.strip!.layers.map(l => [l.key, l.opacity]), [['scene:0/noise', 1], ['scene:0/big', 0.5]]);
  assert.deepEqual(show({ kind: 'mix', a: film, b: scene(0, 'a'), amount: 0 }).scenes!.map(s => s.shown), [false], 'needed soon');
  assert.equal(show(film).scenes, undefined);
});

test('what no output can show is said, with what to change', () => {
  const layer: Picture = { kind: 'scene', run: 0, node: 'x' }, f = show(layer, layer);
  assert.equal(f.scenes, undefined); assert.equal(f.sampled, undefined);
  assert.deepEqual(texts(f).sort(), [`"${strip}" got a scene that is made for the table: its colour is shown. Use a ThreeJS with Space 3D or 2D, or a Renderer.`, `"${wall}" got a scene that is made for the table: it is not there. Use a ThreeJS with Space 3D or 2D, or a Renderer.`].sort());
  // On others of a stack it is a hole and not black.
  assert.deepEqual(show({ kind: 'stack', layers: [{ picture: film, opacity: 1 }, { picture: layer, opacity: 1 }] }).screens.wall!.map(l => l.key), ['film:0/f/1']);
  assert.deepEqual(texts(show({ kind: 'ref', of: 'entity', run: 0, node: 'box' })), [`"${wall}" got a part of a scene, not a picture: it is not there. Put a Renderer between them; for a ThreeJS, set its Space to 3D or 2D.`]);
});
