// What a judge holds: a room with a false clock, in Node or in the eye. All its methods are those of the World (world.ts), and some short ways to ask.
import type { Project, PuckId, Value } from '@artlux/ix-contracts';
import { World } from './world.ts';
import type { Look, RGB, Says, Seen, WorldOptions } from './world.ts';
import { hueOf, Pixels } from './pixels.ts';
import type { Hue } from './pixels.ts';
import type { Eye } from './eye.ts';

type Async<T> = { [K in 'wait' | 'place' | 'lift' | 'move' | 'turn' | 'finger' | 'newVisit' | 'press' | 'pressAt' | 'pull' | 'slide' | 'spots']: T[K & keyof T] extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never };
const SEEN = 0.45;
/** Words that a visitor can read now. */
export const readable = (s: Seen | undefined): Says[] => (s?.words ?? []).filter(w => w.opacity >= SEEN);
export const says = (s: Seen | undefined, re: RegExp): boolean => re.test(readable(s).map(w => w.text).join('\n')) || readable(s).some(w => re.test(w.text));
export const whole = (s: Seen | undefined, file: RegExp): boolean => !!s?.films.some(f => f.opacity >= SEEN && file.test(f.file));
export const shown = (s: Seen | undefined, file: RegExp): boolean => !!s?.images.some(f => f.opacity >= SEEN && file.test(f.file));
export const mean = (leds: readonly RGB[]): RGB => [0, 1, 2].map(k => leds.reduce((a, c) => a + c[k]!, 0) / Math.max(1, leds.length)) as RGB;
/** The strip shines in this colour, as a whole. */
export const lit = (s: Seen | undefined, hue: Hue): boolean => !!s?.leds?.length && Math.max(...mean(s.leds)) > 0.08 && hueOf(mean(s.leds), hue);
export const dark = (s: Seen | undefined): boolean => !!s?.leds && Math.max(0, ...s.leds.flat()) < 0.06;

export interface Room extends Async<World> {
  look(): Promise<Look>; /** Of one output, by its name. */ on(output: string): Promise<Seen>;
  /** Looks again until it is so, `ms` at most. The seconds it took, or null. */
  until(f: (l: Look) => boolean, ms: number, step?: number): Promise<number | null>;
  /** Looks for so long, and gives all it saw. */
  watch(ms: number, step?: number): Promise<Look[]>;
  /** Only with the eye. */ see(output: string): Promise<Pixels>; heard(): Promise<string[]>;
  readonly eye: boolean;
}
export type Shot = (name: string, png: Buffer) => void;
export async function openRoom(p: Project, o: Omit<WorldOptions, 'draw'>, eye: Eye | null, shot?: Shot): Promise<Room> {
  let world: World | null = null; if (eye) await eye.open(p, o); else { world = new World(p, o); await world.start(); }
  const call = async (name: string, args: unknown[]): Promise<unknown> => (world ? await (world as unknown as Record<string, (...a: unknown[]) => unknown>)[name]!(...args) : await eye!.call(name, args));
  const names = ['wait', 'place', 'lift', 'move', 'turn', 'finger', 'newVisit', 'press', 'pressAt', 'pull', 'slide', 'spots'], calls = Object.fromEntries(names.map(n => [n, (...a: unknown[]) => call(n, a)])) as unknown as Async<World>;
  const look = () => call('look', []) as Promise<Look>, table = Object.values(p.room.outputs).find(x => x.kind === 'table')?.name; let n = 0;
  return { ...calls, look, eye: !!eye, heard: async () => (world ? world.heard.splice(0) : eye!.heard()),
    on: async output => { const l = await look(); return l.outputs[output] ?? Object.entries(l.outputs).find(([k]) => k.toLowerCase() === output.toLowerCase())?.[1] ?? { kind: 'screen', words: [], films: [], images: [], fills: [], things: [], codes: [], layers: 0 }; },
    until: async (f, ms, step = 250) => { for (let t = 0; ; t += step) { if (f(await look())) return t / 1000; if (t >= ms) return null; await calls.wait(step); } },
    watch: async (ms, step = 250) => { const out = [await look()]; for (let t = 0; t < ms; t += step) { await calls.wait(step); out.push(await look()); } return out; },
    see: async output => { if (!eye) throw new Error('this room has no eye'); const b = output === table ? await eye.table() : await eye.see(output); if (!b) throw new Error(`there is no picture on "${output}"`); shot?.(`${String(++n).padStart(2, '0')}-${output}`, b); return new Pixels(b); } };
}
export type { Look, PuckId, Seen, Value };
