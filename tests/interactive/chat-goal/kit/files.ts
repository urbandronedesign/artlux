// The files of a task: what a visit reads of them, and their bytes. Without a text of its own, a file is one of packages/ix-help/assets.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { foldersOf, readCsv } from '@artlux/ix-contracts';
import type { Folders, Tables } from '@artlux/ix-contracts';
import { FILES } from './eye.ts';

export interface Files { /** By name, with the length of the films in ms. */ files?: Record<string, number>; /** What stands in a small file that only this task has. */ texts?: Record<string, string> }
export function bytesOf(f: Files, file: string): Uint8Array | null {
  if (!Object.hasOwn(f.files ?? {}, file)) return null; if (Object.hasOwn(f.texts ?? {}, file)) return new TextEncoder().encode(f.texts![file]);
  try { return new Uint8Array(readFileSync(path.join(FILES, file.replace(/^assets\//, '')))); } catch { return null; }
}
/** A folder is there when a file lies in it. */
export const hasIn = (files: Record<string, number>, name: string): boolean => Object.hasOwn(files, name) || Object.keys(files).some(f => f.toLowerCase().startsWith(`${name.toLowerCase().replace(/\/+$/, '')}/`));
/** As the app hands them to a visit: both by names in small letters. */
export function contentOf(f: Files): { tables: Tables; folders: Folders } {
  const all = Object.keys(f.files ?? {});
  return { folders: foldersOf(all), tables: Object.fromEntries(all.filter(n => /\.(csv|tsv)$/i.test(n)).flatMap(n => { const b = bytesOf(f, n); return b ? [[n.toLowerCase(), readCsv(b, n)]] : []; })) };
}
