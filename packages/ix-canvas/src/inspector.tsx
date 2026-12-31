// Everything about what is selected, and nothing else. The canvas shows; here one sets. A node has its parts always in one order:
// where it stands, how it looks, its values, its events; what is seldom used is under *More*.
import { memo, useContext, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CHANNEL_NODE, deviceOf, HEARS_SENSOR, isFontPin, MAX_GROUP_NAME, ON_ALL, ON_TABLE, outputOrder, patchOf, patchText, PD_SOUND, KEY_IN, PUCKS, READY_SOUNDS, REF_KINDS, REGION_NAMES, readPatch, REGION_SAYS, SENDERS, SHADER, SHADER_MATERIAL, TABLE_FILE, TABLE_OBJECT, TIMELINE } from '@artlux/ix-contracts';
import type { Arrow, Channel, ChannelSet, Cond, CondLine, Edit, GraphNode, Id, MachinePath, PinKind, PinSpec, Problem, Project, PuckId, RegionKind, Value, ValueKind } from '@artlux/ix-contracts';
import { applyEdits, dissolve, fileTitle, pinsOfNode, regionOf } from '@artlux/ix-project';
import { DesignLeads, DesignSlot } from '@artlux/ix-puck';
import { useApi, useStore } from './api.ts';
import type { CanvasApi } from './api.ts';
import { ContentContext } from './library-page.tsx';
import { byName } from './channels.tsx';
import { toClipboard } from './clipboard.ts';
import { Act, Bt, Cross, KeyField, Look, Num, Pick, Tick, Txt, ValueField } from './fields.tsx';
import { BlockOrigin, ofKind, PinFields } from './blocks-details.tsx';
import { ASK } from './clipboard.ts';
import { wiresIn } from './cable.ts';
import { freeGroup, inGroup } from './groups.ts';
import { unused, wireId } from './geometry.ts';
import { FeedsContext, kindsOf } from './files.tsx';
import { NDI, SPOUT } from './line.ts';
import { FontField } from './font.tsx';
import { ModelNames } from './model-parts.tsx';
import { TableColumns } from './table-columns.tsx';
import { takeTable } from './table-lines.ts';
import { DeviceField, DevicesContext, SenderField } from './sound.tsx';
import { useLive } from './live.ts';
import { useRun } from './machine.tsx';
import { about, arrowKey, bracket, channelUses, channelValue, defaultFor, freePin, freshName, graphAt, kindName, linesOf, lookedAt, machineAt, machineKey, newArrow, newChannel, newLine, nodeName, fitsOutput, outputKind, own, partOf, pinName, pinText, problemText, removal, rivals, sources, pinKey, splitUse, stateKey, tipOf, usersOf, whenText, otherPages } from './model.ts';
import type { Signs } from './model.ts';
import { ago, writeValue } from './node.tsx';
import { HelpMark } from './helper.tsx';
import { chooseObject, objectOfNode, objectOptions, ObjectPanel } from './objects.tsx';
import { chooseDevice, deviceNeed, deviceOptions, DevicePanel, showDevice } from './devices.tsx';
import { OutputPanel, showOutput } from './outputs.tsx';
import { OutputsContext } from './picture.ts';
import { hasTable, newOutput, renamed } from './room.ts';
import { lookAtRun } from './region.ts';
import { tellLost } from './region-make.ts';
import { Problems } from './sign.tsx';
import { ThingsPanel } from './things.tsx';
import { openCode } from './code.ts';
import { LookView } from './look.tsx';
import { hasCode, lookOf } from './looks.ts';
import { openLook } from './viewers.tsx';
import { isRefKind } from './model.ts';
import { openLine } from './timeline.tsx';
import { canWait, heldBy, stateOf, stateOptions, States, While, WhileOf } from './while.tsx';
import { inputNow, outputNow, parseNumber, scaleOf } from './values.ts';

const KINDS: PinKind[] = ['number', 'switch', 'text', 'choice', 'colour', 'point', 'list', 'content', 'picture', 'transform', 'event', ...REF_KINDS];
const NEW = '+ new channel…';
const channelNames = (p: Project): [string, string][] => [['+', NEW], ...byName(p).map((c): [string, string] => [c, p.channels[c]!.name])];
/** What was chosen in a list of channels. A new one is made in the same step as its first use, so an undo never leaves a channel that nothing uses. */
function chosen(p: Project, id: Id, use: (p: Project, id: Id, before: Edit[]) => void): void {
  if (id !== '+') return use(p, id, []);
  const c = newChannel(p);
  use({ ...p, channels: { ...p.channels, [c.id]: c.channel } }, c.id, [{ do: 'setChannel', id: c.id, channel: c.channel }]);
}
const Row = ({ label, title, children }: { label: string; title?: string; children: ReactNode }) => <div className="row"><span className="k" title={title ?? label}>{label}</span>{children}</div>;
function Now({ path, trail, node, pin, side }: { path: string; trail: Id[]; node: Id; pin: PinSpec; side: 'in' | 'out' }) {
  const api = useApi(), e = useRef<HTMLElement>(null), run = useRun(trail);
  useLive(f => {
    if (!e.current) return;
    const r = run();
    if (pin.kind === 'event') { const t = api.painter.fired.get(`${r}/${node}.${pin.name}`); e.current.textContent = f && t !== undefined ? ago(f.visit.now - t) : ''; }
    else writeValue(e.current, side === 'in' ? inputNow(api.project, f, path, r, node, pin) : outputNow(f, r, node, pin.name));
  });
  return <b ref={e} className="now" />;
}
const limits = (p: { min?: number; max?: number; unit?: string; choices?: string[]; lines?: true }) => ({ ...(p.min !== undefined && { min: p.min }), ...(p.max !== undefined && { max: p.max }), ...(p.unit !== undefined && { unit: p.unit }), ...(p.choices && { choices: p.choices }), ...(p.lines && { lines: p.lines }) });
/** Channels that this input takes: asked from the edits, by kind. */
function fitting(api: CanvasApi, path: string, node: Id, pin: string): Id[] {
  const p = api.project, known = new Map<string, boolean>();
  return byName(p).filter(id => { const k = p.channels[id]!.kind; let ok = known.get(k); if (ok === undefined) known.set(k, ok = applyEdits(p, [{ do: 'setInput', graph: path, id: node, name: pin, input: { channel: id } }], api.pins).ok); return ok; });
}

