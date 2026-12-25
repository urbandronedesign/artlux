// The graphics card is taken from the engine while it draws, as when the driver resets: do the lamps come back by themselves?
// The engine removes its OWN device (ARTLUX_ENGINE_DRED_TEST): the card itself, the screen and other programs feel nothing.
//   ARTLUX_ENGINE=<artlux-engine.exe> node packages/ix-engine/test/lost-real.mts      (about 20 s, opens no window, sends only to 127.0.0.1)
import dgram from 'node:dgram';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Layer, Output, Project } from '@artlux/ix-contracts';
import { startRoomEngine } from '../src/index.ts';

const exe = process.env.ARTLUX_ENGINE; if (!exe) throw new Error('ARTLUX_ENGINE: which engine?');
process.env.ARTLUX_NVWARP_PRETEND = '1';
let bad = 0; const ok = (yes: boolean, what: string) => { if (!yes) bad++; console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}`); };
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms)), t0 = performance.now(), now = () => performance.now() - t0;
const until = async (f: () => boolean, ms: number) => { const t = now(); while (!f() && now() - t < ms) await sleep(2); return f() ? now() - t : NaN; };
const udp = dgram.createSocket('udp4'); let got = -1; await new Promise<void>(r => udp.bind(0, '127.0.0.1', r));
const port = udp.address().port; if (port === 6454) throw new Error('that is the port of real lamps');
udp.on('message', m => { if (m.toString('latin1', 0, 7) === 'Art-Net' && m.readUInt16LE(8) === 0x5000) got = m[18]!; });
const p = { format: 1, name: '', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { outputs: {
  s: { kind: 'strip', name: 's', count: 10, host: '127.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet' } as Output, wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } as Output } } } as unknown as Project;
const red: Layer = { key: 'fill:one', picture: { kind: 'fill', colour: { r: 1, g: 0, b: 0 } }, opacity: 1 }, dir = mkdtempSync(join(tmpdir(), 'ix-lost-')), said: [number, string][] = [];
let level = 1, noted = 0, problems: string[] = [];
process.env.ARTLUX_ENGINE_DRED_TEST = '3';
const room = startRoomEngine({ path: exe, folder: dir, artnetPort: port, on: e => { if ('text' in e && (e.kind === 'state' || e.kind === 'problem' || e.kind === 'failed')) said.push([now(), `${e.kind}: ${e.text}`]); } });
const loop = setInterval(() => { problems = room.show(p, { t: now(), screens: { wall: [red] }, strips: { s: new Array<number>(30).fill(level) }, problems: [] }).map(x => x.text); }, 16);
const lost = () => room.engine.log().findIndex((l, i) => i >= noted && l.includes('GPU LOST'));
console.log(`     starts ${new Date().toTimeString().slice(0, 8)}`);
const first = await until(() => got === 1, 15_000); delete process.env.ARTLUX_ENGINE_DRED_TEST;   // only the first engine loses it
ok(!Number.isNaN(first), `the lamps are lit after ${first.toFixed(0)} ms`);
const pid = room.engine.pid, a = await until(() => lost() >= 0, 10_000), at = now(); ok(!Number.isNaN(a), 'the device is gone');
level = 77; const back = await until(() => got === 77, 30_000);
for (const [t, x] of said) if (t > at - 100) console.log(`     ${(t - at).toFixed(0)} ms  ${x.slice(0, 260)}`);
ok(back < 3000, `the lamps follow again ${back.toFixed(0)} ms after the loss`);
ok(said.some(([, x]) => x.includes('graphics card was reset')), 'the cause is said'); ok(room.engine.pid !== pid && room.engine.state === 'up', 'with a new engine');
await sleep(500); ok(problems.length === 0, `nothing is left to say ${problems.join(' ')}`);
if (process.env.IX_LOG) console.log(room.engine.log().map(l => l.slice(0, 300)).join('\n'));
clearInterval(loop); const last = room.engine.pid!; await room.stop({ dark: true }); await sleep(100); let gone = false; try { process.kill(last, 0); } catch { gone = true; } ok(gone, 'nothing is left running');
udp.close(); try { rmSync(dir, { recursive: true, force: true }); } catch { /* left in temp */ }
console.log(`     ends ${new Date().toTimeString().slice(0, 8)}\n${bad ? `${bad} FAILED` : 'ALL GOOD'}`); process.exit(bad ? 1 : 0);
