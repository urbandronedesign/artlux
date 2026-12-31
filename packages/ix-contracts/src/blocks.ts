// Building blocks (plans/artlux-interactive/building-blocks.md): ready parts that a project takes from a library.
//
// A block, a patch and a subpatch are ONE thing, a `Part`. What is here is what a part says about itself, and what a library holds.
// A project always has a copy with everything inside it, so it opens on any PC and never changes behind one's back.
import type { Channel, Part } from './document.ts';
import type { Id, PinKind, Value } from './values.ts';

/** The shelves of the Library in the first page of a project, in the order in which a visit is told. */
export const BLOCK_SHELVES = ['Welcome', 'Tell', 'Explore', 'Play', 'Mood', 'Controls'] as const;
/** Small patches for the inside of a block stand here: the Library shows them there first. */
export const PATCH_SHELF = 'Patches';
export type BlockShelf = (typeof BLOCK_SHELVES)[number] | typeof PATCH_SHELF;

/** What must be there for the block to make sense. Told before it is taken. */
export type Need = 'film' | 'picture' | 'model' | 'puck' | 'table' | 'light' | 'touch' | 'sound' | 'camera' | 'microphone' | 'people';
export const NEEDS: readonly Need[] = ['film', 'picture', 'model', 'puck', 'table', 'light', 'touch', 'sound', 'camera', 'microphone', 'people'];

/** What a part says about itself. All of it may be absent: a patch somebody made this morning has none. */
export interface Sheet {
  /** One sentence: what one sees. */
  about?: string;
  /** Other words people look for, not those of its name. */
  tags?: string[];
  shelf?: BlockShelf;
  needs?: Need[];
}

/** Where a part was taken from. Never followed by itself: an update is only offered. */
export interface Origin {
  /** The id of the library, never a path of this PC. `artlux`: comes with the app. */
  library: string;
  block: Id;
  version: number;
  /** `printOf` when it was taken. A part whose print is another one now was changed here. */
  print: string;
  /** The print of what the library holds, where it is another one: a film chosen inside stays in the project, and the library never has it. */
  kept?: string;
  /** The patches that came with it: the id in the library, and the id here. Any other one inside it is of the author. */
  parts?: Record<Id, Id>;
  /** Its channels: the id in the library, the id here, and the first value it brought. */
  channels?: Record<Id, { as: Id; start: Value }>;
}

/** The names that let blocks fit without a wire drawn by hand. A block may use others; then one draws the wire. */
export const FIT = {
  /** Outputs, and the kind each one has. */
  gives: { Wall: 'picture', '3D Scene': 'picture', Light: 'colour', finished: 'event' } as Record<string, PinKind>,
  /** Events that a puck or a touch says. */
  says: ['Start', 'Next', 'Back', 'Answer 1', 'Answer 2', 'Answer 3', 'Answer 4'] as readonly string[],
  /** An input, a number: 1 is once round. The puck turns it, as soon as a state plays the block and a puck UI is there. */
  turns: 'Turn',
};

/** One block in a library: what `block.json` holds. Its parts are files of today's format beside it, `patches/<id>.json`. */
export interface BlockCard {
  format: number;
  id: Id;
  name: string;
  /** Counts up with each *Keep*. */
  version: number;
  sheet: Sheet;
  /** Who made it and what one may do with it: free words. */
  by?: string;
  licence?: string;
  /** The part one places. All it uses stands in `patches` too. */
  main: { as: 'block' | 'puck'; id: Id };
  /** Values and small files that make *Try* show something: by the name of the input. A file is a path inside `examples/`. */
  example?: Record<string, Value>;
  /** The channels that its patches name. A project that takes the block gets channels of its own for them, as with a paste. */
  channels?: Record<Id, Channel>;
}
export interface LibraryBlock {
  card: BlockCard;
  patches: { blocks: Record<Id, Part>; pucks: Record<Id, Part> };
  /** It brings code of its own (ThreeJS, Shader, a scene file): said before it is taken from somebody else. */
  code: boolean;
}
/** `artlux` comes with the app and is only read; `mine` is on this PC; `team` is a folder that others reach too. */
export type LibraryKind = 'artlux' | 'mine' | 'team';
/** As the window gets it. `look`: an address the page can show, or none. One broken block never hides the others. */
export interface LibraryView {
  id: string; name: string; kind: LibraryKind; canWrite: boolean;
  blocks: (LibraryBlock & { look?: string })[];
  /** `back`: older versions of it that are whole, the newest first. `BlocksSide.back` puts one in its place, as a new version. */
  broken: { folder: string; why: string; back?: { block: Id; name: string; versions: number[] } }[];
  /** The folder is slow: `done` of `all` folders are read so far, and more comes. `all: 0`: nobody knows yet how many. */
  reading?: { done: number; all: number };
  /** The folder of the team cannot be reached now. `blocks` are those that were seen last, while the app runs. */
  away?: string;
}

/** What a part costs now, with everything inside it: ms for one image, averaged over a second. Asked only while somebody looks. */
export interface Cost {
  /** The processor: computing the nodes. */
  think: number;
  /** The graphics card: drawing. Null: this card cannot tell. */
  draw: number | null;
  /** No instance runs now. */
  asleep?: true;
}
