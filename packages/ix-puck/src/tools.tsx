// What one does to the simulated table beside its glass: the printed numbers, a visit that is kept, what goes wrong on a real table.
// In the bar over the glass, or as a column of its own (`TableTools`) where the glass stands in a small window.
import { useEffect, useReducer } from 'react';
import type { PuckId } from '@artlux/ix-contracts';
import { glassWords, PRINTED_PUCKS } from '@artlux/ix-play';
import { Sign } from './disc.tsx';
import { SIDES } from './layout.ts';
import type { Sim } from './sim.ts';

const SPEEDS = [1, 4] as const;
export function Printed({ sim, puck }: { sim: Sim; puck: PuckId }) {
  return <select aria-label={`Number printed on puck ${puck}`} title="The number printed on the puck" value={sim.printed[puck - 1]} disabled={sim.speed !== null || sim.writes} onChange={e => sim.setPrinted(puck, Number(e.target.value))}>{PRINTED_PUCKS.map(q => <option key={q.number} value={q.number}>printed {q.number}</option>)}</select>;
}
export function Tape({ sim }: { sim: Sim }) {
  const replays = sim.speed !== null;
  return <>
    {sim.writes || replays ? <button className="bt on" onClick={() => sim.stop()}><Sign of="stop" />Stop</button> : <button className="bt" title="Keeps a visit, from its beginning" onClick={() => sim.record()}><Sign of="record" />Record</button>}
    {sim.recording && !sim.writes && SPEEDS.map(s => <button key={s} className={`bt ${sim.speed === s ? 'on' : ''}`} title={s === 1 ? 'Plays the kept visit again' : `Again, ${s} times faster`} onClick={() => sim.replay(s)}><Sign of="replay" />{s === 1 ? 'Replay' : `${s}×`}</button>)}
    {(sim.writes || sim.recording) && <Clock sim={sim} />}
    {sim.missed > 0 && !replays && <span className="doubt">{sim.missed === 1 ? '1 tap' : `${sim.missed} taps`} found no button any more</span>}
  </>;
}
/** `last`: the puck one used last, when somebody knows. */
export const loseFeet = (sim: Sim, last: PuckId = 1) => sim.lose(sim.pucks[last].on ? last : sim.known.find(p => sim.pucks[p].on) ?? last);
export function Faults({ sim, last }: { sim: Sim; last?: PuckId }) {
  return <>
    <button className="bt" disabled={!sim.known.some(p => sim.pucks[p].on) || sim.speed !== null} aria-label="Lose feet" title="The table does not see the puck for a moment (F). It must not count as lifted" onClick={() => loseFeet(sim, last)}><Sign of="lose" /><span className="w">Lose feet</span></button>
    <button className={`bt ${sim.noise ? 'on' : ''}`} aria-pressed={sim.noise} aria-label="Tremble" title="The feet tremble a little, as on a real table" onClick={() => sim.setNoise(!sim.noise)}><Sign of="tremble" /><span className="w">Tremble</span></button>
  </>;
}
/** The rest of the tools, for the inspector: what `PuckTable framed` leaves out. */
export function TableTools({ sim }: { sim: Sim }) {
  const [, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => sim.subscribe(again), [sim]);
  return <div className="ixp ixp-tools">
    {sim.known.map(p => <label key={p}><span>Puck {p}</span><Printed sim={sim} puck={p} /></label>)}
    {sim.known.length > 2 && <p className="glass-says">Two pucks play at once. A third one waits until one is lifted.</p>}
    {sim.sees > 0 && <p className="glass-says">{glassWords(sim.sees)}</p>}
    <div className="line"><span>Visitors</span><span className="seg" role="group" aria-label="Where visitors stand">{SIDES.map(s => { const on = sim.sides.includes(s), alone = on && sim.sides.length === 1; return <button key={s} className={on ? 'on' : ''} aria-pressed={on} title={on ? 'Visitors stand here' : 'Nobody stands here'} onClick={() => { if (!alone) sim.setSides(on ? sim.sides.filter(x => x !== s) : [...sim.sides, s]); }}>{s[0]!.toUpperCase() + s.slice(1)}</button>; })}</span></div>
    <div className="line"><Tape sim={sim} /></div>
    <div className="line"><Faults sim={sim} /></div>
  </div>;
}
function Clock({ sim }: { sim: Sim }) {
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { const t = setInterval(tick, 100); return () => clearInterval(t); }, []);
  const s = (v: number) => `${Math.floor(v / 60)}:${(v % 60).toFixed(0).padStart(2, '0').replace('60', '59')}`, all = (sim.recording?.length ?? 0) / 1000;
  return <span className="clock">{sim.writes ? s(sim.position) : sim.speed !== null ? `${s(sim.position)} / ${s(all)}` : s(all)}</span>;
}
