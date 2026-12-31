// A *PictureFolder*: one picture out of a folder of the project, by number or by name. Only the names of the files are known here; whoever plays the piece gives them.
import type { LibraryPins } from './library.ts';
import type { PinSpec } from './nodes.ts';
import type { Value } from './values.ts';

export const PICTURE_FOLDER = 'artlux/picture-folder@1', MAX_FOLDER_PICTURES = 1000;
/** The images that lie in each folder of the project itself, not in one below it. By folder in SMALL letters; the files as the disk writes them, in any order. */
export type Folders = Readonly<Record<string, readonly string[]>>;
const IMAGE = /\.(png|jpe?g|webp)$/i;
/** `files`: all of the project, as `assets/birds/jay.jpg`. `assets` itself is no such folder: it holds everything, and who takes this piece into another project would take all of it. */
export function foldersOf(files: readonly string[]): Folders {
  const out = new Map<string, string[]>();
  // What a program lays beside its files, and the sketches for the assistant, begin with a point.
  for (const f of files) { const k = f.slice(0, f.lastIndexOf('/')).toLowerCase(); if (!IMAGE.test(f) || /\/\./.test(f) || !k.includes('/')) continue; const l = out.get(k); if (l) l.push(f); else out.set(k, [f]); }
  return Object.fromEntries(out);
}

const pin = (name: string, kind: PinSpec['kind'], value: Value, about: string, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind, value, about, ...more });
export const FOLDER_NODE: Record<string, LibraryPins> = { [PICTURE_FOLDER]: {
  name: 'PictureFolder', category: 'Picture', about: 'One picture out of a folder, by its number or its name.',
  tags: 'folder, images, photos, gallery, slideshow, slide show, album, picture list, image sequence, next picture, directory, foldertexture, switch pictures'.split(', '),
  in: [pin('Index', 'number', 0, 'Which picture. 0 is the first, in the order of the names. After the last it begins again.'), pin('By Name', 'text', '', 'The name of a file, with or without its ending. While something stands here, Index does nothing.'), pin('Other Folder', 'content', null, 'In place of Folder, from outside. For a block whose pictures are chosen where the block is used.', { optional: true })],
  out: [pin('Picture', 'picture', null, 'The picture.'), pin('Name', 'text', '', 'The name of its file, without the ending.', { optional: true }), pin('Count', 'number', 0, 'How many pictures lie in the folder.')],
  set: [pin('Folder', 'content', null, 'A folder inside "assets", with pictures. Those in a folder below it do not count.')],
} };
