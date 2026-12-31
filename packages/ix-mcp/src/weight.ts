// What the pictures and models of a piece cost on the graphics card, said in one line where an assistant works anyway. Only a hint: nothing is ever refused for its weight.
import type { Project, Weight } from '@artlux/ix-contracts';
import { CARD_BUDGET, cardSum, cardText, enoughFor, weightText } from '@artlux/ix-contracts';
import { bytesAt, edgeOf, heightOf, pixels, seenAt } from '@artlux/ix-content/fit';
import { sameFile, usesByFile, usesFor, usesOf } from '@artlux/ix-content/uses';
import type { Use } from '@artlux/ix-content/uses';
import { graphAt } from '@artlux/ix-project';
import { plural, quote, some } from './text.ts';

export type Weights = Record<string, Weight>;
const ONCE = 1024;
const placeOf = (p: Project): string => (Object.values(p.room.outputs).some(o => o.kind === 'table') ? 'On this table' : 'On this screen');

const nameOf = (file: string) => quote(file.replace(/^assets\//i, ''), 120).slice(1, -1);

/** What to say of one file: what it weighs, and if its pictures are too large for how large it is seen. */
export function weighed(p: Project, file: string, w: Weight, uses: readonly Use[]): { text: string; saves: number; /** The size that is enough. */ to?: number } {
  const text = `${weightText(nameOf(file), w)}${w.size && uses.some(u => bare(p, u)) ? `; no Size, so ${units(w.size * METRE)} units long (1 m in the file is 1000 units)` : ''}`, edge = edgeOf(w), H = heightOf(p);
  if (!edge) return { text, saves: 0 };
  const px = seenAt(p, uses), now = cardSum([w]);
  if (px !== null) { const n = enoughFor(px); return edge > n ? { text: `${text}. TOO LARGE: its largest picture is ${edge}. ${placeOf(p)} it is about ${Math.round(px)} px large: ${n} is enough, and that weighs ${cardText(bytesAt(w, n))}`, saves: now - bytesAt(w, n), to: n } : { text, saves: 0 }; }
  const all = enoughFor(H / 1.5);
  if (edge > all) return { text: `${text}. TOO LARGE: its largest picture is ${edge}, and the whole ${placeOf(p).endsWith('table') ? 'table' : 'screen'} is ${H} px high: ${all} is enough for anything on it`, saves: now - bytesAt(w, all), to: all };
  return { text: edge > ONCE && uses.length ? `${text}. Its largest picture is ${edge}: right only for a thing that is seen ${Math.round(edge / 1.5)} px large or more. For 300 px 512 is enough` : text, saves: 0 };
}
const how = (can?: boolean) => `${can ? 'Only makeFit changes the size of pictures' : 'No tool here changes a file'}. Files are taken out on the page Content. What to do first: find "scene too heavy".`;

/** The files of the piece whose weight counts. */
export const named = (p: Project): string[] => [...new Set(usesOf(p).map(u => u.file))];
/** The whole piece: the sum, the five heaviest, what is too large, what nobody shows. Empty: there is nothing to say. `all`: also what no node names. */
export function sumLines(p: Project, weights: Weights, brief = false, /** The app makes the light ones itself. */ can?: boolean): string[] {
  const by = usesByFile(usesOf(p)), rows = Object.entries(weights).map(([file, w]) => { const uses = usesFor(by, file); return { file, w, uses, bytes: cardSum([w]), ...weighed(p, file, w, by.get(sameFile(file)) ?? []) }; })
    // Of a folder of pictures one is on the card at a time: a hundred of them are no weight.
    .filter(r => !r.uses.length || r.uses.some(u => !u.folder)).sort((a, b) => b.bytes - a.bytes || (a.file < b.file ? -1 : 1));
  // A node that goes nowhere is never drawn, so its file never reaches the card.
  const wireless = (u: Use) => { const g = u.node ? graphAt(p, u.graph) : undefined; return !!g && /^artlux\/(model|image)-file@/.test(g.nodes[u.node]?.use ?? '') && !g.wires.some(w => w.from[0] === u.node); };
  const used = rows.filter(r => r.uses.some(u => !wireless(u))), alone = rows.filter(r => r.uses.length && r.uses.every(wireless)), idle = rows.filter(r => !r.uses.length), sum = cardSum(used.map(r => r.w)), large = used.filter(r => r.saves > 0); if (!rows.length || brief && !used.length) return [];
  const size = sum > CARD_BUDGET.large ? `MORE than a large scene should have (${cardText(CARD_BUDGET.large)})` : sum > CARD_BUDGET.normal ? `more than a normal piece should have (${cardText(CARD_BUDGET.normal)}); a large scene may have ${cardText(CARD_BUDGET.large)}` : `below ${cardText(CARD_BUDGET.normal)}: good`;
  const head = `The pictures of ${plural(used.length, 'file')} weigh ${cardText(sum)} on the graphics card: ${size}.`;
  const names = some(large.map(r => `${nameOf(r.file)} with ${r.to}`), 8), ask = `${can ? `TOO LARGE: ${names}. Propose it when the author wants it lighter or smoother: {"do":"makeFit","file":${quote(large[0]?.file ?? '', 200)},"size":${large[0]?.to ?? 512}}. The original stays` : `ONLY THE AUTHOR can save these again with smaller pictures, so your last message must name them: ${names}`}. Then it is ${cardText(Math.max(0, sum - large.reduce((k, r) => k + r.saves, 0)))}.`;
  if (brief) return [`${head}${large.length ? ` ${ask} All of it: look at ["assets"].` : ''}`];
  return ['## weight on the graphics card', head, ...(used.length ? ['The heaviest:', ...used.slice(0, 5).map(r => `- ${r.text}`)] : []), ...(large.some(r => !used.slice(0, 5).includes(r)) ? [`Too large as well: ${some(large.filter(r => !used.slice(0, 5).includes(r)).map(r => nameOf(r.file)), 20)}`] : []),
    ...(alone.length ? [`Nodes that go nowhere, so nobody sees them and they are not in the sum: ${some(alone.flatMap(r => r.uses.map(u => `${u.graph}/${u.node} (${nameOf(r.file)}, ${cardText(r.bytes)} if it were wired)`)), 12)}.`] : []), ...(idle.length ? [`No node uses: ${some(idle.map(r => nameOf(r.file)), 20)}. They cost nothing on the card, but they travel with the project.`] : []), ...(large.length ? [ask] : []), ...(large.length || idle.length ? [how(can)] : [])];
}
const units = (n: number) => (n >= 10 ? Math.round(n).toLocaleString('en') : String(+n.toPrecision(2))), METRE = 1000;
/** What no Size stands on, and no wire: such a model comes as large as it was made. */
const bare = (p: Project, u: Use): boolean => { const g = u.node ? graphAt(p, u.graph) : undefined, n = g?.nodes[u.node!], x = n?.in?.Size; return !!n && /^artlux\/model-file@/.test(n.use) && !g!.wires.some(w => w.to[0] === u.node && w.to[1] === 'Size') && (!x || 'value' in x && x.value === 0); };
/** Models that are drawn many times larger or smaller than the picture: mostly a forgotten Size. A ground may be meant so: it is only a hint. */
export function sizeLines(p: Project, weights: Weights): string[] {
  const H = heightOf(p), odd: string[] = [];
  for (const u of usesOf(p)) {
    const made = (weights[u.file]?.size ?? 0) * METRE; if (!made || !graphAt(p, u.graph)?.wires.some(w => w.from[0] === u.node)) continue;
    const px = pixels(p, u, made), none = bare(p, u), part = px !== null ? px / H : none ? made / METRE : null; if (part === null || part <= 4 && part >= 0.01) continue;
    odd.push(`${u.graph}/${u.node} (${nameOf(u.file)}${none ? `, ${units(made)} units, no Size` : ''}) ${px === null ? 'is seen as large as only the playing piece can tell' : `is about ${part > 1 ? `${units(part)} times as high as the picture` : `${units(px)} px high`}`}`);
  }
  return odd.length ? [`VERY LARGE OR SMALL MODELS: ${some(odd, 5)}. Without Size 1 m in the file is 1000 units, and a picture without a camera is 1000 units high. Set Size, its longest side in units, if that is not meant.`] : [];
}
/** What came with a change. */
export function newLines(was: Project, now: Project, weights: Weights): string[] {
  const had = new Set(named(was).map(sameFile)), by = usesByFile(usesOf(now)), l = Object.entries(weights).filter(([f]) => !had.has(sameFile(f)));
  return l.slice(0, 5).map(([f, w]) => `${weighed(now, f, w, by.get(sameFile(f)) ?? []).text}.`);
}
