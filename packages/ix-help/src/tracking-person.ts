// *Person*: the two things it is for. A light that is somebody's own for the whole visit, and a lamp for whoever is nearest. Both run with the simulated people of the page Controls.
import type { HelpPatch } from '@artlux/ix-contracts';
import { COLD, is, node, of, patch, screen, WARM } from './make.ts';
import { r2, with_ } from './draw.ts';

const person = (name: string, set: Record<string, string> = {}, values: Record<string, number> = {}) => node('person', Object.keys(set).length ? set : undefined, { name, ...(Object.keys(values).length && is(values)) });
const spot = () => with_('circle', { Radius: 110 });

export const PERSON_HELP: Record<string, HelpPatch> = {
  [of('person')]: patch({ use: of('person'), show: 'people', title: 'Person: two lights that never swap', tryThis: 'Add two people on the floor. Take the first one away: the other light does not jump to their place.',
    notes: ['Each Person keeps one visitor. Place 0 and Place 1 are never the same one.', 'With People all move up in the list when somebody leaves. Here nobody moves up.', 'Choose has two more ways. Number: one visitor, by a number from Ids of People. Nearest: whoever is nearest to At.'],
    columns: [{ first: person('First'), second: person('Second', {}, { Place: 1 }) }, { warm: with_('fill-paint', { Colour: WARM }), cold: with_('fill-paint', { Colour: COLD }) }, { one: spot(), two: spot() }, { sheet: r2() }, { wall: screen() }],
    wires: 'first.At > one.At; first.Here > one.Enabled; warm.Paint > one.Paint; second.At > two.At; second.Here > two.Enabled; cold.Paint > two.Paint; one.Layer > sheet.Layers; two.Layer > sheet.Layers; sheet.Picture > wall.Picture' }),
  'how:nearest-lamp': { ...patch({ use: of('person'), show: 'people', title: 'Person: a lamp follows the nearest', tryThis: 'Watch the lamp go to whoever is nearest to the middle. Then set Reach to 200.',
    notes: ['Nearest looks from At, here the middle. It changes to another one only when they are clearly nearer.', 'When nobody is there, the lamp fades out where they stood.'],
    columns: [{ near: person('Nearest one', { Choose: 'Nearest' }) }, { fade: node('damper', undefined, is({ Time: 0.6 })) }, { paint: with_('fill-paint', { Colour: WARM }) }, { soft: with_('soft', { Blur: 70 }) }, { lamp: with_('circle', { Radius: 160 }) }, { sheet: r2() }, { wall: screen() }],
    wires: 'near.Here > fade.Input; fade.Output > paint.Opacity; paint.Paint > soft.Paint; soft.Paint > lamp.Paint; near.At > lamp.At; lamp.Layer > sheet.Layers; sheet.Picture > wall.Picture' }), words: 'nearest person, closest visitor, spotlight, follow somebody, who is closest' },
};
