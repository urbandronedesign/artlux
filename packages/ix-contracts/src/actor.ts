// Decompose and Actor: the numbers inside a Transform, and one that goes to a place and comes back. Pins, texts and search words in one place; the code is in ix-graph (actor.ts).
import type { LibraryPins } from './library.ts';
import type { PinKind, Value } from './values.ts';
import type { PinSpec } from './nodes.ts';

type More = Partial<PinSpec>;
const many: More = { also: ['list'] }, seldom = { optional: true } as const, pos = { min: 0 }, seconds = { min: 0, unit: 's' };
const pin = (name: string, kind: PinKind, value: Value, about: string, more: More = {}): PinSpec => ({ name, kind, value, about, ...more }), n = (name: string, value: number, about: string, more: More = {}): PinSpec => pin(name, 'number', value, about, more);
const place = (name: string, about: string, more: More = {}): PinSpec => pin(name, 'transform', null, about, { ...many, ...more });

/** More than this it does not move: each one remembers its way. */
export const MOST_ACTORS = 500;
/** Which side of a thing is its front, as degrees clockwise from the right, seen from above. */
export const FRONTS: Record<string, number> = { Front: 90, Back: 270, Left: 180, Right: 0 };

export const ACTOR: Record<string, LibraryPins> = {
  'artlux/decompose@1': { name: 'Decompose', category: '3D', tags: ['split', 'transform split', 'split transform', 'unpack', 'x y z', 'xyz', 'get position', 'position of', 'translation', 'height of', 'matrix', 'vector3', 'coordinates'],
    about: 'The numbers inside a Transform: where it is, how it is turned and how large. For one place, or for each one of a list.',
    in: [place('Transform', 'The place to read, such as Transform of an Actor or Value of LookUp. Not Points of a Flock.')],
    out: [n('X', 0, 'How far to the right.', many), n('Y', 0, 'How high.', many), n('Z', 0, 'How far towards the reader.', many), pin('Point', 'point', { x: 0, y: 0 }, 'The place on the ground, seen from above: X and Z. For Points of a flat node.', many),
      n('Rotate X', 0, 'How it leans, forwards or backwards.', { unit: 'degrees', ...many }), n('Rotate Y', 0, 'How it is turned on the spot.', { unit: 'degrees', ...many }), n('Rotate Z', 0, 'How it leans, to the left or to the right.', { unit: 'degrees', ...many }),
      n('Scale X', 1, 'How wide it is: 1 is as it was made.', many), n('Scale Y', 1, 'How high it is.', many), n('Scale Z', 1, 'How deep it is.', many), n('Found', 0, '1: there is a place. 0: nothing is wired, or LookUp did not find the name.', { min: 0, max: 1, ...many })] },
  'artlux/actor@1': { name: 'Actor', category: 'Animation', tags: 'go to, walk, walk to, visit, move to place, travel, come back, return home, there and back, character, animal, robot, person, creep, crawl, dart, fly to, swim to, hop, jump, agent, npc, act, story, errand, deliver, turn and go, patrol'.split(', '),
    about: 'Goes to a place and comes back, and looks alive: it turns first, starts and stops softly, and never slides sideways. A list makes many, each with its own rhythm.',
    in: [place('From', 'Home: where it stands, how it is turned and how large it is.'), place('To', 'Where to go. It may move. Another place: it goes on to that one from where it is.'),
      pin('Go', 'switch', false, 'On: it goes to To and stays there. Off: it comes back, also from the middle of its way.', many), { name: 'Start', kind: 'event', about: 'Goes there, waits for Stay, and comes back by itself.' },
      n('Speed', 400, 'Units in one second. 2 creeps, 2000 darts.', { min: 0.001, ...many }), n('Stop Short', 0, 'How far before To it stops, so that it stands beside a thing and not in it.', { ...pos, ...many }),
      n('Rhythm', 0.3, 'How different each one is: when it starts, how fast it goes, how it sways. 0: all in step, and quite still.', { min: 0, max: 1 }),
      n('Stay', 2, 'After Start: how long it waits there.', { ...seconds, ...seldom }), n('Speed Back', 0, 'The speed on the way home. 0: the same as Speed.', { ...pos, ...many, ...seldom }), n('Soft', 0.6, 'How long it takes to start, and to stop.', { ...seconds, ...seldom }),
      n('Turn Time', 0.8, 'How long it takes to turn right round. A small turn is quicker.', { ...seconds, ...seldom }), n('Arc', 0, 'How high the way rises in the middle, for a jump or a flight.', { ...many, ...seldom }),
      place('Ground', 'A plane it walks on. It may be tilted. Nothing wired: the straight way, at the height of From and To.', { also: [], ...seldom }), n('Heights', 0, 'Hills on the Ground: a list, row by row, as many rows as columns, over a square of 1 that Ground makes larger.', { kind: 'list', value: [], ...seldom }),
      n('Seed', 1, 'Another number gives everyone another rhythm.', seldom)],
    out: [place('Transform', 'Where it is now and how it is turned. For Transform of a thing.'), n('Way', 0, 'How far it is: 0 at home, 1 there.', { min: 0, max: 1, ...many }), pin('At Home', 'switch', true, 'On while it is at home.', many),
      pin('On The Way', 'switch', false, 'On while it turns or goes, there or back.', many), pin('There', 'switch', false, 'On while it stands at To. The moment for what it does there.', many),
      { name: 'Arrived', kind: 'event', about: 'Fires when one is there.' }, { name: 'Back', kind: 'event', about: 'Fires when one is home again.' }],
    set: [{ name: 'Looks', kind: 'choice', value: 'Front', choices: Object.keys(FRONTS), about: 'Which side of the thing is its face. Most models look to the front.' }, pin('Upright', 'switch', true, 'On: it only turns on the spot. Off: it also points up and down with its way, as a bird does.')] },
};
