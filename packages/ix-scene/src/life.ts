// Which layers live, which are hidden after faults, and what is left behind. Pure.
import type { Id, Ms, RunId, Value } from '@artlux/ix-contracts';
import { byRun, layerKey } from './mix.ts';

/** A *Layer* node of a run that is alive now. */
export interface LayerIn { run: RunId; node: Id; /** The folder of its scene file, `assets/scenes/stones`. Null: nothing is wired in. */ file: string | null; /** When its run started. */ since: Ms; inputs: Record<string, Value>;
  /** Its run has ended, and it is fading out: only `SceneOut.ending` makes such a one, and the app gives it back after a reload. */
  ended?: true;
  /** Something in the patch reads its outputs: it runs, also while nobody sees it. */
  wired?: true }

/**
 * A block that has ended still stands in the picture while it fades out (build.md §5). `last`: the layers of the image before, with
 * what they were given. What is no longer in the picture, or runs again, is not in the result.
 */
export function endings(last: readonly LayerIn[], given: readonly LayerIn[], seen: ReadonlySet<string>): LayerIn[] {
  const runs = new Set(given.filter(l => !l.ended).map(l => layerKey(l.run, l.node))), out = new Map<string, LayerIn>();
  // What the host knows itself wins over what the app has saved.
  for (const l of [...given.filter(l => l.ended), ...last]) { const k = layerKey(l.run, l.node); if (l.file !== null && !runs.has(k) && seen.has(k)) out.set(k, { run: l.run, node: l.node, file: l.file, since: l.since, inputs: l.inputs, ended: true }); }
  return [...out.values()].sort(byRun);
}

/**
 * A layer is another one when its file or the start of its run changed. The start counts because the project itself is always
 * run 0: after a new visit its background must start again, under the same number.
 */
export interface Alive { run: RunId; node: Id; file: string; since: Ms }
export function plan(alive: readonly Alive[], wanted: readonly LayerIn[], seen: ReadonlySet<string>): { make: LayerIn[]; remove: Alive[] } {
  const want = new Map(wanted.map(l => [layerKey(l.run, l.node), l])), here = new Set<string>(), remove: Alive[] = [];
  for (const a of alive) {
    const key = layerKey(a.run, a.node), w = want.get(key);
    if (w && w.file === a.file && w.since === a.since) here.add(key); else remove.push(a);
  }
  // Made when it first stands in a picture, also with weight 0. After that it stays while its run lives.
  return { make: wanted.filter(l => l.file !== null && !here.has(layerKey(l.run, l.node)) && seen.has(layerKey(l.run, l.node))).sort(byRun), remove };
}

export const FAULTS = 60;
/** One bad image is no reason to disappear. After 60 in a row the layer is hidden, and tried again once every 60 images: its inputs may be good again. */
export class Health {
  private row = 0;
  private drawn = false;
  /** Something right was made at least once: before that there is no last picture to keep. */
  get shown(): boolean { return this.drawn && this.row < FAULTS; }
  get tries(): boolean { return this.row < FAULTS || this.row % FAULTS === 0; }
  good(): void { this.row = 0; this.drawn = true; }
  bad(): void { this.row++; }
  skipped(): void { this.row++; }
}

/** What is said of one piece of code, each thing once, and only the first ones: a text with a number in it is another one in each image, and all are said again in each. */
export class Said extends Set<string> { override add(x: string): this { return this.size < 20 ? super.add(x) : this; } }

export interface Memory { geometries: number; textures: number; bytes?: number }
/** A file may keep what it makes late for its next layers, such as a picture for each label: that comes to an end by itself. */
const KEPT = 64;
export const KEPT_BYTES = 256e6;
/**
 * Layers that leave things on the graphics card. One layer may make something that the next ones use again, so only a file whose
 * layers do it three times in a row, and leave more than a reasonable store, is told.
 */
export class LeakWatch {
  private readonly row = new Map<string, { n: number; things: number; bytes: number }>();
  /** `left`: what one layer of this file has just left behind. */
  note(file: string, left: Memory): boolean {
    const was = this.row.get(file) ?? { n: 0, things: 0, bytes: 0 }, some = left.geometries + left.textures;
    const now = { n: some ? was.n + 1 : 0, things: was.things + some, bytes: was.bytes + (left.bytes ?? 0) };
    this.row.set(file, now);
    return now.n >= 3 && (now.things > KEPT || now.bytes > KEPT_BYTES);
  }
  /** One file (it was saved again), or all. */
  clear(file?: string): void { if (file === undefined) this.row.clear(); else this.row.delete(file); }
}

/** Another number for each layer of a visit, the same after a reload. (FNV-1a) */
export function layerSeed(seed: number, run: RunId, node: Id): number {
  let h = 2166136261;
  for (const c of `${seed}/${run}/${node}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
/** Chance that is the same each time (mulberry32), 0 to 1. */
export function chance(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
