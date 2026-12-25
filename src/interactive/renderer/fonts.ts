// A font of this PC, brought into the project with one click. The browser hands over the file itself (Local Font Access): no path is guessed, and it asks only on a click.
// Nothing had to be opened for it: Electron asks `setPermissionCheckHandler`, which lets this window through and no other page (main/page.ts).
import type { Done, PcFace } from '@artlux/ix-contracts';

export interface Face { family: string; fullName: string; postscriptName: string; style: string; blob(): Promise<Blob> }
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const BOLD = /\b(bold|gras|negrita|negreta|grassetto|fett|halvfet|vet)\b/i, NOT_BOLD = /semi|demi|extra|ultra/i, SLANT = /italic|oblique|italique|cursiva|corsivo|kursiv/i, PLAIN = /^(regular|normal|book|roman|standard)$/i;
/** The one that the browser takes for this name now, and which of the two buttons it makes needless: a letter that is bold in the file would else be thickened twice. */
export function pickFace(all: readonly Face[], name: string, bold: boolean, italic: boolean): { face: Face; bold: boolean; italic: boolean } | null {
  const l = all.filter(f => same(f.family, name)).map(face => ({ face, bold: BOLD.test(face.style) && !NOT_BOLD.test(face.style), italic: SLANT.test(face.style) }));
  // What is wanted counts most, then the plain one before Light, Black and the like.
  const best = l.map(f => ({ ...f, good: (f.bold === bold ? 4 : 0) + (f.italic === italic ? 4 : 0) + (f.bold || PLAIN.test(f.face.style) || (f.italic && !/light|thin|black|semi|medium/i.test(f.face.style)) ? 2 : 0) })).sort((a, b) => b.good - a.good)[0];
  if (best) return { face: best.face, bold: best.bold && bold, italic: best.italic && italic };
  const face = all.find(f => same(f.fullName, name) || same(f.postscriptName, name));
  return face ? { face, bold: false, italic: false } : null;
}
const HOW = 'Import the font file on the page Content instead.';
export async function fontOfPc(session: number, name: string, bold: boolean, italic: boolean): Promise<Done<PcFace>> {
  const ask = (window as { queryLocalFonts?: () => Promise<Face[]> }).queryLocalFonts;
  if (!ask) return { ok: false, reason: `This PC does not hand over its fonts. ${HOW}` };
  try {
    const f = pickFace(await ask.call(window), name, bold, italic);
    if (!f) return { ok: false, reason: `"${name}" is not on this PC. ${HOW}` };
    const bytes = new Uint8Array(await (await f.face.blob()).arrayBuffer()), r = await window.ix.content.font(session, { name: f.bold || f.italic ? `${f.face.family} ${[f.bold && 'Bold', f.italic && 'Italic'].filter(Boolean).join(' ')}` : name, postscript: f.face.postscriptName, bytes });
    // A file with all its weights is read as the plain one: Bold stays on.
    return r.ok ? { ok: true, file: r.file, bold: f.bold && !r.varies, italic: f.italic && !r.varies } : r;
  } catch (e) { console.warn('[font]', e); return { ok: false, reason: `"${name}" cannot be copied. ${HOW}` }; }
}
let made = 0;
const faceOf = async (bytes: Uint8Array): Promise<FontFace | null> => { const f = new FontFace(`ix sample ${++made}`, bytes.slice().buffer); try { return await f.load(); } catch { return null; } };
/** Main reads the file and cannot know if this browser takes it. */
export const tryFonts = (): void => window.ix.content.onFontTry(({ n, font }) => void faceOf(font).then(f => window.ix.content.fontTried(n, f !== null)));
/** What one sees of a font in a list. Null: it is no font. */
export async function sample(bytes: Uint8Array): Promise<ImageBitmap | null> {
  const f = await faceOf(bytes);
  if (!f) return null;
  document.fonts.add(f);
  try {
    const c = new OffscreenCanvas(320, 180), g = c.getContext('2d')!;
    g.font = `100px "${f.family}"`; g.textAlign = 'center'; g.fillStyle = '#e6e8ec';
    const m = g.measureText('Aa'), high = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, wide = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, k = high > 0 && wide > 0 ? Math.min(1.1, 130 / high, 280 / wide) : 1;
    g.setTransform(k, 0, 0, k, 160, 90); g.fillText('Aa', 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    return c.transferToImageBitmap();
  } finally { document.fonts.delete(f); }
}
