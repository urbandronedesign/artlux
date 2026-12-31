// One node. It is drawn again only when its own box changed; its live texts are written past React.
import { Fragment, memo, useEffect, useRef, useState } from 'react';
import { IO_BOX, TABLE_OBJECT, TIMELINE } from '@artlux/ix-contracts';
import type { GraphNode, Id, PinSpec, Project, Value } from '@artlux/ix-contracts';
import { gesture, useApi, useStore } from './api.ts';
import type { CanvasApi } from './api.ts';
import { Num, ValueField } from './fields.tsx';
import { clamp, nameSize, NOTE_LEAST, NOTE_MOST, noteText } from './geometry.ts';
import type { NodeBox, Row } from './geometry.ts';
import type { At, On } from './gesture.ts';
import { stateName } from '@artlux/ix-project';
import { inView, useLive, useSight, write, zoomedOut } from './live.ts';
import { lineAt } from './line.ts';
import { MachineView, useRun } from './machine.tsx';
import { MiniLine, openLine } from './timeline.tsx';
import { GroupLine } from './groups.tsx';
import { FamilyMark } from './icons.tsx';
import { same } from './merge.ts';
import { LookView } from './look.tsx';
import { openLook } from './viewers.tsx';
import { MAPPING, mappedBy, openMapping } from './outputs.tsx';
import { isRefKind, NOTE, own, pinName, shapeOf } from './model.ts';
import type { Sign, Signs } from './model.ts';
import { Runs, useFold } from './region.tsx';
import { SignMark } from './sign.tsx';
import { colourText, inputNow, outputNow, textOf } from './values.ts';

/** A node keeps the id of a channel, a device or an object, and shows its name. */
export function namesOn(p: Project, n: GraphNode): string {
  const l: (string | undefined)[] = [], of = (all: Readonly<Record<Id, { name: string }>> | undefined, id: unknown) => { if (typeof id === 'string') l.push(own(all, id)?.name); };
  of(p.channels, n.set?.Channel); of(p.room.devices, n.set?.Device); of(p.room.objects, n.set?.Object);
  for (const i of Object.values(n.in ?? {})) if ('channel' in i) of(p.channels, i.channel);
  return l.join('\n');
}
interface Props { box: NodeBox; path: string; trail: Id[]; sign: Sign | undefined; proposed?: boolean; /** The names it shows of things that stand elsewhere (`namesOn`): it is drawn again when one is called otherwise. */ names?: string; /** Only for an Automata: the names in its drawing come from the whole project. */ project?: Project; signs?: Signs; drag: (e: At, on: On) => void; onMoving?: (node: Id, state: Id, dx: number, dy: number) => void }

/** *now*, then *3 s ago*, for a minute. */
export const ago = (ms: number | undefined): string => (ms === undefined || ms < 0 || ms >= 60000 ? '' : ms < 1000 ? '● now' : `${Math.floor(ms / 1000)} s ago`);
/** Writes a value, with a swatch of itself for a colour: that colour is data, not decoration. */
export function writeValue(e: HTMLElement, v: Value | undefined): void {
  write(e, textOf(v));
  const c = v && typeof v === 'object' && 'r' in v ? colourText(v) : '';
  if ((e.dataset.c ?? '') !== c) { e.dataset.c = c; e.style.setProperty('--c', c || 'transparent'); e.classList.toggle('swatch', c !== ''); }
}
/** Of an IOBox, which is there to be read: the words and the list itself, as much as there is room for, and the rest when one points at it. */
function writeWhole(e: HTMLElement, v: Value | undefined): void {
  if (typeof v !== 'string' && !Array.isArray(v)) { e.removeAttribute('title'); return writeValue(e, v); }
  const text = typeof v === 'string' ? v || '–' : v.length ? `${v.length}: ${v.slice(0, 50).map(textOf).join(', ')}${v.length > 50 ? ', …' : ''}` : 'an empty list';
  if (e.dataset.c) writeValue(e, null);
  write(e, text); if (e.title !== text) e.title = text;
}
export function press(api: CanvasApi, run: number | undefined, node: Id, pin: string): void {
  if (run === undefined) api.say('This part does not play now, so nothing would hear it');
  else api.hand({ kind: 'press', run, node, pin });
}

