// Layers of pictures, painted past React with each image of the piece.
import { createContext } from 'react';
import type { Layer } from '@artlux/ix-contracts';
import type { OutputsSide } from './room.ts';

export const OutputsContext = createContext<OutputsSide | undefined>(undefined);
export const urlOf = (side: OutputsSide | undefined, { picture: p }: Layer) => (p.kind === 'film' ? side?.picture?.({ kind: 'film', file: p.file, time: p.time }) : p.kind === 'image' ? side?.picture?.({ kind: 'image', file: p.file }) : undefined);
/** Where a Transform puts a picture that is `w` × `h` large. 1000 units are the height, counted from the middle, and z goes down (contracts, `Transform`). */
export function placeOf({ transform: t }: Layer, w: number, h: number): string {
  if (!t) return '';
  const m = (i: number) => t.m[i] ?? 0, k = h / 1000;
  return `translate(${w / 2 + m(12) * k}px, ${h / 2 + m(14) * k}px) matrix(${m(0)}, ${m(2)}, ${m(8)}, ${m(10)}, 0, 0) translate(${-w / 2}px, ${-h / 2}px)`;
}
/** Bottom first, one element for each. Behind a picture that is moved it is black, on the whole screen; `clear`: not on a strip, where its colour is seen. */
export function paintLayers(e: HTMLElement, layers: readonly Layer[], side: OutputsSide | undefined, clear = false): void {
  while (e.children.length > layers.length) e.lastChild!.remove();
  layers.forEach((l, i) => {
    const d = (e.children[i] ?? e.appendChild(document.createElement('i'))) as HTMLElement, p = l.picture, url = urlOf(side, l);
    const look = p.kind === 'fill' ? `rgb(${[p.colour.r, p.colour.g, p.colour.b].map(v => Math.round(v * 255)).join(' ')})` : url ? `center / contain no-repeat url("${url.replace(/["\\\n]/g, encodeURIComponent)}") #000` : '';
    const back = !clear && !!l.transform, inner = back ? ((d.firstElementChild ?? d.appendChild(document.createElement('i'))) as HTMLElement) : d;
    if (!back) d.firstElementChild?.remove(); else if (d.dataset.look !== 'back') { d.dataset.look = 'back'; d.style.background = '#000'; }
    if (inner.dataset.look !== look) { inner.dataset.look = look; inner.style.background = look; }
    d.style.opacity = String(l.opacity);
    if (l.transform || inner.style.transform) { inner.style.transformOrigin = '0 0'; inner.style.transform = l.transform ? placeOf(l, e.clientWidth, e.clientHeight) : ''; }
  });
}
