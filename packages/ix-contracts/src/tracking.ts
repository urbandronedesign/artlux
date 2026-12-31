// The category *Tracking*: the nodes that hear the sensor of the room. Who asks whether a project needs the sensor, or has people, asks here
// and never for the name of one node: a project with only one of the others would hear nothing.
import type { Project } from './document.ts';
import type { LibraryPins } from './library.ts';
import type { Pins } from './nodes.ts';
import type { Value } from './values.ts';
import { HANDS_PINS, PEOPLE } from './people.ts';
// Each step writes only at its own mark, and takes the mark away. The imports of their pins:
//
//
//
import { PERSON_BY_SETTINGS, PERSON_PINS } from './person.ts';
//
//
//
import { TRIGGER_ZONE_PINS, triggerZonePins, TRIGGER_ZONE } from './trigger-zone.ts';

/** The pins of the other nodes of the category, for the library. All that stand here hear the sensor. */
export const TRACKING_PINS: Record<string, LibraryPins> = {
  ...HANDS_PINS,
  //
  //
  //
  ...PERSON_PINS,
  //
  //
  //
  ...TRIGGER_ZONE_PINS,
};
/** Of these, the nodes whose pins depend on their settings. */
export const TRACKING_BY_SETTINGS: Record<string, (set: Record<string, Value>) => Pins> = {
  //
  //
  //
  ...PERSON_BY_SETTINGS,
  //
  //
  //
  [TRIGGER_ZONE]: triggerZonePins,
};
/** The nodes that hear the sensor: their setting *Where* is the name of an area of the room. */
export const HEARS_SENSOR: ReadonlySet<string> = new Set([
  PEOPLE,
  ...Object.keys(TRACKING_PINS),
  // A node of `DRAW` has its pins there, and stands here by its name:
  'artlux/tracking-picture@1',
]);
/** Whether something in the project, a block or a puck UI too, hears the sensor. */
export const hearsSensor = (p: Project): boolean => [p.root, ...Object.values(p.blocks).map(b => b.graph), ...Object.values(p.pucks).map(u => u.graph)].some(g => Object.values(g.nodes).some(n => HEARS_SENSOR.has(n.use)));
