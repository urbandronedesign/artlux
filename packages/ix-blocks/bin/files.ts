import { saveBlock } from '@artlux/ix-project';
import { BUILT, LIBRARY_FILE } from '../src/index.ts';

/** All text files of the library, by their path in it. */
export const libraryFiles = (): Record<string, string> => ({ 'library.json': `${JSON.stringify(LIBRARY_FILE, null, 2)}\n`, ...Object.fromEntries(BUILT.flatMap(({ card, blocks, pucks }) => Object.entries(saveBlock({ card, patches: { blocks, pucks }, code: false })).map(([path, text]) => [`${card.id}/${path}`, text]))) });
