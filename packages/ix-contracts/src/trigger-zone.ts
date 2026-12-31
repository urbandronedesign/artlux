// *TriggerZone*: one place on a floor or a wall, and what a show asks of it: is somebody there, how many, and for how long? The rule of its waits
// is that of the zones of ArtLux Show. Places are units of the picture, as People gives them. It needs no wire: *Where* says which area.
import type { LibraryPins } from './library.ts';
import type { Pins, PinSpec } from './nodes.ts';
import type { Value } from './values.ts';

export const TRIGGER_ZONE = 'artlux/trigger-zone@1';
/** What the node begins with, and what a zone on the page *Sensor* is while nothing else is said. */
export const ZONE_SIZE = 400;

const more = { optional: true } as const, num = (name: string, value: number, about: string, rest: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'number', value, min: 0, about, ...rest }),
  on = (name: string, about: string, rest: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'switch', value: false, about, ...rest });

export const TRIGGER_ZONE_PINS: Record<string, LibraryPins> = {
  [TRIGGER_ZONE]: {
    name: 'TriggerZone', category: 'Controls',
    tags: ['zone', 'zones', 'trigger', 'area', 'occupied', 'empty', 'dwell', 'enter', 'exit', 'leave', 'door', 'stand here', 'how long', 'how many', 'at least', 'presence', 'step on'],
    about: 'A place on the floor or wall: is somebody there, how many, how long? Needs no wire. At, Width and Height are units of the picture (1000 high), not mm. "Nobody for 10 s": Empty For 10, output Long Empty. Many places: HitZone.',
    in: [
      { name: 'At', kind: 'point', value: { x: 0, y: 0 }, also: ['list'] },
      num('Width', ZONE_SIZE, ''), num('Height', ZONE_SIZE, ''),
      num('Stay For', 5, '', { unit: 's', max: 3600 }), num('Empty For', 5, '', { unit: 's', max: 3600 }),
      num('People Needed', 1, '', { min: 1, max: 100, ...more }), num('In After', 0.2, '', { unit: 's', max: 60, ...more }), num('Out After', 0.5, '', { unit: 's', max: 60, ...more }),
      { name: 'Enabled', kind: 'switch', value: true, ...more },
    ],
    out: [
      on('Inside', ''), num('Count', 0, ''),
      { name: 'Comes', kind: 'event' }, { name: 'Goes', kind: 'event' },
      on('Stays', ''), on('Long Empty', ''),
      on('Empty', '', more), num('Time', 0, '', { unit: 's', ...more }), num('Empty Time', 0, '', { unit: 's', ...more }),
    ],
    set: [
      { name: 'Where', kind: 'text', value: '' },
      { name: 'Shape', kind: 'choice', value: 'Rectangle', choices: ['Rectangle', 'Circle'] },
    ],
  },
};
/** A circle has a width alone. */
export const triggerZonePins = (set: Record<string, Value>): Pins => { const d = TRIGGER_ZONE_PINS[TRIGGER_ZONE]!; return set.Shape === 'Circle' ? { ...d, in: d.in.filter(p => p.name !== 'Height') } : d; };
