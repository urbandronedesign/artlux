// What main reads of the sound in a film. The films are three seconds of black, made for this test, with a white flash and a tone of 1 kHz at 1 s and at 2 s.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFilmSound } from '../../src/interactive/main/film-sound.ts';
import { samplesOf } from '../../src/interactive/renderer/film-sound.ts';
/** Processor time of this process, in ms: what others do on the PC does not count, slow code does. */
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

const at = (name: string) => decodeURIComponent(new URL(`./films/${name}`, import.meta.url).pathname).replace(/^\/(?=[A-Za-z]:)/, '');
test('how it is made, how long it is, and why it cannot be played', async () => {
  const s = createFilmSound();
  for (const [f, inside, codec] of [['aac.mp4', /^AAC, 48 kHz, mono$/, 'mp4a.40.2'], ['late.mp4', /^AAC/, 'mp4a.40.2'], ['opus.mp4', /^Opus, 48 kHz, mono$/, 'opus'], ['sowt.mov', /^Uncompressed 16 bit, 16 kHz, mono$/, undefined], ['in24.mov', /^Uncompressed 24 bit, 11 kHz, stereo$/, undefined], ['fl32.mov', /^Uncompressed 32 bit/, undefined], ['hap.mov', /^Uncompressed 16 bit/, undefined]] as const) {
    const x = await s.look(at(f)); assert.ok(x, f); assert.equal(x.wrong, undefined, f); assert.match(x.inside!, inside); assert.equal(x.codec, codec); assert.ok(Math.abs(x.ms - (f === 'late.mp4' ? 3500 : 3000)) < 30, `${f} ${x.ms}`);
  }
  assert.deepEqual([...(await s.look(at('aac.mp4')))!.setup!].slice(0, 2), [0x11, 0x88]);
  assert.match((await s.look(at('alac.mov')))!.wrong!, /Apple Lossless.*Save the film with AAC/); assert.equal(await s.read(at('alac.mov'), 0, 1), null);
  assert.equal(await s.look(at('none.mp4')), null, 'a film without a sound'); assert.equal(await s.look(at('no such')), null);
});
test('uncompressed: the tone stands where it was put, to the sample, from wherever one reads', async () => {
  const s = createFilmSound();
  for (const [f, rate, channels] of [['sowt.mov', 16000, 1], ['in24.mov', 11025, 2], ['fl32.mov', 8000, 1], ['hap.mov', 16000, 1]] as const) for (const from of [0, 0.4, 0.9731]) {
    const p = await s.read(at(f), from, from + 1); assert.ok(p?.is === 'pcm', f); assert.ok(Math.abs(p.at - from) <= 1 / rate);
    const all = samplesOf(p); assert.equal(all.length, channels); assert.ok(Math.abs(all[0]!.length - rate) <= 2);
    // A sine begins at 0: its second sample is the first that one sees.
    for (const c of all) { const i = c.findIndex(v => Math.abs(v) > 0.05), when = p.at + i / rate; if (from + 1 > 1.01) assert.ok(Math.abs(when - 1) <= 2.1 / rate, `${f} from ${from}: ${when}`); else assert.equal(i, -1); assert.ok(c.every(v => Math.abs(v) < 0.85)); }
  }
});
test('packets: only those of the stretch, whole, and by the time of the film', async () => {
  const s = createFilmSound();
  for (const f of ['aac.mp4', 'opus.mp4', 'late.mp4']) {
    const a = await s.read(at(f), -0.1, 1), b = await s.read(at(f), 1, 2); assert.ok(a?.is === 'packets' && b?.is === 'packets', f);
    assert.equal(b.sizes.reduce((x, y) => x + y, 0), b.data.length); assert.ok(b.at[0]! <= 1 && b.at[0]! > 0.97, `${f} ${b.at[0]}`); assert.ok(b.at.at(-1)! <= 2 && b.at.at(-1)! > 1.95); assert.ok(b.at.every((t, i) => !i || t > b.at[i - 1]!));
    // The encoder needs a moment before the first image: that is before 0. The late one begins at half a second.
    if (f === 'late.mp4') assert.ok(Math.abs(a.at[0]! - (0.5 - 1024 / 48000)) < 0.002, `${a.at[0]}`); else assert.ok(a.at[0]! < 0 && a.at[0]! > -0.03, `${f} ${a.at[0]}`);
  }
  assert.equal(await s.read(at('late.mp4'), 0, 0.3), null, 'nothing sounds yet'); assert.equal(await s.read(at('aac.mp4'), 9, 10), null); assert.equal(await s.read(at('aac.mp4'), 0, 3600), null, 'never a whole film'); assert.equal(await s.read(at('aac.mp4'), NaN, 1), null);
});
test('another version, a file that is in the way, and broken ones', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'ix-film-')); t.after(() => rm(dir, { recursive: true, force: true })); const p = join(dir, 'a.mp4'), s = createFilmSound();
  await writeFile(p, await readFile(at('aac.mp4'))); assert.match((await s.look(p))!.inside!, /AAC/); await writeFile(p, await readFile(at('opus.mp4'))); assert.match((await s.look(p))!.inside!, /Opus/);
  await s.read(p, 0, 1); await rename(p, join(dir, 'b.mp4')); assert.equal(await s.look(p), null, 'nothing holds it');
  for (const f of ['aac.mp4', 'sowt.mov', 'late.mp4']) {
    const b = await readFile(at(f)), bad = join(dir, 'x.mp4'); let seed = 7; const dice = (n: number) => (seed = seed * 48271 % 2147483647) % n;
    for (let i = 0; i < 150; i++) { const c = Buffer.from(b); for (let k = 0; k < 4; k++) c[dice(c.length)] = dice(256); await writeFile(bad, i % 3 ? c : c.subarray(0, dice(c.length))); await createFilmSound().look(bad); await createFilmSound().read(bad, 0.5, 1.5).catch(() => null); }
  }
});
test('a small file that says it holds millions of packets takes no memory', async t => {
  const box = (name: string, ...b: Buffer[]) => { const d = Buffer.concat(b), h = Buffer.alloc(8); h.writeUInt32BE(d.length + 8); h.write(name, 4, 'latin1'); return Buffer.concat([h, d]); }, n = (...l: number[]) => { const b = Buffer.alloc(l.length * 4); l.forEach((x, i) => b.writeUInt32BE(x, i * 4)); return b; };
  const e = Buffer.alloc(36), chunks = 10_000; e.writeUInt32BE(36); e.write('Opus', 4, 'latin1'); e.writeUInt16BE(2, 24); e.writeUInt32BE(48000 * 65536, 32);
  const stbl = box('stbl', box('stsd', n(0, 1), e), box('stts', n(0, 1, 0xffffffff, 1)), box('stsc', n(0, 1, 1, 4096, 1)), box('stsz', n(0, 1, 0xffffffff)), box('stco', n(0, chunks), Buffer.alloc(chunks * 4)));
  const dir = await mkdtemp(join(tmpdir(), 'ix-film-')), p = join(dir, 'a.mp4'); t.after(() => rm(dir, { recursive: true, force: true })); await writeFile(p, box('moov', box('mvhd', n(0, 0, 0, 1000, 0)), box('trak', box('mdia', box('mdhd', n(0, 0, 0, 48000, 0)), box('hdlr', n(0, 0), Buffer.from('soun')), box('minf', stbl)))));
  // Before, 40 kB took 800 MB, and 400 kB more than the PC has.
  const before = process.memoryUsage().arrayBuffers, from = cpu(), x = await createFilmSound().look(p), took = cpu() - from; assert.match(x!.inside!, /Opus/); assert.ok(took < 1000, `${took}`); assert.ok(process.memoryUsage().arrayBuffers - before < 20e6);
});
test('packets that lie far apart are not read with all that lies between them', async t => {
  const box = (name: string, ...b: Buffer[]) => { const d = Buffer.concat(b), h = Buffer.alloc(8); h.writeUInt32BE(d.length + 8); h.write(name, 4, 'latin1'); return Buffer.concat([h, d]); }, n = (...l: number[]) => { const b = Buffer.alloc(l.length * 4); l.forEach((x, i) => b.writeUInt32BE(x, i * 4)); return b; };
  // 2,000 packets of one byte, 60 kB from each other: read in one that was 120 MB, and a little more of it was more than the PC has.
  const e = Buffer.alloc(36), chunks = 2000; e.writeUInt32BE(36); e.write('Opus', 4, 'latin1'); e.writeUInt16BE(2, 24); e.writeUInt32BE(48000 * 65536, 32);
  const stbl = box('stbl', box('stsd', n(0, 1), e), box('stts', n(0, 1, chunks, 48)), box('stsc', n(0, 1, 1, 1, 1)), box('stsz', n(0, 1, chunks)), box('stco', n(0, chunks, ...Array.from({ length: chunks }, (_, i) => i * 60_000))));
  const dir = await mkdtemp(join(tmpdir(), 'ix-film-')), p = join(dir, 'a.mp4'); t.after(() => rm(dir, { recursive: true, force: true })); await writeFile(p, box('moov', box('mvhd', n(0, 0, 0, 1000, 0)), box('trak', box('mdia', box('mdhd', n(0, 0, 0, 48000, 0)), box('hdlr', n(0, 0), Buffer.from('soun')), box('minf', stbl)))));
  const real = Buffer.alloc; let most = 0; Buffer.alloc = ((size: number, ...a: []) => { most = Math.max(most, size); return real(size, ...a); }) as typeof real;
  try { const x = await createFilmSound().read(p, 0, 2); assert.equal(x?.is, 'packets'); assert.equal(x!.data.length, chunks); } finally { Buffer.alloc = real; }
  assert.ok(most < 9e6, `${most}`);
});
