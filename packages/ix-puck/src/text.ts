// How wide a text will be, without a page to measure it: the layout must be the same in a test, in the designer and on the table.
// A little too wide on purpose: a button with some air is right, a cut name is not.

const NARROW = /[ijl.,:;|!'’`·]/, SLIM = /[frtI()\[\]\-"/\\ ]/, WIDE = /[mwMW@%&…]/, CAPITAL = /[A-ZÀ-ÖØ-Þ]/, SQUARE = /[\u2e80-\ud7ff\uf900-\ufaff\uff00-\uff60]|\p{Extended_Pictographic}/u;
/** IBM Plex Sans at 600, in parts of the letter size. */
const wide = (c: string): number => (NARROW.test(c) ? 0.33 : SLIM.test(c) ? 0.44 : WIDE.test(c) ? 0.96 : CAPITAL.test(c) ? 0.71 : SQUARE.test(c) ? 1.1 : 0.62);
/** What one sees as one letter stays whole: an accent, a flag. */
const letters = (s: string): string[] => s.match(/\P{M}\p{M}*/gu) ?? [];
export const textWidth = (s: string, size: number): number => letters(s).reduce((n, c) => n + wide(c), 0) * size;

function cut(s: string, room: number, size: number): string {
  if (textWidth(s, size) <= room) return s;
  const l = letters(s);
  while (l.length && textWidth(`${l.join('')}…`, size) > room) l.pop();
  return `${l.join('').trimEnd()}…`;
}
export interface Lines { lines: string[]; size: number; /** Something of it is not shown. */ cut: boolean }
/** Whole words, as many lines as needed up to `most`; what is left goes into the last one, cut. */
export function wrap(text: string, room: number, size: number, most: number): Lines {
  const words = text.split(/\s+/).filter(Boolean), lines: string[] = [];
  let i = 0;
  while (i < words.length && lines.length < most) {
    let l = words[i++]!;
    if (lines.length === most - 1) l = [l, ...words.slice(i)].join(' '), i = words.length;
    else while (i < words.length && textWidth(`${l} ${words[i]}`, size) <= room) l += ` ${words[i++]}`;
    lines.push(l);
  }
  const shown = lines.map(l => cut(l, room, size));
  return { lines: shown.length ? shown : [''], size, cut: shown.some((l, k) => l !== lines[k]) };
}
export const LINE = 1.18;
/** The largest letters from `big` down to `small` with which all of it is seen. `room`: the width left for that many lines. */
export function fitText(text: string, big: number, small: number, most: number, room: (lines: number, size: number) => number): Lines {
  for (let size = big; ; size = Math.max(small, size * 0.92)) {
    for (let n = 1; n <= most; n++) { const w = room(n, size); if (w <= 0) break; const l = wrap(text, w, size, n); if (!l.cut) return l; }
    if (size <= small) break;
  }
  let n = most;
  while (n > 1 && room(n, small) <= small * 2) n--;
  return wrap(text, Math.max(small, room(n, small)), small, n);
}
