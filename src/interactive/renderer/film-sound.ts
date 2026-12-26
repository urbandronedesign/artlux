// The sound of the films, beside their pictures. The pictures are played by the preview, the output windows and the native engine, each for itself and all by the clock of the visit; the sound is played here, once, by the same clock (ix-graph/film-sound.ts says what one hears).
// A film is read in blocks of a second, decoded, and laid on the clock of the sound card a little ahead. So a long film costs no memory, a loop has no gap, and the two clocks are kept together in steps that nobody hears.
import { LEVEL_HZ } from '@artlux/ix-contracts';
import type { SoundFact } from '@artlux/ix-contracts';
import type { FilmVoice } from '@artlux/ix-graph';
import type { FilmSoundIs, FilmSoundPart } from '../preload/bridge.ts';
import { createLine, levelsOf } from './sound.ts';
import type { Mixer } from './sound.ts';

/** s. So long is a block, and so much more is decoded at both of its ends. */
export const BLOCK = 1, EDGE = 0.03;
/** s. How far ahead the sound card has its orders; one piece goes over into the next in this time; what begins and ends does it so. */
const AHEAD = 0.6, OVER = 0.01, UP = 0.004, DOWN = 0.012, AIR = 0.6;
/** s. Less is left alone; one block moves by so much at most; more than this is no drift but a jump, when it lasts for so many images. */
const NEAR = 0.002, /** The card has taken its next bit already: an order for that is too late, and clicks. */ SOON = 0.02, NUDGE = 0.002, FAR = 0.03, SURE = 3;
/** s. A picture is seen so long after its image was computed: it is drawn, sent and shown. Measured (tests/interactive/film-sound.cjs). */
export const PICTURE = 0.045;
/** Blocks of all films, of about 400 kB each. */
const MOST_BLOCKS = 72, MOST_VOICES = 16;
/** Ms without an image: the visit stands. */
const STILL = 250, /** The sound card did not move for so long: it stands. */ HUNG = 50;

