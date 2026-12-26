// What the app says of a sound file before anybody plays it. The sounds are sines of half a second, made for this test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, open, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { soundOf } from '../../src/interactive/main/sound-facts.ts';

const at = (name: string) => new URL(`./sounds/${name}`, import.meta.url), of = (name: string) => soundOf(decodeURIComponent(at(name).pathname).replace(/^\/(?=[A-Za-z]:)/, ''));
test('the five kinds that every system plays: how long and how made', async () => {
  for (const [file, inside, off] of [['tone.wav', /^WAV 16 bit, 22.1 kHz, mono$/, 1], ['tone.mp3', /^MP3, 22.1 kHz, mono$/, 90], ['plain.mp3', /^MP3/, 90], ['tone.ogg', /^OGG Vorbis, 22.1 kHz, mono$/, 5], ['opus.ogg', /^OGG Opus, 48 kHz, mono$/, 25], ['tone.m4a', /^M4A \(AAC\), mono$/, 100], ['tone.flac', /^FLAC 24 bit, 22.1 kHz, mono$/, 1]] as const) {
    const s = await of(file); assert.equal(s.wrong, undefined, file); assert.match(s.inside!, inside, file); assert.ok(Math.abs(s.ms! - 500) <= off, `${file}: ${s.ms}`);
  }
});
test('what would be silent on another system is said, with what to do', async () => { assert.match((await of('lossless.m4a')).wrong!, /only a Mac plays.*FLAC/); assert.match((await of('adpcm.wav')).wrong!, /Save it as WAV/); });
test('broken files, and others with the name of a sound', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'ix-sound-')); t.after(() => rm(dir, { recursive: true, force: true }));
  const make = async (name: string, b: Uint8Array | string) => { const p = join(dir, name); await writeFile(p, b); return soundOf(p); }, wav = await readFile(at('tone.wav'));
  assert.match((await make('a.mp3', 'hello, I am a letter')).wrong!, /no sound/); assert.match((await make('b.wav', '')).wrong!, /empty/); assert.match((await make('c.wav', wav.subarray(0, 30))).wrong!, /not complete/); assert.match((await make('d.ogg', 'OggS and then nothing that is a sound at all')).wrong!, /no sound/);
  const half = await make('half.wav', wav.subarray(0, 44 + 11025)); assert.ok(Math.abs(half.ms! - 250) < 5, 'a recording that was cut off is as long as what is there');
  for (const f of ['tone.mp3', 'tone.ogg', 'tone.m4a', 'tone.flac', 'tone.wav']) { const b = await readFile(at(f)); for (let n = 1; n < b.length; n += 97) await make('x', b.subarray(0, n)); for (let i = 0; i < 40; i++) { const c = Buffer.from(b); for (let k = 0; k < 6; k++) c[(i * 7919 + k * 104729) % 400] = (i * 31 + k * 17) & 255; await make('x', c); } }
  assert.deepEqual(await soundOf(join(dir, 'none.wav')), {});
  const cover = Buffer.concat([Buffer.from('ID3\x03\0\0', 'latin1'), Buffer.from([0, 1, 0, 0]), Buffer.alloc(16384), await readFile(at('tone.mp3'))]); assert.ok(Math.abs((await make('cover.mp3', cover)).ms! - 500) < 90, 'behind the picture of its cover');
  const f = await open(join(dir, 'x')); await f.close();   // nothing holds it any more
});
