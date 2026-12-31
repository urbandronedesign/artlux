// Finds the places of files that a person writes in the middle of a sentence, such as D:\films\tide.mp4. What is found is only looked at in the main process (main/given.ts), and a message
// with a place that leads nowhere is not sent. So a place that looks like one is better found than not: no model hears where something lies on this PC.
import { OFFICE } from '@artlux/ix-contracts';
import { ENDS } from '../preload/bridge.ts';

const END = `\\.(?:${[...new Set([...Object.values(ENDS).flat(), /* It gets an answer: how to save it as CSV. */ ...OFFICE])].join('|')})(?![\\w.])`, HEAD = '(?:[A-Za-z]:[\\\\/]|\\\\\\\\|~[\\\\/]|file:\\/\\/|\\/(?=[^\\s/]+\\/))';
/** Folders of macOS and Linux where people keep files. Not every word that begins with a line is a place: `/table/start` is an address of OSC. */
const HOMES = '\\/(?:home|Users|Volumes|media|mnt|tmp|var|opt|srv|root|private|run)\\/';
const quoted = [['"', '"'], ["'", "'(?!\\w)"], ['“', '”'], ['«', '»']].map(([a, b]) => `${a}\\s*(${HEAD}[^\\n]{1,1000}?)\\s*${b}`), BEFORE = '(?<![\\w/\\\\.:])';
/** In quotes: up to the same quote. Without: up to the end of a file that can be used, spaces and all; or up to the next space. */
const PATH = new RegExp(`${quoted.join('|')}|${BEFORE}(${HEAD}[^"“”«»<>|?*\\n]{0,400}?${END})|${BEFORE}((?:[A-Za-z]:[\\\\/](?!\\/)|\\\\\\\\|~[\\\\/]|file:\\/\\/|${HOMES})[^\\s"“”«»<>|?*]+)`, 'giu');

export interface Written { /** With its quotes. */ at: number; length: number; path: string }
/** Nobody writes more by hand than fits in a message. */
export const pathsIn = (text: string): Written[] => (text.length > 8000 ? [] : [...text.matchAll(PATH)].map(m => {
  const loose = m[6]?.replace(/[.,;:!)\]]+$/, '');
  return loose !== undefined ? { at: m.index, length: loose.length, path: loose } : { at: m.index, length: m[0].length, path: (m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5])! };
}));
