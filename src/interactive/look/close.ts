// The pictures that an assistant asks for one by one: a part of an output, the same place of a sketch beside it, a picture of the project, a path traced out of it. Only for main.ts of this page, which has no code of a piece in it.
import { compare, colourText, edges, palette, rgbOf } from '@artlux/ix-mcp/pixels';
import type { Compared, Differs, Pixels, Spot } from '@artlux/ix-mcp/pixels';
import { FIT_WORDS, fitting, WIDEST } from '@artlux/ix-mcp/eyes';
import type { Beside, Box, Fit, PictureAsk } from '@artlux/ix-mcp/eyes';
import { better, svgText, trace } from '@artlux/ix-mcp/trace';
import { kindOf, READ_MOST, short } from '@artlux/ix-scene/try-given';

/** A whole picture in the units of the assistant. `x`, `y`: its top left corner. */
export interface Frame { x: number; y: number; w: number; h: number; mm: boolean }
export const frameOf = (width: number, height: number, mm = false): Frame => (mm ? { x: 0, y: 0, w: width, h: height, mm } : { x: -500 * width / height, y: -500, w: 1000 * width / height, h: 1000, mm });
/** What is shown of it, and how large. `scale`: pixels for one unit. */
export interface Shot { frame: Frame; x: number; y: number; w: number; h: number; width: number; height: number; scale: number }
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
/** A part that hangs over the edge is cut there. `finest`: pixels for one unit that can really be drawn; finer than that would only be the same pixels, larger. */
export function shot(frame: Frame, part: Box | undefined, width: number, finest = Infinity): Shot {
  const b = part ? { ...part, /* Left out: in the shape of the picture. */ height: part.height || part.width * frame.h / frame.w } : { x: frame.x + frame.w / 2, y: frame.y + frame.h / 2, width: frame.w, height: frame.h }, x0 = clamp(b.x - b.width / 2, frame.x, frame.x + frame.w), y0 = clamp(b.y - b.height / 2, frame.y, frame.y + frame.h), x1 = clamp(b.x + b.width / 2, frame.x, frame.x + frame.w), y1 = clamp(b.y + b.height / 2, frame.y, frame.y + frame.h), w = x1 - x0, h = y1 - y0;
  if (w < 1e-3 || h < 1e-3) throw new Error(`This part lies outside of the picture: ${place(frame)}.`);
  const scale = Math.min(width / w, WIDEST / h, finest);
  return { frame, x: x0, y: y0, w, h, width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)), scale };
}
const n = (v: number, d = Math.abs(v) < 20 ? 1 : 0) => String(+v.toFixed(d));
const place = (f: { x: number; y: number; w: number; h: number; mm?: boolean }) => `x from ${n(f.x)} to ${n(f.x + f.w)}, y from ${n(f.y)} to ${n(f.y + f.h)}${f.mm ? ' mm' : ''}`;
export const boxText = (b: { x: number; y: number; w: number; h: number }) => `middle ${n(b.x + b.w / 2)}, ${n(b.y + b.h / 2)}, ${n(b.w)} wide, ${n(b.h)} high`;
/** So that one can count back from a pixel to the piece. */
export const shows = (s: Shot, name: string): string[] => [
  `${name}: ${place(s)}${s.frame.mm ? '' : ' (0, 0 is the middle, 1000 the height of the whole picture, y down)'}${s.w > s.frame.w * 0.999 && s.h > s.frame.h * 0.999 ? ': all of it' : ''}`,
  `Scale: one pixel is ${+(1 / s.scale).toPrecision(3)} ${s.frame.mm ? 'mm' : 'units'}: a place in the picture is x = ${n(s.x)} + ${+(1 / s.scale).toPrecision(3)} * pixels from the left, y = ${n(s.y)} + ${+(1 / s.scale).toPrecision(3)} * pixels from the top`];

