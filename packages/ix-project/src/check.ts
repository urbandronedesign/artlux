// Everything that is wrong with a project, said so a student can act on it. It never throws and never depends on the order in a file.
import { checkChannelNodes } from './channels.ts';
import { badArea, badDevice, badThing, DRAW, FIT, FORMULA, readFormula, hasItems, isReference, ITEM_CHANNELS, itemsOf, layerPins, LIBRARY, makesPicture, MAX_CODE, MAX_DEPTH, MAX_WORD, oscAddress, HEARS_SENSOR, PUCKS, pucksOf, readTracks, REGION_NAMES, regionBad, SENDERS, SHADER, SHADER_MATERIAL, TABLE_OBJECT, TALKS, TAPS, THREE_CODE, TIMELINE, TRIGGER_ZONE, WRITES, pictureSize, ZONE_SIZE } from '@artlux/ix-contracts';
import type { Channel, Cond, Graph, GraphNode, Part, Pins, PinSpec, PinsOf, Point, Problem, Project, RoomDevice, StateRef, Value } from '@artlux/ix-contracts';
import { aKind, allStates, channelFits, cmp, fadeBad, fits, get, graphs, holds, isDeviceName, isId, machines, MAX_STATES, nodeName, playedBlockPart, playedNodes, sorted, splitUse, takes, tooNested, wayOut, words } from './core.ts';
import type { GraphRef } from './core.ts';
import { pinsOfNode, playedOutputs } from './pins.ts';
import { stateAt, stateKey, stateName } from './state-refs.ts';
import { checkMappings } from './mapping.ts';
import { checkStrips } from './strips.ts';
import { breaker, loops, valueLoops } from './loops.ts';
import { aroundPucks } from './around.ts';
import { checkDepth } from './depth.ts';
import { frameAround, frameNodes, notInRegion, regionOf } from './region-of.ts';

/** Which output each room node can feed. */
const ROOM: Record<string, string> = { 'artlux/table@1': 'table', 'artlux/screen@1': 'screen', 'artlux/led-strip@1': 'strip', 'artlux/dmx-light@1': 'light', 'artlux/ndi-sender@1': 'sender', 'artlux/spout-sender@1': 'sender' };
type Where = Partial<Pick<Problem, 'part' | 'node' | 'state' | 'arrow' | 'channel' | 'output' | 'device'>>;
type Report = (level: Problem['level'], text: string, where?: Where) => void;

interface Ctx {
  p: Project; say: Report;
  /** Is a file of the project there? Unknown to a pure package unless the host says. */
  has?: (path: string) => boolean;
  /** The graphs that only ever run around a puck. */
  around: Set<string>;
  /** What stands somewhere, by `use`. */
  used: Set<string>;
  /** The frame each graph runs in, when there is one. */
  frames: Map<string, Part | undefined>;
  pins: PinsOf;
}

function badContent(ctx: Ctx, v: unknown, what: string, where: Where) {
  if (typeof v !== 'string' || v === '') return;
  if (/^([a-z]:|[\\/])|(^|[\\/])\.\.([\\/]|$)/i.test(v)) ctx.say('error', `${what}: "${v}" is outside the project folder. Put the file in the project.`, where);
  else if (isReference(v)) ctx.say('error', `${what}: "${v.slice(v.lastIndexOf('/') + 1)}" is a sketch to build from, and is never shown. Bring the picture on the page Content if the piece needs it.`, where);
  else if (ctx.has && !ctx.has(v)) ctx.say('error', `${what}: the file "${v}" is missing`, where);
}

