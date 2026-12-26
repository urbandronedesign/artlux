// The words by which people of other programs ask for points on a surface.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { Desk } from './help.ts';

test('find: scatter and copy to points, by the words of other programs', async () => {
  const d = new Desk(autumn()), bad: string[] = [];
  for (const [words, name] of [['scatter', 'Scatter'], ['copy to points', 'CopyToPoints'], ['copy stamp', 'CopyToPoints'], ['points from volume', 'Scatter'], ['instancer', 'CopyToPoints'], ['attribute', 'Scatter'], ['instance on points', 'CopyToPoints'], ['distribute points on faces', 'Scatter'], ['points on a mesh', 'Scatter'], ['put trees on a hill', 'CopyToPoints'], ['gpu instancing', 'CopyToPoints'], ['wind', 'MovePoints'], ['sway', 'MovePoints'], ['grass in the wind', 'MovePoints'], ['swarm', 'MovePoints'], ['wave of points', 'MovePoints'], ['push away finger', 'MovePoints'], ['grass finger', 'MovePoints'], ['repel', 'MovePoints'], ['magnet', 'MovePoints'], ['touch place 3d', 'TouchPlaces'], ['finger on the ground', 'TouchPlaces']] as const) {
    const t = await d.ok('find', { words, max: 3 }), at = [...t.matchAll(/^(?:artlux\/\S+|recipe) .*$/gm)].map(m => m[0]); if (!at.some(l => l.includes(` ${name} `) || l.includes(`${{ Scatter: 'scatter', CopyToPoints: 'copy-to-points', MovePoints: 'move-points', TouchPlaces: 'touch-places' }[name]}@1`))) bad.push(`${words}: ${at.map(l => l.slice(0, 40)).join(' | ')}`);
  }
  assert.deepEqual(bad, []);
});
