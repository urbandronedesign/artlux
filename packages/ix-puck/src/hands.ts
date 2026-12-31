// HANDS on a wall into fingers on a screen: the areas of the room of the kind *Touch* say where. A hand is a finger of its screen from here on, with a number
// that no finger of glass ever has. Its place is in the picture already: no slice and no corners once more.
import { inputOf } from '@artlux/ix-contracts';
import type { AreaMap, Id, Piece, ScreenFinger } from '@artlux/ix-contracts';

/** An area of the kind *Touch*, ready to be asked. `from`: the surface, never ''. `size`: of its picture. */
export interface HandArea { id: Id; from: string; map: Pick<AreaMap, 'to' | 'metres'> | null; size: { width: number; height: number }; screens: readonly { id: Id; pieces?: readonly Piece[] | undefined }[] }
export interface SensedHand { n: number; surface: string; x: number; y: number }
/** Metres beside the picture: so near a hand may come down, and so far a hand may slide before it is nobody's. For its finger and its point alike. */
export const HAND_IN_M = 0.06, HAND_OUT_M = 0.2;
/** Of one area at once. */
export const MOST_HANDS = 10;
/** Far above the numbers of the glass (main/touch.ts, from 1 000 000 000) and of the mouse on the page Controls (900 000 000). */
let next = 3_000_000_000;

export function createHandFingers() {
  /** By area and hand. Null: it came down beside the picture, or left it: nobody's until it is gone. */
  let held = new Map<string, { n: number; f: ScreenFinger | null }>();
  let lying: ScreenFinger[] = [];
  return {
    /** All hands at one moment, and those lifted. Null: nothing has changed for the screens. */
    step(hands: readonly SensedHand[], ups: readonly number[], areas: readonly HandArea[]): { points: ScreenFinger[]; ups: number[] } | null {
      const now = new Map<string, { n: number; f: ScreenFinger | null }>(), lifted: number[] = [];
      for (const a of areas) {
        const size = a.size, wide = 500 * size.width / size.height;
        let many = 0;
        for (const h of hands) {
          if (!a.map || h.surface !== a.from || !a.screens.length) continue;
          const key = `${a.id} ${h.n}`, was = held.get(key), away = a.map.metres(h.x, h.y);
          let f: ScreenFinger | null = was ? was.f : null;
          if (was ? was.f && away <= HAND_OUT_M : away <= HAND_IN_M && many < MOST_HANDS) {
            const [u, v] = a.map.to(h.x, h.y), x = Math.min(wide, Math.max(-wide, u)), y = Math.min(500, Math.max(-500, v)), on = under(a.screens, x / (2 * wide) + 0.5, y / 1000 + 0.5);
            f = { id: was?.f?.id ?? next++, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, output: on.id, ...(on.input !== undefined && { input: on.input }) };
          } else f = null;
          if (f) many++;
          now.set(key, { n: h.n, f });
        }
      }
      for (const [key, w] of held) if (!now.has(key) && w.f && ups.includes(w.n)) lifted.push(w.f.id);
      held = now;
      const points = [...now.values()].flatMap(w => (w.f ? [w.f] : []));
      if (!lifted.length && JSON.stringify(points) === JSON.stringify(lying)) return null;
      lying = points;
      return { points, ups: lifted };
    },
    /** All are taken back: no tap. Null: none lay there. */
    clear(): { points: ScreenFinger[]; ups: number[] } | null { held = new Map(); if (!lying.length) return null; lying = []; return { points: [], ups: [] }; },
  };
}
/** The screen whose part of the picture this is, and the input of its node: of a picture over several projectors the one that shows the place. */
function under(screens: HandArea['screens'], u: number, v: number): { id: Id; input?: string } {
  const of = (s: HandArea['screens'][number], p: Piece) => ({ id: s.id, input: inputOf(p) });
  for (const s of screens) for (const p of s.pieces ?? []) { const [x, y, w, h] = p.part ?? [0, 0, 1, 1]; if (!p.hidden && u >= x && u <= x + w && v >= y && v <= y + h) return of(s, p); }
  const first = screens[0]!;
  return first.pieces?.length ? of(first, first.pieces[0]!) : { id: first.id };
}
