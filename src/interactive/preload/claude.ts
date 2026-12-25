// What passes between the window and the door for Claude (main/claude.ts). Types only.
import type { Edit, PlayOut, Project, Visit } from '@artlux/ix-contracts';

export type ClaudeAct = 'state' | 'on' | 'off' | /** The line for Claude Code goes to the clipboard. */ 'copy';
export interface ClaudeNow { state: 'off' | 'on' | /** Somebody with the key has asked something not long ago. */ 'connected'; /** Another program has our port: the line that was pasted once is no longer right. */ moved: boolean; /** Why it does not go on. */ trouble: string | null }

/** `session` is the one of `Opened`; `on` and `have` are numbers that the window gives to each project it had. */
export type ClaudeAsk = { id: number } & (
  | { ask: 'project'; session: number | null; have: number | null }
  | { ask: 'propose'; session: number | null; on: number; name: string; why: string; edits: Edit[]; /** Files it names that are not in the folder of the piece. */ missing: string[] }
  | { ask: 'now'; session: number | null });
/** Null everywhere: no project is open, or not this one any more. */
export interface ClaudeAnswers {
  /** `project`: only when it is not the one that main has. */
  project: { session: number; path: string | null; n: number; project?: Project } | null;
  propose: { ok: true } | { ok: false; reason: string; changed?: true } | null;
  now: { visit: Visit; values: PlayOut['values'] } | null;
}
export type Decided = 'accepted' | { refused: string } | /** It is gone and the author has said nothing: why. */ { unanswered: string };
export type ClaudeSaid = { id: number; answer: ClaudeAnswers[keyof ClaudeAnswers] } | { id: number; fault: string } | { name: string; is: Decided };
