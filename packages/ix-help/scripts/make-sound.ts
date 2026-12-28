// Writes assets/bell.wav, and lays a bell on each second of assets/count.mp4 (with ffmpeg; its pictures stay as they are): node packages/ix-help/scripts/make-sound.ts. Computed here, so that it belongs to nobody else.
import { execFileSync } from 'node:child_process';
import { renameSync, rmSync } from 'node:fs';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RATE = 22050, SECONDS = 1.6, n = Math.round(RATE * SECONDS), b = Buffer.alloc(44 + n * 2);
b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
/** The tones of a bell: how high beside the first, how loud, how long. */
const TONES = [[1, 1, 0.5], [2, 0.5, 0.35], [2.76, 0.35, 0.22], [5.4, 0.15, 0.1]] as const;
for (let i = 0; i < n; i++) { const t = i / RATE, soft = Math.min(1, t / 0.002) * Math.min(1, (SECONDS - t) / 0.1); b.writeInt16LE(Math.round(32767 * 0.33 * soft * TONES.reduce((s, [k, a, d]) => s + a * Math.exp(-t / d) * Math.sin(2 * Math.PI * 523.25 * k * t), 0)), 44 + i * 2); }
writeFileSync(fileURLToPath(new URL('../assets/bell.wav', import.meta.url)), b);
// The film: a softer bell each second, by the same tones.
const of = (f: string) => fileURLToPath(new URL(`../assets/${f}`, import.meta.url)), all = Buffer.alloc(44 + RATE * 8 * 2); b.copy(all, 0, 0, 44); all.writeUInt32LE(all.length - 8, 4); all.writeUInt32LE(all.length - 44, 40);
for (let k = 0; k < 8; k++) for (let i = 0; i < n && k * RATE + i < RATE * 8; i++) { const at = 44 + (k * RATE + i) * 2; all.writeInt16LE(Math.max(-32768, Math.min(32767, all.readInt16LE(at) + Math.round(b.readInt16LE(44 + i * 2) * 0.6))), at); }
writeFileSync(of('count.wav'), all);
execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', of('count.mp4'), '-i', of('count.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '64k', '-map_metadata', '-1', '-fflags', '+bitexact', '-movflags', '+faststart', of('count.new.mp4')], { windowsHide: true });
rmSync(of('count.wav')); renameSync(of('count.new.mp4'), of('count.mp4'));
