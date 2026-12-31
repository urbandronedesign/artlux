// The door for sensors, as the other parts see it (main/hears.ts): where it listens on this PC, and what it hears. Types only.
import type { TrackingSnapshot } from '@artlux/ix-puck';

/** A visit that has people. `on`: it wants to hear the sensor now. `by`: the studio's, one of a show, or the one of a show that the screens have. */
export interface HearsNeed { n: number; on: boolean; by: 'studio' | 'stage' | 'air' }
/** What the window asks. `hello`: a new page, nothing is wanted and nothing is on the way. `got`: the dots have arrived, send newer ones. */
export type HearsAsk = { do: 'hello' } | { do: 'got' } | { do: 'need'; needs: HearsNeed[] }
  /** The page *Sensor* is seen for the visit `n` (null: no longer): the door opens for it, also when the piece asks for nothing. `messages`: every address that arrives is listed. */
  | { do: 'watch'; n: number | null; messages: boolean }
  /** Where this PC hears the sensor of the project of visit `n`. */
  | { do: 'place'; n: number; place: HearsPlace };
/** What the window is told. `chosen` and `other` by the number of the visit: a place was chosen on this PC; why this visit does not hear the door that is open. */
export type HearsTold = { is: 'dots'; snap: TrackingSnapshot | null; /** What the hands on a wall have done since the last word, in order. */ hands?: HandsAt[] } | { is: 'status'; now: HearsNow; chosen: Record<number, boolean>; other: Record<number, string>; /** While the page is seen. */ page: HearsPage | null };
/** A dot that has been seen long enough to be a hand (main/hands.ts). `n`: never used twice while the app runs. Metres from the middle of its surface, as the sender. */
export interface Hand { n: number; surface: string; x: number; y: number }
/** All hands at one moment, and those of the moment before that were lifted. Who is gone without that was lost. */
export interface HandsAt { hands: Hand[]; ups: number[] }
/** What only the page *Sensor* needs. */
export interface HearsPage { n: number; place: HearsPlace; /** The network cards of this PC. */ cards: { name: string; address: string }[]; messages: HearsMessage[] | null }
export interface HearsMessage { address: string; value: string; perSecond: number }

/** Kept on this PC, by folder of the project, never in the project. */
export interface HearsPlace { port: number; /** Name of the network card. Null: this PC only. */ card: string | null; /** Only from this address. */ from?: string }
export interface HearsArea { surface: string; width: number; height: number; dots: number }
export interface HearsNow {
  is: 'off' | 'waits' | 'there' | 'taken' | 'wrong';   // waits: open, nothing heard for 1.2 s
  why: string | null;                                  // in words
  perSecond: number; dropped: number; surfaces: HearsArea[];
}
