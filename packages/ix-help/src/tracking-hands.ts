// Hands on a wall, and people who look the way they walk. A hand is played with the mouse on the picture of a wall, so the patch of *Hands* brings a wall of its own.
import { areaDefault } from '@artlux/ix-contracts';
import type { HelpPatch } from '@artlux/ix-contracts';
import { is, node, of, patch, screen, WARM } from './make.ts';
import { r2, with_ } from './draw.ts';

/** The patch with the screen `output` as the wall for hands, as large as the wall of the room of the guide. */
function walled(h: HelpPatch, output: string): HelpPatch {
  h.project.room.areas = { wall: { ...areaDefault([output], { surface: 'MUR', width: 5.825, height: 3.125 }), name: 'Wall', kind: 'touch' } };
  return h;
}
/** An arrow with its tip up: so it walks tip first. */
const ARROW = [{ x: 0, y: -90 }, { x: 60, y: 60 }, { x: 0, y: 25 }, { x: -60, y: 60 }];

export const HANDS_HELP: Record<string, HelpPatch> = {
  'artlux/hands@1': walled(patch({ use: of('hands'), show: 'people', title: 'Hands: a light at each one', tryThis: 'Press on the picture of the wall and pull: a light follows your hand. Then click Circle and set Radius to 150.',
    notes: ['Points has one place for each hand on the wall. Circle draws one light at each.', 'The mouse on the wall is a hand. In the room, the sensor gives them.', 'To press buttons, take Touches.'],
    columns: [{ hands: node('hands') }, { paint: with_('fill-paint', { Colour: WARM }) }, { dots: with_('circle', { Radius: 80 }) }, { sheet: r2() }, { wall: screen() }],
    wires: 'hands.Points > dots.At; paint.Paint > dots.Paint; dots.Layer > sheet.Layers; sheet.Picture > wall.Picture' }), 'wall'),
  'how:arrow-walks': { ...patch({ use: of('people'), show: 'people', title: 'People: an arrow that walks along', tryThis: 'Watch each arrow: its tip goes where the walker goes. Then click Polygon and set Smooth to 1.',
    notes: ['Transforms of People has the place of each one, turned the way they walk.', 'Wire it into Transform of a shape, a model or a Group. Draw the tip upwards.'],
    columns: [{ people: node('people') }, { paint: with_('fill-paint', { Colour: WARM }) }, { arrow: node('polygon', undefined, is({ Points: ARROW })) }, { sheet: r2() }, { wall: screen() }],
    wires: 'people.Transforms > arrow.Transform; paint.Paint > arrow.Paint; arrow.Layer > sheet.Layers; sheet.Picture > wall.Picture' }), words: 'arrow, walking way, direction, turn with walking, face forward, heading, model follows person' },
};