function checkDevices(devices: Record<string, RoomDevice>, say: Report) {
  const ports = new Map<number, string>(), names = new Set<string>();
  for (const id of sorted(devices)) {
    const d = devices[id]!, where = { device: id }, bad = badDevice(d);
    if (!isId(id)) say('error', `The device "${d.name}" has a bad id "${id}"`, where);
    if (bad) say('error', `The device "${d.name}": ${bad}`, where);
    if (names.has(d.name)) say('error', `Two devices are named "${d.name}"`, where);
    names.add(d.name);
    if (d.kind !== 'websocket' || d.way !== 'in') continue;
    const other = ports.get(d.port);
    if (other !== undefined) say('error', `"${other}" and "${d.name}" wait on the same port ${d.port}: give one of them another`, where); else ports.set(d.port, d.name);
  }
}
function checkAreas(p: Project, say: Report) {
  const names = new Set<string>(), areas = p.room.areas ?? {};
  for (const id of sorted(areas)) {
    const a = areas[id]!, q = `The area "${a.name}"`, bad = badArea(a);
    if (!isId(id)) say('error', `${q} has a bad id "${id}"`);
    if (bad) say('error', `${q}: ${bad}`);
    if (names.has(a.name)) say('error', `Two areas are named "${a.name}"`);
    names.add(a.name);
    if (!a.screens.length) say('warning', `${q} lies on no screen`);
    for (const s of a.screens) if (get(p.room.outputs, s)?.kind !== 'screen') say('error', `${q} lies on a screen that is not in the room ("${s}")`);
    // One picture over several projectors: each of its screens must be fed alike. One that has no wire yet says nothing.
    const shown = a.screens.flatMap(s => {
      const nodes = Object.entries(p.root.nodes).filter(([, n]) => n.use === 'artlux/screen@1' && n.set?.Output === s).map(([k]) => k);
      const from = [...new Set(p.root.wires.filter(w => nodes.includes(w.to[0])).map(w => JSON.stringify(w.from)))].sort().join();
      return from ? [from] : [];
    });
    if (new Set(shown).size > 1) say('warning', `${q} lies on two screens that show different pictures`);
  }
}
function checkObjects(objects: NonNullable<Project['room']['objects']>, say: Report) {
  const names = new Set<string>();
  for (const id of sorted(objects)) {
    const o = objects[id]!, bad = badThing(o);
    if (!isId(id)) say('error', `The object "${o.name}" has a bad id "${id}"`);
    if (bad) say('error', `The object "${o.name}": ${bad}`);
    if (names.has(o.name)) say('error', `Two objects are named "${o.name}"`);
    names.add(o.name);
  }
}
function checkObject(ctx: Ctx, node: GraphNode, q: string, where: Where) {
  const id = get(node.set, 'Object');
  if (typeof id !== 'string' || id === '') ctx.say('warning', `${q} has no object chosen`, where);
  else if (!get(ctx.p.room.objects, id)) ctx.say('error', `${q} looks for an object that is not in the room ("${id}")`, where);
}
/** A node that speaks with a device of the room. */
function checkTalk(ctx: Ctx, node: GraphNode, q: string, where: Where) {
  const { kind, does } = TALKS[node.use]!, id = get(node.set, 'Device'), word = kind === 'osc' ? 'Address' : 'Name', name = get(node.set, word);
  if (typeof id !== 'string' || id === '') ctx.say('warning', `${q} has no device chosen`, where);
  else {
    const d = get(ctx.p.room.devices, id), at = { ...where, device: id };
    if (!d) ctx.say('error', `${q} uses a device that is not in the room ("${id}")`, at);
    else if (d.kind !== kind) ctx.say('error', `${q} needs ${kind === 'osc' ? 'an OSC' : 'a WebSocket'} device, but "${d.name}" is ${d.kind === 'osc' ? 'OSC' : 'a WebSocket'}`, at);
    else if (d.kind === 'osc' && does === 'hears' && d.listen === undefined) ctx.say('warning', `${q} hears nothing: "${d.name}" has no port on this PC yet`, at);
    else if (d.kind === 'osc' && does === 'says' && (!d.host || d.port === undefined)) ctx.say('warning', `${q} sends nothing: "${d.name}" has no address yet`, at);
    else if (d.kind === 'websocket' && d.way === 'out' && !d.url) ctx.say('warning', `${q}: "${d.name}" has no address yet`, at);
  }
  if (kind === 'osc' && name === '') ctx.say('warning', `${q} has no Address`, where);
  else if (typeof name === 'string' && (name.length > MAX_WORD || kind === 'osc' && !/^[!-~]*$/.test(oscAddress(name)))) ctx.say('error', `${q}: this ${word} cannot be sent${kind === 'osc' ? ': only plain letters, digits and signs, without a space' : `: it has more than ${MAX_WORD} letters`}`, where);
  else if (kind === 'osc' && does === 'hears' && /[*?[\]{}]/.test(String(name ?? ''))) ctx.say('warning', `${q} listens to exactly this Address: * and ? stand for themselves`, where);
}

function checkChannels(ctx: Ctx) {
  const names = new Set<string>();
  for (const id of sorted(ctx.p.channels)) {
    const c = ctx.p.channels[id]!, where = { channel: id }, q = `The channel "${c.name}"`;
    if (!isId(id)) ctx.say('error', `${q} has a bad id "${id}"`, where);
    if (names.has(c.name)) ctx.say('error', `Two channels are named "${c.name}"`);
    names.add(c.name);
    if (!channelFits(c, c.start)) ctx.say('error', `${q}: its first value is not a ${c.kind}, or not one of its choices`, where);
    if (c.min !== undefined && c.max !== undefined && c.min > c.max) ctx.say('error', `${q}: the lowest value is above the highest`, where);
    else if (typeof c.start === 'number' && (c.start < (c.min ?? -Infinity) || c.start > (c.max ?? Infinity))) ctx.say('warning', `${q}: its first value is outside its limits`, where);
    if (c.keep && c.of === 'puck') ctx.say('error', `${q} belongs to each puck, so it cannot be kept between visits`, where);
    if (c.kind === 'content') badContent(ctx, c.start, q, where);
  }
}

function checkValue(ctx: Ctx, c: Channel, v: unknown, what: string, where: Where) {
  if (!channelFits(c, v)) ctx.say('error', `${what}: "${c.name}" is a ${c.kind}, and this value is not one it can have`, where);
  else if (typeof v === 'number' && (v < (c.min ?? -Infinity) || v > (c.max ?? Infinity))) ctx.say('warning', `${what}: ${v} is outside the limits of "${c.name}"`, where);
}

function checkCond(ctx: Ctx, cond: Cond, what: string, where: Where, around: boolean) {
  for (const line of 'all' in cond ? cond.all : cond.any) {
    const c = get(ctx.p.channels, line.channel);
    if (!c) { ctx.say('error', `${what} looks at a channel that is not there ("${line.channel}")`, where); continue; }
    const at = { ...where, channel: line.channel };
    if (line.op === 'above' || line.op === 'below') {
      if (c.kind !== 'number' || typeof line.value !== 'number') ctx.say('error', `${what}: "${line.op}" only works with numbers, so it is never true for "${c.name}"`, at);
    } else if (!channelFits(c, line.value)) ctx.say('error', `${what}: "${c.name}" is a ${c.kind}, and the value compared is not`, at);
    if (!around && c.of === 'puck' && (line.who === 'this' || line.who === 'other')) ctx.say('warning', `${what}: outside a puck there is no "${line.who}" puck for "${c.name}"`, at);
  }
}