export const Inspector = memo(function Inspector({ project, problems, signs, multi }: { project: Project; problems: readonly Problem[]; signs: Signs; multi: { copy: () => void; block: () => void; frame: (kind: RegionKind) => void; ask: (e: React.MouseEvent) => void } }) {
  const api = useApi(), sel = useStore(api.now, n => n.sel), outs = useStore(api.view, v => v.panes[v.active]?.at === 'outputs'), onGraph = useStore(api.view, v => v.panes[v.active]?.at === 'graph');
  if (sel?.is === 'nodes') {
    const g = graphAt(project, sel.path), ids = sel.ids.filter(id => own(g?.nodes, id));
    if (g && ids.length === 1) return <OneNode key={`${sel.path} ${ids[0]}`} project={project} path={sel.path} trail={sel.trail} id={ids[0]!} signs={signs} />;
    if (g && ids.length) return <><h3>{ids.length} nodes</h3>{sel.path.startsWith('puck:') && <DesignSlot project={project} path={sel.path} node={ids} send={api.send} readOnly={api.readOnly} />}<p className="mute">Drag one, and all move. As a block, they become one node that you enter. In a ForEach, they run once for each item of a list.</p><p className="buttons"><Act onClick={multi.block}>Make a block</Act><Act onClick={() => multi.frame('each')}>ForEach around them</Act><Act onClick={() => multi.frame('repeat')}>Repeat around them</Act><Act onClick={multi.copy}>Duplicate</Act><Bt title={ASK} onClick={multi.ask}>Copy for an assistant</Bt><Act onClick={() => api.send(removal(g, sel.path, ids))}>Remove</Act></p></>;
  }
  if (sel?.is === 'things') return <ThingsPanel project={project} sel={sel} />;
  if (sel?.is === 'wire') {
    const g = graphAt(project, sel.path), all = wiresIn(g, sel.wire), w = all[0];
    if (g && w && all.length > 1) {
      const node = (id: Id) => { const n = own(g.nodes, id); return <button className="chip" onClick={() => api.select({ is: 'nodes', path: sel.path, trail: sel.trail, ids: [id] })}>{n ? nodeName(project, n, id) : '?'}</button>; }, outs = pinsOfNode(project, sel.path, w.from[0], api.pins)?.out ?? [];
      return <><h3>Cable: {all.length} wires</h3><Row label="From">{node(w.from[0])}</Row><Row label="To">{node(w.to[0])}</Row>{all.map(w => { const pin = outs.find(p => p.name === w.from[1]), to = pinName(w.to[1]) === pinName(w.from[1]) ? '' : ` → ${pinName(w.to[1])}`; return <Row key={wireId(w)} label={`${pinName(w.from[1])}${to}`}>{pin && <Now path={sel.path} trail={sel.trail} node={w.from[0]} pin={pin} side="out" />}<Cross title="Remove this wire" onClick={() => api.send([{ do: 'disconnect', graph: sel.path, ...w }])} /></Row>; })}<p className="buttons"><Act onClick={() => api.send(all.map(w => ({ do: 'disconnect', graph: sel.path, ...w })))}>Remove the cable</Act></p></>;
    }
    if (g && w) {
      const end = ([id, pin]: [Id, string]) => { const n = own(g.nodes, id); return <button className="chip" onClick={() => api.select({ is: 'nodes', path: sel.path, trail: sel.trail, ids: [id] })}>{n ? nodeName(project, n, id) : '?'} · {pinName(pin)}</button>; };
      const kind = pinsOfNode(project, sel.path, w.from[0], api.pins)?.out.find(p => p.name === w.from[1]);
      return <><h3>Wire</h3><Row label="From">{end(w.from)}</Row><Row label="To">{end(w.to)}</Row>{kind && <Row label="Now"><Now path={sel.path} trail={sel.trail} node={w.from[0]} pin={kind} side="out" /></Row>}<p className="buttons"><Act onClick={() => api.send([{ do: 'disconnect', graph: sel.path, ...w }])}>Remove the wire</Act></p></>;
    }
  }
  if (sel?.is === 'state' && own(machineAt(project, sel.at)?.states, sel.id)) return <OneState key={JSON.stringify([sel.at, sel.id])} project={project} at={sel.at} trail={sel.trail} id={sel.id} signs={signs} />;
  if (sel?.is === 'arrow') { const m = machineAt(project, sel.at), a = m?.arrows.find(a => a.id === sel.id); if (a) return <OneArrow key={JSON.stringify([sel.at, sel.id])} project={project} at={sel.at} trail={sel.trail} arrow={a} signs={signs} />; }
  if (sel?.is === 'channel' && own(project.channels, sel.id)) return <OneChannel key={sel.id} project={project} id={sel.id} signs={signs} />;
  if (sel?.is === 'output' && own(project.room.outputs, sel.id)) return <OutputPanel key={sel.id} project={project} id={sel.id} signs={signs} />;
  return <><p className="mute">{outs ? (hasTable(project) ? 'Select the table, a screen or a strip.' : 'Select a screen or a strip.') : 'Select a node, a wire, a state or an arrow.'}</p>{onGraph && <p className="buttons"><Bt title={ASK} onClick={multi.ask}>Copy for an assistant</Bt></p>}{problems.some(x => !x.quiet) && <><h4>To look at</h4>{problems.filter(x => !x.quiet).map((x, i) => <button key={i} className={`problem ${x.level}`} onClick={() => { if (x.runs && lookAtRun(api.painter.now, x.runs.run, api.looked)) api.painter.all(); return x.node !== undefined ? api.show(x.part ?? 'root', x.node, { ...(x.state !== undefined && { state: x.state }), ...(x.arrow !== undefined && { arrow: x.arrow }) }) : x.channel !== undefined ? api.select({ is: 'channel', id: x.channel }) : x.output !== undefined ? showOutput(api, x.output) : x.device !== undefined ? showDevice(api, x.device) : x.part !== undefined ? api.show(x.part, null) : undefined; }}>{problemText(x)}</button>)}</>}</>;
});

