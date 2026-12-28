// The sound in a film, and only that: where its parts stand in the file, and the bytes of a stretch of it. The window decodes and plays them (renderer/film-sound.ts).
// A browser plays the sound of a film as well, but it reads and decodes the pictures with it, which the outputs do already: 40 MB a second of a HAP film for a sound of 0.2.
// So a film can be 100 GB: its plan is read once, then a few hundred kB for each second, and no file stays open.
import { open, stat } from 'node:fs/promises';
import type { FileHandle } from 'node:fs/promises';
import type { FilmSoundInfo } from '@artlux/ix-contracts';
import type { FilmSoundIs, FilmSoundPart } from '../preload/bridge.ts';
import { boxes } from './facts.ts';

/** The plan of the longest film we ever saw is 20 MB. */
const MOST_PLAN = 128 << 20, /** Two days of AAC. When all are of one size the plan says only how many: a small file could ask for all the memory of the PC. */ MOST_PACKETS = 8 << 20, MOST_KEPT = 24, /** One stretch, in s. */ MOST_S = 10, MOST_BYTES = 64 << 20, /** Parts so close to one another are read in one. */ NEAR = 64 << 10, /** But no more than this, with all that lies between them. */ MOST_READ = 8 << 20, MOST_CHANNELS = 64;
type Pcm = NonNullable<Extract<FilmSoundPart, { is: 'pcm' }>['form']>;
interface Plan {
  is: FilmSoundIs; pcm: Pcm | null; scale: number; /** Samples of the film before the sound begins, and where in the sound it begins then: s. */ late: number; skip: number;
  /** Of each packet, or of each chunk of PCM: where it stands, how large it is, and when, in units of `scale`; `when` has one more. */ at: Float64Array; size: Uint32Array; when: Float64Array;
}
const word = (b: Buffer, at: number) => b.toString('latin1', at, at + 4);
/** The boxes in a piece of memory: the same as `boxes`, without the disk. */
function inside(b: Buffer): Map<string, Buffer[]> {
  const all = new Map<string, Buffer[]>();
  for (let p = 0, i = 0; p + 8 <= b.length && i < 500; i++) {
    let size = b.readUInt32BE(p), head = 8; if (size === 1 && p + 16 <= b.length) { size = Number(b.readBigUInt64BE(p + 8)); head = 16; } else if (size === 0) size = b.length - p;
    if (size < head || p + size > b.length) break;
    const t = word(b, p + 4); all.set(t, [...all.get(t) ?? [], b.subarray(p + head, p + size)]); p += size;
  }
  return all;
}
const one = (b: Buffer | undefined, ...path: string[]): Buffer | undefined => path.reduce<Buffer | undefined>((x, t) => x && inside(x).get(t)?.[0], b);

/** The setup of AAC: tag 5 in tag 4 in tag 3. */
function aacOf(esds: Buffer): Buffer | null {
  let p = 4; const tag = () => { const t = esds[p++]!; let n = 0, c = 0x80; for (let i = 0; i < 4 && c & 0x80; i++) { c = esds[p++] ?? 0; n = n << 7 | c & 127; } return { t, n }; };
  let x = tag(); if (x.t === 3) { const f = esds[p + 2] ?? 0; p += 3 + (f & 0x80 ? 2 : 0) + (f & 0x20 ? 2 : 0); if (f & 0x40) p += 1 + (esds[p] ?? 0); x = tag(); }
  if (x.t !== 4) return null;
  // MP3 stands in the same box.
  if (![0x40, 0x66, 0x67, 0x68].includes(esds[p] ?? 0)) return null;
  p += 13; x = tag(); return x.t === 5 && x.n > 0 && p + x.n <= esds.length ? Buffer.from(esds.subarray(p, p + x.n)) : null;
}
const OTHERS: Record<string, string> = { alac: 'Apple Lossless', 'ac-3': 'Dolby Digital', 'ec-3': 'Dolby Digital Plus', '.mp3': 'MP3', fLaC: 'FLAC', 'ima4': 'IMA', ulaw: 'µ-law', alaw: 'A-law' };
const kHz = (n: number) => `${Math.round(n / 100) / 10} kHz`, many = (n: number) => (n === 1 ? 'mono' : n === 2 ? 'stereo' : `${n} channels`);
export const SAVE_AGAIN = 'Save the film with AAC or with uncompressed sound.';

