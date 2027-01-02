// A LIBRARY FILE (shared/projector-library/<maker>.json) → ProjectorModelSpec.
//
// The files hold what the maker PRINTED, in the maker's own units and conventions, so an entry can be compared with its
// sheet by eye; every conversion is here. How to add one: .claude/skills/projector-specs/SKILL.md. Checked by
// scripts/test-projector-optics.cjs, which recomputes each printed distance table.

import type { ProjectorLensSpec, ProjectorModelSpec } from './protocol';
import { shiftFromSheet } from './projectorOptics';

/** One row of a printed distance table, metres: `size` in the file's `per` unit, shortest and longest distance. */
export type ThrowRow = [size: number, wide: number, tele: number];

export interface LibraryLens {
  name: string;
  /** Printed throw ratio (distance ÷ width), [shortest, longest]; twice the same for a fixed lens. */
  ratio: [number, number];
  /** Printed formula: distance = k · size + c (m), for the shortest and the longest throw. */
  line?: { wide: [number, number]; tele: [number, number] };
  /** Printed distances. Without a `line` the throw is fitted to them. */
  table?: ThrowRow[];
  /** How far the lens sticks out of the body, mm: drawn in 3D, and added when distances count from the lens. */
  out?: number;
  /** F-number and focal length (mm) as printed, [shortest throw, longest]. Left out when the maker does not print them. */
  fNumber?: [number, number];
  focal?: [number, number];
  /** Percent as printed, [down, up] and [left, right], downwards and leftwards negative. */
  shiftV: [number, number];
  shiftH: [number, number];
}

export interface LibraryModel {
  name: string;
  chip: [number, number];
  /** The chip's diagonal, inches, as printed. */
  chipInch?: number;
  lumens: number;
  /** Body without protruding parts, mm: width, height, depth. */
  size: [number, number, number];
  weightKg?: number;
  /** Lens axis on the front, mm: from the middle of the body (+ = right as the projector looks), from its underside. */
  lensAt?: [number, number];
  /** What one printed `size` is (diagonals of a picture of `aspect`), and where distances start. */
  per: 'diagonal-in' | 'diagonal-m' | 'width-m';
  aspect: [number, number];
  from: 'front' | 'lens';
  /** What the maker calls 100 % lens shift: a whole picture height, or half of one. */
  shiftBasis: 'full' | 'half';
  defaultLens: string;
  lenses: LibraryLens[];
  /** The maker's documents the numbers were read from. */
  source: string[];
}

export interface LibraryFile { maker: string; models: LibraryModel[] }

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Metres of picture width in one unit of the printed size. */
export const widthPer = (m: Pick<LibraryModel, 'per' | 'aspect'>): number =>
  m.per === 'width-m' ? 1 : (m.aspect[0] / Math.hypot(...m.aspect)) * (m.per === 'diagonal-in' ? 0.0254 : 1);

// A picture of another shape than the chip is fitted inside it; 16:9 on a 16:10 chip keeps the full width, 4:3 on it
// does not. Lens lines are in widths of the CHIP.
const chipWidths = (m: LibraryModel): number => Math.max(1, (m.chip[0] / m.chip[1]) / (m.aspect[0] / m.aspect[1]));

/** Least-squares line through (width, distance). One row cannot give an offset: it is a plain ratio. */
function fit(rows: Array<[number, number]>): [number, number] {
  const n = rows.length, mx = rows.reduce((s, r) => s + r[0], 0) / n, my = rows.reduce((s, r) => s + r[1], 0) / n;
  const sxx = rows.reduce((s, r) => s + (r[0] - mx) ** 2, 0);
  if (n < 2 || sxx < 1e-9) return [my / mx, 0];
  const a = rows.reduce((s, r) => s + (r[0] - mx) * (r[1] - my), 0) / sxx;
  return [a, my - a * mx];
}

function toLens(m: LibraryModel, l: LibraryLens): ProjectorLensSpec {
  const w = widthPer(m) * chipWidths(m), b0 = m.from === 'lens' ? (l.out ?? 0) / 1000 : 0;
  const ends = l.line ? [l.line.wide, l.line.tele].map(([k, c]): [number, number] => [k / w, c])
    : l.table?.length ? [1, 2].map((i) => fit(l.table!.map((r) => [r[0] * w, r[i]])))
    : l.ratio.map((a): [number, number] => [a, 0]);
  const pc = (r: [number, number]) => r.map((v) => shiftFromSheet(v, m.shiftBasis)) as [number, number];
  return {
    id: slug(l.name), name: l.name, wide: [ends[0][0], ends[0][1] + b0], tele: [ends[1][0], ends[1][1] + b0],
    shiftV: pc(l.shiftV), shiftH: pc(l.shiftH),
    ...(l.out ? { out: l.out / 1000 } : {}),
    ...(l.fNumber ? { fNumber: l.fNumber } : {}), ...(l.focal ? { focal: l.focal } : {}),
    ...(l.line || (l.table?.length ?? 0) > 1 ? {} : { ratioOnly: true }),
  };
}

export function toSpecs(file: LibraryFile): ProjectorModelSpec[] {
  const mm = (v: number) => v / 1000;
  return file.models.map((m) => {
    const lenses = m.lenses.map((l) => toLens(m, l)), first = slug(m.defaultLens);
    return {
      id: `${slug(file.maker)}-${slug(m.name)}`, maker: file.maker, name: m.name, chip: m.chip, ...(m.chipInch ? { chipInch: m.chipInch } : {}), lumens: m.lumens,
      size: m.size.map(mm) as [number, number, number], ...(m.weightKg ? { weightKg: m.weightKg } : {}),
      ...(m.lensAt ? { lensAt: m.lensAt.map(mm) as [number, number] } : {}),
      source: m.source[0],
      // The default lens leads: a new projector takes the first.
      lenses: [...lenses.filter((l) => l.id === first), ...lenses.filter((l) => l.id !== first)],
    };
  });
}
