// What passes between the panel Chat and main/chat.ts. Types only. The window never gets a key, only that there is one.
import type { Chip, Way } from './given.ts';

export type ModelKind = 'farm' | 'claude' | 'other';
/** Something that answered when the person asked to look. `farm`: a LlmOnLan. */
export interface Found { kind: 'farm' | 'other'; name: string; url: string; models: { id: string; name: string; /** It sees pictures, or not. Absent: nobody has asked it yet. */ sees?: boolean }[]; /** It wants a password. */ locked: boolean; /** And this PC does not know it. */ closed?: boolean;
  /** The length of a chat, in tokens. */ room?: number; /** All its places are taken, and so many wait. */ full?: boolean; waiting?: number }
export type ChatLine = { id: number } & (
  | { who: 'me'; text: string; /** The files that came with it, by their names. */ files?: string[] } | { who: 'model'; text: string }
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
  /** Nobody has chosen by hand: it connects by itself. */ auto: boolean;
  /** There is a key for Claude on this PC. */ claude: boolean;
  /** The last messages of this talk go to the one that was chosen now. */ carries: boolean;
  /** Which talk it is: New chat and another project begin another one. */ talk: string;
  /** In which the app speaks beside the model. */ tongue: 'en' | 'fr';
  busy: boolean; lines: ChatLine[];
  /** Files that go with the next message. */ given: Chip[]; /** The model that answers sees pictures. `asks`: it is being tried now. Null: not known. */ eyes: boolean | 'asks' | null; /** Why the last one could not be taken. */ notGiven: string | null;
  looking: boolean; found: Found[];
  /** The machine of the network that it has found by itself. */
  link: { is: 'closed' | 'looking' | /** Others are there: one chooses. */ 'choose' | 'on' | /** It does not answer now. */ 'away'; name: string | null };
  /** The address that the person has written for a machine of the network. */ at: string | null;
  /** The person wants no chat, also at the next start. */ off: boolean; /** The panel was open the last time. */ open: boolean;
  /** Why the last choice did not work. */
  trouble: string | null;
}
export type ChatAct = /** The panel is on the screen, or not any more. */ 'open' | 'close' | 'off' | 'on' | /** Forgets the choice: the usual machine again. */ 'automatic' | 'state' | 'stop' | 'new' | 'find' | /** The written one is not asked any more. */ 'forget-address' | { /** The `mark` of the model whose notice was read. */ agree: string } | 'forget-key' | { say: string; /** The `talk` it was written for: in another one it is not said. */ talk?: string; /** Of the chips that the model shall see: JPEG, made small in the window. */ pictures?: { id: string; jpeg: Uint8Array }[]; /** `mark` and `model` of the one that it is for. */ to?: string } | { /** Whole paths, as the person wrote them. */ give: string[]; /** Of all, or of each. */ way?: Way | Way[]; talk?: string } | { /** The `id` of a picture that waits. */ role: string; sees: boolean; goes: boolean; sketch?: boolean } | { /** The `id` of one that waits. */ ungive: string } | { /** The name of a schedule. */ show: string; take: boolean }
  | { choose: { kind: 'farm'; url: string; key?: string; /** One of its models; absent: the usual one. */ model?: string } | { kind: 'claude'; key?: string; model?: string } | { kind: 'other'; address: string; key?: string } } | { model: string };
