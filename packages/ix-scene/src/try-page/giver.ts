// The page around the frame with the code asks for files here, and gives them on: pictures only as pixels.
import { isReference } from '@artlux/ix-contracts';
import { GIVE_MOST, kindOf, NOT_GIVEN, short, TOO_MUCH } from './given.ts';
import type { Given } from './given.ts';

const MOST = 2560;
/** Only its pixels, drawn again here: what a camera wrote beside them (the place, the name) stays outside, and so does the text of a drawing. */
async function pixels(file: string, b: Uint8Array, kind: Given): Promise<Uint8Array> {
  const url = URL.createObjectURL(new Blob([b as BlobPart], { type: kind === 'drawing' ? 'image/svg+xml' : '' })), i = new Image();
  try {
    await new Promise<void>((yes, no) => { i.onload = () => yes(); i.onerror = () => no(new Error(`"${short(file)}" is no image a browser can show.`)); i.src = url; });
    const w0 = i.naturalWidth || 1024, h0 = i.naturalHeight || 1024, k = Math.min(1, MOST / Math.max(w0, h0)), w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k)), c = new OffscreenCanvas(w, h);
    c.getContext('2d')!.drawImage(i, 0, 0, w, h);
    const png = await c.convertToBlob();
    if (!/\.svg$/i.test(file)) return new Uint8Array(await png.arrayBuffer());
    // Who asks for a drawing opens it as one: this one holds nothing but the pixels.
    const data = await new Promise<string>((yes, no) => { const r = new FileReader(); r.onload = () => yes(r.result as string); r.onerror = () => no(new Error('It could not be read.')); r.readAsDataURL(png); });
    return new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><image width="${w}" height="${h}" href="${data}"/></svg>`);
  } finally { URL.revokeObjectURL(url); }
}
/** For the page around the frame with the code. `told`: all that is tried, as text. A file that it does not name in full is not given, so whoever reads the code sees which ones it takes. */
export function createGiver(told: string) {
  // Each file is read once, and one after the other: a loop in the code that asks a thousand times costs one.
  const had = new Map<string, Promise<Uint8Array>>();
  let line: Promise<unknown> = Promise.resolve(), given = 0;
  const read = async (file: string): Promise<Uint8Array> => {
    const name = file.slice(file.lastIndexOf('/') + 1);
    // A sketch is only looked at beside the piece. No code gets one, or it could paint it on a screen.
    if (isReference(file)) throw new Error(`"${short(file)}" is a sketch to build from: no node and no code can use it.`);
    if (!told.includes(name) && !told.includes(JSON.stringify(name).slice(1, -1))) throw new Error(`"${short(file)}" is not given to a test: write its whole name in the code or in the node.`);
    const r = await fetch(`./files/${encodeURIComponent(file)}`);
    if (r.status === 415) throw new Error(NOT_GIVEN(file));
    if (r.status === 504) throw new Error(`"${short(file)}" could not be read in 15 seconds.`);
    if (r.status === 413) throw new Error(TOO_MUCH);
    if (!r.ok) throw new Error(`There is no file "${file.replace(/^assets\//, '').slice(0, 200)}" in the assets of this project.`);
    const b = new Uint8Array(await r.arrayBuffer()), kind = kindOf(file, b);
    if (!kind) throw new Error(NOT_GIVEN(file));
    return kind === 'picture' || kind === 'drawing' ? pixels(file, b, kind) : b;
  };
  return (file: string): Promise<Uint8Array> => {
    const turn = line.then(async () => {
      let h = had.get(file);
      if (!h) had.set(file, h = read(file));
      const b = await h;
      if ((given += b.length) > GIVE_MOST) throw new Error(TOO_MUCH);
      // A copy: who gets it may give it away.
      return b.slice();
    });
    line = turn.catch(() => {});
    return turn;
  };
}
/** The files that a piece names: in its nodes, and between quotes in its code. */
export function namesIn(x: unknown, into = new Set<string>()): string[] {
  if (typeof x === 'string') { if (/^assets\//.test(x)) into.add(x); else for (const m of x.matchAll(/(["'`])([^"'`\n]{1,200}\.\w{2,5})\1/g)) into.add(`assets/${m[2]!.replace(/^assets\//, '')}`); }
  else if (typeof x === 'object' && x !== null) for (const v of Object.values(x)) namesIn(v, into);
  return [...into];
}
