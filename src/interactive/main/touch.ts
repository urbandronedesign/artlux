// The fingers on the windows of the screens, whoever draws in them: each gets a number that no other ever has, and its place in the picture that it lies on. The visit hears only the result.
import { closeSync, openSync, readSync } from 'node:fs';
import type { Id, Output, ScreenFinger } from '@artlux/ix-contracts';
import { fromBaked, fromGlass, inUnits } from '@artlux/ix-map/touch';
import type { FromGlass } from '@artlux/ix-map/touch';

type Screen = Extract<Output, { kind: 'screen' }>;
/** Of a calibration file, as the engines read it. */
export interface Baked { key: string; w: number; h: number; uv: string }
/** All that lie on the screens now, and those that a hand has lifted since the last word. */
export interface Fingers { points: ScreenFinger[]; ups: number[] }
/** `at`: null for one that landed beside every picture, or whose picture has changed under it. It is nobody's finger until it is up. */
interface Down { id: number; piece: string; at: ScreenFinger | null }

/** Far above the numbers of the table (100 000 and more) and of the pucks. Never used twice while the app runs: what is told late can never mean another finger. */
let next = 1_000_000_000;

/** `u` and `v` of one point, read where it stands in the file. */
function points(b: Baked): (k: number) => [number, number] {
  const eight = Buffer.alloc(8);
  return k => { let f: number | null = null; try { f = openSync(b.uv, 'r'); return readSync(f, eight, 0, 8, k * 12) === 8 ? [eight.readFloatLE(0), eight.readFloatLE(4)] : [NaN, NaN]; } catch { return [NaN, NaN]; } finally { if (f !== null) closeSync(f); } };
}

export function createTouch(tell: (f: Fingers) => void) {
  /** By the name of the window: it may stay while the project, and with it the name of its screen, changes. */
  const screens = new Map<string, { is: string; size: { width: number; height: number }; back: FromGlass; down: Map<number, Down> }>();
  const say = (ups: number[]) => tell({ points: [...screens.values()].flatMap(s => [...s.down.values()].flatMap(d => (d.at ? [d.at] : []))), ups });
  /** Taken back: they come as nobody's, until they are up. */
  const drop = (win: string): boolean => { let any = false; for (const d of screens.get(win)?.down.values() ?? []) if (d.at) { d.at = null; any = true; } return any; };
  return {
    /** All fingers of one window. `lifted`: by a hand. */
    heard(win: string, id: Id, o: Screen, baked: Baked | undefined, all: readonly { id: number; x: number; y: number }[], lifted: readonly number[]): void {
      const is = JSON.stringify([id, o.width, o.height, o.picture, o.pieces, o.mapping, baked?.key, o.calibrated && !baked]); let s = screens.get(win);
      if (s?.is !== is) {
        const down = s?.down ?? new Map<number, Down>(); drop(win);
        // A calibration file that is not there: the screen is dark.
        screens.set(win, s = { is, size: o.picture ?? o, back: baked ? fromBaked(baked.w, baked.h, points(baked), o.mapping?.projMask) : o.calibrated ? () => null : fromGlass(o), down });
      }
      const ups: number[] = [], now = new Set(all.map(p => p.id));
      for (const [k, d] of s.down) if (!now.has(k)) { if (d.at && lifted.includes(k)) ups.push(d.id); s.down.delete(k); }
      for (const p of all) {
        let d = s.down.get(p.id); const hit = d && !d.at ? null : s.back(p.x, p.y, d?.piece);
        if (!d) s.down.set(p.id, d = { id: next++, piece: hit?.piece ?? '', at: null }); else if (!hit) continue;
        // Its last place stays where there is none any more.
        if (hit) d.at = { id: d.id, ...inUnits(hit.at, s.size), output: id, ...(o.pieces && { input: hit.input }) };
      }
      say(ups);
    },
    /** This window is closed; without a name: all of them. */
    gone(win?: string): void { let any = false; for (const k of win === undefined ? [...screens.keys()] : [win]) { any = drop(k) || any; screens.delete(k); } if (any) say([]); },
    /** It shows something else now, or nothing: whoever has pressed something pressed the old one, and begins anew only with a new touch. */
    away(win?: string): void { let any = false; for (const k of win === undefined ? [...screens.keys()] : [win]) any = drop(k) || any; if (any) say([]); },
    /** On a window that shows nothing. */
    none(win: string, all: readonly { id: number }[]): void { this.away(win); const had = screens.get(win)?.down; screens.set(win, { is: '', size: { width: 1, height: 1 }, back: () => null, down: new Map(all.map(p => [p.id, had?.get(p.id) ?? { id: next++, piece: '', at: null }])) }); },
  };
}
