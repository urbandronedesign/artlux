// The small project that *Try* plays: one block with its example, on a screen of its own. Pure; nothing of it reaches the open project.
import { FIT, FORMAT, freshSet, RENDERER_2D, SCREEN } from '@artlux/ix-contracts';
import type { Edit, Id, LibraryBlock, PinSpec, PinsOf, Project } from '@artlux/ix-contracts';
import { applyEdits, isExamplePath, pinsOfNode, takeBlock } from '@artlux/ix-project';

/** `see`: what the panel shows. `press`: an event that one can give, with a button. `reads`: what it gives when there is nothing to see. */
export interface Trying { project: Project; see: 'wall' | 'puck' | 'values'; press: { node: Id; pin: string }[]; reads: { node: Id; pin: PinSpec }[] }
/** Before it begins again. */
const PAUSE = 900;
// The endings that the app takes as a film are `ENDS.film` in its preload, which a package may not import: the test holds this to it.
const FILM = /\.(mp4|m4v|mov|webm)$/i, TABLE = /\.(csv|tsv)$/i, EXAMPLES = 'assets/';
/** The root node of the block, whose events the buttons are. */
export const SAYS = 'says';

export function tryBlock(block: LibraryBlock, library: string, pins: PinsOf): Trying | { reason: string } {
  const { card, patches } = block, puck = card.main.as === 'puck', main = (puck ? patches.pucks : patches.blocks)[card.main.id];
  if (!main) return { reason: 'This block cannot be tried' };
  let p: Project = { format: FORMAT, name: card.name, blocks: {}, pucks: {}, channels: {}, room: { format: FORMAT, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 } } },
    root: { nodes: { wall: { use: SCREEN, at: [1200, 0], name: 'Wall', set: { Output: 'wall' } }, table: { use: 'artlux/table@1', at: [1200, 300], name: 'Table', set: { Output: 'table' } } }, wires: [] } };
  /** What cannot be done is left out: a block without its picture still shows something. */
  const go = (...edits: Edit[]): boolean => { const r = applyEdits(p, edits, pins); if (r.ok) p = r.project; return r.ok; };
  // One that ends, or shows by its name, is played by a state. Anything else runs as it stands.
  const played = !puck && main.outputs.some(o => FIT.gives[o.name] === o.kind);
  if (played) go({ do: 'addNode', graph: 'root', id: 'logic', node: { use: 'automata', name: 'Logic', at: [700, 0], machine: { first: 'pause', states: { pause: { name: 'State 1', at: [0, 0] } }, arrows: [] } } });
  const t = takeBlock(p, block, library, played ? { state: { graph: 'root', node: 'logic' }, at: [240, 0] } : { graph: 'root', at: [300, 0] }, pins);
  if ('reason' in t || !go(...t.edits)) return { reason: 'reason' in t ? t.reason : 'This block cannot be tried' };
  if (t.state !== undefined) {
    const machine = { graph: 'root', node: 'logic' };
    go({ do: 'setFirst', machine, id: t.state });
    if (main.outputs.some(o => o.name === 'finished' && o.kind === 'event')) { go({ do: 'addArrow', machine, arrow: { id: 'end', from: t.state, to: 'pause', when: { block: 'finished' } } }, { do: 'addArrow', machine, arrow: { id: 'again', from: 'pause', to: t.state, when: { after: PAUSE } } }); }
  }
  // The example. A file comes as from a node *Video File* or *Image File*, for every kind of input.
  let y = 0;
  for (const pin of main.inputs) {
    const v = card.example?.[pin.name];
    if (v === undefined || v === null) continue;
    if (pin.kind === 'content' && TABLE.test(String(v)) && isExamplePath(v)) go({ do: 'setInput', graph: 'root', id: t.node, name: pin.name, input: { value: EXAMPLES + v } });
    else if ((pin.kind === 'content' || pin.kind === 'picture') && isExamplePath(v)) {
      const film = FILM.test(v), id = `file${y}`;
      go({ do: 'addNode', graph: 'root', id, node: { use: film ? 'artlux/video-file@1' : 'artlux/image-file@1', at: [0, 100 * y++], set: { File: EXAMPLES + v } } });
      if (!go({ do: 'connect', graph: 'root', from: [id, film ? 'Film' : 'Picture'], to: [t.node, pin.name] })) go({ do: 'setInput', graph: 'root', id: t.node, name: pin.name, input: { value: EXAMPLES + v } });
    } else go({ do: 'setInput', graph: 'root', id: t.node, name: pin.name, input: { value: v } });
  }
  // People on a floor: the node People stands beside it and gives what the block asks for, by the name of the pin. The panel lets simulated ones walk.
  if (card.sheet.needs?.includes('people') && go({ do: 'addNode', graph: 'root', id: 'people', node: { use: 'artlux/people@1', at: [0, 100 * y++], ...(freshSet('artlux/people@1') && { set: freshSet('artlux/people@1')! }) } }))
    for (const name of ['Points', 'Ids', 'Count']) if (main.inputs.some(i => i.name === name)) go({ do: 'connect', graph: 'root', from: ['people', name], to: [t.node, name] });
  // Its events, each with a button. An empty block says them: a press needs a node that has such an output.
  const events = main.inputs.filter(i => i.kind === 'event').map(i => ({ name: i.name, kind: i.kind })), press: Trying['press'] = [];
  if (events.length && go({ do: 'addPart', as: 'block', part: { format: FORMAT, id: SAYS, name: 'Says', inputs: [], outputs: events, graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [300, 0] } }, wires: [] } } }, { do: 'addNode', graph: 'root', id: SAYS, node: { use: `block:${SAYS}`, at: [0, 700] } }))
    for (const e of events) if (go({ do: 'connect', graph: 'root', from: [SAYS, e.name], to: [t.node, e.name] })) press.push({ node: SAYS, pin: e.name });

  if (puck) return { project: p, see: go({ do: 'connect', graph: 'root', from: [t.node, 'Puck UI'], to: ['table', 'Puck UI'] }) ? 'puck' : 'values', press, reads: [] };
  const wired = () => p.root.wires.some(w => w.to[0] === 'wall'), from = played ? 'logic' : t.node, outs = main.outputs.filter(o => o.kind !== 'event');
  for (const o of outs) if (!wired()) go({ do: 'connect', graph: 'root', from: [from, o.name], to: ['wall', 'Picture'] });
  // A layer, or a thing in 3D, stands alone in a picture.
  for (const o of outs) if (!wired() && (o.kind === 'layer' || o.kind === 'entity')) {
    const use = o.kind === 'layer' ? RENDERER_2D : 'artlux/renderer-3d@1', pin = pins(use, {})?.in.find(i => i.kind === o.kind)?.name;
    if (pin && go({ do: 'addNode', graph: 'root', id: 'draws', node: { use, at: [1000, 0], set: freshSet(use)! } }, { do: 'connect', graph: 'root', from: [from, o.name], to: ['draws', pin] })) go({ do: 'connect', graph: 'root', from: ['draws', 'Picture'], to: ['wall', 'Picture'] });
  }
  // A camera looks at a box.
  for (const o of outs) if (!wired() && o.kind === 'camera') {
    const as = 'artlux/renderer-3d@1', cam = pins(as, {})?.in.find(i => i.kind === 'camera')?.name, thing = pins(as, {})?.in.find(i => i.kind === 'entity')?.name;
    if (cam && thing && go({ do: 'addNode', graph: 'root', id: 'draws', node: { use: as, at: [1000, 0], set: freshSet(as)! } }, { do: 'addNode', graph: 'root', id: 'box', node: { use: 'artlux/box@1', at: [700, 200], ...(freshSet('artlux/box@1') && { set: freshSet('artlux/box@1')! }) } },
      { do: 'connect', graph: 'root', from: ['box', 'Entity'], to: ['draws', thing] }, { do: 'connect', graph: 'root', from: [from, o.name], to: ['draws', cam] })) go({ do: 'connect', graph: 'root', from: ['draws', 'Picture'], to: ['wall', 'Picture'] });
  }
  const spec = pinsOfNode(p, 'root', t.node, pins), reads = wired() ? [] : (spec?.out ?? []).filter(o => !['layer', 'entity', 'camera'].includes(o.kind)).map(pin => ({ node: t.node, pin }));
  return { project: p, see: wired() ? 'wall' : 'values', press, reads };
}