// ── from bytes to samples ─
/** Uncompressed sound, each channel for itself. */
export function samplesOf(p: Extract<FilmSoundPart, { is: 'pcm' }>): Float32Array<ArrayBuffer>[] {
  const { bytes, float, big, plain, channels } = p.form, wide = bytes * channels, n = Math.floor(p.data.length / wide), v = new DataView(p.data.buffer, p.data.byteOffset, p.data.byteLength), small = !big;
  const one: (at: number) => number = float ? (bytes === 8 ? at => v.getFloat64(at, small) : at => v.getFloat32(at, small)) : bytes === 1 ? (plain ? at => (v.getUint8(at) - 128) / 128 : at => v.getInt8(at) / 128) : bytes === 2 ? at => v.getInt16(at, small) / 32768 : bytes === 3 ? (big ? at => (v.getInt16(at, false) * 256 + v.getUint8(at + 2)) / 8388608 : at => (v.getInt16(at + 1, true) * 256 + v.getUint8(at)) / 8388608) : at => v.getInt32(at, small) / 2147483648;
  return Array.from({ length: channels }, (_, c) => { const out = new Float32Array(n); for (let i = 0, at = c * bytes; i < n; i++, at += wide) { const x = one(at); out[i] = x > -8 && x < 8 ? x : 0; } return out; });
}
const HALF = 16, gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a), tables = new Map<string, Float32Array>();
/** The same sound for another rate. The browser would do it with straight lines between the samples, and one hears that. `at`: where the first sample to make stands among the old ones. */
export function resampled(from: Float32Array, rate: number, to: number, at: number, n: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(n), whole = Number.isInteger(rate) && Number.isInteger(to) ? to / gcd(rate, to) : 0, phases = whole && whole <= 1024 ? whole : 1024, cut = Math.min(1, to / rate) * 0.96, key = `${phases} ${cut}`;
  let t = tables.get(key);
  if (!t) {
    if (tables.size > 8) tables.clear(); tables.set(key, t = new Float32Array((phases + 1) * HALF * 2));
    for (let p = 0; p <= phases; p++) { let sum = 0; for (let k = 0; k < HALF * 2; k++) { const x = k - HALF + 1 - p / phases, w = Math.abs(x) < HALF ? 0.42 + 0.5 * Math.cos(Math.PI * x / HALF) + 0.08 * Math.cos(2 * Math.PI * x / HALF) : 0; sum += t[p * HALF * 2 + k] = (x === 0 ? cut : Math.sin(Math.PI * x * cut) / (Math.PI * x)) * w; } for (let k = 0; k < HALF * 2; k++) t[p * HALF * 2 + k]! /= sum; }
  }
  for (let i = 0; i < n; i++) { const x = at + i * rate / to, c = Math.floor(x), row = Math.round((x - c) * phases) * HALF * 2; let s = 0; for (let k = 0; k < HALF * 2; k++) { const v = from[c + k - HALF + 1]; if (v !== undefined) s += v * t[row + k]!; } out[i] = s; }
  return out;
}
interface Raw { /** s of the film, of the first sample. */ at: number; rate: number; data: Float32Array<ArrayBuffer>[] }
/** All packets of a stretch. What comes out says itself when it is. */
export async function unpacked(p: Extract<FilmSoundPart, { is: 'packets' }>, is: FilmSoundIs): Promise<Raw | null> {
  const got: { at: number; rate: number; data: Float32Array<ArrayBuffer>[] }[] = []; let bad: Error | null = null;
  const d = new AudioDecoder({ error: e => { bad = e; }, output: a => { got.push({ at: a.timestamp / 1e6, rate: a.sampleRate, data: Array.from({ length: a.numberOfChannels }, (_, c) => { const x = new Float32Array(a.numberOfFrames); a.copyTo(x, { planeIndex: c, format: 'f32-planar' }); return x; }) }); a.close(); } });
  try {
    d.configure({ codec: is.codec!, sampleRate: is.rate!, numberOfChannels: is.channels!, ...(is.setup && { description: is.setup as Uint8Array<ArrayBuffer> }) });
    let from = 0; for (let i = 0; i < p.sizes.length; i++) { d.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(p.at[i]! * 1e6), data: p.data.subarray(from, from += p.sizes[i]!) as Uint8Array<ArrayBuffer> })); }
    await d.flush();
  } catch (e) { bad ??= e as Error; } finally { if (d.state !== 'closed') d.close(); }
  if (!got.length) { if (bad) throw bad; return null; }
  const { at, rate } = got[0]!, channels = got[0]!.data.length, end = got.at(-1)!, n = Math.round((end.at - at) * rate) + end.data[0]!.length, data = Array.from({ length: channels }, () => new Float32Array(Math.min(n, rate * 20)));
  // One after the other: their times are rounded to millionths, and a gap of one sample clicks.
  let next = 0; for (const g of got) { const by = Math.round((g.at - at) * rate), to = Math.abs(by - next) < 3 ? next : by; for (let c = 0; c < channels; c++) { const x = g.data[c]; if (x && to >= 0 && to + x.length <= data[c]!.length) data[c]!.set(x, to); } next = to + g.data[0]!.length; }
  return { at, rate, data };
}
/** From `from` on, as long as `out`, for the rate of the sound card. Silence where the film has no sound. */
export function fitted(r: Raw, from: number, seconds: number, rate: number): Float32Array<ArrayBuffer>[] {
  const n = Math.round(seconds * rate), at = (from - r.at) * r.rate;
  if (r.rate !== rate) return r.data.map(d => resampled(d, r.rate, rate, at, n));
  const s = Math.round(at); return r.data.map(d => { const out = new Float32Array(n), a = Math.max(0, s), z = Math.min(d.length, s + n); if (z > a) out.set(d.subarray(a, z), a - s); return out; });
}

