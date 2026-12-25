// What passes between the panel Chat and main/chat.ts. Types only. The window never gets a key, only that there is one.
export type ModelKind = 'farm' | 'claude' | 'other';
/** Something that answered when the person asked to look. `farm`: a LlmOnLan. */
export interface Found { kind: 'farm' | 'other'; name: string; url: string; models: string[]; /** It wants a password. */ locked: boolean }
export type ChatLine = { id: number } & (
  | { who: 'me'; text: string } | { who: 'model'; text: string }
  /** What it has used, in plain words, such as "Looks at the piece". */
  | { who: 'did'; steps: string[] }
  | { who: 'proposal'; /** As in `AssistantAsk`. */ name: string; why: string; is: 'waiting' | 'accepted' | 'refused' | 'gone' }
  /** The same for the schedule of the show. `is`: 'gone' with a `trouble` says why. */
  | { who: 'show'; name: string; why: string; days: string[]; is: 'waiting' | 'accepted' | 'refused' | 'gone'; trouble: string | null }
  | { who: 'trouble'; text: string; /** What the other side said: small print. */ detail?: string }
  | { who: 'note'; text: string });
export interface ChatNow {
  /** Null: nobody has chosen. `where`: the PC or the company the words go to. */
  model: { kind: ModelKind; name: string; model: string; models: { id: string; name: string }[]; where: string; /** Which one it is, to say OK to this one and no other. */ mark: string } | null;
  /** There is a key for it. `kept`: also after the app ends. Null: none. */
  key: 'kept' | 'now' | null;
  /** The person has read what leaves this PC, and where it goes. */
  agreed: boolean;
  busy: boolean; lines: ChatLine[];
  looking: boolean; found: Found[];
  /** The machine of the network that it has found by itself. */
  link: { is: 'closed' | 'looking' | /** Others are there: one chooses. */ 'choose' | 'on' | /** It does not answer now. */ 'away'; name: string | null };
  /** The person wants no chat, also at the next start. */ off: boolean; /** The panel was open the last time. */ open: boolean;
  /** Why the last choice did not work. */
  trouble: string | null;
}
export type ChatAct = /** The panel is on the screen, or not any more. */ 'open' | 'close' | 'off' | 'on' | /** Forgets the choice: the usual machine again. */ 'automatic' | 'state' | 'stop' | 'new' | 'find' | { /** The `mark` of the model whose notice was read. */ agree: string } | 'forget-key' | { say: string } | { /** The name of a schedule. */ show: string; take: boolean }
  | { choose: { kind: 'farm'; url: string; key?: string } | { kind: 'claude'; key?: string } | { kind: 'other'; address: string; key?: string } } | { model: string };
