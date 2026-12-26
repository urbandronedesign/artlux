// Who has which camera, and when it is let go: with devices that do not exist, and a clock of our own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCapture, named, pick } from '../../src/interactive/renderer/capture.ts';
import type { Device, Kind, Opened } from '../../src/interactive/renderer/capture.ts';

const dev = (id: string, label: string, group = id): Device => ({ id, label, group });
function world(cams: Device[] = [dev('a', 'Front (04f2:b6d0)'), dev('b', 'Side')], mics: Device[] = [dev('default', 'Default - Desk', 'm'), dev('m1', 'Desk', 'm'), dev('m2', 'Room')]) {
  const w = { t: 0, cams, mics, opened: [] as string[], closed: [] as string[], asked: [] as string[], sizes: [] as string[], fail: null as string | null, yes: true, live: new Map<string, { n: number; end: () => void }>(), slow: null as Promise<void> | null };
  const c = createCapture({
    list: async (k: Kind) => (k === 'camera' ? w.cams : w.mics), permit: async want => { w.asked.push(`${want.camera ? 'camera ' : ''}${want.microphone ? 'microphone' : ''}`.trim()); return w.yes ? want : { camera: false, microphone: false }; },
    open: async (k, id, o): Promise<Opened> => { await w.slow; if (w.fail) throw Object.assign(new Error(w.fail), { name: w.fail }); w.opened.push(id); w.sizes.push(`${o.width}x${o.height}`); const s = { n: k === 'camera' ? 1 : 1, end: o.ended }; w.live.set(id, s); return { width: 640, height: 480, image: {} as ImageBitmapSource, get n() { return s.n; }, hear: () => [0.5, 0.1, 0.2, 0.3], resize: (x, y) => { w.sizes.push(`${x}x${y}`); }, close: () => { w.closed.push(id); w.live.delete(id); } }; },
  }, () => w.t);
  const cam = (name = '', width = 1280, height = 720) => ({ is: 'camera' as const, on: true, name, width, height }), mic = (name = '') => ({ is: 'mic' as const, on: true, name, now: [0, 0, 0, 0] as [number, number, number, number] });
  /** The visit asks in each image, and pictures go on coming. */
  const run = async (ms: number, cameras: ReturnType<typeof cam>[] = [], mikes: ReturnType<typeof mic>[] = [], who = 'visit', pictures = true) => { for (const end = w.t + ms; w.t < end; w.t += 50) { if (pictures) for (const s of w.live.values()) s.n++; c.want(who, cameras, mikes); await new Promise(r => setImmediate(r)); } };
  return { w, c, cam, mic, run, is: (name = '') => c.facts().cameras[name]?.is };
}
test('names: without the number of the maker, two alike by their order; nothing chosen is the first camera, and the microphone of this PC', () => {
  const l = [dev('1', 'Cam (046d:0825)'), dev('2', 'Cam (046d:0825)'), dev('3', '')]; assert.deepEqual(named(l).map(d => d.name), ['Cam', 'Cam (2)', 'Without a name']); assert.equal(pick(l, 'cam (2)'), '2'); assert.equal(pick(l, ''), '1'); assert.equal(pick(l, 'Other'), null); assert.equal(pick([], ''), null);
  const m = [dev('default', 'Default - Room', 'g2'), dev('communications', 'x', 'g1'), dev('m1', 'Desk', 'g1'), dev('m2', 'Room', 'g2')]; assert.equal(pick(m, ''), 'm2'); assert.deepEqual(named(m).map(d => d.name), ['Desk', 'Room']);
});
test('two nodes and two visits with one camera open it once, at the largest size, and it is let go a moment after the last one', async () => {
  const { w, c, cam, run, is } = world(); await run(300, [cam('', 640, 360), cam('Front')]); assert.deepEqual(w.opened, ['a']); assert.equal(is(), 'running'); assert.equal(is('Front'), 'running'); assert.equal(w.sizes.at(-1), '1280x720');
  await run(300, [cam('Front')], [], 'help'); await run(300, []); assert.deepEqual(w.closed, [], 'the help still has it'); c.leave('help'); await run(1000); assert.deepEqual(w.closed, []); await run(1000); assert.deepEqual(w.closed, ['a']); assert.equal(c.busy, false);
  assert.equal(w.asked.at(-1), '', 'and main shuts the door'); assert.equal(w.asked[0], 'camera', 'never the microphone');
});
test('a block that ends and another that begins with the same camera do not close it', async () => { const { w, cam, run } = world(); await run(300, [cam()]); await run(800); await run(300, [cam()]); assert.deepEqual([w.opened, w.closed], [['a'], []]); });
test('pulled out: said, and it opens again by itself when it is back', async () => {
  const { w, c, cam, run, is } = world(); await run(300, [cam('Front')]); const was = w.cams; w.cams = [was[1]!]; w.live.get('a')!.end(); await run(600, [cam('Front')]); assert.equal(is('Front'), 'gone'); await run(4000, [cam('Front')]); assert.equal(is('Front'), 'gone'); assert.equal(c.look('Front').image, null);
  w.cams = [dev('z', 'Front (04f2:b6d0)'), was[1]!]; c.changed(); await run(200, [cam('Front')]); assert.equal(is('Front'), 'running', 'also under another number'); assert.deepEqual(w.opened, ['a', 'z']);
});
test('missing, busy, refused: each in its way', async () => {
  const a = world(); await a.run(200, [a.cam('Nowhere')]); assert.equal(a.is('Nowhere'), 'missing'); assert.deepEqual(a.w.opened, [], 'and no other one instead');
  const b = world(); b.w.fail = 'NotReadableError'; await b.run(200, [b.cam()]); assert.equal(b.is(), 'busy'); b.w.fail = null; await b.run(2000, [b.cam()]); assert.equal(b.is(), 'busy'); await b.run(1500, [b.cam()]); assert.equal(b.is(), 'running', 'tried again after 3 s');
  const c = world(); c.w.yes = false; await c.run(5000, [c.cam()]); assert.equal(c.is(), 'refused'); assert.equal(c.w.asked.length, 1, 'nobody is asked again and again'); c.w.yes = true; await c.run(200); await c.run(300, [c.cam()]); assert.equal(c.is(), 'running', 'off and on: asked again');
  const d = world(); d.w.fail = 'NotAllowedError'; await d.run(4000, [d.cam()]); assert.equal(d.is(), 'refused');
});
test('a camera that is open and gives nothing is opened again', async () => { const { w, cam, run, is } = world(); await run(300, [cam()]); await run(6500, [cam()], [], 'visit', false); assert.equal(is(), 'broken'); await run(3500, [cam()]); assert.equal(is(), 'running'); assert.deepEqual(w.opened, ['a', 'a']); });
test('let go while it still opens: it is shut as soon as it is there', async () => { const { w, cam, run, c } = world(); let go = () => {}; w.slow = new Promise(r => { go = r; }); await run(200, [cam()]); await run(3000); go(); await run(200); assert.deepEqual([w.opened, w.closed], [['a'], ['a']]); assert.equal(c.busy, false); });
test('a microphone by itself: only its own permission, and its four numbers', async () => { const { w, c, mic, run } = world(); await run(200, [], [mic(), mic('Desk')]); assert.deepEqual(w.opened, ['m1'], 'the one of this PC is Desk'); assert.equal(w.asked[0], 'microphone'); assert.deepEqual(c.facts().mics[''], { is: 'running', level: 0.5, bass: 0.1, middle: 0.2, treble: 0.3 }); });
