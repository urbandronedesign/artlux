// The VISIT: what happens while the piece runs. One pure function moves it. Undo never touches it.
import type { Id, Ms, PuckId, RunId, Value } from './values.ts';
import type { Project, StateRef } from './document.ts';

/** One playing copy of a graph: the project (0), a block that a state plays, or the UI of a puck. */
export interface Run {
  id: RunId;
  /** 'root', 'block:<part>' or 'puck:<part>'. */
  part: string;
  /** The node that stands for it in the parent's graph; null for the root. */
  node: Id | null;
  parent: RunId | null;
  /** The machine whose state plays it. Absent: the block runs as long as its parent, or it is a puck UI. */
  by?: MachineKey;
  puck?: PuckId;
  since: Ms;
}

/** `<run>/<node>` for an automata node, then `/<state>` for each level inside. */
export type MachineKey = string;
export interface MachineRun {
  at: Id;
  since: Ms;
  /** Of the arrow that led here. Only the graph uses it: the logic has already changed. */
  fade?: Ms;
  /** Remembered until the state is left, so a late condition can still use them. */
  /** The nodes in the played block that said so: an edit may take back what one of them said. Never empty. */
  blockFinished?: Id[];
  statesFinished?: true;
  /** EVERY arrow leaving the state, so an edit knows which ones are new. For a value arrow: was its condition true the last time we looked? Others: false. */
  was: Record<Id, boolean>;
  /** Time arrows added by an edit while the state was active: they count from then. */
  added?: Record<Id, Ms>;
}

export interface PuckRun { here: boolean; run: RunId | null; channels: Record<Id, Value> }

/** Plain JSON. Saved and restored exactly: the same future, and no event because of the restore. */
export interface Visit {
  format: number;
  now: Ms;
  visit: number;
  /** Which chance this start of the app has: every `random` of a node hangs on it. Without it two starts would play the same "surprise". Absent (a preview, a test, an old save): always the same one. */
  chance?: number;
  /** Never goes back, even at a new visit: a late tap from an old run must not reach a new one. */
  nextRun: RunId;
  runs: Record<string, Run>;
  machines: Record<MachineKey, MachineRun>;
  /** Channels of the table. Those of a puck are in `pucks`. */
  channels: Record<Id, Value>;
  pucks: Partial<Record<PuckId, PuckRun>>;
}

export type Author = { by: 'hand'; puck?: PuckId } | { by: 'node'; run: RunId; node: Id } | { by: 'author' };
export interface Write { channel: Id; value: Value; puck?: PuckId; author: Author }

/** What comes in. `t` never goes back; the step first plays every timer that was due before it. */
export type Input = { t: Ms } & (
  | { kind: 'time' }
  /** An event output of a node fired: a button, a timeline that ends, a place that is touched. */
  | { kind: 'fired'; run: RunId; node: Id; pin: string; data?: Value }  // `node` is where it comes OUT; the step follows the wires
  /** All writes of one frame together, so a hand can win over a node. */
  | { kind: 'writes'; writes: Write[] }
  | { kind: 'puck'; puck: PuckId; is: 'placed' | 'lifted' }
  | { kind: 'newVisit' }
  /** The author's *Go to this state now*. */
  | { kind: 'go'; machine: MachineKey; state: Id }
  /** The document changed under the visit: keep what still has a meaning. */
  | { kind: 'edited' });

/** What the others must do, in this order. */
export type Order = { t: Ms } & (
  | { kind: 'start'; run: RunId }
  | { kind: 'stop'; run: RunId }
  /** An event arrives on THIS input of THIS ordinary node: the step has already followed every wire, also through *In* and *Out*. */
  | { kind: 'event'; run: RunId; node: Id; pin: string; data?: Value }
  /** Only from the author's hand: see `Hand`, `head`. */
  | { kind: 'head'; run: RunId; node: Id; at: Ms; playing: boolean }
  /** From the code of a scene: see `Hand`, `gave`. */
  | { kind: 'gave'; run: RunId; node: Id; values: Record<string, Value> }
  /** Always first: forget what run 0 remembered. */
  | { kind: 'newVisit' });

/** Nothing is lost in silence: what is refused, late or cut is written here with its reason. */
export interface LogLine {
  t: Ms;
  kind: 'enter' | 'leave' | 'set' | 'refused' | 'late' | 'unheard' | 'cut' | 'clamped' | 'edited';
  text: string;
  machine?: MachineKey;
  run?: RunId;
  arrow?: Id;
  /** For `enter` and `leave`: names may be the same twice. */
  state?: Id;
  /** For `set` and `clamped`. */
  channel?: Id;
  puck?: PuckId;
}

export interface StepResult { visit: Visit; orders: Order[]; log: LogLine[] }
/** Pure: no clock, no chance, no DOM, and `visit` is never changed in place. */
export type Step = (project: Project, visit: Visit, input: Input) => StepResult;
export type StartVisit = (project: Project, t: Ms, chance?: number) => StepResult;

/** Blocks and states inside each other, counted together. More is an error of the check. Each level that finishes costs two rounds. */
export const MAX_DEPTH = 20;
/** Events that make events are played in rounds. After this many, the chain is cut and logged: only a true ring gets there. */
export const MAX_ROUNDS = 64;
/** Events in one chain, at most; timers stop there too. The rest is cut and logged. */
export const MAX_EVENTS = 10_000;
/** Timers played in one step, at most: a tight loop after a long sleep must not freeze the app. */
export const MAX_TIMERS = 1000;

/** Is this state active? `run`: who asks. Inside a run of the same graph only that run counts, so two pucks with the same UI do not see the state of each other; from elsewhere any run does. */
export function stateOn(v: Visit, ref: StateRef, run?: RunId | null): boolean {
  const at = (id: RunId) => { const k = [id, ref.node, ...(ref.inside ?? [])].join('/'); return Object.hasOwn(v.machines, k) && v.machines[k]!.at === ref.state; };
  if (ref.graph !== undefined) for (let r = run === undefined || run === null ? undefined : v.runs[run]; r; r = r.parent === null ? undefined : v.runs[r.parent]) if (r.part === ref.graph) return at(r.id);
  if (ref.graph === undefined) return at(run ?? 0);
  if (ref.graph === 'root') return at(0);
  for (const k in v.runs) if (v.runs[k]!.part === ref.graph && at(v.runs[k]!.id)) return true;
  return false;
}
