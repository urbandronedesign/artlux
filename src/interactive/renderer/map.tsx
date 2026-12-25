// How a projector lays a screen on the real thing: the editor of ix-map in the window of that screen, between the document and what belongs to this PC.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Edit, Id, Output, Project } from '@artlux/ix-contracts';
import { isShown } from '@artlux/ix-canvas/room';
import type { MappingPlace } from '@artlux/ix-canvas/room';
import { MapEditor, SpreadDialog, editsFor } from '@artlux/ix-map';
import type { Beam, Change, Screen } from '@artlux/ix-map';
import '@artlux/ix-map/map.css';
import type { OutputAct, OutputsNow } from '../preload/bridge.ts';
import { screenPicture } from './preview.tsx';
import type { Pictures } from './preview.tsx';
import type { Doc } from './app.tsx';
import type { Running } from './visit.ts';

interface Props { page: MappingPlace; output: Id; session: number; /** The document as it is now. */ real: () => Doc; running: Running; pictures: Pictures; outputs: OutputsNow; send: (edits: Edit[], merge?: string) => boolean; act: (a: OutputAct) => void }
const own = <T,>(r: Record<string, T>, k: string): T | undefined => (Object.hasOwn(r, k) ? r[k] : undefined);
/** The same editor in the help: it bends the picture of the patch and nothing else. No test, no Identify, no calibration, no spreading: nothing here may reach a projector. */
export function MapQuiet({ output, page, now, heard, running, pictures, send }: { page: MappingPlace; output: Id; /** The patch as it is now. */ now: () => Project; /** Calls when it is another one: the help tells it only after it has drawn. */ heard: (f: () => void) => () => void; running: Running; pictures: Pictures; send: (edits: Edit[], merge?: string) => boolean }) {
  const picture = useMemo(() => screenPicture(running, pictures, output), [running, pictures, output]), o = own(useSyncExternalStore(heard, now).room.outputs, output);
  if (o?.kind !== 'screen') return null;
  const size = { width: o.width, height: o.height };
  return <MapEditor id={output} page={page} readOnly={!!page.proposed} name={o.name} raster={size} own={size} {...o.picture && { pictureSize: o.picture }} picture={picture} mapping={o.mapping} pieces={o.pieces} onChange={(next, gesture) => { const is = own(now().room.outputs, output); if (is?.kind === 'screen') send(editsFor(output, is, next), gesture); }} />;
}
export function MapSide({ page, output, session, real, running, pictures, outputs, send, act }: Props) {
  const picture = useMemo(() => screenPicture(running, pictures, output), [running, pictures, output]), [why, setWhy] = useState(''), [wide, setWide] = useState(false);
  useEffect(() => { if (!why) return; const t = setTimeout(() => setWhy(''), 6000); return () => clearTimeout(t); }, [why]);
  const all = (page.proposed ?? real().h.now).room.outputs, o = own(all, output);
  if (o?.kind !== 'screen') return null;
  // The pixels that are really lit.
  const pixels = (id: Id, o: Screen) => { const p = own(outputs.places, id), full = p?.open && p.as === 'full' ? outputs.displays.find(d => d.id === p.display) : undefined, { width, height } = full ?? (p?.open && p.as === 'window' && p.width && p.height ? { width: p.width, height: p.height } : o); return { width, height }; };
  const screens = Object.entries(all).flatMap(([id, x]: [Id, Output]): Beam[] => (x.kind === 'screen' ? [{ id, output: x, raster: pixels(id, x) }] : []));
  const change = (next: Change, gesture: string) => { const now = own(real().h.now.room.outputs, output); if (now?.kind === 'screen') send(editsFor(output, now, next), gesture); };
  const open = isShown(outputs, output), index = Object.keys(all).filter(id => all[id]!.kind === 'screen' && isShown(outputs, id)).indexOf(output);
  /** The file goes into the project, and the screen names it there. */
  const calibrate = async (want: 'choose' | 'remove') => {
    const r = want === 'choose' ? await window.ix.calibrate(session) : null, x = real(), now = x.session === session ? own(x.h.now.room.outputs, output) : undefined;
    if (r && !r.ok) { setWhy(r.reason); return; }
    if (now?.kind !== 'screen') return;
    const { calibrated: _, ...rest } = now, calibrated = r ? { file: r.file, region: r.region } : undefined;
    if (JSON.stringify(calibrated) !== JSON.stringify(now.calibrated)) send([{ do: 'setOutput', id: output, output: { ...rest, ...calibrated && { calibrated } } }]);
  };
  return <><MapEditor id={output} page={page} readOnly={!!page.proposed} {...open && { index: Math.max(0, index), onIdentify: () => act({ do: 'identify', output }) }} name={o.name} raster={pixels(output, o)} own={{ width: o.width, height: o.height }} {...o.picture && { pictureSize: o.picture }} {...screens.length > 1 && { onSpread: () => setWide(true) }} picture={picture} mapping={o.mapping} pieces={o.pieces} onChange={change} onTest={test => act({ do: 'test', output, test })}
    calibration={own(outputs.lines, output) ?? null} onCalibration={want => void calibrate(want)} />
    {wide && <SpreadDialog beams={screens} first={output} onClose={() => setWide(false)} onDone={edits => { if (send(edits)) setWide(false); }} />}
    {why && <p className="glass-says bad" role="alert">{why}</p>}</>;
}