function entry(stsd: Buffer): { is: FilmSoundIs; pcm: Pcm | null } | null {
  const b = stsd.subarray(8), type = word(b, 4); if (b.length < 36) return null;
  const version = b.readUInt16BE(16); let channels = b.readUInt16BE(24), bits = b.readUInt16BE(26), rate = b.readUInt32BE(32) / 65536, head = 36, flags = 0, frame = 0;
  if (version === 1) { frame = b.readUInt32BE(44); head = 52; }
  else if (version === 2 && b.length >= 72) { rate = b.readDoubleBE(40); channels = b.readUInt32BE(48); bits = b.readUInt32BE(56); flags = b.readUInt32BE(60); frame = b.readUInt32BE(64); head = 72; }
  const more = b.subarray(head, Math.max(head, b.readUInt32BE(0))), wave = one(more, 'wave'), no = (what: string) => ({ is: { ms: 0, wrong: `Its sound (${what}) cannot be played. ${SAVE_AGAIN}` }, pcm: null });
  if (!(channels >= 1 && channels <= MOST_CHANNELS && rate >= 1000 && rate <= 768000)) return null;
  const is = (inside: string, x: Partial<FilmSoundIs> = {}) => ({ ms: 0, rate, channels, inside: `${inside}, ${kHz(rate)}, ${many(channels)}`, ...x });
  if (type === 'mp4a') {
    const esds = one(more, 'esds') ?? one(wave, 'esds'), set = esds && aacOf(esds); if (!set) return no('MP3 or another kind');
    // The plain kind, 2: the browser finds the finer ones (HE-AAC) by itself.
    const kind = set[0]! >> 3; return { is: is('AAC', { codec: `mp4a.40.${kind === 31 ? 32 + ((set[0]! & 7) << 3 | set[1]! >> 5) : kind}`, setup: new Uint8Array(set) }), pcm: null };
  }
  if (type === 'Opus') return channels > 2 ? no(`Opus, ${channels} channels`) : { is: is('Opus', { codec: 'opus', rate: 48000 }), pcm: null };
  // `enda` 1 turns the older kinds round.
  const enda = one(wave, 'enda') ?? one(more, 'enda'), small = !!enda && enda.length >= 2 && enda.readUInt16BE(0) === 1, pcmC = one(more, 'pcmC');
  const f: Pick<Pcm, 'bytes' | 'float' | 'big' | 'plain'> | null = type === 'sowt' ? { bytes: 2, float: false, big: false, plain: false } : type === 'twos' ? { bytes: bits === 8 ? 1 : 2, float: false, big: true, plain: false } : type === 'raw ' || type === 'NONE' ? { bytes: bits > 8 ? 2 : 1, float: false, big: true, plain: bits <= 8 }
    : type === 'in24' ? { bytes: 3, float: false, big: !small, plain: false } : type === 'in32' ? { bytes: 4, float: false, big: !small, plain: false } : type === 'fl32' ? { bytes: 4, float: true, big: !small, plain: false } : type === 'fl64' ? { bytes: 8, float: true, big: !small, plain: false }
    : type === 'lpcm' && [8, 16, 24, 32, 64].includes(bits) ? { bytes: bits / 8, float: !!(flags & 1), big: !!(flags & 2), plain: !(flags & 5) } : (type === 'ipcm' || type === 'fpcm') && pcmC && pcmC.length >= 6 ? { bytes: pcmC[5]! / 8, float: type === 'fpcm', big: !(pcmC[4]! & 1), plain: false } : null;
  if (!f || ![1, 2, 3, 4, 8].includes(f.bytes) || (f.float && f.bytes < 4) || (!f.float && f.bytes > 4)) return no(OTHERS[type] ?? (type.replace(/[^\x21-\x7e]/g, '') || 'unknown'));
  const wide = f.bytes * channels; if (version === 2 && frame && frame !== wide) return no('uncompressed, in a rare order');
  return { is: is(`Uncompressed ${f.bytes * 8} bit`), pcm: { ...f, channels } };
}

