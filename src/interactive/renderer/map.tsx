// How a projector lays a screen on the real thing: the editor of ix-map in the window of that screen, between the document and what belongs to this PC.
import { useEffect, useMemo, useState } from 'react';
import type { Edit, Id } from '@artlux/ix-contracts';
import { isShown } from '@artlux/ix-canvas/room';
import { MapEditor, editsFor } from '@artlux/ix-map';
import type { Change } from '@artlux/ix-map';
import '@artlux/ix-map/map.css';
import type { OutputAct, OutputsNow } from '../preload/bridge.ts';
import { screenPicture } from './preview.tsx';
import type { Pictures } from './preview.tsx';
import type { Doc } from './app.tsx';
import type { Running } from './visit.ts';

interface Props { output: Id; session: number; /** The document as it is now. */ real: () => Doc; running: Running; pictures: Pictures; outputs: OutputsNow; send: (edits: Edit[], merge?: string) => boolean; act: (a: OutputAct) => void }
const own = <T,>(r: Record<string, T>, k: string): T | undefined => (Object.hasOwn(r, k) ? r[k] : undefined);
export function MapSide({ output, session, real, running, pictures, outputs, send, act }: Props) {
  const picture = useMemo(() => screenPicture(running, pictures, output), [running, pictures, output]), [why, setWhy] = useState('');
  useEffect(() => { if (!why) return; const t = setTimeout(() => setWhy(''), 6000); return () => clearTimeout(t); }, [why]);
  const o = own(real().h.now.room.outputs, output), p = own(outputs.places, output);
  if (o?.kind !== 'screen') return null;
  // The pixels that are really lit.
  const full = p?.open && p.as === 'full' ? outputs.displays.find(d => d.id === p.display) : undefined, raster = full ?? (p?.open && p.as === 'window' && p.width && p.height ? { width: p.width, height: p.height } : o);
  const change = (next: Change, gesture: string) => { const now = own(real().h.now.room.outputs, output); if (now?.kind === 'screen') send(editsFor(output, now, next), gesture); };
  const all = real().h.now.room.outputs, open = isShown(outputs, output), index = Object.keys(all).filter(id => all[id]!.kind === 'screen' && isShown(outputs, id)).indexOf(output);
  /** The file stays on this PC. The project only says that there is one, so that another PC misses it. */
  const calibrate = async (want: 'choose' | 'remove') => {
    const r = await window.ix.calibrate(session, output, want), x = real(), now = x.session === session ? own(x.h.now.room.outputs, output) : undefined;
    if (!r.ok) setWhy(r.reason);
    else if (now?.kind === 'screen' && !!now.calibrated !== (want === 'choose')) { const { calibrated: _, ...rest } = now; send([{ do: 'setOutput', id: output, output: want === 'choose' ? { ...rest, calibrated: true } : rest }]); }
  };
  return <><MapEditor id={output} {...open && { index: Math.max(0, index), onIdentify: () => act({ do: 'identify', output }) }} name={o.name} raster={{ width: raster.width, height: raster.height }} picture={picture} mapping={o.mapping} pieces={o.pieces} onChange={change} onTest={test => act({ do: 'test', output, test })}
    calibration={own(outputs.lines, output) ?? null} onCalibration={want => void calibrate(want)} />
    {why && <p className="glass-says bad" role="alert">{why}</p>}</>;
}
