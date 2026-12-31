// The help of *TriggerZone*: one place that lights up, several at once, and the way back to the start. All run with the simulated people of the
// page Controls, and a sensor gives them the same node later. None has a wire to it.
import type { HelpPatch } from '@artlux/ix-contracts';
import { automata, channel, DARK, follows, is, node, of, patch, rgb, screen, WARM } from './make.ts';
import type { Idea } from './make.ts';
import { r2, with_ } from './draw.ts';

const how = (find: string, idea: Omit<Idea, 'use' | 'show'>): HelpPatch => ({ ...patch({ use: of('trigger-zone'), show: 'people', ...idea }), words: find });
const zone = (name: string, x: number) => node('trigger-zone', undefined, { name, ...is({ At: { x, y: 0 }, Width: 300 }) });

export const TRIGGER_ZONE_HELP: Record<string, HelpPatch> = {
  [of('trigger-zone')]: patch({ use: of('trigger-zone'), show: 'people', title: 'TriggerZone: a place that lights up', tryThis: 'Click in the middle of the floor: somebody stands there, and the plate lights up. Then set Width to 900.',
    notes: ['TriggerZone needs no wire to a sensor. Where says which floor or wall. With Shape on Circle, Width is all it needs: Height is gone.', 'Inside is on while somebody is there. The Damper makes the light come softly.', 'Under Outputs, on the page of the sensor, the mouse can pull the zone.'],
    columns: [{ here: node('trigger-zone') }, { soft: node('damper', undefined, is({ Time: 0.5 })) }, { paint: with_('fill-paint', { Colour: WARM }), line: with_('stroke', { Colour: WARM, Width: 8 }) }, { plate: with_('rectangle', { Width: 400, Height: 400 }) }, { sheet: r2() }, { wall: screen() }],
    wires: 'here.Inside > soft.Input; soft.Output > paint.Opacity; paint.Paint > plate.Paint; line.Paint > plate.Paint; plate.Layer > sheet.Layers; sheet.Picture > wall.Picture' }),
  'how:all-zones': how('all zones, any zone, zone logic, combination, every pad, several zones, stand together', { title: 'All zones, any zone', tryThis: 'Put somebody left of the middle: the small dot comes. Put one in each of the three places: the big one comes.',
    notes: ['Three zones stand side by side: Left, Middle and Right.', 'AND is on when all of them have somebody. OR is on when one has somebody.'],
    columns: [{ left: zone('Left', -350) }, { middle: zone('Middle', 0), right: zone('Right', 350) }, { all: node('and'), any: node('or') }, { big: with_('circle', { At: { x: 0, y: 120 }, Radius: 220 }), small: with_('circle', { At: { x: 0, y: -300 }, Radius: 60 }) }, { sheet: r2() }],
    wires: 'left.Inside > all.Input; middle.Inside > all.Input; right.Inside > all.Input; left.Inside > any.Input; middle.Inside > any.Input; right.Inside > any.Input; all.Output > big.Enabled; any.Output > small.Enabled; big.Layer > sheet.Layers; small.Layer > sheet.Layers' }),
  'how:empty-start': how('return to start, nobody for a while, empty for, reset, attract, idle, start again', { title: 'Nobody for a while: back to the start', tryThis: 'Click in the middle of the floor: it gets warm. Take everybody away: soon it is cold again. Then set Empty For to 8.',
    notes: ['Comes starts the story. Long Empty says that the zone was empty long enough.', 'The Channel carries Long Empty to the arrow that goes back.'],
    channels: { gone: channel('nobody', 'switch', false), light: channel('light', 'colour', rgb('0b1026'), { write: 'logic' }) },
    columns: [{ here: node('trigger-zone', undefined, is({ Width: 900, Height: 700, 'Empty For': 3 })) }, { gone: node('channel', { Channel: 'gone' }) }, { story: automata('Story', { first: 'start', states: { start: { name: 'Start', at: [0, 0], sets: [{ channel: 'light', to: DARK }] }, play: { name: 'Play', at: [280, 0], sets: [{ channel: 'light', to: WARM }] } },
      arrows: [{ id: 'a1', from: 'start', to: 'play', when: { word: 'Comes' } }, { id: 'a2', from: 'play', to: 'start', when: { value: { all: [{ channel: 'gone', op: 'is', value: true }] } } }] }) }, { colour: { ...node('fill'), ...follows('Colour', 'light') } }, { wall: screen() }],
    wires: 'here.Long Empty > gone.Value; here.Comes > story.Comes; colour.Picture > wall.Picture' }),
};
