// The small copy of a picture that a model may see: 1600 pixels at most, and written anew, so nothing of the place, the date or the camera is in it. The picture itself does not leave this PC.
import { useEffect, useRef, useState } from 'react';
import type { Chip } from '../preload/given.ts';

const LONGEST = 1600, MOST = 3.5e6;
export interface Small { jpeg: Uint8Array; /** For the chip. */ url: string }
/** Null: it is no picture that can be read here. */
async function small(id: string): Promise<Small | null> {
  const bytes = await window.ix.chatPicture(id); if (!bytes) return null;
  // Turned as the phone was held.
  const b = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>]), { imageOrientation: 'from-image' }).catch(() => null); if (!b) return null;
  try {
    const k = Math.min(1, LONGEST / Math.max(b.width, b.height)), c = new OffscreenCanvas(Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k))), g = c.getContext('2d')!;
    // Lines without a ground would be black on black.
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, c.width, c.height);
    for (const quality of [0.88, 0.6]) { const out = await c.convertToBlob({ type: 'image/jpeg', quality }); if (out.size <= MOST) return { jpeg: new Uint8Array(await out.arrayBuffer()), url: URL.createObjectURL(out) }; }
    return null;
  } finally { b.close(); }
}
/** The small copies of the pictures that wait. */
export function useShown(chips: readonly Chip[]): { url: (id: string) => string | undefined; of: (chips: readonly Chip[]) => Promise<{ id: string; jpeg: Uint8Array }[]> } {
  const all = useRef(new Map<string, { copy: Promise<Small | null>; url?: string }>()), [, drawn] = useState(0), /** One after the other: a folder of photos would fill the memory. */ turn = useRef<Promise<unknown>>(Promise.resolve()), ids = chips.filter(c => c.sees).map(c => c.id).join(' ');
  const get = (id: string) => { let e = all.current.get(id); if (!e) { const x: { copy: Promise<Small | null>; url?: string } = { copy: turn.current.then(() => (all.current.get(id) === x ? small(id) : null)).catch(() => null) }; turn.current = x.copy; e = x; all.current.set(id, x); void x.copy.then(s => { if (!s) return; if (all.current.get(id) !== x) { URL.revokeObjectURL(s.url); return; } x.url = s.url; drawn(n => n + 1); }); } return e; };
  useEffect(() => { const now = ids.split(' ').filter(Boolean); for (const id of now) get(id); for (const [id, e] of all.current) if (!now.includes(id)) { if (e.url) URL.revokeObjectURL(e.url); all.current.delete(id); } }, [ids]);
  useEffect(() => { const m = all.current; return () => { for (const e of m.values()) if (e.url) URL.revokeObjectURL(e.url); m.clear(); }; }, []);
  return { url: id => all.current.get(id)?.url, of: async l => (await Promise.all(l.filter(c => c.sees).map(async c => { const s = await get(c.id).copy; return s ? [{ id: c.id, jpeg: s.jpeg }] : []; }))).flat() };
}
