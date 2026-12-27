// What pictures and models cost on the graphics card. One formula and one wording for the app, the canvas and the assistants. A small jpg says nothing about it: on the card a picture is never packed.
/** Bytes. Four for each pixel, and a third more for its smaller copies. */
export const cardBytes = (width: number, height: number): number => Math.round(width * height * 4 * 4 / 3);
/** `50 MB`, `0.3 MB`: a million bytes each. */
export const cardText = (bytes: number): string => { const m = bytes / 1e6; return `${m >= 10 ? Math.round(m) : m >= 0.1 ? +m.toFixed(1) : bytes > 0 ? 0.1 : 0} MB`; };
/** For all pictures of a piece together. More is no fault, only a sign to look at. */
export const CARD_BUDGET = { normal: 300e6, large: 600e6 } as const;
/** How many pixels a square picture needs on a thing that is `px` large: a half more, because it goes around the thing, then the next size that is usual. */
export const enoughFor = (px: number): number => { let n = 256; while (n < px * 1.5 && n < 4096) n *= 2; return n; };

export interface PictureWeight { /** The same for two pictures that are the same: they lie on the card once. */ key: string; width: number; height: number; /** With real light (.hdr): twice the bytes. */ hdr?: true }
export const pictureBytes = (p: Pick<PictureWeight, 'width' | 'height' | 'hdr'>): number => cardBytes(p.width, p.height) * (p.hdr ? 2 : 1);
export interface Weight { /** Of a model. */ triangles?: number; /** Of a model: in how many pieces it is drawn. */ pieces?: number; /** Of a model: its longest side in metres, as it was made. Absent: not known, as with bones. */ size?: number; /** It has bones or shapes that change. */ moves?: true; pictures: PictureWeight[] }
/** Of several files together, each picture once. */
export function cardSum(l: Iterable<Weight>): number { const all = new Map<string, number>(); for (const w of l) for (const p of w.pictures) all.set(p.key, pictureBytes(p)); return [...all.values()].reduce((a, b) => a + b, 0); }
/** `gull.glb: 409 triangles, pictures 50 MB on the card`. */
export const weightText = (name: string, w: Weight): string => `${name}: ${w.triangles === undefined ? '' : `${String(w.triangles).replace(/\B(?=(\d{3})+$)/g, ',')} ${w.triangles === 1 ? 'triangle' : 'triangles'}, `}${w.pictures.length ? `${w.triangles === undefined ? '' : w.pictures.length === 1 ? 'picture ' : 'pictures '}${cardText(cardSum([w]))} on the card` : 'no pictures'}`;
