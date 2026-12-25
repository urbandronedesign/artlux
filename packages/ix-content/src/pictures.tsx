// The small pictures: only of what is in sight, the newest wish first, two at a time. Behind `side.picture` one decoder makes them for the whole app, and the films that play need it more.
import { createContext, useContext, useEffect, useState } from 'react';
import type { ContentItem, ContentSide } from '@artlux/ix-contracts';
import { drawn } from './parts.tsx';

const AT_ONCE = 2, KEEP = 600, /** Scrolled past: not worth a picture. */ REST_MS = 60, /** Places on a film that the mouse can wind to. */ PLACES = 12;
interface Wish { key: string; file: string; at: number | undefined; who: Set<(url: string | null) => void> }
export function createPictures(side: ContentSide) {
  const made = new Map<string, string | null>(), wishes = new Map<string, Wish>();
  let busy = 0;
  const run = () => {
    while (busy < AT_ONCE && wishes.size) {
      const w = [...wishes.values()].at(-1)!;
      wishes.delete(w.key); busy++;
      void side.picture(w.file, w.at).catch(() => null).then(url => {
        busy--;
        // None now may be one later: the film was still being copied. So a null is not kept for ever, only while it is in sight.
        if (url !== null) { made.set(w.key, url); if (made.size > KEEP) made.delete(made.keys().next().value!); }
        for (const f of w.who) f(url);
        run();
      });
    }
  };
  return {
    has: (key: string) => made.get(key) ?? null,
    want(key: string, file: string, at: number | undefined, f: (url: string | null) => void): () => void {
      const had = made.get(key);
      if (had !== undefined) { made.delete(key); made.set(key, had); f(had); return () => {}; }
      const w = wishes.get(key) ?? { key, file, at, who: new Set() };
      wishes.delete(key); wishes.set(key, w); w.who.add(f);
      queueMicrotask(run);
      return () => { w.who.delete(f); if (!w.who.size && wishes.get(key) === w) wishes.delete(key); };
    },
  };
}
export type Pictures = ReturnType<typeof createPictures>;
export const PicturesContext = createContext<Pictures | null>(null);
/** `place`: 0 to 1 on a film; null: the picture it is known by. The one before stays until the new one is there, but never that of another file. */
export function usePicture(item: ContentItem | null, place: number | null): string | null {
  const pictures = useContext(PicturesContext), file = item && drawn(item.kind) ? item.file : null, version = item ? `${file} ${item.size}/${item.modified}` : '';
  const at = place === null || !item?.ms ? undefined : ((Math.min(PLACES - 1, Math.floor(place * PLACES)) + 0.5) / PLACES) * item.ms, key = at === undefined ? version : `${version} ${Math.round(at)}`;
  const [got, setGot] = useState<{ version: string; url: string | null }>({ version: '', url: null });
  useEffect(() => {
    if (!pictures || file === null) return;
    const put = (url: string | null) => setGot(g => (url === null && g.version === version ? g : { version, url }));
    const now = pictures.has(key);
    if (now) { put(now); return; }
    let off: (() => void) | undefined;
    const due = setTimeout(() => { off = pictures.want(key, file, at, put); }, REST_MS);
    return () => { clearTimeout(due); off?.(); };
  }, [pictures, key]);
  return pictures?.has(key) ?? (got.version === version ? got.url : null);
}
