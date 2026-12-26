// A file that the person has given in the chat, before it is in the project. Types only. Where it lies on this PC stays in the main process (main/given.ts).
import type { ContentKind } from '@artlux/ix-contracts';

export interface Given {
  id: string;
  /** The name it has for the model and in a proposal, such as "assets/tide.mp4". Nothing lies there before *Accept*. */
  file: string;
  name: string; kind: ContentKind; size: number;
  /** What stands inside, as on the Content page: "1:20, 1920 × 1080". */ inside?: string;
  /** Why no screen can show it. */ wrong?: string;
}
/** One that waits for the next message. A picture can be shown to the model, go into the piece, or both; anything else only goes into the piece. `sketch`: it is kept in the project to build from, and is no content: then it does not go. */
export interface Chip extends Given { sees: boolean; goes: boolean; sketch?: boolean }
/** How it came: written as a place in the words, dropped or chosen, or pasted as nothing but pixels. */
export type Way = 'path' | 'file' | 'paste';
/** So many can be shown with one message. */
export const SHOWN = 4;
