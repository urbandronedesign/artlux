// PdSound: what the app reads in a patch, what it refuses, and what it tells the window.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { libraryPins, patchText, PD_SOUND, READY_SOUNDS, readPatch } from '@artlux/ix-contracts';
import type { Patching, Value } from '@artlux/ix-contracts';
import { PD_CODE } from '../src/pd.ts';

const pd = (...l: string[]) => ['#N canvas 0 0 400 300 12;', ...l.map(x => `#X ${x};`)].join('\n') + '\n', OUT = 'obj 9 9 dac~ 1';
test('the inputs of a patch are pins', () => {
  const r = readPatch(pd('obj 9 9 r strength', 'text 9 9 pin strength 0.5 0 1 How strong \\, from calm on.', 'obj 9 9 r slap', 'text 9 9 event slap One wave.', 'obj 9 9 r bow_wave', 'obj 9 9 s inner', 'obj 9 9 r inner', 'obj 9 9 r \\$0-own', 'obj 9 9 r volume', 'obj 9 9 osc~ 440 \\, f 9', 'obj 9 9 dac~'));
  assert.equal(r.wrong, null); assert.equal(r.channels, 2); assert.deepEqual(r.pins.map(p => [p.to, p.pin.name, p.pin.kind, p.pin.value, p.pin.max]), [['strength', 'Strength', 'number', 0.5, 1], ['slap', 'Slap', 'event', undefined, undefined], ['bow_wave', 'Bow wave', 'number', 0, undefined], ['volume', 'Volume 2', 'number', 0, undefined]]);
  assert.equal(r.pins[0]!.pin.about, 'How strong, from calm on.');
});
test('the ready sounds: by their word, as they stand beside the program, and the wind when nothing is said', () => {
  const names = (set: Record<string, Value>) => libraryPins(PD_SOUND, set)!.in.map(p => p.name);
  for (const r of READY_SOUNDS) { assert.equal(readPatch(r).wrong, null, r); assert.equal(patchText(r).trim(), readFileSync(new URL(`../../../native/pd-sound/patches/${r.toLowerCase()}.pd`, import.meta.url), 'utf8').replace(/\r\n?/g, '\n').trim(), `${r}: run native/pd-sound/patches/to-app.mjs`); }
  assert.deepEqual(names({}), names({ Patch: 'Wind' })); assert.ok(names({}).includes('Gust')); assert.ok(names({ Patch: 'Water' }).includes('Rush')); assert.ok(names({ Patch: 'Turbine' }).includes('Angle'));
});
test('a patch that reaches out of its sound is refused, by its name', () => {
  for (const [l, why] of [['obj 9 9 netsend', /\[netsend\]/], ['obj 9 9 writesf~', /\[writesf~\]/], ['obj 9 9 soundfiler', /soundfiler/], ['obj 9 9 textfile', /textfile/], ['obj 9 9 text define x', /\[text\]/], ['obj 9 9 array define x', /array define/], ['obj 9 9 my-abstraction', /my-abstraction/], ['obj 9 9 clone x 4', /clone/], ['obj 9 9 pd~', /pd~/],
    ['obj 9 9 s pd', /Pure Data itself/], ['obj 9 9 s pd-main', /Pure Data itself/], ['obj 9 9 send', /no name/], ['obj 9 9 s \\$1-x', /only known later/], ['msg 9 9 \\; pd quit', /";"/], ['declare -path x', /declare/], ['obj 9 9 bng 15 250 50 0 pd empty empty 17 7 0 10 #fcfcfc #000000 #000000', /Pure Data itself/]] as const) assert.match(String(readPatch(pd(l, OUT)).wrong), why, l);
  assert.match(String(readPatch(pd('obj 9 9 table t 100', 'obj 9 9 s t', OUT)).wrong), /its table/); assert.match(String(readPatch(pd('array t 100 float 3', 'obj 9 9 s t', OUT)).wrong), /its table/); assert.equal(readPatch(pd('obj 9 9 table t 100', 'obj 9 9 tabwrite t', 'obj 9 9 bng 15 250 50 0 empty empty empty 17 7 0 10 #fcfcfc #000000 #000000', OUT)).wrong, null);
  assert.match(String(readPatch(pd('obj 9 9 osc~ 440')).wrong), /no \[dac~\]/); assert.match(String(readPatch('hello').wrong), /no Pure Data patch/); assert.match(String(readPatch('').wrong), /empty/);
});
test('it tells the window its values, its events and its fades, and a fault in words', () => {
  const Patch = pd('obj 9 9 r strength', 'text 9 9 pin strength 0.5 0 1 x', 'obj 9 9 r slap', 'text 9 9 event slap x', OUT), first = { Volume: 1, Pan: 0, Around: null, 'Fade In': 1, 'Fade Out': 1, Enabled: true, Strength: 3 };
  const step = (i: Record<string, Value>, m?: Patching, events: string[] = [], av = {}, set = { Patch }) => PD_CODE[PD_SOUND]!.update({ set, dt: 500, t: 0, av, events: events.map(pin => ({ pin, t: 0 })), wired: () => false, given: () => 'value' } as never, i as never, m as never) as unknown as { out: { Playing: boolean }; memory: Patching; problem?: string };
  const a = step(first, undefined, ['Slap']); assert.deepEqual([a.memory.fade, a.memory.pins, a.memory.hits, a.memory.n], [0.5, { strength: 1 }, { slap: 1 }, 1]);
  const b = step({ ...first, Enabled: false }, a.memory); assert.deepEqual([b.memory.on, b.memory.fade, b.out.Playing], [false, 0, false]); const c = step({ ...first, Around: 90 }, b.memory); assert.deepEqual([c.memory.n, c.memory.hits, c.memory.around], [2, {}, 90]);
  // An angle: any number of turns, also backwards; nothing given is -1.
  const turn = (Angle: number | null) => step({ ...first, Angle }, undefined, [], {}, { Patch: 'Turbine' }).memory.pins.angle; assert.deepEqual([turn(-36), turn(725), turn(null)], [324, 5, -1]);
  assert.match(step(first, undefined, [], { patches: { '': 'cannot be heard: x' } }).problem!, /cannot be heard/); assert.match(step(first, undefined, [], {}, { Patch: pd('obj 9 9 netsend', OUT) }).problem!, /cannot be played: it uses \[netsend\]/);
});