function checkMachine(ctx: Ctx, g: GraphRef, id: string, node: GraphNode, title: string) {
  const top = node.machine!, where = { part: g.path, node: id }, around = ctx.around.has(g.path);
  const fed = new Set(g.graph.wires.filter(w => w.to[0] === id).map(w => w.to[1]));
  for (const word of words(top)) if (!fed.has(word)) ctx.say('warning', `"${title}": no wire brings the word "${word}", so it is never heard`, where);
  const given = playedOutputs(ctx.p, g.graph, node);
  for (const out of given.out) {
    // `Light` is for who has lights: a block gives it, and most rooms have none.
    if (out.kind === 'event' || (out.name === 'Light' && out.kind === FIT.gives.Light) || g.graph.wires.some(w => w.from[0] === id && w.from[1] === out.name)) continue;
    const by = [...new Set(allStates(top).flatMap(s => { const part = playedBlockPart(ctx.p, g.graph, s); return part?.outputs.some(o => o.name === out.name) ? [`"${part.name}"`] : []; }))].sort();
    ctx.say('warning', `${by.join(' and ')} gives "${out.name}", nothing takes it`, where);
  }
  for (const name of given.clashes) ctx.say('error', `"${title}" plays blocks whose output "${name}" is not of the same kind`, where);

  for (const { machine, chain } of machines(top)) {
    const lost = chain.at(-1);
    const stateName = (s: string) => `"${get(machine.states, s)?.name ?? s}"`;
    const at = (state = lost): Where => (state === undefined ? where : { ...where, state });
    if (!get(machine.states, machine.first)) ctx.say('error', `"${title}": the first state is missing`, at());
    const seen = new Set<string>();
    for (const a of machine.arrows) {
      if (!isId(a.id)) ctx.say('error', `"${title}": an arrow has a bad id "${a.id}"`, { ...at(), arrow: a.id });
      if (seen.has(a.id)) ctx.say('error', `"${title}": two arrows have the id "${a.id}"`, { ...at(), arrow: a.id });
      seen.add(a.id);
      const from = get(machine.states, a.from), to = get(machine.states, a.to);
      const what = `"${title}", the arrow ${stateName(a.from)} to ${stateName(a.to)}`, here = { ...at(from ? a.from : lost), arrow: a.id };
      if (!from || !to) { ctx.say('error', `${what} starts or ends at a state that is not there`, here); continue; }
      const when = a.when;
      if ('word' in when) {
        if (when.word === 'finished' || when.word === 'State') ctx.say('error', `${what}: "${when.word}" is a reserved name`, here);
      } else if ('after' in when) {
        if (!(when.after > 0)) ctx.say('error', `${what}: the time must be more than 0`, here);
      } else if ('block' in when) {
        const part = playedBlockPart(ctx.p, g.graph, from);
        if (from.play === undefined) ctx.say('error', `${what} waits for a block to finish, but the state plays none`, here);
        else if (part && !part.graph.wires.some(w => w.to[1] === 'finished' && get(part.graph.nodes, w.to[0])?.use === 'out'))
          ctx.say('warning', `${what}: the block "${part.name}" never says "finished"`, here);
      } else if ('states' in when) {
        if (!from.inside || !Object.values(from.inside.states).some(s => s.end)) ctx.say('error', `${what} waits for the states inside to finish, but none of them is an end`, here);
      } else if ('value' in when) checkCond(ctx, when.value, what, here, around);
      if (a.if) checkCond(ctx, a.if, what, here, around);
      if (fadeBad(a.fade)) ctx.say('error', `${what}: the fade must be from 0 to 60 s`, here);
    }
    // An arrow of a state around this level also leads out of it, unless it waits for these very states to end.
    let level = top, leftFromOutside = false;
    for (const s of chain) {
      leftFromOutside ||= level.arrows.some(a => a.from === s && !('states' in a.when));
      level = level.states[s]!.inside!;
    }

    const reached = new Set<string>(), queue = get(machine.states, machine.first) ? [machine.first] : [];
    while (queue.length) {
      const s = queue.pop()!;
      if (reached.has(s)) continue;
      reached.add(s);
      for (const a of machine.arrows) if (a.from === s && get(machine.states, a.to)) queue.push(a.to);
    }
    for (const sid of sorted(machine.states)) {
      const s = machine.states[sid]!, what = `"${title}", the state "${s.name}"`;
      if (!isId(sid)) ctx.say('error', `${what} has a bad id "${sid}"`, at(sid));
      if (get(machine.states, machine.first) && !reached.has(sid)) ctx.say('warning', `${what} ${UNREACHED}`, at(sid));
      if (!s.end && !leftFromOutside && !machine.arrows.some(a => a.from === sid)) ctx.say('warning', `${what} has no way out`, at(sid));
      if (s.play !== undefined) {
        const played = get(g.graph.nodes, s.play);
        if (!played) ctx.say('error', `${what} plays a node that is not there`, at(sid));
        else if (splitUse(played.use)[0] !== 'block') ctx.say('error', `${what} can only play a block`, at(sid));
        else if (regionOf(ctx.p, played.use)) ctx.say('error', `${what} cannot play ${REGION_NAMES[regionOf(ctx.p, played.use)!.region!.kind]}. Make a block around it, and play that`, at(sid));
        if (s.inside && allStates(s.inside).some(x => x.play !== undefined)) ctx.say('warning', `${what} and a state inside it both play a block: only the inner one is seen`, at(sid));
      }
      for (const set of s.sets ?? []) {
        const c = get(ctx.p.channels, set.channel), on = { ...at(sid), channel: set.channel };
        if (!c) ctx.say('error', `${what} writes a channel that is not there ("${set.channel}")`, at(sid));
        else if ('add' in set) { if (c.kind !== 'number') ctx.say('error', `${what} adds to "${c.name}", which is not a number`, on); }
        else checkValue(ctx, c, set.to, what, on);
      }
    }
  }
}

