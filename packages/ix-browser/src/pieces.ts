// What a projector of the document asks for: its objects, or the mask of its one picture, read as the native engine does (pieces.rs `read`), with the same words for what is wrong.
// The author reads those words, so a project must not say something else on a Mac. Pure.
import type { Mask, Piece, Spot } from './wire.ts';

export const MOST = 16;
const SHAPES = 32, POINTS = 256, NUMBER = 'one of its numbers is not a number', HAIR = 1e-6;

/** Said to the author. `alone`: only the mask is left out, the object stays. */
class Bad extends Error { readonly alone: boolean; constructor(text: string, alone = false) { super(text); this.alone = alone; } }
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (typeof v === 'object' && v !== null ? v as Json : {});
/** The card has 32 bits: what is infinite there is no number either. */
const number = (v: unknown): number => { if (typeof v !== 'number' || !Number.isFinite(Math.fround(v))) throw new Bad(NUMBER); return v; };
const field = (o: Json, k: string, d: number) => (Object.hasOwn(o, k) ? number(o[k]) : d);
const spot = (v: unknown): Spot => { if (!Array.isArray(v) || v.length < 2) throw new Bad(NUMBER); return [number(v[0]), number(v[1])]; };

export function readMask(v: unknown): Mask | null {
  const { polys, keep } = obj(v);
  if (!Array.isArray(polys)) return null;
  if (polys.length > SHAPES) throw new Bad(`its mask has ${polys.length} shapes, more than ${SHAPES}`, true);
  const all = polys.map((p: unknown) => {
    if (!Array.isArray(p)) throw new Bad(NUMBER);
    if (p.length > POINTS) throw new Bad(`a shape of its mask has ${p.length} points, more than ${POINTS}`, true);
    return p.map(spot);
  }).filter(p => p.length > 2);
  // No shape: no mask, also with `keep`. It would be a black picture that nobody can explain.
  return all.length ? { polys: all, keep: keep === true } : null;
}

function readPiece(p: Json, id: string, known: (surface: string) => boolean, say: (why: string) => void): Piece {
  const surface = typeof p.surfaceId === 'string' ? p.surfaceId : '', pin = obj(p.cornerPin), se = obj(p.softEdge), corner = (k: string, d: Spot) => (Object.hasOwn(pin, k) ? spot(pin[k]) : d);
  if (!known(surface)) throw new Bad('its surface is not in the document');
  const corners = { tl: corner('tl', [0, 0]), tr: corner('tr', [1, 0]), br: corner('br', [1, 1]), bl: corner('bl', [0, 1]) };
  let bezier: Spot[] | null = null, crop: Piece['crop'] = [0, 0, 1, 1], mask: Mask | null = null;
  if (p.warp !== null && p.warp !== undefined) { const { points } = obj(p.warp); if (!Array.isArray(points) || points.length !== 16) throw new Bad('its curve does not have 16 points'); bezier = points.map(spot); }
  const soft: Piece['soft'] = [field(se, 'left', 0), field(se, 'right', 0), field(se, 'top', 0), field(se, 'bottom', 0)];
  if (p.crop !== null && p.crop !== undefined) {
    if (!Array.isArray(p.crop) || p.crop.length !== 4) throw new Bad('its part of the picture is not four numbers');
    const [x, y, w, h] = crop = p.crop.map(number) as Piece['crop'];
    if (w <= 0 || h <= 0) throw new Bad('its part of the picture is empty');
    // A hair over 1 is somebody's adding, not a place outside.
    if (x < -HAIR || y < -HAIR || x + w > 1 + HAIR || y + h > 1 + HAIR) throw new Bad('its part of the picture lies outside of it');
  }
  try { mask = readMask(p.mask); } catch (e) { if (!(e instanceof Bad && e.alone)) throw e; say(e.message); }
  return { id, surface, pin: corners, bezier, soft, blendGamma: Math.max(0.1, field(se, 'gamma', 2.2)), opacity: Math.min(1, Math.max(0, field(p, 'opacity', 1))), mask, crop };
}

/** `why`: by the name of the object; `mask`: the one of a single picture; `''`: all of them. Null: nothing of this is asked for, and no answer is due. */
export function read(p: Json, known: (surface: string) => boolean): { pieces: Piece[] | null; mask: Mask | null; why: Record<string, string> } | null {
  const why: Record<string, string> = {};
  if (Array.isArray(p.pieces)) {
    const out: Piece[] = [], ids = new Set<string>();
    p.pieces.forEach((x: unknown, i) => {
      const q = obj(x), id = q.id;
      if (typeof id !== 'string' || !id) { why[`#${i + 1}`] = 'it has no name'; return; }
      if (ids.has(id)) { why[id] = 'another one has the same name'; return; }
      ids.add(id);
      try { out.push(readPiece(q, id, known, w => { why[id] = w; })); } catch (e) { if (!(e instanceof Bad)) throw e; why[id] = e.message; }
    });
    // The ones in front stay: they are what the author sees.
    for (const x of out.splice(0, Math.max(0, out.length - MOST))) why[x.id] = `a projector lights ${MOST} at most`;
    if (p.baked) why[''] = 'a calibration file cannot be used with several pieces';
    return { pieces: out, mask: null, why };
  }
  const m = obj(p.output).projMask;
  if (m === null || m === undefined) return null;
  try { return { pieces: null, mask: readMask(m), why }; } catch (e) { if (!(e instanceof Bad)) throw e; return { pieces: null, mask: null, why: { mask: e.message } }; }
}
