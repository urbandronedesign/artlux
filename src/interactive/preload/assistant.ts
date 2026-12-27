// What passes between the window and the door for an assistant (main/assistant.ts). Types only.
import type { Edit, PlayOut, Project, Visit } from '@artlux/ix-contracts';

/** What goes to the clipboard: made in main, because the window never has the key. */
export type AssistantCopy = 'address' | 'key' | 'llmonlan' | 'webui' | 'claude' | 'other';
/** A schedule for the show that waits for the person. `days`: whole lines for them; one that begins with "Look: " is to be noticed. `trouble`: why it could not be taken just now. */
export interface ShowCard { name: string; why: string; days: string[]; /** The program that sent it. */ who: string | null; trouble: string | null }
export type AssistantAct = 'state' | 'on' | 'off' | 'new-key' | { port: number } | { /** *Open with the app*. */ open: boolean } | { copy: AssistantCopy } | { /** The name of a `ShowCard`. */ show: string; take: boolean };
export interface AssistantNow {
  state: 'off' | 'on' | /** Somebody with the key has asked something not long ago. */ 'connected';
  /** The name that the program gives itself, cleaned. Null: none, or more than one is here. It proves nothing. */
  who: string | null;
  port: number; open: boolean;
  /** Why it does not go on. `taken`: another port would help. */
  trouble: string | null; taken: boolean;
  /** Of a program outside. That of the chat stands in the chat. */
  show: ShowCard | null;
}

/** `session` is the one of `Opened`; `on` and `have` are numbers that the window gives to each project it had. */
export type AssistantAsk = { id: number } & (
  | { ask: 'project'; session: number | null; have: number | null }
  | { ask: 'propose'; session: number | null; on: number; name: string; why: string; /** As in `AssistantNow`. */ who: string | null; /** Which program it is, for main. Null: not known. */ by: string | null; edits: Edit[]; /** Files it names that are not in the folder of the piece. */ missing: string[]; /** Files it names that the person gave in the chat: they are copied when it is accepted. */ given?: string[]; /** Light ones that are not there yet: they are made then, each from its original. */ fits?: string[] }
  | { ask: 'now'; session: number | null }
  /** Its talk has ended, so what it proposed goes too. */
  | { ask: 'drop'; session: number | null; name: string });
/** Null everywhere: no project is open, or not this one any more. */
export interface AssistantAnswers {
  /** `project`: only when it is not the one that main has. */
  project: { session: number; path: string | null; n: number; /** The name of the proposal that the author has before them. */ waiting: string | null; project?: Project } | null;
  propose: { ok: true } | { ok: false; reason: string; changed?: true } | null;
  now: { visit: Visit; values: PlayOut['values'] } | null;
  drop: null;
}
export type Decided = 'accepted' | { refused: string } | /** It is gone and the author has said nothing: why. */ { unanswered: string };
export type AssistantSaid = { id: number; answer: AssistantAnswers[keyof AssistantAnswers] } | { id: number; fault: string } | { name: string; is: Decided };
