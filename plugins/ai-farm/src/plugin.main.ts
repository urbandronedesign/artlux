// ai-farm — main-process activation. ALL farm traffic lives here (§9.0): discovery, upload, prompt,
// progress socket, download. Never the engine, never the renderer — the renderer only asks, and pushes
// the two facts main cannot see for itself (see below).
//
// TWO FACTS FROM THE RENDERER, because main has no reachable source for them:
//   · `aifarm:show-active` — is the transport playing? App is the single writer of `playing` and main
//     holds no copy of it. Main DOES know a broadcast launch (`--broadcast`: an unattended show), and
//     treats that as show-active for the life of the process regardless of what the renderer says.
//   · `aifarm:project` — the open .artlux path, for the default destination <project>/assets/generated
//     and the project's own workflows/ folder. Main's persistence knows it too, but a main plugin has
//     no SDK door to it (docs/AI-FARM.md, gaps).
//
// Channels (namespaced 'plugin:aifarm:*' by the host):
//   handle  aifarm:machines · aifarm:workflows · aifarm:jobs · aifarm:add · aifarm:accept · aifarm:exclude
//           aifarm:forget · aifarm:submit · aifarm:submit-batch · aifarm:cancel · aifarm:clear · aifarm:state
//   on      aifarm:show-active (bool) · aifarm:project (path | null)
//   send    aifarm:changed ('machines' | 'jobs')

import { app } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { MainPlugin, MainPluginContext } from '@artlux/sdk/main';
import { Farm } from './farm';
import type { FarmPrefs, SubmitRequest } from './types';

let farm: Farm | null = null;
let projectPath: string | null = null;
const BROADCAST = process.argv.includes('--broadcast');

function prefsFile(): string { return path.join(app.getPath('userData'), 'ai-farm.json'); }
function userWorkflows(): string { return path.join(app.getPath('userData'), 'ai-workflows'); }

function loadPrefs(): FarmPrefs {
  const d: FarmPrefs = { manual: [], accepted: [], excluded: [], workflowDirs: [userWorkflows()] };
  try {
    const p = JSON.parse(fs.readFileSync(prefsFile(), 'utf8')) as Partial<FarmPrefs>;
    return {
      manual: Array.isArray(p.manual) ? p.manual.map(String) : d.manual,
      accepted: Array.isArray(p.accepted) ? p.accepted.map(String) : d.accepted,
      excluded: Array.isArray(p.excluded) ? p.excluded.map(String) : d.excluded,
      workflowDirs: Array.isArray(p.workflowDirs) && p.workflowDirs.length ? p.workflowDirs.map(String) : d.workflowDirs,
    };
  } catch { return d; }
}

export const plugin: MainPlugin = {
  manifest: { id: 'ai-farm', name: 'AI Farm', version: '0.0.0' },

  activate(ctx: MainPluginContext): void {
    const { ipc } = ctx;
    let pending: ReturnType<typeof setTimeout> | null = null;
    const dirty = new Set<string>();
    farm = new Farm({
      prefs: loadPrefs(),
      savePrefs: (p) => { try { fs.writeFileSync(prefsFile(), JSON.stringify(p, null, 2)); } catch (e) { console.warn('[ai-farm] prefs not saved', e); } },
      // Ids and timings only — never a prompt or a parameter value (§9.6). Console only: a main
      // plugin has no door to the machine log (src/main/logger.ts) yet — a gap, see docs/AI-FARM.md.
      log: (ev, d) => console.log(`[ai-farm] ${ev}`, d ? JSON.stringify(d) : ''),
      // Coalesce: progress fires per sampler step, and the UI needs ~4 Hz, not 40.
      onChange: (what) => {
        dirty.add(what);
        if (pending) return;
        pending = setTimeout(() => { pending = null; for (const w of dirty) ipc.send('aifarm:changed', w); dirty.clear(); }, 250);
      },
      defaultDest: () => (projectPath ? path.join(path.dirname(projectPath), 'assets', 'generated') : null),
      extraWorkflowDirs: () => (projectPath ? [path.join(path.dirname(projectPath), 'workflows')] : []),
    });
    if (BROADCAST) farm.setShowActive(true, 'broadcast launch');
    farm.start();

    ipc.on('aifarm:show-active', (v) => { if (!BROADCAST) farm?.setShowActive(!!v, 'transport playing'); });
    ipc.on('aifarm:project', (p) => { projectPath = typeof p === 'string' && p ? p : null; });

    ipc.handle('aifarm:state', () => ({ showActive: farm!.isShowActive(), project: projectPath, workflowRoots: farm!.workflowRoots() }));
    ipc.handle('aifarm:machines', () => farm!.listMachines());
    ipc.handle('aifarm:workflows', () => farm!.listWorkflows().map((w) => ({ id: w.id, title: w.meta.title || w.meta.name || w.id, dir: w.dir, params: w.meta.exposedParameters })));
    ipc.handle('aifarm:jobs', () => farm!.listJobs());
    ipc.handle('aifarm:add', (addr) => farm!.addManual(String(addr ?? '')));
    ipc.handle('aifarm:accept', (id) => { farm!.accept(String(id)); return true; });
    ipc.handle('aifarm:exclude', (id) => { farm!.exclude(String(id)); return true; });
    ipc.handle('aifarm:forget', (id) => { farm!.forget(String(id)); return true; });
    ipc.handle('aifarm:submit', (req) => farm!.submit(req as SubmitRequest));
    ipc.handle('aifarm:submit-batch', (reqs) => farm!.submitBatch((reqs as SubmitRequest[]) ?? []));
    ipc.handle('aifarm:cancel', (id) => farm!.cancel(String(id)));
    ipc.handle('aifarm:clear', () => { farm!.clearFinished(); return true; });
    console.log('[ai-farm] dispatcher armed (ComfyQ beacon + /federation/self)');
  },

  deactivate(): void { farm?.stop(); farm = null; },

  status: () => ({ state: 'ok', detail: BROADCAST ? 'held: broadcast launch dispatches nothing' : 'listening for ComfyQ machines' }),
};
