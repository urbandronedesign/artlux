// The person's own lamps: those of ArtLux Show, read and never touched, and those of a .gdtf file. All folders here are made for the test: nobody's real one is looked at.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';
import { dimLight, keptProfile, lightPlan, lightLooks, litLight, packLight } from '../../packages/ix-contracts/src/index.ts';
import type { LightOut, LightProfile } from '../../packages/ix-contracts/src/index.ts';
import { toUniverses } from '../../packages/ix-room/src/index.ts';
import { createLamps } from '../../src/interactive/main/lights.ts';
import { createOwnLamps, lampInGdtf, showFolders, soundLamp } from '../../src/interactive/main/own-lamps.ts';
/** Processor time of this process, in ms: what others do on the PC does not count, slow code does. */
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

const root = fileURLToPath(new URL('../..', import.meta.url)), LOCAL = join(root, 'resources/fixture-library-local'), LIBRARY = join(root, 'resources/fixture-library');
const scratch = async (f: (dir: string) => Promise<void>) => { const d = mkdtempSync(join(tmpdir(), 'ix-own-lamps-')); try { await f(d); } finally { rmSync(d, { recursive: true, force: true }); } };
interface Entry { name: string; data: Buffer; stored?: boolean; says?: number; flags?: number }
function zip(entries: Entry[]): Buffer {
  const parts: Buffer[] = [], list: Buffer[] = []; let at = 0;
  for (const { name, data, stored, says, flags = 0 } of entries) {
    const n = Buffer.from(name), body = stored ? data : deflateRawSync(data), l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(flags, 6); l.writeUInt16LE(stored ? 0 : 8, 8); l.writeUInt32LE(crc32(data), 14); l.writeUInt32LE(body.length, 18); l.writeUInt32LE(says ?? data.length, 22); l.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(flags, 8); c.writeUInt16LE(stored ? 0 : 8, 10); c.writeUInt32LE(crc32(data), 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(says ?? data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(l, n, body); list.push(c, n); at += 30 + n.length + body.length;
  }
  const dir = Buffer.concat(list), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}
const lamp = (xml: string, more: Entry[] = []) => zip([{ name: 'description.xml', data: Buffer.from(xml) }, ...more]);
const channel = (offset: string, attribute: string, more = '', sets = '') => `<DMXChannel DMXBreak="1" Offset="${offset}" Geometry="${attribute === 'Pan' ? 'Yoke' : 'Head'}"><LogicalChannel Attribute="${attribute}"><ChannelFunction Name="${attribute} 1" Attribute="${attribute}" ${more}>${sets}</ChannelFunction></LogicalChannel></DMXChannel>`;
const HEAD = (name = 'Turner &amp; Co', channels = `${channel('1,2', 'Pan', 'Default="32768/2" PhysicalFrom="-270" PhysicalTo="270"')}${channel('3,4', 'Tilt', 'Default="32768/2" PhysicalFrom="-135" PhysicalTo="135"')}${channel('5', 'Shutter1', 'Default="0/1"', '<ChannelSet Name="Closed" DMXFrom="0/1"/><ChannelSet Name="Open" DMXFrom="10/1"/><ChannelSet Name="Strobe" DMXFrom="20/1"/>')}${channel('6', 'Dimmer', 'Default="0/1"')}${['R', 'G', 'B'].map((c, i) => channel(String(7 + i), `ColorAdd_${c}`, 'Default="0/1"')).join('')}`) =>
  `<?xml version="1.0"?><GDTF DataVersion="1.1"><FixtureType Name="${name}" LongName="${name}" ShortName="TC1" Manufacturer="Example" FixtureTypeID="0"><Models><Model Name="Body" File="body" Width="0.3" Height="0.4" Length="0.3"/></Models><Geometries><Geometry Name="Base" Model="Body"><Axis Name="Yoke"><Axis Name="Head"><Beam Name="Beam" BeamAngle="12"/></Axis></Axis></Geometry></Geometries><DMXModes><DMXMode Name="Basic"><DMXChannels>${channels}</DMXChannels></DMXMode></DMXModes></FixtureType></GDTF>`;

/** The importer of Show as Show runs it, with a folder of the test in the place of its userData. */
async function showImports(dir: string): Promise<(file: string) => Promise<LightProfile>> {
  const { build } = createRequire(import.meta.url)('esbuild') as typeof import('esbuild'), out = join(dir, 'show.mjs');
  await build({ entryPoints: [join(root, 'src/main/gdtf.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'silent', plugins: [{ name: 'electron', setup(b) { b.onResolve({ filter: /^electron$/ }, a => ({ path: a.path, namespace: 'e' })); b.onLoad({ filter: /.*/, namespace: 'e' }, () => ({ contents: `export const app = { isPackaged: false, getAppPath: () => ${JSON.stringify(dir)}, getPath: () => ${JSON.stringify(join(dir, 'show'))} };` })); } }] });
  const m = await import(pathToFileURL(out).href) as { importGdtf(f: string): Promise<{ profile: LightProfile }> }; return async f => (await m.importGdtf(f)).profile;
}
const wire = (profile: LightProfile): unknown[] => profile.modes.map(m => { const o: LightOut = { kind: 'light', name: 'x', profile: keptProfile(profile), mode: m.key, count: 2, host: '127.0.0.1', universe: 0, channel: 5, protocol: 'artnet' }, input = { Dimmer: 0.6, Colour: { r: 1, g: 0.4, b: 0.1 }, Pan: 40, Tilt: -30 }; return toUniverses(o, packLight(o, input, new Set(Object.keys(input))).bytes); });

test('the joined importer is what ArtLux Show has now', () => { execFileSync(process.execPath, [join(root, 'src/interactive/main/show-gdtf.cjs'), '--check']); });
test('a .gdtf file gives the lamp that ArtLux Show makes of it, and the same bytes', () => scratch(async dir => {
  const show = await showImports(dir), files = readdirSync(LOCAL).filter(f => f.endsWith('.gdtf')).map(f => join(LOCAL, f)); assert.ok(files.length >= 3);
  const head = join(dir, 'head.gdtf'); writeFileSync(head, lamp(HEAD(), [{ name: 'models/gltf/body.glb', data: Buffer.alloc(3 * 1024 * 1024, 7) }])); files.push(head);
  for (const f of files) {
    const theirs = await show(f), ours = await lampInGdtf(readFileSync(f)), bare = (p: LightProfile) => { const { source: _, ...x } = keptProfile(p); return x; };
    assert.deepEqual(bare(ours), bare(theirs), f); assert.deepEqual(wire(ours), wire(theirs), f); assert.ok(!JSON.stringify(ours).includes(dir.split(/[\\/]/).at(-1)!), 'where the file was is not told');
  }
  const p = await lampInGdtf(readFileSync(head)); assert.equal(p.model, 'Turner & Co'); assert.equal(p.channels.find(c => c.role === 'pan')!.default.toFixed(3), '0.500'); assert.ok(JSON.stringify(p).length < 4000, 'no model comes along');
}));
// ── a head as makers write them: several functions on one channel ──
type F = [name: string, attribute: string, from: number | string, more?: string, sets?: string];
const several = (offset: string, logicals: [string, F[]][], more = '') => `<DMXChannel DMXBreak="1" Offset="${offset}" Geometry="Head" ${more}>${logicals.map(([a, fns]) => `<LogicalChannel Attribute="${a}">${fns.map(([name, attribute, from, x = '', sets = '']) => `<ChannelFunction ${name && `Name="${name}"`} Attribute="${attribute}" DMXFrom="${typeof from === 'number' ? `${from}/1` : from}" ${x}>${sets}</ChannelFunction>`).join('')}</LogicalChannel>`).join('')}</DMXChannel>`;
const set = (name: string, from: number) => `<ChannelSet ${name && `Name="${name}"`} DMXFrom="${from}/1"/>`;
const MOVE = channel('1,2', 'Pan', 'Default="32768/2" PhysicalFrom="-270" PhysicalTo="270"') + channel('3,4', 'Tilt', 'Default="128/1s" PhysicalFrom="-135" PhysicalTo="135"');
const DIM = channel('6', 'Dimmer', 'Default="0/1"'), WHEEL = several('7', [['Color1', [['Color1 1', 'Color1', 0, 'Default="0/1"', set('Open', 0) + set('Red', 20) + set('Blue', 40)], ['Color1WheelSpin 1', 'Color1WheelSpin', 128]]]]);
const RESET = several('8', [['Control1', [['No function', 'Control1', 0, 'Default="0/1"'], ['Reset', 'FixtureGlobalReset', 200, '', set('', 200) + set('Pan and tilt', 220) + set('All', 240)], ['No function', 'NoFeature', 250]]]]);
const lightOf = (p: LightProfile): LightOut => ({ kind: 'light', name: 'x', profile: p, mode: p.modes[0]!.key, host: '127.0.0.1', universe: 0, channel: 1, protocol: 'artnet' });
const bytesOf = (o: LightOut, input: Record<string, unknown> = {}) => packLight(o, input, new Set(Object.keys(input))).bytes, WHITE = { r: 1, g: 1, b: 1 };
const bandsOf = (p: LightProfile, ...roles: string[]) => p.channels.find(c => roles.includes(c.role))!.ranges?.map(r => `${r.from}-${r.to} ${r.label}`);
const SHUTTERS: Record<string, [string, number, number]> = {
  'three functions': [several('5', [['Shutter1', [['Closed', 'Shutter1', 0, 'Default="0/1"'], ['Open', 'Shutter1', 10], ['Strobe', 'Shutter1Strobe', 20]]]]), 10, 19],
  'only the attributes and the physical values say it': [several('5', [['Shutter1', [['Shutter1 1', 'Shutter1', 0, 'Default="0/1" PhysicalFrom="0" PhysicalTo="0"'], ['slow to fast', 'Shutter1StrobeRandom', 10, 'PhysicalFrom="1" PhysicalTo="20"'], ['Shutter1 2', 'Shutter1', 200, 'PhysicalFrom="1" PhysicalTo="1"']]]]), 200, 255],
  'sets, and a strobe whose sets do not say so': [several('5', [['Shutter1', [['Shutter1 1', 'Shutter1', 0, 'Default="0/1"', set('Closed', 0) + set('Open', 32)], ['Shutter1Strobe 1', 'Shutter1Strobe', 64, '', set('slow', 64) + set('', 65) + set('fast', 255)]]]]), 32, 63],
  'three logical channels, in no order': [several('5', [['Shutter1Strobe', [['Strobe', 'Shutter1Strobe', 20]]], ['Shutter1', [['Open', 'Shutter1', 10], ['Closed', 'Shutter1', 0, 'Default="0/1"']]]], 'InitialFunction="Head_Shutter1Strobe.Shutter1.Closed"'), 10, 19],
  'it starts open': [several('5', [['Shutter1', [['Closed', 'Shutter1', 0, 'Default="0/1"'], ['Open', 'Shutter1', 10, 'Default="15/1"'], ['Strobe', 'Shutter1Strobe', 20]]]], 'InitialFunction="Head_Shutter1.Shutter1.Open"'), 15, 15],
  'an old file: the default stands on the channel': [several('5', [['Shutter1', [['Closed', 'Shutter1', 0], ['Open', 'Shutter1', 10], ['Strobe', 'Shutter1Strobe', 20]]]], 'Default="12/1"'), 12, 12],
};
test('a head whose shutter is written as several functions gives light, and is never reset', async () => {
  for (const [what, [shutter, from, to]] of Object.entries(SHUTTERS)) {
    const p = await lampInGdtf(lamp(HEAD('A', MOVE + shutter + DIM + WHEEL + RESET))), o = lightOf(p), rest = bytesOf(o), lit = bytesOf(o, { Dimmer: 1 });
    assert.equal(p.modes[0]!.footprint, 8); assert.ok(lit[4]! >= from && lit[4]! <= to, `${what}: the shutter stands at ${lit[4]}, open is ${from} to ${to}: ${bandsOf(p, 'shutter', 'strobe')}`); assert.equal(lit[5], 255, what); assert.equal(rest[5], 0, what);
    assert.equal(lightLooks(o, lit)[0]!.level, 1, what); assert.equal(lightLooks(o, rest)[0]!.level, 0, what);
    const fades = [1, 0.75, 0.5, 0.25, 0.01, 0].map(x => dimLight(o, lit, x)), every = [rest, lit, ...fades, litLight(o, rest, WHITE), litLight(o, lit, WHITE, 0), litLight(o, lit, WHITE, 3), bytesOf(o, { Colour: { r: 1, g: 0, b: 0 } }), bytesOf(o, { Dimmer: 1, Strobe: 1 }), bytesOf(o, { Pan: 9999, Tilt: -9999, Dimmer: 0.5 })];
    for (const b of every) assert.equal(b[7], 0, `${what}: the control channel is left alone`);
    for (const b of fades) assert.deepEqual(b.slice(0, 4), [128, 0, 128, 0], `${what}: the head stays where it is`);
    assert.equal(fades.at(-1)![5], 0); assert.ok(bytesOf(o, { Dimmer: 1, Strobe: 1 })[4] !== lit[4], `${what}: it can flash`);
  }
});
test('the bands of a channel: from and to of each, a set without a name, and what is dangerous says so', async () => {
  const p = await lampInGdtf(lamp(HEAD('A', MOVE + SHUTTERS['sets, and a strobe whose sets do not say so']![0] + DIM + WHEEL + RESET)));
  assert.deepEqual(bandsOf(p, 'shutter'), ['0-31 Closed', '32-63 Open', '64-64 Strobe slow', '65-254 Shutter1Strobe 1', '255-255 Strobe fast']);
  assert.deepEqual(bandsOf(p, 'colorWheel'), ['0-19 Open', '20-39 Red', '40-127 Blue', '128-255 Color1WheelSpin 1']);
  assert.deepEqual(bandsOf(p, 'maintenance'), ['0-199 No function', '200-219 Reset', '220-239 Reset: Pan and tilt', '240-249 Reset: All', '250-255 No function']);
  assert.equal(p.channels.find(c => c.role === 'pan')!.ranges, undefined);
});
test('brightness and strobe on one channel, a pan that also spins, 16 bit, and a function that depends on another channel', async () => {
  const both = several('1', [['Shutter1', [['Closed', 'Shutter1', 0, 'Default="0/1"'], ['0 to 100 %', 'Dimmer', 8, '', set('dark', 8) + set('full', 134)], ['Strobe', 'Shutter1Strobe', 135], ['Open', 'Shutter1', 240]]]]);
  const a = await lampInGdtf(lamp(HEAD('A', both))), o = lightOf(a); assert.deepEqual(bandsOf(a, 'dimmer'), ['0-7 Closed', '8-134 Dimmer 0 to 100 %', '135-239 Strobe', '240-255 Open']); assert.deepEqual([bytesOf(o), bytesOf(o, { Dimmer: 1 }), bytesOf(o, { Dimmer: 0.5 })], [[0], [134], [71]]);
  const spin = await lampInGdtf(lamp(HEAD('A', several('1,2', [['Pan', [['Pan 1', 'Pan', '0/2', 'Default="16384/2" PhysicalFrom="-270" PhysicalTo="270"'], ['PanRotate 1', 'PanRotate', '32768/2']]]]) + DIM))), pan = spin.channels.find(c => c.role === 'pan')!, straight = bytesOf(lightOf(spin), { Pan: 0 });
  assert.equal(pan.ranges, undefined); assert.ok(Math.abs(straight[0]! * 256 + straight[1]! - 16384) < 3, `0 degrees is the middle of the part that turns: ${straight}`);
  const fine = await lampInGdtf(lamp(HEAD('A', several('1,2', [['Shutter1', [['Closed', 'Shutter1', '0/2', 'Default="0/2"'], ['Open', 'Shutter1', '2560/2'], ['Strobe', 'Shutter1Strobe', '20/1s']]]]) + DIM))); assert.deepEqual(bandsOf(fine, 'shutter'), ['0-9 Closed', '10-19 Open', '20-255 Strobe']);
  const when = (a: number, b: number) => `ModeMaster="Head_Gobo1" ModeFrom="${a}/1" ModeTo="${b}/1"`;
  const gobo = await lampInGdtf(lamp(HEAD('A', several('1', [['Gobo1Pos', [['Index', 'Gobo1Pos', 0, `Default="128/1" ${when(0, 99)}`], ['Spin', 'Gobo1PosRotate', 0, when(100, 255)], ['Stop', 'Gobo1PosRotate', 120, when(100, 255)], ['Reset', 'FixtureGlobalReset', 250, when(200, 255)]]]]) + DIM))); assert.deepEqual(bandsOf(gobo, 'goboRotation'), ['0-249 Index', '250-255 Reset']); assert.equal(bytesOf(lightOf(gobo))[0], 128);
});
test('an imported head that nobody turns looks straight ahead, and one that also spins never begins to spin by itself', async () => {
  const ends = channel('1,2', 'Pan', 'PhysicalFrom="-270" PhysicalTo="270"') + channel('3', 'Tilt', 'Default="0/1" PhysicalFrom="0" PhysicalTo="200"') + DIM, a = lightOf(await lampInGdtf(lamp(HEAD('A', ends)))), pins = lightPlan(a.profile, a.profile.modes[0]!).pins;
  assert.deepEqual(bytesOf(a).slice(0, 3), [128, 0, 128]); assert.deepEqual(['Pan', 'Tilt'].map(n => pins.find(p => p.name === n)!.value), [0, 100]);
  const kept = lightOf(await lampInGdtf(lamp(HEAD('A', channel('1', 'Pan', 'Default="64/1" PhysicalFrom="-270" PhysicalTo="270"') + channel('2', 'Tilt') + DIM)))); assert.deepEqual(bytesOf(kept).slice(0, 2), [64, 0], 'what the maker says is kept, and a tilt without degrees is left alone');
  for (const [first, offset] of [['0/1', '1'], ['0/1', '1,2'], ['10/1', '1']]) {
    const xml = HEAD('A', several(offset!, [['Pan', [...(first === '0/1' ? [] : [['No function', 'NoFeature', 0] as F]), ['Pan 1', 'Pan', first!, 'PhysicalFrom="-270" PhysicalTo="270"'], ['PanRotate 1', 'PanRotate', 128]]]], first === '0/1' ? '' : 'InitialFunction="Head_Pan.Pan.No function"') + channel('6', 'Dimmer', 'Default="0/1"')), o = lightOf(await lampInGdtf(lamp(xml))), pan = lightPlan(o.profile, o.profile.modes[0]!).pins.find(p => p.name === 'Pan')!, from = Number(first!.split('/')[0]);
    assert.ok(Math.abs(bytesOf(o)[0]! - (from + 127) / 2) <= 1, `${bytesOf(o)}`); assert.ok(Math.abs(pan.value as number) < 3 && pan.min! < -260 && pan.max! < 271 && pan.max! > 260, JSON.stringify(pan));
    for (const v of [9999, 270, pan.max!, -9999]) { const b = bytesOf(o, { Pan: v })[0]!; assert.ok(b >= from && b < 128, `${v}: ${b}`); }
  }
});
test('two channels of one name keep their own bands, and the same one in two modes is one', async () => {
  const quiet = several('1', [['Control1', [['No function', 'Control1', 0], ['Fan', 'Control1', 100]]]]), risky = several('2', [['Control1', [['No function', 'Control1', 0], ['Reset', 'FixtureGlobalReset', 100]]]]);
  const xml = HEAD('A', quiet + risky), p = await lampInGdtf(lamp(xml.replace('</DMXModes>', `<DMXMode Name="Second"><DMXChannels>${risky.replace('Offset="2"', 'Offset="1"')}${quiet.replace('Offset="1"', 'Offset="2"')}</DMXChannels></DMXMode></DMXModes>`)));
  assert.equal(p.channels.length, 2); assert.deepEqual(p.channels.map(c => c.ranges![1]!.label), ['Fan', 'Reset']); assert.deepEqual(p.modes[1]!.slots.map(s => s!.channelKey), p.modes[0]!.slots.map(s => s!.channelKey).reverse());
});
test('the .gdtf files that ArtLux Show ships give the profiles that were made of them before', async () => {
  for (const [f, json] of [['Generic@CW_WW_2ch', 'generic-cw-ww-2ch'], ['Generic@Dimmer_1ch', 'generic-dimmer-1ch'], ['Generic@RGBW_4ch', 'generic-rgbw-4ch']]) {
    const was = JSON.parse(readFileSync(join(LOCAL, `${json}.json`), 'utf8')) as LightProfile | LightProfile[], a = keptProfile(Array.isArray(was) ? was[0]! : was), b = await lampInGdtf(readFileSync(join(LOCAL, `${f}.gdtf`))); assert.deepEqual([b.channels, b.modes], [a.channels, a.modes], f);
  }
});
test('names in other letters are other lamps, the same each time, and those in ours stay what they were', () => scratch(async dir => {
  const id = async (maker: string, model: string) => (await lampInGdtf(lamp(HEAD(model, DIM).replace('Manufacturer="Example"', `Manufacturer="${maker}"`)))).id, own = createOwnLamps([], join(dir, 'mine'), () => {});
  assert.deepEqual([await id('Example', 'Spot 200'), await id('Müller', 'Größe 1'), await id('Example', '200'), await id('Example', 'LED Прожектор')], ['gdtf/example-spot-200', 'gdtf/m-ller-gr-e-1', 'gdtf/example-200', 'gdtf/example-led']);
  const foreign = [['Свет', 'Прожектор'], ['Свет', 'Лампа'], ['照明', '灯'], ['照明', '灯 200'], ['照明', '月 200'], ['ضوء', 'مصباح']] as const, ids = await Promise.all(foreign.map(([a, b]) => id(a, b))); assert.equal(new Set(ids).size, ids.length, ids.join()); assert.deepEqual(await Promise.all(foreign.map(([a, b]) => id(a, b))), ids);
  for (const [i, [a, b]] of foreign.entries()) { const f = join(dir, `${i}.gdtf`); writeFileSync(f, lamp(HEAD(b, DIM).replace('Manufacturer="Example"', `Manufacturer="${a}"`))); assert.ok('profile' in await own.bring(f)); assert.ok('profile' in await own.bring(f)); } assert.equal((await own.all()).size, foreign.length);
}));
test('what a maker leaves out never makes a lamp rest on Reset, and a shutter never opens there', async () => {
  // No Default anywhere, and the dangerous function stands first in the file.
  const p = await lampInGdtf(lamp(HEAD('A', several('1', [['Control1', [['Reset', 'FixtureGlobalReset', 200], ['No function', 'Control1', 0]]]]) + DIM))); assert.equal(bytesOf(lightOf(p))[0], 0);
  const s = await lampInGdtf(lamp(HEAD('A', several('1', [['Shutter1', [['Closed', 'Shutter1', 0, 'Default="0/1"'], ['Shutdown', 'LampControl', 100], ['Calibration', 'FixtureCalibrationReset', 150], ['Steady', 'Shutter1', 200]]]]) + DIM))), at = bytesOf(lightOf(s), { Dimmer: 1 })[0]!; assert.ok(at >= 200, `${at}`);
  // "Close", as some write it, is dark too.
  const c = await lampInGdtf(lamp(HEAD('A', channel('1', 'Shutter1', 'Default="0/1"', set('Close', 0) + set('Open', 100)) + DIM))); assert.ok(bytesOf(lightOf(c), { Dimmer: 1 })[0]! >= 100);
  // Only the part that it starts in counts: its places, not those of the part that is left out.
  const g = await lampInGdtf(lamp(HEAD('A', several('1', [['Gobo1Pos', [['Index', 'Gobo1Pos', 0, `Default="0/1" ModeMaster="Head_Gobo1" ModeFrom="0/1" ModeTo="99/1"`, set('Left', 0) + set('Right', 128)], ['Spin', 'Gobo1PosRotate', 0, `Default="128/1" ModeMaster="Head_Gobo1" ModeFrom="100/1" ModeTo="255/1"`, set('Slow', 0) + set('Fast', 128)]]]], 'InitialFunction="Head_Gobo1Pos.Gobo1Pos.Spin"') + DIM))); assert.deepEqual(bandsOf(g, 'goboRotation'), ['0-127 Slow', '128-255 Fast']);
});
test('the lamps of ArtLux Show: they win over the library, a damaged one is left out, a new one is seen at once, and nothing there is touched', () => scratch(async dir => {
  const show = join(dir, 'show'), dev = join(dir, 'dev'), said: string[] = [], own = createOwnLamps([show, dev], join(dir, 'mine'), t => said.push(t)), lamps = createLamps(LIBRARY, own.all), before = (await lamps.list()).length;
  assert.ok(before > 500); assert.ok((await lamps.list()).every(r => !r.own), 'no folder: only the library'); assert.deepEqual(readdirSync(dir), [], 'and none is made');
  for (const d of [show, dev]) mkdirSync(d); const kratos = JSON.parse(readFileSync(join(LOCAL, 'beamz-kratos.json'), 'utf8')) as LightProfile, one = Array.isArray(kratos) ? kratos[0] as LightProfile : kratos, put = (d: string, n: string, v: unknown) => writeFileSync(join(d, n), typeof v === 'string' ? v : JSON.stringify(v));
  const shipped = (await lamps.list()).find(r => r.id.startsWith('martin/'))!, full = (await lamps.get(shipped.id))!;
  put(show, 'a.json', { ...full, model: 'Corrected by me' }); put(dev, 'a.json', { ...full, model: 'Of the other one' }); put(dev, 'b.json', [{ ...one, id: 'mine/draft', verified: false, source: { origin: 'pdf', ref: 'C:/Users/somebody/manual.pdf', importedAt: '' } }]);
  put(show, 'half.json', '{"id":"x/y","modes":[{"key"'); put(show, 'less.json', { id: 'x/z', modes: [{}], channels: [] }); put(show, 'proto.json', `{"id":"x/p","manufacturer":"X","model":"P","channels":[{"key":"__proto__","label":"a","role":"dimmer","resolution":1,"default":0}],"modes":[{"key":"m","name":"m","footprint":1,"slots":[{"channelKey":"__proto__","byte":0}]}]}`);
  put(show, 'wide.json', { ...one, id: 'x/w', modes: [{ key: 'm', name: 'm', footprint: 600, slots: Array(600).fill(null) }] }); put(show, 'huge.json', ' '.repeat(5 << 20)); mkdirSync(join(show, 'folder.json')); put(show, 'notes.txt', 'no');
  const state = () => [show, dev].map(d => readdirSync(d).sort().map(n => { const s = statSync(join(d, n)); return [n, s.size, s.mtimeMs, s.isFile() ? readFileSync(join(d, n), 'utf8').length : 0]; })), was = state();
  const rows = await lamps.list(), mine = rows.filter(r => r.own); assert.deepEqual(mine.map(r => [r.id, r.model, r.own]).sort(), [[shipped.id, 'Corrected by me', full.verified === false ? 'unchecked' : 'mine'], ['mine/draft', one.model, 'unchecked']].sort()); assert.equal(rows.length, before + 1);
  assert.equal((await lamps.get(shipped.id))!.model, 'Corrected by me'); const draft = (await lamps.get('mine/draft'))!; assert.equal(JSON.stringify(draft).includes('somebody'), false, 'a project never tells where a file was');
  assert.equal(said.length, 6, said.join('\n')); await lamps.list(); assert.equal(said.length, 6, 'said once'); assert.deepEqual(state(), was, 'nothing there is written, made or renamed');
  put(show, 'half.json', { ...one, id: 'x/y' }); utimesSync(join(show, 'half.json'), new Date(), new Date(Date.now() + 5000)); assert.ok((await lamps.list()).some(r => r.id === 'x/y'), 'whole now, and seen without a new start');
  for (const id of ['__proto__', 'constructor', '../show/a', 3, null]) assert.equal(await lamps.get(id), null);
}));
test('a lamp made by the names of its channels in ArtLux Show is here too', () => {
  const p = soundLamp({ id: 'custom/relay', manufacturer: 'Custom', model: 'Relay', aliases: ['Relay'], categories: ['Other'], channels: ['Pump', 'Fan'].map((label, i) => ({ key: `ch${i + 1}`, label, role: 'unknown', resolution: 1, default: 0 })), modes: [{ key: '2ch', name: '2ch', footprint: 2, slots: [{ channelKey: 'ch1', byte: 0 }, { channelKey: 'ch2', byte: 0 }] }], source: { origin: 'manual' }, verified: true })!;
  const o: LightOut = { kind: 'light', name: 'x', profile: p, mode: '2ch', host: '', universe: 0, channel: 1, protocol: 'artnet' }; assert.deepEqual(packLight(o, { Fan: 1 }, new Set(['Fan'])).bytes, [0, 255]);
});
test('imported lamps are kept in our own folder, win, and the same file again takes the place of the old one', () => scratch(async dir => {
  const mine = join(dir, 'mine'), show = join(dir, 'show'), own = createOwnLamps([show], mine, () => {}), f = join(dir, 'Turner.GDTF'); mkdirSync(show); writeFileSync(f, lamp(HEAD()));
  const r = await own.bring(f); assert.ok('profile' in r); const { id } = r.profile; writeFileSync(join(show, 'x.json'), JSON.stringify({ ...r.profile, model: 'Of Show' }));
  assert.deepEqual([...await own.all()].map(([k, p]) => [k, p.model]), [[id, 'Turner & Co']]); assert.equal(readdirSync(show).length, 1);
  writeFileSync(f, lamp(HEAD(undefined, channel('1', 'Dimmer')))); await own.bring(f); assert.equal(readdirSync(mine).length, 1); assert.equal((await own.all()).get(id)!.modes[0]!.footprint, 1);
  // Another start of the app.
  assert.equal((await createOwnLamps([], mine).all()).size, 1);
}));
test('a file that is no lamp is refused in one sentence, soon, and leaves nothing behind', { timeout: 60_000 }, () => scratch(async dir => {
  const mine = join(dir, 'mine'), own = createOwnLamps([], mine, () => {}), good = lamp(HEAD()), big = (n: number) => 'x'.repeat(n);
  const bad: Record<string, [Buffer | string, RegExp]> = {
    'not a zip': [Buffer.from('hello'), /no GDTF/], 'nothing': [Buffer.alloc(0), /no GDTF/], 'cut off': [good.subarray(0, good.length - 40), /no GDTF|damaged/], 'another zip': [zip([{ name: 'a.txt', data: Buffer.from('a') }]), /does not describe/],
    'a name that leaves': [zip([{ name: '../../description.xml', data: Buffer.from(HEAD()) }]), /does not describe/], 'other XML': [lamp('<html></html>'), /does not describe/], 'an entity from outside': [lamp(`<!DOCTYPE a [<!ENTITY x SYSTEM "file:///c:/x">]>${HEAD()}`), /not made/],
    'a bomb': [zip([{ name: 'description.xml', data: Buffer.alloc(60 << 20, 32) }]), /too much/], 'a bomb that lies': [zip([{ name: 'description.xml', data: Buffer.alloc(60 << 20, 32), says: 100 }]), /too much/], 'many entries': [zip(Array.from({ length: 6000 }, (_, i) => ({ name: `${i}`, data: Buffer.alloc(0), stored: true }))), /too much/], 'many tags': [lamp(HEAD('A', '<a>'.repeat(300_000))), /too much/],
    'a password': [zip([{ name: 'description.xml', data: Buffer.from(HEAD()), flags: 1 }]), /password/], 'a channel far away': [lamp(HEAD('A', channel('4000000000', 'Dimmer'))), /512/], 'a wide lamp': [lamp(HEAD('A', channel('600', 'Dimmer'))), /512/], 'no channel': [lamp(HEAD('A', '')), /no DMX mode/],
    // It stands behind a value that looks like the same word: only a reader that goes on inside the value sees it.
    'a channel far away, hidden': [lamp(HEAD('A', channel('4000000000', 'Dimmer').replace('DMXBreak="1"', 'DMXBreak=" Offset="'))), /512/], 'braces without end': [lamp(HEAD().replace('<Axis ', `<Axis Position="${'{'.repeat(120_000)}" `)), /not made/],
    'digits without end': [lamp(HEAD('A', channel('1', `${'1'.repeat(120_000)}x`))), /not made/], 'a name without end': [lamp(HEAD('A', several('1', [['Shutter1', [['a'.repeat(200_000), 'Shutter1Strobe', 0, '', Array.from({ length: 40_000 }, (_, i) => set(`s${i}`, i % 200)).join('')], ['b', 'Shutter1', 250]]]]))), /not made/],
    'many functions': [lamp(HEAD('A', several('700', [['Control1', Array.from({ length: 90_000 }, (_, i): F => [`f${i}`, 'Control1', i % 256])]]))), /512/],
    'very deep': [lamp(HEAD().replace('<Geometries>', `<Geometries>${'<Geometry Name="a">'.repeat(90_000)}`)), /./], 'one long quote': [lamp(`<FixtureType a="${big(7 << 20)}`), /does not describe/], 'spaces': [lamp(`<a${' '.repeat(7 << 20)}`), /does not describe/],
  };
  for (const [what, [data, why]] of Object.entries(bad)) { const f = join(dir, 'x.gdtf'); writeFileSync(f, data); const t = cpu(), r = await own.bring(f), ms = cpu() - t; assert.ok('why' in r, what); assert.match(r.why, why, what); assert.ok(r.why.length < 100 && !r.why.includes('\\'), r.why); assert.ok(ms < 3000, `${what}: ${ms.toFixed(0)} ms`); }
  for (const p of [join(dir, 'none.gdtf'), dir, 'C:/x.txt', '', null, 3, { a: 1 }]) assert.ok('why' in await own.bring(p)); mkdirSync(join(dir, 'd.gdtf')); assert.ok('why' in await own.bring(join(dir, 'd.gdtf')));
  // Names that every object has.
  const odd = await lampInGdtf(lamp(HEAD('constructor', `${channel('1', 'constructor')}${channel('2', '__proto__')}${channel('3', 'Dimmer')}`))); assert.deepEqual(odd.channels.map(c => c.role), ['unknown', 'unknown', 'dimmer']); assert.equal(({} as Record<string, unknown>).x, undefined);
  // The wide mode is left out, the other one stays.
  const two = await lampInGdtf(lamp(HEAD().replace('</DMXModes>', `<DMXMode Name="Pixels"><DMXChannels>${channel('700', 'Dimmer')}</DMXChannels></DMXMode></DMXModes>`))); assert.deepEqual(two.modes.map(m => m.name), ['Basic']);
  assert.throws(() => statSync(mine), 'nothing was kept');
}));
test('where ArtLux Show keeps them: the folder of the installed one and of ArtLux Dev', () => {
  assert.deepEqual(showFolders('/a').map(p => p.replaceAll('\\', '/')), ['/a/artlux/fixture-profiles', '/a/ArtLux/fixture-profiles', '/a/ArtLux Dev/fixture-profiles']);
  assert.match(readFileSync(join(root, 'src/main/fixtureLibrary.ts'), 'utf8'), /join\(app\.getPath\('userData'\), 'fixture-profiles'\)/); assert.equal((JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { name: string }).name, 'artlux');
});
