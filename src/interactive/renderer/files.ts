// How this window gets the files in `assets/` of a project, by its session: for the page of the table, for the pictures, and why one cannot be shown.
import type { FileKind, FilesSide } from '@artlux/ix-canvas';
import type { LinkFiles } from '@artlux/ix-scene/table-link';
import { ENDS } from '../preload/bridge.ts';

/** What is not there is said on its node, so the reason goes on as it is. */
export const filesOf = (session: number): LinkFiles => ({
  read: async f => { const r = await window.ix.asset('read', session, f); if (!r.ok) throw new Error(r.reason); return r.is; },
  list: async f => { const r = await window.ix.asset('list', session, f); if (!r.ok) throw new Error(r.reason); return r.is; },
});
export const urlOf = (session: number) => (f: string): string | null => (f.startsWith('assets/') ? `app://project/${session}/${f.split('/').map(encodeURIComponent).join('/')}` : null);
export const whyOf = (session: number) => async (f: string): Promise<string> => { const r = await window.ix.asset('look', session, f); return r.ok ? r.is : r.reason; };

/** What the pages of the pucks can show too, although no screen plays it. */
const MORE: Record<FileKind, readonly string[]> = { film: [], image: ['svg', 'gif', 'avif'], scene: [] };
/** A scene is a folder, and what lies in it belongs to it: its textures are no images to choose. */
export function fitting<T extends { file: string }>(all: readonly T[], kind: FileKind): T[] {
  const scenes = all.filter(f => /^assets\/.+\/scene\.json$/.test(f.file)).map(f => f.file.slice(0, -'scene.json'.length));
  if (kind === 'scene') return all.filter(f => f.file.endsWith('/scene.json') && scenes.includes(f.file.slice(0, -'scene.json'.length))).map(f => { const { size: _, ...rest } = f as T & { size?: number }; return { ...rest, file: f.file.slice(0, -'/scene.json'.length) } as unknown as T; });
  const ends = [...ENDS[kind], ...MORE[kind]];
  return all.filter(f => ends.includes(f.file.split('.').at(-1)!.toLowerCase()) && !scenes.some(s => f.file.startsWith(s)));
}
/** To choose from. `own`: of the open project, which may get new ones; the help has only its own. */
export function filesSide(session: number, own?: { onChange: (f: () => void) => () => void }): FilesSide {
  const side: FilesSide = { url: urlOf(session), list: async kind => { const r = await window.ix.asset('files', session, ''); if (!r.ok) throw new Error(r.reason); return fitting(r.is, kind); } };
  return own ? { ...side, onChange: own.onChange, bring: async (kind, { signal, progress }) => {
    const stop = () => window.ix.stopBring();
    signal.addEventListener('abort', stop);
    window.ix.onBring(({ done, total }) => progress(done, total));
    try { return await window.ix.bring(session, kind); } finally { signal.removeEventListener('abort', stop); }
  } } : side;
}
