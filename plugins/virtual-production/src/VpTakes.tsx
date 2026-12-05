// UX6 — the TAKES dock tab (plans/vp-ux.md §4 "dock: Health · Checks · Takes"): the takes recorded in this project,
// newest first — when, how long, the timecode in → out, the samples, the cameras — and where the files are. Recording
// itself is the same action as the Shoot panel's, OSC's and the tablet's (vpShootActions.recordTake), here too because
// a take is not only recorded in Shoot mode (a tracking test, a lens check).
//
// A take's files are the show's ASSETS (`assets/takes/` beside the project, when it has been saved): removing one from
// this list never deletes them — the confirm says so. A file that is not where the project says (moved by hand, a
// project copied without its assets) is marked, not hidden.

import React, { memo, useEffect, useState, useSyncExternalStore } from 'react';
import { FileOutput, FolderOpen, Trash2 } from 'lucide-react';
import type { PanelProps } from '@artlux/sdk/renderer';
import type { VpTake } from '../../../shared/protocol';
import { Button, IconButton } from '@/components/ui';
import { useToast, useConfirm } from '@/components/ui/feedback';
import { help as helpTip } from '@/services/helpBus';
import * as vpStore from './vpStore';
import { recordTake } from './vpShootActions';

function useVp(): number { return useSyncExternalStore(vpStore.subscribe, vpStore.getRev); }
const fmtLen = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fmtWhen = (ms: number): string => { try { return new Date(ms).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }); } catch { return ''; } };

/** Whether each take's file is where the project says (asked of main once per list change). */
function useExists(takes: readonly VpTake[]): Record<string, boolean> {
  const [ok, setOk] = useState<Record<string, boolean>>({});
  const key = takes.map((t) => t.file).join('|');
  useEffect(() => {
    const ipc = vpStore.pluginIpc();
    if (!ipc || !takes.length) { setOk({}); return; }
    let live = true;
    void Promise.all(takes.map((t) => ipc.invoke('vp:takeExists', { projectPath: vpStore.projectPath(), file: t.file }).then((x) => [t.id, !!x] as const).catch(() => [t.id, true] as const)))
      .then((pairs) => { if (live) setOk(Object.fromEntries(pairs)); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the files, by value
  }, [key]);
  return ok;
}

export const VpTakesPanel = memo(function VpTakesPanel(_props: PanelProps) {
  useVp();
  const toast = useToast();
  const confirm = useConfirm();
  const takes = [...(vpStore.doc().takes ?? [])].reverse();
  const exists = useExists(takes);
  const run = vpStore.takeRunning(), prog = vpStore.takeProgress(), busy = vpStore.isTakeBusy();
  const reveal = (file: string): void => { vpStore.pluginIpc()?.send('vp:takeReveal', { projectPath: vpStore.projectPath(), file }); };
  // Write the CSV + OpenTrackIO again from the take file — a take recorded before the OpenTrackIO export, or a file removed by hand.
  const reexport = async (t: VpTake): Promise<void> => {
    const r = await vpStore.pluginIpc()?.invoke('vp:takeExport', { projectPath: vpStore.projectPath(), file: t.file }) as { ok?: boolean; why?: string; csv?: string | null; otio?: string | null } | undefined;
    if (!r?.ok) { toast.warn('Not written', r?.why || 'the recorder is not available in this window'); return; }
    const d = vpStore.doc();
    vpStore.setDoc({ ...d, takes: (d.takes ?? []).map((x) => (x.id === t.id ? { ...x, csv: r.csv ?? x.csv ?? null, ...(r.otio ? { otio: r.otio } : {}) } : x)) });
    if (r.why) toast.warn('Partly written', r.why); else toast.success(`${t.name}: CSV and OpenTrackIO written`);
  };
  const remove = async (t: VpTake): Promise<void> => {
    const yes = await confirm({ title: `Remove ${t.name} from the list?`, message: 'Its files stay on disk, in the project’s takes folder.', confirmLabel: 'Remove from list' });
    if (yes !== true) return;
    const d = vpStore.doc();
    const rest = (d.takes ?? []).filter((x) => x.id !== t.id);
    vpStore.setDoc(rest.length ? { ...d, takes: rest } : (({ takes: _t, ...o }) => o)(d));
  };
  return (
    <div className="flex flex-col gap-2 p-2" data-vp-takes>
      <div className="flex items-center gap-2">
        <Button size="sm" disabled={busy} onClick={() => { void recordTake(!run).then((r) => { if (r.ok === false) toast.warn('Not done', r.why); }); }} {...helpTip('vp.take')}>
          {run ? <span className="text-danger">■ Stop — REC {run.name} · {fmtLen(prog?.secs ?? 0)}</span> : '● Record take'}
        </Button>
        {run && <span className="text-micro text-fg-2">{prog?.samples ?? 0} samples</span>}
      </div>
      {!vpStore.projectPath() && (
        <div className="text-micro text-warn">This project has never been saved: takes go to this computer’s own takes folder, not the project’s. Save the project first to keep them with it.</div>
      )}
      {takes.length === 0 && !run && (
        <div className="text-mini text-fg-2">No take yet. Record one here, in Shoot mode, from the tablet or over OSC: every tracking sample of every
          tracked camera, with timecode, goes to a file in the project — with a CSV and an OpenTrackIO file beside it for post.</div>
      )}
      {takes.map((t) => (
        <div key={t.id} className="rounded border border-line-1 bg-surface-2 px-2 py-1.5 text-mini" data-vp-take={t.name}>
          <div className="flex items-center gap-2">
            <span className="font-medium text-fg-1 truncate flex-1">{t.name}</span>
            <span className="font-mono text-fg-2">{fmtLen(t.secs)}</span>
            <IconButton title="Show the take’s files in the folder" onClick={() => reveal(t.csv || t.file)}><FolderOpen size={12} /></IconButton>
            <IconButton title="Write the CSV and OpenTrackIO files again from the take" disabled={run?.file === t.file} onClick={() => { void reexport(t); }}><FileOutput size={12} /></IconButton>
            <IconButton title="Remove from the list (the files stay)" onClick={() => { void remove(t); }}><Trash2 size={12} /></IconButton>
          </div>
          <div className="text-micro text-fg-2">
            {fmtWhen(t.started)} · {t.tcIn ? <span className="font-mono">{t.tcIn} → {t.tcOut}</span> : 'no timecode'} · {t.samples} samples · {t.cams.length} camera{t.cams.length === 1 ? '' : 's'}
          </div>
          <div className="text-micro text-fg-3 truncate" title={t.file}>
            {exists[t.id] === false ? <span className="text-warn">! file not found: {t.file}</span> : <>{t.file}{t.csv ? ' + .csv' : ''}{t.otio ? ' + OpenTrackIO' : ''}{t.media?.plate ? ` + plate & matte (${t.media.frames} frames${t.media.dropped ? `, ${t.media.dropped} dropped` : ''})` : ''}{t.media?.why ? <span className="text-warn"> · no plate & matte: {t.media.why}</span> : null}</>}
          </div>
        </div>
      ))}
    </div>
  );
});
