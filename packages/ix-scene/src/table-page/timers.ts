// Timers of the author's code. What it sets while the app calls it (make, layer, update …) belongs to that code: it runs under its name, so that a loop in it is
// found, and it ends with it. Nobody knows whose the others are (outside of the functions, after an await): of these only a new page is rid.
type Run = (f: () => void) => void;
const W = window as unknown as Record<string, (...a: unknown[]) => number>, real = Object.fromEntries(['setTimeout', 'setInterval', 'requestAnimationFrame', 'clearTimeout', 'clearInterval', 'cancelAnimationFrame'].map(k => [k, W[k]!.bind(window)])) as Record<string, (...a: unknown[]) => number>;
let theirs = false, now: Timers | null = null;
/** Ours, also when code of the author is what made us set them. */
export const every = (f: () => void, ms: number): number => real.setInterval!(f, ms);
export const after = (f: () => void, ms: number): number => real.setTimeout!(f, ms);
/** Has code set an interval that nobody can end? Then only a new page is rid of it. */
export const leftTimers = (): boolean => theirs;

/** The timers of one piece of code. */
export class Timers {
  private readonly all = new Map<string, () => void>();
  private over = false;
  private readonly run: Run;
  /** Hears the name of each one that is set. */
  private readonly heard: (kind: string) => void;
  constructor(run: Run, heard: (kind: string) => void = () => {}) { this.run = run; this.heard = heard; }
  /** What is set in `f` is of this one. */
  in<T>(f: () => T): T { const was = now; now = this; try { return f(); } finally { now = was; } }
  set(kind: string, stop: string, f: (...a: unknown[]) => void, rest: unknown[]): number {
    // From its last function: it would come after the end.
    if (this.over) return 0;
    this.heard(kind);
    const id: number = real[kind]!((...a: unknown[]) => { if (kind !== 'setInterval') this.all.delete(`${stop} ${id}`); this.run(() => this.in(() => f(...a))); }, ...rest);
    this.all.set(`${stop} ${id}`, () => real[stop]!(id));
    return id;
  }
  forget(key: string): void { this.all.delete(key); }
  end(): void { this.over = true; for (const stop of this.all.values()) stop(); this.all.clear(); }
}
for (const [kind, stop] of [['setTimeout', 'clearTimeout'], ['setInterval', 'clearInterval'], ['requestAnimationFrame', 'cancelAnimationFrame']] as const) {
  W[kind] = (f: unknown, ...rest: unknown[]) => { if (now && typeof f === 'function') return now.set(kind, stop, f as () => void, rest); if (kind === 'setInterval') theirs = true; return real[kind]!(f, ...rest); };
  W[stop] = (id: unknown) => { now?.forget(`${stop} ${String(id)}`); return real[stop]!(id); };
}
