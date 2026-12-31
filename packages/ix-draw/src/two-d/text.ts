// Words on the sheet. They are laid out once for each text and font, at a size of 100, so a list of sizes or a moving size costs no layout.
import type { Value } from '@artlux/ix-contracts';
import type { Ctx, Maker } from '../api.ts';
import { moved, numbers, points, slice, stand, type Box } from './flat.ts';
import { Leaf, type Body } from './layer.ts';
import { firstOf, fromRight, signs } from './letters.ts';
import { stamp } from './paint.ts';
import { copies, inks, looked, places } from './shapes.ts';

const EM = 100, LINE = 1.15, USUAL = '"Segoe UI", "Helvetica Neue", Arial, sans-serif', FILE = /\.(ttf|otf|woff2?|ttc)$/i;
/** From the top of a capital to the lowest line: `base` is the first line of writing, 0 the middle of the block. */
interface Block { lines: { text: string; wide: number }[]; /** Its letters, once somebody asked for a part of them. */ signs?: string[][]; wide: number; base: number; high: number; deep: number; /** The height of a capital. */ cap: number }

let sheet: OffscreenCanvasRenderingContext2D | null = null;
const ruler = (font: string): OffscreenCanvasRenderingContext2D => { sheet ??= new OffscreenCanvas(1, 1).getContext('2d')!; sheet.font = font; sheet.textRendering = 'geometricPrecision'; return sheet; };
const there = new Map<string, boolean>();
/** The browser does not say if a font of the PC exists; it shows when letters are as wide as those of two very different other fonts. */
function exists(family: string): boolean {
  let yes = there.get(family);
  if (yes === undefined) { const w = (f: string) => ruler(`72px ${f}`).measureText('mmmmmmmmmmlliWQ@#1').width, q = JSON.stringify(family); yes = ['monospace', 'serif', 'sans-serif'].some(f => w(`${q}, ${f}`) !== w(f)); there.set(family, yes); }
  return yes;
}
function layout(text: string, font: string, wide: number): Block {
  const g = ruler(font), w = (s: string): number => g.measureText(s).width, lines: string[] = [];
  for (const whole of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (!(wide > 0) || w(whole) <= wide) { lines.push(whole); continue; }
    let line = '';
    for (const word of whole.split(/(?<=[ \t\u200b-])/)) {
      if (w((line + word).trimEnd()) <= wide) { line += word; continue; }
      if (line) lines.push(line.trimEnd()); line = '';
      // A word longer than the line is cut where it has to be: better than words that leave the picture.
      if (w(word.trimEnd()) > wide) for (const segment of signs(word)) { if (line && w(line + segment) > wide) { lines.push(line); line = ''; } line += segment; } else line = word;
    }
    lines.push(line.trimEnd());
  }
  const m = g.measureText('H'), cap = m.actualBoundingBoxAscent || EM * 0.7, deep = g.measureText('g').actualBoundingBoxDescent, step = EM * LINE, ls = lines.map(text => ({ text, wide: w(text) })), high = cap + step * (lines.length - 1);
  return { lines: ls, wide: Math.max(0, ...ls.map(l => l.wide)), base: cap - high / 2, high, deep, cap };
}

class Words extends Leaf { blocks = new Map<string, Block>(); font = ''; laid = 0; }
export const text: Maker<Words> = {
  use: 'artlux/text-2d@1', make: () => new Words(), gives: l => l,
  update(ctx: Ctx, l, i: Record<string, Value>) {
    l.stamp = stamp(); l.count = copies(ctx, i, ['Transform', 'At', 'Text', 'Size', 'Break', 'Part']); l.body = null; ctx.copies(l.count); if (!l.count) return;
    const want = typeof i.Font === 'string' ? i.Font.trim() : '', file = FILE.test(want), face = want && !file ? null : ctx.file<FontFace>(file ? want : null, 'font');
    if (want && !file && !exists(want)) ctx.problem(`The font "${want}" is not on this PC. Another one is used. Choose a font file of the project: it works on every PC.`);
    const family = `${face ? `${JSON.stringify(face.family.replace(/^["']|["']$/g, ''))}, ` : want && !file ? `${JSON.stringify(want)}, ` : ''}${USUAL}`;
    const kind = `${i.Italic === true ? 'italic ' : ''}${i.Bold === true ? '700' : want ? '400' : '600'} `, font = (px: number): string => `${kind}${px}px ${family}`;
    looked(l, i, font(EM) === l.font);
    if (font(EM) !== l.font) { l.font = font(EM); l.blocks.clear(); }
    const say = (v: Value | undefined): string => typeof v === 'string' ? v : typeof v === 'number' ? String(+v.toFixed(3)) : typeof v === 'boolean' ? v ? 'On' : 'Off' : '', texts = Array.isArray(i.Text) ? i.Text.map(say) : say(i.Text);
    const S = numbers(i.Size, 80, 0), B = numbers(i.Break, 0, 0), P = numbers(i.Part, 1, 0, 1), old = l.blocks, now = new Map<string, Block>(), at = points(i.At), t = places(i.Transform), side = i.Align === 'Left' ? 0 : i.Align === 'Right' ? 1 : 0.5;
    const cap = ruler(l.font).measureText('H').actualBoundingBoxAscent || EM * 0.7, blocks = Array.from({ length: l.count }, (_, k) => {
      const s = slice(S, k), w = s > 0 ? Math.round(slice(B, k) / s * cap * 100) / 100 : 0, x = slice(texts, k), key = `${w} ${x}`; let b = now.get(key) ?? old.get(key);
      if (!b) { b = layout(x, l.font, w); l.laid++; } now.set(key, b); return b;
    });
    // A part of the letters: each line keeps the place that it has when all is there.
    const seen = blocks.map((b, k) => { const p = slice(P, k); if (p >= 1) return b.lines.map(r => ({ text: r.text, x: 0 })); b.signs ??= b.lines.map(r => signs(r.text)); return firstOf(b.signs, p).map((text, n) => ({ text, x: text && fromRight(b.lines[n]!.text) ? b.lines[n]!.wide - ruler(l.font).measureText(text).width : 0 })); });
    l.blocks = now; l.inks = inks(ctx, i.Paint);
    l.place = Array.from({ length: l.count }, (_, k) => { const q = slice(at, k); return moved(stand(t, k), q.x, q.y); });
    const box = (k: number): Box => { const b = blocks[k]!, q = slice(S, k) / b.cap, x = -b.wide * side * q; return { x0: x, x1: x + b.wide * q, y0: -b.high / 2 * q, y1: b.high / 2 * q }; };
    // To choose a font takes longer than to write a word: once for all that have the same.
    let set = '';
    l.body = {
      begin: () => { set = ''; }, box, inside: (k, x, y) => { const b = box(k), d = blocks[k]!.deep * slice(S, k) / blocks[k]!.cap; return x >= b.x0 && x <= b.x1 && y >= b.y0 - d && y <= b.y1 + d; },
      spill: k => slice(S, k) * 0.8,
      write(g, k, fill, ox, oy) {
        const b = blocks[k]!, s = slice(S, k), q = s / b.cap, f = font(EM * q); if (!(s > 0)) return;
        if (f !== set) { set = f; g.font = f; g.textRendering = 'geometricPrecision'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; }
        seen[k]!.forEach((r, n) => { if (r.text) { const x = ox + (r.x - b.lines[n]!.wide * side) * q, y = oy + (b.base + n * EM * LINE) * q; if (fill) g.fillText(r.text, x, y); else g.strokeText(r.text, x, y); } });
      },
    } satisfies Body;
  },
};
