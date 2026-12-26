// The mixer: plays exactly the voices that the graph has (ix-graph/av.ts), through one AudioContext. It decides nothing; it only sees to it that nothing clicks.
// It runs in the window of the app, where the one visit runs. So a sound comes once, however many windows show the piece; and that window is never slowed down and runs no code of a project.
import { LEVEL_HZ } from '@artlux/ix-contracts';
import type { Playing, SoundFact, Voice } from '@artlux/ix-contracts';
import { fadeOf } from '@artlux/ix-graph';

/** s. */
const UP = 0.004, DOWN = 0.02, SOFT = 0.02, AIR = 0.6, /** One frame of the visit and what the sound card adds: less is no fault. */ LATE = 0.05, LOST = 0.35, NUDGE = 0.003;
/** Longer ones are not kept in memory: they are read while they play, and begin a little later. */
export const LONG_S = 180, MOST_BYTES = 512 << 20, MOST_VOICES = 32;
/** What is told about one that cannot be read. */
const BROKEN = 'cannot be played: save it again as WAV or MP3', GONE = 'is not in the project';

export interface Source { /** Null: there is no such file. */ url(file: string): string | null; /** What the disk says of it, before it is decoded. */ facts(file: string): { ms: number; wrong?: string } | undefined }
interface Loaded { file: string; state: 'reading' | 'ready' | 'broken'; buffer?: AudioBuffer; /** By where the loop begins: a copy whose seam does not click. */ loops: Map<number, AudioBuffer>; end?: AudioBuffer; long: boolean; bytes: number; used: number; fact: SoundFact }
interface Sounding { v: Voice; file: string; gain: GainNode; line: ReturnType<typeof createLine>; level: GainNode; pan: StereoPannerNode; source?: AudioBufferSourceNode; element?: HTMLAudioElement; meter?: AnalyserNode; /** Where it is by the clock of the sound card, in s of the file. */ at: number; since: number; rate: number; off: boolean; fadeOut: number; loop: boolean; /** Of the last image. */ gone: boolean; bound: () => void }
const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** 0 dB is 1, -60 dB is 0: as the ear counts, so that a quiet voice moves a light too. */
export const loud = (rms: number): number => (rms > 1e-6 ? Math.min(1, Math.max(0, 1 + 20 * Math.log10(rms * Math.SQRT2) / 60)) : 0);
export function levelsOf(b: Pick<AudioBuffer, 'length' | 'sampleRate' | 'numberOfChannels' | 'getChannelData'>): Float32Array {
  const step = b.sampleRate / LEVEL_HZ, out = new Float32Array(Math.max(1, Math.ceil(b.length / step)));
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < out.length; i++) { const from = Math.floor(i * step), to = Math.min(d.length, Math.floor((i + 1) * step)); let s = 0; for (let k = from; k < to; k++) s += d[k]! * d[k]!; out[i] = Math.max(out[i]!, loud(Math.sqrt(s / Math.max(1, to - from)))); } }
  return out;
}
/** The same sound, whose last 5 ms lead to `to`: the first sample of the loop, or silence. Null: it does so by itself. */
function led(ctx: BaseAudioContext, b: AudioBuffer, to: number | null): AudioBuffer | null {
  const first = to === null ? 0 : Math.min(b.length - 1, Math.round(to * b.sampleRate)), n = Math.min(b.length - 1, Math.round(b.sampleRate * 0.005));
  let jump = 0;
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c), step = Math.abs((d.at(-1) ?? 0) - (d.at(-2) ?? 0)); jump = Math.max(jump, Math.abs((d.at(-1) ?? 0) - (to === null ? 0 : d[first]!)) - 2 * step); }
  if (jump < 0.01) return null;
  const out = ctx.createBuffer(b.numberOfChannels, b.length, b.sampleRate);
  for (let c = 0; c < b.numberOfChannels; c++) { const d = new Float32Array(b.getChannelData(c)), x = to === null ? 0 : d[first]!; for (let i = 0; i < n; i++) { const w = (i + 1) / n, k = d.length - n + i; d[k] = d[k]! * (1 - w) + x * w; } out.copyToChannel(d, c); }
  return out;
}

