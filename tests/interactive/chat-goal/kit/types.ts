import type { Project } from '@artlux/ix-contracts';
import type { ShowFile } from '@artlux/ix-show';
import type { Room } from './room.ts';

export interface Point { /** What a beginner says when it is missing. No node, no pin and no answer in it. */ say: string; weight?: number; /** It counts only when these are there too. */ needs?: string[]; /** The chat has no tool for it today. Scored apart. See gaps.ts. */ gap?: string }
/** What the chat has made. `show`: the list of the show, when there is one. `words`: its last answer. */
export interface Made { project: Project; show?: ShowFile | null; words?: string }
export interface Judge {
  readonly made: Made; readonly project: Project;
  /** Says once whether a point is there. `seen`: what the judge saw, for a person who reads it. */
  is(point: string, right: boolean, seen?: unknown): void;
  /** A room of its own. `eye`: own code runs and pictures can be looked at. */
  room(o?: { eye?: boolean; clock?: { ms: number; day: number }; /** Another content for some of its small files. */ texts?: Record<string, string> }): Promise<Room>;
}
export interface Task {
  id: string; group: 'A' | 'B' | 'C' | 'D' | 'E' | 'M' | 'N'; level: 'easy' | 'medium' | 'hard'; language: 'en' | 'fr'; title: string;
  /** Where it begins, and the files that lie in its folder with their length in ms. */
  start: () => Project; files?: Record<string, number>; /** What stands in those that only this task has, such as a table. The others lie in packages/ix-help/assets. */ texts?: Record<string, string>;
  /** There is a show open, with these projects in its folder. */ show?: { projects: { project: string; name: string }[]; file: ShowFile };
  /** The first wish, and what the person says next, one after the other. */
  talk: string[]; /** Nobody complains afterwards: what is missing is only written down in one language. */ once?: true;
  points: Record<string, Point>;
  /** It needs own code that runs, or pixels. */ eye?: boolean;
  judge: (j: Judge) => Promise<void> | void;
}
export interface Wrong { why: string; made: Made; /** Exactly these points are missing. `all`: every one. */ misses: string[] | 'all' }
export interface Proof { right: Record<string, Made>; wrong: Wrong[] }

// ── what a chat must be able to do, to be tried here ──
export interface Start { project: Project; /** The files of its folder `assets`, with the length of the films in ms. */ files: Record<string, number>; texts?: Record<string, string>; show?: Task['show'] }
export interface Answer { /** What it says to the person. */ words: string; /** To be accepted, in this order. Anything: only `accept` looks into it. */ proposals: unknown[]; /** `done`, or why it stopped. */ end: string; /** For the eye of a person who reads the run: calls, refusals. */ notes?: unknown; cost?: Cost }
/** What one message has cost. `fresh`: tokens that the server had to read anew. `model`, `tools`: seconds. */
/** No tokens: the server did not say. */
export interface Cost { questions: number; calls: number; refused: number; in?: number; fresh?: number; out?: number; model: number; tools: number }
export interface Session { say(wish: string, signal: AbortSignal): Promise<Answer>; /** The person says yes. */ accept(proposal: unknown): Promise<void>; look(): Made | Promise<Made>; close?(): void | Promise<void> }
export interface Agent { /** Stands in the result: no address and no key in it. */ name: string; /** Ends what the module holds open. */ close?(): void; /** Before the clock of a message starts: waits until it may ask. Throws an error with the code `busy` when that takes too long. */ ready?(): Promise<void>; open(start: Start, about: { /** Only for a false one: a real chat never looks at it. */ task: string }): Session | Promise<Session> }
/** What the module behind `--agent` exports. `args`: all that stands after `--` on the line. */
/** A module may also export `ONE = true`: only one task at a time, whatever `--parts` says. */
export type CreateAgent = (args: string[]) => Agent | Promise<Agent>;