/** Words on the canvas: no box, no pins. Written in place. */
const NoteView = memo(function NoteView({ box, path, trail, proposed }: Props) {
  const api = useApi(), { node, id } = box, text = noteText(node), root = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null), done = useRef(false);
  const sel = useStore(api.now, n => n.sel?.is === 'nodes' && n.sel.path === path && n.sel.ids.includes(id)), writes = useStore(api.now, n => n.write === id && n.sel?.is === 'nodes' && n.sel.path === path) && !api.readOnly;
  const tall = () => { const e = field.current!; e.style.height = '0'; e.style.height = `${e.scrollHeight}px`; };
  useEffect(() => { if (!writes) return; done.current = false; const e = field.current!; e.focus({ preventScroll: true }); e.setSelectionRange(e.value.length, e.value.length); tall(); }, [writes]);
  const end = (keep: boolean) => {
    if (done.current) return;
    done.current = true;
    const v = field.current!.value.trimEnd();
    api.now.set({ write: null });
    if (keep && v !== text) api.send([{ do: 'setSetting', graph: path, id, name: 'Text', value: v }]);
  };
  const wide = (e: React.PointerEvent) => {
    if (e.button || api.readOnly) return;
    e.stopPropagation();
    const by = root.current!.getBoundingClientRect().width / box.w;
    let held = false;
    gesture(e, { move: (_, dx) => { if (!held) { held = true; api.hold(); } api.send([{ do: 'setSetting', graph: path, id, name: 'Width', value: clamp(Math.round((box.w + dx / by) / 8) * 8, NOTE_LEAST, NOTE_MOST) }]); }, up: () => { if (held) api.release(true); }, cancel: () => { if (held) api.release(false); } });
  };
  return <div ref={root} className={`n note ${sel ? 'sel' : ''} ${proposed ? 'proposed' : ''}`} data-n={id} style={{ left: box.x, top: box.y, width: box.w, minHeight: box.h }}
    onDoubleClick={() => { if (!api.readOnly) { api.select({ is: 'nodes', path, trail, ids: [id] }); api.now.set({ write: id }); } }}>
    {writes ? <textarea ref={field} defaultValue={text} aria-label="Words of the note" spellCheck={false} onInput={tall} onBlur={() => end(true)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') end(false); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) end(true); }} /> : text || <span className="mute">Double-click to write</span>}
    <i className="wide" title="Wider or narrower" onPointerDown={wide} /></div>;
});
export const NodeView = memo(function NodeView(props: Props) { return props.box.node.use === NOTE ? <NoteView {...props} /> : <OneView {...props} />; });
const OneView = memo(function OneView({ box, path, trail, sign, proposed, project, signs, drag, onMoving }: Props) {
  const api = useApi(), root = useRef<HTMLDivElement>(null), run = useRun(trail), { node, id } = box, auto = !!box.machine;
  const sel = useStore(api.now, n => n.sel?.is === 'nodes' && n.sel.path === path && n.sel.ids.includes(id));
  const linked = useStore(api.now, n => (n.channel !== null && (Object.values(node.in ?? {}).some(v => 'channel' in v && v.channel === n.channel) || node.set?.Channel === n.channel))
    || (box.played.length > 0 && n.sel?.is === 'state' && n.sel.at.graph === path && box.played.some(p => n.sel?.is === 'state' && p.state === n.sel.id && p.node === n.sel.at.node && p.inside.join('/') === (n.sel.at.inside ?? []).join('/'))));

  useSight(root);
  useLive(f => {
    if (!inView(root.current)) return;
    const r = run();
    // Zoomed out, the values are hidden: they are written when the zoom is back (camera.ts).
    if (!zoomedOut(root.current)) root.current?.querySelectorAll<HTMLElement>('[data-v]').forEach(e => {
      const row = box.rows[Number(e.dataset.v)];
      if (!row) return;
      if (row.pin.kind === 'event') write(e, row.side === 'out' && f ? ago(((t?: number) => (t === undefined ? undefined : f.visit.now - t))(api.painter.fired.get(`${r}/${id}.${row.pin.name}`))) : '');
      else (node.use === IO_BOX ? writeWhole : writeValue)(e, row.side === 'out' ? outputNow(f, r, id, row.pin.name) : inputNow(api.project, f, path, r, id, row.pin));
    });
    if (node.use === 'artlux/switch@1') {
      const which = inputNow(api.project, f, path, r, id, { name: 'Which', kind: 'number', value: 0 }), to = typeof which === 'number' && which >= 0.5 ? 'Right' : 'Left';
      root.current?.querySelectorAll<HTMLElement>('.r.o').forEach(e => e.classList.toggle('now', e.dataset.pin === to));
    }
  });
  useLive(f => {
    if (!box.played.length) return;
    const r = run();
    root.current?.classList.toggle('act', r !== undefined && Object.values(f?.visit.runs ?? {}).some(x => x.parent === r && x.node === id && x.by !== undefined));
  }, 'fast');

  const send = (pin: PinSpec, value: Value, merge?: string) => api.send([{ do: 'setInput', graph: path, id, name: pin.name, input: { value } }], merge);
  const cell = (row: Row, i: number) => {
    const { pin, side } = row, shape = shapeOf(pin.kind), name = pinName(pin.name), limits = { ...(pin.min !== undefined && { min: pin.min }), ...(pin.max !== undefined && { max: pin.max }), ...(pin.unit !== undefined && { unit: pin.unit }) };
    const inside = pin.group !== undefined && !!box.groups?.some(g => g.side === side && g.name === pin.group) ? ' in-g' : '', data = { 'data-side': side, 'data-node': id, 'data-pin': pin.name, 'data-i': i }, live = isRefKind(pin.kind) ? <span className="v" /> : <span className="v" data-v={i} />;
    const dot = <span className={`s ${side === 'new' ? 'new' : shape} ${pin.many ? 'many' : ''} ${row.wired ? 'on' : ''}`} data-s={i} />;
    if (side === 'new') { const into = node.use === 'out'; return <div key={i} className={`r ${into ? 'i' : 'o'} new`} {...data} title={into ? 'Drop a wire here: a new output of this patch' : 'Drop a wire here: a new input of this patch'}>{dot}</div>; }
    if (side === 'set' && pin.name === 'Tracks' && node.use === TIMELINE) { const l = lineAt(api.project, path, id, api.pins); return <div key={i} className="r set line-row" {...data}>{l?.wrong ? <span className="mute">cannot be read</span> : l && <MiniLine line={l} path={path} trail={trail} node={id} />}</div>; }
    if (side === 'set') {
      const v = node.set?.[pin.name] ?? pin.value ?? null, channel = pin.name === 'Channel' ? own(api.project.channels, String(v)) : undefined, device = pin.name === 'Device' ? own(api.project.room.devices, String(v))?.name ?? 'none' : pin.name === 'Object' && node.use === TABLE_OBJECT ? own(api.project.room.objects, String(v))?.name ?? 'none' : undefined;
      // An IOBox is there to be changed where it stands: a field for each kind, and no name.
      if (node.use === IO_BOX) return <div key={i} className="r set io" {...data}><ValueField kind={pin.kind} {...limits} label={name} value={v} onChange={(x, merge) => api.send([{ do: 'setSetting', graph: path, id, name: pin.name, value: x }], merge)} /></div>;
      return <div key={i} className="r set" {...data}><span className="k" title={pin.about ? `${name}\n${pin.about}` : name}>{name}</span>{pin.kind === 'number' ? <Num {...limits} label={name} value={typeof v === 'number' ? v : 0} onChange={(x, merge) => api.send([{ do: 'setSetting', graph: path, id, name: pin.name, value: x }], merge)} />
        : channel ? <em title={channel.name}>{channel.name}</em> : <span className="v">{device ?? textOf(v)}</span>}</div>;
    }
    if (side === 'in') {
      const set = own(node.in, pin.name), follows = !row.wired && set && 'channel' in set ? own(api.project.channels, set.channel) : undefined, /* Null: nothing is written there, and that is not 0. */ constant = !row.wired && !follows && pin.kind === 'number' && (pin.value !== null && node.use !== IO_BOX || set !== undefined);
      return <div key={i} className={`r i${inside}`} {...data}>{dot}<span className="k" title={pin.about ? `${name}\n${pin.about}` : name}>{name}</span>
        {follows ? <em title={`Channel: ${follows.name}`} onPointerEnter={() => api.now.set({ channel: 'channel' in set! ? set.channel : null })} onPointerLeave={() => api.now.set({ channel: null })}>{live}</em>
          : constant ? <Num {...limits} label={name} value={set && 'value' in set && typeof set.value === 'number' ? set.value : typeof pin.value === 'number' ? pin.value : 0} onChange={(x, merge) => send(pin, x, merge)} /> : /* What the hand writes counts, and it stands below. */ node.use === IO_BOX && !row.wired && set === undefined ? null : live}</div>;
    }
    const canPress = pin.kind === 'event' && (node.use === 'artlux/button@1' || box.family === 'puck'), pick = node.use === 'artlux/switch@1';
    const choose = () => {
      const w = own(node.in, 'Which'), value = pin.name === 'Right' ? 1 : 0;
      if (w && 'channel' in w) api.hand({ kind: 'set', channel: w.channel, value, ...(w.puck !== undefined && { puck: w.puck }) });
      else if (box.rows.some(r => r.pin.name === 'Which' && r.wired)) api.say('Which is wired: what arrives there chooses');
      else send({ name: 'Which', kind: 'number' }, value);
    };
    return <div key={i} className={`r o ${pick ? 'pick' : ''}${inside}`} {...data} onClick={pick ? choose : undefined}>{canPress ? <button className="go" title="Press it, as a visitor would" onClick={() => press(api, run(), id, pin.name)}>▶ press</button> : live}<span className="k" title={pin.about ? `${name}\n${pin.about}` : name}>{name}</span>{dot}</div>;
  };

  /** With the line of its group before the first pin of it. A closed one is only that line. */
  const row = (r: Row, i: number) => {
    const g = r.pin.group === undefined || r.side === 'set' ? undefined : box.groups?.find(g => g.side === r.side && g.name === r.pin.group), before = box.rows[i - 1], first = g && !(before && before.side === r.side && before.pin.group === g.name);
    return <Fragment key={i}>{first && <GroupLine path={path} node={id} g={g} />}{!r.closed && cell(r, i)}</Fragment>;
  };

  // The dots open its other pins until one clicks elsewhere.
  const [more, setMore] = useState(false);
  useEffect(() => { if (!more) return; const f = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setMore(false); }; addEventListener('pointerdown', f, true); return () => removeEventListener('pointerdown', f, true); }, [more]);
  const maps = mappedBy(api.project, api.outputs, node);
  const ins = box.rows.filter(r => r.side === 'in').length, oneName = box.title === box.kind;
  const hidden = box.rows.findIndex(r => r.hidden), shown = hidden < 0 ? box.rows : box.rows.slice(0, hidden);
  /** What is set on a pin that is not shown must not be a secret. */
  useEffect(() => { if (hidden < 0) setMore(false); }, [hidden]);
  const also = box.rows.flatMap(r => { const v = r.hidden && own(node.in, r.pin.name); return v && !('value' in v && same(v.value, r.pin.value)) ? [`${pinName(r.pin.name)}: ${'channel' in v ? own(api.project.channels, v.channel)?.name ?? '?' : 'states' in v ? `while ${v.states.map(s => stateName(api.project, s, path)).join(' or ')}` : textOf(v.value)}`] : []; });
  const fold = `${path} ${id}`, open = useStore(api.view, v => own(v.folds, fold)) ?? box.look?.open ?? false, tall = box.look ? box.h - (box.look.open ? box.look.h : 0) + (open ? box.look.h : 0) : box.h;
  const unfold = useFold(path, id), go = () => api.go(auto ? { at: 'graph', trail, machine: { node: id, inside: [] } } : { at: 'graph', trail: [...trail, id] });
  return <div ref={root} className={`n ${auto ? 'au' : ''} ${box.groups?.some(g => g.open) ? 'spread' : ''} ${sel ? 'sel' : ''} ${linked ? 'chl' : ''} ${proposed ? 'proposed' : ''} ${sign?.level ?? ''}`} data-n={id} data-more={more || undefined} style={{ left: box.x, top: box.y, width: box.w, height: tall, ...(!auto && { '--nm': `${nameSize(box.title, box.w - 20, Math.min(tall, 132) - 6)}px` }) } as React.CSSProperties}>
    <div className="h" title={`${box.title} · ${box.kind}${box.bracket && ` [${box.bracket}]`}${proposed ? ' · proposed' : ''}`}><FamilyMark of={box.family} /><span className="nm">{box.title}</span>
      {!['block', 'edge'].includes(box.family) && (box.bracket || !oneName) && <small className="kd">{oneName ? `[${box.bracket}]` : box.kind}</small>}
      <span className="sp" /><i className="on" />{also.length > 0 && <i className="also" role="img" aria-label={also.join(', ')} title={also.join('\n')} />}<SignMark sign={sign} />{node.use === TIMELINE && <button className="x" title="Open the timeline (or double-click)" onClick={() => openLine(api, { path, node: id, trail })}>⤢</button>}{maps !== null && <button className="x" aria-label={MAPPING} title={`${MAPPING} (or double-click)`} onClick={() => openMapping(api, maps)}>⤢</button>}{box.look && <><button className="x fold" aria-expanded={open} title={open ? 'Fold the picture' : 'Show the picture'} onClick={() => api.view.set({ folds: { ...Object.fromEntries(Object.entries(api.view.get().folds ?? {}).slice(-500)), [fold]: !open } })}>{open ? '▾' : '▸'}</button><button className="x" title="Open the picture in a window (or double-click it)" onClick={() => openLook(api, { path, node: id, trail })}>⤢</button></>}{box.frame && <button className="x fold" aria-expanded={false} title="Open it here" onClick={() => unfold(true)}>▸</button>}{box.enter && <button className="x" title="Enter" onClick={go}>⤢</button>}</div>
    {auto ? <div className="cols"><div>{box.rows.slice(0, ins).map((r, i) => cell(r, i))}</div><div>{box.rows.slice(ins).map((r, i) => cell(r, ins + i))}</div></div> : shown.map(row)}
    {hidden >= 0 && <button className="dots" aria-label={`More pins of ${box.title}`} aria-expanded={more} title={box.rows.slice(hidden).map(r => pinName(r.pin.name)).join(', ')} onClick={() => setMore(!more)} onKeyDown={e => { if (e.key === 'Escape' && more) { e.stopPropagation(); setMore(false); } }}>…</button>}
    {hidden >= 0 && <div className="more">{box.rows.slice(hidden).map((r, i) => cell(r, hidden + i))}</div>}
    {box.frame ? <div className="r pl"><Runs way={[...trail, id]} rounds={box.frame.kind === 'repeat'} /></div> : node.use.startsWith('block:') && <div className="r pl">{box.played.length ? box.played.map(p => <button key={p.node + p.inside.join('/') + p.state} title="The state that plays it" onClick={() => api.show(path, p.node, { machine: p.inside, state: p.state })}>▸ {p.name}</button>) : <span className="mute">always plays</span>}</div>}
    {box.look && open && <div className="look" style={{ height: box.look.h }}><LookView trail={trail} node={id} pin={box.look.pin} /></div>}
    {box.machine && project && signs && <div className="ab" style={{ height: box.machine.h - 1 }}>
      <MachineView project={project} at={auAt(path, id)} machine={node.machine!} trail={trail} signs={signs} drag={drag} x={-box.machine.x} y={-box.machine.y} onMoving={(s, dx, dy) => onMoving?.(id, s, dx, dy)} />
    </div>}
  </div>;
});
const paths = new Map<string, { graph: string; node: Id; inside: Id[] }>();
/** The same object each time, so the drawing of an Automata is not made again for nothing. */
export function auAt(graph: string, node: Id) { const k = `${graph} ${node}`; let p = paths.get(k); if (!p) paths.set(k, p = { graph, node, inside: [] }); return p; }
