// What the page for code knows of shaders (ix-canvas, code-page.tsx): said by those who draw them. No three.js comes with it.
import type { CoderSide } from '@artlux/ix-canvas';
import { drafts } from '@artlux/ix-code';
import type { Drafts } from '@artlux/ix-code';
import { check, LIBRARY, SHADER_EXAMPLES } from '@artlux/ix-draw/code';

/** `main` keeps them, not this window: what a window keeps is emptied when another project opens (main/page.ts, forgetScenes). */
let waiting: Drafts = drafts(null);
export const withDrafts = (text: string): void => { waiting = drafts({ getItem: () => text, setItem: (_k, v) => window.ix.drafts(v) }); };

export const CODER: CoderSide = { drafts: { get: id => waiting.get(id), put: (id, d) => waiting.put(id, d) }, starts: SHADER_EXAMPLES, words: LIBRARY, check };
