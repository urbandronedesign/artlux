// Where this PC plays sound, on the page *Outputs*; and the cameras and microphones of this PC, to choose from by name. The app does the work (`SoundSide`, `DevicesSide`).
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { DeviceList } from '@artlux/ix-contracts';
import { Bt, Num, Pick, Tick, Txt } from './fields.tsx';
import { FeedsContext } from './files.tsx';
import type { SoundSide } from './room.ts';

export interface DevicesSide { /** Their names now. It opens none of them. */ list(kind: 'camera' | 'microphone'): Promise<DeviceList> }
export const DevicesContext = createContext<DevicesSide | undefined>(undefined);

/** Of this PC, not of the project: it is there also when nothing can be edited. */
export function SoundButton({ side }: { side: SoundSide }) {
  const [, again] = useState(0), [open, setOpen] = useState(false), box = useRef<HTMLSpanElement>(null), now = side.now(), gone = !!now.name && !now.devices.some(d => d.toLowerCase() === now.name.toLowerCase());
  useEffect(() => side.on(() => again(n => n + 1)), [side]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away, true); return () => document.removeEventListener('pointerdown', away, true);
  }, [open]);
  return <span ref={box} className="sound-out" onKeyDown={e => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); box.current?.querySelector('button')?.focus(); } }}>
    <button type="button" className={`bt ${open ? 'on' : ''} ${now.says !== null ? 'bad' : ''}`} aria-expanded={open} title={now.says ?? 'Where this PC plays sound, and how loud'} onClick={() => setOpen(!open)}>{now.mute ? 'Sound is off' : 'Sound'}{now.says !== null && ' !'}</button>
    {open && <div className="ask" role="group" aria-label="Sound of this PC">
      <div className="row"><span className="k">Output</span><Pick label="Sound output" value={now.name} options={[['', 'The usual one'], ...(gone ? [[now.name, `${now.name}, not there now`] as [string, string]] : []), ...now.devices.map((d): [string, string] => [d, d])]} onPick={name => side.set({ name })} /></div>
      <div className="row"><span className="k">Volume</span><input type="range" min={0} max={100} value={Math.round(now.volume * 100)} aria-label="Volume of all sounds" onChange={e => side.set({ volume: Number(e.currentTarget.value) / 100 })} /><output>{Math.round(now.volume * 100)} %</output></div>
      <Tick on={now.mute} onPut={mute => side.set({ mute })}>Mute</Tick>
      <div className="row" title="A projector shows a picture a moment late. Above 0 all sounds come later; below 0 the sound of films comes earlier"><span className="k">Delay</span><Num label="Delay of the sound" unit="ms" min={-500} max={500} value={now.delay} onChange={delay => side.set({ delay })} /></div>
      {now.dark && <p className="mute" role="status">Blackout is on: nothing is heard until it ends.</p>}
      {now.says !== null && <p className="problem warning" role="status">{now.says}</p>}
      <p className="buttons"><Bt off={now.mute || now.dark || now.volume === 0} title="Two short tones" onClick={side.test}>Test</Bt></p>
      <p className="mute">Kept on this PC, not in the project.</p></div>}</span>;
}

/** Who sends a live picture now, to choose from. One that is off today stays chosen, and any name can be written. */
export function SenderField({ from, value, label, put }: { from: 'ndi' | 'spout'; value: string; label: string; put: (v: string) => void }) {
  const feeds = useContext(FeedsContext), [list, setList] = useState<{ names: string[]; why: string | null } | null>(null), [writes, setWrites] = useState(false), other = '\n';
  useEffect(() => {
    let on = true; const ask = () => void feeds?.senders(from).then(l => { if (on) setList(was => (JSON.stringify(was) === JSON.stringify(l) ? was : l)); }, () => {});
    ask(); const t = setInterval(ask, 3000); return () => { on = false; clearInterval(t); };
  }, [feeds, from]);
  if (writes) return <span className="of-font" ref={e => e?.querySelector('input')?.focus()} onBlur={() => setWrites(false)}><Txt label={label} value={value} empty="Name of a sender" onDone={put} /></span>;
  const names = list?.names ?? [], there = names.includes(value);
  return <span className="of-font"><Pick label={label} value={value} pale={!value} options={[['', 'choose…'], ...(value && !there ? [[value, value] as [string, string]] : []), ...names.map((n): [string, string] => [n, n]), [other, 'Write a name…']]} onPick={v => (v === other ? setWrites(true) : put(v))} />
    {list && (list.why ? <span className="font-note" role="status">{list.why}</span> : value && !there ? <span className="font-note" role="status">It does not send now.</span> : !value && !names.length && <span className="font-note" role="status">Nobody sends now.</span>)}</span>;
}
/** A camera or a microphone by its name. One that is not here stays chosen: at its own PC it is there again. */
export function DeviceField({ kind, value, label, put }: { kind: 'camera' | 'microphone'; value: string; label: string; put: (v: string) => void }) {
  const side = useContext(DevicesContext), [list, setList] = useState<DeviceList | null>(null), missing = !!value && !!list && !list.names.some(n => n.toLowerCase() === value.trim().toLowerCase());
  useEffect(() => {
    let on = true; const ask = () => void side?.list(kind).then(l => { if (on) setList(was => (JSON.stringify(was) === JSON.stringify(l) ? was : l)); });
    ask(); const t = setInterval(ask, 3000); return () => { on = false; clearInterval(t); };
  }, [side, kind]);
  const same = list?.names.find(n => n.toLowerCase() === value.trim().toLowerCase());
  return <span className="of-font"><Pick label={label} value={same ?? value} pale={!value} options={[['', kind === 'camera' ? 'The first one' : 'The usual one'], ...(value && !same ? [[value, value] as [string, string]] : []), ...(list?.names ?? []).map((n): [string, string] => [n, n])]} onPick={put} />
    {missing && <span className="font-note" role="status">Not on this PC now. Plug it in, or choose another one.</span>}
    {!value && list && !list.names.length && list.why && <span className="font-note" role="status">{list.why}</span>}</span>;
}
