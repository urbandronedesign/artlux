// The small things of the page: signs, and how a size and a length are written.
import type { ContentItem, ContentKind } from '@artlux/ix-contracts';

/** The words of this system, as its own file manager says them. */
const WINDOWS = /^Win/.test(navigator.platform);
export const MAC = /^Mac/.test(navigator.platform), TRASH = WINDOWS ? 'recycle bin' : MAC ? 'Trash' : 'trash', SHOW = WINDOWS ? 'Show in Explorer' : MAC ? 'Show in Finder' : 'Show in its folder';

const SIGNS = {
  film: 'M2 3.500h12v9H2zM6.500 6l3.500 2-3.500 2z', image: 'M2 3h12v10H2zM2 11l3.500-3.500 3 3 2-2L14 12M10.500 6a.800.800 0 1 0 .100 0', scene: 'M8 1.800l5.500 3v6.400L8 14.200l-5.500-3V4.800zM2.500 4.800L8 8l5.500-3.200M8 8v6.200', model: 'M8 2l6 11H2zM8 2l2 11M8 2l-2.500 11', drawing: 'M2 12.500C4 3 12 13 14 3.500M1 11.500h2v2H1zM13 2.500h2v2h-2zM3 4.500h5M8 11.500h5', font: 'M2.500 13L7 3h1l4.500 10M4.300 9.500h6.400', live: 'M8 7a1 1 0 1 0 .010 0M5.200 10.800a4 4 0 0 1 0-5.600M10.800 5.200a4 4 0 0 1 0 5.600M3.300 12.700a6.600 6.600 0 0 1 0-9.400M12.700 3.300a6.600 6.600 0 0 1 0 9.400',
  sky: 'M8 5.500a2.500 2.500 0 1 0 .010 0M8 1.500v1.800M8 12.700v1.800M1.500 8h1.800M12.700 8h1.800M3.400 3.400l1.300 1.300M11.300 11.300l1.300 1.300M3.400 12.600l1.300-1.300M11.300 4.700l1.300-1.300',
  table: 'M2 3h12v10H2zM2 6.300h12M2 9.700h12M6 3v10',
  sound: 'M2 6h2.500L8 3v10l-3.500-3H2zM10.300 5.700a3.200 3.200 0 0 1 0 4.600M12.200 3.800a6 6 0 0 1 0 8.400',
  folder: 'M1.800 12.500v-9h4.500l1.500 2h6.400v7z', gone: 'M2 3.500h12v9H2zM8 5.500v3M8 10.200v.300', bring: 'M8 2v7.500M5 6.700l3 3 3-3M2.500 11v2.500h11V11', add: 'M1.800 12.500v-9h4.500l1.500 2h6.400v7zM8 7.500v3M6.500 9h3', small: 'M2.500 2.500h3v3h-3zM6.500 2.500h3v3h-3zM10.500 2.500h3v3h-3zM2.500 6.500h3v3h-3zM6.500 6.500h3v3h-3zM10.500 6.500h3v3h-3zM2.500 10.500h3v3h-3zM6.500 10.500h3v3h-3zM10.500 10.500h3v3h-3z', middle: 'M2.500 2.500h4.500v4.500H2.500zM9 2.500h4.500v4.500H9zM2.500 9h4.500v4.500H2.500zM9 9h4.500v4.500H9z', large: 'M2.500 3h11v10h-11z', list: 'M2.500 4h11M2.500 8h11M2.500 12h11', find: 'M7 2.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9M10.300 10.300l3.200 3.200', close: 'M4 4l8 8M12 4l-8 8', shut: 'M6 4l4 4-4 4', open: 'M4 6l4 4 4-4',
} as const;
export type SignName = keyof typeof SIGNS;
export const Sign = ({ of }: { of: SignName }) => <svg className="f-sign" viewBox="0 0 16 16" aria-hidden><path d={SIGNS[of]} /></svg>;

export const KIND: Record<ContentKind, string> = { film: 'Film', image: 'Image', drawing: 'Drawing', model: '3D model', scene: '3D scene', font: 'Font', sound: 'Sound', sky: 'Sky', table: 'Table' };
export const size = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : n < 1e9 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB` : `${(n / 1e9).toFixed(1)} GB`);
export const clock = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)), two = (n: number) => String(n).padStart(2, '0'), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; };
export const base = (file: string) => file.slice(file.lastIndexOf('/') + 1);
export const dir = (file: string) => file.slice(0, Math.max(0, file.lastIndexOf('/')));
/** A scene is a folder: a dot in its name is no ending. */
export const ending = (file: string, kind?: string) => { const b = base(file), i = b.lastIndexOf('.'); return kind === 'scene' || kind === 'folder' || i <= 0 ? '' : b.slice(i); };
export const about = (i: ContentItem) => [i.inside ?? KIND[i.kind], i.width && i.height ? `${i.width} × ${i.height}` : '', i.fps ? `${+i.fps.toFixed(2)} fps` : '', i.ms ? clock(i.ms) : '', i.sound === undefined ? '' : !i.sound ? 'No sound' : i.sound.wrong ? 'Sound that cannot be played' : `Sound: ${i.sound.inside}`, size(i.size)].filter(Boolean);
export const times = (n: number) => (n ? `used ${n}×` : 'not used');
/** What has no ending is the folder of a scene. */
export const guess = (file: string): ContentKind => (/\.(mp4|m4v|mov)$/i.test(file) ? 'film' : /\.(glb|gltf)$/i.test(file) ? 'model' : /\.(ttf|otf|ttc|woff2?)$/i.test(file) ? 'font' : /\.(wav|mp3|ogg|m4a|flac)$/i.test(file) ? 'sound' : /\.svg$/i.test(file) ? 'drawing' : /\.hdr$/i.test(file) ? 'sky' : /\.(csv|tsv)$/i.test(file) ? 'table' : /\.\w{2,4}$/.test(file) ? 'image' : 'scene');
/** What there is no small picture of: a sign stands for it. */
export const drawn = (kind: ContentKind) => kind === 'film' || kind === 'image' || kind === 'drawing' || kind === 'font';
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
