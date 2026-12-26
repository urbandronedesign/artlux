// The contact sheet of the widgets: each one in all its states, through the real measures, places and drawing. `?w=radial-menu`: one of them; without it, all in the four styles.
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '../../../src/renderer/styles/tokens.css';
import '../src/puck.css';
import './sheet.css';
import { useLayoutEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { itemsOf, STYLES } from '@artlux/ix-contracts';
import type { Colour, GraphNode, Project, Value } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { Disc } from '../src/disc.tsx';
import { FACES } from '../src/face.tsx';
import { arrange, PUCK_MM, thingsOf } from '../src/layout.ts';
import type { Where } from '../src/layout.ts';
import { Page } from '../src/page.tsx';

type Node = Partial<GraphNode> & { use: string };
const FIVE = 'Forest\nRiver\nMountains\nVillage\nHarbour', LONG = 'Where are we now?\nA walk along the river\nMusic and dance\nDonaudampfschiff', EIGHT = 'Bread\nHoney\nCheese\nApples\nWine\nOlives\nSalt\nHerbs', EIGHT_LONG = 'The first spring\nA summer night\nHarvest\nOctober fog\nFirst snow\nThe long winter\nIce breaks\nMigration';
const ICONS = ['Map', 'Film', 'Music', 'Question', 'Info', 'Clock', 'Book', 'Globe'], icons = (n: number) => Object.fromEntries(ICONS.slice(0, n).map((v, i) => [`Icon ${i + 1}`, v])), pictures = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`Picture ${i + 1}`, `assets/${i + 1}.jpg`]));
interface Cell { title: string; node: Node | Node[]; out?: Record<string, Value>; at?: [number, number]; press?: string; style?: string; colour?: Colour; /** What plays under it. */ on?: 'sand' | 'water' }
const AMBER: Colour = { r: 0.98, g: 0.76, b: 0.36 }, TEAL: Colour = { r: 0.36, g: 0.82, b: 0.78 }, ROSE: Colour = { r: 0.95, g: 0.47, b: 0.5 }, WHITE: Colour = { r: 1, g: 1, b: 1 };
const TABLE = { w: 1660, h: 930 }, menu = (use: string, items = FIVE, set: Record<string, Value> = {}): Node => ({ use, name: 'Places', set: { Items: items, ...set } });
function menus(use: string, extra: (n: number) => Record<string, Value> = () => ({})): Cell[] {
  const n = (items: string) => itemsOf(items).items.length, m = (items: string, set = {}) => menu(use, items, { ...extra(n(items)), ...set });
  return [{ title: 'at rest', node: m(FIVE) }, { title: 'pressed', node: m(FIVE), press: 'Forest' }, { title: 'chosen', node: m(FIVE), out: { Chosen: 'River' } }, { title: 'disabled', node: m(FIVE), out: { Enabled: false } },
    { title: 'long names', node: m(LONG), out: { Chosen: 'Music and dance' } }, { title: '2 items', node: m('Yes\nNo'), out: { Chosen: 'Yes' } }, { title: '8 items', node: m(EIGHT), out: { Chosen: 'Cheese' } }, { title: '8 long names', node: m(EIGHT_LONG), out: { Chosen: 'Harvest' } },
    { title: 'at the bottom edge', node: m(FIVE), at: [800, 875], out: { Chosen: 'River' } }, { title: 'in a corner, 8', node: m(EIGHT), at: [1605, 870] }, { title: 'at the left edge', node: m(FIVE), at: [50, 400] }, { title: 'white, Line', node: m(FIVE), colour: WHITE, out: { Chosen: 'River' } },
    { title: 'Solid', node: m(FIVE), style: 'Solid', out: { Chosen: 'River' }, colour: TEAL }, { title: 'Glass', node: m(FIVE), style: 'Glass', out: { Chosen: 'River' }, colour: TEAL }, { title: 'Soft', node: m(FIVE), style: 'Soft', out: { Chosen: 'River' }, colour: ROSE }, { title: 'Soft, white', node: m(FIVE), style: 'Soft', out: { Chosen: 'River' }, colour: WHITE }];
}
const styled = (node: Node, out: Record<string, Value>): Cell[] => STYLES.map((style, i) => ({ title: style, node, out, style, colour: [AMBER, TEAL, WHITE, ROSE][i]! }));
const num = (use: string, name: string, set: Record<string, Value>, out: Record<string, Value>, low: Record<string, Value>, high: Record<string, Value>): Cell[] => { const node = { use, name, set }; return [...styled(node, out), { title: 'lowest', node, out: low }, { title: 'highest', node, out: high }, { title: 'pressed', node, out, press: '' }, { title: 'disabled', node, out: { ...out, Enabled: false } }, { title: 'long name', node: { ...node, name: 'The height of the water in spring' }, out }, { title: 'bottom edge', node, out, at: [800, 875] }, { title: 'corner', node, out, at: [1605, 870] }, { title: 'right edge', node, out, at: [1610, 400] }]; };
const TEXT = 'Every autumn the birds gather on the lake before they leave. They wait for a clear night and a wind from the north.';
const SHEET: Record<string, Cell[]> = {
  'radial-menu': [...menus('radial-menu'), { title: 'a part of the ring', node: menu('radial-menu', FIVE, { Span: 200 }) }, { title: 'thin part, 3', node: menu('radial-menu', 'Start\nFilms\nQuiz', { Span: 140 }) }, { title: '3 items', node: menu('radial-menu', 'Start\nFilms\nQuiz') }, { title: 'large', node: menu('radial-menu', FIVE, { Size: 260 }) }, { title: 'corner, 8 long', node: menu('radial-menu', EIGHT_LONG), at: [1605, 870] }, { title: 'corner, 3', node: menu('radial-menu', 'Start\nFilms\nQuiz'), at: [1605, 870] }],
  'button-ring': [...menus('button-ring', icons), { title: 'without signs', node: menu('button-ring', FIVE) }, { title: 'without signs, 8', node: menu('button-ring', EIGHT) }, { title: 'large', node: menu('button-ring', FIVE, { Size: 260, ...icons(5) }) }, { title: 'no signs, long', node: menu('button-ring', LONG) }],
  carousel: [...menus('carousel'), { title: 'pictures', node: menu('carousel', FIVE, pictures(5)), out: { Chosen: 'River' } }, { title: 'half turned', node: menu('carousel', FIVE, pictures(5)), out: { Chosen: 'River', Between: 0.8 } }, { title: 'pictures, Soft', node: menu('carousel', FIVE, pictures(5)), style: 'Soft', out: { Chosen: 'River' } }, { title: 'pictures, corner', node: menu('carousel', FIVE, pictures(5)), at: [1605, 870] }],
  'arc-slider': [...num('arc-slider', 'Volume', { Channel: 'hour' }, { Value: 15 }, { Value: 0 }, { Value: 24 }), { title: 'two, at the edge', node: [{ use: 'arc-slider', name: 'Hour', set: { Channel: 'hour' } }, { use: 'arc-slider', name: 'Wind', set: { Channel: 'hour', Middle: -90 } }], out: { Value: 15 }, at: [800, 875] }, { title: 'two on one ring', node: [{ use: 'arc-slider', name: 'Hour', set: { Channel: 'hour' } }, { use: 'arc-slider', name: 'Wind', set: { Channel: 'hour', Middle: -90 } }], out: { Value: 15 } }, { title: 'at the bottom', node: { use: 'arc-slider', name: 'Hour', set: { Channel: 'hour', Middle: 180 } }, out: { Value: 15 } }, { title: 'on top', node: { use: 'arc-slider', name: 'Hour', set: { Channel: 'hour', Middle: 0 } }, out: { Value: 8 } }],
  dial: [...num('dial', 'Volume', { Channel: 'hour' }, { Value: 15 }, { Value: 0 }, { Value: 24 }), ...([['a number of its own', { Lowest: 1800, Highest: 2000 }], ['with a unit', { Lowest: -10, Highest: 30, Unit: 'm' }], ['only the number', { Lowest: 0, Highest: 100, Unit: '%', 'Show Text': false }], ['its own words', { Text: 'How much', Lowest: 0, Highest: 5000 }]] as [string, Record<string, Value>][]).flatMap(([title, x]) => ['Ring', 'Slider'].map((Look): Cell => ({ title: `${title}, ${Look}`, node: { use: 'dial', name: 'Year', set: { Channel: 'hour', Look } }, out: { Value: 15, ...x } }))),
    { title: 'only the number, corner', node: { use: 'dial', name: 'Year', set: { Channel: 'hour' } }, out: { Value: 15, Lowest: 1800, Highest: 2000, 'Show Text': false }, at: [1605, 870] }],
  'step-ring': [...num('step-ring', 'Season', { Min: 1, Max: 5 }, { Value: 3 }, { Value: 1 }, { Value: 5 }), { title: '2 steps', node: { use: 'step-ring', name: 'Speed', set: { Min: 1, Max: 2, Steps: 2 } }, out: { Value: 2 } }, { title: '12 steps', node: { use: 'step-ring', name: 'Month', set: { Min: 1, Max: 12, Steps: 12 } }, out: { Value: 5 } }],
  toggle: [...num('toggle', 'Sound', {}, { On: true }, { On: false }, { On: true }), { title: 'three', node: ['Sound', 'Names', 'Night'].map(name => ({ use: 'toggle', name })), out: { On: true } }],
  'xy-pad': num('xy-pad', 'Wind', {}, { X: 0.7, Y: 0.6 }, { X: 0, Y: 0 }, { X: 1, Y: 1 }),
  gauge: [...num('gauge', 'Water', {}, { Value: 0.64 }, { Value: 0 }, { Value: 1 }), ...styled({ use: 'gauge', name: 'Water', set: { Look: 'Round' } }, { Value: 0.64 }).slice(0, 4)],
  countdown: [...num('countdown', 'Time left', {}, { Done: 0.4 }, { Done: 0 }, { Done: 1 }), ...styled({ use: 'countdown', name: 'Time left', set: { Look: 'Round', Seconds: 90 } }, { Done: 0.4 })],
  badges: [...num('badges', 'Found', {}, { Done: 3 }, { Done: 0 }, { Done: 4 }), { title: 'of 8', node: { use: 'badges', name: 'Animals found', set: { Of: 8 } }, out: { Done: 5 } }],
  card: [...styled({ use: 'card', name: 'The great migration', set: { File: 'assets/2.jpg' } }, { Text: TEXT }), { title: 'no picture', node: { use: 'card', name: 'The great migration' }, out: { Text: TEXT } }, { title: 'only a title', node: { use: 'card', name: 'Welcome' }, out: {} }, { title: 'centred', node: { use: 'card', name: 'Touch the map', set: { Align: 'Centre', Size: 100 } }, out: {} }, { title: 'centred, with text', node: { use: 'card', name: 'The great migration', set: { Align: 'Centre' } }, out: { Text: TEXT } }, { title: 'corner', node: { use: 'card', name: 'The great migration', set: { File: 'assets/2.jpg' } }, out: { Text: TEXT }, at: [1605, 870] }, { title: 'missing file', node: { use: 'card', name: 'The great migration', set: { File: 'none' } }, out: { Text: 'Short.' } }],
  'arc-label': [...styled({ use: 'arc-label', name: 'The lake in autumn' }, {}), { title: 'below', node: { use: 'arc-label', name: 'The lake in autumn', set: { Side: 'Bottom' } } }, { title: 'both', node: [{ use: 'arc-label', name: 'The lake' }, { use: 'arc-label', name: 'turn the puck', set: { Side: 'Bottom', Size: 8 } }] }, { title: 'very long', node: { use: 'arc-label', name: 'A text that is much too long to stand on the ring around the puck in one line' } }, { title: 'bottom edge', node: { use: 'arc-label', name: 'The lake in autumn', set: { Side: 'Bottom' } }, at: [800, 875] }],
};
const together: Cell[] = STYLES.flatMap((style, i) => { const colour = [AMBER, TEAL, WHITE, ROSE][i]!, c = (node: Node | Node[], out: Record<string, Value> = {}): Cell => ({ title: style, style, colour, node, out });
  return [c(menu('radial-menu'), { Chosen: 'River' }), c(menu('button-ring', FIVE, icons(5)), { Chosen: 'River' }), c(menu('carousel', FIVE, pictures(5)), { Chosen: 'River' }), c([{ use: 'arc-slider', name: 'Hour', set: { Channel: 'hour' } }, { use: 'arc-slider', name: 'Wind', set: { Channel: 'hour', Middle: -90 } }, { use: 'arc-label', name: 'The lake' }], { Value: 15 }), c([{ use: 'step-ring', name: 'Month', set: { Min: 1, Max: 7, Steps: 7 } }], { Value: 4 }), c([{ use: 'countdown', name: 'Time left' }], { Done: 0.4 }), c([{ use: 'card', name: 'The great migration', set: { File: 'assets/2.jpg' } }], { Text: TEXT }), c([{ use: 'toggle', name: 'Sound' }, { use: 'xy-pad', name: 'Wind' }, { use: 'badges', name: 'Found' }], { On: true, X: 0.7, Y: 0.6, Done: 3 })]; });

