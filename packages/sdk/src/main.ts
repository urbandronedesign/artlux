// @artlux/sdk/main — main-process (Node) contribution contracts.
//
// Safe to use `node:*` types here. NEVER import `react` / WebGL from this entry: the main bundle
// must not pull renderer-only deps. STATUS: internal + UNSTABLE (see ./index.ts).

export type { OscMessage, OscConfig, PluginManifest, PluginState, PluginStatus } from './index.ts';

// ─── Main-process plugin IPC ────────────────────────────────────────────────────────────────
// The general handle a plugin's main entry uses to talk to its renderer counterpart. The host
// namespaces every channel under 'plugin:<channel>' and binds it to the active window; the plugin
// passes the bare channel. This deliberately supersedes the first cut's OSC-shaped MainTransport
// (push: OscMessage[]) — the NDI plugin needs request/response discovery AND binary frame pushes,
// neither of which the narrow transport contract could express.
export interface MainPluginIpc {
  /** Request/response from the renderer (ipcMain.handle). For discovery, capability checks, etc. */
  handle(channel: string, handler: (...args: unknown[]) => unknown | Promise<unknown>): void;
  /** Fire-and-forget from the renderer (ipcMain.on). For configure/control messages. */
  on(channel: string, handler: (...args: unknown[]) => void): void;
  /** Push to the active window's renderer (webContents.send). For frame/event streams. */
  send(channel: string, ...args: unknown[]): void;
}

// Context handed to a plugin's main-process `activate()`.
export interface MainPluginContext {
  ipc: MainPluginIpc;
  /**
   * The window `ipc.send` targets, or null before one exists / after it is gone.
   *
   * `ipc` covers everything that can be structured-cloned, which is nearly everything — reach for
   * this only when an Electron API needs the window or frame ITSELF. That is the case for handing
   * over a GPU shared texture: `sharedTexture.sendSharedTexture` takes a `WebFrameMain`, and the
   * texture is not clonable, so it cannot travel over `ipc` at all.
   *
   * Typed as `unknown` so the SDK's main entry stays free of an `electron` import in its public
   * surface; callers cast to `BrowserWindow`.
   */
  window(): unknown;
  /**
   * E3m — SOUND FROM THE NATIVE ENGINE. Present only when the app was started to play its audio from the native
   * engine (`--native-engine --engine-audio`, or ARTLUX_NATIVE_ENGINE=1 with ARTLUX_ENGINE_AUDIO=1): relays one
   * call of the audio engine — by the addon's own method name and arguments — to the JUCE inside the engine
   * process. `answer`: a promise of the engine's answer; otherwise fire-and-forget, in call order. Absent: the
   * audio plugin plays through its own addon, as always.
   */
  engineAudio?: { call(op: string, args: unknown[], answer: boolean): Promise<unknown> | void };
  /**
   * E6f — THE NATIVE ENGINE SHOWS THE PROJECTOR OUTPUTS. Present only with the native engine on: `cb(true, ids)`
   * while the engine's own windows show the outputs `ids` (by surface id — E6i step 2: PER OUTPUT; the app's windows
   * of those are covered and stop drawing, every other output stays the app's), `cb(false, ∅)` when it gives them
   * all back or dies — called once at once with the current state, then on every change of the set. A plugin that
   * publishes something FROM the app's projector windows stands down for the outputs owned, because the engine
   * publishes it: plugins/ndi releases those NDI senders (the engine sends under the same names). Returns an
   * unsubscribe.
   */
  nativeEngine?: { onProjectorsOwned(cb: (owned: boolean, outputs: ReadonlySet<string>) => void): () => void };
  /**
   * VP1 — CAMERA TRACKING IS THE ENGINE'S (plans/virtual-production.md §3, Rule 1). Always present, engine on or off:
   * `status()` says whether tracking can run and, if not, why (the engine is off on this platform, switched off in
   * Preferences, missing, …). `configure(json)` hands the engine the whole tracked-camera set (`{"cameras":[…]}`),
   * kept and re-sent to a restarted engine; a no-op with the engine off. `onPose(cb)` gets the engine's THROTTLED copy
   * of the live poses (its `vpPose` line, ≤30 Hz) — UI only, never on the show path. Returns an unsubscribe.
   */
  vp?: {
    status(): { on: boolean; state: string; why: string };
    configure(json: string): void;
    onPose(cb: (msg: unknown) => void): () => void;
    /**
     * VP4 §5.3 — the LTC timecode input: `configureLtc('{"device":"<input name, empty = off>","channel":n}')`, kept and
     * re-sent to a restarted engine like the cameras; the live timecode comes back inside `onPose` (its `tc`).
     * `ltcDevices()` lists the engine's sound-card inputs as `[{name, channels}]` ([] with the engine down).
     */
    configureLtc?(json: string): void;
    ltcDevices?(): Promise<unknown[]>;
    /**
     * VP-K K1: the camera inputs a camera-feed surface can open — `{decklink:[{name, model, id, detect, reference}],
     * decklinkWhy?, ffmpeg}` (DeckLink cards the engine finds; whether ffmpeg is there to play camera files).
     */
    plateDevices?(): Promise<Record<string, unknown>>;
    /** VP-K K4: an AI person mask for a Key — `{surface, w, h, data: base64 of w·h bytes}` — sent to the engine as is. */
    keyMask?(json: string): void;
    /**
     * VP4 §5.4 — measure a camera's tracking delay: the engine reads the surface showing that camera's feed and the
     * tracker for `seconds` (the operator pans sharply meanwhile) and resolves with its `vpDelay` answer
     * `{ok, delayMs, confidence, peakCorr, why, frames, samples}`. `cancelDelay(camera)` stops one in flight.
     */
    measureDelay?(req: { camera: string; surface: string; seconds?: number }): Promise<Record<string, unknown>>;
    cancelDelay?(camera: string): void;
    /**
     * VP-UX §5.1 — the Camera View: the engine sends the editor a small preview (≤ 960 px, ≤ 20 Hz) of exactly these
     * surfaces' pictures over the engine-preview relay (kind "surface"); [] stops it. Kept and re-sent to a restarted
     * engine. Not gated on who owns the wire — it replaces nothing the app draws.
     */
    watchPictures?(surfaceIds: string[]): void;
    /**
     * VP-UX UX6 — record a take: the engine writes every tracking sample of `cams` (with its timecode) to `path`
     * (`.vptake.jsonl`, engine vptake.rs has the format). `{op:'start', path, cams, meta}` resolves when the file is
     * open; `{op:'stop'}` when it is flushed, with `{samples, secs, cams:{id:{samples, tcIn, tcOut}}}`. `ok:false` + `why`
     * on any refusal (one take at a time; the engine down).
     */
    /** VP-K K7-2: `record.surface` = a key whose plate + matte the engine records beside the take file. */
    take?(req: { op: 'start' | 'stop'; path?: string; cams?: string[]; meta?: unknown; record?: { surface: string } }): Promise<Record<string, unknown>>;
  };
}

export interface MainPlugin {
  manifest: import('./index.ts').PluginManifest;
  activate(ctx: MainPluginContext): void;
  deactivate?(): void;
  /** Optional post-activation self-report (see PluginStatus). Cheap + synchronous; no status = 'ok'. */
  status?(): import('./index.ts').PluginStatus;
}
