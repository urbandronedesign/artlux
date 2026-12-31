// The nodes that hear fingers and gestures: pins, texts and search words in one place; the code is in ix-graph (touches.ts, gesture.ts, orbit.ts).
import type { LibraryPins } from './library.ts';
import type { Pins, PinSpec } from './nodes.ts';
import type { PinKind, Point, Value } from './values.ts';

/** Where a node listens, beside the id of an output. */
export const ON_TABLE = 'Table', ON_ALL = 'All';
/** The nodes that fingers on a screen reach: a piece with one of them wants to hear the hands of a sensor on a wall. */
export const HEARS_FINGERS: readonly string[] = ['artlux/touches@1', 'artlux/touch-gesture@1', 'artlux/touch-orbit@1', 'artlux/touch-2d@1', 'artlux/touch-3d@1'];
/**
 * The measures of a hand, in mm on the table. On a screen nobody knows the mm: there one mm counts as `UNITS_PER_MM` units of the picture
 * (1000 units are its height), so a small screen asks for a smaller way and a large one for a larger way, as the arm does.
 */
export const HAND = {
  /** Up to here a finger that lifts has tapped, on a thing and on the glass alike; past it, it pulls. */ slack: 6,
  /** As before, for *Touches*. */ tap: 10, tapMs: 500,
  /** Two taps are one double tap when the second begins this soon after the first, and this near. */ againMs: 300, again: 20,
  /** A swipe: at least so far, so fast at its end, and over so soon. */ swipe: 40, swipeSpeed: 250, swipeMs: 800,
  /** Fingers of one hand land one after another: so long a gesture waits for the next one before it is chosen… */ chooseMs: 80,
  /** …unless the finger has gone this far already: that one is alone. */ alone: 18,
} as const;
export const UNITS_PER_MM = 2.5;
/** Places of the table as places of a picture that fills it: from its middle, 1000 units high, as in a Renderer. `k`: the units of one mm. The one place for this sum. */
export function pictureOf(table?: { width: number; height: number }): { k: number; to(p: Point): Point; back(p: Point): Point } {
  const { width, height } = table ?? { width: 1660, height: 934 }, k = 1000 / height;
  return { k, to: p => ({ x: (p.x - width / 2) * k, y: (p.y - height / 2) * k }), back: p => ({ x: p.x / k + width / 2, y: p.y / k + height / 2 }) };
}
const UNITS_SAY = 'Picture: from the middle, 1000 high, for a Renderer. Millimetres: from the top left, for the 3D Scene of the Table.';
/** The setting of all who say a place on the table. Which word a node starts with is what its old projects need. */
export const PICTURE_UNITS = 'Picture', units = (first: 'Millimetres' | 'Picture' = 'Millimetres'): PinSpec => ({ name: 'Units', kind: 'choice', value: first, choices: first === 'Picture' ? ['Picture', 'Millimetres'] : ['Millimetres', 'Picture'], about: UNITS_SAY });
/** With Units on Picture nothing that it says is in mm. */
export const unitPins = (l: LibraryPins): ((set: Record<string, Value>) => Pins) => { const bare: Pins = { ...l, out: l.out.map(p => { if (p.unit !== 'mm') return p; const { unit: _, ...rest } = p; return rest; }) }; return set => (set.Units === PICTURE_UNITS ? bare : l); };

type More = Partial<PinSpec>;
const EMPTY: Partial<Record<PinKind, Value>> = { number: 0, switch: false, text: '', point: { x: 0, y: 0 }, transform: null };
const pin = (name: string, kind: PinKind, about: string, more: More = {}): PinSpec => (kind === 'event' ? { name, kind, about, ...more } : { name, kind, value: EMPTY[kind] ?? null, about, ...more });
const n = (name: string, value: number, about: string, more: More = {}) => pin(name, 'number', about, { value, ...more });
const seldom = { optional: true } as const, list: More = { many: true, value: [], ...seldom }, s = { unit: 's' }, turns = { unit: 'turns' };
const row = (name: string, tags: string, about: string, ins: PinSpec[], out: PinSpec[], set: PinSpec[]): LibraryPins => ({ name, category: 'Controls', tags: tags.split(', '), about, in: ins, out, set });
const where = pin('Where', 'text', 'Which glass it listens to: Table, All, or one screen of the room, by its id.', { value: ON_TABLE });
const withN = (name: string, value: number, does: string): PinSpec => pin(name, 'choice', `How many fingers ${does}.`, { value: String(value), choices: ['Off', '1', '2', '3', '4', '5'] });
const reach = n('Reach', 500, 'Fingers farther apart than this do not belong together, such as those of two people on opposite sides.', { min: 50, unit: 'mm' });
const reset = pin('Reset', 'event', 'Goes back to the start.'), on = pin('Enabled', 'switch', 'Off: fingers do nothing here. What was reached stays.', { value: true, ...seldom });
const x3 = (name: string, about: string, more: More = {}) => ['X', 'Y', 'Z'].map((a, i) => n(`${name} ${a}`, 0, i ? `The same, ${a}.` : about, more));