// ── a node ──────────────────────────────────────────────────────────
/** What `DesignSlot` shows in its own way. */
const SLOT = ['In', 'Place'], GROUPED = ['Layout', 'Distance', 'Angle', 'Span', 'Gap'];
const middle = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
/** An event, who hears it, and a wire for one more. */
function Fires({ project, path, trail, id, pin }: { project: Project; path: string; trail: Id[]; id: Id; pin: PinSpec }) {
  const api = useApi(), g = graphAt(project, path)!, name = pinName(pin.name), to = g.wires.filter(w => w.from[0] === id && w.from[1] === pin.name);
  return <div className="row fires"><span className="k" title={name}>{name}</span>{to.map(w => { const n = own(g.nodes, w.to[0]), who = n ? nodeName(project, n, w.to[0]) : '?'; return <button key={w.to.join('.')} className="chip" title={`${who} · ${pinName(w.to[1])}`} onClick={() => api.show(path, w.to[0])}>{who}</button>; })}
    <Now path={path} trail={trail} node={id} pin={pin} side="out" />{!api.readOnly && <button className="plus" aria-label={`${name}: a new wire`} title="A wire from here, in the patch" onClick={e => api.wire({ path, side: 'out', node: id, pin: pin.name, ...middle(e.currentTarget) })}>+</button>}</div>;
}
function OneNode({ project, path, trail, id, signs }: { project: Project; path: string; trail: Id[]; id: Id; signs: Signs }) {
  const api = useApi(), g = graphAt(project, path)!, node = g.nodes[id]!, spec = pinsOfNode(project, path, id, api.pins), part = partOf(project, node.use), [kind, partId] = splitUse(node.use), auto = node.use === 'automata', edge = kind === 'in' || kind === 'out', output = outputKind(node.use) && typeof node.set?.Output === 'string' ? node.set.Output : '', out = own(project.room.outputs, output);
  const others = part ? usersOf(project, node.use).length : 0, place = auto ? { at: 'graph' as const, trail, machine: { node: id, inside: [] } } : { at: 'graph' as const, trail: [...trail, id] };
  /** A part that is used once has one name, its own. Used again, each use can have another one. */
  const rename = (name: string) => {
    if (out && name && node.name === out.name) api.send(renamed(project, output, name));
    else if (part && others === 1 && name) api.send([{ do: 'renamePart', as: kind as 'block' | 'puck', id: partId, name }, ...(node.name ? [{ do: 'renameNode', graph: path, id, name: '' } as Edit] : [])]);
    else api.send([{ do: 'renameNode', graph: path, id, name: name === kindName(node.use, api.lib) || name === part?.name || name === fileTitle(node.use, node.set?.File) ? '' : name }]);
  };
  // What was set when it was chosen decides what stands first: nothing jumps under the hand.
  const [first] = useState(() => ({ in: new Set(Object.keys(node.in ?? {})), set: new Set((spec?.set ?? []).filter(s => own(node.set, s.name) !== undefined && JSON.stringify(node.set![s.name]) !== JSON.stringify(s.value ?? null)).map(s => s.name)) }));
  const onPage = path.startsWith('puck:') && !!spec?.set?.some(s => s.name === 'On Page'), wires = sources(g), group = !!spec?.set?.some(s => s.name === 'Layout');
  const ins = spec?.in ?? [], often = (p: PinSpec) => !p.optional || (!auto && !!axesOf(ins, p)) || first.in.has(p.name) || wires.has(pinKey(id, p.name)), sets = (spec?.set ?? []).filter(s => !unused(s, node) && !(node.use === TIMELINE ? s.name === 'Tracks' : hasCode(node.use) ? s.name === 'Code' || s.name === 'Pins' : node.use === PD_SOUND ? s.name === 'Patch' : onPage ? s.name === 'On Page' || SLOT.includes(s.name) || (group && GROUPED.includes(s.name)) : node.use === 'artlux/led-strip@1' && ['From', 'To', 'Width'].includes(s.name)));
  const live = lookOf(node);
  let n = 0;
  const look = sets.filter(s => first.set.has(s.name) || (!s.optional && (!onPage || n++ < 3))), outs = spec?.out ?? [], events = outs.filter(o => o.kind === 'event'), given = outs.filter(o => o.kind !== 'event');
  const set = (list: PinSpec[], p: PinSpec) => (part ? setOf(list, p.name) : undefined);
  const waits = onPage && canWait(ins), held = waits ? heldBy(node) : undefined, inputs = (list: PinSpec[], says = false) => list.map((pin, i) => {
    // It stands in *While*.
    if (pin.name === held) return null;
    const axes = auto ? undefined : axesOf(list, pin);
    if (axes && axes[0] !== pin) return null;
    const row = (p: PinSpec) => <Input key={p.name} project={project} path={path} trail={trail} id={id} node={node} pin={p} {...(part && { part: { says: says && p.about, of: set(list, p), begins: set(list, p) !== (i ? set(list, list[i - 1]!) : undefined) } })} />;
    return axes ? <Axes key={pin.name} project={project} path={path} trail={trail} id={id} node={node} pins={axes} row={row} /> : row(pin);
  }), settings = (list: PinSpec[]) => list.map(s => <Setting key={s.name} project={project} path={path} id={id} node={node} pin={s} />), results = given.map(o => <Row key={o.name} label={pinName(o.name)} title={tipOf(o)}><Now path={path} trail={trail} node={id} pin={o} side="out" /></Row>);
  const scenes = kind === 'puck' ? Object.keys(g.nodes).filter(k => splitUse(g.nodes[k]!.use)[0] === 'block' && !regionOf(project, g.nodes[k]!.use)).sort() : [], main = ins.filter(often), rest = { ins: ins.filter(p => !often(p)), sets: sets.filter(s => !look.includes(s)) }, loop = regionOf(project, node.use)?.region?.kind, says = part?.sheet?.about || (loop ? REGION_SAYS[loop] : about(node.use, api.lib)), values = main.length > 0 && <><h4>{auto ? 'Words it hears' : 'Values'}</h4>{inputs(main, true)}</>, looks = look.length > 0 && <><h4>{onPage ? 'Look' : 'Settings'}</h4>{settings(look)}</>;
  return <>
    <label className="title">{loop ? REGION_NAMES[loop] : kindName(node.use, api.lib)} {bracket(node.use, api.lib) && <span className="kd">[{bracket(node.use, api.lib)}]</span>}{edge ? <h3>{kind === 'in' ? 'In' : 'Out'}</h3> : <Txt label="Name" value={nodeName(project, node, id)} onDone={rename} />}</label>
    <p className="mute" title={says}><HelpMark use={node.use} />{onPage ? /^.*?[.:](?= |$)/.exec(says)?.[0].replace(/:$/, '.') ?? says : says}{others > 1 && ` This ${kind} is used ${others} times: a change inside changes all of them.`}</p>
    <Problems sign={signs.node(path, id)} />
    {node.use === PD_SOUND && <PatchFile path={path} id={id} node={node} />}
    {node.use === TIMELINE && <p className="buttons"><Bt onClick={() => openLine(api, { path, node: id, trail })}>Open the timeline</Bt></p>}
    {live && <div className="look" style={{ aspectRatio: Math.min(4, Math.max(0.8, live.ratio)) }} title="Double-click: in a window" onDoubleClick={() => openLook(api, { path, node: id, trail })}><LookView key={`${path} ${id}`} trail={trail} node={id} pin={live.pin} most={30} /></div>}
    {(live || hasCode(node.use)) && <p className="buttons">{hasCode(node.use) && <Bt onClick={() => openCode(api, { path, node: id, trail })}>Open the code</Bt>}{live && <Bt onClick={() => openLook(api, { path, node: id, trail })}>Open the picture</Bt>}</p>}
    {(auto || part) && <p className="buttons"><Bt onClick={() => api.go(place)}>{loop ? 'Open the inside alone' : 'Enter'}</Bt><Bt onClick={() => api.beside(place)}>Open beside</Bt></p>}
    {loop && !api.readOnly && <p className="buttons"><Act onClick={() => { const to = loop === 'each' ? 'repeat' : 'each', was = part!.name.split(REGION_NAMES[loop]); /* A name that nobody gave goes along. */ api.send([{ do: 'setRegion', id: partId, change: { kind: to } }, ...(was[0] === '' && /^( \d+)?$/.test(was[1] ?? '-') ? [{ do: 'renamePart', as: 'block', id: partId, name: freshName(Object.entries(project.blocks).filter(([k]) => k !== partId).map(([, b]) => b.name), REGION_NAMES[to]) } as Edit] : [])]); }}>{`Make it a ${REGION_NAMES[loop === 'each' ? 'repeat' : 'each']}`}</Act><Act onClick={() => { const r = dissolve(project, path, id, api.pins); if ('reason' in r) api.send(r); else if (api.send(r.edits)) { api.select({ is: 'nodes', path, trail, ids: Object.values(r.ids) }); tellLost(api, r.lost); } }}>Take the frame away</Act></p>}
    {part && (node.name || others > 1) && <Row label={kind === 'block' ? 'Block' : 'Puck UI'} title="Its own name, the same at every place where it is used"><Txt label="Name of the part" value={part.name} onDone={name => api.send([{ do: 'renamePart', as: kind as 'block' | 'puck', id: partId, name }])} /></Row>}
    {kind === 'puck' && <Row label="Puck"><Pick label="Which puck" value={String(node.puck ?? '')} options={[['', 'every puck'], ...PUCKS.map((p): [string, string] => [String(p), `puck ${p}`])]} onPick={v => api.send([{ do: 'setPuck', graph: path, id, puck: v === '' ? null : (Number(v) as PuckId) }])} /></Row>}
    {kind === 'puck' && (node.during !== undefined || !!node.states || scenes.length > 0 || stateOptions(project, path).length > 0) && <While project={project} path={path} refs={node.states} value={node.during ?? ''} also={scenes.map((k): [string, string] => [k, `${nodeName(project, g.nodes[k]!, k)} plays`])} title="In which state or scene the puck has this UI. A state goes before a scene, and a scene before always"
      onChange={states => api.send([{ do: 'setPuck', graph: path, id, puck: node.puck ?? null, states, during: null }])} onAlso={v => api.send([{ do: 'setPuck', graph: path, id, puck: node.puck ?? null, during: v || null }])} />}
    {waits && <WhileOf project={project} path={path} id={id} node={node} />}
    {edge && path !== 'root' ? <Pins project={project} path={path} side={kind as 'in' | 'out'} /> : <>
      {onPage && <><h4>Slot</h4><Setting project={project} path={path} id={id} node={node} pin={spec!.set!.find(s => s.name === 'On Page')!} /><DesignSlot project={project} path={path} node={id} send={api.send} readOnly={api.readOnly} /></>}
      {onPage ? <>{looks}{values}</> : <>{values}{looks}</>}
      <ModelNames project={project} path={path} id={id} node={node} />
      <TableColumns path={path} id={id} node={node} />
      {events.length > 0 && <><h4>Events</h4>{onPage && <DesignLeads project={project} path={path} node={id} send={api.send} readOnly={api.readOnly} />}{events.map(o => <Fires key={o.name} project={project} path={path} trail={trail} id={id} pin={o} />)}</>}
      {!onPage && given.length > 0 && <><h4>Outputs</h4>{results}</>}
      {(rest.ins.length > 0 || rest.sets.length > 0 || (onPage && given.length > 0)) && <details><summary>More</summary>{settings(rest.sets)}{inputs(rest.ins)}{onPage && results}</details>}</>}
    {loop && <details><summary>Its edges</summary><Pins project={project} path={node.use} side="in" /><Pins project={project} path={node.use} side="out" /></details>}
    {part && !edge && !loop && <details><summary>Its pins</summary><Pins project={project} path={node.use} side="in" /><Pins project={project} path={node.use} side="out" /></details>}
    {part && !edge && !loop && <BlockOrigin key={node.use} project={project} path={path} trail={trail} id={id} use={node.use} />}
    {out && <OutputPanel key={output} project={project} id={output} signs={signs} onNode />}
    {objectOfNode(project, node) && <><h4>Object</h4><ObjectPanel project={project} id={objectOfNode(project, node)!} /></>}
    {deviceNeed(node.use) && typeof node.set?.Device === 'string' && own(project.room.devices, node.set.Device) && <DevicePanel key={`d ${node.set.Device}`} project={project} id={node.set.Device} signs={signs} onNode />}
    {!edge && <p className="buttons"><Act onClick={() => { if (api.send(removal(g, path, [id]))) api.select(null); }}>Remove</Act></p>}
  </>;
}
/** *Question 1*, *1: Answer 1*, *1: Answer 2* belong together: a block says it with the names alone. */
const setOf = (list: PinSpec[], name: string): string | undefined => /^(\d+): /.exec(name)?.[1] ?? (n => (n !== undefined && list.some(q => q.name.startsWith(`${n}: `)) ? n : undefined))(/ (\d+)$/.exec(name)?.[1]);
const AXIS = / [XYZ]$/;
/** Translate X, Translate Y, Translate Z are one thing for the author. */
const axesOf = (pins: PinSpec[], pin: PinSpec) => { const of = (p: PinSpec) => (p.kind === 'number' && AXIS.test(p.name) ? p.name.slice(0, -2) : undefined), name = of(pin), all = name === undefined ? [] : pins.filter(p => of(p) === name); return all.length > 1 ? all : undefined; };
/** One row for the numbers; opened, each has its own, where it can follow a channel. */
function Axes({ project, path, trail, id, node, pins, row }: { project: Project; path: string; trail: Id[]; id: Id; node: GraphNode; pins: PinSpec[]; row: (p: PinSpec) => ReactNode }) {
  const api = useApi(), [open, setOpen] = useState(false), wires = sources(graphAt(project, path)!), name = pinName(pins[0]!.name).slice(0, -2), unit = scaleOf(pins[0]!.unit).unit;
  return <><div className="row axes"><button className="k" aria-expanded={open} title={`${name}: one row for each, to follow a channel`} onClick={() => setOpen(!open)}>{name}{unit && <small> {unit}</small>}</button>
    {pins.map(p => { const set = own(node.in, p.name); return wires.has(pinKey(id, p.name)) || (set && 'channel' in set) ? <button key={p.name} className="num follows" title={`${pinName(p.name)} comes from ${set && 'channel' in set ? 'a channel' : 'a wire'}`} onClick={() => setOpen(true)}><Now path={path} trail={trail} node={id} pin={p} side="in" /></button>
      : <Num key={p.name} bare label={pinName(p.name)} {...limitsNum(p)} value={set && 'value' in set && typeof set.value === 'number' ? set.value : typeof p.value === 'number' ? p.value : 0} onChange={(value, merge) => api.send([{ do: 'setInput', graph: path, id, name: p.name, input: { value } }], merge)} />; })}</div>{open && <div className="each">{pins.map(row)}</div>}</>;
}
const limitsNum = (p: PinSpec) => ({ ...(p.min !== undefined && { min: p.min }), ...(p.max !== undefined && { max: p.max }), ...(p.unit !== undefined && { unit: p.unit }) });
function Input({ project, path, trail, id, node, pin, part: block }: { project: Project; path: string; trail: Id[]; id: Id; node: GraphNode; pin: PinSpec; /** Of a block: its sentence, and the group it stands in. */ part?: { says: string | undefined | false; of: string | undefined; begins: boolean } }) {
  const api = useApi(), g = graphAt(project, path)!, from = sources(g).get(pinKey(id, pin.name)), set = own(node.in, pin.name), follows = set && 'channel' in set ? set.channel : '', name = pinName(pin.name), auto = node.use === 'automata';
  const put = (input: Extract<Edit, { do: 'setInput' }>['input'], merge?: string) => api.send([{ do: 'setInput', graph: path, id, name: pin.name, input }], merge);
  const label = auto ? <Txt className="k" label="Word" value={pin.name} onDone={to => api.send([{ do: 'renameWord', graph: path, node: id, from: pin.name, to }])} /> : <span className="k" title={tipOf(pin)}>{block?.of !== undefined && name.startsWith(`${block.of}: `) ? name.slice(block.of.length + 2) : name}</span>, kind = `row ${block?.begins ? 'begins' : ''}`, says = block?.says && <small className="what">{block.says}</small>;
  if (from) return <><div className={kind}>{label}{from.map(f => <button key={f.join('.')} className="chip" title={`From ${pinName(f[1])}`} onClick={() => api.select({ is: 'nodes', path, trail, ids: [f[0]] })}>{own(g.nodes, f[0]) ? nodeName(project, g.nodes[f[0]]!, f[0]) : '?'}</button>)}<Now path={path} trail={trail} node={id} pin={pin} side="in" /></div>{says}</>;
  // A list of a Shader starts empty and is filled by a wire: a box for one number would say otherwise.
  const shaderList = !!pin.many && (node.use === SHADER || node.use === SHADER_MATERIAL), editable = !(shaderList || ['picture', 'list', 'transform', 'event'].includes(pin.kind) || isRefKind(pin.kind)), list = pin.kind === 'event' ? [] : fitting(api, path, id, pin.name), part = partOf(project, path), edge = part && Object.keys(g.nodes).sort().find(n => g.nodes[n]!.use === 'in');
  const bind = (v: string, at: Element) => {
    if (v === 'wire') { api.wire({ path, side: 'in', node: id, pin: pin.name, ...middle(at) }); return; }
    if (v === 'pin') {
      // The part gets a pin of the same name; what is given to it outside arrives here.
      const [as, partId] = splitUse(path) as ['block' | 'puck', Id], to = freePin(part!.inputs, name);
      if (api.send([{ do: 'setPins', as, id: partId, inputs: [...part!.inputs, { name: to, kind: pin.kind }] }, { do: 'connect', graph: path, from: [edge!, to], to: [id, pin.name] }])) api.say(pinText(api.project, path, 'input', to));
      return;
    }
    if (v === '') { put(null); return; }
    const state = v.includes('/') && stateOf(project, path, v); if (state) { put({ states: [state] }); return; }
    if (v !== '+') { put({ channel: v }); return; }
    const c = newChannel(project, { kind: pin.kind as ValueKind, start: set && 'value' in set ? set.value : pin.value ?? defaultFor(pin.kind), ...limitsOf(pin) });
    // Together: one step to undo, and never a channel that nothing uses.
    if (api.send([{ do: 'setChannel', id: c.id, channel: c.channel }, { do: 'setInput', graph: path, id, name: pin.name, input: { channel: c.id } }])) api.select({ is: 'channel', id: c.id });
  };
  const options: [string, string][] = [['', editable ? 'value' : 'not wired'], ['wire', 'a wire…'], ...(edge !== undefined ? [['pin', `a new input of ${part!.name}`] as [string, string]] : []), ...(shaderList || ['picture', 'transform', 'event'].includes(pin.kind) || isRefKind(pin.kind) ? [] : [['+', NEW] as [string, string]]), ...list.map((c): [string, string] => [c, project.channels[c]!.name]), ...(pin.kind === 'switch' ? stateOptions(project, path).map(([k, n]): [string, string] => [k, `while ${n}`]) : [])];
  if (set && 'states' in set) return <><div className={`${kind} while`}>{label}<States project={project} path={path} refs={set.states} label={name} onChange={r => put(r && { states: r })} /><Now path={path} trail={trail} node={id} pin={pin} side="in" /></div>{says}</>;
  return <><div className={`${kind} ${pin.lines && !follows ? 'tall' : ''}`}>{label}
    {follows ? <Now path={path} trail={trail} node={id} pin={pin} side="in" /> : editable ? <ValueField kind={pin.kind} label={name} value={set && 'value' in set ? set.value : pin.value ?? null} {...limits(pin)} live files={kindsOf(node.use, pin.name)} onChange={(value, merge) => put({ value }, merge)} /> : <span className="mute">not wired</span>}
    {(follows || !api.readOnly) && <span className={`bind ${follows ? 'on' : ''}`}>{follows ? null : <svg viewBox="0 0 14 14" aria-hidden><path d="M5.5 8.5l3-3M6.5 4l1.6-1.6a2.5 2.5 0 0 1 3.5 3.5L10 7.5M7.5 10l-1.6 1.6a2.5 2.5 0 0 1-3.5-3.5L4 6.5" /></svg>}
      <select value={follows} aria-label={`${name}: a value or a channel`} title={follows ? `${name} follows this channel` : `Bind ${name}: a wire, a channel`} onChange={e => bind(e.currentTarget.value, e.currentTarget)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></span>}</div>{says}</>;
}
const limitsOf = (p: PinSpec): Partial<Channel> => (p.kind === 'number' ? { min: p.min ?? 0, max: p.max ?? Math.max(1, typeof p.value === 'number' ? p.value * 2 : 1), ...(p.unit && { unit: p.unit }) } : { min: undefined, max: undefined, ...(p.choices && { choices: p.choices }) } as Partial<Channel>);
/** The patch of a PdSound is made in Pure Data: here it comes in from a file, and goes out as a text. */
function PatchFile({ path, id, node }: { path: string; id: Id; node: GraphNode }) {
  const api = useApi(), pick = useRef<HTMLInputElement>(null), code = patchOf(node.set?.Patch), OWN = 'My own', ready = READY_SOUNDS.some(r => r === code);
  /** The title follows the sound, until the author gives another one. */
  const choose = (to: string) => { if (to !== OWN) api.send([{ do: 'setSetting', graph: path, id, name: 'Patch', value: to }, ...(!node.name || READY_SOUNDS.some(r => r === node.name) ? [{ do: 'renameNode', graph: path, id, name: to } as Edit] : [])]); };
  const take = async (f: File | undefined) => { if (!f) return; const text = (await f.text()).replace(/\r\n?/g, '\n'), { wrong } = readPatch(text); if (wrong) { api.say(`"${f.name}" cannot be used: ${wrong}.`); return; } api.send([{ do: 'setSetting', graph: path, id, name: 'Patch', value: text }, ...(node.name && !READY_SOUNDS.some(r => r === node.name) ? [] : [{ do: 'renameNode', graph: path, id, name: f.name.replace(/\.pd$/i, '') } as Edit])]); };
  return <><Row label="Sound" title="A ready sound, or a patch of your own"><Pick label="Sound" value={ready ? code : OWN} options={[...READY_SOUNDS.map((r): [string, string] => [r, r]), ...(ready ? [] : [[OWN, OWN] as [string, string]])]} onPick={choose} /></Row>
    <p className="buttons"><Bt onClick={() => pick.current?.click()}>Take a .pd file</Bt>{code && <Bt onClick={async () => { api.say(await toClipboard(patchText(code)) ? 'Copied. Paste it into an empty text file that ends with .pd, and open that in Pure Data.' : 'It could not be copied.'); }}>Copy the patch</Bt>}
    <input ref={pick} type="file" accept=".pd" hidden aria-label="A patch of Pure Data" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void take(f); }} /></p></>;
}
function Setting({ project, path, id, node, pin }: { project: Project; path: string; id: Id; node: GraphNode; pin: PinSpec }) {
  const api = useApi(), content = useContext(ContentContext), v = node.set?.[pin.name] ?? pin.value ?? null, /* The title follows the file, until the author gives another one. */ mine = pin.name === 'File' && !!node.name && node.name === fileTitle(node.use, v),
    put = (value: Value, merge?: string) => (node.use === TABLE_FILE && pin.name === 'File' && content && typeof value === 'string') ? void takeTable(api, async f => (await content.list()).items.find(i => i.file === f)?.table?.columns ?? [], path, id, node, value) : api.send([{ do: 'setSetting', graph: path, id, name: pin.name, value }, ...(mine ? [{ do: 'renameNode', graph: path, id, name: '' } as Edit] : [])], merge), text = typeof v === 'string' ? v : '';
  // Five settings name something of the project: they are chosen, not typed.
  const side = useContext(OutputsContext), outputs = outputKind(node.use), channel = pin.name === 'Channel';
  const paged = pin.name === 'On Page', EVERY = 'every page', pages = paged ? [...new Set(Object.values(graphAt(project, path)!.nodes).flatMap(n => (n.machine ? Object.values(n.machine.states).map(s => s.name) : [])))] : [];
  /** The table, all, or one screen: whose glass is heard. */
  const glass = pin.name === 'Where' && pin.value === ON_TABLE ? [ON_TABLE, ...outputOrder(project.room.outputs).filter(o => project.room.outputs[o]!.kind === 'screen'), ON_ALL].map((o): [string, string] => [o, own(project.room.outputs, o)?.name ?? o]) : null;
  /** The areas of the room, for the nodes that hear the sensor. A name that is there no longer stays, with a question mark. */
  const areas = pin.name === 'Where' && HEARS_SENSOR.has(node.use) ? [['', node.use === 'artlux/hands@1' ? 'The first wall' : 'The first floor'] as [string, string], ...Object.keys(project.room.areas ?? {}).sort().map((a): [string, string] => [project.room.areas![a]!.name, project.room.areas![a]!.name])] : null;
  const device = deviceOf(node.use, pin.name), devices = useContext(DevicesContext), feeds = useContext(FeedsContext), from = pin.name !== 'Source' ? null : node.use === NDI ? 'ndi' : node.use === SPOUT ? 'spout' : null;
  const options: [string, string][] | null = glass ?? areas ?? (pin.name === 'Object' && node.use === TABLE_OBJECT ? objectOptions(project) : pin.name === 'Device' && deviceNeed(node.use) ? deviceOptions(project, node.use) : pin.name === 'Output' && outputs ? [...(outputs === 'table' ? [] : [['+', `+ new ${outputs}…`] as [string, string]]), ...Object.keys(project.room.outputs).sort().filter(o => fitsOutput(node.use, project.room.outputs[o])).map((o): [string, string] => [o, project.room.outputs[o]!.name])]
    : channel ? [['+', NEW], ...byName(project).filter(c => node.use === CHANNEL_NODE || project.channels[c]!.kind === 'number').map((c): [string, string] => [c, project.channels[c]!.name])] : pin.name === 'Otherwise' && node.use === 'artlux/puck-page@1' ? otherPages(graphAt(project, path)) : pages.length ? [['', EVERY], ...pages.map((s): [string, string] => [s, s])] : null);
  const choose = (to: string) => {
    if (pin.name === 'Object' && node.use === TABLE_OBJECT) return chooseObject(api, project, path, id, to);
    if (pin.name === 'Device' && deviceNeed(node.use)) return chooseDevice(api, project, path, id, node, to);
    if (channel && to === '+') { const c = newChannel(project); if (api.send([{ do: 'setChannel', id: c.id, channel: c.channel }, { do: 'setSetting', graph: path, id, name: pin.name, value: c.id }])) api.select({ is: 'channel', id: c.id }); return; }
    if (outputs && outputs !== 'table' && pin.name === 'Output' && to === '+') { const n = newOutput(project, outputs === 'sender' ? SENDERS[node.use]! : outputs, api.pins, api.lib, side?.places); api.send([n.edits[0], { do: 'setSetting', graph: path, id, name: pin.name, value: n.id }, ...(!node.name || node.name === own(project.room.outputs, text)?.name ? [{ do: 'renameNode', graph: path, id, name: n.output.name } as Edit] : [])]); return; }
    // A screen is called as its output, until the author gives it a name of its own.
    const o = outputs && pin.name === 'Output' ? own(project.room.outputs, to) : undefined, follows = !node.name || node.name === own(project.room.outputs, text)?.name;
    api.send([{ do: 'setSetting', graph: path, id, name: pin.name, value: to }, ...(o && follows ? [{ do: 'renameNode', graph: path, id, name: o.name } as Edit] : [])]);
  };
  return <div className={`row ${pin.lines ? 'tall' : ''}`}><span className="k" title={tipOf(pin)}>{pinName(pin.name)}</span>{options ? <Pick label={pin.name} value={text} pale={options[0]?.[0] === '' && !text} options={[...(options.some(o => o[0] === text) ? [] : [[text, text ? `${text} ?` : 'choose…'] as [string, string]]), ...options]} onPick={choose} /> : paged ? <Txt label={pin.name} value={text} empty={EVERY} onDone={put} /> : from && feeds ? <SenderField from={from} value={text} label={pinName(pin.name)} put={put} /> : device && devices ? <DeviceField kind={device} value={text} label={pinName(pin.name)} put={put} /> : node.use === KEY_IN && pin.name === 'Key' ? <KeyField label={pin.name} value={text} source={String(node.set?.Source ?? 'Keyboard')} onDone={put} /> : isFontPin(node.use, pin.name) ? <FontField node={node} value={text} label={pinName(pin.name)} put={put} /> : <ValueField kind={pin.kind} label={pinName(pin.name)} value={v} {...limits(pin)} files={kindsOf(node.use, pin.name)} onChange={put} />}</div>;
}
/** The edge of a part: what it receives, what it gives. */
function Pins({ project, path, side }: { project: Project; path: string; side: 'in' | 'out' }) {
  const api = useApi(), look = useContext(Look), [as, id] = splitUse(path) as ['block' | 'puck', Id], part = partOf(project, path)!, key = side === 'in' ? 'inputs' : 'outputs', pins = part[key], [open, setOpen] = useState<string | null>(null), [chosen, setChosen] = useState<readonly string[] | null>(null);
  const set = (next: typeof pins, merge?: string) => api.send([{ do: 'setPins', as, id, [key]: next }], merge), word = side === 'in' ? 'Input' : 'Output', groups = [...new Set(pins.flatMap(p => p.group ?? []))], some = chosen?.filter(n => pins.some(p => p.name === n)) ?? [];
  const put = (group: string | null) => { if (set(inGroup(pins, p => some.includes(p.name), group))) setChosen(null); };
  const one = (p: (typeof pins)[number], i: number) => <div key={i} className={`one-pin ${open === p.name ? 'open' : ''} ${p.group !== undefined ? 'in-g' : ''}`}><div className="row pin">{chosen && <input type="checkbox" aria-label={`Choose ${p.name}`} checked={chosen.includes(p.name)} onChange={e => setChosen(e.currentTarget.checked ? [...chosen, p.name] : chosen.filter(n => n !== p.name))} />}<button className="k" aria-expanded={open === p.name} aria-label={`More about ${p.name}`} title={p.about ?? 'Its sentence, its first value, its limits'} onClick={() => setOpen(open === p.name ? null : p.name)}>{open === p.name ? '▾' : '▸'}</button><Txt label="Name of the pin" value={p.name} onDone={to => { if (to && api.send([{ do: 'renamePin', as, id, side, from: p.name, to }]) && open === p.name) setOpen(to); }} />
    {p.name === 'finished' ? <span className="mute">ends the block</span> : <Pick label={`Kind of ${p.name}`} value={p.kind} options={KINDS.map(k => [k, k])} onPick={k => set(pins.map((x, j) => (j === i ? ofKind(x, k as PinKind) : x)))} />}
    <Cross title="Remove, with its wires" onClick={() => set(pins.filter((_, j) => j !== i))} /></div>{open === p.name && <PinFields pin={p} input={side === 'in'} put={(next, merge) => set(pins.map((x, j) => (j === i ? next : x)), merge)} />}</div>;
  // As on the node: a group stands where its first pin does. The order of the pins themselves is that of the wires, and stays.
  return <><h4>{side === 'in' ? 'Inputs of' : 'Outputs of'} {part.name}</h4>{pins.map((p, i) => (p.group === undefined ? one(p, i) : pins.findIndex(x => x.group === p.group) !== i ? null : <section key={`g ${p.group}`} className="pin-group"><div className="row pin"><span className="k">Group</span><Txt label="Name of the group" value={p.group} onDone={to => { const name = to.slice(0, MAX_GROUP_NAME); if (!name) return; if (groups.includes(name)) return api.say(`There is a ${name} already`); set(inGroup(pins, x => x.group === p.group, name)); }} />{!look && <Act title="Its pins stay, one by one" onClick={() => set(inGroup(pins, x => x.group === p.group, null))}>Take apart</Act>}</div>{pins.map((x, j) => (x.group === p.group ? one(x, j) : null))}</section>))}
    <p className="buttons"><Act onClick={() => { let n = 1; while (pins.some(p => p.name === `${word} ${n}`)) n++; set([...pins, { name: `${word} ${n}`, kind: 'number' }]); }}>+ {word}</Act>
      {pins.length > 1 && !chosen && <Act title="Several pins become one line on the node, and one cable" onClick={() => setChosen([])}>Group pins</Act>}
      {chosen && <><Act off={!some.length} onClick={() => put(freeGroup(pins, 'Group'))}>New group</Act>{groups.map(g => <Act key={g} off={!some.length} onClick={() => put(g)}>Into {g}</Act>)}{pins.some(p => p.group !== undefined && some.includes(p.name)) && <Act onClick={() => put(null)}>Out of its group</Act>}<Act onClick={() => setChosen(null)}>Stop</Act></>}</p></>;
}

