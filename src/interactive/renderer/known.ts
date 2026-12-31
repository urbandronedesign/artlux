// What the piece knows of its files. Read in this window, because the piece is played here.
import { foldersOf, readCsv, type Films, type Folders, type Tables } from '@artlux/ix-contracts';
import { sameFile } from '@artlux/ix-content/uses';

/** What the graph is told of the files: how long the films are, for *FilmInfo*, and the sheets, for *TableFile*. A film that nobody has read yet is not in it: `onAssets` comes again when it is. */
export interface Known { films: Films; /** The same object as long as nothing changes. */ tables: Tables; /** The images of each folder. The same object as long as nothing changes. */ folders: Folders }
/** One for each project that is open. It keeps the sheets, so a list that comes for another file reads none of them again. */
export function createKnown(session: number): () => Promise<Known> {
  const had = new Map<string, { stamp: string; is: Tables[string] }>(); let tables: Tables = {}, folders: Folders = {}, images = '';
  const read = async (file: string): Promise<Tables[string]> => { const b = await window.ix.asset('read', session, file); return b.ok ? readCsv(b.is, file) : { wrong: `"${file.split('/').at(-1)}" cannot be read: ${b.reason}` }; };
  return async () => {
    const { items } = await window.ix.content.list(session), sheets = items.filter(i => i.kind === 'table'); let news = false;
    for (const i of sheets) {
      const k = sameFile(i.file), stamp = `${i.size}/${i.modified}`, was = had.get(k); if (was?.stamp === stamp) continue;
      let is = await read(i.file);
      // A program that saves holds the file for a moment, or has written half of it.
      for (let n = 0; 'wrong' in is && was && !('wrong' in was.is) && n < 4; n++) { await new Promise(r => setTimeout(r, 250)); is = await read(i.file); }
      // Still nothing: the visitors keep the last good one, and the author hears of it.
      if ('wrong' in is && was && !('wrong' in was.is)) is = { ...was.is, says: [`the last good table is used. ${is.wrong}`, ...was.is.says.filter(s => !s.startsWith('the last good table'))] };
      had.set(k, { stamp, is }); news = true;
    }
    for (const k of [...had.keys()]) if (!sheets.some(i => sameFile(i.file) === k)) { had.delete(k); news = true; }
    if (news) tables = Object.fromEntries([...had].map(([k, x]) => [k, x.is]));
    const all = items.filter(i => i.kind === 'image').map(i => i.file).sort(), text = all.join('\n'); if (text !== images) { images = text; folders = foldersOf(all); }
    return { folders, films: Object.fromEntries(items.filter(i => i.kind === 'film' && i.ms).map(i => [sameFile(i.file), i.ms!])), tables };
  };
}