// ── what is read ─
export interface FilmSource { look(file: string): Promise<FilmSoundIs | null>; part(file: string, from: number, to: number): Promise<FilmSoundPart | null> }
interface Block { state: 'reading' | 'ready' | 'none'; buffer?: AudioBuffer; used: number }
interface Known { file: string; is: FilmSoundIs | null; fact: SoundFact | undefined; blocks: Map<number, Block>; gone: boolean; bad: number }
/** Before a stretch the decoder needs a moment to find its way: AAC the packet before, Opus 80 ms. */
const BEFORE = 0.085, AFTER = 0.03;

/** A stretch of a film that is on its way to the speakers. */
interface Piece { from: number; to: number; source: AudioBufferSourceNode; gain: GainNode; line: ReturnType<typeof createLine> }
/** From `from` on, the film has its 0 at `zero`: both by the clock of the sound card. */
interface Run { from: number; zero: number }
interface Sounding { v: FilmVoice; gain: GainNode; line: ReturnType<typeof createLine>; is: number; runs: Run[]; pieces: Piece[]; /** Until then it has its orders. */ until: number; off: number; far: number; leaves: boolean; end: ReturnType<typeof setTimeout> | undefined }

/** One visit: its films, and what one hears of them. */
export function createFilms(mixer: Mixer, from: FilmSource, o: { told?: () => void; /** For the tests. */ now?: () => number } = {}) {
  const { ctx } = mixer, now = o.now ?? (() => performance.now()), bus = ctx.createGain(), all = new Map<string, Known>(), live = new Map<string, Sounding>(), whole = createLine(bus.gain, 1, ctx.currentTime);
  bus.connect(mixer.into);
  let air = 1, stopped = false, facts: Record<string, SoundFact> = {}, wanted: readonly string[] = [], lead = 0, ticks = 0, jumps = 0, last = -Infinity;
  const say = () => { facts = Object.fromEntries([...all.values()].flatMap(k => (k.fact ? [[k.file.toLowerCase(), k.fact]] : []))); o.told?.(); };

  // The clock of the sound card moves in steps, and is read late now and then: the furthest it ever was, against ours, is right.
  let best = -Infinity, before = -Infinity, turned = 0, late = 0, lateAt = -Infinity, read = -1, since = 0, stood = false;
  const card = (t: number): number => {
    const is = ctx.currentTime, d = is - t / 1000;
    // It stood still (a busy PC, another output): what was before says nothing any more, nor does what one reads meanwhile.
    if (is === read) stood ||= t - since > HUNG; else { if (stood) { before = best = -Infinity; turned = t; } stood = false; read = is; since = t; }
    if (stood) return t / 1000 + Math.max(best, before);
    if (t - turned > 600) { before = best; best = -Infinity; turned = t; }
    if (d < Math.max(best, before) - 0.1) before = best = -Infinity;
    best = Math.max(best, d); return t / 1000 + Math.max(best, before);
  };
  const latency = (t: number): number => { if (t - lateAt > 500) { const l = (ctx as AudioContext).outputLatency || (ctx as AudioContext).baseLatency || 0; late = lateAt < 0 || Math.abs(l - late) > 0.02 ? l : late + (l - late) * 0.2; lateAt = t; } return late; };

  // ── blocks ─
  let queue: Promise<void> = Promise.resolve();
  const count = () => { let n = 0; for (const k of all.values()) n += k.blocks.size; return n; };
  function block(k: Known, i: number): Block {
    const had = k.blocks.get(i); if (had) { had.used = ++ticks; return had; }
    const b: Block = { state: 'reading', used: ++ticks }; k.blocks.set(i, b);
    if (count() > MOST_BLOCKS) { let old: { k: Known; i: number; used: number } | null = null; for (const x of all.values()) for (const [n, y] of x.blocks) if (y.state !== 'reading' && (!old || y.used < old.used)) old = { k: x, i: n, used: y.used }; if (old) old.k.blocks.delete(old.i); }
    // One after the other, for the pictures come from the same disk; what is needed first was asked first.
    queue = queue.then(async () => {
      if (stopped || k.gone || k.blocks.get(i) !== b) return;
      const start = i * BLOCK - EDGE, long = BLOCK + EDGE * 2;
      try {
        const p = await from.part(k.file, start - BEFORE, start + long + AFTER), r = !p ? null : p.is === 'pcm' ? { at: p.at, rate: k.is!.rate!, data: samplesOf(p) } : await unpacked(p, k.is!);
        if (stopped || k.gone) return;
        if (!r || !r.data[0]?.length) { b.state = 'none'; return; }
        const data = fitted(r, start, long, ctx.sampleRate), x = b.buffer = ctx.createBuffer(data.length, data[0]!.length, ctx.sampleRate); data.forEach((d, c) => x.copyToChannel(d, c)); b.state = 'ready'; k.bad = 0;
        const level = k.fact?.level as Float32Array | undefined; if (level) { const l = levelsOf({ length: Math.round(BLOCK * ctx.sampleRate), sampleRate: ctx.sampleRate, numberOfChannels: data.length, getChannelData: c => data[c]!.subarray(Math.round(EDGE * ctx.sampleRate), Math.round((EDGE + BLOCK) * ctx.sampleRate)) } as AudioBuffer), at = Math.round(i * BLOCK * LEVEL_HZ); for (let n = 0; n < l.length && at + n < level.length; n++) level[at + n] = l[n]!; }
      } catch (e) {
        // One bad place in a film is a moment of silence. All of it bad is said.
        b.state = 'none'; if (++k.bad >= 3 && k.fact && !k.fact.wrong) { k.fact = { ms: k.fact.ms, wrong: 'Its sound cannot be played. Save the film with AAC or with uncompressed sound.' }; say(); } if (k.bad === 1) console.error('[film sound]', k.file, e);
      }
    });
    return b;
  }
  function learn(file: string): Known {
    const k: Known = { file, is: null, fact: undefined, blocks: new Map(), gone: false, bad: 0 }; all.set(file, k);
    void from.look(file).then(is => { if (k.gone || stopped) return; k.is = is && !is.wrong ? is : null; k.fact = !is ? { ms: 0, none: true } : is.wrong ? { ms: is.ms, wrong: is.wrong } : { ms: is.ms, level: new Float32Array(Math.ceil(is.ms / 1000 * LEVEL_HZ) + 1) }; if (k.is) block(k, 0); say(); }, () => { /* The film is not there: its node says so. */ });
    return k;
  }

  // ── pieces ─
  const drop = (p: Piece) => { p.source.disconnect(); p.gain.disconnect(); };
  /** Everything that comes after `t` is taken back, softly. */
  const cut = (s: Sounding, t: number, soft = OVER) => {
    const at = Math.max(t, ctx.currentTime + SOON / 2);
    s.pieces = s.pieces.filter(p => { if (p.from >= at) { p.source.onended = null; try { p.source.stop(); } catch { /* It never began. */ } drop(p); return false; } if (p.to > at) { p.line.go(at, [at + soft, 0]); p.source.stop(at + soft); p.to = at + soft; } return true; });
    s.until = Math.min(s.until, at);
  };
  const lay = (s: Sounding, b: AudioBuffer, i: number, zero: number, at: number, to: number, rise: number) => {
    // It fades out over what the next one fades in, so there is a little more of it than it needs.
    // Also before `at`: a piece that begins between two samples would sound for one of them as loud as can be.
    const source = ctx.createBufferSource(), gain = new GainNode(ctx, { gain: 0 }), p: Piece = { from: at, to: to + OVER, source, gain, line: createLine(gain.gain, 0, at) };
    p.line.go(at, [at + rise, 1], [Math.max(at + rise, to), 1], [Math.max(at + rise, to) + OVER, 0]);
    source.buffer = b; source.connect(gain).connect(s.gain); source.onended = () => { drop(p); s.pieces = s.pieces.filter(x => x !== p); }; source.start(at, Math.max(0, at - zero - (i * BLOCK - EDGE)), to + OVER - at); s.pieces.push(p); s.until = to;
  };
  function fill(s: Sounding, k: Known, t: number): void {
    while (s.until < t + AHEAD) {
      const fresh = s.until < t + SOON / 2, at = fresh ? t + SOON : s.until, n = Math.max(0, s.runs.findLastIndex(r => r.from <= at + 1e-4)), r = s.runs[n]!, stop = s.runs[n + 1]?.from ?? Infinity;
      // It stands before the first: what comes begins there.
      if (r.from > at + 1e-4) { if (r.from > t + AHEAD) return; s.until = r.from; continue; }
      const film = at - r.zero, i = Math.floor((film + 1e-4) / BLOCK); if (film < -1e-3) { s.until = Math.min(stop, r.zero); continue; }
      const b = block(k, i), end = Math.min(stop, r.zero + (i + 1) * BLOCK);
      if (b.state === 'reading') return;
      if (!b.buffer || end - at < 1e-3) { s.until = Math.max(end, at + 1e-3); continue; }
      // Drift is taken out where one piece goes over into the next.
      if (!fresh && n === s.runs.length - 1 && Math.abs(s.off) > NEAR) { const d = Math.sign(s.off) * Math.min(NUDGE, Math.abs(s.off)); r.zero += d; s.off -= d; }
      lay(s, b.buffer, i, r.zero, at, Math.max(at + OVER, Math.min(stop, r.zero + (i + 1) * BLOCK)), fresh ? UP : OVER);
    }
    const r = s.runs.at(-1)!; block(k, Math.max(0, Math.floor((s.until - r.zero) / BLOCK)));
  }
  const away = (id: string, s: Sounding, seconds: number) => {
    if (s.leaves) return; s.leaves = true; const t = ctx.currentTime, d = Math.max(DOWN, seconds); s.line.go(t, [t + d, 0]); s.is = 0;
    s.end = setTimeout(() => { cut(s, 0, 0.002); live.delete(id); setTimeout(() => { for (const p of s.pieces) drop(p); s.gain.disconnect(); mixer.give(); }, 60); }, d * 1000 + 30);
  };
  /** What a film needs that is not heard now, but may be at once. */
  const near = (k: Known, ms: number) => { block(k, Math.max(0, Math.floor(ms / 1000 / BLOCK))); };

  // The clocks are compared all the time, so that the first film begins in its place.
  const watch = setInterval(() => { const w = now(); card(w); latency(w); if (live.size && now() - last > STILL) for (const [id, s] of live) if (s.v.ends === undefined) away(id, s, DOWN); }, STILL / 2);
  return {
    /** The films of the project whose sound may be heard. */
    files(list: readonly string[]) { wanted = [...new Set(list)]; let some = false; for (const f of wanted) if (!all.has(f)) learn(f); for (const [f, k] of all) if (!wanted.includes(f) && ![...live.values()].some(s => s.v.file === f)) { k.gone = true; all.delete(f); some = true; } if (some) say(); },
    changed(list: readonly string[]) { for (const [f, k] of [...all]) if (list.some(c => f === c || f.startsWith(`${c}/`))) { k.gone = true; all.delete(f); for (const [id, s] of live) if (s.v.file === f) away(id, s, DOWN); if (wanted.includes(f)) learn(f); } },
    get facts(): Readonly<Record<string, SoundFact>> { return facts; },
    /** s. Films come so much earlier than they would (*Outputs > Sound*). */
    early(s: number) { lead = s; },
    /** With each image, right after it was computed. */
    play(voices: ReadonlyMap<string, FilmVoice>, onAir: boolean) {
      if (stopped) return;
      const w = now(), c = card(w), t = ctx.currentTime; last = w;
      if (Number(onAir) !== air) { air = Number(onAir); whole.go(t, [t + (air ? DOWN : AIR), air]); }
      /** Where on the clock of the sound card the image stands that was computed just now. */
      const seen = c + PICTURE - latency(w) - lead;
      for (const [id, v] of voices) {
        let s = live.get(id); const k = all.get(v.file) ?? learn(v.file);
        if (s?.leaves && v.playing && v.ends === undefined) { clearTimeout(s.end); cut(s, 0, 0.004); const old = s; setTimeout(() => { for (const p of old.pieces) drop(p); old.gain.disconnect(); mixer.give(); }, 60); live.delete(id); s = undefined; }
        if (v.ends !== undefined) { if (s) { away(id, s, v.ends / 1000); s.v = v; } continue; }
        if (!k.is) continue;
        if (!v.playing && !v.next) { near(k, v.time); if (s) away(id, s, DOWN); continue; }
        const zero = seen - v.time / 1000;
        if (!s) {
          if (live.size >= MOST_VOICES || !mixer.take()) continue;
          const gain = new GainNode(ctx, { gain: 0 }); gain.connect(bus); s = { v, gain, line: createLine(gain.gain, 0, t), is: 0, runs: v.playing ? [{ from: 0, zero }] : [], pieces: [], until: 0, off: 0, far: 0, leaves: false, end: undefined }; live.set(id, s);
        }
        if (v.playing) {
          // Right at a jump one cannot know if the image was before it or after it: the nearer one is meant.
          while (s.runs.length > 1 && s.runs[1]!.from <= seen - 0.1) s.runs.shift();
          const offs = s.runs.map(r => zero - r.zero), n = offs.reduce((m, x, i) => (Math.abs(x) < Math.abs(offs[m]!) ? i : m), 0), off = offs[n] ?? Infinity;
          if (Math.abs(off) > FAR) { if (!s.runs.length || Math.abs(off) > 0.1 || ++s.far >= SURE) { jumps++; cut(s, t + SOON); s.runs = [{ from: 0, zero }]; s.off = s.far = 0; } }
          else { s.far = 0; if (n === s.runs.length - 1) s.off += (off - s.off) * 0.05; if (n > 0) s.runs.splice(0, n); }
        }
        const r = s.runs[0], nx = v.next;
        if (nx) {
          const at = r && v.playing ? r.zero + (v.time + nx.in) / 1000 : seen + nx.in / 1000, z = at - nx.to / 1000, had = v.playing ? s.runs[1] : s.runs[0];
          if (!had || Math.abs(had.from - at) > (v.playing ? NEAR : FAR) || Math.abs(had.zero - z) > (v.playing ? NEAR : FAR)) { if (s.until > at || (had && had.from < s.until)) cut(s, Math.min(at, had?.from ?? at)); s.runs = v.playing && r ? [r, { from: at, zero: z }] : [{ from: at, zero: z }]; }
          near(k, nx.to);
        } else if (v.playing && s.runs.length > 1 && s.runs[1]!.from > seen + 0.03) { const f = s.runs[1]!.from; s.runs.length = 1; if (s.until > f) cut(s, f); }
        const g = Math.min(1, Math.max(0, v.gain)); if (g !== s.is) { s.line.go(t, [t + (s.v.playing ? 0.017 : UP), g]); s.is = g; }
        s.v = v; fill(s, k, t);
      }
      for (const [id, s] of [...live]) if (!voices.has(id)) away(id, s, DOWN);
    },
    /** What sounds now, for the tests: where it is, by the clock of the sound card. */
    get playing() { const t = ctx.currentTime; return [...live.values()].filter(s => !s.leaves && s.pieces.length).map(s => { const r = s.runs.findLast(x => x.from <= t) ?? s.runs[0]; return { file: s.v.file, at: r ? t - r.zero : 0, gain: s.is, off: s.off, pieces: s.pieces.length }; }); },
    get blocks() { return count(); }, /** How often it had to find its place anew. */ get jumps() { return jumps; },
    stop(seconds = 0.2) { if (stopped) return; clearInterval(watch); for (const [id, s] of live) away(id, s, seconds); stopped = true; for (const k of all.values()) k.gone = true; all.clear(); facts = {}; setTimeout(() => bus.disconnect(), seconds * 1000 + 200); },
  };
}
export type Films = ReturnType<typeof createFilms>;