// ── a state ─────────────────────────────────────────────────────────
function OneState({ project, at, trail, id, signs }: { project: Project; at: MachinePath; trail: Id[]; id: Id; signs: Signs }) {
  const api = useApi(), g = graphAt(project, at.graph)!, m = machineAt(project, at)!, s = m.states[id]!, run = useRun(trail), look = useContext(Look), leaves = m.arrows.filter(a => a.from === id);
  const change = (c: Extract<Edit, { do: 'changeState' }>['change'], merge?: string, before: Edit[] = []) => api.send([...before, { do: 'changeState', machine: at, id, change: c }], merge);
  const blocks = Object.keys(g.nodes).sort().filter(n => g.nodes[n]!.use.startsWith('block:')), inside = { at: 'graph' as const, trail, machine: { node: at.node, inside: [...at.inside ?? [], id] } };
  const go = () => { const r = run(); if (r === undefined) api.say('This logic does not run now'); else api.hand({ kind: 'go', machine: machineKey(r, at), state: id }); };
  return <>
    <label className="title">State<Txt label="Name" value={s.name} onDone={name => name && change({ name })} /></label>
    <Problems sign={signs.of(stateKey(at.graph, at.node, id))} />
    <p className="buttons"><Bt onClick={go}>▶ Go to this state now</Bt></p>
    {(blocks.length > 0 || s.play !== undefined) && <Row label="Plays"><Pick label="Plays" value={s.play ?? ''} options={[['', 'nothing'], ...blocks.map((b): [string, string] => [b, nodeName(project, g.nodes[b]!, b)])]} onPick={v => change({ play: v || null })} />{s.play !== undefined && own(g.nodes, s.play) && <Bt title="The block it plays: its texts, its film, its colours" onClick={() => api.show(at.graph, s.play!)}>Show</Bt>}</Row>}
    <div className="opts"><Bt off={look} on={m.first === id} onClick={() => api.send([{ do: 'setFirst', machine: at, id }])}>First state</Bt><Bt off={look} on={!!s.end} title="Reaching it finishes this Automata, or the states it stands in" onClick={() => change({ end: s.end ? null : true })}>End</Bt></div>
    <h4>On entering</h4><Sets project={project} sets={s.sets ?? []} onChange={(sets, merge, before) => change({ sets: sets.length ? sets : null }, merge, before)} />
    <h4>Leaves</h4>{leaves.map(a => { const same = rivals(m, a), i = same.indexOf(a); return <div key={a.id} className="row"><button className="chip wide" onClick={() => api.select({ is: 'arrow', at, trail, id: a.id })}>{i >= 0 && <i title={lookedAt(i + 1)}>{i + 1} </i>}{whenText(project, a)} → {own(m.states, a.to)?.name ?? '?'}</button>{i > 0 && <Cross title="Look at it earlier" onClick={() => api.send([{ do: 'moveArrow', machine: at, id: a.id, before: same[i - 1]!.id }])}>↑</Cross>}</div>; })}
    {!leaves.length && <p className="mute">Drag from the dot on its right to another state.</p>}
    <h4>Inside</h4><p className="buttons">{s.inside ? <><Bt onClick={() => api.go(inside)}>Enter</Bt><Bt onClick={() => api.beside(inside)}>Open beside</Bt><Act onClick={() => change({ inside: null })}>Remove them</Act></>
      : <Act onClick={() => change({ inside: { first: 's1', states: { s1: { name: 'State 1', at: [0, 0] }, end: { name: 'End', at: [208, 0], end: true } }, arrows: [newArrow({ id: 'a1', from: 's1', to: 'end', when: { after: 2000 } })] } })}>Give it its own states</Act>}</p>
    <p className="buttons"><Act onClick={() => { if (api.send([{ do: 'removeState', machine: at, id }])) api.select(null); }}>Remove</Act></p>
  </>;
}
function Sets({ project, sets, onChange }: { project: Project; sets: ChannelSet[]; onChange: (s: ChannelSet[], merge?: string, before?: Edit[]) => void }) {
  const put = (i: number, s: ChannelSet | null, merge?: string, before?: Edit[]) => onChange(s ? sets.map((x, j) => (j === i ? s : x)) : sets.filter((_, j) => j !== i), merge, before), names = channelNames(project);
  return <>{sets.map((s, i) => { const c = own(project.channels, s.channel); return <div key={i} className="line"><Pick label="Channel" value={s.channel} options={names} onPick={id => chosen(project, id, (p, c, before) => put(i, { channel: c, to: p.channels[c]!.start }, undefined, before))} />
    {c?.kind === 'number' && <Pick label="How" value={'add' in s ? '+' : '='} options={[['=', '='], ['+', '+']]} onPick={v => put(i, v === '+' ? { channel: s.channel, add: 1 } : { channel: s.channel, to: c.start })} />}
    {'add' in s ? <Num label="Adds" value={s.add} onChange={(add, g) => put(i, { channel: s.channel, add }, g)} /> : c && <ValueField kind={c.kind} label={c.name} value={s.to} {...limits(c)} onChange={(to, g) => put(i, { channel: s.channel, to }, g)} />}
    <Cross title="Remove" onClick={() => put(i, null)} /></div>; })}
    <p className="buttons"><Act onClick={() => chosen(project, names[1]?.[0] ?? '+', (p, c, before) => onChange([...sets, { channel: c, to: p.channels[c]!.start }], undefined, before))}>+ Set a channel</Act></p></>;
}