const ends = new WeakMap<Graph, Set<string>>();
/** Does somebody see what leaves this node (by that output)? A wire leads to a Renderer, a Preview, an output of the room or the edge of a part. So a node that was only just put there is left in peace. */
function isShown(g: GraphRef, id: string, pin?: string): boolean {
  let on = ends.get(g.graph);
  if (!on) {
    ends.set(g.graph, on = new Set(Object.entries(g.graph.nodes).filter(([, n]) => n.use === 'out' || get(ROOM, n.use) || SHOWS.has(n.use) || splitUse(n.use)[0] === 'block' || splitUse(n.use)[0] === 'puck').map(([id]) => id)));
    const into = new Map<string, string[]>();
    for (const w of g.graph.wires) { const l = into.get(w.to[0]); if (l) l.push(w.from[0]); else into.set(w.to[0], [w.from[0]]); }
    for (const x of on) for (const a of into.get(x) ?? []) on.add(a);   // a Set gives also what is added while it is read
  }
  return g.graph.wires.some(w => w.from[0] === id && (pin === undefined || w.from[1] === pin) && on.has(w.to[0]));
}
const SHOWS = new Set(['artlux/renderer-3d@1', 'artlux/renderer-2d@1', 'artlux/preview@1', 'artlux/puck-page@1']);
/** An input that has something: a wire, a channel or a value. */
const isFull = (g: GraphRef, id: string, pin: string): boolean => { const v = get(g.graph.nodes[id]!.in, pin); return g.graph.wires.some(w => w.to[0] === id && w.to[1] === pin) || (!!v && (!('value' in v) || !!v.value)); };

/** What is legal and yet not what the author sees in mind: nothing here stops a visit. */
function checkTracks(ctx: Ctx, g: GraphRef, id: string, q: string, where: Where) {
  const node = g.graph.nodes[id]!, { tracks, wrong } = readTracks(get(node.set, 'Tracks'));
  if (wrong) ctx.say('error', `${q}: ${wrong}`, where);
  if (!tracks) return;
  const set = get(node.set, 'Length'), own = typeof set === 'number' ? set : LIBRARY[TIMELINE]!.set!.find(s => s.name === 'Length')!.value as number, ends = get(node.in, 'Ends After');
  // Told by a wire or a channel: nobody knows its end here, so nothing is said about it.
  const told = isFull(g, id, 'Ends After') && !(ends && 'value' in ends), length = told ? null : ends && 'value' in ends && typeof ends.value === 'number' && ends.value > 0 ? ends.value * 1000 : own;
  for (const t of tracks.tracks) {
    const late = t.kind === 'pictures' ? t.clips.some(c => c.start >= length!) : t.kind === 'events' ? t.marks.some(m => m.t > length!) : false;
    if (length !== null && late) ctx.say('warning', `${q}: a part of "${t.name}" stands after the end, at ${length! / 1000} s, and is never played`, where);
    if (t.kind === 'pictures' && t.clips.some(c => c.again && !c.span)) ctx.say('warning', `${q}: a clip on "${t.name}" begins again, but the length of its film is not known: it plays once`, where);
    if (t.kind === 'pictures' && t.clips.some(c => c.again && !!c.span && c.span <= (c.from ?? 0))) ctx.say('warning', `${q}: a clip on "${t.name}" begins again, but it starts after the end of its film: it plays once`, where);
  }
  const seen = tracks.tracks.flatMap(t => (t.kind === 'pictures' && !t.hidden ? t.clips : [])), last = Math.max(0, ...seen.map(c => c.start + c.length));
  if ((length === null ? !seen.length : last < length - 0.001) && isShown(g, id, 'Picture')) ctx.say('warning', `${q}: ${seen.length ? `after ${Math.round(last) / 1000} s no clip is left, so it shows nothing until its end, at ${length! / 1000} s` : 'its tracks have no clip that is seen, so it shows nothing'}`, where);
  for (const name of tracks.inputs) if (!isFull(g, id, name) && tracks.tracks.some(t => t.kind === 'pictures' && t.clips.some(c => c.in === name))) ctx.say('warning', `${q}: nothing arrives at "${name}", so its clips show nothing`, where);
}

