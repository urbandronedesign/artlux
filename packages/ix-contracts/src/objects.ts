// Things on the table that are no pucks: a stone, a cup, a model. The project says which there are; whoever knows them says where they stand
// (`PlayIn.objects`): the simulated table today, later the feet under them or a camera. The node *TableObject* does not know who told it.
import type { LibraryPins } from './library.ts';
import type { PinSpec } from './nodes.ts';
import type { Id, Point } from './values.ts';
import { units } from './touch.ts';

export const TABLE_OBJECT = 'artlux/table-object@1';
/** One thing that the room has, seen from above. In mm; `depth` is from its front to its back. */
export interface TableThing { name: string; width: number; depth: number }
/** Where one stands now. One that is not in the list does not stand on the table. Whoever gives it bridges the moments in which a hand hides it: gone here is lifted. `angle`: as of a puck. */
export interface ObjectPose { object: Id; at: Point; angle: number }

export const MIN_THING = 10, MAX_THING = 1000, MOST_OBJECTS = 100, NEW_THING = 80;
/** Why the room cannot have this one, or null. */
export function badThing(t: TableThing): string | null {
  if (!t.name.trim() || t.name.length > 100) return 'An object needs a name of 1 to 100 letters';
  return [t.width, t.depth].every(n => Number.isFinite(n) && n >= MIN_THING && n <= MAX_THING) ? null : `An object is ${MIN_THING} to ${MAX_THING} mm wide and deep`;
}
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** Of a kept visit, from a file. */
export const isPoses = (v: unknown): v is ObjectPose[] => Array.isArray(v) && v.length <= MOST_OBJECTS && v.every(p => typeof p === 'object' && p !== null && typeof p.object === 'string' && num(p.angle) && typeof p.at === 'object' && p.at !== null && num(p.at.x) && num(p.at.y));

/** A finger this close to its edge is `Near`. */
export const NEAR_MM = 60;
const more = { optional: true } as const, off = (name: string, about: string, rest: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'switch', value: false, about, ...rest }), event = (name: string, about: string): PinSpec => ({ name, kind: 'event', about });
export const OBJECTS: Record<string, LibraryPins> = {
  [TABLE_OBJECT]: {
    name: 'TableObject', category: 'Controls', tags: ['object', 'thing', 'model', 'stone', 'cup', 'figure', 'toy', 'recognise', 'recognize', 'detect', 'track', 'marker', 'fiducial', 'camera', 'tangible', 'place', 'angle', 'physical'],
    about: 'Tells where a thing stands on the table that is no puck, such as a stone, a cup or a model. Placed does not fire for one that is there at the start. Until the real table knows objects, the simulated table gives them.',
    in: [], out: [
      off('Here', 'On while it stands on the table.'),
      { name: 'At', kind: 'point', value: { x: 0, y: 0 }, unit: 'mm', about: 'Its middle, as Units says. It stays when the object is gone.' },
      { name: 'Angle', kind: 'number', value: 0, min: 0, max: 360, unit: 'degrees', about: 'How it is turned, clockwise. 0: its front points to the top of the table.' },
      event('Placed', 'Fires when it is put down.'), event('Lifted', 'Fires when it is taken away.'),
      { name: 'Turns', kind: 'number', value: 0, unit: 'turns', about: 'How far it was turned since it was put down. 0.5 is half a turn, below 0 is to the left.', ...more },
      off('Moving', 'On while somebody moves or turns it.', more), off('Near', 'On while a finger is on the table close to it.', more),
    ],
    set: [{ name: 'Object', kind: 'text', value: '', about: 'Which one. It is one of the objects of the room, on the page Table.' }, units()],
  },
};
