// A strip that reads a picture: where its lights stand on a small composite of their own, and how the picture is laid on that.
// Pure geometry; translate.ts puts it into the messages.
//
// THE RULE OF COLOUR. A strip stays a LIGHT: its hand-made bytes go to the engine as they are. The engine lays what the lights read
// over them:   byte = colour × (1 − a) + gamma(picture) × a   with a = how much of the picture is there. So a colour alone is exact to
// the byte, and a mix is a mix of LIGHT. Pictures are mixed with each other as on a screen first, then the gamma, then the colour
// under them. All that arrives on *Picture* is a picture, a plain *Fill* too: it looks as on the screen beside it.
import type { Output, Point, Sampled } from '@artlux/ix-contracts';
import type { UniverseSlice } from '@artlux/ix-room';
import { placeOf } from './place.ts';

type Strip = Extract<Output, { kind: 'strip' }>;
/** A film is made for a screen, which shows half of the signal as about a fifth of the light. A lamp takes the number as the light
 * itself, so without this every dark tone glows and colours are pale. 2.2 is what screens do; the eye decides, on the real strip. */
export const GAMMA = 2.2;

// The engine copies the composite into a cell of its atlas (layout.rs) whose size it finds from the fixture. Everything here is made
// so that the cell is exactly SIDE high and a power of two wide, with each light in the middle of its own column and a free column to
// its right: two neighbours never touch, however hard the edge in the picture.
const SIDE = 64, HIGH = 2 * SIDE, ROWS = 4, MOST = 512, WIDEST = 2048;
/** Of a picture whose proportions are not known. */
export const WIDE = 16 / 9;
/** The thinnest band: about one row of a film. */
const THIN = 0.001;

export interface Piece { surface: string; /** The first light of it, and how many. */ from: number; lights: number; w: number; h: number; /** Columns of the composite for one column of the cell. */ fine: number }
export interface Spot { surfaceId: string; ledCount: number; colorOrder: string; channelsPerPixel: 3; shape: 'MATRIX'; matrixWidth: number; matrixHeight: 1; x: number; y: number; width: number; height: number }
export interface Reading { pieces: Piece[]; /** For each universe slice, what its fixture says on top of being a light. */ spots: Spot[] }

const power = (n: number) => 2 ** Math.ceil(Math.log2(n));

/** `slices`: as ix-room cuts the strip. Each is one fixture; up to 512 lights share a composite. */
export function reading(id: string, output: Strip, slices: readonly UniverseSlice[], line: Pick<Sampled, 'from' | 'to' | 'width'>): Reading {
  const groups: number[][] = [], count = slices.map(s => s.bytes.length / 3), all = count.reduce((a, b) => a + b, 0);
  let room = 0;
  count.forEach((n, i) => { if (n > room) { groups.push([]); room = MOST; } groups.at(-1)!.push(i); room -= n; });
  const pieces: Piece[] = [], spots: Spot[] = [];
  let from = 0;
  groups.forEach((g, k) => {
    const lights = g.reduce((a, i) => a + count[i]!, 0), cell = Math.max(SIDE, power(2 * lights)), surface = `strip:${id}:${k}`;
    // Along the line a light reads half of its share. With few lights that is a large part of the picture: finer columns, until it is no longer than the band is broad.
    const share = all > 1 ? Math.hypot((line.to.x - line.from.x) * WIDE, line.to.y - line.from.y) / (all - 1) : 0;
    let fine = 1;
    while (cell * fine < WIDEST && share / Math.max(2, fine) > Math.max(line.width, 0.01)) fine *= 2;
    pieces.push({ surface, from, lights, w: cell * fine, h: HIGH, fine });
    let at = 0;
    // A cell of c columns: column i is read at i / (c − 1). A light is in the middle of its part of the fixture, one part = two columns.
    for (const i of g) { spots.push({ surfaceId: surface, ledCount: count[i]!, colorOrder: output.order.toUpperCase(), channelsPerPixel: 3, shape: 'MATRIX', matrixWidth: count[i]!, matrixHeight: 1, x: (2 * at - 1) / (cell - 1), y: 0, width: 2 * count[i]! / (cell - 1), height: 1 }); at += count[i]!; }
    from += lights;
  });
  return { pieces, spots };
}

