// The door to cameras and microphones: who gets through, and what for.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDevices, mayList, mayMidi, mayOpen, soundOut } from '../../src/interactive/main/devices.ts';
import type { Ask, Rules } from '../../src/interactive/main/devices.ts';

const HOME = 'app://interactive/index.html', ours = (u: string) => u.startsWith('app://interactive/');
const rules = (o: Partial<Rules> = {}): Rules => ({ need: { camera: true, microphone: false }, ours, real: true, ...o }), ask = (o: Partial<Ask> = {}): Ask => ({ permission: 'media', url: HOME, main: true, media: ['video'], ...o });
test('only our own window, only what a node needs, and nothing else', () => {
  assert.equal(mayOpen(ask(), rules()), true);
  for (const bad of [{ permission: 'geolocation' }, { permission: 'display-capture' }, { url: 'app://table/index.html' }, { url: 'https://example.org/' }, { url: '' }, { main: false }, { media: ['audio'] }, { media: ['video', 'audio'] }, { media: [] }, { media: ['screen'] }]) assert.equal(mayOpen(ask(bad), rules()), false, JSON.stringify(bad));
  assert.equal(mayOpen({ permission: 'media', url: HOME, main: true }, rules()), false);
  assert.equal(mayOpen(ask(), rules({ need: { camera: false, microphone: true } })), false);
  assert.equal(mayOpen(ask({ media: ['audio'] }), rules({ need: { camera: false, microphone: true } })), true);
  assert.equal(mayList(ask({ main: false }), rules()), false);
});
/** A session that keeps what is set on it. */
const made = (o: { hidden?: boolean; fake?: boolean; mac?: boolean | null }) => {
  let request: ((w: unknown, p: string, a: (yes: boolean) => void, d: unknown) => void) | undefined; const asked: string[] = [];
  const d = createDevices({ session: { setPermissionRequestHandler: (f: typeof request) => { request = f; } } as never, ours, fake: !!o.fake, hidden: !!o.hidden, mac: typeof o.mac === 'boolean' ? { askForMediaAccess: async what => { asked.push(what); return o.mac!; } } : null });
  return { d, asked, open: (...media: string[]) => { let said: boolean | null = null; request!(null, 'media', y => { said = y; }, { requestingUrl: HOME, isMainFrame: true, mediaTypes: media }); return said; } };
};
test('a test gets no real device, also when the switch for the made-up ones is missing', async () => {
  const { d, open } = made({ hidden: true });
  assert.deepEqual(await d.need({ camera: true, microphone: true }), { camera: false, microphone: false });
  assert.equal(open('video'), false); assert.equal(open('audio'), false);
  assert.equal(d.check('media', { requestingUrl: HOME, isMainFrame: true }, true), false, 'nor their names');
  const f = made({ hidden: true, fake: true });
  assert.deepEqual(await f.d.need({ camera: true, microphone: false }), { camera: true, microphone: false });
  assert.equal(f.open('video'), true); assert.equal(f.open('audio'), false);
});
test('the door shuts when nobody needs it any more, and when the page dies', async () => {
  const { d, open } = made({});
  assert.equal(open('video'), false, 'nobody has asked main yet');
  await d.need({ camera: true, microphone: false }); assert.equal(open('video'), true);
  await d.need({ camera: false, microphone: false }); assert.equal(open('video'), false);
  await d.need({ camera: true, microphone: true }); d.lost(); assert.equal(open('audio'), false);
  await d.need('nonsense'); assert.equal(open('video'), false);
  assert.equal(d.check('clipboard-read', { requestingUrl: HOME, isMainFrame: true }, true), true, 'other questions are not its own');
});
test('a Mac asks the person, only for what is needed', async () => {
  const yes = made({ mac: true }); assert.deepEqual(await yes.d.need({ camera: true, microphone: false }), { camera: true, microphone: false }); assert.deepEqual(yes.asked, ['camera']);
  const no = made({ mac: false }); assert.deepEqual(await no.d.need({ camera: false, microphone: true }), { camera: false, microphone: false }); assert.deepEqual(no.asked, ['microphone']);
});
test('MIDI: only our own page, only the main frame, only while a node asks, and never in a test', async () => {
  const is = (o: Partial<Ask> = {}, r: Partial<Rules> = {}) => mayMidi(ask({ permission: 'midiSysex', media: [], ...o }), rules({ midi: true, ...r }));
  assert.equal(is(), true); assert.equal(is({ permission: 'midi' }), true);
  for (const bad of [{ permission: 'media' }, { permission: 'usb' }, { url: 'app://table/index.html' }, { url: 'https://example.org/' }, { main: false }]) assert.equal(is(bad), false, JSON.stringify(bad));
  assert.equal(is({}, { midi: false }), false); assert.equal(is({}, { hidden: true }), false);
  const { d } = made({}), check = () => d.check('midiSysex', { requestingUrl: HOME, isMainFrame: true }, true);
  assert.equal(check(), false, 'nobody has asked main yet, whatever else would let it through'); d.midi(true); assert.equal(check(), true); d.midi(false); assert.equal(check(), false);
  d.midi(true); d.lost(); assert.equal(check(), false); d.midi('yes'); assert.equal(check(), false);
});
test('a kept sound output that is damaged is the usual one', () => {
  for (const v of [null, undefined, 3, 'x', [], { name: 5, volume: 'loud', mute: 1, delay: NaN }]) assert.deepEqual(soundOut(v), { name: '', volume: 1, mute: false, delay: 0 });
  assert.deepEqual(soundOut({ name: 'Speakers', volume: 7, mute: true, more: 1 }), { name: 'Speakers', volume: 1, mute: true, delay: 0 }, 'as an older app kept it');
  assert.deepEqual([-60.4, 80, 9000, -9000, '5'].map(delay => soundOut({ delay }).delay), [-60, 80, 500, -500, 0]);
});
