// What stands inside a sound file: how it is made, how long it is, and whether a browser plays it on every system. A few small reads; the exact length is known when it is decoded.
import { open } from 'node:fs/promises';
import type { FileHandle } from 'node:fs/promises';
import type { Facts } from './facts.ts';
import { boxes } from './facts.ts';

const read = async (f: FileHandle, at: number, n: number): Promise<Buffer> => { const b = Buffer.alloc(n), r = await f.read(b, 0, n, Math.max(0, at)); return b.subarray(0, r.bytesRead); };
/** Where they go when no folder was chosen. */
export const SOUNDS = 'assets/sounds';
type Said = Facts & { wrong?: string };
const NONE: Said = { wrong: 'This is no sound that can be played. Save it as WAV, MP3, OGG, M4A or FLAC.' }, CUT: Said = { wrong: 'This sound is not complete. Copy it again.' };
const kHz = (n: number): string => `${Math.round(n / 100) / 10} kHz`, many = (n: number): string => (n === 1 ? 'mono' : n === 2 ? 'stereo' : `${n} channels`);
const MOST_CHUNKS = 200;

async function wav(f: FileHandle, size: number): Promise<Said> {
  let rate = 0, bytes = 0, channels = 0, bits = 0, kind = 0;
  for (let p = 12, i = 0; p + 8 <= size && i < MOST_CHUNKS; i++) {
    const h = await read(f, p, 8); if (h.length < 8) break;
    const id = h.toString('latin1', 0, 4), n = h.readUInt32LE(4);
    if (id === 'fmt ') { const b = await read(f, p + 8, 26); if (b.length < 16) return CUT; kind = b.readUInt16LE(0); channels = b.readUInt16LE(2); rate = b.readUInt32LE(4); bytes = b.readUInt32LE(8); bits = b.readUInt16LE(14); if (kind === 0xfffe && b.length === 26) kind = b.readUInt16LE(24); }
    if (id === 'data') {
      if (!rate || !bytes || !channels) return CUT;
      if (![1, 3, 6, 7].includes(kind)) return { wrong: 'This kind of WAV cannot be played on every PC. Save it as WAV with 16 or 24 bit, or as MP3.' };
      // A recorder that was cut off leaves 0 or the largest number here.
      const ms = Math.min(n || Infinity, size - p - 8) / bytes * 1000; return ms > 0 ? { ms, inside: `WAV ${bits} bit, ${kHz(rate)}, ${many(channels)}` } : { wrong: 'This sound is empty.' };
    }
    p += 8 + n + n % 2;
  }
  return CUT;
}

const RATES = [44100, 48000, 32000], KBITS = [[0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]] as const;
interface Mp3 { rate: number; kbit: number; samples: number; mono: boolean; bytes: number; side: number }
/** A frame of MPEG layer 3, or null. */
function frame(b: Buffer, i: number): Mp3 | null {
  if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1]! & 0xe0) !== 0xe0) return null;
  const v = b[i + 1]! >> 3 & 3, layer = b[i + 1]! >> 1 & 3, k = b[i + 2]! >> 4, r = b[i + 2]! >> 2 & 3, pad = b[i + 2]! >> 1 & 1, mono = b[i + 3]! >> 6 === 3;
  if (v === 1 || layer !== 1 || k === 0 || k === 15 || r === 3) return null;
  const one = v === 3, rate = RATES[r]! / (one ? 1 : v === 2 ? 2 : 4), kbit = KBITS[one ? 0 : 1][k]!, samples = one ? 1152 : 576;
  return { rate, kbit, samples, mono, bytes: Math.floor(samples / 8 * kbit * 1000 / rate) + pad, side: one ? (mono ? 17 : 32) : mono ? 9 : 17 };
}
async function mp3(f: FileHandle, size: number, head: Buffer): Promise<Said> {
  // A picture of the cover stands before the sound, and may be large.
  const from = head.toString('latin1', 0, 3) === 'ID3' && head.length >= 10 ? 10 + ((head[6]! & 127) << 21 | (head[7]! & 127) << 14 | (head[8]! & 127) << 7 | head[9]! & 127) : 0, b = await read(f, from, 65536);
  for (let i = 0; i + 4 < b.length; i++) {
    const h = frame(b, i); if (!h) continue;
    const next = i + h.bytes; if (next + 4 <= b.length && !frame(b, next)) continue;   // two of them in a row: it is no accident
    const at = i + 4 + h.side, tag = b.toString('latin1', at, at + 4), inside = `MP3, ${kHz(h.rate)}, ${many(h.mono ? 1 : 2)}`;
    let frames = 0;
    if ((tag === 'Xing' || tag === 'Info') && at + 12 <= b.length && b.readUInt32BE(at + 4) & 1) frames = b.readUInt32BE(at + 8);
    else if (b.toString('latin1', i + 36, i + 40) === 'VBRI' && i + 54 <= b.length) frames = b.readUInt32BE(i + 50);
    const ms = frames ? frames * h.samples / h.rate * 1000 : (size - from - i) * 8 / h.kbit; return ms > 0 ? { ms, inside } : CUT;
  }
  return NONE;
}

