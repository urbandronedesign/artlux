// Files as Show writes them, whole and damaged. A damaged one must be refused at once: Show's own reader would never come back.
import './hook.ts';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import type * as C from '../src/calibration.ts';
/** Processor time of this process, in ms: what others do on the PC does not count, slow code does. */
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
const { damageOf, readCalibration } = await import('../src/calibration.ts') as typeof C, SHOW = '../../../src/main/mpcdi.ts';
const { buildMpcdi } = await import(SHOW) as { buildMpcdi(r: object[], date?: string): Buffer };
const dir = mkdtempSync(join(tmpdir(), 'ix-cal-')), cache = join(dir, 'cache'); after(() => rmSync(dir, { recursive: true, force: true }));
const region = (id: string, kind = 'uv', v = 0.25) => ({ id, projW: 40, projH: 20, geo: { w: 4, h: 2, xyz: new Float32Array(24).fill(v), kind }, alpha: { w: 3, h: 2, data: new Uint8Array([1, 2, 3, 4, 5, 6]) } });
const put = (name: string, b: Uint8Array) => { const f = join(dir, name); writeFileSync(f, b); return f; }, read = (b: Uint8Array) => readCalibration(put('x.mpcdi', b));
/** A zip with these files; `packed`: as other programs write it. */
function zip(files: Record<string, Buffer>, packed = false): Buffer { return Buffer.concat(Object.entries(files).flatMap(([n, d]) => { const h = Buffer.alloc(30), b = packed ? deflateRawSync(d) : d; h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(packed ? 8 : 0, 8); h.writeUInt32LE(b.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(n.length, 26); return [h, Buffer.from(n), b]; })); }
const xml = (alpha = '') => Buffer.from(`<MPCDI profile="2d"><region id="a" x="0" xresolution="4" yresolution="2"><geometryWarpFile><path>m.pfm</path></geometryWarpFile>${alpha}</region></MPCDI>`), pfm = (head: string, floats = 24) => Buffer.concat([Buffer.from(head), Buffer.alloc(floats * 4)]);

test('a file of Show: its projectors, the map and the blend, under a name of its own for each', () => {
  const r = read(buildMpcdi([region('a'), region('b')])); assert.ok(r.ok); assert.deepEqual(r.regions, ['a', 'b'].map(id => ({ id, width: 40, height: 20, world: false })));
  const a = r.ready('a', cache), b = r.ready('b', cache); assert.ok(typeof a !== 'string' && typeof b !== 'string'); assert.notEqual(a.key, b.key); assert.notEqual(a.uv, b.uv);
  assert.deepEqual([a.w, a.h, a.alpha!.w, a.alpha!.h], [4, 2, 3, 2]); assert.deepEqual([...new Float32Array(new Uint8Array(readFileSync(a.uv)).buffer)], new Array(24).fill(0.25)); assert.deepEqual([...readFileSync(a.alpha!.file)], [1, 2, 3, 4, 5, 6]);
  assert.match(r.ready('c', cache) as string, /no projector "c"/);
  // Half a copy, and one that was changed: written again.
  for (const bad of [Buffer.alloc(5), Buffer.alloc(96, 7)]) { writeFileSync(a.uv, bad); assert.deepEqual(r.ready('a', cache), a); assert.equal(readFileSync(a.uv).readFloatLE(0), 0.25); }
});
test('a map of the room is said, not played as another', () => { const r = read(buildMpcdi([region('a', 'world')])); assert.ok(r.ok && r.regions[0]!.world); assert.match(r.ready('a', cache) as string, /3D model/); });
test('missing, empty, something else: plain words', () => {
  assert.match((readCalibration(join(dir, 'gone.mpcdi')) as { reason: string }).reason, /^The calibration file gone\.mpcdi is not there any more$/);
  for (const b of [Buffer.alloc(0), Buffer.from('no zip at all'), zip({ 'mpcdi.xml': Buffer.from('<MPCDI/>') })]) { const r = read(b); assert.ok(!r.ok); }
});
test('damaged: refused within a moment, never read for ever', { timeout: 20_000 }, () => {
  const good = xml('<alphaMap><path>a.png</path></alphaMap>'), png = (w: number, h: number) => { const b = Buffer.alloc(45); b.write('\x89PNG\r\n\x1a\n', 0, 'latin1'); b.writeUInt32BE(13, 8); b.write('IHDR', 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
  const cases: [string, Buffer, RegExp][] = [['no line end', zip({ 'mpcdi.xml': xml(), 'm.pfm': Buffer.from('PF 4 2 -1.0 and no line end') }), /damaged/], ['one line end', zip({ 'mpcdi.xml': xml(), 'm.pfm': Buffer.from('PF\n4 2 -1.0') }), /damaged/], ['the same, packed', zip({ 'mpcdi.xml': xml(), 'm.pfm': Buffer.from('PF\n4 2') }, true), /damaged/],
    ['no size', zip({ 'mpcdi.xml': xml(), 'm.pfm': pfm('PF\nx y\n-1\n') }), /damaged/], ['size 0', zip({ 'mpcdi.xml': xml(), 'm.pfm': pfm('PF\n0 2\n-1\n') }), /damaged/], ['too large', zip({ 'mpcdi.xml': xml(), 'm.pfm': pfm('PF\n8193 2\n-1\n') }), /8192 is the most/], ['half', zip({ 'mpcdi.xml': xml(), 'm.pfm': pfm('PF\n4 2\n-1\n', 23) }), /not complete/],
    ['blend of 4 thousand million', zip({ 'mpcdi.xml': good, 'm.pfm': pfm('PF\n4 2\n-1\n'), 'a.png': png(4e9, 4e9) }), /8192 is the most/], ['blend, no picture', zip({ 'mpcdi.xml': good, 'm.pfm': pfm('PF\n4 2\n-1\n'), 'a.png': Buffer.from('hello') }), /blend picture in it is damaged/],
    ['endless words', zip({ 'mpcdi.xml': Buffer.from('<region id="a" '.repeat(100_000)) }), /too long/]];
  for (const [n, b, why] of cases) { const t = cpu(), r = read(b); assert.ok(!r.ok, n); assert.match(r.reason, why, n); assert.ok(cpu() - t < 1000, n); }
  assert.ok(read(zip({ 'mpcdi.xml': xml(), 'm.pfm': pfm('PF\n4 2\n-1.0\n') }, true)).ok, 'a good one, packed'); assert.equal(damageOf(buildMpcdi([region('a')])), '');
  // Cut off anywhere, and with single bytes wrong: always an answer.
  const whole = buildMpcdi([region('a')]); for (let i = 0; i < whole.length; i += 3) read(whole.subarray(0, i)); let s = 7; for (let i = 0; i < 1500; i++) { const b = Buffer.from(whole); for (let k = 0; k < 3; k++) { s = s * 48271 % 2147483647; b[s % b.length] = s >> 8 & 255; } const t = cpu(); read(b); assert.ok(cpu() - t < 2000, `${i}`); }
});
