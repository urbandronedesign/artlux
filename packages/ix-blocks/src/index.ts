// The building blocks that come with the app. Here they are written; `library/` is what the app reads: `node packages/ix-blocks/bin/write.ts` makes it from them.
import { FORMAT } from '@artlux/ix-contracts';
import { AROUND, WORDS } from './around.ts';
import { COMPARE } from './compare.ts';
import { CONTROLS } from './controls.ts';
import { EXPLORE } from './explore.ts';
import { FIND } from './find.ts';
import { FLOOR } from './floor.ts';
import { FROM_TABLE } from './from-table.ts';
import { LINKS } from './links.ts';
import { INTO_PLACE } from './into-place.ts';
import type { Built } from './make.ts';
import { MOOD } from './mood.ts';
import { PAGES } from './pages.ts';
import { PAIRS } from './pairs.ts';
import { SMALL } from './patches.ts';
import { PLAY } from './play.ts';
import { SCENE } from './scene.ts';
import { SCORES } from './scores.ts';
import { TELL } from './tell.ts';
import { VIEWER } from './viewer.ts';
import { YEARS } from './years.ts';

export type { Built } from './make.ts';
export const BUILT: readonly Built[] = [...TELL, ...PAGES, ...EXPLORE, ...VIEWER, ...COMPARE, ...YEARS, ...PLAY, ...FROM_TABLE, ...PAIRS, ...INTO_PLACE, ...SCORES, ...FIND, ...MOOD, ...CONTROLS, ...AROUND, ...SCENE, ...LINKS, ...FLOOR, ...SMALL, ...WORDS];
export const LIBRARY_FILE = { format: FORMAT, id: 'artlux', name: 'ArtLux' };