/** Also read by `lacking`, which says it shorter. */
export const UNREACHED = 'can never be reached';
const TAKES_ONE = new Set(['artlux/quad@1', 'artlux/draw-picture@1']);
function checkNode(ctx: Ctx, g: GraphRef, id: string, pins: Pins | null, title: string) {
  const node = g.graph.nodes[id]!, where = { part: g.path, node: id }, q = `"${title}"`;
  const [kind, partId] = splitUse(node.use), lib = get(LIBRARY, node.use);
  if (!isId(id)) ctx.say('error', `${q} has a bad id "${id}"`, where);
  if (kind === 'block' || kind === 'puck') {
    if (!get(kind === 'block' ? ctx.p.blocks : ctx.p.pucks, partId)) ctx.say('error', `The ${kind === 'puck' ? 'puck UI' : 'block'} "${partId}" is missing`, where);
    if (kind === 'puck' && g.kind !== 'root') ctx.say('error', `${q} is a puck UI: it cannot stand inside ${g.kind === 'puck' ? 'a puck UI' : 'a block'}`, where);
  } else if (node.use === 'in' || node.use === 'out') {
    if (g.kind === 'root') ctx.say('error', `${q} stands only inside a block or a puck UI`, where);
  } else if (node.use === 'automata') {
    if (node.machine) checkMachine(ctx, g, id, node, title);
    else ctx.say('error', `${q} has no states`, where);
  } else if (!pins) ctx.say('error', `There is no node "${node.use}" in this version`, where);
  const why = ctx.frames.get(g.path) && notInRegion(ctx.p, node, title, ctx.frames.get(g.path)!, ctx.pins);
  if (why) { ctx.say('error', why, where); return; }
  if (lib?.place === 'root' && g.kind !== 'root') ctx.say('error', `${q} belongs to the room: it stands in the Experience, not inside a block or a puck UI`, where);
  // A block that stands nowhere yet may still be meant for a puck UI.
  if (lib?.place === 'puck' && !ctx.around.has(g.path)) ctx.say(g.kind === 'block' && !ctx.used.has(g.path) ? 'warning' : 'error', `${q} only works in a puck UI`, where);

  for (const name of sorted(node.in ?? {})) {
    const value = node.in![name]!, spec: PinSpec | undefined = pins?.in.find(p => p.name === name);
    if (pins && !spec) ctx.say('warning', `${q} has a value for "${name}", an input it does not have`, where);
    if ('channel' in value) {
      const c = get(ctx.p.channels, value.channel), at = { ...where, channel: value.channel };
      if (!c) { ctx.say('error', `${q} follows a channel that is not there ("${value.channel}")`, where); continue; }
      if (spec && !takes(spec, c.kind)) ctx.say('error', `${q}: the channel "${c.name}" is a ${c.kind}, but "${name}" needs a ${spec.kind}`, at);
      if (c.of === 'puck' && value.puck === undefined && !ctx.around.has(g.path)) ctx.say('error', `${q} reads "${c.name}" outside a puck: say which puck`, at);
    } else if ('states' in value) {
      if (spec && spec.kind !== 'switch') ctx.say('error', `${q}: "${name}" is a ${spec.kind}, and only a switch can be on while a state is active`, where);
      gone(ctx, value.states, g.path, `"${name}" of ${q}`, 'on', where);
    } else if (spec) {
      if (!holds(spec, value.value)) ctx.say('error', `${q}: "${name}" needs a ${spec.kind}`, where);
      else if (spec.kind === 'content') badContent(ctx, value.value, q, where);
    }
  }
  for (const spec of pins?.set ?? []) {
    const v: Value | undefined = get(node.set, spec.name);
    if (v !== undefined && !fits(v, spec.kind)) ctx.say('error', `${q}: the setting "${spec.name}" needs a ${spec.kind}`, where);
    else if (spec.kind === 'content') {
      if (v === undefined || v === null || v === '') { if (!spec.optional && !isFull(g, id, `Other ${spec.name}`)) ctx.say('warning', `${q} has no ${spec.name === 'Folder' ? 'folder' : 'file'} yet`, where); }
      else badContent(ctx, v, q, where);
    }
  }
  if (node.use === 'artlux/led-strip@1') {
    const out = (v: unknown) => typeof v === 'number' && (v < 0 || v > 1), line = ['From', 'To'].filter(k => { const v = get(node.set, k) as { x?: unknown; y?: unknown } | undefined; return out(v?.x) || out(v?.y); });
    for (const k of [...line, ...(out(get(node.set, 'Width')) ? ['Width'] : [])]) ctx.say('warning', `${q}: ${k} is a part of the picture, from 0 to 1: it is brought back to that`, where);
  }
  if (node.use === FORMULA) { const { wrong } = readFormula(get(node.set, 'Formula') ?? 'A + B'); if (wrong) ctx.say('error', `${q}: ${wrong} Until then its Result is 0`, where); }
  if (node.use === 'artlux/layer@1' || node.use === THREE_CODE) { const { wrong } = layerPins(get(node.set, 'Pins')); if (wrong) ctx.say('error', `${q}: ${wrong}. Until that is put right it has only its fixed pins`, where); }
  if (node.use === THREE_CODE || node.use === SHADER || node.use === SHADER_MATERIAL) {
    const code = get(node.set, 'Code');
    if (typeof code !== 'string' || !code.trim()) ctx.say('warning', `${q} has no code yet, so it shows nothing: double-click it to write some`, where);
    else if (code.length > MAX_CODE) ctx.say('error', `${q}: its code has ${code.length} letters, ${MAX_CODE} at most. Put long data into a file of the project`, where);
  }
  const draws = get(DRAW, node.use), films = draws && (draws.category === 'Shader' && draws.in[0]?.kind === 'picture' || TAKES_ONE.has(node.use)) ? draws.in.filter(p => p.kind === 'picture' && p.name.startsWith('Picture')).map(p => p.name) : [];
  // A mixer with one of its two pictures shows that one.
  if (films.length && !films.some(p => isFull(g, id, p)) && isShown(g, id)) ctx.say('warning', `${q}: nothing arrives at ${films.map(p => `"${p}"`).join(' or ')}, so it shows nothing`, where);
  if (node.use === TIMELINE) checkTracks(ctx, g, id, q, where);
  if (Object.hasOwn(TALKS, node.use)) checkTalk(ctx, node, q, where);
  if (node.use === TABLE_OBJECT) checkObject(ctx, node, q, where);
  if (HEARS_SENSOR.has(node.use)) {
    const name = String(get(node.set, 'Where') ?? '').trim(), areas = Object.values(ctx.p.room.areas ?? {});
    // A wall for hands is watched as a floor is. Without any floor the first one that is made is named Floor, and the sensor is heard under that name.
    if (name && !areas.some(a => a.name === name) && !(!areas.some(a => a.kind === 'people') && name === 'Floor') && !(!areas.length && name === 'Wall')) ctx.say('warning', `${q} watches the area "${name}", and the room has no area of that name`, where);
  }
  if (node.use === TRIGGER_ZONE && outside(ctx, node)) ctx.say('warning', `${q} lies wholly outside of the picture, so nobody gets into it`, where);
  if (hasItems(node.use)) { const { wrong } = itemsOf(get(node.set, 'Items')); if (wrong) ctx.say('error', `${q}: ${wrong}`, where); }
  if (Object.hasOwn(WRITES, node.use) || hasItems(node.use)) {
    const channel = get(node.set, 'Channel');
    // A menu may live by its events alone; the others would do nothing. The cards of a Carousel remember where they are without one.
    if (typeof channel !== 'string' || channel === '') { if (!hasItems(node.use)) ctx.say('warning', `${q} turns no channel yet`, where); }
    else {
      const c = get(ctx.p.channels, channel);
      const need = WRITES[node.use] ? [WRITES[node.use]!] : ITEM_CHANNELS;
      if (!c) ctx.say('error', `${q} turns a channel that is not there ("${channel}")`, where);
      else if (!need.includes(c.kind)) ctx.say('error', `${q} writes a ${need.join(' or a ')}, but the channel "${c.name}" is a ${c.kind}`, { ...where, channel });
      else if (c.write === 'logic') ctx.say('warning', `${q}: only the logic may change "${c.name}"`, { ...where, channel });
      else if (hasItems(node.use) && c.kind === 'number' && (c.min ?? 0) > 0 && get(node.set, 'Tap') === TAPS[2]) ctx.say('warning', `${q}: none chosen is 0, but the channel "${c.name}" begins at ${c.min}`, { ...where, channel });
    }
  }
}

