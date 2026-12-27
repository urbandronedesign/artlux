// The palette: what one can put on a page, as drawings. A click puts it where there is room, or into the chosen group; a drag puts it where one lets go.
import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { LIBRARY, SHELVES, STYLES } from '@artlux/ix-contracts';
import type { Edit, Id, Part, Project } from '@artlux/ix-contracts';
import { pathOf } from './design.ts';
import type { Thing } from './element.ts';
import { pageColour, pageNode, pageStyle } from './layout.ts';
import { create, DRAG } from './new.ts';
import { keep, whyNot } from './widgets/add.ts';
import type { Kept } from './widgets/add.ts';
import { Art, artOf } from './widgets/signs.tsx';
import { skinOf } from './widgets/skin.ts';
import { STARTERS } from './widgets/starters.ts';

export interface ShelfProps { project: Project; part: Part; page: string; things: readonly Thing[]; chosen: readonly Id[]; /** The chosen group: a new thing goes into it. */ into: Id | null; send: (edits: Edit[]) => boolean; select: (ids: Id[]) => void; disabled: boolean;
  /** *My widgets*, kept on this PC for every project. Without `onKeep` there are none. */
  kept?: readonly Kept[] | undefined; onKeep?: ((k: Kept) => void) | undefined; onForget?: ((k: Kept) => void) | undefined }
/** `word`: what `create` understands. `says`: one line of words. */
interface Tool { word: string; art: string; name: string; says: string; tags: string[]; kept?: Kept }
const t = (word: string, says: string): Tool => ({ word, art: word, name: LIBRARY[`artlux/${word}@1`]!.name, says, tags: LIBRARY[`artlux/${word}@1`]!.tags }), g = (name: string, says: string): Tool => ({ word: `group:${name}`, art: name, name, says, tags: ['group', 'layout', 'container'] });
/** One line of words for each. A Dial has two looks and a Group five layouts: one looks for them by what they look like, not by their node. The PuckPage is not here: it is the page itself. */
const TOOLS: Tool[] = [t('button', 'A tap fires its event'), t('radial-menu', '2 to 8 slices around the puck'), t('button-ring', 'Round buttons with signs'), t('toggle', 'On or off'), t('carousel', 'Turn the puck, the next card comes'),
  t('dial', 'A value, all around the puck'), t('arc-slider', 'A value, on a part of the ring'), t('step-ring', 'Notches: turn the puck'), t('time-ring', 'A time line: turn the puck, or let it run'), t('xy-pad', 'Two values with one finger'),
  t('label', 'A text'), t('card', 'Title, text and picture'), t('picture', 'An image'), t('arc-label', 'A text around the puck'), t('gauge', 'Shows a value'), t('countdown', 'Shows the time that is left'), t('badges', 'How many are found')];
const SEVERAL: Record<string, Tool[]> = { 'artlux/dial@1': [TOOLS.find(o => o.word === 'dial')!, { ...t('dial', 'A value, on a line'), name: 'Slider', word: 'slider', art: 'slider' }], 'artlux/puck-page@1': [],
  'artlux/group@1': [g('Ring', 'Around the puck'), g('Arc', 'On a part of the ring'), g('Row', 'Beside each other'), g('Stack', 'Above each other'), g('Free', 'As you place them')] };
/** The order of the node browser and of the help (SHELVES): who has learnt it once finds it everywhere. One that has no words here yet still stands there. */
export const GROUPS: [string, Tool[]][] = SHELVES.find(s => s.name === 'Interface')!.groups.map(o => [o.name!, o.uses.flatMap(u => SEVERAL[u] ?? [TOOLS.find(o => `artlux/${o.word}@1` === u) ?? t(/\/(.+)@/.exec(u)![1]!, '')])]);
const PAGES: [string, Tool[]] = ['Whole pages', Object.entries(STARTERS).map(([k, s]) => ({ word: `starter:${k}`, art: k, name: s.name, says: s.about, tags: ['starter', 'page', ...s.tags] }))];
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Every word one types must begin a word of it. Its name counts most. */
export function find(all: readonly Tool[], asked: string): Tool[] {
  const words = plain(asked).split(/\s+/).filter(Boolean), rank = (o: Tool) => { const name = plain(o.name), rest = plain([o.name.replace(/([a-z])([A-Z])/g, '$1 $2'), o.says, ...o.tags].join(' ')).split(/[\s,]+/); return words.every(w => name.includes(w)) ? (name.startsWith(words[0]!) ? 0 : 1) : words.every(w => name.includes(w) || rest.some(r => r.startsWith(w))) ? 2 : -1; };
  return all.map((o, i) => ({ o, r: rank(o), i })).filter(x => x.r >= 0).sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.o);
}

