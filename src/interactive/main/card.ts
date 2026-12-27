// How much memory the graphics card has. No browser says it, so the system is asked. It decides how much is made ready before anybody sees it: with too little the piece plays all the same, only a new view may come less smoothly.
import { execFile } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { totalmem } from 'node:os';

/** Of all adapters the largest: the one a piece should run on. A chip in the processor says 0 to 2 GB, and lends more from the PC. */
export function largestOf(text: string): number | null {
  const l = [...text.matchAll(/qwMemorySize\s+REG_QWORD\s+0x([0-9a-f]{1,14})\b/gi)].map(m => parseInt(m[1]!, 16)).filter(n => n > 0);
  return l.length ? Math.max(...l) : null;
}
const within = (n: number): number => Math.round(Math.min(2e9, Math.max(250e6, n)));
/** A quarter: the table may stand in the room and in the app at once, and the pictures of the screens, the next project and the system need theirs too. */
export const shareOf = (all: number): number => within(all / 4);
/** Nobody says it, or the card has none of its own (each newer Mac): an eighth of the memory of the computer. The system and all programs live in the same. */
export const sharedOf = (memory: number): number => within(memory / 8);
export async function cardShare(): Promise<number> {
  const all = await asked().catch(() => null); return all ? shareOf(all) : sharedOf(totalmem());
}
async function asked(): Promise<number | null> {
  if (process.platform === 'win32') return largestOf(await new Promise<string>(done => { execFile('reg', ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}', '/s', '/v', 'HardwareInformation.qwMemorySize'], { windowsHide: true, timeout: 5000 }, (_, out) => done(String(out ?? ''))); }));
  if (process.platform !== 'linux') return null;
  const all = await Promise.all((await readdir('/sys/class/drm')).filter(d => /^card\d+$/.test(d)).map(d => readFile(`/sys/class/drm/${d}/device/mem_info_vram_total`, 'utf8').then(Number, () => 0)));
  return Math.max(0, ...all.filter(Number.isFinite)) || null;
}
