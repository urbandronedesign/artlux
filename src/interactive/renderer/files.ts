// How this window gets the files in `assets/` of a project, by its session: for the page of the table, for the pictures, and why one cannot be shown.
import type { FileKind, FilesSide } from '@artlux/ix-canvas';
import { foldersOf } from '@artlux/ix-contracts';
import type { LinkFiles } from '@artlux/ix-scene/table-link';
import { ENDS } from '../preload/bridge.ts';
import { createThumbs } from './thumbs.ts';
import type { Thumbs } from './thumbs.ts';

/** What is not there is said on its node, so the reason goes on as it is. */
export const filesOf = (session: number): LinkFiles => ({
  read: async f => { const r = await window.ix.asset('read', session, f); if (!r.ok) throw new Error(r.reason); return r.is; },
  list: async f => { const r = await window.ix.asset('list', session, f); if (!r.ok) throw new Error(r.reason); return r.is; },
});
/** How often each file, or a folder above it, has changed. The browser keeps what it has once loaded under one name, so another version needs another one. */
const ages = new Map<string, number>();
export const aged = (session: number, files: readonly string[]) => { for (const f of files) { const k = `${session}/${f}`; ages.set(k, (ages.get(k) ?? 0) + 1); } };
const ageOf = (session: number, f: string) => { let n = 0; if (ages.size) for (let i = f.length; i > 0; i = f.lastIndexOf('/', i - 1)) n += ages.get(`${session}/${f.slice(0, i)}`) ?? 0; return n; };
/** Is it one of these, or in one of these folders? */
export const among = (f: string, changed: readonly string[]) => changed.some(c => f === c || f.startsWith(`${c}/`));
export const urlOf = (session: number) => (f: string): string | null => { if (!f.startsWith('assets/')) return null; const n = ageOf(session, f); return `app://project/${session}/${f.split('/').map(encodeURIComponent).join('/')}${n ? `?v=${n}` : ''}`; };
export const whyOf = (session: number) => async (f: string): Promise<string> => { const r = await window.ix.asset('look', session, f); return r.ok ? r.is : r.reason; };

/** What the pages of the pucks can show too, although no screen plays it. */
const MORE: Record<Exclude<FileKind, 'folder'>, readonly string[]> = { film: [], image: ['svg', 'gif', 'avif'], drawing: [], model: [], scene: [], font: [], sound: [], sky: [], table: [] };
/** A scene is a folder, and what lies in it belongs to it: its textures are no images to choose. */
export function fitting<T extends { file: string }>(all: readonly T[], kind: FileKind): T[] {
  const scenes = all.filter(f => /^assets\/.+\/scene\.json$/.test(f.file)).map(f => f.file.slice(0, -'scene.json'.length));
  if (kind === 'scene') return all.filter(f => f.file.endsWith('/scene.json') && scenes.includes(f.file.slice(0, -'scene.json'.length))).map(f => { const { size: _, ...rest } = f as T & { size?: number }; return { ...rest, file: f.file.slice(0, -'/scene.json'.length) } as unknown as T; });
  if (kind === 'folder') return Object.values(foldersOf(all.filter(f => !scenes.some(s => f.file.startsWith(s))).map(f => f.file))).map(l => ({ file: l[0]!.slice(0, l[0]!.lastIndexOf('/')) }) as T);
  const ends = [...ENDS[kind], ...MORE[kind]];
  return all.filter(f => ends.includes(f.file.split('.').at(-1)!.toLowerCase()) && !scenes.some(s => f.file.startsWith(s)));
}
/** To choose from. `own`: of the open project, which may get new ones; the help has only its own. */
export function filesSide(session: number, own?: { onChange: (f: (files: string[]) => void) => () => void }): FilesSide & { thumbs: Thumbs; stop(): void } {
  const thumbs = createThumbs(urlOf(session), whyOf(session)), off = own?.onChange(thumbs.changed);
  const side = { thumbs, about: async f => { const film = ENDS.film.includes(f.split('.').at(-1)!.toLowerCase()), [is, sound] = await Promise.all([thumbs.about(f), film ? window.ix.filmSound(session, f).catch(() => undefined) : undefined]); return { ...is, ...(sound !== undefined && { sound: sound && { ...(sound.inside && { inside: sound.inside }), ...(sound.wrong && { wrong: sound.wrong }) } }) }; }, thumb: thumbs.thumb, stop() { off?.(); thumbs.stop(); }, url: urlOf(session), list: async kind => { const r = await window.ix.asset('files', session, ''); if (!r.ok) throw new Error(r.reason); return fitting(r.is, kind); } } satisfies FilesSide & { thumbs: Thumbs; stop(): void };
  return own ? { ...side, onChange: own.onChange, bring: (kind, o) => copied(o, () => window.ix.bring(session, kind)), drop: (file, o) => copied(o, () => window.ix.dropIn(session, file)) } : side;
}
/** While it runs, main tells how far the copy is; one runs at a time. */
export async function copied<T>({ signal, progress }: { signal: AbortSignal; progress(done: number, total: number, what: string): void }, go: () => Promise<T>): Promise<T> {
  const stop = () => window.ix.stopBring();
  signal.addEventListener('abort', stop);
  window.ix.onBring(({ done, total, what }) => progress(done, total, what ?? ''));
  try { return await go(); } finally { signal.removeEventListener('abort', stop); }
}
