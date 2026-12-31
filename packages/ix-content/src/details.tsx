// What is chosen, large: a player, what stands inside the file, and where it is used.
import { useEffect, useMemo, useState } from 'react';
import type { ContentItem, ContentSide, GraphPath, Id, Project } from '@artlux/ix-contracts';
import { graphAt, nodeName, splitUse } from '@artlux/ix-project';
import { about, base, clock, dir, drawn, Sign, size, times } from './parts.tsx';
import type { SignName } from './parts.tsx';
import { usePicture } from './pictures.tsx';
import type { Entry } from './tile.tsx';
import type { Use } from './uses.ts';

export interface Act { name: string; key?: string; do: () => void; careful?: true }
const part = (p: Project, graph: GraphPath) => { const [kind, id] = splitUse(graph); return kind === 'block' ? p.blocks[id]?.name ?? id : kind === 'puck' ? p.pucks[id]?.name ?? id : 'Canvas'; };
/** In words: which node, in which graph, and on what. */
export function describeUse(p: Project, u: Use): { name: string; where: string } {
  if (u.channel) return { name: p.channels[u.channel]?.name ?? u.channel, where: 'Channel' };
  if (u.mapping) return { name: p.mappings?.[u.mapping]?.name ?? u.mapping, where: 'A saved mapping' };
  if (u.output) return { name: p.room.outputs[u.output]?.name ?? u.output, where: 'Its calibration' };
  const n = graphAt(p, u.graph)?.nodes[u.node], on = u.code ? 'in its code' : u.state || u.arrow ? 'in its states' : u.in ?? (u.set && u.set !== 'File' ? u.set : '');
  return { name: n ? nodeName(p, n, u.node) : u.node, where: [part(p, u.graph), on, u.clips ? `${u.clips} ${u.clips === 1 ? 'clip' : 'clips'}` : ''].filter(Boolean).join(' · ') };
}
/** `picture`: a small one, for what the browser does not play (HAP). */
function Large({ item, side }: { item: ContentItem; side: ContentSide }) {
  const [bad, setBad] = useState(false), [place, setPlace] = useState<number | null>(null), hap = !!item.inside?.startsWith('HAP'), url = useMemo(() => side.url(item.file), [side, item.file, item.size, item.modified]);
  const own = url !== null && !bad && !hap && drawn(item.kind), small = usePicture(own ? null : item, place);
  useEffect(() => { setBad(false); setPlace(null); }, [item.file, item.size, item.modified]);
  if (own && item.kind === 'film') return <video key={`${item.file} ${item.modified}`} className="f-large" src={url} controls loop playsInline disablePictureInPicture controlsList="nodownload noremoteplayback" onError={() => setBad(true)} />;
  if (item.kind === 'sound' && url !== null) return <><span className="f-large"><Sign of="sound" /></span><audio key={`${item.file} ${item.modified}`} className="f-play" src={url} controls preload="none" controlsList="nodownload noremoteplayback" /></>;
  if (item.table) return <div className="f-sheet"><table><thead><tr>{item.table.columns.map(c => <th key={c}>{c.replace(/: (number|switch|colour|text)$/, '')}</th>)}</tr></thead><tbody>{item.table.rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody></table></div>;
  if (own) return <img className="f-large f-checks" src={url} alt="" onError={() => setBad(true)} />;
  return <><span className="f-large">{small ? <img src={small} alt="" /> : <Sign of={item.kind} />}</span>
    {item.kind === 'film' && !!item.ms && small && <label className="f-wind"><input type="range" min={0} max={0.999} step={0.001} value={place ?? 0} aria-label="Look through the film" onChange={e => setPlace(Number(e.target.value))} /><span>{clock((place ?? 0) * item.ms)}</span></label>}
    {/* The browser cannot show it, and still lets one listen. Only when one asks: it reads the whole film for that. */ item.kind === 'film' && item.sound && !item.sound.wrong && side.listen && <audio key={`${item.file} ${item.modified}`} className="f-play" src={side.listen(item.file) ?? undefined} controls preload="none" aria-label="Listen to the film" controlsList="nodownload noremoteplayback" />}</>;
}
export function Details({ side, project, chosen, usesOf, acts, note = '', onGo }: { side: ContentSide; project: Project; chosen: readonly Entry[]; usesOf: (file: string) => readonly Use[]; acts: readonly Act[]; /** Where it comes from, or why it cannot be made lighter. */ note?: string; onGo: (graph: GraphPath, node: Id) => void }) {
  const one = chosen.length === 1 ? chosen[0]! : null, file = one?.is === 'file' ? one.item.file : one?.is === 'gone' ? one.file : null, uses = file ? usesOf(file) : [], [all, setAll] = useState(false);
  useEffect(() => setAll(false), [file]);
  if (!chosen.length) return <aside className="f-details f-empty"><p>Choose a file to see it here.</p></aside>;
  const items = chosen.flatMap(e => (e.is === 'file' ? [e.item] : [])), sign: SignName | null = one && one.is !== 'file' ? one.is : null;
  return <aside className="f-details" aria-label="Details">
    {one?.is === 'file' ? <Large item={one.item} side={side} /> : sign && <span className="f-large"><Sign of={sign} /></span>}
    <h3>{!one ? `${chosen.length} chosen` : one.is === 'live' ? one.live.source : base(one.is === 'folder' ? one.folder : file!)}</h3>
    {one?.is === 'file' && <><p className="f-facts">{about(one.item).map(t => <span key={t}>{t}</span>)}</p>{dir(one.item.file) !== 'assets' && <p className="f-mute">in {dir(one.item.file).slice('assets/'.length)}</p>}{one.item.wrong && <p className="f-warn">{one.item.wrong}</p>}{one.item.sound?.wrong && <p className="f-warn">{one.item.sound.wrong}</p>}</>}
    {one?.is === 'gone' && <p className="f-warn">This file is not in the project any more. What uses it shows nothing.</p>}
    {one?.is === 'folder' && <p className="f-mute">{one.count} {one.count === 1 ? 'file' : 'files'}</p>}
    {one?.is === 'live' && <p className="f-mute">Live now, over {one.live.from === 'ndi' ? 'the network (NDI)' : 'this PC (Spout)'}</p>}
    {!one && !!items.length && <p className="f-mute">{size(items.reduce((n, i) => n + i.size, 0))}</p>}
    {note && <p className="f-mute">{note}</p>}
    <div className="f-acts">{acts.map(a => <button key={a.name} type="button" className="f-bt" title={a.key} onClick={a.do}>{a.name}</button>)}</div>
    {file && <><h4>{uses.length ? times(uses.length).replace(/^u/, 'U') : 'Not used'}</h4><ul className="f-uses">{(all ? uses : uses.slice(0, 50)).map((u, i) => { const n = describeUse(project, u); return <li key={i}><button type="button" disabled={!u.node} onClick={() => onGo(u.graph, u.node)} title="Go there"><b>{n.name}</b><span>{n.where}</span></button></li>; })}</ul>{!all && uses.length > 50 && <button type="button" className="f-bt" onClick={() => setAll(true)}>Show all {uses.length}</button>}</>}
  </aside>;
}
