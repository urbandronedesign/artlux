// The help patch of *TrackingPicture*: everybody is seen, and the number of them sets the size of the dots. It runs with the simulated people of the page Controls.
import type { HelpPatch } from '@artlux/ix-contracts';
import { node, of, patch, screen } from './make.ts';

export const TRACKING_PICTURE_HELP: HelpPatch = patch({ use: of('tracking-picture'), show: 'people', title: 'TrackingPicture: everybody, at once',
  tryThis: 'Click on the floor to add people, and pull one of them. Then switch Numbers on, and set Seconds to 3.',
  notes: ['Each has a dot in a colour of their own, and a tail. Walking, they also get an arrow.', 'It hears the sensor by itself. Here People counts too: with more of them, the dots get smaller.'],
  columns: [{ count: node('people') }, { smaller: node('map-range', undefined, { in: { 'In Min': { value: 1 }, 'In Max': { value: 10 }, 'Out Min': { value: 48 }, 'Out Max': { value: 24 } } }) }, { everybody: node('tracking-picture', { Size: 'As the screen' }) }, { wall: screen() }],
  wires: 'count.Count > smaller.Input; smaller.Output > everybody.Radius; everybody.Picture > wall.Picture' });
