// What the app gives to the Content page. The disk belongs to main (main/content.ts); the names in the document belong to this window, and change in the same turn.
import { makeFit } from '@artlux/ix-content/make-fit';
import { sameFile } from '@artlux/ix-content/uses';
import type { ContentSide, Done, Films, Work } from '@artlux/ix-contracts';
import { feeds } from './feeds.ts';
import { aged, among, copied, urlOf } from './files.ts';
import { fontOfPc, sample, tryFonts } from './fonts.ts';
import type { Thumbs } from './thumbs.ts';

/** Of films that are looked through under the hand. */
const KEEP = 300;
/** The window can neither play nor draw one: it may not even fetch it (page.ts). */
const MODEL = /\.(glb|gltf)$/i, FONT = /\.(ttf|otf|ttc|woff2?)$/i, SOUND = /\.(wav|mp3|ogg|m4a|flac)$/i, SKY = /\.hdr$/i, /** Of a font that is read whole for its small picture. */ MOST_FONT = 32 << 20;
/** `turn`: never while the project is saved or another one opens. `renamed`: everything the window holds gets the new name. */
export interface Host { onChange(f: (files: string[]) => void): () => void; turn<T extends object>(f: () => Promise<Done<T>>): Promise<Done<T>>; renamed(from: string, to: string): void; /** Nobody here opens these until the answer is called: Windows moves no folder in which somebody reads. */ hold(files: string[]): () => void; /** Another version of it is there. */ fresh(file: string): void }

const webp = (b: ImageBitmap): Promise<Blob> => { const c = new OffscreenCanvas(b.width, b.height); c.getContext('2d')!.drawImage(b, 0, 0); b.close(); return c.convertToBlob({ type: 'image/webp', quality: 0.8 }); };
const text = (b: Blob): Promise<string> => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = () => rej(r.error); r.readAsDataURL(b); });

/** How long the films are, for *FilmInfo*. One that nobody has read yet is not in it: `onAssets` comes again when it is. */
export const lengthsOf = async (session: number): Promise<Films> => { const { items } = await window.ix.content.list(session); return Object.fromEntries(items.filter(i => i.kind === 'film' && i.ms).map(i => [sameFile(i.file), i.ms!])); };
/** The light one is made in this window, and written by main. For the page Content, and for a proposal that is accepted. */
export const fitFile = async (session: number, from: string, to: string, how: { size: number; role: 'colour' | 'numbers' | 'normal' }, work: Work): Promise<Done<{ file: string }>> => {
  const was = await window.ix.asset('read', session, from); if (!was.ok) return was; if (work.signal.aborted) return { ok: false, reason: '' };
  const r = await makeFit({ bytes: was.is, ...how, model: /\.glb$/i.test(from) }, { signal: work.signal, progress: (done, total) => work.progress(done, total, '') }); if (!r.ok) return r;
  const l = await copied(work, () => window.ix.content.light(session, to, r.is)); return l.ok ? { ok: true, file: l.files[0]! } : l;
};
/** Without `host` one only looks: the files of the help. */
export function contentSide(session: number, thumbs: Thumbs, host?: Host): ContentSide {
  const made = new Map<string, Promise<string | null>>(), url = urlOf(session), /** The browser plays none of these. */ hap = new Set<string>();
  const make = async (file: string, at?: number): Promise<string | null> => {
    const kept = at === undefined ? await window.ix.content.kept(session, file) : null;
    if (kept?.picture) return text(new Blob([new Uint8Array(kept.picture)], { type: 'image/webp' }));
    const read = FONT.test(file) ? await window.ix.asset('read', session, file) : null, b = read ? (read.ok && read.is.length <= MOST_FONT ? await sample(read.is) : null) : await thumbs.card(file, at);
    if (!b) return null;
    const small = await webp(b);
    if (kept) window.ix.content.keep(session, file, kept.stamp, new Uint8Array(await small.arrayBuffer()));
    return text(small);
  };
  const gone = (files: readonly string[]) => { for (const k of [...made.keys()]) if (among(k.slice(k.indexOf(' ') + 1), files)) made.delete(k); };
  const looks = {
    async list() { const r = await window.ix.content.list(session); hap.clear(); for (const i of r.items) if (i.inside?.startsWith('HAP')) hap.add(i.file); return r; },
    async live() { return (await Promise.all((['ndi', 'spout'] as const).map(async from => (await feeds.senders(from)).names.map(source => ({ from, source }))))).flat(); },
    picture(file, at) {
      if (MODEL.test(file) || SOUND.test(file) || SKY.test(file)) return Promise.resolve(null);
      const ms = at === undefined ? '' : Math.round(at / 250) * 250, k = `${ms} ${file}`, had = made.get(k);
      if (had) return had;
      const p = make(file, at).catch(() => null);
      made.set(k, p);
      // Not for ever: it may be put right.
      void p.then(r => { if (r === null && made.get(k) === p) made.delete(k); });
      if (ms !== '' && made.size > KEEP) for (const x of made.keys()) if (!x.startsWith(' ') && x !== k) { made.delete(x); break; }
      return p;
    },
    listen: url,
    url: file => (hap.has(file) || MODEL.test(file) || FONT.test(file) || !/\.[a-z0-9]+$/i.test(file) ? null : url(file)),
  } satisfies Partial<ContentSide>;
  if (!host) { const no = () => Promise.resolve({ ok: false as const, reason: 'The files of the help stay as they are.' }); return { ...looks, onChange: () => () => {}, bring: no, makeFolder: no, move: no, replace: no, remove: no, reveal() {} }; }
  host.onChange(gone); tryFonts();
  const renamed = (from: string, to: string) => { gone([from]); host.renamed(from, to); };
  return {
    ...looks,
    onChange: f => host.onChange(f),
    sketches: { list: () => window.ix.content.sketches(session), bring: (from, work) => copied(work, () => window.ix.content.bringSketches(session, from)), remove: files => window.ix.content.removeSketches(session, files), read: file => window.ix.content.sketch(session, file) },
    bring: (folder, from, work) => copied(work, () => window.ix.content.bring(session, folder, from)),
    makeFolder: folder => window.ix.content.makeFolder(session, folder),
    move: (file, to) => host.turn(async () => {
      // One file moves while it is read, and what shows it goes on until it has the new name.
      const go = /\.[a-z0-9]+$/i.test(file) ? null : host.hold([file]);
      try { const r = await window.ix.content.move(session, file, to); if (r.ok && r.from !== r.to) renamed(r.from, r.to); return r; } finally { go?.(); }
    }),
    async replace(file, from, work) {
      const r = await copied(work, () => window.ix.content.replace(session, file, from));
      if (!r.ok) return r;
      // The watcher of the folder says it a moment later: the pictures of the old one must not come again until then.
      aged(session, [file]); gone([file]); host.fresh(file);
      if (r.file === file) return r;
      return host.turn(async () => {
        const n = await window.ix.content.named(session, file, r.file);
        renamed(file, r.file);
        return n.ok ? r : { ok: false, reason: `"${r.file.split('/').at(-1)}" is in the project now, but on the disk the project still names the old one. Save it. (${n.reason})` };
      });
    },
    async remove(files) { const go = host.hold(files); try { return await window.ix.content.remove(session, files); } finally { go(); } },
    weigh: file => window.ix.content.weigh(session, file),
    fit: (from, to, how, work) => fitFile(session, from, to, how, work),
    font: (name, bold, italic) => fontOfPc(session, name, bold, italic),
    reveal: file => window.ix.content.reveal(session, file),
  };
}