/** A zone that no part of the picture holds. Only what is written on the node: a wire or a channel may move it anywhere. The picture is that of the
 *  area's first screen, as the sensor is laid onto it (renderer/hears.ts). */
function outside(ctx: Ctx, node: GraphNode): boolean {
  const written = (pin: string, start: Value): Value | null => { const i = get(node.in, pin); return !i ? start : 'value' in i ? i.value : null; };
  const at = written('At', { x: 0, y: 0 }) as Point | null, width = written('Width', ZONE_SIZE), rect = get(node.set, 'Shape') !== 'Circle', height = rect ? written('Height', ZONE_SIZE) : width;
  if (!at || typeof at.x !== 'number' || typeof at.y !== 'number' || typeof width !== 'number' || typeof height !== 'number') return false;
  const name = String(get(node.set, 'Where') ?? '').trim(), areas = Object.keys(ctx.p.room.areas ?? {}).sort().map(id => ctx.p.room.areas![id]!), area = name ? areas.find(a => a.name === name) : areas.find(a => a.kind === 'people');
  const screen = area?.screens.map(s => get(ctx.p.room.outputs, s)).find(o => o?.kind === 'screen') ?? Object.values(ctx.p.room.outputs).find(o => o.kind === 'screen');
  const size = screen?.kind === 'screen' ? pictureSize(screen) : { width: 1920, height: 1080 }, wide = 500 * size.width / size.height, dx = Math.abs(at.x) - wide, dy = Math.abs(at.y) - 500;
  // A circle reaches a corner only along the slant.
  return rect ? dx >= width / 2 || dy >= height / 2 : Math.hypot(Math.max(0, dx), Math.max(0, dy)) >= width / 2;
}

function checkWires(ctx: Ctx, g: GraphRef, pinsFor: Map<string, Pins | null>, title: (id: string) => string) {
  const { nodes, wires } = g.graph, into = new Map<string, number>(), seen = new Set<string>();
  const played = playedNodes(g.graph);
  for (const w of wires) {
    const [a, out] = w.from, [b, inp] = w.to, key = JSON.stringify([a, out, b, inp]);
    const gone = !get(nodes, a) ? a : !get(nodes, b) ? b : null;
    if (gone !== null) { ctx.say('error', `A wire goes to a node that is not there ("${gone}")`, { part: g.path, node: gone }); continue; }
    const what = `The wire between "${title(a)}" and "${title(b)}"`, where = { part: g.path, node: b };
    if (seen.has(key)) { ctx.say('error', `${what} is there twice`, where); continue; }
    seen.add(key);
    if (played.has(a)) ctx.say('error', `"${title(a)}" is played by a state: wire from the Automata, not from the block`, { part: g.path, node: a });
    // A node nothing can describe has its own error; its wires are not judged.
    const from = pinsFor.get(a), to = pinsFor.get(b);
    const o = from?.out.find(p => p.name === out), i = to?.in.find(p => p.name === inp);
    const table = nodes[a]!.use === THREE_CODE && get(nodes[a]!.set, 'Space') === 'Table';
    if (from && !o && nodes[a]!.use === THREE_CODE && (out === 'Picture' || out === 'Entity')) ctx.say('error', table
      ? `"${title(a)}" makes things for the table, so it has no picture. Set its Space to 3D or 2D, or wire Entity into "3D Scene" of the Table`
      : `"${title(a)}" makes a picture of its own, not things for the table. Set its Space to Table, or wire Picture into a Screen or into Background of the Table`, { part: g.path, node: a });
    else if (from && !o) ctx.say('error', `${what} starts at "${out}", an output that is not there`, { part: g.path, node: a });
    if (to && !i) ctx.say('error', `${what} ends at "${inp}", an input that is not there`, where);
    if (!o || !i) continue;
    if (!takes(i, o.kind)) ctx.say('error', `${what} gives ${aKind(o.kind)}, but "${inp}" takes ${aKind(i.kind)}${wayOut(o.kind, i)}`, where);
    // Both are pictures for the wire, but the scene of the table has things in it: this one would stay away, and nobody would know why.
    else if (nodes[b]!.use === 'artlux/table@1' && inp === '3D Scene' && o.kind === 'picture' && (makesPicture(nodes[a]!.use) || nodes[a]!.use === THREE_CODE)) ctx.say('error', nodes[a]!.use === THREE_CODE
      ? `"${title(a)}" makes a picture of its own, and "3D Scene" of the Table takes things. Set its Space to Table, or wire it into Background`
      : `"${title(a)}" makes a picture, and "3D Scene" of the Table takes things. Wire what goes into its Scene directly there, or wire the picture into Background`, where);
    if (i.kind !== 'event' && !i.many) {
      const slot = JSON.stringify(w.to), n = (into.get(slot) ?? 0) + 1;
      into.set(slot, n);
      if (n === 2) ctx.say('error', `Two wires feed "${inp}" of "${title(b)}"`, where);
    }
  }

  for (const inside of valueLoops(ctx.p, g.path, ctx.pins)) {
    ctx.say('error', `These nodes feed each other in a loop: ${inside.map(id => `"${title(id)}"`).join(', ')}. ${inside.some(id => nodes[id]!.use === 'artlux/relations@1') ? 'Use a second Relations with the same Table: one gives all Things, the other one is asked with Who' : `Put ${breaker(ctx.p, g.path, inside, ctx.pins)} in it`}.`, { part: g.path, node: inside[0]! });
  }
}

