// The help: a patch for each node, by its `use`, and the first path of lessons. Only documents, in the format of any project.
// The app opens them beside the work of the author. Their files are in assets/ of this package, and `assets/…` in them means that folder.
import type { HelpPatch } from '@artlux/ix-contracts';
import { AV_HELP } from './av.ts';
import { DRAW_HELP } from './draw.ts';
import { EFFECTS_HELP } from './effects.ts';
import { FLOOR_HOW } from './floor.ts';
import { FRAME_HELP } from './frames.ts';
import { HOW_HELP } from './how.ts';
import { OWN_HELP } from './own.ts';
import { MORE_HELP, NODE_HELP } from './patches.ts';
import { SDF_HELP } from './sdf.ts';
import { SMALL_HELP } from './small.ts';
import { TALK_HELP } from './talk.ts';
import { PUCK_HELP } from './widgets.ts';
import { WORLD_HELP, WORLD_HOW } from './worlds.ts';
// The category Tracking: each step brings a file tracking-<name>.ts. It writes only at its own mark, and takes the mark away. The imports:
import { HANDS_HELP } from './tracking-hands.ts';
//
//
//
import { PERSON_HELP } from './tracking-person.ts';
//
//
//
import { TRIGGER_ZONE_HELP } from './tracking-zone.ts';
//
//
//
import { TRACKING_PICTURE_HELP } from './tracking-picture.ts';

export { LESSONS } from './lessons.ts';
export { TEMPLATES } from './templates.ts';
export type { Template } from './templates.ts';
/** The patches of the category *Tracking*, by their key in HELP: the `use` of the node, or `how:…`. */
const TRACKING_HELP: Record<string, HelpPatch> = {
  ...HANDS_HELP,
  //
  //
  //
  ...PERSON_HELP,
  //
  //
  //
  ...TRIGGER_ZONE_HELP,
  //
  //
  //
  [TRACKING_PICTURE_HELP.use!]: TRACKING_PICTURE_HELP,
};
/** Things that are not in the library are called `automata`, `block`, `puck`, `channel`, `foreach` and `repeat`. The keys `own:…` are more patches about ThreeJS, the node one writes oneself: their `use` is not their key. So with `screen:slices`, about Screen, and with `how:…`: how to make what no node does alone. */
export const HELP: Readonly<Record<string, HelpPatch>> = Object.fromEntries([...[...NODE_HELP, ...DRAW_HELP, ...SDF_HELP, ...EFFECTS_HELP, ...SMALL_HELP, ...AV_HELP, ...TALK_HELP, ...PUCK_HELP, ...WORLD_HELP].map(h => [h.use!, h]), ...Object.entries(OWN_HELP).map(([k, h]) => [`own:${k}`, h]), ...Object.entries(MORE_HELP), ...Object.entries({ ...HOW_HELP, ...WORLD_HOW, ...FLOOR_HOW }).map(([k, h]) => [`how:${k}`, h]), ...Object.entries(FRAME_HELP), ...Object.entries(TRACKING_HELP)]);
/** The key in HELP of whatever stands on the canvas or on a shelf: `block:intro` and `new block` are both a block. */
export const helpOf = (use: string): string => (/^(new )?(block|puck|channel|foreach|repeat)(:|$)/.exec(use)?.[2] ?? use);