export const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; return [c, g]; };
export const pixels = (c: HTMLCanvasElement): Pixels => { const d = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height); return { width: c.width, height: c.height, data: d.data }; };
/** Small enough for any model: PNG, which is exact, or else JPEG. */
export function packed(c: HTMLCanvasElement): string {
  const MOST = 1_900_000; let t = c.toDataURL('image/png');
  for (const q of [0.92, 0.8, 0.6]) { if (t.length <= MOST) break; t = c.toDataURL('image/jpeg', q); }
  return t.slice(t.indexOf(',') + 1);
}
export interface Picture { image: CanvasImageSource; width: number; height: number; /** A drawing: sharp at any size. */ free: boolean; film: boolean; end(): void }
/** A file as pixels. It is asked for by this page alone: no code of a piece hears of it. */
export async function picture(file: string, seconds = 0): Promise<Picture> {
  const r = await fetch(`./files/${encodeURIComponent(file)}`), name = short(file);
  if (r.status === 404) throw new Error(`There is no file "${name}" in this project.`);
  if (!r.ok) throw new Error(r.status === 415 ? `"${name}" is no picture, drawing or film.` : r.status === 413 ? `"${name}" is too large: more than ${READ_MOST / 1e6} MB.` : `"${name}" could not be read.`);
  const b = new Uint8Array(await r.arrayBuffer()), kind = kindOf(file, b); if (kind !== 'picture' && kind !== 'drawing' && kind !== 'film') throw new Error(`"${name}" is no picture, drawing or film.`);
  const url = URL.createObjectURL(new Blob([b as BlobPart], { type: kind === 'drawing' ? 'image/svg+xml' : kind === 'film' ? 'video/mp4' : '' })), end = () => URL.revokeObjectURL(url);
  const heard = (e: HTMLElement, yes: string, no: string) => new Promise<boolean>(q => { e.addEventListener(yes, () => q(true), { once: true }); e.addEventListener(no, () => q(false), { once: true }); setTimeout(q, 8000, false); });
  if (kind === 'film') {
    const v = document.createElement('video'), there = heard(v, 'loadeddata', 'error'); v.muted = true; v.preload = 'auto'; v.src = url;
    if (!await there) { end(); throw new Error(`"${name}" is a film that a browser cannot open, HAP for example: only the engine shows it.`); }
    const seeked = heard(v, 'seeked', 'error'); v.currentTime = clamp(seconds, 0.001, Math.max(0.001, v.duration - 0.05)); await seeked;
    return { image: v, width: v.videoWidth, height: v.videoHeight, free: false, film: true, end };
  }
  const i = new Image(), there = heard(i, 'load', 'error'); i.src = url; if (!await there) { end(); throw new Error(`"${name}" is no picture that can be opened.`); }
  if (kind === 'drawing') { const w = i.naturalWidth || 1000, h = i.naturalHeight || 1000; i.width = w; i.height = h; return { image: i, width: w, height: h, free: true, film: false, end }; }
  return { image: i, width: i.naturalWidth, height: i.naturalHeight, free: false, film: false, end };
}