/** What plays on the table may be bright, or restless: everything must still be read. */
const grounds: Cell[] = (['sand', 'water'] as const).flatMap(on => STYLES.flatMap((style, i) => { const c = (node: Node | Node[], out: Record<string, Value> = {}): Cell => ({ title: `${style}, ${on}`, on, style, colour: [AMBER, TEAL, WHITE, ROSE][i]!, node, out });
  return [c(menu('radial-menu'), { Chosen: 'River' }), c(menu('button-ring', FIVE, icons(5)), { Chosen: 'River' }), c(menu('carousel'), { Chosen: 'River' }), c([{ use: 'arc-slider', name: 'Hour', set: { Channel: 'hour' } }, { use: 'arc-slider', name: 'Wind', set: { Channel: 'hour', Middle: -90 } }, { use: 'arc-label', name: 'The lake' }], { Value: 15 }), c({ use: 'step-ring', name: 'Month', set: { Min: 1, Max: 7, Steps: 7 } }, { Value: 4 }), c({ use: 'gauge', name: 'Water' }, { Value: 0.64 }), c({ use: 'card', name: 'The great migration', set: { File: 'assets/2.jpg' } }, { Text: TEXT }), c([{ use: 'toggle', name: 'Sound' }, { use: 'xy-pad', name: 'Wind' }, { use: 'badges', name: 'Found' }], { On: true, X: 0.7, Y: 0.6, Done: 3 })]; }));

