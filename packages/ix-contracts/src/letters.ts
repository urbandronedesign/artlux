// How wide a text will be, without a page to measure it: the layout must be the same in a test, in the designer, in the graph and on the table.
// A little too wide on purpose: a button with some air is right, a cut name is not.

const NARROW = /[ijl.,:;|!'’`·]/, SLIM = /[frtI()\[\]\-"/\\ ]/, WIDE = /[mwMW@%&…]/, CAPITAL = /[A-ZÀ-ÖØ-Þ]/, SQUARE = /[\u2e80-\ud7ff\uf900-\ufaff\uff00-\uff60]|\p{Extended_Pictographic}/u;
/** IBM Plex Sans at 600, in parts of the letter size. */
const wide = (c: string): number => (NARROW.test(c) ? 0.33 : SLIM.test(c) ? 0.44 : WIDE.test(c) ? 0.96 : CAPITAL.test(c) ? 0.71 : SQUARE.test(c) ? 1.1 : 0.62);
/** What one sees as one letter stays whole: an accent, a flag. */
const letters = (s: string): string[] => s.match(/\P{M}\p{M}*/gu) ?? [];
export const textWidth = (s: string, size: number): number => letters(s).reduce((n, c) => n + wide(c), 0) * size;