/** Where a sketch lies over a picture, in the units of that picture. */
export function laid(p: Picture, frame: Frame, fit: Fit, part?: Box): { from: { x: number; y: number; w: number; h: number }; to: { x: number; y: number; w: number; h: number } } {
  const own = shot(frameOf(p.width, p.height), part, 100), k = p.height / 1000, from = { x: (own.x - own.frame.x) * k, y: (own.y - own.frame.y) * k, w: own.w * k, h: own.h * k }, s = fitting(fit, frame.w, frame.h, from.w, from.h), w = from.w * s, h = from.h * s;
  return { from, to: { x: frame.x + (frame.w - w) / 2, y: fit === 'top' ? frame.y : frame.y + (frame.h - h) / 2, w, h } };
}
/** The same place of the sketch, in the same pixels. */
function under(p: Picture, s: Shot, b: Beside): { c: HTMLCanvasElement; mask: Uint8Array; to: { x: number; y: number; w: number; h: number } } {
  const [c, g] = canvas(s.width, s.height), { from, to } = laid(p, s.frame, b.fit, b.part), kx = to.w / from.w * s.scale; g.save(); g.beginPath(); g.rect((to.x - s.x) * s.scale, (to.y - s.y) * s.scale, to.w * s.scale, to.h * s.scale); g.clip();
  g.drawImage(p.image, (to.x - s.x) * s.scale - from.x * kx, (to.y - s.y) * s.scale - from.y * kx, p.width * kx, p.height * kx); g.restore();
  const d = pixels(c).data, mask = new Uint8Array(c.width * c.height); for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4 + 3]! > 127 ? 1 : 0;
  return { c, mask, to };
}
const LOOK = 420, percent = (v: number) => (v < 0.01 && v > 0 ? 'less than 1 %' : `${Math.round(v * 100)} %`);
export const coloursText = (l: Compared['sketch']) => l.filter(m => m.share >= 0.005).map(m => `${colourText(m.colour)} ${percent(m.share)}`).join(', ');
const small = (c: HTMLCanvasElement, w: number, h: number) => { const [s, g] = canvas(w, h); g.drawImage(c, 0, 0, s.width, s.height); return s; };
const label = (g: CanvasRenderingContext2D, t: string, x: number, y: number) => { g.font = '14px sans-serif'; g.fillStyle = '#fff'; g.fillText(t, x, y); };