async function ogg(f: FileHandle, size: number): Promise<Said> {
  const b = await read(f, 0, 512), page = 27 + (b[26] ?? 0), word = b.toString('latin1', page, page + 8);
  const is = word.startsWith('\x01vorbis') ? { name: 'OGG Vorbis', rate: b.length >= page + 16 ? b.readUInt32LE(page + 12) : 0, count: 0, channels: b[page + 11] ?? 0, skip: 0 } : word === 'OpusHead' ? { name: 'OGG Opus', rate: 48000, count: 48000, channels: b[page + 9] ?? 0, skip: b.length >= page + 12 ? b.readUInt16LE(page + 10) : 0 } : word.startsWith('\x7fFLAC') ? { name: 'OGG FLAC', rate: 0, count: 0, channels: 0, skip: 0 } : null;
  if (!is) return NONE;
  // The last page says how many samples there are.
  const n = Math.min(size, 131072), end = await read(f, size - n, n), last = end.lastIndexOf('OggS'), all = last >= 0 && last + 14 <= end.length ? Number(end.readBigInt64LE(last + 6)) - is.skip : 0;
  return { ...(is.rate > 0 && all > 0 && { ms: all / is.rate * 1000 }), inside: `${is.name}${is.rate ? `, ${kHz(is.rate)}` : ''}${is.channels ? `, ${many(is.channels)}` : ''}` };
}

async function flac(f: FileHandle): Promise<Said> {
  const b = await read(f, 0, 26); if (b.length < 26) return CUT;
  const rate = b.readUIntBE(18, 3) >> 4, channels = (b[20]! >> 1 & 7) + 1, bits = ((b[20]! & 1) << 4 | b[21]! >> 4) + 1, n = (b[21]! & 15) * 2 ** 32 + b.readUInt32BE(22);
  return rate ? { ...(n > 0 && { ms: n / rate * 1000 }), inside: `FLAC ${bits} bit, ${kHz(rate)}, ${many(channels)}` } : CUT;
}

async function m4a(f: FileHandle, size: number): Promise<Said> {
  const [moov] = await boxes(f, 0, size, ['moov']); if (!moov) return CUT;
  for (const trak of await boxes(f, moov.from, moov.to, ['trak'])) {
    const [mdia] = await boxes(f, trak.from, trak.to, ['mdia']); if (!mdia) continue;
    const l = await boxes(f, mdia.from, mdia.to, ['hdlr', 'mdhd', 'minf']), of = (t: string) => l.find(b => b.type === t), hdlr = of('hdlr'), mdhd = of('mdhd'), minf = of('minf');
    if (!hdlr || !mdhd || !minf || (await read(f, hdlr.from + 8, 4)).toString('latin1') !== 'soun') continue;
    const [stbl] = await boxes(f, minf.from, minf.to, ['stbl']), [stsd] = stbl ? await boxes(f, stbl.from, stbl.to, ['stsd']) : [], t = await read(f, mdhd.from, 32), s = stsd ? await read(f, stsd.from, 44) : Buffer.alloc(0);
    if (t.length < 20 || s.length < 36) return CUT;
    const long = t[0] === 1, scale = t.readUInt32BE(long ? 20 : 12), time = long && t.length === 32 ? Number(t.readBigUInt64BE(24)) : t.readUInt32BE(16), type = s.toString('latin1', 12, 16), channels = s.readUInt16BE(32);
    if (type === 'alac') return { wrong: 'This M4A is Apple Lossless, which only a Mac plays. Save it as FLAC, or as M4A with AAC.' };
    if (type !== 'mp4a') return { wrong: 'This kind of M4A cannot be played. Save it as M4A with AAC, or as MP3.' };
    return scale && time ? { ms: time / scale * 1000, inside: `M4A (AAC), ${many(channels)}` } : CUT;
  }
  return { wrong: 'There is no sound in this file.' };
}

/** By what is in it, not by its name: a browser does the same. Never throws. */
export async function soundOf(path: string): Promise<Said> {
  let f: FileHandle | null = null;
  try {
    f = await open(path, 'r');
    const { size } = await f.stat(), b = await read(f, 0, 32), word = (from: number, to: number) => b.toString('latin1', from, to);
    if (size === 0) return { wrong: 'This sound is empty.' };
    if (word(0, 4) === 'RIFF' && word(8, 12) === 'WAVE') return await wav(f, size);
    if (word(0, 4) === 'OggS') return await ogg(f, size);
    if (word(0, 4) === 'fLaC') return await flac(f);
    if (word(4, 8) === 'ftyp') return await m4a(f, size);
    return await mp3(f, size, b);
  } catch { return {}; } finally { await f?.close().catch(() => {}); }
}
