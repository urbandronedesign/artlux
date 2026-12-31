// *PictureFolder*: the picture of a folder that somebody wants. The names come with the image (`FrameIn.folders`); nothing here touches a file.
import { MAX_FOLDER_PICTURES, PICTURE_FOLDER, sameName } from '@artlux/ix-contracts';
import type { NodeDef } from '@artlux/ix-contracts';
import { own } from './convert.ts';
import { compare, keyOf } from './sort.ts';

interface Known { files: string[]; names: string[]; /** With and without the ending, in small letters. */ by: Map<string, number>; more: number }
/** Put in order once: another list of files is another object. */
const known = new WeakMap<readonly string[], Known>(), base = (f: string) => f.slice(f.lastIndexOf('/') + 1), bare = (f: string) => f.replace(/\.[^.]+$/, '');
function knownOf(l: readonly string[]): Known {
  let k = known.get(l);
  if (!k) {
    const all = l.map(file => ({ file, name: base(file), key: keyOf(bare(base(file))) })).sort((a, b) => compare(a.key, b.key) || (a.name < b.name ? -1 : 1)), some = all.slice(0, MAX_FOLDER_PICTURES), by = new Map<string, number>();
    some.forEach((f, i) => { const n = sameName(bare(f.name)); if (!by.has(n)) by.set(n, i); }); some.forEach((f, i) => { by.set(sameName(f.name), i); });
    known.set(l, k = { files: some.map(f => f.file), names: some.map(f => bare(f.name)), by, more: all.length - some.length });
  }
  return k;
}

export const FOLDER_CODE: Record<string, Pick<NodeDef, 'update' | 'live'>> = {
  [PICTURE_FOLDER]: { live: true, update: (ctx, i) => {
    const folder = [i['Other Folder'], ctx.set.Folder].find((f): f is string => typeof f === 'string' && f !== '') ?? '', none = (problem?: string, Count = 0) => ({ out: { Picture: null, Name: '', Count }, ...(problem && { problem }) });
    // Not read yet: the next images have it.
    if (!folder || !ctx.folders) return none();
    const l = own(ctx.folders, folder.toLowerCase()); if (/^assets\/?$/i.test(folder)) return none('put the pictures into a folder of their own, inside "assets"'); if (!l?.length) return none(`there is no picture in the folder "${folder.replace(/^assets\//, '')}": it takes .jpg, .png and .webp`);
    const { files, names, by, more } = knownOf(l), n = files.length, name = sameName(i['By Name'] as string), k = Math.floor(i.Index as number), at = name ? by.get(name) : (k % n + n) % n;
    if (at === undefined) return none(`no picture is called "${(i['By Name'] as string).trim().slice(0, 60)}"`, n);
    return { out: { Picture: { kind: 'image', file: files[at]! }, Name: names[at]!, Count: n }, ...(more && { problem: `the folder has ${n + more} pictures: only the first ${n} are used` }) };
  } },
};