function planOf(trak: Buffer, whole: number, bytes: number): Plan | null {
  const mdia = one(trak, 'mdia'), hdlr = one(mdia, 'hdlr'), mdhd = one(mdia, 'mdhd'), stbl = one(mdia, 'minf', 'stbl');
  if (!hdlr || word(hdlr, 8) !== 'soun' || !mdhd || !stbl) return null;
  const t = inside(stbl), of = (k: string) => t.get(k)?.[0], stsd = of('stsd'), stts = of('stts'), stsc = of('stsc'), stsz = of('stsz'), stco = of('stco'), co64 = of('co64');
  const e = stsd && stsd.length >= 44 ? entry(stsd) : null, scale = mdhd.readUInt32BE(mdhd[0] === 1 ? 20 : 12); if (!e || !scale) return null;
  const none = new Float64Array(0), plan: Plan = { ...e, scale: e.pcm ? e.is.rate! : scale, late: 0, skip: 0, at: none, size: new Uint32Array(0), when: none };
  // Of what cannot be played, only the name is needed.
  if (e.is.wrong) return plan;
  if (!stsc || !(stco ?? co64)) return null;
  const chunks = (stco ?? co64)!, count = Math.min(chunks.readUInt32BE(4), Math.floor((chunks.length - 8) / (co64 && !stco ? 8 : 4))), chunk = (i: number) => (stco ? stco.readUInt32BE(8 + i * 4) : Number(co64!.readBigUInt64BE(8 + i * 8))), rows = Math.min(stsc.readUInt32BE(4), Math.floor((stsc.length - 8) / 12)), first = (r: number) => stsc.readUInt32BE(8 + r * 12) - 1, per = (r: number) => stsc.readUInt32BE(12 + r * 12);
  if (e.pcm) {
    // An hour has 170 million samples: only the chunks are counted.
    const wide = e.pcm.bytes * e.pcm.channels; plan.at = new Float64Array(count); plan.size = new Uint32Array(count); plan.when = new Float64Array(count + 1);
    for (let i = 0, r = 0; i < count; i++) { while (r + 1 < rows && first(r + 1) <= i) r++; plan.at[i] = chunk(i); plan.size[i] = per(r) * wide; plan.when[i + 1] = plan.when[i]! + per(r); }
  } else {
    if (!stsz || !stts) return null;
    const same = stsz.readUInt32BE(4), n = Math.min(stsz.readUInt32BE(8), same ? Math.min(MOST_PACKETS, Math.floor(bytes / same)) : Math.floor((stsz.length - 12) / 4)); plan.at = new Float64Array(n); plan.size = new Uint32Array(n); plan.when = new Float64Array(n + 1);
    let k = 0; for (let i = 0, r = 0; i < count && k < n; i++) { while (r + 1 < rows && first(r + 1) <= i) r++; for (let j = 0, p = chunk(i); j < per(r) && k < n; j++, k++) { plan.at[k] = p; p += plan.size[k] = same || stsz.readUInt32BE(12 + k * 4); } }
    let i = 0; for (let r = 0; r < Math.min(stts.readUInt32BE(4), Math.floor((stts.length - 8) / 8)) && i < n; r++) for (let c = stts.readUInt32BE(8 + r * 8), d = stts.readUInt32BE(12 + r * 8); c > 0 && i < n; c--, i++) plan.when[i + 1] = plan.when[i]! + d;
    for (; i < n; i++) plan.when[i + 1] = plan.when[i]!;
  }
  // Where the film begins in it: an encoder needs a moment to start, and a cut may leave a gap.
  const elst = one(trak, 'edts', 'elst');
  if (elst) { const long = elst[0] === 1, w = long ? 20 : 12; for (let i = 0, p = 8; i < Math.min(elst.readUInt32BE(4), 32) && p + w <= elst.length; i++, p += w) { const d = long ? Number(elst.readBigUInt64BE(p)) : elst.readUInt32BE(p), m = long ? Number(elst.readBigInt64BE(p + 8)) : elst.readInt32BE(p + 4); if (m < 0) plan.late += d / whole; else { plan.skip = m / scale; break; } } }
  plan.is.ms = Math.max(0, (plan.when.at(-1)! / plan.scale - plan.skip + plan.late) * 1000);
  return plan.at.length && plan.is.ms > 0 ? plan : null;
}
async function plan(path: string): Promise<Plan | null> {
  const f = await open(path, 'r');
  try {
    const { size } = await f.stat(), [m] = await boxes(f, 0, size, ['moov']); if (!m || m.to - m.from > MOST_PLAN) return null;
    const b = Buffer.alloc(m.to - m.from); await f.read(b, 0, b.length, m.from);
    const top = inside(b), mvhd = top.get('mvhd')?.[0], whole = mvhd?.readUInt32BE(mvhd[0] === 1 ? 20 : 12) || 1000, all = (top.get('trak') ?? []).map(t => { try { return planOf(t, whole, size); } catch { return null; } }).filter(p => p !== null);
    // Some have a second one for other players: the first that plays is taken.
    return all.find(p => !p.is.wrong) ?? all[0] ?? null;
  } finally { await f.close().catch(() => {}); }
}

