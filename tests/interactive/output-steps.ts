// What both outputs, the native engine and the browser one, are asked to play: output-same.mts compares what then comes out of the lamps, byte by byte.
// Every step stands still (a film at one moment), so there is one right answer. Nothing here knows which of the two it speaks to.
import dgram from 'node:dgram';
import { toUniverses } from '@artlux/ix-room';
import type { Layer, Output, Project, RoomFrame, Sampled } from '@artlux/ix-contracts';
import { startRoomEngine } from '@artlux/ix-engine';
import type { Child, EngineEvent, RoomEngine } from '@artlux/ix-engine';

export type Strip = Extract<Output, { kind: 'strip' }>;
export type Step = { p: Project } & Partial<RoomFrame>;
export const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
export const film = (file: string, player: string, time: number, opacity = 1): Layer => ({ key: `film:${player}`, picture: { kind: 'film', player, file: `assets/${file}`, time, playing: true }, opacity });
export const image = (file: string, opacity = 1): Layer => ({ key: `image:${file}`, picture: { kind: 'image', file: `assets/${file}` }, opacity });
export const fill = (r: number, g: number, b: number, opacity = 1): Layer => ({ key: `fill:${r}${g}${b}`, picture: { kind: 'fill', colour: { r, g, b } }, opacity });
export const strip = (count: number, universe = 0, channel = 1, order: Strip['order'] = 'rgb'): Strip => ({ kind: 'strip', name: 's', count, host: '127.0.0.1', universe, channel, order, protocol: 'artnet' });
export const project = (outputs: Record<string, Output>): Project => ({ format: 1, name: '', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { outputs } }) as unknown as Project;
export const L = (layers: Layer[], x0 = 0, y0 = 0.5, x1 = 1, y1 = 0.5, width = 0): Sampled => ({ layers, from: { x: x0, y: y0 }, to: { x: x1, y: y1 }, width });
export const own = (s: Strip, f: (i: number) => number) => Array.from({ length: s.count * 3 }, (_, i) => f(i));

export interface Packet { at: number; u: number; b: Buffer }
/** The lamps of the test: they hear Art-Net on this PC alone, never on its real port. */
export async function lamps() {
  const got = new Map<number, Buffer>(), all: Packet[] = []; let udp = dgram.createSocket('udp4');
  for (;;) { await new Promise<void>(r => udp.bind(0, '127.0.0.1', r)); if (![6454, 5199, 5217, 41870].includes(udp.address().port)) break; udp.close(); udp = dgram.createSocket('udp4'); }
  udp.on('message', m => { if (m.toString('latin1', 0, 7) === 'Art-Net' && m.readUInt16LE(8) === 0x5000) { const u = m.readUInt16LE(14), b = Buffer.from(m.subarray(18)); got.set(u, b); all.push({ at: performance.now(), u, b }); } });
  return { port: udp.address().port, got, all, close: () => udp.close(), of: (s: Strip): number[] => toUniverses(s, new Array<number>(s.count * 3).fill(0)).flatMap(u => [...(got.get(u.universe) ?? Buffer.alloc(512)).subarray(u.start - 1, u.start - 1 + u.bytes.length)]) };
}
export type Lamps = Awaited<ReturnType<typeof lamps>>;
export function room(folder: string, l: Lamps, spawn: (path: string, args: string[]) => Child, path: string, displays = {}) {
  const events: EngineEvent[] = []; let now: (t: number) => Step = () => ({ p: project({}) }), problems: string[] = [];
  const r: RoomEngine = startRoomEngine({ path, folder, artnetPort: l.port, lampFps: 44, spawn, displays, on: e => { events.push(e); if (process.env.IX_SHOW) console.log(e); } });
  const t0 = performance.now(), loop = setInterval(() => { const t = performance.now() - t0, { p, ...f } = now(t); problems = r.show(p, { t, screens: {}, strips: {}, problems: [], ...f }).map(x => x.text); }, 1000 / 60);
  return { r, events, problems: () => problems, play(f: (t: number) => Step) { now = f; }, time: () => performance.now() - t0, async stop(dark = false) { if (dark) await r.stop({ dark: true }); clearInterval(loop); if (!dark) await r.stop(); } };
}

