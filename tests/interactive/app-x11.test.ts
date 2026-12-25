// Linux with Wayland: the app starts once more through X11, once and not for ever.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { throughX11 } from '../../src/interactive/main/os.ts';

test('only on Linux with Wayland and X11, with the words of the first start, and never twice', () => {
  const both = { WAYLAND_DISPLAY: 'wayland-0', DISPLAY: ':0' }, first = ['/app/artlux', '/home/a/Piece'], next = throughX11('linux', both, first);
  assert.deepEqual(next, ['/home/a/Piece', '--ozone-platform=x11']);
  assert.equal(throughX11('linux', both, [first[0]!, ...next!]), null, 'not again');
  assert.equal(throughX11('linux', { DISPLAY: ':0' }, first), null); assert.equal(throughX11('linux', { WAYLAND_DISPLAY: 'wayland-0' }, first), null, 'no X11 to go through');
  for (const p of ['win32', 'darwin']) assert.equal(throughX11(p, both, first), null);
});