/** The piece and the sketch, in the way that was asked for, and what differs in numbers. */
export function beside(piece: HTMLCanvasElement, p: Picture, s: Shot, b: Beside): { c: HTMLCanvasElement; says: string[] } {
  const u = under(p, s, b), k = Math.min(1, LOOK / Math.max(s.width, s.height)), w = Math.max(1, Math.round(s.width * k)), h = Math.max(1, Math.round(s.height * k)), mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mask[y * w + x] = u.mask[Math.min(s.height - 1, Math.floor((y + 0.5) / k)) * s.width + Math.min(s.width - 1, Math.floor((x + 0.5) / k))]!;
  const says: string[] = [`Beside it "${short(b.file)}": ${b.fit === 'whole' && Math.abs(u.to.w - s.frame.w) + Math.abs(u.to.h - s.frame.h) < 1 ? 'it has the same shape' : FIT_WORDS[b.fit]}. It lies over ${place({ ...u.to, mm: s.frame.mm })}. One unit of the sketch is ${+(s.frame.mm ? u.to.h / 1000 : laid(p, s.frame, b.fit, b.part).to.h / (laid(p, s.frame, b.fit, b.part).from.h / p.height * 1000)).toPrecision(3)} here`];
  let c = piece, d: Compared | null = null;
  if (!mask.some(Boolean)) says.push('The sketch has nothing at this place: nothing to compare'); else {
    d = compare(pixels(small(u.c, w, h)), pixels(small(piece, w, h)), mask);
    const at = (q: Spot) => ({ x: s.x + (q.x - q.width / 2) * s.w, y: s.y + (q.y - q.height / 2) * s.h, w: q.width * s.w, h: q.height * s.h });
    const one = (q: Differs, i: number) => { if (!q.moved) return `${i + 1}. ${boxText(at(q))}: the sketch has ${colourText(q.sketch)}, the piece ${colourText(q.piece)}`; const a = at(q.moved.from), z = at(q.moved.to), dx = a.x + a.w / 2 - z.x - z.w / 2, dy = a.y + a.h / 2 - z.y - z.h / 2, colour = q.sketch; return `${i + 1}. a shape of about the same colour and size stands elsewhere: in the sketch ${boxText(a)}, in the piece ${boxText(z)}. To put it right: x ${dx < 0 ? '-' : '+'} ${n(Math.abs(dx))}, y ${dy < 0 ? '-' : '+'} ${n(Math.abs(dy))}. The sketch has ${colourText(colour)} here`; };
    says.push(`Colours of the sketch: ${coloursText(d.sketch)}`, `Colours of the piece: ${coloursText(d.piece)}`, d.list.length ? `They differ clearly in ${percent(d.share)} of what both show. This is no mark: paper, shade and lines of a drawing count too. The largest differences:` : `No clear difference is larger than a speck (${n(s.w / w * 3, 1)} ${s.frame.mm ? 'mm' : 'units'}). Smaller or fainter ones may be there: look at a smaller part`, ...d.list.map(one), ...(d.more ? [`and ${d.more} smaller ones: look at a part`] : []));
  }
  if (b.mark === 'outline') {
    const [o, g] = canvas(s.width, s.height), e = edges(pixels(u.c)), img = g.createImageData(o.width, o.height); for (let i = 0; i < e.length; i++) if (e[i] && u.mask[i]) img.data.set([255, 0, 200, 255], i * 4);
    g.putImageData(img, 0, 0); const [t, gg] = canvas(s.width, s.height); gg.drawImage(piece, 0, 0); gg.drawImage(o, 0, 0); c = t; says.push('In the picture: the piece, and the lines of the sketch over it in pink');
  } else if (b.mark === 'difference' && d) {
    const [o, g] = canvas(w, h), img = g.createImageData(w, h); for (let i = 0; i < d.map.length; i++) img.data.set(d.map[i] ? [255, 60, 40, 200] : [0, 0, 0, mask[i] ? 110 : 190], i * 4);
    g.putImageData(img, 0, 0); const [t, gg] = canvas(s.width, s.height); gg.filter = 'grayscale(1)'; gg.drawImage(piece, 0, 0); gg.filter = 'none'; gg.drawImage(o, 0, 0, s.width, s.height);
    d.list.forEach((q, i) => { const x = (q.x - q.width / 2) * s.width, y = (q.y - q.height / 2) * s.height; gg.strokeStyle = '#fff'; gg.lineWidth = 2; gg.strokeRect(x, y, q.width * s.width, q.height * s.height); label(gg, String(i + 1), x + 3, Math.max(14, y - 4)); }); c = t; says.push('In the picture: the piece in grey, in red where it differs from the sketch, with the numbers of the list');
  } else {
    // The way that leaves both larger.
    const tall = s.width >= s.height * 1.15, top = 22, k2 = Math.min(1, tall ? (WIDEST - 2 * top) / (2 * s.height) : (WIDEST - 8) / (2 * s.width)), W = Math.round(s.width * k2), H = Math.round(s.height * k2), [t, g] = canvas(tall ? W : 2 * W + 8, tall ? 2 * (H + top) : H + top);
    g.fillStyle = '#555'; g.fillRect(0, 0, t.width, t.height); const x2 = tall ? 0 : W + 8, y2 = tall ? H + top : 0; label(g, 'The sketch', 4, 16); label(g, 'The piece', x2 + 4, y2 + 16); g.drawImage(u.c, 0, top, W, H); g.drawImage(piece, x2, y2 + top, W, H); c = t;
    says.push(`In the picture: the sketch ${tall ? 'above' : 'on the left'}, the piece ${tall ? 'below' : 'on the right'}, both of the same place${k2 < 1 ? `, ${Math.round(k2 * 100)} % of the scale above` : ''}, each under a line of ${top} pixels with its name`);
  }
  return { c, says };
}