/** A state that was taken away is not forgotten in silence: what waited for it waits for ever. */
function gone(ctx: Ctx, refs: StateRef[], path: string, what: string, never: string, where: object) {
  const lost = refs.filter(r => !stateAt(ctx.p, r, path));
  if (lost.length) ctx.say(lost.length === refs.length ? 'error' : 'warning', `${what} is ${lost.length === refs.length ? `never ${never}` : `not ${never}`} while "${lost.map(r => stateName(ctx.p, r, path)).join('", "')}": there is no such state any more. Choose another one under While`, where);
}

/** Which puck UI belongs to which puck, by the rule of the logic (`puckNode`): the one made for a puck goes before the one for every puck. */
function checkPucks(ctx: Ctx, g: GraphRef, title: (id: string) => string) {
  const all = sorted(g.graph.nodes).filter(id => splitUse(g.graph.nodes[id]!.use)[0] === 'puck'), free = (id: string) => !g.graph.nodes[id]!.states, scenes = [undefined, ...new Set(all.filter(free).flatMap(id => g.graph.nodes[id]!.during ?? []))], of = (puck?: number, scene?: string) => all.filter(id => free(id) && g.graph.nodes[id]!.puck === puck && g.graph.nodes[id]!.during === scene), every = of();
  const twice = (list: string[], what: string, to = '') => { for (const id of list.slice(1)) ctx.say('error', `"${title(id)}" and "${title(list[0]!)}" are both the page of ${what}${to}`, { part: g.path, node: id }); };
  for (const s of scenes) {
    const when = s === undefined ? '' : ` while "${get(g.graph.nodes, s) ? title(s) : s}" plays`;
    for (const n of PUCKS) twice(of(n, s), `puck ${n}${when}`);
    twice(of(undefined, s), `every puck${when}`, ': choose a puck for each of them');
    if (s !== undefined && splitUse(get(g.graph.nodes, s)?.use ?? '')[0] !== 'block') for (const id of all.filter(id => g.graph.nodes[id]!.during === s)) ctx.say('error', `"${title(id)}" is never seen: it is there while the block "${s}" plays, and there is no such block here`, { part: g.path, node: id });
  }
  // The same state twice for one puck: only one of the two is ever seen.
  const at = new Map<string, string[]>();
  for (const id of all) { const n = g.graph.nodes[id]!; if (!n.states) continue; gone(ctx, n.states, g.path, `"${title(id)}"`, 'seen', { part: g.path, node: id }); for (const r of n.states) { const k = `${n.puck ?? ''} ${stateKey(r, g.path)}`; at.set(k, [...at.get(k) ?? [], id]); } }
  for (const l of at.values()) { const n = g.graph.nodes[l[0]!]!, r = n.states!.find(r => l.every(id => g.graph.nodes[id]!.states!.some(x => stateKey(x, g.path) === stateKey(r, g.path))))!; twice([...new Set(l)], n.puck ? `puck ${n.puck}` : 'every puck', ` while "${stateName(ctx.p, r, g.path)}"`); }
  const own = pucksOf(ctx.p);
  if (own.every(n => of(n).length)) for (const id of every) ctx.say('warning', `"${title(id)}" is never seen: ${own.length > 2 ? 'puck 1, puck 2 and puck 3' : 'puck 1 and puck 2'} each have a page of their own`, { part: g.path, node: id });
  // Drawn by its run, with a wire or without; so this is no error. But the canvas then shows a table without it.
  const tables = sorted(g.graph.nodes).filter(id => g.graph.nodes[id]!.use === 'artlux/table@1');
  if (!tables.length) return;
  for (const id of all) {
    const part = get(ctx.p.pucks, splitUse(g.graph.nodes[id]!.use)[1]), pages = new Set(part?.outputs.filter(o => o.kind === 'picture').map(o => o.name));
    if (!part || !Object.values(part.graph.nodes).some(n => n.use === 'artlux/puck-page@1')) continue;
    const seen = new Set<string>(), next = g.graph.wires.filter(w => w.from[0] === id && pages.has(w.from[1])); let wired = false;
    for (const w of next) {      // also through a Switch: the list grows while it is walked
      if (tables.includes(w.to[0])) { wired ||= w.to[1] === 'Puck UI'; continue; }
      if (!seen.has(w.to[0])) { seen.add(w.to[0]); next.push(...g.graph.wires.filter(x => x.from[0] === w.to[0])); }
    }
    if (!wired) ctx.say('warning', `"${title(id)}" has no wire to "Puck UI" of the Table. Its page is drawn all the same: wire it, so that the canvas shows what is on the table`, { part: g.path, node: id });
  }
}

