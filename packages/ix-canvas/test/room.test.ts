// Where strips land, which order a strip has, what a screen shows, and which screens are really there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { libraryPins, plainProfile } from '@artlux/ix-contracts';
import type { Edit, Layer, LightOut, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, checkProject, createHistory, did, undo } from '@artlux/ix-project';
import { after, bandOf, findLamps, hasPlace, isAddress, isShown, lineOf, LINES, moved, moveEnd, moveLine, newOutput, nextFree, orderFrom, ORDERS, placeBack, placeOn, readerOf, removed, renamed, seen, seenText, senders, stateOf, unseen, whyNot, hasTable } from '../src/room.ts';
import { fitsOutput } from '../src/model.ts';
import type { LampRow, OutputsSide, Strip } from '../src/room.ts';

const ok = (p: Project, edits: Edit[]): Project => { const r = applyEdits(p, edits, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const strip = (more: Partial<Strip> = {}): Strip => ({ kind: 'strip', name: 'S', count: 60, host: '10.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet', ...more });
const room = (...l: Strip[]): Project => { const p = autumn(); return { ...p, room: { ...p.room, outputs: Object.fromEntries(l.map((s, i) => [`s${i}`, { ...s, name: `S${i}` }])) } }; };
const shared = (p: Project) => checkProject(p, libraryPins).filter(x => x.output !== undefined && /same|share|overlap/i.test(x.text));

test('the first channel after a strip', () => {
  assert.deepEqual(after(strip()), { universe: 0, channel: 181 });
  assert.deepEqual(after(strip({ count: 170 })), { universe: 1, channel: 1 }, 'two channels are left: no light fits');
  assert.deepEqual(after(strip({ count: 171 })), { universe: 1, channel: 4 });
  assert.deepEqual(after(strip({ count: 340 })), { universe: 2, channel: 1 });
  assert.deepEqual(after(strip({ count: 20, channel: 481 })), { universe: 1, channel: 31 }, 'ten here, ten there');
  assert.deepEqual(after(strip({ count: 169 })), { universe: 0, channel: 508 }, 'one more fits');
});
test('a new strip never lands on another', () => {
  let p = room(strip({ count: 169 }));
  for (let i = 0; i < 12; i++) { const n = newOutput(p, 'strip'); p = ok(p, [...n.edits]); assert.deepEqual(shared(p), []); }
  assert.equal(new Set(Object.values(p.room.outputs).map(o => (o.kind === 'strip' ? `${o.universe}/${o.channel}` : ''))).size, 13);
  assert.deepEqual(nextFree(p, { host: '10.0.0.2', protocol: 'artnet' }), { universe: 0, channel: 1 }, 'another box is empty');
  assert.deepEqual(nextFree(p, { host: '10.0.0.2', protocol: 'sacn' }), { universe: 1, channel: 1 }, 'sACN begins at 1');
});
test('a strip that changes its box moves only if it must', () => {
  const p = room(strip(), strip({ host: '10.0.0.2', count: 10, channel: 100 }), strip({ host: '10.0.0.3', channel: 200 }));
  assert.equal(moved(p, 's1', strip({ count: 10, channel: 100 })).channel, 181);
  assert.equal(moved(p, 's2', strip({ channel: 200 })).channel, 200);
  assert.equal(moved(p, 's0', strip()).channel, 1, 'it is not in its own way');
  assert.equal(moved(p, 's0', strip({ protocol: 'sacn' })).universe, 1);
});
test('an address is four numbers', () => { for (const a of ['1.2.3.4', '255.255.255.255']) assert.ok(isAddress(a)); for (const a of ['', '1.2.3', '1.2.3.256', 'box.local', '1.2.3.4 ']) assert.ok(!isAddress(a), a); });

test('the order, from what one sees: for every order sent and every strip', () => {
  assert.equal(new Set(ORDERS).size, 6);
  for (const sent of ORDERS) for (const real of ORDERS) {
    // The strip takes the first byte for the colour that comes first in its own order.
    const sees = (c: string) => real[sent.indexOf(c)] as 'r' | 'g' | 'b';
    assert.equal(orderFrom(sent, sees('r'), sees('g')), real, `${sent} to ${real}`);
  }
  assert.equal(orderFrom('rgb', 'r', 'r'), null);
});

test('an output comes with its node, unwired, and goes with it', () => {
  for (const kind of ['screen', 'strip', 'light', 'ndi', 'spout'] as const) {
    const p = autumn(), n = newOutput(p, kind, libraryPins), q = ok(p, [...n.edits]), by = senders(q, n.id);
    assert.equal(by.length, 1); assert.equal(by[0]!.wired, false); assert.equal(by[0]!.name, n.output.name);
    const back = ok(q, removed(q, n.id));
    assert.deepEqual(back.room, p.room); assert.deepEqual(back.root, p.root);
  }
  const p = autumn(), gone = ok(p, removed(p, 'wall'));
  assert.ok(!('wall' in gone.room.outputs) && !('wall' in gone.root.nodes)); assert.ok(!applyEdits(p, [{ do: 'removeOutput', id: 'wall' }], libraryPins).ok, 'alone it is refused');
});
test('the node of the same name follows, another keeps its own', () => {
  const p = autumn(), a = ok(p, renamed(p, 'wall', 'Back')), b = ok(p, renamed(p, 'strip', 'Edge'));
  assert.equal(a.room.outputs.wall!.name, 'Back'); assert.equal(a.root.nodes.wall!.name, 'Back');
  assert.equal(b.room.outputs.strip!.name, 'Edge'); assert.equal(b.root.nodes.strip!.name, undefined);
});

test('what is covered is not named', () => {
  const l = (file: string, opacity: number): Layer => ({ key: file, picture: { kind: 'image', file: `media/${file}` }, opacity });
  assert.equal(seenText([l('a.png', 1), l('b.png', 1)]), 'b.png'); assert.equal(seenText([l('a.png', 1), l('b.png', 0)]), 'a.png'); assert.equal(seenText([l('a.png', 1), l('b.png', 0.5)]), 'a.png + b.png');
  assert.equal(seenText([]), 'black'); assert.deepEqual(seen([l('a.png', 1), l('b.png', 0.25)]).map(s => s.part), [0.75, 0.25]);
});

const side = (more: Partial<OutputsSide> = {}): OutputsSide => ({ displays: [{ id: 'app', name: 'Desk', width: 1, height: 1, app: true }, { id: 'two', name: 'Two', width: 1, height: 1 }, { id: 'touch', name: 'Touch', width: 1, height: 1, table: true }], places: {}, place() {}, live: false, setLive() {}, dark: false, setDark() {}, identify() {}, light() {}, states: {}, ...more });
test('a window is at the desk, another monitor waits for a yes', () => {
  const at = (place: OutputsSide['places'][string], live: boolean) => isShown(side({ places: { x: place }, live }), 'x');
  assert.deepEqual(placeOn(side(), 'toString'), { open: false, as: 'window' });
  assert.ok(at({ open: true, as: 'window' }, false)); assert.ok(!at({ open: false, as: 'window' }, true));
  assert.ok(!at({ open: true, as: 'full', display: 'two' }, false)); assert.ok(at({ open: true, as: 'full', display: 'two' }, true)); assert.ok(at({ open: true, as: 'full', display: 'app' }, false));
  assert.ok(!at({ open: true, as: 'full', display: 'touch' }, true), 'never on the table'); assert.ok(!at({ open: true, as: 'full', display: 'gone' }, true));
});
test('one honest word', () => {
  const s = { kind: 'screen', name: 'X', width: 1, height: 1 } as const, word = (m: Partial<OutputsSide>, o: Parameters<typeof stateOf>[2] = s) => stateOf(side(m), 'x', o).word;
  assert.equal(stateOf(undefined, 'x', s).word, 'preview'); assert.equal(word({}), 'closed');
  assert.equal(word({ places: { x: { open: true, as: 'window' } } }), 'window'); assert.equal(word({ places: { x: { open: true, as: 'window' } }, dark: true }), 'dark');
  const full = { places: { x: { open: true, as: 'full', display: 'two' } } } as const;
  assert.equal(word(full), 'not sent yet'); assert.equal(word({ ...full, live: true }), 'full screen'); assert.equal(word({ places: { x: { open: true, as: 'full', display: 'gone' } }, live: true }), 'missing');
  assert.equal(word({ ...full, states: { x: { state: 'problem' } } }), 'problem'); assert.equal(word({ states: { x: { state: 'missing' } } }), 'closed', 'closed is not missed');
  assert.equal(word({}, strip()), 'preview'); assert.equal(word({ live: true }, strip()), 'not sent'); assert.equal(word({ live: true, states: { x: { state: 'sending' } } }, strip()), 'sending'); assert.equal(word({ live: true, dark: true, states: { x: { state: 'sending' } } }, strip()), 'dark');
});

test('a new screen never takes the place that a removed one left', () => {
  const p = autumn(), first = newOutput(p, 'screen').id, n = newOutput(p, 'screen', undefined, undefined, { [first]: { open: true, as: 'window' } });
  assert.notEqual(n.id, first); assert.equal(newOutput(p, 'screen', undefined, undefined, {}).id, first);
});
test('two outputs never have one name', () => {
  const p = autumn(), names = Object.values(p.room.outputs).map(o => o.name), q = ok(p, renamed(p, 'side', p.room.outputs.wall!.name));
  assert.equal(q.room.outputs.side!.name, `${p.room.outputs.wall!.name} 2`); assert.equal(new Set(Object.values(q.room.outputs).map(o => o.name)).size, names.length);
  assert.equal(ok(p, renamed(p, 'side', p.room.outputs.side!.name)).room.outputs.side!.name, p.room.outputs.side!.name, 'its own name is free');
});
test('why nothing is seen, and where an undo brings a screen back to', () => {
  const d = (id: string, more = {}) => ({ id, name: id, width: 1, height: 1, ...more }), side = (more: Partial<OutputsSide> = {}) => ({ displays: [d('app', { app: true }), d('far'), d('desk', { table: true })], places: {}, live: false, dark: false, states: {}, ...more }) as unknown as OutputsSide;
  const o = autumn().room.outputs.wall!, on = (display: string, more: Partial<OutputsSide> = {}) => whyNot(side({ places: { wall: { open: true, as: 'full', display } }, ...more }), 'wall', o);
  assert.match(whyNot(side(), 'wall', o)!, /closed/); assert.match(on('gone')!, /not there/); assert.match(on('desk', { live: true })!, /table/); assert.match(on('far')!, /Send to the room/); assert.match(on('far', { live: true, dark: true })!, /Blackout/); assert.equal(on('far', { live: true }), null); assert.equal(on('app'), null);
  assert.match(whyNot(side({ live: true }), 's', strip({ host: '' }))!, /address/); assert.equal(whyNot(side({ live: true }), 's', strip()), null);
  const back = (display: string, places = {}) => placeBack(side({ places }), { open: true, as: 'full', display }).open;
  assert.equal(back('far'), true); assert.equal(back('app'), false); assert.equal(back('gone'), false); assert.equal(back('far', { x: { open: true, as: 'full', display: 'far' } }), false); assert.equal(placeBack(side(), { open: true, as: 'window' }).open, true);
});
test('the line of a strip: read, moved by an end, moved as a whole', () => {
  assert.deepEqual(lineOf(undefined), { from: { x: 0, y: 0.5 }, to: { x: 1, y: 0.5 }, width: 0.1 }); assert.deepEqual(lineOf({ From: 'x' as never, To: { x: 2, y: -1 }, Width: 9 }), { from: { x: 0, y: 0.5 }, to: { x: 1, y: 0 }, width: 1 });
  assert.deepEqual(moveEnd({ x: 0.4, y: 0.2 }, { x: 0.09, y: 0.1 }, false), { x: 0.5, y: 0.3 }, 'the middle catches it'); assert.deepEqual(moveEnd({ x: 0.4, y: 0.2 }, { x: 0.09, y: 0.1 }, true), { x: 0.49, y: 0.3 }); assert.deepEqual(moveEnd({ x: 0.9, y: 0.9 }, { x: 5, y: -5 }, true), { x: 1, y: 0 });
  assert.deepEqual(moveLine({ from: { x: 0.1, y: 0.2 }, to: { x: 0.6, y: 0.7 }, width: 0.1 }, { x: 0.9, y: -0.9 }), { from: { x: 0.5, y: 0 }, to: { x: 1, y: 0.5 } });
  const p = autumn(), s = Object.keys(p.room.outputs).find(id => p.room.outputs[id]!.kind === 'strip')!, n = senders(p, s)[0]!.node; assert.equal(readerOf(p, s), undefined);
  const from = p.root.wires.find(w => w.to[0] === 'wall')!.from; assert.equal(readerOf(ok(p, [{ do: 'connect', graph: 'root', from, to: [n, 'Picture'] }]), s)?.id, n);
});
test('the band of light stays on the picture, whatever the line', () => {
  for (const wide of [16 / 9, 0.5, 4]) for (const l of LINES) for (const width of [0.02, 0.3, 1]) { const b = bandOf({ ...l, width }, wide); for (const c of b.corners) assert.ok(c.x > -1e-6 && c.x < 1 + 1e-6 && c.y > -1e-6 && c.y < 1 + 1e-6, `${l.name} ${wide} ${width}`); assert.ok(b.half > 0); }
  const mid = bandOf({ from: { x: 0, y: 0.5 }, to: { x: 1, y: 0.5 }, width: 0.2 }, 2); assert.ok(Math.abs(mid.half - 0.1) < 1e-9 && Math.abs(mid.length - 2) < 1e-9 && mid.angle === 0);
});
test('lights: the first free address, strips on the same wire counted, and a lamp is never cut', () => {
  const lamp = (p: Project) => newOutput(p, 'light', libraryPins), of = (p: Project, id: string) => p.room.outputs[id] as LightOut;
  let p = room(strip({ count: 10 }));
  for (let i = 0; i < 6; i++) { const n = lamp(p); p = ok(p, [...n.edits, { do: 'setOutput', id: n.id, output: { ...(n.output as LightOut), count: 30 } }]); assert.deepEqual(shared(p), []); }
  assert.deepEqual([of(p, 'light').host, of(p, 'light').channel, of(p, 'light2').channel], ['10.0.0.1', 31, 151], 'on the box of the strip, behind it');
  assert.deepEqual([of(p, 'light5').universe, of(p, 'light5').channel, of(p, 'light6').universe], [1, 1, 1]);
  assert.equal(newOutput(p, 'strip').output.kind === 'strip' && shared(ok(p, [...newOutput(p, 'strip').edits])).length, 0, 'and a strip behind the lights');
  const usb = moved(p, 'light3', { ...of(p, 'light3'), protocol: 'enttec', host: 'USB' }); assert.equal(usb.universe, 0);
  assert.equal(moved(p, 'light5', { ...of(p, 'light5'), protocol: 'enttec', host: 'USB' }).universe, 0, 'a USB box has one universe');
  assert.equal(moved(p, 'light', { ...of(p, 'light'), protocol: 'sacn' }).universe, 1);
  const big = { ...of(p, 'light'), profile: plainProfile(40), count: 1 }; assert.deepEqual(nextFree(room(strip({ count: 163 })), { ...big }), { universe: 1, channel: 1 }, '23 are left, it needs 40');
});
test('a light on USB waits for its port, and that is of this PC', () => {
  const side = (ports?: Record<string, string>): OutputsSide => ({ displays: [], places: {}, live: true, dark: false, states: {}, ...(ports && { ports }) } as unknown as OutputsSide), o = { ...(newOutput(autumn(), 'light').output as LightOut), protocol: 'enttec' as const, host: 'USB' };
  assert.equal(whyNot(side(), 'l', o), 'Choose its USB port first'); assert.equal(stateOf(side({ Other: 'COM3' }), 'l', o).word, 'no port'); assert.equal(whyNot(side({ USB: 'COM3' }), 'l', o), null);
  assert.equal(whyNot(side(), 'l', { ...o, protocol: 'artnet', host: '' }), 'It needs an address first');
});
test('a sender has no window: it says why nothing goes out, and its node takes only a sender of its way', () => {
  const p = ok(autumn(), [...newOutput(autumn(), 'ndi', libraryPins).edits]), n = newOutput(p, 'spout', libraryPins), q = ok(p, [...n.edits]), o = n.output, side = (more: object): OutputsSide => ({ displays: [], places: {}, live: true, dark: false, states: {}, ...more } as unknown as OutputsSide);
  assert.deepEqual(o, { kind: 'sender', name: 'SpoutSender', by: 'spout', width: 1920, height: 1080 }); assert.equal(q.root.nodes[senders(q, n.id)[0]!.node]!.use, 'artlux/spout-sender@1');
  assert.equal(hasPlace(o), false); assert.equal(whyNot(side({}), 's', o), null); assert.equal(whyNot(side({ noSend: { spout: 'Only on Windows' } }), 's', o), 'Only on Windows'); assert.match(whyNot(side({ live: false }), 's', o)!, /Send to the room/);
  assert.equal(stateOf(side({}), 's', o).word, 'not sent'); assert.equal(stateOf(side({ states: { s: { state: 'sending' } } }), 's', o).word, 'sending'); assert.equal(stateOf(side({ noSend: { spout: 'x' } }), 's', o).word, 'not possible');
  assert.ok(fitsOutput('artlux/spout-sender@1', o) && !fitsOutput('artlux/ndi-sender@1', o) && !fitsOutput('artlux/screen@1', o));
});
test('a lamp is found by its maker, its name and its kind', () => {
  const rows = JSON.parse(readFileSync(new URL('../../../resources/fixture-library/index.json', import.meta.url), 'utf8')) as LampRow[], names = (t: string) => findLamps(rows, t).map(r => r.id);
  assert.equal(names('spica 250')[0], '5star-systems/spica-250m'); assert.equal(names('spica250')[0], '5star-systems/spica-250m'); assert.deepEqual(names('  '), []); assert.deepEqual(names('no such lamp'), []);
  assert.ok(names('moving head').length === 30); for (const r of rows) assert.ok(names(`${r.manufacturer} ${r.model}`).includes(r.id), r.id);
});

test('the table goes with the nodes that showed it, one undo brings all back, and it can be added again', () => {
  const p = autumn(), id = Object.keys(p.room.outputs).find(o => p.room.outputs[o]!.kind === 'table')!;
  const by = senders(p, id), pages = unseen(p, id);
  assert.ok(by.length > 0 && pages.length > 0, 'the example shows puck pages on its table');
  assert.deepEqual(unseen(p, Object.keys(p.room.outputs).find(o => p.room.outputs[o]!.kind === 'screen')!), []);
  const gone = applyEdits(p, removed(p, id), libraryPins); assert.ok(gone.ok, gone.ok ? '' : gone.reason);
  assert.equal(hasTable(gone.project), false); assert.equal(senders(gone.project, id).length, 0);
  assert.equal(undo(did(createHistory(p), gone.project)).now, p);
  const n = newOutput(gone.project, 'table', libraryPins), back = applyEdits(gone.project, n.edits, libraryPins); assert.ok(back.ok, back.ok ? '' : back.reason);
  assert.deepEqual(n.output, { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 });
  assert.equal(hasTable(back.project), true); assert.equal(senders(back.project, n.id).length, 1);
});
