// Virtual production — main-process half.
//
// WHY THIS PLUGIN IS CROSS-PROCESS (and not renderer-only like augmenta): the FreeD sockets are bound by the native
// engine (plans/virtual-production.md §3, Rule 1 — the pose never crosses IPC on the show path), and the engine is
// main's child. The renderer cannot talk to it except through main, and the host's main plugin context is where
// main lends the engine's VP door (`ctx.vp`, packages/sdk/src/main.ts). So this half is a thin RELAY, nothing more:
//   renderer → `plugin:vp:configure` (the whole tracked-camera set) → engineHost.noteVp → the engine's `vp` message;
//   engine's `vpPose` line (≤30 Hz, throttled again in engineHost) → `plugin:vp:pose` → the renderer's UI store;
//   `plugin:vp:status` — can tracking run here, and if not, why (engine off on this platform, off in Preferences…).
// It parses no packet and holds no socket: a FreeD decode outside the engine is a verify:invariants failure.
// Later VP steps (takes, file export — plan §3's diagram) land here too.

import type { MainPlugin, MainPluginContext } from '@artlux/sdk/main';

let poseUnsub: (() => void) | null = null;

export const plugin: MainPlugin = {
  manifest: { id: 'virtual-production', name: 'Virtual Production', version: '0.0.0' },

  activate(ctx: MainPluginContext): void {
    const vp = ctx.vp;
    ctx.ipc.handle('vp:status', () => vp?.status() ?? { on: false, state: 'off', why: 'this build has no engine link' });
    ctx.ipc.on('vp:configure', (json) => { if (typeof json === 'string') vp?.configure(json); });
    // VP4 §5.3: the LTC input (the engine opens the sound card) and the list of inputs to pick it from.
    ctx.ipc.on('vp:ltc', (json) => { if (typeof json === 'string') vp?.configureLtc?.(json); });
    ctx.ipc.handle('vp:ltcDevices', () => vp?.ltcDevices?.() ?? []);
    // VP4 §5.4: measure a camera's tracking delay (resolves after the measuring window with the engine's answer).
    ctx.ipc.handle('vp:measureDelay', (req) => vp?.measureDelay?.(req as { camera: string; surface: string; seconds?: number }) ?? { ok: false, why: 'this build has no engine link' });
    ctx.ipc.on('vp:cancelDelay', (cam) => { if (typeof cam === 'string') vp?.cancelDelay?.(cam); });
    // VP-UX §5.1: the Camera View's surfaces — the engine previews exactly these (≤ 960 px, ≤ 20 Hz), [] = none.
    ctx.ipc.on('vp:watchPictures', (ids) => vp?.watchPictures?.(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : []));
    // The pose copy is UI-only; when no window is open `send` simply goes nowhere.
    poseUnsub = vp?.onPose((msg) => ctx.ipc.send('vp:pose', msg)) ?? null;
  },

  deactivate(): void { poseUnsub?.(); poseUnsub = null; },

  status: () => ({ state: 'ok', detail: 'tracked cameras → native engine (FreeD)' }),
};