/** A volume that goes in straight lines. We know them ourselves: a browser cannot say what a value is at a moment, and one that is guessed clicks. */
export function createLine(param: AudioParam, from: number, t: number) {
  let points: [t: number, v: number][] = [[t, from]];
  param.setValueAtTime(from, t);
  const at = (x: number): number => { const i = points.findLastIndex(p => p[0] <= x), a = points[Math.max(0, i)]!, b = points[i + 1]; return b && i >= 0 ? a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]) : a[1]; };
  return { /** From what it is at `t`, through these. */ go(t: number, ...to: [t: number, v: number][]) { const v = at(t); param.cancelScheduledValues(t); param.setValueAtTime(v, t); points = [[t, v]]; for (const [x, y] of to) if (x > points.at(-1)![0]) { points.push([x, y]); param.linearRampToValueAtTime(y, x); } } };
}

/** What all visits share: one way out, with one volume. */
export function createMixer(ctx: BaseAudioContext) {
  const master = ctx.createGain(), limit = ctx.createWaveShaper(), curve = new Float32Array(4097);
  // Many sounds at once may be more than there is: it is rounded off, without a compressor, which would come 6 ms late. Up to half of full it changes nothing.
  for (let i = 0; i < curve.length; i++) { const x = (i / 2048 - 1) * 4, a = Math.abs(x); curve[i] = Math.sign(x) * (a <= 0.7 ? a : 0.7 + 0.3 * Math.tanh((a - 0.7) / 0.3)); }
  const before = ctx.createGain(); before.gain.value = 0.25; limit.curve = curve;
  // Blackout is not Mute, and not the volume: each keeps its own.
  const hush = ctx.createGain(), later = ctx.createDelay(1), dark = createLine(hush.gain, 1, ctx.currentTime);
  before.connect(limit); limit.connect(hush); hush.connect(master); master.connect(later); later.connect(ctx.destination);
  let voices = 0;
  return {
    ctx, into: before as AudioNode, out: later as AudioNode,
    volume(v: number) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(Math.min(1, Math.max(0, v)), ctx.currentTime, SOFT / 2); },
    /** Before anything sounds: no way there from full. */
    first(v: number, h = 1, wait = 0) { const t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(Math.min(1, Math.max(0, v)), t); dark.go(t, [t + 0.001, h]); later.delayTime.value = wait; },
    /** The sounds go on, and nobody hears them: when the light comes back, so do they, as if nothing had been. */
    hush(to: number, s: number) { const t = ctx.currentTime; dark.go(t, [t + Math.max(DOWN, s), to]); },
    /** Everything comes so much later. */
    delay(s: number) { later.delayTime.setTargetAtTime(Math.min(1, Math.max(0, s)), ctx.currentTime, 0.05); },
    get voices() { return voices; }, take: () => (voices < MOST_VOICES ? (voices++, true) : false), give() { voices--; },
  };
}
export type Mixer = ReturnType<typeof createMixer>;

