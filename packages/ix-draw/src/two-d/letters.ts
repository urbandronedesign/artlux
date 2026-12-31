// A text letter by letter: how much of its lines is seen. The lines are those of the whole text, so no word jumps to another place while it is written.

const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
/** What one sees as one letter: with its accents, and an emoji of several signs as one. */
export const signs = (line: string): string[] => Array.from(letters.segment(line), s => s.segment);
/** It begins at the right: Hebrew, Arabic and their like. The first letter says it, as in a browser. */
export const fromRight = (line: string): boolean => /^[^\p{L}]*[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/u.test(line);
/** `part` 0: nothing, 1: all. In between only whole letters; a space counts as one, so the hand rests between two words. */
export function firstOf(lines: readonly (readonly string[])[], part: number): string[] {
  let left = Math.floor(part * lines.reduce((n, l) => n + l.length, 0) + 1e-6);
  return lines.map(l => { const n = Math.max(0, Math.min(l.length, left)); left -= l.length; return l.slice(0, n).join(''); });
}