// ── an arrow ────────────────────────────────────────────────────────
function OneArrow({ project, at, trail, arrow: a, signs }: { project: Project; at: MachinePath; trail: Id[]; arrow: Arrow; signs: Signs }) {
  const api = useApi(), m = machineAt(project, at)!, w = a.when, name = (id: Id) => own(m.states, id)?.name ?? '?', from = own(m.states, a.from), same = rivals(m, a), order = same.indexOf(a), look = useContext(Look);
  const change = (c: Extract<Edit, { do: 'changeArrow' }>['change'], merge?: string, before: Edit[] = []) => api.send([...before, { do: 'changeArrow', machine: at, id: a.id, change: c }], merge), wires = sources(graphAt(project, at.graph)!);
  const line = (p: Project, id: Id) => newLine(p, id, channelValue(p, api.painter.now?.visit, id)), some = (f: (l: CondLine, before: Edit[]) => void) => chosen(project, byName(project)[0] ?? '+', (p, c, before) => f(line(p, c), before));
  const kinds: [string, string, boolean, () => void][] = [
    ['word', 'an event', true, () => change({ when: { word: 'go' } })], ['after', 'a time', true, () => change({ when: { after: 3000 } })],
    ['block', 'block finished', from?.play !== undefined || 'block' in w, () => change({ when: { block: 'finished' } })], ['states', 'states finished', !!from?.inside || 'states' in w, () => change({ when: { states: 'finished' } })],
    ['value', 'a value', true, () => (a.if ? change({ when: { value: a.if }, if: null }) : some((l, before) => change({ when: { value: { all: [l] } }, if: null }, undefined, before)))]];
  return <>
    <h3>{name(a.from)} → {name(a.to)}</h3><Problems sign={signs.of(arrowKey(at.graph, at.node, a.id))} />
    <h4>Taken on</h4><div className="opts">{kinds.filter(k => k[2]).map(([k, t, , go]) => <Bt off={look} key={k} on={k in w} onClick={() => { if (!(k in w)) go(); }}>{t}</Bt>)}</div>
    {'word' in w && <><Row label="Event"><Txt label="Word" value={w.word} onDone={word => word && change({ when: { word } })} /></Row><p className="mute" title="It is heard by the state that is active when it arrives.">{wires.has(pinKey(at.node, w.word)) ? 'It comes by the wire on that input.' : 'It is an input of the Automata: wire a button there.'}</p></>}
    {'after' in w && <Row label="After"><Num label="Seconds" value={w.after} min={1} unit="ms" onChange={(after, g) => change({ when: { after: Math.max(1, Math.round(after)) } }, g)} /></Row>}
    {'value' in w && <><h4>When it becomes true</h4><Lines project={project} cond={w.value} line={line} onChange={(value, g, before) => (value ? change({ when: { ...w, value } }, g, before) : some((l, more) => change({ when: { ...w, value: { all: [l] } } }, g, more)))} /><Tick on={!!w.already} onPut={on => change({ when: { value: w.value, ...(on && { already: true as const }) } })}>also if already true</Tick></>}
    {!('value' in w) && <><h4>Only if</h4><Lines project={project} cond={a.if} line={line} onChange={(c, g, before) => change({ if: c }, g, before)} /></>}
    <h4>Goes to</h4><Row label="State"><Pick label="Goes to" value={a.to} options={Object.keys(m.states).sort().map(s => [s, name(s)])} onPick={to => change({ to })} /></Row>
    <Row label="Fade" title="How long the old state passes into the new one. 0 is a cut"><Num label="Fade" value={a.fade ?? 0} min={0} unit="ms" onChange={(v, g) => change({ fade: Math.min(60000, Math.round(v)) }, g)} />{!a.fade && <span className="mute">a cut</span>}</Row>
    {order >= 0 && <Row label="Order" title={lookedAt(order + 1)}><span>{order + 1} of {same.length}</span>{order > 0 && <Cross title="Look at it earlier" onClick={() => api.send([{ do: 'moveArrow', machine: at, id: a.id, before: same[order - 1]!.id }])}>↑</Cross>}{order < same.length - 1 && <Cross title="Look at it later" onClick={() => api.send([{ do: 'moveArrow', machine: at, id: same[order + 1]!.id, before: a.id }])}>↓</Cross>}</Row>}
    <p className="buttons"><Act onClick={() => { if (api.send([{ do: 'removeArrow', machine: at, id: a.id }])) api.select({ is: 'state', at, trail, id: a.from }); }}>Remove the arrow</Act></p>
  </>;
}
function Lines({ project, cond, line, onChange }: { project: Project; cond: Cond | undefined; line: (p: Project, id: Id) => CondLine; onChange: (c: Cond | null, merge?: string, before?: Edit[]) => void }) {
  const lines = cond ? linesOf(cond) : [], any = !!cond && 'any' in cond, names = channelNames(project);
  const put = (next: CondLine[], merge?: string, or = any, before?: Edit[]) => onChange(next.length ? (or ? { any: next } : { all: next }) : null, merge, before);
  return <>{lines.map((l, i) => {
    const c = own(project.channels, l.channel), set = (x: Partial<CondLine>, merge?: string) => put(lines.map((y, j) => (j === i ? { ...y, ...x } : y)), merge), number = c?.kind === 'number';
    return <div key={i} className="line">{i > 0 && <Pick label="And, or" value={any ? 'or' : 'and'} options={[['and', 'and'], ['or', 'or']]} onPick={v => put(lines, undefined, v === 'or')} />}
      {c?.of === 'puck' && <Pick label="Whose" value={l.who ?? 'this'} options={[['this', 'this puck'], ['other', 'other puck'], ['any', 'any puck'], ['every', 'every puck']]} onPick={who => set({ who: who as NonNullable<CondLine['who']> })} />}
      <Pick label="Channel" value={l.channel} options={names} onPick={id => chosen(project, id, (p, c, before) => put(lines.map((y, j) => (j === i ? line(p, c) : y)), undefined, any, before))} />
      <Pick label="Compares" value={l.op} options={[...(number ? [['above', '>'], ['below', '<']] as [string, string][] : []), ['is', '='], ['not', '≠']]} onPick={op => set({ op: op as CondLine['op'] })} />
      {c && <ValueField kind={c.kind} label={c.name} value={l.value} {...limits(c)} onChange={(value, g) => set({ value }, g)} />}
      <Cross title="Remove" onClick={() => put(lines.filter((_, j) => j !== i))} /></div>;
  })}<p className="buttons"><Act onClick={() => chosen(project, names[1]?.[0] ?? '+', (p, c, before) => put([...lines, line(p, c)], undefined, any, before))}>+ Condition</Act></p></>;
}

