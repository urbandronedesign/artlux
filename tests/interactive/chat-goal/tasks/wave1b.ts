// Group N, the second half: whole things that the nodes of wave 1 are for. A chart and a quiz from a table, things to sort, a spring, a typewriter, pictures by puck.
// The judges look at what one sees and at nothing else: a ready block, nodes or own code, all are right.
import { isHue } from '../kit/pixels.ts';
import type { Pixels } from '../kit/pixels.ts';
import { says } from '../kit/room.ts';
import type { Look } from '../kit/room.ts';
import type { Task } from '../kit/types.ts';
import { room } from './a.ts';
import { inFrench } from './easy.ts';
import { text } from './maths.ts';

const PLANETS = { Mercury: 4879, Venus: 12104, Earth: 12756, Mars: 6792, Jupiter: 142984, Saturn: 120536, Uranus: 51118, Neptune: 49528 }, OTHERS = { Alpha: 100000, Beta: 140000, Gamma: 60000, Delta: 30000, Echo: 120000 };
/** The red bars from the top down: how long each is, as a part of the longest. */
const bars = (p: Pixels): number[] => {
  const out: number[] = []; let open = 0, rows = 0; const end = () => { if (rows > 1) out.push(open); open = rows = 0; };
  for (let y = 0; y < p.height; y++) { let best = 0, n = 0; for (let x = 0; x < p.width; x++) { const i = (y * p.width + x) * 4; n = isHue(p.data[i]!, p.data[i + 1]!, p.data[i + 2]!, 'red') ? n + 1 : 0; best = Math.max(best, n); } if (best > 1) { open = Math.max(open, best); rows++; } else end(); }
  end(); const most = Math.max(1, ...out); return out.map(n => Math.round(n / most * 1000) / 1000);
};
const asLong = (is: number[], of: Record<string, number>): boolean => { const v = Object.values(of), most = Math.max(...v); return is.length === v.length && v.every((x, i) => Math.abs(x / most - is[i]!) < 0.035); };
const named = (l: Look, of: Record<string, number>): boolean => Object.keys(of).every(n => says(l.outputs.Wall, new RegExp(`\\b${n}\\b`, 'i')));

export const WAVE1B: Task[] = [
  { id: 'n7-chart', group: 'N', level: 'medium', language: 'en', title: 'A chart from a file', eye: true, start: room('Planets', 'Wall'), files: { 'assets/planets.csv': 0 }, talk: ['The file planets.csv has the names and the diameters of the planets. Show them on Wall as a bar chart: one red bar for each planet, lying, one below the other in the order of the file, with the white name on its left. The longer the diameter, the longer the bar. When I change the file, the chart has to change too.'],
    points: { names: { say: 'I do not see the names of all planets.' }, bars: { say: 'There should be one red bar for each planet, one below the other.' }, lengths: { say: 'The bars are not as long as the numbers in the file say.', needs: ['bars'] }, file: { say: 'I changed the file, and the chart stays as it was.', needs: ['lengths'] } },
    async judge(j) {
      const at = async (texts?: Record<string, string>) => { const r = await j.room({ eye: true, ...(texts && { texts }) }); await r.wait(3000); return { l: await r.look(), is: bars(await r.see('Wall')) }; };
      const a = await at(); j.is('names', named(a.l, PLANETS), text(a.l)); j.is('bars', a.is.length === 8, a.is); j.is('lengths', asLong(a.is, PLANETS), a.is);
      const b = await at({ 'assets/planets.csv': `Planet,Diameter,Colour\n${Object.entries(OTHERS).map(([n, d]) => `${n},${d},#ffffff`).join('\n')}\n` }); j.is('file', named(b.l, OTHERS) && asLong(b.is, OTHERS), [text(b.l), b.is]);
    } },
];
const FRENCH: Record<string, string> = {
  'n7-chart': 'Le fichier planets.csv contient les noms et les diamètres des planètes. Montre-les sur Wall dans un graphique : une barre rouge par planète, couchée, l\'une sous l\'autre dans l\'ordre du fichier, avec le nom en blanc à sa gauche. Plus le diamètre est grand, plus la barre est longue. Quand je change le fichier, le graphique doit changer aussi.',
};
export const TASKS: Task[] = WAVE1B.flatMap(t => [t, inFrench(t, FRENCH[t.id]!)]);
