// A large photo for ix-draw, as an ImageBitmap: the card can take that one in pieces (ix-draw core/send.ts). An `<img>` it takes only
// whole, and the browser unpacks all of it inside that one call: an image of the show stands still for a tenth of a second.
import * as THREE from 'three';

/** The card gets no flip for a bitmap, so it is made upside down here. `colour`: what to do with a colour profile, as for the `<img>`. */
export interface Upright { bytes: Uint8Array; orientation: 'flipY' | 'from-image'; colour: 'none' | 'default' }

/**
 * What to decode, and how, so that the bitmap lies as `flipY` lays the picture on the card. Null: this file is left as it was.
 * Chromium spoils one column of a photo that its camera turned by a quarter, when `flipY` comes on top. So the turn the file asks for
 * is changed to the one that has the flip in it. A PNG or a WEBP that says a turn of its own is rare, and stays as it was.
 * A colour profile: the card leaves it out for an `<img>`, but a photo that its camera turned is drawn anew by the browser, profile and all.
 */
export function upsideDown(bytes: Uint8Array, ext: string): Upright | null {
  // What a camera or a program wrote there may be cut off or wrong. The browser shows such a photo all the same, so it goes as before.
  try { return read(bytes, ext); } catch { return null; }
}
function read(bytes: Uint8Array, ext: string): Upright | null {
  const is = (at: number, word: string) => [...word].every((c, i) => bytes[at + i] === c.charCodeAt(0)), d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const plain: Upright = { bytes, orientation: 'flipY', colour: 'none' };
  if (ext === 'png') { for (let i = 8; i + 8 <= bytes.length; i += 12 + d.getUint32(i)) if (is(i + 4, 'eXIf')) return null; return plain; }
  if (ext === 'webp') { for (let i = 12; i + 8 <= bytes.length; i += 8 + d.getUint32(i + 4, true) + (d.getUint32(i + 4, true) & 1)) if (is(i, 'EXIF')) return null; return plain; }
  if (ext !== 'jpg' && ext !== 'jpeg') return null;
  // The parts before the picture itself: `FF kind length`.
  for (let i = 2; i + 4 <= bytes.length && bytes[i] === 0xff && bytes[i + 1] !== 0xda; i += 2 + d.getUint16(i + 2)) {
    if (bytes[i + 1] !== 0xe1 || !is(i + 4, 'Exif')) continue;
    const tiff = i + 10, le = is(tiff, 'II'), list = tiff + d.getUint32(tiff + 4, le);
    for (let k = 0; k < d.getUint16(list, le); k++) {
      const at = list + 2 + k * 12;
      if (d.getUint16(at, le) !== 0x112) continue;
      const turn = d.getUint16(at + 8, le);
      if (turn < 2 || turn > 8) return plain;
      if (turn < 5) return { ...plain, colour: 'default' };
      const copy = bytes.slice(); new DataView(copy.buffer).setUint16(at + 8, 13 - turn, le);
      return { bytes: copy, orientation: 'from-image', colour: 'default' };
    }
  }
  return plain;
}

/** Large enough to be worth it, and not so large that three.js would have to make it smaller first. */
export const large = (w: number, h: number): boolean => w * h * 4 > 2e6 && Math.max(w, h) <= 8192;

/**
 * A texture of its own for ix-draw: the code of a scene keeps the `<img>`, which it may turn or draw on a canvas.
 * The bitmap lives until the card has it (48 MB for a photo of 12 million points). Then the texture has the `<img>` again, for whoever
 * needs it once more, and for a canvas (`userData.upright`).
 */
export async function photo(e: HTMLImageElement, of: Upright, type: string): Promise<{ texture: THREE.Texture; close(): void }> {
  let bitmap: ImageBitmap | null = await createImageBitmap(new Blob([of.bytes as Uint8Array<ArrayBuffer>], { type }), { imageOrientation: of.orientation, premultiplyAlpha: 'none', colorSpaceConversion: of.colour });
  const texture = new THREE.Texture<HTMLImageElement | ImageBitmap>(bitmap), free = () => { bitmap?.close(); bitmap = null; };
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; texture.userData.upright = e; texture.needsUpdate = true;
  // three.js calls it too when it only makes room on the card (`dataReady` false).
  texture.onUpdate = () => { if (!texture.source.dataReady) return; texture.onUpdate = null; texture.source.data = e; free(); };
  return { texture, close() { texture.dispose(); free(); } };
}
