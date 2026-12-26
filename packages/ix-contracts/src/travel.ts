// The nodes for places that travel: make room for something, walk along a line, look where one goes. Pins, texts and search words in one place; the code is in ix-graph (travel.ts).
// All three say a direction in the same way, as Rotation of a Transform turns: 0 is to the right, 90 is down. So a drawing that looks to the right looks where it goes.
import { DRAW } from './draw.ts';
import type { LibraryPins } from './library.ts';
import type { PinSpec } from './nodes.ts';

type More = Partial<PinSpec>;
const many: More = { also: ['list'] }, seldom = { optional: true } as const, degrees = { unit: 'degrees' }, share = { min: 0, max: 1 };
const n = (name: string, value: number, about: string, more: More = {}): PinSpec => ({ name, kind: 'number', value, about, ...more });
const at = (name: string, about: string, more: More = {}): PinSpec => ({ name, kind: 'point', value: { x: 0, y: 0 }, about, ...more });
const on = (name: string, value: boolean, about: string, more: More = {}): PinSpec => ({ name, kind: 'switch', value, about, ...more });
const row = (name: string, tags: string, about: string, ins: PinSpec[], out: PinSpec[], set?: PinSpec[]): LibraryPins => ({ name, category: '2D', tags: tags.split(', '), about, in: ins, out, ...(set && { set }) });

/** More places than this do not push. */
export const MOST_PUSHES = 100;
/** Which way a drawing looks as it was drawn, in degrees. */
export const LOOKS: Record<string, number> = { Right: 0, Down: 90, Left: 180, Up: 270 };

export const TRAVEL: Record<string, LibraryPins> = {
  'artlux/push-away@1': row('PushAway', 'push, push away, repel, repulsion, avoid, attract, attractor, magnet, force, force field, make room, keep out, obstacle, step aside, swerve, away from finger, displace points',
    'Points make room for a puck or a finger, and come back behind it. Each point stays the same one in the list. For copies in 3D, take MovePoints.',
    [at('Points', 'The points that make room, such as Points of a Wanderer or of a GridSpread.', many),
      at('Places', 'What they keep away from: At of a Puck, Points of Touches. In the same Units as Points.', { many: true, value: [] }),
      n('Radius', 120, 'How far around a place it stays free, when Strength is 1. A list gives each place its own.', { min: 0, ...many }),
      n('Strength', 1, '0 does nothing, below 0 they attract. Wire Here of the Puck, through a Damper for a soft start. One for each place.', { min: -1, max: 1, many: true }),
      n('Soft', 0.5, 'How far outside the Radius the others make room too. 0: only those inside it, 1: up to three times as far.', { ...share, ...seldom })],
    [at('Points', 'The same points in the same order, moved.', many), n('Angle', 0, 'Where each was pushed to: 0 is to the right, 90 is down. For Rotation. Not pushed: 0.', { ...degrees, ...many }), n('Near', 0, 'How near each is to a place: 1 is on it, 0 is too far away to feel it.', { ...share, ...many })]),
  'artlux/sample-path@1': row('SamplePath', 'point on path, along a path, along a line, follow path, follow line, motion path, path animation, walk, travel, rail, track, spline, curve, bezier, svg, places on a line, sampler',
    'Gives a place on a line and the direction of the line there, for things that travel. The line is an SVG path, as for Path.',
    [{ ...DRAW['artlux/path@1']!.in.find(p => p.name === 'SVG Path')!, about: 'The line, in the letters and numbers of an SVG path. The same text in a Path draws it.' },
      n('Part', 0, 'Where on the line: 0 is its start, 1 its end. The speed is even. A list gives many places.', many),
      on('Loop', true, 'On: above 1 it begins again. Off: it stays at the end.', seldom), on('Closed', false, 'On: from the end it goes straight back to the start.', seldom),
      { name: 'Transform', kind: 'transform', value: null, about: 'Moves, turns and sizes the line. Wire the same one to the Path that draws it.', ...seldom }],
    [at('Points', 'The place on the line. For At of a shape.', many), n('Angle', 0, 'The direction of the line there. In Rotation, a drawing that looks to the right then looks where it goes.', { ...degrees, ...many }), n('Length', 0, 'How long the whole line is, in units.')]),
  'artlux/heading@1': row('Heading', 'look where you go, look ahead, look where it goes, direction of travel, face forward, direction, orientation, orient, velocity, steer, turn towards, align, swim, fly, follow the way',
    'Turns each thing so that it looks where it goes. Points go in, and Transform is ready for a shape or a picture.',
    [at('Points', 'The places that move, such as Points of a Wanderer or of PushAway. One that rests keeps looking as it did.', many), n('Smooth', 0.15, 'How softly it turns. 0 turns at once.', { min: 0, max: 10, unit: 's', ...seldom })],
    [{ name: 'Transform', kind: 'transform', value: null, about: 'Place and turn together, for Transform of a shape. Wire nothing to its At.', ...many }, n('Angle', 0, 'Where each goes: 0 is to the right, 90 is down.', { ...degrees, ...many })],
    [{ name: 'Looks', kind: 'choice', value: 'Right', choices: Object.keys(LOOKS), about: 'Which way the drawing itself looks.' }, on('Upright', true, 'On: it never lies on its back. On its way back it is mirrored. Only when it looks to the right or to the left.')]),
};
