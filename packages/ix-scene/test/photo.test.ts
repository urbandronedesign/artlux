import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Picture } from '@artlux/ix-contracts';
import { upsideDown } from '../src/photo.ts';
import { Pictures } from '../src/pictures.ts';

/** A JPEG that is only its beginning: what the camera says about the way up. */
const jpg = (turn: number) => new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 34, 69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0, 0xff, 0xda]);
const turnOf = (b: Uint8Array) => b[31];

test('a bitmap is made upside down; a photo that its camera turned by a quarter gets the turn with the flip in it', () => {
  for (const turn of [1, 2, 3, 4]) { const u = upsideDown(jpg(turn), 'jpg')!; assert.deepEqual([u.orientation, u.colour, turnOf(u.bytes)], ['flipY', turn === 1 ? 'none' : 'default', turn]); }
  for (const [turn, to] of [[5, 8], [6, 7], [7, 6], [8, 5]] as const) { const of = jpg(turn), u = upsideDown(of, 'jpeg')!; assert.deepEqual([u.orientation, u.colour, turnOf(u.bytes), turnOf(of)], ['from-image', 'default', to, turn]); }
  assert.equal(upsideDown(jpg(1), 'gif'), null);
  assert.equal(upsideDown(jpg(1), 'svg'), null);
  // Cut off, or a list that begins far behind the end: no error, or a photo that the browser can show would not be there.
  const far = jpg(6); far[16] = 0xff; assert.equal(upsideDown(far, 'jpg'), null); for (let n = 0; n < 40; n++) for (const ext of ['jpg', 'png', 'webp']) upsideDown(jpg(6).slice(0, n), ext);
});

test('ix-draw gets a large photo as a bitmap, which is closed once the card has it; the code of a scene keeps the <img>', async () => {
  const g = globalThis as Record<string, unknown>, made: { closed: boolean }[] = [];
  let size = 4000;
  g.Image = class { naturalWidth = size; naturalHeight = 3000; onload = () => {}; set src(v: string) { if (v) queueMicrotask(() => this.onload()); } };
  g.FileReader = class { result = 'data:'; onload = () => {}; readAsDataURL() { queueMicrotask(() => this.onload()); } };
  g.createImageBitmap = async () => { const b = { width: size, height: 3000, closed: false, close() { this.closed = true; } }; made.push(b); return b; };
  const pictures = new Pictures({ read: async () => jpg(1).buffer as ArrayBuffer } as never);
  const ask = async (file: string, card: boolean) => { for (let i = 0; i < 50; i++) { const x = pictures.single({ kind: 'image', file } as Picture, () => {}, card); if (x) return x.texture; await new Promise(r => setImmediate(r)); } throw new Error('never there'); };

  const own = await ask('a.jpg', false);
  assert.equal(made.length, 0, 'nobody asked for the card: no bitmap is kept');
  pictures.begin(); assert.equal(pictures.single({ kind: 'image', file: 'a.jpg' } as Picture, () => {}, true), null); assert.equal(pictures.opening, true, 'it is not there yet');
  const sent = await ask('a.jpg', true), bitmap = made[0]!;
  assert.notEqual(sent, own);
  assert.equal(sent.image, bitmap);
  assert.ok(own.image instanceof (g.Image as new () => object));
  // Only room is made on the card.
  sent.source.dataReady = false; sent.onUpdate!(sent); sent.source.dataReady = true;
  assert.equal(bitmap.closed, false);
  sent.onUpdate!(sent);
  assert.equal(bitmap.closed, true);
  assert.equal(sent.image, own.image);
  assert.equal(sent.userData.upright, own.image);
  assert.equal(await ask('a.jpg', true), sent);
  assert.equal(made.length, 1);

  // Thrown away before the card had it.
  await ask('b.jpg', true);
  (pictures as unknown as { stills: Map<string, { close(): void }> }).stills.get('b.jpg')!.close();
  assert.equal(made[1]!.closed, true);

  // A small one goes as it did.
  size = 100;
  assert.equal(await ask('c.jpg', true), await ask('c.jpg', false));
  assert.equal(made.length, 2);
});
