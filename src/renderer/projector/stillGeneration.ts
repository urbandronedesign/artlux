// WHICH PICTURES OF THIS OUTPUT ARE FINISHED STILLS — and the generation number each one is drawn under.
//
// The projector's draw loop skips the texture upload (and the 4xMSAA repaint) for a picture whose generation has not
// moved. Only pushed frames had one, so a still IMAGE was uploaded, mipmapped and redrawn on every vsync for nothing.
//
// THE RULE IS "WHEN IN DOUBT, NONE". A wrong "no" costs an upload; a wrong "yes" freezes a projector on an old
// picture. So only two things qualify, both for a surface whose picture is an IMAGE:
//   · the decoded ImageBitmap itself — immutable, one per decode. (An animated GIF or WebP is one too: content
//     sources decode with createImageBitmap, which takes the first frame, so no image moves in this app.)
//   · the 2D canvas holding a SLICE of one. The SAME canvas object is redrawn when the crop moves or the source
//     changes, so its identity proves nothing: the version names the source's decode, the rect and the size.
// A live bake, a codec frame, an effect, a shader (the UV checker) or a plugin source gets nothing.
//
// Pure and free of the DOM so scripts/test-still-generation.cjs can run it in Node.

export interface StillInput {
  surfaceType: string;          // the surface's own content type: 'IMAGE', or 'SLICE' of one
  sourceType: string;           // the type of the picture it shows (a slice's source)
  isBitmap: boolean;            // the drawable is an ImageBitmap
  isCanvas: boolean;            // the drawable is a 2D canvas (a slice's crop)
  generation: number | undefined; // surfaceMedia.getDrawableGeneration: one number per image decode
  sliceRect?: { x: number; y: number; w: number; h: number };
  width: number;
  height: number;
}

/** What the drawable's pixels depend on, or null when it is not certain to be a finished still. */
export function stillVersion(i: StillInput): string | null {
  // No generation = not decoded, replaced by a live bake, or unknowable.
  if (i.sourceType !== 'IMAGE' || i.generation === undefined) return null;
  if (!(i.width > 0 && i.height > 0)) return null; // a closed bitmap reports 0×0
  const size = `${i.generation}|${i.width}x${i.height}`;
  if (i.surfaceType === 'IMAGE') return i.isBitmap ? size : null;
  if (i.surfaceType !== 'SLICE' || !i.isCanvas) return null;
  const r = i.sliceRect;
  return r ? `${size}|${r.x},${r.y},${r.w},${r.h}` : size;
}

/**
 * The generation of (drawable, version): the same number while both stay, a new one when either changes.
 * Keyed by the OBJECT (weakly, so it holds no picture alive). NEGATIVE, from one counter: the pushed-frame counter
 * counts up from 0 and the GL class compares the two kinds against one another — a collision would skip an upload.
 */
export function createStillGenerations(): (drawable: object, version: string) => number {
  const seen = new WeakMap<object, { version: string; gen: number }>();
  let last = 0;
  return (drawable, version) => {
    const e = seen.get(drawable);
    if (e && e.version === version) return e.gen;
    const gen = --last;
    seen.set(drawable, { version, gen });
    return gen;
  };
}
