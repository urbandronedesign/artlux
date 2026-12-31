// The door for sensors, as the other parts see it (main/hears.ts): where it listens on this PC, and what it hears. Types only.

/** Kept on this PC, by folder of the project, never in the project. */
export interface HearsPlace { port: number; /** Name of the network card. Null: this PC only. */ card: string | null; /** Only from this address. */ from?: string }
export interface HearsArea { surface: string; width: number; height: number; dots: number }
export interface HearsNow {
  is: 'off' | 'waits' | 'there' | 'taken' | 'wrong';   // waits: open, nothing heard for 1.2 s
  why: string | null;                                  // in words
  perSecond: number; dropped: number; surfaces: HearsArea[];
}
