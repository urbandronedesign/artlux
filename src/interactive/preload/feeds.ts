// Live pictures (NDI, Spout) for the previews: what the window and the processes that receive them say to each other. The real outputs do not come this way: the engine takes the feeds itself.
export type From = 'ndi' | 'spout';
export const FROMS: readonly From[] = ['ndi', 'spout'];
/** The window gives one port for each kind. As the port of the table, it can only pass by `postMessage`. */
export const FEEDS_PORT = 'ix feeds port';
/** `want`: everything that is in sight now, by the names of the senders. `got`: the picture of this one is drawn, so the next may come: a window that is slow gets fewer of them, and none late. */
export type FeedsAsk = { want: string[] } | { got: string };
/** `picture`: RGBA, at most `MOST` wide. null: nobody sends. `why`: in words, when it cannot be shown at all. */
export interface FeedsSay { source: string; picture: { width: number; height: number; data: Uint8Array; /** What is really sent. */ srcWidth: number; srcHeight: number } | null; why: string | null }
export const MOST = 960;
export interface Senders { names: string[]; why: string | null }
