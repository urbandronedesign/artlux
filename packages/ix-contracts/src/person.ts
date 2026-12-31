// *Person*: one of those who are there, who keeps a place while the others come and go, or whoever is nearest to somewhere. *People* gives lists, where all move up when one leaves.
import type { LibraryPins } from './library.ts';
import type { PinSpec, Pins } from './nodes.ts';
import type { Point, Value } from './values.ts';

export const PERSON = 'artlux/person@1';
const several = { also: ['list'] } satisfies Partial<PinSpec>, more = { optional: true } as const, zero: Point = { x: 0, y: 0 };
const out = (name: string, kind: PinSpec['kind'], value: Value, rest: Partial<PinSpec> = {}): PinSpec => ({ name, kind, value, ...several, ...rest });
/** With *Place*, the start value of *Choose*: its sentences stand in says.ts. Those of the two other ways stand here, for only the setting makes them. */
export const PERSON_PINS: Record<string, LibraryPins> = {
  [PERSON]: {
    name: 'Person', category: 'Controls', tags: ['one person', 'player', 'player 1', 'slot', 'index', 'follow', 'nearest person', 'closest visitor', 'spotlight', 'somebody', 'visitor'],
    about: 'One person who keeps their place while others come and go, or the nearest one. Choose: by Place (0, 1, 2), by Number (as Ids of People), or whoever is nearest to At. For all of them: People.',
    in: [{ name: 'Place', kind: 'number', value: 0, min: 0, ...several }],
    out: [out('Here', 'switch', false), out('At', 'point', zero), out('Transform', 'transform', null), { name: 'Comes', kind: 'event' }, { name: 'Goes', kind: 'event' },
      out('Direction', 'number', 0, { unit: 'degrees', ...more }), out('Speed', 'number', 0, { unit: 'm/s', ...more }), out('Duration', 'number', 0, { unit: 's', ...more }), out('Number', 'number', 0, more), out('Distance', 'number', 0, more)],
    set: [{ name: 'Where', kind: 'text', value: '' }, { name: 'Choose', kind: 'choice', value: 'Place', choices: ['Place', 'Number', 'Nearest'] }],
  },
};
const OTHERS: Record<string, PinSpec[]> = {
  Number: [{ name: 'Number', kind: 'number', value: 1, min: 0, ...several, about: 'The number of one visitor, as Ids of People gives them. 0: nobody. A list, such as Ids, gives several.' }],
  Nearest: [{ name: 'At', kind: 'point', value: zero, ...several, about: 'Whoever is nearest to this place is taken, in the units of the picture. A list: each place has its own.' },
    { name: 'Reach', kind: 'number', value: 0, min: 0, about: 'Farther from At than this is nobody, in the units of the picture. 0: however far.' }],
};
export const PERSON_BY_SETTINGS: Record<string, (set: Record<string, Value>) => Pins> = {
  [PERSON]: set => { const base = PERSON_PINS[PERSON]!, other = OTHERS[set.Choose as string]; return other ? { ...base, in: other } : base; },
};
