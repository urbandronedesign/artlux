// Which help there is, in which order, and what one sees first of it. Pure.
import { LIBRARY, PLACES, scoreWord, SHELVES, wordsOf } from '@artlux/ix-contracts';
import type { HelpPatch, Lesson } from '@artlux/ix-contracts';
import { graphs } from '@artlux/ix-project';
import { bounds, clamp, nodeBox } from './geometry.ts';
import { lookOf } from './looks.ts';
import { family, graphAt, kindName, own, trailTo } from './model.ts';
import { handsAlone } from './touch.ts';
import type { Family, Place } from './model.ts';

type Patches = Readonly<Record<string, HelpPatch>>;
/** A part of the project has the help of its kind. */
export const helpKey = (use: string): string => /^(?:new )?(block|puck|channel|foreach|repeat)(?::|$)/.exec(use)?.[1] ?? (use === 'in' || use === 'out' ? 'block' : use);
const PARTS: Record<string, string> = { block: 'Block', puck: 'Puck UI', channel: 'Channel', foreach: 'ForEach', repeat: 'Repeat' };
/** One more patch about a node that has its help already: `screen:slices` is about the node of its `use`, and `own:film` about ThreeJS, the node one writes oneself. */
const OWN = 'own:', THREE = 'artlux/three@1', isMore = (key: string) => /^[a-z]+:/.test(key);
const about = (patches: Patches, key: string): string | undefined => (key.startsWith(OWN) ? THREE : own(patches, key)?.use);
const moreOn = (patches: Patches, node: string): string[] => Object.keys(patches).filter(k => isMore(k) && about(patches, k) === node);
/** Such a patch is no node, so its name is the title up to its colon, and its mark that of its `use`. */
export const helpName = (key: string, title?: string): string => (isMore(key) ? title?.split(':')[0]!.trim() || key.slice(key.indexOf(':') + 1) : own(PARTS, key) ?? kindName(key));
export const markOf = (key: string, use?: string): Family => (isMore(key) ? (use === undefined || isMore(use) ? 'value' : markOf(use)) : key === 'block' || key === 'puck' ? key : key === 'channel' ? 'value' : family(key));
/** What there is, by shelf, in the one order. More about a node stands behind it; the node of one's own has a group. */
export function helpShelves(patches: Patches): { name: string; keys: string[] }[] {
  const seen = new Set<string>(), fresh = (l: string[]) => l.filter(k => own(patches, k) && !seen.has(k) && !!seen.add(k)), l = SHELVES.map(s => ({ name: s.name, keys: fresh(s.groups.flatMap(g => g.uses.map(helpKey)).flatMap(k => [k, ...(k === THREE || !own(patches, k) ? [] : moreOn(patches, k))])) }));
  l.splice(l.findIndex(s => s.name === 'Interface') + 1 || l.length, 0, { name: 'Your own node', keys: fresh(moreOn(patches, THREE)) });
  return [...l, { name: 'More', keys: fresh(Object.keys(patches).sort()) }].filter(s => s.keys.length);
}
/** From one patch about a node to the next: the node itself, then what more there is. Null where there is only one. A block is also what one's own node can become. */
export function moreRow(patches: Patches, key: string): { says: string; keys: string[] } | null {
  const node = isMore(key) ? about(patches, key) : key === 'block' && !moreOn(patches, key).length && own(patches, `${OWN}block`) ? THREE : key, l = node === undefined ? [] : moreOn(patches, node);
  return l.length ? { says: node === THREE ? 'Your own node' : `More on ${helpName(node!)}`, keys: [...(own(patches, node!) ? [node!] : []), ...l] } : null;
}
/** How well a help fits what somebody writes: each word must be in its name or among its search words, or begin one. 0: not at all. */
const fits = (text: string, name: string, tags: readonly string[], where = ''): number => { const l = wordsOf(text).map(w => scoreWord(w, { key: '', name, where, tags, about: '' })); return l.length && l.every(s => s >= (where ? 40 : 50)) ? l.reduce((a, b) => a + b, 0) : 0; };
const wordsIn = (patch: HelpPatch | undefined): string[] => patch?.words?.split(', ') ?? [];
/** For the node browser: snow is no node, but a patch shows how it is made. The patch of a node is found with its node, so only those that are more than that. */
export function findHow(patches: Patches, text: string): { key: string; name: string; title: string }[] {
  if (text.trim().length < 3) return [];
  return Object.entries(patches).filter(([k]) => isMore(k)).map(([key, p]) => ({ key, name: helpName(key, p.title), title: p.title, s: fits(text, helpName(key, p.title), wordsIn(p)) })).filter(x => x.s).sort((a, b) => b.s - a.s).slice(0, 3).map(({ s: _, ...x }) => x);
}
/** Where the node of a help stands; of one more patch about a node, that node. */
const placeOf = (key: string, patch: HelpPatch | undefined) => [key, `new ${key}`, patch?.use ?? '', `new ${helpKey(patch?.use ?? '')}`].map(k => PLACES.get(k)).find(Boolean);
/** For Learn: what stays in the list while somebody writes. A shelf by its name brings all that stands on it. */
export const helpFits = (key: string, patch: HelpPatch | undefined, shelf: string, text: string): boolean => !wordsOf(text).length || fits(text, helpName(key, patch?.title), [...(own(LIBRARY, key)?.tags ?? []), ...wordsIn(patch)], `${shelf} ${placeOf(key, patch)?.words ?? ''} ${patch?.title ?? ''}`) > 0;
export const lessonFits = (l: Lesson, text: string): boolean => !wordsOf(text).length || fits(text, l.title, [], `${l.title} ${l.tryThis}`) > 0;
/** Two halves in a small place: beside each other or one over the other, whatever leaves the patch larger. `box`: all of the patch. */
export function arrange(box: { w: number; h: number }, w: number, h: number, /** The least that what stands beside it can be used at. */ least: { w: number; h: number } = { w: 360, h: 230 }): { stack: boolean; split: number } {
  const { w: wide, h: high } = least, HEAD = 28, M = 28, z = (w: number, h: number) => Math.min(1, (w - M) / box.w, (h - HEAD - M) / box.h), beside = z(w - wide, h), under = z(w, h - high);
  const stack = beside < 0.72 && under > beside + 0.04, all = stack ? h : w, other = stack ? high : wide, want = stack ? box.h * Math.min(0.9, z(w, 1e6)) + M + HEAD : box.w * Math.min(0.9, z(1e6, h)) + M;
  return { stack, split: clamp(clamp(want, all * 0.4, all - other) / all, 0.2, 0.8) };
}
/** The page around a puck is touched, and so is the table: that needs more than a picture. */
function leastOf(patch: HelpPatch, at: Place['at']): { w: number; h: number } {
  const l = Object.values(patch.project.room.outputs), count = (kind: string) => l.filter(o => o.kind === kind).length;
  return at === 'look' ? { w: 330, h: 230 } : at === 'puck' ? { w: 400, h: 300 } : at === 'table' ? { w: 330, h: 270 } : at === 'mapping' ? { w: 380, h: 330 } : { w: 330, h: 80 + (count('table') ? 220 : count('screen') ? 150 : 0) + count('strip') * 62 + count('light') * 160 };
}
/** The picture that this patch is about: one that no other node takes; of several, the last to the right. */
function pictureOf(p: HelpPatch['project']): string | undefined {
  const { nodes, wires } = p.root, taken = new Set(wires.map(w => w.from[0]));
  return Object.keys(nodes).filter(id => lookOf(nodes[id]!) && !taken.has(id)).sort((a, b) => nodes[b]!.at[0] - nodes[a]!.at[0])[0];
}
/** What stands beside the canvas, and which graph is open first. */
export function helpView(patch: HelpPatch): { graph: Place; beside: Place; /** Open in the designer. */ part: string | undefined; /** All of that graph. */ box: { w: number; h: number }; least: { w: number; h: number }; /** It is about channels: they are open from the start. */ channels: boolean; /** Which kind of the page Controls. */ control?: 'people' | 'touch' } {
  const p = patch.project, path = (patch.use !== undefined && graphs(p).find(g => Object.values(g.graph.nodes).some(n => n.use === patch.use))?.path) || 'root', table = patch.show === 'table' && Object.values(p.room.outputs).every(o => o.kind === 'table');
  const g = graphAt(p, path), box = g && bounds(Object.keys(g.nodes).map(id => nodeBox(p, path, g, id)));
  // Without any output the page of the outputs would be empty: the picture itself then, large enough to be touched.
  const seen = patch.show !== 'puck' && patch.show !== 'people' && !Object.keys(p.room.outputs).length ? pictureOf(p) : undefined, at = seen !== undefined ? 'look' as const : patch.show === 'people' ? 'puck' as const : patch.show === 'puck' || patch.show === 'mapping' ? patch.show : table ? 'table' as const : 'outputs' as const;
  return { ...(patch.show === 'people' && { control: handsAlone(p) ? 'touch' as const : 'people' as const }), box: box ?? { w: 1, h: 1 }, least: leastOf(patch, at), channels: patch.use === 'channel' || ('steps' in patch && (patch as Lesson).steps.some(s => /\bChannels\b/.test(s))), graph: { at: 'graph', trail: trailTo(p, path) ?? [] }, beside: at === 'look' ? { at, path: 'root', node: seen!, trail: [] } : { at }, part: path.startsWith('puck:') ? path.slice(5) : Object.keys(p.pucks).sort()[0] };
}