export function checkProject(project: Project, pins: PinsOf, has?: (path: string) => boolean): Problem[] {
  // Before anything that walks a machine by calling itself.
  if (tooNested(project)) return [{ level: 'error', text: `States stand inside each other on more than ${MAX_STATES} levels: nothing else can be checked` }];
  const found = new Map<string, Problem>();
  const say: Report = (level, text, where = {}) => { found.set(JSON.stringify([level, where.part, where.node, where.state, where.arrow, where.channel, where.output, where.device, text]), { level, text, ...where }); };
  const used = new Set(graphs(project).flatMap(g => Object.values(g.graph.nodes).map(n => n.use)));
  const ctx: Ctx = { p: project, say, pins, used, around: aroundPucks(project), frames: new Map(graphs(project).map(g => [g.path, frameAround(project, g.path)])), ...(has ? { has } : {}) };
  checkChannels(ctx);
  for (const id of sorted(project.room.outputs)) if (!isId(id)) say('error', `The output "${project.room.outputs[id]!.name}" has a bad id "${id}"`, { output: id });
  checkStrips(project.room.outputs, say);
  checkMappings(project.room.outputs, say);
  checkDevices(project.room.devices ?? {}, say);
  checkObjects(project.room.objects ?? {}, say);
  checkAreas(project, say);
  for (const id of sorted(project.mappingsUnread ?? {})) say('warning', `A saved mapping cannot be read, and stays as it is. ${project.mappingsUnread![id]!.why}`);

  const onOutput = new Map<string, string>();
  const refs = new Map<string, string[]>();
  for (const g of graphs(project)) {
    if (g.kind !== 'root') {
      const part = (g.kind === 'block' ? project.blocks : project.pucks)[g.id]!;
      if (!isId(g.id) || isDeviceName(g.id)) say('error', `"${part.name}" has a bad id "${g.id}"`, { part: g.path });
      for (const use of ['in', 'out']) {
        const list = sorted(g.graph.nodes).filter(id => g.graph.nodes[id]!.use === use);
        if (list.length > 1) say('error', `"${part.name}" has two nodes ${use === 'in' ? 'In' : 'Out'}`, { part: g.path, node: list[1]! });
      }
      const edge = g.kind === 'puck' && part.region ? 'a puck UI cannot be a frame' : regionBad(part);
      if (edge) say('error', `"${part.name}": ${edge}`, { part: g.path });
    }
    refs.set(g.path, Object.values(g.graph.nodes).map(n => n.use).filter(u => /^(block|puck):/.test(u)));
    const title = (id: string) => { const n = g.graph.nodes[id]!; return nodeName(project, n, id); };
    const pinsFor = new Map(sorted(g.graph.nodes).map(id => [id, pinsOfNode(project, g.path, id, pins)]));
    for (const id of sorted(g.graph.nodes)) {
      const node = g.graph.nodes[id]!, where = { part: g.path, node: id };
      checkNode(ctx, g, id, pinsFor.get(id)!, title(id));
      const kind = get(ROOM, node.use);
      if (kind) {
        const output = get(node.set, 'Output');
        if (typeof output !== 'string' || output === '') say('warning', `"${title(id)}" has no output chosen`, where);
        else {
          const on = { ...where, output };
          const to = get(project.room.outputs, output), taken = onOutput.get(output);
          if (!to) say('error', `"${title(id)}" uses an output that is not in the room ("${output}")`, on);
          else if (to.kind !== kind) say('error', `"${title(id)}" needs a ${kind}, but "${to.name}" is a ${to.kind}`, on);
          else if (to.kind === 'sender' && to.by !== SENDERS[node.use]) say('error', `"${title(id)}" cannot use "${to.name}": it sends by ${to.by === 'ndi' ? 'NDI. Use NDISender' : 'Spout. Use SpoutSender'}`, on);
          if (taken !== undefined) say('error', `"${title(id)}" and "${taken}" both send to "${to?.name ?? output}"`, on);
          else onOutput.set(output, title(id));
        }
      }
    }
    if (g.kind === 'root') checkPucks(ctx, g, title);
    // The page of a puck shows them. Without it they exist, nobody can press them, and everything else looks right.
    if (g.kind === 'puck') {
      const of = (use: string) => sorted(g.graph.nodes).filter(id => g.graph.nodes[id]!.use === use), hidden = ['artlux/button@1', ...Object.keys(WRITES), 'artlux/radial-menu@1', 'artlux/button-ring@1', 'artlux/carousel@1'].flatMap(of);
      if (hidden.length && !of('artlux/puck-page@1').length) say('warning', `Nobody will see ${hidden.map(id => `"${title(id)}"`).join(', ')}: a PuckPage is missing`, { part: g.path, node: hidden[0]! });
    }
    checkWires(ctx, g, pinsFor, title);
    // A block that stands nowhere yet may still be meant for a puck UI.
    checkChannelNodes(project, g.path, g.graph, ctx.around.has(g.path) || g.kind === 'block' && !ctx.used.has(g.path), title, say);
  }
  for (const [id, at] of frameNodes(project)) {
    const { name, region } = project.blocks[id]!, kind = REGION_NAMES[region!.kind];
    if (!at.length) say('warning', `"${name}" is the inside of a ${kind} that stands nowhere: it never runs`, { part: `block:${id}` });
    for (const x of at.slice(1)) say('error', `"${name}" stands in two places, and ${kind} has an inside of its own: remove one, or copy it and paste it`, { part: x.path, node: x.id });
  }
  const ring = loops([...refs.keys()].sort(), path => (refs.get(path) ?? []).filter(u => refs.has(u)));
  // A part that contains itself is deeper than anything: its own error says it.
  checkDepth(project, new Set(ring.flat()), MAX_DEPTH, (text, where) => say('error', text, where));
  for (const loop of ring) {
    for (const path of loop) {
      const [kind, id] = splitUse(path), name = get(kind === 'puck' ? project.pucks : project.blocks, id)?.name ?? id;
      say('error', `"${name}" contains itself, so it cannot start`, { part: path });
    }
  }
  const key = (p: Problem) => [p.level, p.part ?? '', p.node ?? '', p.state ?? '', p.arrow ?? '', p.channel ?? '', p.output ?? '', p.device ?? '', p.text];
  return [...found.values()].sort((a, b) => {
    const x = key(a), y = key(b);
    for (let i = 0; i < x.length; i++) { const c = cmp(x[i]!, y[i]!); if (c) return c; }
    return 0;
  });
}