/** One visit in the mixer: its sounds, read before they are needed, and its voices. */
export function createBus(mixer: Mixer, from: Source, o: { read?: (url: string) => Promise<ArrayBuffer>; /** For the tests: how a long one is opened. */ element?: (url: string) => HTMLAudioElement; long?: number; most?: number; /** What is known has changed. */ told?: () => void } = {}) {
  const { ctx } = mixer, bus = ctx.createGain(), all = new Map<string, Loaded>(), live = new Map<string, Sounding>(), ending = new Set<Sounding>(), /** Played to their end, while the visit still counts its last moment. */ over = new Map<string, number>(), longest = o.long ?? LONG_S;
  bus.connect(mixer.into);
  const whole = createLine(bus.gain, 1, ctx.currentTime);
  const read = o.read ?? (async url => { const r = await fetch(url); if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); });
  let facts: Record<string, SoundFact> = {}, air = 1, wanted: readonly string[] = [], stopped = false;
  const bytes = () => [...all.values()].reduce((n, x) => n + x.bytes, 0), say = () => { facts = Object.fromEntries([...all.values()].map(x => [x.file.toLowerCase(), x.fact])); o.told?.(); };
  /** One after the other: the piece plays from the same disk, and while it decodes the memory is needed twice. */
  let line: Promise<void> = Promise.resolve();
  function load(file: string): Loaded {
    const url = from.url(file), known = from.facts(file), x: Loaded = { file, state: 'reading', loops: new Map(), long: false, bytes: 0, used: 0, fact: { ms: known?.ms ?? 0, ...(known?.wrong && { wrong: known.wrong }) } };
    all.set(file, x);
    const bad = (why: string) => { if (all.get(file) !== x) return; x.state = 'broken'; x.fact = { ms: 0, wrong: why }; say(); };
    if (url === null || known?.wrong) { x.state = 'broken'; x.fact = { ms: 0, wrong: url === null ? GONE : `cannot be played. ${known!.wrong}` }; return x; }
    const stream = (ms: number) => { x.long = true; x.state = 'ready'; x.fact = { ms, level: new Float32Array(Math.ceil(ms / 1000 * LEVEL_HZ) + 1) }; say(); };
    if ((known?.ms ?? 0) > longest * 1000) { queueMicrotask(() => { if (all.get(file) === x) stream(known!.ms); }); return x; }
    line = line.then(async () => {
      if (all.get(file) !== x || stopped) return;
      let raw: ArrayBuffer;
      try { raw = await read(url); } catch { bad(GONE); return; }
      try {
        const b = await ctx.decodeAudioData(raw), size = b.length * b.numberOfChannels * 4;
        if (all.get(file) !== x || stopped) return;
        if (bytes() + size > (o.most ?? MOST_BYTES)) { stream(b.duration * 1000); return; }
        x.buffer = b; x.bytes = size; x.state = 'ready'; x.fact = { ms: b.duration * 1000, level: levelsOf(b) }; const e = led(ctx, b, null); if (e) { x.end = e; x.bytes += size; } say();
      } catch { bad(BROKEN); }
    });
    return x;
  }
  const bufferOf = (x: Loaded, loop: boolean, start: number): AudioBuffer => {
    if (!loop) return x.end ?? x.buffer!;
    let b = x.loops.get(start); if (!b) { if (x.loops.size > 3) x.loops.clear(); x.loops.set(start, b = led(ctx, x.buffer!, start) ?? x.buffer!); } return b;
  };
  const drop = (s: Sounding) => { ending.delete(s); s.off = true; s.source?.disconnect(); s.meter?.disconnect(); s.bound(); if (s.element) { s.element.pause(); s.element.removeAttribute('src'); s.element.load(); } s.gain.disconnect(); s.level.disconnect(); s.pan.disconnect(); mixer.give(); };
  /** Down to nothing in this time from where it is now, and then away. */
  const away = (key: string, s: Sounding, seconds: number) => {
    live.delete(key); ending.add(s); const t = ctx.currentTime, d = Math.max(DOWN, seconds);
    s.line.go(t, [t + d, 0]);
    if (s.source) { try { s.source.stop(t + d + 0.01); } catch { /* It is over already. */ } } else setTimeout(() => { if (!s.off) drop(s); }, (d + 0.05) * 1000);
  };
  function begin(key: string, v: Voice, p: Playing, x: Loaded): void {
    if (!mixer.take()) return;
    const t = ctx.currentTime, gain = ctx.createGain(), level = ctx.createGain(), pan = ctx.createStereoPanner(), young = v.age < 150 && v.gone === undefined, begins = p.start / 1000, at = young ? (p.loop && begins * 1000 >= x.fact.ms ? 0 : begins) : v.pos / 1000;
    const s: Sounding = { v, file: v.file, gain, line: createLine(gain.gain, 0, t), level, pan, at, since: t, rate: p.speed, off: false, fadeOut: p.fadeOut / 1000, loop: p.loop, gone: v.gone !== undefined, bound: () => {} };
    gain.connect(level); level.connect(pan); pan.connect(bus); level.gain.value = p.volume; pan.pan.value = p.pan;
    const now = young ? 0 : fadeOf(v, p);
    if (v.gone !== undefined) s.line.go(t, [t + UP, now], [t + Math.max(DOWN, (p.fadeOut - v.gone) / 1000), 0]); else s.line.go(t, ...(now > 0 ? [[t + UP, now] as [number, number]] : []), ...(now < 1 ? [[t + Math.max(UP, (p.fadeIn - (young ? 0 : v.age)) / 1000), 1] as [number, number]] : []));
    if (x.buffer) {
      const q = s.source = ctx.createBufferSource(); q.buffer = bufferOf(x, p.loop, begins); q.playbackRate.value = p.speed; q.loop = p.loop; q.loopStart = begins; q.loopEnd = q.buffer.duration;
      q.connect(gain); q.onended = () => { if (live.get(key) === s) { live.delete(key); over.set(key, s.v.age); } if (!s.off) drop(s); }; q.start(t, Math.min(at, q.buffer.duration));
    } else {
      const url = from.url(v.file), e = s.element = o.element?.(url!) ?? new Audio(); e.crossOrigin = 'anonymous'; e.preservesPitch = false; if (!o.element) e.src = url!;
      const node = (ctx as AudioContext).createMediaElementSource(e), m = s.meter = ctx.createAnalyser(); m.fftSize = 1024; node.connect(gain); node.connect(m); s.bound = () => node.disconnect();
      e.playbackRate = p.speed; e.loop = p.loop && begins === 0; if (at > 0.05) e.currentTime = at; void e.play().catch(() => { /* It has gone again, or it was ended before it began. */ });
      e.onended = () => { if (live.get(key) === s && !s.loop) { live.delete(key); over.set(key, s.v.age); if (!s.off) drop(s); } };
    }
    live.set(key, s);
  }
  const wave = new Float32Array(1024);
  /** Keeps a voice beside the visit: both have their own clock, and they drift apart. A little is caught up by a speed that nobody hears; more was a stop of the window, and then it jumps, softly. */
  function follow(key: string, s: Sounding, v: Voice, p: Playing, x: Loaded): void {
    const t = ctx.currentTime, span = x.fact.ms / 1000 - (p.start < x.fact.ms ? p.start / 1000 : 0), want = v.pos / 1000;
    s.at = s.element ? s.element.currentTime : s.at + (t - s.since) * s.rate; s.since = t;
    if (p.loop && !s.element && s.at >= x.fact.ms / 1000) s.at = p.start / 1000 + mod(s.at - p.start / 1000, span);
    let off = want - s.at; if (p.loop && span > 0) off = mod(off + span / 2, span) - span / 2;
    if (Math.abs(off) > LOST * Math.max(1, p.speed) + (s.element ? 0.4 : 0) && v.age > 700) { away(key, s, DOWN); begin(key, { ...v, age: Math.max(v.age, 200) }, p, x); return; }
    const rate = p.speed * (Math.abs(off) > LATE * p.speed ? 1 + Math.sign(off) * NUDGE : 1);
    if (rate !== s.rate) { s.rate = rate; if (s.source) s.source.playbackRate.setValueAtTime(rate, t); else if (s.element && Math.abs(s.element.playbackRate - rate) > 0.01) s.element.playbackRate = rate; }
    if (s.source && s.loop !== p.loop) s.source.loop = p.loop; s.loop = p.loop;
    if (s.source && p.loop && s.source.loopStart !== p.start / 1000 && p.start < x.fact.ms) s.source.loopStart = p.start / 1000;
    if (s.meter && x.fact.level) { s.meter.getFloatTimeDomainData(wave); let q = 0; for (const a of wave) q += a * a; const l = loud(Math.sqrt(q / wave.length)), i = Math.floor(want * LEVEL_HZ), all = x.fact.level as Float32Array; for (let k = 0; k < 8 && i + k < all.length; k++) all[i + k] = l; }
  }
  return {
    /** All that the project may play: read now, so that a touch sounds at once. What it does not name any more is forgotten. */
    files(list: readonly string[]) { wanted = [...new Set(list)]; let fresh = false; for (const f of wanted) if (!all.has(f)) { load(f); fresh = true; } for (const [f] of all) if (!wanted.includes(f) && ![...live.values()].some(s => s.file === f)) { all.delete(f); fresh = true; } if (fresh) say(); },
    /** Another version is on the disk, or it has come at last. */
    changed(list: readonly string[]) { let some = false; for (const f of [...all.keys()]) if (list.some(c => f === c || f.startsWith(`${c}/`))) { all.delete(f); some = true; } if (some) for (const f of wanted) if (!all.has(f)) load(f); if (some) say(); },
    /** By file in small letters. The same object until something changes. */
    get facts(): Readonly<Record<string, SoundFact>> { return facts; },
    /** Not read yet. */
    get waits(): string[] { return [...all.values()].filter(x => x.state === 'reading').map(x => x.file); },
    /** With each image. `at`: whose pictures are in the room; the one that leaves it falls silent. */
    play(now: ReadonlyMap<string, Playing>, onAir = true) {
      if (stopped) return;
      if (Number(onAir) !== air) { air = Number(onAir); const t = ctx.currentTime; whole.go(t, [t + (air ? DOWN : AIR), air]); }
      const there = new Set<string>();
      for (const [node, p] of now) for (const v of p.voices) {
        const key = `${node} ${v.n}`, x = all.get(v.file) ?? load(v.file); let s = live.get(key); there.add(key);
        if (x.state !== 'ready') continue;
        // Younger than it was: the visit has begun again, or is replayed, and counts its voices from the beginning.
        if (s && v.age < s.v.age) { away(key, s, s.fadeOut); s = undefined; }
        if ((over.get(key) ?? 0) > v.age) over.delete(key);
        if (!s) { if (v.gone === undefined && !over.has(key) && (p.loop || v.pos < x.fact.ms)) begin(key, v, p, x); continue; }
        s.fadeOut = p.fadeOut / 1000;
        const t = ctx.currentTime; if (s.level.gain.value !== p.volume) s.level.gain.setTargetAtTime(p.volume, t, SOFT / 2); if (s.pan.pan.value !== p.pan) s.pan.pan.setTargetAtTime(p.pan, t, SOFT / 2);
        if (v.gone !== undefined && !s.gone) { s.gone = true; s.line.go(t, [t + Math.max(DOWN, (p.fadeOut - v.gone) / 1000), 0]); }
        s.v = v; follow(key, s, v, p, x);
      }
      for (const k of over.keys()) if (!there.has(k)) over.delete(k);
      for (const [key, s] of [...live]) {
        if (there.has(key)) continue;
        const node = key.slice(0, key.lastIndexOf(' ')), x = all.get(s.file), left = x && !s.loop ? (x.fact.ms / 1000 - s.at) / s.rate : Infinity;
        // At its end it is a moment behind the visit: it may ring out. Of a block that has ended nobody counts the fade any more: it is done here.
        if (now.has(node)) { if (left < 0.3 && !s.gone) { live.delete(key); ending.add(s); } else away(key, s, DOWN); } else away(key, s, s.gone ? DOWN : s.fadeOut);
      }
    },
    /** For the tests and the numbers. */
    get sounding() { return live.size + ending.size; }, get playing() { return [...live.values()].map(s => ({ file: s.file, at: s.at + (ctx.currentTime - s.since) * s.rate, rate: s.rate })); }, get bytes() { return bytes(); },
    /** Another project, or the end: what sounds fades out, and then all of it goes. */
    stop(seconds = 0.2) { if (stopped) return; for (const [k, s] of [...live]) away(k, s, seconds); stopped = true; all.clear(); facts = {}; setTimeout(() => { for (const s of [...ending]) if (!s.off) drop(s); bus.disconnect(); }, seconds * 1000 + 200); },
  };
}
export type Bus = ReturnType<typeof createBus>;