/** The last index whose value is not above `v`. */
const upTo = (a: Float64Array, v: number): number => { let lo = 0, hi = a.length - 1; while (lo < hi) { const m = lo + hi + 1 >> 1; if (a[m]! <= v) lo = m; else hi = m - 1; } return lo; };
async function gather(f: FileHandle, parts: readonly { at: number; size: number }[]): Promise<Buffer> {
  const all = Buffer.alloc(parts.reduce((n, p) => n + p.size, 0));
  for (let i = 0, to = 0; i < parts.length;) {
    let k = i, end = parts[i]!.at + parts[i]!.size; while (k + 1 < parts.length && parts[k + 1]!.at >= end && parts[k + 1]!.at - end < NEAR && end - parts[i]!.at < MOST_READ) { k++; end = parts[k]!.at + parts[k]!.size; }
    const from = parts[i]!.at, b = Buffer.alloc(end - from); await f.read(b, 0, b.length, from);
    for (; i <= k; i++) { b.copy(all, to, parts[i]!.at - from, parts[i]!.at - from + parts[i]!.size); to += parts[i]!.size; }
  }
  return all;
}

export function createFilmSound() {
  /** By path. Another version of the file has another stamp. */
  const plans = new Map<string, { stamp: string; plan: Promise<Plan | null> }>();
  const planned = async (path: string): Promise<Plan | null> => {
    const s = await stat(path), stamp = `${s.size}/${s.mtimeMs}`, had = plans.get(path); plans.delete(path);
    const now = had?.stamp === stamp ? had : { stamp, plan: plan(path) }; plans.set(path, now);
    if (plans.size > MOST_KEPT) plans.delete(plans.keys().next().value!);
    return now.plan;
  };
  return {
    /** Null: there is no sound in it, or it is no film. */
    async look(path: string): Promise<FilmSoundIs | null> { return (await planned(path).catch(() => null))?.is ?? null; },
    /** From `from` to `to`, in s of the film. A little more comes with it: a packet is never cut. */
    async read(path: string, from: number, to: number): Promise<FilmSoundPart | null> {
      const p = await planned(path); if (!p || p.is.wrong || !(to > from) || to - from > MOST_S) return null;
      const move = p.skip - p.late, a = (from + move) * p.scale, z = (to + move) * p.scale, end = p.when.at(-1)!; if (z <= 0 || a >= end) return null;
      let i = upTo(p.when, Math.max(0, a)), k = Math.min(p.at.length - 1, upTo(p.when, z)); i = Math.min(i, k);
      const f = await open(path, 'r');
      try {
        if (p.pcm) {
          const wide = p.pcm.bytes * p.pcm.channels, start = Math.floor(Math.max(a, 0)), stop = Math.min(Math.ceil(z), end), parts = [];
          for (; i <= k; i++) { const s = Math.max(start, p.when[i]!), e = Math.min(stop, p.when[i + 1]!); if (e > s) parts.push({ at: p.at[i]! + (s - p.when[i]!) * wide, size: (e - s) * wide }); }
          if (!parts.length || parts.reduce((n, x) => n + x.size, 0) > MOST_BYTES) return null;
          return { is: 'pcm', at: start / p.scale - move, form: p.pcm, data: new Uint8Array(await gather(f, parts)) };
        }
        const parts = Array.from({ length: k - i + 1 }, (_, n) => ({ at: p.at[i + n]!, size: p.size[i + n]! })); if (parts.reduce((n, x) => n + x.size, 0) > MOST_BYTES) return null;
        return { is: 'packets', at: Array.from({ length: k - i + 1 }, (_, n) => p.when[i + n]! / p.scale - move), sizes: parts.map(x => x.size), data: new Uint8Array(await gather(f, parts)) };
      } finally { await f.close().catch(() => {}); }
    },
  };
}
/** One for the whole app: the plan of a film is read once, whoever asks. */
export const filmSounds = createFilmSound();
/** For the page *Content*. */
export const soundIn = async (path: string): Promise<FilmSoundInfo | null> => { const s = await filmSounds.look(path); return s && { ...(s.inside && { inside: s.inside }), ...(s.wrong && { wrong: s.wrong }) }; };