// ── a channel ───────────────────────────────────────────────────────
function OneChannel({ project, id, signs }: { project: Project; id: Id; signs: Signs }) {
  const api = useApi(), c = project.channels[id]!, uses = channelUses(project, id);
  const set = (x: { [K in keyof Channel]?: Channel[K] | undefined }, merge?: string) => { const next = { ...c, ...x }; for (const k of Object.keys(next) as (keyof Channel)[]) if (next[k] === undefined) delete next[k]; return api.send([{ do: 'setChannel', id, channel: next as Channel }], merge); };
  const bound = (k: 'min' | 'max') => <Txt label={k === 'min' ? 'Lowest' : 'Highest'} value={c[k] === undefined ? '' : String(c[k])} onDone={v => { const n = parseNumber(v, false); if (v !== '' && n === null) api.say(`"${v}" is no number`); else set({ [k]: n ?? undefined }); }} />;
  return <>
    <label className="title">Channel<Txt label="Name" value={c.name} onDone={name => name && set({ name })} /></label><p className="mute">A / in the name makes a folder.</p>
    <Problems sign={signs.of(`c ${id}`)} />
    <Row label="Kind"><Pick label="Kind" value={c.kind} options={KINDS.filter(k => k !== 'event' && !isRefKind(k)).map(k => [k, k])} onPick={k => { const kind = k as ValueKind; set({ kind, start: kind === 'choice' ? c.choices?.[0] ?? 'one' : defaultFor(kind), min: undefined, max: undefined, unit: undefined, choices: kind === 'choice' ? c.choices ?? ['one', 'two'] : undefined }); }} /></Row>
    {c.kind === 'choice' && <Row label="Choices" title="Separated by commas"><Txt label="Choices" value={(c.choices ?? []).join(', ')} onDone={v => { const choices = v.split(',').map(x => x.trim()).filter(Boolean); if (choices.length) set({ choices, start: choices.includes(String(c.start)) ? c.start : choices[0]! }); }} /></Row>}
    <Row label="First value" title="Back to it at each new visit"><ValueField kind={c.kind} label="First value" value={c.start} {...limits(c)} onChange={(start, g) => set({ start }, g)} /></Row>
    {c.kind === 'number' && <><Row label="Limits"><span className="two">{bound('min')}{bound('max')}</span></Row><Row label="Unit"><Txt label="Unit" value={c.unit ?? ''} onDone={v => set({ unit: v || undefined })} /></Row></>}
    <Row label="Belongs to"><Pick label="Belongs to" value={c.of} options={[['table', hasTable(project) ? 'the table' : 'the piece'], ['puck', 'each puck']]} onPick={v => set({ of: v as Channel['of'], ...(v === 'puck' && { keep: undefined }) })} /></Row>
    <Row label="Changed by"><Pick label="Changed by" value={c.write} options={[['all', 'everybody'], ['logic', 'only the logic']]} onPick={v => set({ write: v as Channel['write'] })} /></Row>
    {c.of === 'table' && <Tick on={!!c.keep} onPut={on => set({ keep: on ? true : undefined })}>keep between visits</Tick>}
    <p className="buttons"><Act off={uses.length > 0} title={uses.length ? `Used by ${uses.length === 1 ? 'one thing' : `${uses.length} things`}` : 'Remove'} onClick={() => { if (api.send([{ do: 'removeChannel', id }])) api.select(null); }}>Remove</Act></p>
  </>;
}
