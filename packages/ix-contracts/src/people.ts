// People on a floor, as something in the room sees them. Who tells it is not known here (`PlayIn.people`): simulated people today, a sensor later.
// The numbers that nodes and pages see are given by ix-play, which begins at 1 in each visit; `id` of whoever tells it only says who is the same.
import type { LibraryPins } from './library.ts';
import type { PinSpec } from './nodes.ts';
import type { Ms, Point } from './values.ts';
import { units } from './touch.ts';

export const PEOPLE = 'artlux/people@1';
/** `x` to the right and `y` DOWN from the middle of the area, in metres. `speed` in metres a second. `direction` in degrees, 0 is up, clockwise. */
export interface PersonPose extends Point { id: number; speed: number; direction: number; /** Where this is in the picture of the area, in its units: told when somebody has laid the floor into one. */ at?: Point; /** How wide, in metres. Absent: nobody tells. */ size?: number }
/** One area of the room. In metres. `heard`: something tells about it now. When not, nobody is known to be there.
 *  `says`: a sentence for the author about what tells. `all`: the simulated floor, which stands for every area that is asked for. */
export interface PeopleArea { width: number; height: number; heard: boolean; people: readonly PersonPose[]; says?: string; all?: true; /** A wall for hands: each of its people is a hand. Absent: a floor. */ touch?: true }
/** By the name of the area. */
export type PeopleFacts = Readonly<Record<string, PeopleArea>>;
/** With the number that they have in this visit, and since when they are there. The lowest number came first. */
export interface NumberedPerson extends PersonPose { since: Ms; /** The place among those of the area: the lowest that was free when they came, theirs until they go. */ place?: number }
export interface NumberedArea extends Omit<PeopleArea, 'people'> { people: readonly NumberedPerson[] }
export type NumberedPeople = Readonly<Record<string, NumberedArea>>;

/** So many can be told of at once; a node shows as many as its *Most*. */
export const MOST_PEOPLE = 100, MOST_AREAS = 8;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v), rec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Of a kept visit, from a file. */
export const isPeople = (v: unknown): v is PeopleFacts => rec(v) && Object.keys(v).length <= MOST_AREAS && Object.values(v).every(a => rec(a) && [a.width, a.height].every(n => num(n) && n > 0 && n <= 1000) && typeof a.heard === 'boolean' && (a.says === undefined || typeof a.says === 'string') && (a.all === undefined || a.all === true) && (a.touch === undefined || a.touch === true)
  && Array.isArray(a.people) && a.people.length <= MOST_PEOPLE && a.people.every(p => rec(p) && [p.id, p.x, p.y, p.speed, p.direction].every(num) && (p.size === undefined || num(p.size)) && (p.at === undefined || rec(p.at) && num(p.at.x) && num(p.at.y))));
/** Metres of an area as places of a picture that fills its height: from its middle, 1000 units high, as in a Renderer. */
export const floorToPicture = (p: Point, height: number): Point => ({ x: p.x * 1000 / height, y: p.y * 1000 / height });

const more = { optional: true } as const, list = (name: string, kind: PinSpec['kind'], about: string, rest: Partial<PinSpec> = {}): PinSpec => ({ name, kind, value: [], many: true, about, ...rest });
export const PEOPLE_PINS: Record<string, LibraryPins> = {
  [PEOPLE]: {
    name: 'People', category: 'Controls', tags: ['hand', 'wall', 'touch wall', 'person', 'visitor', 'walk', 'crowd', 'audience', 'body', 'position', 'lidar', 'tracking', 'sensor', 'presence', 'detect', 'motion', 'how many', 'blob', 'interactive floor'],
    about: 'Tells where people are on a floor, or hands on a wall, as a sensor sees them or as they are simulated on the page Controls, People. Who came first is first in every list.',
    in: [], out: [
      { name: 'Count', kind: 'number', value: 0, about: 'How many people, or hands, are there.' },
      list('Points', 'point', 'Where each one is, as Units says.', { unit: 'mm' }),
      list('Ids', 'number', 'A number for each one, for Key of a ForEach. It stays with them, and no other one gets it in this visit.'),
      { name: 'Entered', kind: 'event', about: 'Fires when somebody comes, and carries the place. Not for those who are there at the start.' },
      { name: 'Left', kind: 'event', about: 'Fires when somebody goes, and carries the last place.' },
      list('Speed', 'number', 'How fast each one walks, in metres a second.', { unit: 'm/s', ...more }),
      list('Direction', 'number', 'Where each one walks to: 0 is up, 90 is to the right. Who stands still keeps the last one.', { unit: 'degrees', ...more }),
      list('Duration', 'number', 'How long each one has been there.', { unit: 's', ...more }),
      list('Size', 'number', 'How wide each one is, in the unit of Points. 0: the sensor does not tell.', more),
      { name: 'Running', kind: 'switch', value: false, about: 'On while something tells where people are.', ...more },
    ],
    set: [{ name: 'Where', kind: 'text', value: '', about: 'Which floor or wall: the name of an area of the room. A wall for hands gives one for each hand. Empty: the first floor.' },
      { ...units('Picture'), about: 'Picture: from the middle, 1000 high, for a Renderer. Millimetres: on the floor or wall, from its middle.', ...more },
      { name: 'Most', kind: 'number', value: 30, min: 1, max: MOST_PEOPLE, about: 'More people than this are left out. Those who came first stay.', ...more }],
  },
};