function project(c: Cell): Project {
  const p = autumn(), g = p.pucks.menu!.graph; g.wires = []; g.nodes = {};
  [c.node].flat().forEach((n, i) => { g.nodes[`n${i}`] = { at: [0, i * 96], ...n, use: `artlux/${n.use}@1` }; });
  return p;
}
const art = ['#274b5a,#e0a458,#11303b', '#31572c,#ecf39e,#132a13', '#5f0f40,#fb8b24,#2b0a20', '#22577a,#c7f9cc,#0b2b40', '#6d597a,#eaac8b,#2d2433'];
const url = (file: string) => { const n = Number(/(\d)\.jpg/.exec(file)?.[1] ?? 0); if (!n) return null; const [a, b, c] = art[(n - 1) % art.length]!.split(','); return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80" viewBox="0 0 120 80" preserveAspectRatio="xMidYMid slice"><rect width="120" height="80" fill="${a}"/><circle cx="${30 + n * 12}" cy="26" r="11" fill="${b}"/><path d="M0 62L28 34 50 54 74 30 120 66V80H0z" fill="${c}"/></svg>`)}`; };
const MM = 290, SCALE = 1.55;
function One({ c }: { c: Cell }) {
  const p = project(c), graph = p.pucks.menu!.graph, out = c.out ?? {}, box = useRef<HTMLDivElement>(null), where: Where | undefined = c.at && { ...TABLE, at: { x: c.at[0], y: c.at[1] }, angle: 0 };
  const things = arrange(thingsOf(p, graph, 'Menu', () => out), where), far = MM / 2, colour = c.colour ?? AMBER;
  useLayoutEffect(() => {
    for (const t of things) { const e = box.current!.querySelector<SVGGElement>(`[data-node="${t.node}"]`); if (e) FACES[t.kind]?.paint?.(e, t, out, colour); }
    if (c.press !== undefined) (c.press ? box.current!.querySelector(`[data-part="${c.press}"]`) : box.current!.querySelector('.in'))?.classList.add('down');
  });
  const edge = c.at && { left: Math.max(0, (far - c.at[0]) * SCALE), top: Math.max(0, (far - c.at[1]) * SCALE), right: Math.max(0, (far - (TABLE.w - c.at[0])) * SCALE), bottom: Math.max(0, (far - (TABLE.h - c.at[1])) * SCALE) };
  return <figure><div className={`glass ${c.at ? 'cut' : ''} ${c.on ?? ''}`} ref={box} style={{ width: MM * SCALE, height: MM * SCALE }}><div className="ground" style={edge} /><div className="mid" style={{ top: [c.node].flat().some(n => n.use === 'card') && !c.at ? '78%' : '50%' }}><Page things={things} colour={colour} style={c.style} scale={SCALE} url={url} rim values={() => out} still />
    <svg className="ixp puck" viewBox={`${-PUCK_MM} ${-PUCK_MM} ${2 * PUCK_MM} ${2 * PUCK_MM}`} style={{ width: 2 * PUCK_MM * SCALE, height: 2 * PUCK_MM * SCALE }}><Disc /></svg></div></div><figcaption>{c.title}</figcaption></figure>;
}
const which = new URLSearchParams(location.search).get('w');
createRoot(document.getElementById('root')!).render(<main className={which && which !== 'grounds' ? '' : 'all'}>{(which === 'grounds' ? grounds : which ? SHEET[which]! : together).map((c, i) => <One key={i} c={c} />)}</main>);
Object.assign(window, { sheets: [...Object.keys(SHEET), 'grounds'] });