export function Shelf({ project, part, page, things, chosen, into, send, select, disabled, kept = [], onKeep, onForget }: ShelfProps) {
  const [asked, ask] = useState(''), [said, say] = useState<{ text: string; on: string; at: string } | null>(null), here = `${part.id} ${page}`;
  const add = (o: Tool, at: string) => { const r = create(project, part, page, o.word, { things, chosen, into }); say(null); if (r && send(r.edits)) { select([r.id]); if (r.note) say({ text: r.note, on: here, at }); } };
  const keepIt = () => { const why = whyNot(part, chosen), k = why ? null : keep(project, part, chosen); if (k && onKeep) { say(null); onKeep(k); } else say({ text: why ?? 'This cannot be kept', on: here, at: 'keep' }); };
  // Beside what was clicked: the palette is long, and at its top nobody would see it.
  const word = (at: string) => (said?.on === here && said.at === at ? <p className="mute" role="status">{said.text}</p> : null);
  const tool = (at: string) => (o: Tool) => <button key={o.word} className="tool" disabled={disabled} draggable={!disabled} aria-label={`Add: ${o.name}`} title={o.says} onDragStart={e => { e.dataTransfer.setData(DRAG, o.word); e.dataTransfer.effectAllowed = 'copy'; }} onClick={() => add(o, at)}><Art of={o.art} /><span>{o.name}</span></button>;
  const mine: Tool[] = kept.map(k => { const first = Object.values(k.nodes)[0]; return { word: `mine:${JSON.stringify(k)}`, art: Object.keys(k.nodes).length === 1 && first ? artOf(first.use, first.set) : 'widget', name: k.name, says: 'One of yours', tags: ['mine'], kept: k }; });
  // An empty page asks for a start; on the others, one more element is what is wanted.
  const groups = things.length ? [...GROUPS, PAGES] : [PAGES, ...GROUPS], all = [...groups.flatMap(([, l]) => l), ...mine], found = asked.trim() ? find(all, asked) : null, part_ = (name: string, body: ReactNode) => <section key={name} aria-label={name}><h5>{name}</h5>{body}</section>;
  const node = pageNode(part.graph), style = pageStyle(part.graph), colour = pageColour(part.graph);
  return <>
    <input className="find" type="search" placeholder="Search" aria-label="Search the palette" value={asked} onChange={e => ask(e.target.value)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') { if (asked) ask(''); else e.currentTarget.blur(); } else if (e.key === 'Enter' && found?.[0] && !disabled) add(found[0], 'found'); }} />
    {found ? found.length ? <><div className="shelf">{found.map(tool('found'))}</div>{word('found')}</> : <p className="mute">Nothing by that name</p> : <>
      {groups.map(([name, l]) => part_(name, <><div className="shelf">{l.map(tool(name))}</div>{word(name)}</>))}
      {onKeep && part_('My widgets', <><div className="shelf">{mine.map(o => <div key={o.word} className="own">{tool('mine')(o)}{onForget && <button className="x" aria-label={`Forget: ${o.name}`} title="Take it off the palette of this PC" onClick={() => onForget(o.kept!)}>×</button>}</div>)}</div>{word('mine')}
        <button className="bt keep" disabled={disabled} title="What is chosen on the page is then in the palette of this PC, for every project" onClick={keepIt}>Keep as widget</button>{word('keep')}</>)}
      {node !== undefined && part_('Style', <div className="styles" role="group" aria-label="Style">{STYLES.map(s => <button key={s} className={s === style ? 'on' : ''} aria-pressed={s === style} aria-label={s} title={s} disabled={disabled} onClick={() => { if (s !== style) send([{ do: 'setSetting', graph: pathOf(part.id), id: node, name: 'Style', value: s }]); }}>
        <svg viewBox="0 0 40 26" aria-hidden style={skinOf(colour, s) as CSSProperties}><path d="M0 26L40 0V26z" className="half" /><rect x={3} y={5} width={16} height={16} rx={4} style={{ fill: 'var(--face)', stroke: 'var(--edge)', strokeWidth: 1.2 }} /><rect x={21} y={5} width={16} height={16} rx={4} style={{ fill: 'var(--pick)', stroke: 'var(--pick-edge)', strokeWidth: 1.2 }} /></svg></button>)}</div>)}</>}
  </>;
}