/** By name: what the lamps then get. */
export function steps(): Record<string, { s: Strip; step: Step }> {
  const out: Record<string, { s: Strip; step: Step }> = {}, put = (name: string, s: Strip, o: { own?: number[]; read?: Sampled }) => { out[name] = { s, step: { p: project({ s }), strips: { s: o.own ?? own(s, () => 0) }, ...o.read && { sampled: { s: o.read } } } }; };
  const many = (i: number) => i * 37 % 256, T = (x: number, y: number, size: number, turn: number) => { const c = Math.cos(turn * Math.PI / 180), n = Math.sin(turn * Math.PI / 180); return { kind: 'transform' as const, m: [c * size, 0, n * size, 0, 0, 1, 0, 0, -n * size, 0, c * size, 0, x, 0, y, 1] }; };
  for (const order of ['rgb', 'grb', 'bgr'] as const) for (const count of [1, 170, 171, 600]) put(`colours ${count} ${order}`, strip(count, 1, count === 171 ? 100 : 1, order), { own: own(strip(count), many) });
  const lines: [number, number, number, number][] = [[0, 0.5, 1, 0.5], [1, 0.5, 0, 0.5], [0, 1, 0, 0], [1, 0, 1, 1], [0, 0, 1, 1], [0.9, 0.2, 0.3, 0.7]];
  for (const [i, l] of lines.entries()) { put(`image, line ${i}`, strip(600), { read: L([image('map.png')], ...l) }); put(`image, line ${i}, band`, strip(171, 0, 100, 'grb'), { read: L([image('bands.png')], ...l, 0.3) }); }
  for (const o of [0.25, 0.5, 0.8]) put(`image at ${o} over colours`, strip(171), { own: own(strip(171), many), read: L([image('map.png', o)]) });
  // A Switch in the middle of its fade, and one picture over another.
  for (const o of [0.2, 0.5, 0.9]) { put(`fade ${o} from one image to another`, strip(171), { read: L([image('map.png'), image('bands.png', o)], 0, 0.3, 1, 0.6) }); put(`fade ${o} from a colour to an image`, strip(171), { read: L([fill(1, 0.5, 0.2), image('map.png', o)]) }); }
  for (const [x, y, size, turn] of [[250, 0, 1, 0], [0, 100, 0.5, 0], [-200, 0, 0.6, 30], [100, 0, 0.7, -90]] as const) put(`image moved by ${x},${y}, size ${size}, turned ${turn}`, strip(171), { own: own(strip(171), many), read: L([{ ...image('map.png'), transform: T(x, y, size, turn) }]) });
  for (const f of ['map.mp4', 'map.mov']) { put(`${f}`, strip(171), { read: L([film(f, f, 1016)]) }); put(`${f}, a slope, a band`, strip(171), { read: L([film(f, f, 516)], 0.1, 0.9, 0.8, 0.2, 0.2) }); put(`${f} at 0.5 over colours`, strip(171), { own: own(strip(171), many), read: L([film(f, f, 1016, 0.5)]) }); }
  for (const [i, l] of lines.entries()) { put(`noise, line ${i}`, strip(171), { read: L([image('noise.png')], ...l) }); put(`noise, line ${i}, band`, strip(171), { read: L([image('noise.png')], ...l, 0.2) }); }
  for (const [r, g, b] of [[0.5, 0.25, 0.1], [0.3, 0.7, 0.9]] as const) put(`a fill of ${r}, ${g}, ${b}`, strip(3), { read: L([fill(r, g, b)]) });
  // The native engine reads every film as BT.709; Chromium believes its tags, and guesses BT.601 for a small one without any. IX_TAGS=1 shows it.
  for (const f of ['four.mp4', ...process.env.IX_TAGS ? ['untagged.mp4', 'old.mp4'] : []]) put(f, strip(8), { read: L([film(f, f, 1016)], 0.1, 0.25, 0.9, 0.25) });
  put('a broken image keeps the colour', strip(20), { own: own(strip(20), many), read: L([image('broken.png')]) });
  put('black', strip(171), {});
  const only = process.env.IX_STEPS; return only ? Object.fromEntries(Object.entries(out).filter(([k]) => new RegExp(only).test(k))) : out;
}
/** One after the other; the answer is what stands still on the wire. */
export async function answers(p: ReturnType<typeof room>, l: Lamps): Promise<Record<string, number[]>> {
  const said: Record<string, number[]> = {}; let first = true;
  for (const [name, { s, step }] of Object.entries(steps())) {
    l.got.clear(); p.play(() => step);
    let was = '', since = performance.now(); const from = since, least = first ? 1500 : step.sampled ? 500 : 150;
    for (;;) { await sleep(15); const n = performance.now(), is = l.of(s).join(); if (is !== was) { was = is; since = n; } if ((n - from > least && n - since > 250 && l.got.size) || n - from > 8000) break; }
    said[name] = l.of(s); first = false;
  }
  return said;
}
