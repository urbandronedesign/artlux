// The small things of the editor: signs, a button, a size.
import { useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';
import type { Size } from './mapping.ts';
const SIGNS: Record<string, string> = {
  aim: 'M8 1v4M8 11v4M1 8h4M11 8h4M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5', shape: 'M3 4l10-1.5L14.5 13 2 11.5z', overlap: 'M1.5 3.5h8v9h-8zM6.5 3.5h8v9h-8z', match: 'M8 2a6 6 0 1 0 0 12zM8 2a6 6 0 0 1 0 12',
  mask: 'M8 2l5.500 4-2 7h-7l-2-7z', add: 'M8 3v10M3 8h10', eye: 'M1.500 8q6.500-9 13 0-6.500 9-13 0M8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4', shut: 'M1.500 8q6.500 6 13 0M4 10.500l-1 1.500M8 11v2M12 10.500l1 1.500', away: 'M4 4l8 8M12 4l-8 8', done: 'M3 8.500l3.500 3.500L13 4.500',
  free: 'M3 6q2-5 6-3t4 4-3 6-7-1q3-1 1-3-2-1-1-3', oval: 'M8 3.500a6.500 4.500 0 1 0 0 9 6.500 4.500 0 1 0 0-9', knife: 'M2 3h12v10H2zM4.500 15l7-14', points: 'M4 4.500l8-1 1 8-9 1zM3 3.500h2v2H3zM11 2.500h2v2h-2zM12 10.500h2v2h-2zM3 11.500h2v2H3z',
  keep: 'M2 3h12v10H2zM8 5.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5', cut: 'M2 3h12v10H2zM6 6l4 4M10 6l-4 4',
  up: 'M8 12.500V4M4.500 7.500L8 4l3.500 3.500', down: 'M8 3.500V12M4.500 8.500L8 12l3.500-3.500',
  screen: 'M1.500 3h13v8.500h-13zM5.500 14h5',
  slice: 'M4.500 1v10.500H15M1 4.500h10.500V15', split: 'M2 3h12v10H2zM8 3v10', copy: 'M2 2.500h8.500v8H2zM5.500 10.500v3H14v-8h-3.500', size: 'M2 3h12v10H2zM5 10V7.500M5 10h2.500M11 6v2.500M11 6H8.500', spread: 'M1.500 4h6v8h-6zM8.500 4h6v8h-6zM4.500 1.500v1M11.500 1.500v1', fill: 'M2 3h12v10H2zM5 6l-2-2M11 6l2-2M5 10l-2 2M11 10l2 2', turn: 'M13 8a5 5 0 1 1-1.800-3.800M13 2.500v3h-3', flip: 'M8 2v12M6 4.500L1.500 12H6zM10 4.500l4.500 7.500H10z', flop: 'M2 8h12M4.500 6L12 1.500V6zM4.500 10l7.500 4.500V10z',
  corners: 'M2.5 5V2.5H5M11 2.5h2.5V5M13.5 11v2.5H11M5 13.5H2.5V11', curve: 'M2 4q6-3 12 0v8q-6 3-12 0zM8 2.5v11M2 8q6-1 12 0', reset: 'M3 8a5 5 0 1 0 1.8-3.8M3 2.5v3h3', name: 'M2 3.5h12v9H2zM5 8h6',
  grid: 'M2 3h12v10H2zM6 3v10M10 3v10M2 8h12', blend: 'M2 3h12v10H2zM9 3v10M9 6l3-3M9 9.5l5-5M9 13l5-5', focus: 'M8 3a5 5 0 1 0 0 10A5 5 0 0 0 8 3M8 6.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3', grey: 'M2 13V11h3V8.500h3V6h3V3h3v10z', bars: 'M2 3h12v10H2zM5 3v10M8 3v10M11 3v10', checker: 'M3 3h5v5H3zM8 8h5v5H8z', white: 'M2 3h12v10H2z', black: 'M2 3h12v10H2zM2 13L14 3', file: 'M4 1.500h5l3 3v10H4zM9 1.500v3h3',
};
export const Sign = ({ of }: { of: string }) => <svg className="m-sign" viewBox="0 0 16 16" aria-hidden><path d={SIGNS[of]} /></svg>;
export const Bt = ({ sign, word, on, off, act, title, main }: { /** What the dialog is for. */ main?: boolean; sign: string; word: string; on?: boolean; off?: boolean; act(): void; title?: string }) =>
  <button type="button" className={`m-bt${on ? ' on' : ''}${main ? ' m-main' : ''}`} aria-pressed={on} disabled={off} title={title ?? word} onClick={act}><Sign of={sign} /><span className="m-w">{word}</span></button>;
/** As large as it fits, with room around it so that a point on its edge can be taken. */
export function useFit(stage: RefObject<HTMLElement | null>, size: Size, on = true): { w: number; h: number } {
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const e = stage.current; if (!e) return;
    const fit = () => { const w = Math.max(0, e.clientWidth - 28), h = Math.max(0, e.clientHeight - 28), k = Math.min(w / size.width, h / size.height); setBox({ w: Math.floor(size.width * k), h: Math.floor(size.height * k) }); };
    const o = new ResizeObserver(fit); o.observe(e); fit();
    return () => o.disconnect();
  }, [size.width, size.height, on]);
  return box;
}
