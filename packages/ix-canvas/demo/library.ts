// `?blocks`: the Library of the demo. ArtLux is the real one, read from its folder when the page is built; Mine and Team are kept as long as the page is open.
import { createElement } from 'react';
import type { Id, LibraryBlock, LibraryKind, LibraryView } from '@artlux/ix-contracts';
import { openLibrary, saveBlock } from '@artlux/ix-project';
import type { BlocksSide, Done } from '../src/index.ts';
import { helpOf } from './help.ts';

const TEXTS = import.meta.glob<string>('../../ix-blocks/library/**/*.json', { eager: true, query: '?raw', import: 'default' }), LOOKS = import.meta.glob<string>('../../ix-blocks/library/*/look.webp', { eager: true, query: '?url&inline', import: 'default' });
function read(): LibraryView {
  const folders = new Map<string, { folder: string; files: Record<string, string>; look?: string }>();
  for (const [f, text] of Object.entries(TEXTS)) { const [, folder, path] = /library\/([^/]+)\/(.+)$/.exec(f) ?? []; if (!folder || !path) continue; const d = folders.get(folder) ?? { folder, files: {} }; d.files[path] = text; folders.set(folder, d); }
  for (const [f, url] of Object.entries(LOOKS)) { const d = folders.get(f.split('/').at(-2)!); if (d) d.look = url; }
  return openLibrary({ id: 'artlux', name: 'ArtLux', blocks: [...folders.values()], broken: [] }, { kind: 'artlux', canWrite: false, look: (_, file) => file }).view;
}
const empty = (id: string, name: string, kind: LibraryKind): LibraryView => ({ id, name, kind, canWrite: true, blocks: [], broken: [] });

export function demoLibrary(params: URLSearchParams): BlocksSide {
  let views: readonly LibraryView[] = [read(), empty('mine', 'Mine', 'mine')];
  const told = new Set<() => void>(), olds = new Map<string, LibraryBlock>(), asked: string[] = [], put = (next: readonly LibraryView[]) => { views = next; for (const f of [...told]) f(); };
  const change = (id: string, f: (v: LibraryView) => LibraryView) => put(views.map(v => (v.id === id ? f(v) : v))), wait = () => new Promise(r => setTimeout(r, 30)), find = (l: string, id: Id) => views.find(v => v.id === l)?.blocks.find(b => b.card.id === id);
  const keep = (library: string, block: LibraryBlock) => {
    const was = find(library, block.card.id);
    if (was) olds.set(`${library}/${was.card.id}/${was.card.version}`, was);
    change(library, v => ({ ...v, blocks: [...v.blocks.filter(b => b !== was), { ...block, ...(was?.look !== undefined && { look: was.look }) }] }));
  };
  const helper = helpOf(params);
  // The next version of a block, as the app would find it in the folder: one input less, and one more.
  const next = (l: string, id: Id, gone: string) => {
    const b = find(l, id)!, m = b.patches.blocks[b.card.main.id]!, inputs = [...m.inputs.filter(i => i.name !== gone), { name: 'Speed', kind: 'number' as const, value: 1, min: 0, max: 4 }];
    keep(l, { ...b, card: { ...b.card, version: b.card.version + 1 }, patches: { ...b.patches, blocks: { ...b.patches.blocks, [m.id]: { ...m, inputs, graph: { ...m.graph, wires: m.graph.wires.filter(w => !(w.from[0] === 'in' && w.from[1] === gone)) } } } } });
  };
  Object.assign(window, { blocks: { asked, next, views: () => views, set: (l: string, c: Partial<LibraryView>) => change(l, v => ({ ...v, ...c })), files: (l: string, id: Id) => { const b = find(l, id); return b && saveBlock(b); } } });
  return {
    get views() { return views; }, onChange: f => { told.add(f); return () => { told.delete(f); }; },
    old: async (l, id, version) => { await wait(); const b = olds.get(`${l}/${id}/${version}`); return b ? { ok: true, block: b } : { ok: false, why: `Version ${version} is not in the Library any more` }; },
    keep: async (l, block, was): Promise<Done> => { await wait(); if ((find(l, block.card.id)?.card.version ?? null) !== was) return { ok: false, why: 'Somebody kept another version in the meantime' }; keep(l, block); return { ok: true }; },
    back: async (l, id, version) => { await wait(); asked.push(`back ${id} ${version}`); const b = olds.get(`${l}/${id}/${version}`); if (!b) return { ok: false, why: `Version ${version} is not there any more` }; change(l, v => ({ ...v, broken: v.broken.filter(x => x.back?.block !== id), blocks: [...v.blocks.filter(x => x.card.id !== id), { ...b, card: { ...b.card, version: 9 } }] })); return { ok: true }; },
    remove: async (l, id) => { await wait(); change(l, v => ({ ...v, blocks: v.blocks.filter(b => b.card.id !== id) })); return { ok: true }; },
    chooseTeam: async () => { await wait(); put([...views.filter(v => v.kind !== 'team'), empty('team', 'Class', 'team')]); return { ok: true }; },
    forgetTeam: () => put(views.filter(v => v.kind !== 'team')), openFolder: (l, id) => { asked.push(`open ${l}${id ? `/${id}` : ''}`); },
    // Not drawn as in the app: the look of the block stands for its picture.
    play: (project, from) => {
      const run = helper.play(project), look = views.find(v => v.id === from.library)?.blocks.find(b => b.card.id === from.block)?.look;
      asked.push(`play ${from.block}`);
      return { ...run, outputs: { preview: () => createElement('img', { src: look, alt: '', style: { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' } }) }, stop: () => { asked.push(`stop ${from.block}`); run.stop(); } };
    },
  };
}
