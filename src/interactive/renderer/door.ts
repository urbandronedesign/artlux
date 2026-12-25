// The window of the table in the room, for the visit that plays there. While a show plays it holds two pages, and each has its own visit.
// A port cannot go through the bridge, so it takes the way of `postMessage`, which only the preload listens to.
import { TABLE_PORT } from '../preload/bridge.ts';
import type { Side } from '../preload/stage.ts';
import type { Door } from './visit.ts';

const hearing = new Map<Side, (what: 'wants' | 'lost' | 'gone') => void>();
let heard = false;
export const doorOf = (side: Side): Door => ({
  on(f) {
    if (!heard) { heard = true; window.ix.onTable(n => hearing.get(n.side)?.(n.what)); }
    hearing.set(side, f);
    return () => { if (hearing.get(side) === f) hearing.delete(side); };
  },
  ready: () => window.ix.tableReady(side), port: p => window.postMessage({ is: TABLE_PORT, side }, location.origin, [p]), dead: () => window.ix.tableDead(side),
});