/** The line as it is read: in heights of the picture, `across` (half the band) and the ends moved inwards until the band is inside. */
function inside(line: Pick<Sampled, 'from' | 'to' | 'width'>, wide: number, along: (length: number) => number, least: number) {
  const P = { x: line.from.x * wide, y: line.from.y }, Q = { x: line.to.x * wide, y: line.to.y };
  let p = P, q = Q, dir = { x: 1, y: 0 }, half = 0, length = 0;
  // Moving the ends turns the line a little, and that moves the band: each round halves what is left.
  for (let i = 0; i < 24; i++) {
    length = Math.hypot(q.x - p.x, q.y - p.y);
    if (length > 1e-9) dir = { x: (q.x - p.x) / length, y: (q.y - p.y) / length };
    const [dx, dy] = [Math.abs(dir.x), Math.abs(dir.y)], a = along(length);
    half = Math.max(line.width, THIN) / 2;
    if (dy > 1e-9) half = Math.min(half, (wide / 2 - dx * a) / dy);
    if (dx > 1e-9) half = Math.min(half, (0.5 - dy * a) / dx);
    half = Math.max(half, THIN / 2);
    // A hair more than needed: at the very edge the engine begins to fade the picture out.
    const ex = Math.min(wide / 2, (dx * a + dy * half) * 1.001 + 1e-6), ey = Math.min(0.5, (dy * a + dx * half) * 1.001 + 1e-6), keep = (r: Point) => ({ x: Math.min(wide - ex, Math.max(ex, r.x)), y: Math.min(1 - ey, Math.max(ey, r.y)) });
    p = keep(P); q = keep(Q);
  }
  length = Math.hypot(q.x - p.x, q.y - p.y);
  if (length >= least && length > 1e-9) dir = { x: (q.x - p.x) / length, y: (q.y - p.y) / length };
  else {
    // Both ends on one point. Columns cannot have no width at all, so it becomes a line too short to see, to the inside.
    const x = Math.min(wide - least / 2, Math.max(least / 2, p.x)); length = least; dir = { x: 1, y: 0 }; p = { x: x - least / 2, y: p.y };
    const e = along(least) * 1.001 + 1e-6, up = Math.min(0.5, half + 1e-6); p = { x: Math.min(wide - least - e, Math.max(e, p.x)), y: Math.min(1 - up, Math.max(up, p.y)) };
  }
  return { p, dir, half, length };
}

/** Where a picture of the proportions `wide` stands on a piece: comp.rs `Place`, [a, b, c, d, e, f] in pixels of the composite, from its middle.
 * The line is one across the SCREEN: a picture with a Transform `m` moves under it, as on a screen of its own proportions. */
export function place(piece: Piece, all: number, line: Pick<Sampled, 'from' | 'to' | 'width'>, wide = WIDE, moved?: readonly number[]): number[] | 'gone' {
  const { fine, w, h } = piece, step = (length: number) => all > 1 ? length / (all - 1) / (2 * fine) : Math.max(line.width, THIN) / 2;
  // What one light reads along the line: one column, or two when they are finer.
  const { p, dir, half, length } = inside(line, wide, l => step(l) * (fine > 1 ? 1 : 0.5), 2e-5 * fine * (all - 1)), s = step(length), r = 2 * half / ROWS, n = { x: -dir.y, y: dir.x };
  // One pixel of the composite to the right, and one down, in pixels of the picture as if it filled the composite.
  const ax = dir.x * s / wide * w, ay = dir.y * s * h, bx = n.x * r / wide * w, by = n.y * r * h, det = ax * by - bx * ay;
  const m = [by / det, -ay / det, -bx / det, ax / det] as const;
  // The point of the picture in the middle of the composite. Light 1 of the strip is in column 0 of the first piece's cell.
  const x = w / 2 - (0.5 - 2 * piece.from) * fine, lx = ((p.x + dir.x * s * x) / wide - 0.5) * w, ly = (p.y + dir.y * s * x - 0.5) * h;
  const at = [...m, -(m[0] * lx + m[2] * ly), -(m[1] * lx + m[3] * ly)], t = moved && placeOf(moved, 1);
  if (!t || t === 'gone') return t || at;
  // `t` counts in heights of the picture, both ways the same; the composite has pixels of another shape. First the Transform, then the line.
  const X = w / wide, [a, b, c, d, e, f] = t as [number, number, number, number, number, number], u = [a, b * h / X, c * X / h, d, e * X, f * h];
  return [m[0] * u[0]! + m[2] * u[1]!, m[1] * u[0]! + m[3] * u[1]!, m[0] * u[2]! + m[2] * u[3]!, m[1] * u[2]! + m[3] * u[3]!, m[0] * u[4]! + m[2] * u[5]! + at[4]!, m[1] * u[4]! + m[3] * u[5]! + at[5]!];
}
