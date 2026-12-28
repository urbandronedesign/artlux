// By hand, with the REAL engine, on its software renderer: node packages/ix-engine/test/light-real.mts [path of artlux-engine.exe]   (half a minute)
// Lamps and a strip on one universe, as Windows sends them. No window, no lamp, no serial port: 127.0.0.1 only, Art-Net on a free port.
// sACN has one port for everybody (5568): where another program listens there, that part is left out and says so.
import { spawn } from 'node:child_process';
import dgram from 'node:dgram';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLAIN_LIGHTS } from '@artlux/ix-contracts';
import type { LightOut, Output, Project } from '@artlux/ix-contracts';
import { alone } from '../../ix-browser/test/alone.mts';
import { startRoomEngine } from '../src/index.ts';
import type { Child, EngineEvent } from '../src/index.ts';

alone(); process.env.ARTLUX_NVWARP_PRETEND = '1'; delete process.env.ARTLUX_ENGINE_HOLD;
const exe = process.argv[2] ?? process.env.ARTLUX_ENGINE ?? fileURLToPath(new URL('../../../engine/target/release/artlux-engine.exe', import.meta.url));
if (!existsSync(exe)) { console.log(`no engine at ${exe}`); process.exit(1); }
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms)), until = async (f: () => boolean, ms: number) => { for (const t = performance.now(); !f() && performance.now() - t < ms;) await sleep(10); return f(); };
let bad = 0; const ok = (good: boolean, text: string) => { if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`); };

interface Packet { is: 'artnet' | 'sacn'; universe: number; data: number[]; n: number }
const got: Packet[] = [], last = (is: string, u: number) => got.findLast(p => p.is === is && p.universe === u)?.data;
const hear = async (port: number) => { const s = dgram.createSocket('udp4'); s.on('message', b => { if (b.toString('latin1', 0, 7) === 'Art-Net' && b.readUInt16LE(8) === 0x5000) got.push({ is: 'artnet', universe: b.readUInt16LE(14), data: [...b.subarray(18)], n: b[12]! }); else if (b.toString('latin1', 4, 13) === 'ASC-E1.17') got.push({ is: 'sacn', universe: b.readUInt16BE(113), data: [...b.subarray(126)], n: b[111]! }); });
  return await new Promise<boolean>(r => { s.once('error', () => r(false)); s.bind({ port, address: '127.0.0.1', exclusive: true }, () => r(true)); }) ? s : null; };
let art = (await hear(0))!; while ([6454, 5568, 5199, 5217, 41870].includes(art.address().port)) { art.close(); art = (await hear(0))!; }
const sacn = await hear(5568); if (!sacn) console.log('     sACN is left out: its port is taken');

const profile = PLAIN_LIGHTS.find(l => l.id === 'plain/dimmer-rgb')!, U = 63990, host = '127.0.0.1';
const pars = (more: Partial<LightOut>): LightOut => ({ kind: 'light', name: 'Pars', profile, mode: 'all', count: 2, host, universe: 700, channel: 1, protocol: 'artnet', ...more });
const strip = (more: object): Output => ({ kind: 'strip', name: 'Strip', count: 2, host, universe: 700, channel: 9, order: 'rgb', protocol: 'artnet', ...more } as Output);
const all: Record<string, Output> = { pars: pars({}), far: pars({ name: 'Far', channel: 509 }), strip: strip({}), ...sacn && { spars: pars({ protocol: 'sacn', universe: U }), sstrip: strip({ protocol: 'sacn', universe: U }) },
  // A box that does not exist: its port is never opened, for the room has no port for this name.
  usb: pars({ name: 'Box', protocol: 'enttec', host: 'USB' }) };
const P = [255, 200, 0, 0, 128, 0, 0, 255], F = [1, 2, 3, 4, 5, 6, 7, 8], S = [11, 12, 13, 14, 15, 16], lit: Record<string, number[]> = { pars: P, far: F, strip: S, spars: P, sstrip: S, usb: P };
const dir = mkdtempSync(join(tmpdir(), 'ix-light-')), events: EngineEvent[] = [], pids: number[] = []; let outputs = all, bytes = lit, problems: string[] = [];
const room = startRoomEngine({ path: exe, folder: dir, artnetPort: art.address().port, lampFps: 44, on: e => { events.push(e); }, spawn: (path, args) => { const c = spawn(path, [...args, '--software'], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }); pids.push(c.pid!); return c as unknown as Child; } });
const t0 = performance.now(), loop = setInterval(() => { const p = { format: 1, name: '', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs } } as unknown as Project; problems = room.show(p, { t: performance.now() - t0, screens: {}, strips: Object.fromEntries(Object.keys(outputs).map(k => [k, bytes[k]!])), problems: [] }).map(x => x.text); }, 1000 / 60);
const wires = [['artnet', 700], ...sacn ? [['sacn', U] as const] : []] as [string, number][];
try {
  ok(await until(() => wires.every(([p, u]) => last(p, u)?.slice(0, 14).join() === [...P, ...S].join()), 20_000), `the engine runs; lamps and strip stand beside each other in one universe (${wires.map(w => w[0]).join(', ')})`);
  ok(events.some(e => e.kind === 'state' && e.state === 'up' && /Cpu/.test(e.text)), 'and it draws with the processor');
  ok(last('artnet', 700)?.slice(508, 512).join() === '1,2,3,4' && last('artnet', 701)?.slice(0, 4).join() === '5,6,7,8', 'a row that does not fit goes on in the next universe, with a whole lamp');
  got.length = 0; await sleep(2000); for (const [p, u] of wires) { const l = got.filter(x => x.is === p && x.universe === u), other = l.filter(x => x.data.slice(0, 14).join() !== [...P, ...S].join()).length, steps = new Set(l.slice(1).map((x, i) => (x.n - l[i]!.n + 256) % 256)); ok(l.length > 80 && other === 0 && [...steps].every(n => n === 1 || n === 2), `${p}: ${l.length} packets in 2 s, ${other} without everybody's bytes, numbered in one row: one sender`); }
  bytes = { ...lit, pars: [10, 1, 2, 3, 20, 4, 5, 6] }; ok(await until(() => last('artnet', 700)?.slice(0, 14).join() === [10, 1, 2, 3, 20, 4, 5, 6, ...S].join(), 1000), 'a change arrives, the strip beside it stays');
  ok(problems.some(x => /USB/.test(x)) && !room.engine.log().some(x => /serial DMX/.test(x)), `a USB box without a port on this PC: nothing is opened, and it is said: "${problems.find(x => /USB/.test(x))}"`);
  const { pars: _, ...rest } = all; outputs = rest; ok(await until(() => { const d = last('artnet', 700); return !!d && d[0] === 0 && d[4] === 0 && d.slice(8, 14).join() === S.join(); }, 1500), 'removed from the room: dark, the strip beside it stays');
  outputs = all; bytes = lit; await until(() => last('artnet', 700)?.[0] === 255, 1500); await room.stop({ dark: true }); await sleep(100); ok(wires.every(([p, u]) => { const d = last(p, u)!; return d[0] === 0 && d[4] === 0 && d.slice(8, 14).every(v => !v); }) && last('artnet', 700)![508] === 0, 'the end: every lamp dark');
} finally {
  clearInterval(loop); await room.stop(); art.close(); sacn?.close(); await sleep(300);
  for (const pid of pids) { try { process.kill(pid, 0); process.kill(pid); console.log(`     process ${pid} was still there`); } catch { /* gone */ } }
  if (process.env.IX_LOG || bad) console.log(room.engine.log().slice(-30).join('\n'), events.slice(0, 8)); rmSync(dir, { recursive: true, force: true });
}
console.log(bad ? `\n${bad} FAILED` : '\nALL GOOD'); process.exit(bad ? 1 : 0);