export const TOUCH: Record<string, LibraryPins> = {
  'artlux/touches@1': row('Touches', 'finger, tap, hand, how many, touch, multitouch, multi touch, touch screen, tuio, pointer, mouse, cursor, double tap, long press, hold, swipe, flick, touch id', 'All fingers on the table or on a touch screen, also those on a button. A tap is a touch shorter than half a second that moves less than 10 mm. To see where hands are, take Hands.', [],
    [n('Count', 0, 'How many fingers are there.'), pin('At', 'point', 'The finger that is there for the longest time. It stays when the finger is gone.', { unit: 'mm' }), pin('Points', 'point', 'The places of all fingers. On a screen always in units from the middle, on the table as Units says.', { many: true, value: [], unit: 'mm' }), pin('Tapped', 'event', 'Fires after a short touch, and carries its place.'),
      pin('Down', 'event', 'Fires when a finger comes down, and carries its place. Two fingers at once: twice.', seldom), pin('Up', 'event', 'Fires when a finger lifts, and carries its place.', seldom), pin('Double Tapped', 'event', 'Fires at the second of two quick taps on one spot.', seldom),
      pin('Held', 'event', 'Fires once when a finger has rested for Hold Seconds, and carries its place. It gives no tap then.', seldom), pin('Swiped', 'event', 'Fires when a finger lifts after a quick pull, and carries the direction: Left, Right, Up or Down.', seldom), pin('Direction', 'text', 'The direction of the last swipe.', seldom),
      pin('Id', 'number', 'A number for each finger, in the order of Points. It stays while the finger is down. Last come those that have just left.', list), pin('State', 'text', 'What each finger does: Down, Moving, Still, Up or Cancelled. Cancelled: it was the foot of a puck, or the glass lost it.', list),
      pin('Start', 'point', 'Where each finger came down.', list), pin('Move', 'point', 'How far each finger has gone since the last image.', list), pin('Speed', 'number', 'How fast each finger is, in mm or units per second.', list), n('Duration', 0, 'How long each finger is down.', { ...list, ...s })],
    [where, units(), n('Hold Seconds', 0.6, 'How long a finger rests until Held fires.', { min: 0.5, ...s })]),

  'artlux/touch-gesture@1': row('TouchGesture', 'gesture, pinch, zoom, rotate, pan, drag, two fingers, multitouch, touch, swipe, move picture, scale, pull, spread', 'Moves, turns and scales something with the fingers. How many do what is a setting.',
    [reset, n('Zoom Min', 0.25, 'The smallest size.', { min: 0.01 }), n('Zoom Max', 4, 'The largest size.', { min: 0.01 }), on],
    [pin('Transform', 'transform', 'All of it together, for the Transform of something flat.'), pin('Drag', 'point', 'How far one finger has pulled. It adds up over several pulls.'), pin('Pan', 'point', 'How far it was moved with several fingers.'), n('Zoom', 1, 'How large: 2 is twice as large. Twice as far apart is twice as large.'), n('Rotate', 0, 'How far it is turned, clockwise.', { unit: 'degrees' }),
      pin('Transform 3D', 'transform', 'The same for a thing in a 3D Renderer that stands facing you.', seldom), pin('Active', 'switch', 'On while fingers move it.', seldom), n('Fingers', 0, 'How many fingers the gesture has begun with. 0: there is none.', seldom)],
    [where, withN('Drag With', 1, 'pull Drag'), withN('Zoom With', 2, 'zoom'), withN('Rotate With', 2, 'turn it'), withN('Pan With', 3, 'move it'), units('Picture'), reach]),

  'artlux/touch-orbit@1': row('TouchOrbit', 'orbit, camera, orbit controls, turntable, look around, touch, pinch, zoom, pan, viewer, gesture, multitouch, inspect model', 'Lets the fingers look around a model: one goes around it, two zoom, three move it. Wire its outputs to the pins of an OrbitCamera that have the same names.',
    [pin('Reset', 'event', 'Goes softly back to the first view.'), n('Yaw', 0, 'The first view: from which side.', turns), n('Pitch', 0.06, 'The first view: from how high.', { min: -0.25, max: 0.25, ...turns }), n('Distance', 1200, 'The first view: how far away.', { min: 1 }), ...x3('Target', 'The first view: what one looks at.', seldom),
      pin('Focus', 'event', 'Goes softly to the place in Focus X, Y and Z, and looks at it from outside.', seldom), ...x3('Focus', 'The place to go to, such as a part of a model.', seldom), n('Focus Size', 0, 'How large the thing there is: it then fills about half of the picture. 0: as far away as now.', { min: 0, ...seldom }),
      n('Min Distance', 300, 'Nearer than this nobody gets.', { min: 1 }), n('Max Distance', 4000, 'Farther away than this nobody gets.', { min: 1 }), n('Min Pitch', 0.01, 'Lower than this nobody gets: 0 is level with the target.', { min: -0.25, max: 0.25, ...turns, ...seldom }), n('Max Pitch', 0.24, 'Higher than this nobody gets: 0.25 is straight from above.', { min: -0.25, max: 0.25, ...turns, ...seldom }), n('Pan Limit', 500, 'How far the target can be moved away from the first one.', { min: 0, ...seldom }),
      n('Speed', 1, 'How far it turns: with 1, a pull over the whole height is half a turn.', { min: 0 }), n('Smooth', 0.12, 'How long it runs on after the fingers.', { min: 0, ...s, ...seldom }), n('Angle', 45, 'The Angle of the OrbitCamera. Only when you have changed it there.', { min: 1, max: 160, unit: 'degrees', ...seldom }), on],
    [n('Yaw', 0, 'For Yaw of the OrbitCamera.', turns), n('Pitch', 0.06, 'For Pitch of the OrbitCamera.', turns), n('Distance', 1200, 'For Distance of the OrbitCamera.'), n('Target X', 0, 'For Target X of the OrbitCamera.'), n('Target Y', 0, 'For Target Y of the OrbitCamera.'), n('Target Z', 0, 'For Target Z of the OrbitCamera.'), pin('Active', 'switch', 'On while fingers move it.', seldom)],
    [where, withN('Orbit With', 1, 'go around it'), withN('Zoom With', 2, 'zoom'), withN('Pan With', 3, 'move it'), reach]),
};