/** So many times larger at most: beyond that there is only blur. */
const GROW = 12;
export interface Shown { says: string[]; png?: string; width?: number; height?: number; refused?: string }
/** One picture of the project, or a path out of it. */
export async function pictureOf(o: PictureAsk): Promise<Shown> {
  const p = await picture(o.file, o.seconds);
  try {
    const frame = frameOf(p.width, p.height), name = `"${short(o.file)}"`, t = o.trace;
    if (!t) {
      /* A part of a few pixels is enlarged, softly: a model sees more in it so. */ const own = p.height / 1000, s = shot(frame, o.part, o.width, p.free ? Infinity : own * (o.part ? GROW : 1)), [c, g] = canvas(s.width, s.height), k = 1000 * s.scale; g.drawImage(p.image, (frame.x - s.x) * s.scale, (frame.y - s.y) * s.scale, frame.w * s.scale, k);
      return { says: [`${name}, ${p.free ? 'a drawing, sharp at any size' : `${p.width} x ${p.height} pixels${p.film ? `, a film, at ${n(o.seconds ?? 0, 2)} s` : ''}`}`, ...shows(s, 'Shown'), ...(!p.free && s.scale > own * 1.05 ? [`Enlarged ${n(s.scale / own, 1)} times: the file has only ${Math.round(s.w * own)} x ${Math.round(s.h * own)} pixels there, so it is soft`] : []), ...(s.width < o.width * 0.95 && !p.free && s.scale > own * 0.99 ? ['Smaller than you asked: the file has no more pixels there'] : []), `Main colours: ${coloursText(palette([pixels(c)], 8))}`], png: packed(c), width: c.width, height: c.height };
    }
    const colour = t.colour === undefined ? undefined : rgbOf(t.colour) ?? undefined, own = p.height / 1000, /* Few pixels: enlarged softly first. Between them the shades tell where the edge lies, so small letters stay whole. */ first = shot(frame, o.part, 1600, p.free ? Infinity : own), e = p.free ? 1 : clamp(1200 / Math.max(first.w * own, first.h * own), 1, 8), s = e > 1 ? shot(frame, o.part, 1600, own * e) : first, [c, g] = canvas(s.width, s.height); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(p.image, (frame.x - s.x) * s.scale, (frame.y - s.y) * s.scale, frame.w * s.scale, 1000 * s.scale);
    // From a pixel here to the units of the picture that the path is for.
    const to = t.onto ? frameOf(t.onto.width, t.onto.height, t.onto.table) : frame, l = t.onto ? laid(p, to, t.onto.fit) : null, k = l ? l.to.h / 1000 : 1, x = l ? l.to.x + (s.x - frame.x) * k : s.x, y = l ? l.to.y + (s.y - frame.y) * k : s.y;
    const r = trace(pixels(c), { ...(colour && { colour }), near: t.near, unit: k / s.scale, x, y, slack: t.detail * Math.max(1, e / 2), most: t.most });
    if (!r.list.length) return { says: [], refused: `Nothing to trace: ${colour ? `no area of ${name} has ${colourText(colour)} here. Its main colours are ${coloursText(palette([pixels(c)], 8))}. Take one of these, or a larger "near"` : 'this part has one colour only'}.` };
    if (r.long) return { says: [], refused: `This cannot be made shorter than ${r.letters} letters, and ${t.most} are the most. Trace a smaller part or one colour, or draw it anew: this drawing is not made of clear areas.` };
    const says = [`${name} traced${r.ground ? `, without the ground ${colourText(r.ground)}` : ''}: ${r.list.length} ${r.list.length === 1 ? 'path' : 'paths'}, ${r.letters} letters. Edges lie within about ${+(r.slack * k / s.scale).toPrecision(2)} ${to.mm ? 'mm' : 'units'} of the drawing`];
    if (t.as === 'svg') says.push(svgText(r, to.x, to.y, to.w, to.h)); else for (const q of r.list) says.push(`${colourText(q.colour)}: middle ${n(q.x, 1)}, ${n(q.y, 1)}, ${n(q.width, 1)} wide, ${n(q.height, 1)} high; ${q.pieces} ${q.pieces === 1 ? 'piece' : 'pieces'}${q.holes ? `, ${q.holes} ${q.holes === 1 ? 'hole' : 'holes'}` : ''}${q.specks ? `, ${q.specks} specks left out` : ''}\n  ${q.d}`);
    for (const q of r.list) { const why = better({ ...q, side: q.side / e, thick: q.thick / e }); if (why) says.push(`DRAW ANEW ${colourText(q.colour)} at ${n(q.x)}, ${n(q.y)}: ${why}. A path of your own, with a few smooth curves, will be shorter and look better`); }
    return { says };
  } finally { p.end(); }
}
