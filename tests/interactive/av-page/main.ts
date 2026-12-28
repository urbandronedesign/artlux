// The mixer of the app, driven by the real graph, into a sound that nobody hears: an offline context gives every sample, always the same ones.
import type { AvFacts, GraphNode, Order, Project, Value, Visit } from '@artlux/ix-contracts';
import { evaluateFrame, filmSoundsOf, registry, startFrame, wantsOf } from '@artlux/ix-graph';
import type { FilmVoice } from '@artlux/ix-graph';
import type { FilmSoundIs, FilmSoundPart } from '../../../src/interactive/preload/bridge.ts';
import { createFilms, PICTURE } from '../../../src/interactive/renderer/film-sound.ts';
import { createCapture, named } from '../../../src/interactive/renderer/capture.ts';
import { createMakers } from '../../../src/interactive/renderer/maker.ts';
import { media } from '../../../src/interactive/renderer/media.ts';
import { createBus, createMixer, levelsOf } from '../../../src/interactive/renderer/sound.ts';
import type { Bus } from '../../../src/interactive/renderer/sound.ts';

const RATE = 48000;
/** A wav of 16 bit: a tone at `hz`, that begins and ends in the middle of its wave, the worst case for a click. */
function tone(seconds: number, hz: number, amp = 0.5, phase = Math.PI / 2, rate = RATE): ArrayBuffer {
  const n = Math.round(seconds * rate), b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (at: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(at + i, t.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(32767 * amp * Math.sin(phase + 2 * Math.PI * hz * i / rate)), true);
  return b;
}
const FILES: Record<string, () => ArrayBuffer> = { 'assets/a.wav': () => tone(1, 100), 'assets/round.wav': () => tone(0.5, 100, 0.5, 0), 'assets/rough.wav': () => tone(0.503, 100), 'assets/other.wav': () => tone(1, 1000, 0.25), 'assets/loud.wav': () => tone(1, 100, 1, 0) };
const node = (set: Record<string, Value>, i: Record<string, Value>): GraphNode => ({ use: 'artlux/audio-player@1', at: [0, 0], set, in: Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }])) });
interface Play { seconds: number; set?: Record<string, Value>; in?: Record<string, Value>; /** ms: what arrives. */ on?: [number, string][]; /** It is wired, so it waits for Play. */ wired?: boolean; hz?: number; /** s: from here on other inputs. */ later?: [number, Record<string, Value>][]; /** s: the block ends; the project leaves the room. */ ends?: number; leaves?: number; nodes?: number; /** s: the visit begins again, and counts from the beginning. */ again?: number }
/** One image each 1/hz s, as the app does it. */
async function play(o: Play) {
  const ctx = new OfflineAudioContext(2, Math.round(o.seconds * RATE), RATE), mixer = createMixer(ctx), names: string[] = [...new Set([String(o.set?.File ?? 'assets/a.wav')])];
  const bus: Bus = createBus(mixer, { url: f => (FILES[f] ? f : null), facts: () => undefined }, { read: f => Promise.resolve(FILES[f]!()) });
  bus.files(names); while (bus.waits.length) await new Promise(r => setTimeout(r, 1));
  const make = (more: Record<string, Value>): Project => ({ format: 1, name: 'P', root: { nodes: { b: { use: 'block:b', at: [0, 0] } }, wires: [] }, blocks: { b: { format: 1, id: 'b', name: 'b', inputs: [], outputs: [], graph: { nodes: { g: { use: 'artlux/button@1', at: [0, 0] }, ...Object.fromEntries(Array.from({ length: o.nodes ?? 1 }, (_, i) => [`a${i}`, node({ File: 'assets/a.wav', ...o.set }, { ...o.in, ...more })])) }, wires: o.wired ? [{ from: ['g', 'Pressed'], to: ['a0', 'Play'] }, { from: ['g', 'Pressed'], to: ['a0', 'Stop'] }] : [] } } }, pucks: {}, channels: {}, room: { format: 1, outputs: {} } });
  let since = 0; const visit = (on: boolean): Visit => ({ format: 1, now: 0, visit: 1, nextRun: 9, runs: { 0: { id: 0, part: 'root', node: null, parent: null, since: 0 }, ...(on && { 1: { id: 1, part: 'block:b', node: 'b', parent: 0, since } }) }, machines: {}, channels: {}, pucks: {} }) as never;
  let state = startFrame(), orders: Order[] = (o.on ?? []).map(([t, pin]) => ({ t, kind: 'event', run: 1, node: 'a0', pin })); const finished: number[] = [], levels: number[] = [], step = 1 / (o.hz ?? 60);
  let anew = o.again;
  for (let t = 0, k = 0; t < o.seconds - 0.01; t = ++k * step) {
    void ctx.suspend(Math.ceil(t * RATE / 128) * 128 / RATE).then(() => {
      if (anew !== undefined && t >= anew) { anew = undefined; state = startFrame(); since = t * 1000; }
      const ms = t * 1000, project = make((o.later ?? []).findLast(l => t >= l[0])?.[1] ?? {}), av: AvFacts = { sounds: bus.facts }, now = orders.filter(x => x.t <= ms); orders = orders.filter(x => x.t > ms);
      const r = evaluateFrame(project, registry, visit(o.ends === undefined || t < o.ends), state, { t: ms, orders: now, pucks: [], touches: [], av }); state = r.state;
      for (const i of r.inputs) if (i.kind === 'fired' && i.pin === 'Finished') finished.push(i.t); levels.push(Number(r.values['1/a0']?.Level ?? 0)); if (r.problems.length) throw new Error(JSON.stringify(r.problems));
      bus.play(wantsOf(r.values, state.memory).sounds, o.leaves === undefined || t < o.leaves); void ctx.resume();
    });
  }
  const out = await ctx.startRendering(), l = out.getChannelData(0), r = out.getChannelData(1), peak = (d: Float32Array, a: number, b: number) => { let m = 0; for (let i = Math.round(a * RATE); i < Math.min(d.length, Math.round(b * RATE)); i++) m = Math.max(m, Math.abs(d[i]!)); return m; };
  // A click is a jump between two samples that no tone of this file has.
  let jump = 0, where = 0; for (const d of [l, r]) for (let i = 1; i < d.length; i++) { const j = Math.abs(d[i]! - d[i - 1]!); if (j > jump) { jump = j; where = i / RATE; } }
  const first = l.findIndex(x => Math.abs(x) > 1e-4), bend = (() => { let m = 0, w = 0; for (let i = RATE / 20; i < l.length; i++) { const x = Math.abs(l[i]! - 2 * l[i - 1]! + l[i - 2]!); if (x > m) { m = x; w = i / RATE; } } return [m, w]; })();
  return { jump, where, bend, first: first < 0 ? -1 : first / RATE, last: l.findLastIndex(x => Math.abs(x) > 1e-4) / RATE, peaks: Array.from({ length: Math.ceil(o.seconds * 20) }, (_, i) => peak(l, i / 20, (i + 1) / 20)), right: Array.from({ length: Math.ceil(o.seconds * 20) }, (_, i) => peak(r, i / 20, (i + 1) / 20)), finished, levels, sounding: bus.sounding };
}
/** Each kind of file is decoded by this Chromium. */
async function kinds(files: string[]) {
  const ctx = new OfflineAudioContext(1, 128, RATE), out: Record<string, { ms: number; level: number } | string> = {};
  for (const f of files) try { const b = await ctx.decodeAudioData(await (await fetch(f)).arrayBuffer()), l = levelsOf(b); out[f] = { ms: b.duration * 1000, level: l[Math.floor(l.length / 2)]! }; } catch (e) { out[f] = String(e); }
  return out;
}
/** A long one, read while it plays, in real time and into no device. */
async function long(seconds: number) {
  const ctx = new AudioContext({ sinkId: { type: 'none' } } as never), mixer = createMixer(ctx), url = URL.createObjectURL(new Blob([tone(8, 200)], { type: 'audio/wav' })), bus = createBus(mixer, { url: () => url, facts: () => ({ ms: 8000 }) }, { long: 5 }), meter = ctx.createAnalyser(); mixer.out.connect(meter);
  bus.files(['assets/long.wav']); while (bus.waits.length) await new Promise(r => setTimeout(r, 1));
  const p = { is: 'sound' as const, next: 1, begun: true, volume: 1, pan: 0, speed: 1, loop: false, start: 1000, fadeIn: 0, fadeOut: 200 }, begun = performance.now(), d = new Float32Array(2048), heard: number[] = [], off: number[] = [];
  for (let t = 0; t < seconds * 1000; t = performance.now() - begun) { const pos = 1000 + t; bus.play(new Map([['0/a', { ...p, voices: [{ n: 0, file: 'assets/long.wav', pos, age: t }] }]])); meter.getFloatTimeDomainData(d); heard.push(Math.max(...d.map(Math.abs))); const s = bus.playing[0]; if (s) off.push(s.at * 1000 - pos); await new Promise(r => setTimeout(r, 16)); }
  const level = bus.facts['assets/long.wav']!.level!, first = heard.findIndex(x => x > 0.01) * 16; bus.stop(); await new Promise(r => setTimeout(r, 500)); const after = bus.sounding; await ctx.close(); return { first, last: heard.at(-1), off: off.at(-1), level: level[Math.floor(1.8 * 50)], after };
}
/** From the call to the first sample that differs from silence, by the clock of the sound card: what the app adds to the card's own delay. */
async function delay(times: number) {
  const ctx = new AudioContext({ latencyHint: 'interactive', sinkId: { type: 'none' } } as never), mixer = createMixer(ctx), bus = createBus(mixer, { url: f => f, facts: () => undefined }, { read: () => Promise.resolve(FILES['assets/a.wav']!()) });
  const code = `registerProcessor('ear', class extends AudioWorkletProcessor { constructor() { super(); this.on = -1e9; } process([i]) { const c = i[0]; if (c) { for (let k = 0; k < c.length; k++) { const on = Math.abs(c[k]) > 1e-3; if (on && currentFrame - this.on > 9600) this.port.postMessage((currentFrame + k) / sampleRate); if (on) this.on = currentFrame; } } return true; } });`;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))); const ear = new AudioWorkletNode(ctx, 'ear'); mixer.out.connect(ear);
  bus.files(['assets/a.wav']); while (bus.waits.length) await new Promise(r => setTimeout(r, 1)); const all: number[] = [], p = { is: 'sound' as const, next: 1, begun: true, volume: 1, pan: 0, speed: 1, loop: false, start: 0, fadeIn: 0, fadeOut: 0 };
  for (let i = 0; i < times; i++) { const heard = new Promise<number>((r, no) => { ear.port.onmessage = e => { clearTimeout(late); r(e.data as number); }; const late = setTimeout(() => { const a = ctx.createAnalyser(), d = new Float32Array(2048); mixer.out.connect(a); setTimeout(() => { a.getFloatTimeDomainData(d); no(new Error(`sound ${i} is not heard: ${JSON.stringify({ all, state: ctx.state, clock: ctx.currentTime - t, sounding: bus.sounding, playing: bus.playing, loud: Math.max(...d.map(Math.abs)) })}`)); }, 200); }, 2000); }), t = ctx.currentTime; bus.play(new Map([['0/a', { ...p, voices: [{ n: i, file: 'assets/a.wav', pos: 0, age: 0 }] }]])); all.push(((await heard) - t) * 1000); bus.play(new Map()); await new Promise(r => setTimeout(r, 350)); }
  const r = { all, base: ctx.baseLatency * 1000, out: ctx.outputLatency * 1000 }; await ctx.close(); return r;
}
/** What this page has asked the browser for: one stream for each time a device was opened. */
const streams: MediaStream[] = [], ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = async c => { const s = await ask(c); streams.push(s); return s; };
const needs: string[] = [];
/** The real pool with the made-up devices of Chromium. `cameras`, `mics`: what the nodes of two visits want. */
async function capture(o: { cameras?: [string, number, number][]; mics?: string[]; ms: number }) {
  streams.length = needs.length = 0; const c = createCapture(media(async n => { needs.push(`${+n.camera}${+n.microphone}`); return n; })), names = { cameras: named(await media(async n => n).list('camera')).map(d => d.name), mics: named(await media(async n => n).list('microphone')).map(d => d.name) }, levels: number[][] = [], until = async (ms: number, on: boolean) => { for (const end = performance.now() + ms; performance.now() < end;) { for (const who of [1, 2]) c.want(who, on ? (o.cameras ?? []).map(([name, width, height]) => ({ is: 'camera', on: true, name, width, height })) : [], on ? (o.mics ?? []).map(name => ({ is: 'mic', on: true, name, now: [0, 0, 0, 0] })) : []); const m = c.facts().mics[o.mics?.[0] ?? '']; if (m) levels.push([m.level, m.bass, m.middle, m.treble]); await new Promise(r => setTimeout(r, 16)); } };
  await until(o.ms, true); const facts = c.facts(), l = c.look(o.cameras?.[0]?.[0] ?? ''), pixels: number[][] = [], open = c.open;
  if (l.image) { const b = await createImageBitmap(l.image), e = new OffscreenCanvas(b.width, b.height), g = e.getContext('2d')!; g.drawImage(b, 0, 0); for (const x of [0.25, 0.75]) pixels.push([...g.getImageData(Math.floor(b.width * x), b.height >> 1, 1, 1).data]); }
  const n = l.n; await until(2200, false); c.leave(1); c.leave(2);
  return { names, facts, open, pixels, n, seconds: o.ms / 1000, streams: streams.length, levels: levels.slice(-30), after: { open: c.open, live: streams.flatMap(s => s.getTracks()).filter(t => t.readyState === 'live').length }, needs, settings: streams.map(s => s.getTracks()[0]!.getSettings()) };
}
/** All samples that go to the card, and the time of the first one by its clock. */
async function recorder(ctx: AudioContext, from: AudioNode) {
  const code = `registerProcessor('tape', class extends AudioWorkletProcessor { process([i]) { this.port.postMessage([currentFrame, i?.[0]?.slice() ?? null]); return true; } });`, all: [number, Float32Array | null][] = [];
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))); const tape = new AudioWorkletNode(ctx, 'tape'); from.connect(tape); tape.connect(ctx.destination); tape.port.onmessage = e => { const [f, d] = e.data as [number, Float32Array | null], was = all.at(-1); /* Now and then the browser says the same time twice, for two pieces that follow one another. */ all.push([was && f <= was[0] ? was[0] + 128 : f, d]); };
  return { /* Held, or the browser throws it away. */ tape, at: () => (all[0]?.[0] ?? 0) / ctx.sampleRate, done() { const first = all[0]![0], out = new Float32Array(all.at(-1)![0] + 128 - first); for (const [f, d] of all) if (d) out.set(d, f - first); return out; } };
}
const filmFrom = { back: (_: string, v: unknown) => (typeof v === 'object' && v !== null && 'b64' in v ? Uint8Array.from(atob(String(v.b64)), c => c.charCodeAt(0)) : v), async look(f: string) { return JSON.parse(await (await fetch(`film/${f.split('/').at(-1)}`)).text(), this.back) as FilmSoundIs | null; }, async part(f: string, a: number, z: number) { return JSON.parse(await (await fetch(`film/${f.split('/').at(-1)}?from=${a}&to=${z}`)).text(), this.back) as FilmSoundPart | null; } };
interface Reel { seconds: number; film?: string; /** Of the Timeline. */ set?: Record<string, Value>; in?: Record<string, Value>; tracks?: object; hz?: number; /** s, of the visit: what happens then. */ stands?: [number, number]; /** The clock of the visit goes on so many s. */ jumps?: [number, number]; ends?: number; leaves?: number; hush?: [number, number]; /** Its clock is so much faster than that of the card. */ fast?: number; early?: number; later?: number; blocked?: [number, number]; /** s: the sound card stands still, and for how long. */ card?: [number, number] }
/** The films of a Timeline in real time, as the app plays them: what comes out, and when it should have. */
async function film(o: Reel) {
  const ctx = new AudioContext({ latencyHint: 'interactive', sinkId: { type: 'none' } } as never), mixer = createMixer(ctx), tape = await recorder(ctx, mixer.out), films = createFilms(mixer, filmFrom), names = [...new Set([o.film ?? 'aac.mp4', ...(JSON.stringify(o.tracks ?? {}).match(/[\w-]+\.(mp4|mov)/g) ?? [])])]; if (o.early) films.early(o.early); if (o.later) mixer.first(1, 1, o.later);
  films.files(names.map(n => `assets/${n}`)); for (let i = 0; i < 300 && Object.keys(films.facts).length < names.length; i++) await new Promise(r => setTimeout(r, 10)); await new Promise(r => setTimeout(r, 200));
  const file = (n: string) => `assets/${n}`, tracks = o.tracks as { inputs: string[] } | undefined, project = (): Project => ({ format: 1, name: 'P', root: { nodes: { b: { use: 'block:b', at: [0, 0] } }, wires: [] }, blocks: { b: { format: 1, id: 'b', name: 'b', inputs: [], outputs: [], graph: { nodes: { t: { use: 'artlux/timeline@1', at: [0, 0], set: { Sound: true, Length: 60000, ...o.set, ...(tracks && { Tracks: JSON.stringify(tracks) }) }, in: Object.fromEntries(Object.entries({ ...(tracks ? Object.fromEntries(tracks.inputs.map(n => [n, file(n)])) : { 'Film 1': file(o.film ?? 'aac.mp4') }), ...o.in }).map(([k, value]) => [k, { value }])) } }, wires: [] } } }, pucks: {}, channels: {}, room: { format: 1, outputs: {} } }) as unknown as Project, piece = project();
  const visit = (on: boolean): Visit => ({ format: 1, now: 0, visit: 1, nextRun: 9, runs: { 0: { id: 0, part: 'root', node: null, parent: null, since: 0 }, ...(on && { 1: { id: 1, part: 'block:b', node: 'b', parent: 0, since: 0 } }) }, machines: {}, channels: {}, pucks: {} }) as never;
  let state = startFrame(), voices: ReadonlyMap<string, FilmVoice> = new Map(), shift = 0, map = -Infinity, hushed = 0; const clock: [number, number][] = [], begun = performance.now(), seen: { t: number; film: number; is: boolean }[] = [], levels: [number, number][] = [], problems = new Set<string>();
  for (;;) {
    const w = performance.now(), real = (w - begun) / 1000; if (real > o.seconds) break; map = Math.max(map, ctx.currentTime - w / 1000); clock.push([ctx.currentTime, ctx.currentTime - w / 1000]);
    if (o.blocked && real > o.blocked[0]) { const [, s] = o.blocked; delete o.blocked; for (const z = performance.now() + s * 1000; performance.now() < z;); continue; }
    if (o.card && real > o.card[0]) { const [, z] = o.card; delete o.card; void ctx.suspend(); setTimeout(() => void ctx.resume(), z * 1000); }
    if (o.stands && real > o.stands[0] && real < o.stands[0] + o.stands[1]) { await new Promise(r => setTimeout(r, 16)); shift = -(real - o.stands[0]); continue; }
    if (o.jumps && real > o.jumps[0]) { shift += o.jumps[1]; delete o.jumps; }
    if (o.hush && real > o.hush[hushed]!) { mixer.hush(hushed ? 1 : 0, 0.2); hushed++; }
    const t = (real * (o.fast ?? 1) + shift) * 1000, r = evaluateFrame(piece, registry, visit(o.ends === undefined || t < o.ends * 1000), state, { t, orders: [], pucks: [], touches: [], av: { sounds: films.facts } }); state = r.state; for (const p of r.problems) problems.add(p.text);
    voices = filmSoundsOf(visit(o.ends === undefined || t < o.ends * 1000), r.values, state.memory, t, voices); films.play(voices, o.leaves === undefined || real < o.leaves); const at = (x: { time?: number; layers?: { picture: object; opacity: number }[] } | null | undefined): { time?: number } | undefined => (x?.layers ? at(x.layers.findLast(l => l.opacity > 0)?.picture) : x ?? undefined), p = at(r.values['1/t']?.Picture as never); seen.push({ t: real, film: (p?.time ?? 0) / 1000, is: !!p }); levels.push([real, Number(r.values['1/t']?.Level ?? 0)]);
    await new Promise(q => setTimeout(q, 1000 / (o.hz ?? 60)));
  }
  await new Promise(r => setTimeout(r, 150)); const d = tape.done(), from = tape.at(), wait = PICTURE - ctx.outputLatency, visitOf = (i: number) => from + i / ctx.sampleRate - (map + begun / 1000) - wait, rate = ctx.sampleRate;
  // Each tone: the first sample after a silence of a tenth of a second.
  const tones: number[] = []; let last = -1e9; for (let i = 0; i < d.length; i++) if (Math.abs(d[i]!) > 0.08) { if (i - last > rate / 10) tones.push(visitOf(i)); last = i; }
  let jump = 0, where = 0; for (let i = 1; i < d.length; i++) { const j = Math.abs(d[i]! - d[i - 1]!); if (j > jump) { jump = j; where = visitOf(i); } }
  const peaks = Array.from({ length: Math.ceil(o.seconds * 20) }, (_, k) => { let m = 0; const a = Math.round((k / 20 + wait + map + begun / 1000 - from) * rate); for (let i = Math.max(0, a); i < Math.min(d.length, a + rate / 20); i++) m = Math.max(m, Math.abs(d[i]!)); return m; });
  // When the picture is at a full second, by the images that were computed.
  const flashes: number[] = []; for (let i = 1; i < seen.length; i++) { const a = seen[i - 1]!, b = seen[i]!; if (!b.is) continue; const f = Math.floor(b.film); if (f >= 1 && b.film - f < 0.05 && (Math.floor(a.film) !== f || a.film > b.film) && f < 3) flashes.push(b.t - (b.film - f)); }
  // Under load the sound card of the tests stands still now and then. How far it fell behind for good: the best of the last half second against the best of all.
  const end = clock.at(-1)![0], stood = map - Math.max(...clock.filter(x => x[0] > end - 0.5).map(x => x[1]));
  // The same tones by the clock as it was right after each of them.
  const near = tones.map(t => { const at = t + map + begun / 1000 + wait, l = clock.filter(x => x[0] >= at && x[0] < at + 0.15); return l.length ? t + map - Math.max(...l.map(x => x[1])) : t; });
  const r = { stood, near, tones, flashes, jump, where, peaks, last: visitOf(d.findLastIndex(x => Math.abs(x) > 1e-4)), first: visitOf(d.findIndex(x => Math.abs(x) > 1e-3)), levels, problems: [...problems], off: films.playing.map(p => p.off), blocks: films.blocks, jumps: films.jumps, facts: Object.fromEntries(Object.entries(films.facts).map(([k, f]) => [k, { ms: f.ms, wrong: f.wrong, none: f.none }])), out: ctx.outputLatency, voices: films.playing.length };
  films.stop(); await new Promise(q => setTimeout(q, 300)); await ctx.close(); return r;
}
interface Made { seconds: number; nodes: Record<string, GraphNode>; wires?: Project['root']['wires']; /** s, and what is then another value: `[from, node, pin, value]`. */ later?: [number, string, string, Value][]; /** s, node: Play. */ plays?: [number, string][]; hz?: number; ends?: number; leaves?: [number, number]; mute?: [number, number]; dark?: [number, number]; look?: [node: string, pin: string][] }
/** The sounds that are computed: the real graph, the real thread and the real mixer, into samples that nobody hears. */
async function made(o: Made) {
  const ctx = new OfflineAudioContext(2, Math.round(o.seconds * RATE), RATE), mixer = createMixer(ctx), makers = createMakers(mixer); await makers.ready; if (makers.wrong) throw new Error(makers.wrong);
  const nodes = structuredClone(o.nodes), later = [...o.later ?? []], visit = (on: boolean): Visit => ({ format: 1, now: 0, visit: 1, nextRun: 9, runs: { 0: { id: 0, part: 'root', node: null, parent: null, since: 0 }, ...(on && { 1: { id: 1, part: 'block:b', node: 'b', parent: 0, since: 0 } }) }, machines: {}, channels: {}, pucks: {} }) as never;
  let state = startFrame(), most = 0, muted = false, dark = false, plays = [...o.plays ?? []]; const step = 1 / (o.hz ?? 60), seen: Value[][] = [], go = Object.fromEntries([...new Set(plays.map(p => p[1]))].map(k => [`go-${k}`, { use: 'artlux/button@1', at: [0, 0] } as GraphNode]));
  const wires = [...o.wires ?? [], ...Object.keys(go).map(k => ({ from: [k, 'Pressed'] as [string, string], to: [k.slice(3), 'Play'] as [string, string] }))];
  for (let t = 0, k = 0; t < o.seconds - 0.01; t = ++k * step) void ctx.suspend(Math.ceil(t * RATE / 128) * 128 / RATE).then(() => {
    while (later[0] && later[0][0] <= t) { const [, id, name, value] = later.shift()!; nodes[id] = { ...nodes[id]!, in: { ...nodes[id]!.in, [name]: { value } } }; }
    const now = plays.filter(p => p[0] <= t); plays = plays.filter(p => p[0] > t);
    const project = { format: 1, name: 'P', root: { nodes: { b: { use: 'block:b', at: [0, 0] } }, wires: [] }, blocks: { b: { format: 1, id: 'b', name: 'b', inputs: [], outputs: [], graph: { nodes: { ...nodes, ...go }, wires } } }, pucks: {}, channels: {}, room: { format: 1, outputs: {} } } as Project;
    const r = evaluateFrame(project, registry, visit(o.ends === undefined || t < o.ends), state, { t: t * 1000, orders: now.map(p => ({ t: p[0] * 1000, kind: 'event', run: 1, node: p[1], pin: 'Play' })), pucks: [], touches: [] }); state = r.state; if (r.problems.length) throw new Error(JSON.stringify(r.problems));
    if (o.look) seen.push(o.look.map(([n, pin]) => r.values[`1/${n}`]?.[pin] ?? null));
    const off = o.mute && t >= o.mute[0] && t < o.mute[1] || false; if (off !== muted) { muted = off; mixer.volume(off ? 0 : 1); } const night = o.dark && t >= o.dark[0] && t < o.dark[1] || false; if (night !== dark) { dark = night; mixer.hush(night ? 0 : 1, 0.2); }
    makers.play(wantsOf(r.values, state.memory).made, !o.leaves || t < o.leaves[0] || t >= o.leaves[1]); most = Math.max(most, makers.sounding); void ctx.resume();
  }).catch(e => { problems.push(String(e)); void ctx.resume(); });
  const problems: string[] = [], begun = performance.now(), out = await ctx.startRendering(), ms = performance.now() - begun; if (problems.length) throw new Error(problems[0]);
  // 32-bit samples, both sides in turn, as text.
  const l = out.getChannelData(0), r = out.getChannelData(1), all = new Float32Array(l.length * 2); for (let i = 0; i < l.length; i++) { all[2 * i] = l[i]!; all[2 * i + 1] = r[i]!; } const bytes = new Uint8Array(all.buffer); let text = ''; for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { ms, most, seen, samples: btoa(text) };
}
Object.assign(window, { av: { play, kinds, long, delay, capture, film, made }, ready: Promise.resolve(true) });
