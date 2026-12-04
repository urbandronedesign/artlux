import React, { useCallback, useEffect, useState } from 'react';
import { getIpc } from './uiLink';
import type { FarmJob, FarmMachine } from './types';

// Preferences → AI Farm. The machine list (consent lives here: a discovered machine receives NOTHING
// until accepted) and the job list. Everything is main's; this only asks and re-reads on
// 'aifarm:changed'. Status is glyph + colour, never colour alone (DESIGN-SYSTEM §6).

interface FarmState { showActive: boolean; project: string | null; workflowRoots: string[] }

const CONSENT: Record<FarmMachine['consent'], { glyph: string; cls: string; label: string }> = {
  accepted: { glyph: '✓', cls: 'text-ok', label: 'accepted' },
  pending: { glyph: '!', cls: 'text-warn', label: 'waiting for you' },
  excluded: { glyph: '✕', cls: 'text-fg-3', label: 'excluded' },
};

const JOB: Record<FarmJob['state'], { glyph: string; cls: string }> = {
  queued: { glyph: '·', cls: 'text-fg-2' }, uploading: { glyph: '↑', cls: 'text-fg-1' },
  running: { glyph: '▸', cls: 'text-fg-1' }, fetching: { glyph: '↓', cls: 'text-fg-1' },
  done: { glyph: '✓', cls: 'text-ok' }, failed: { glyph: '✕', cls: 'text-danger' }, cancelled: { glyph: '·', cls: 'text-fg-3' },
};

export const AiFarmSettings: React.FC<{ settings: unknown; onChange: (patch: unknown) => void }> = () => {
  const [machines, setMachines] = useState<FarmMachine[]>([]);
  const [jobs, setJobs] = useState<FarmJob[]>([]);
  const [state, setState] = useState<FarmState | null>(null);
  const [addr, setAddr] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(() => {
    const ipc = getIpc(); if (!ipc) return;
    ipc.invoke('aifarm:machines').then((m) => setMachines(m as FarmMachine[])).catch(() => {});
    ipc.invoke('aifarm:jobs').then((j) => setJobs(j as FarmJob[])).catch(() => {});
    ipc.invoke('aifarm:state').then((s) => setState(s as FarmState)).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const off = getIpc()?.on('aifarm:changed', load);
    const t = setInterval(load, 5000); // online/gone ages without an event
    return () => { off?.(); clearInterval(t); };
  }, [load]);

  const act = (ch: string, id: string) => { getIpc()?.invoke(ch, id).then(load).catch(() => {}); };
  const add = () => {
    if (!addr.trim()) return;
    setNote('Probing…');
    getIpc()?.invoke('aifarm:add', addr.trim())
      .then((r) => { const x = r as { ok: boolean; reason?: string }; setNote(x.reason ?? 'Added.'); if (x.ok) setAddr(''); load(); })
      .catch(() => setNote('Could not reach main.'));
  };

  return (
    <div className="space-y-3 text-xs text-fg-2">
      <p className="text-micro text-fg-3 leading-snug">
        Generation runs on other machines (ComfyUI behind ComfyQ). This PC only sends jobs and saves the
        results into the project's <span className="num">assets/generated</span>, each with a <span className="num">.gen.json</span> provenance file.
        ComfyUI has no password: keep the farm on the production network.
      </p>

      {state?.showActive && (
        <div className="rounded border border-line p-2"><span className="text-warn">!</span> The show is playing — new jobs are held until it stops.</div>
      )}

      <section className="space-y-1">
        <div className="text-fg-1">Machines</div>
        {machines.length === 0 && <div className="text-fg-3">None found yet. ComfyQ machines appear here by themselves; add one by address if your network blocks broadcast.</div>}
        {machines.map((m) => {
          const c = CONSENT[m.consent];
          return (
            <div key={m.id} className="rounded border border-line p-2 space-y-0.5">
              <div className="flex items-center gap-2">
                <span className={c.cls}>{c.glyph}</span>
                <span className="text-fg-1">{m.name}</span>
                <span className="num text-fg-3">{m.address}:{m.apiPort}</span>
                <span className={m.online ? 'text-ok' : 'text-fg-3'}>{m.online ? '● online' : '○ gone'}</span>
                <span className="ml-auto flex gap-2">
                  {m.consent !== 'accepted' && <button className="underline text-fg-1" onClick={() => act('aifarm:accept', m.id)}>Accept</button>}
                  {m.consent !== 'excluded' && <button className="underline" onClick={() => act('aifarm:exclude', m.id)}>Exclude</button>}
                  <button className="underline" onClick={() => act('aifarm:forget', m.id)}>Forget</button>
                </span>
              </div>
              <div className="text-fg-3">
                {c.label}{m.gpu ? ` · ${m.gpu}` : ''}{m.accessLocked ? ' · booked' : ''}{m.inflight ? ` · ${m.inflight} of ours running` : ''}
              </div>
              <div className="text-fg-3">
                {m.lanes.length ? m.lanes.map((l) => `${l.workflowId === '*' ? 'any workflow' : l.workflowId} :${l.port}${l.busy ? ' (busy)' : ''}`).join(' · ') : 'serves no workflow right now'}
              </div>
            </div>
          );
        })}
        <div className="flex items-center gap-2 pt-1">
          <input className="num flex-1 bg-bg-2 border border-line rounded px-1 py-0.5" placeholder="host:port (ComfyQ :3000, ComfyUI :8188)"
            value={addr} onChange={(e) => setAddr(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
          <button className="underline text-fg-1" onClick={add}>Add</button>
        </div>
        {note && <div className="text-fg-3">{note}</div>}
      </section>

      <section className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="text-fg-1">Jobs</span>
          {jobs.some((j) => j.state === 'done' || j.state === 'failed' || j.state === 'cancelled') &&
            <button className="ml-auto underline" onClick={() => { getIpc()?.invoke('aifarm:clear').then(load).catch(() => {}); }}>Clear finished</button>}
        </div>
        {jobs.length === 0 && <div className="text-fg-3">No jobs.</div>}
        {jobs.map((j) => {
          const s = JOB[j.state];
          const live = j.state === 'queued' || j.state === 'uploading' || j.state === 'running' || j.state === 'fetching';
          const mach = machines.find((m) => m.id === j.machineId);
          return (
            <div key={j.id} className="flex items-center gap-2">
              <span className={s.cls}>{s.glyph}</span>
              <span className="text-fg-1">{j.workflowId}</span>
              <span className="text-fg-3">{j.state}{j.state === 'running' ? ` ${Math.round(j.progress * 100)}%` : ''}{mach ? ` · ${mach.name}` : ''}{j.attempts > 1 ? ` · try ${j.attempts}` : ''}</span>
              {j.error && <span className="text-fg-3 truncate" title={j.error}>{j.error}</span>}
              {j.state === 'done' && <span className="text-fg-3">{j.outputs.length} file{j.outputs.length === 1 ? '' : 's'}</span>}
              {live && <button className="ml-auto underline" onClick={() => act('aifarm:cancel', j.id)}>Cancel</button>}
            </div>
          );
        })}
      </section>

      <p className="text-micro text-fg-3 leading-snug">
        Workflow folders: {state?.workflowRoots.length ? state.workflowRoots.map((r) => <span key={r} className="num block">{r}</span>) : '—'}
      </p>
    </div>
  );
};
