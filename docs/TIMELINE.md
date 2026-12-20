# Timeline (NLE) — architecture & usage

The **video-layer timeline** is a DaVinci Resolve-style non-linear editor for placing video clips
on tracks (layers) over time. A track is an addressable output channel: surfaces and 3D planes bind
to a track's `layerId` and show whatever clip is under the playhead. Shipped as a basic editor in
v0.4.0, reworked into a full NLE in v0.11.0, and made an **infinite, navigable, programmable**
surface in **v0.12.0** (maximize, mouse zoom/pan, unbounded clock + optional loop region, and an
always-present state-machine control layer). Wave A later **bounded the clock again** (see
**Length bounds playback** below) — the infinite pan/zoom canvas and the state-machine layer are
unaffected.

### Where it lives — a drawer, not a context

The timeline has **no rail entry**. It is the full-width **bottom drawer** that eight of the nine
workspace contexts declare (`WorkspaceContext.bottom`), collapsed to a 28px strip and pulled up with
**Ctrl+T** / **View ▸ Timeline** / a click on the strip. Open/closed and height are remembered **per
workbench**, so Mapping can keep it up while Venue & Rig keeps it down.

This is the point: you cut against the 2D stage, place a recorded take on a lane while the rig is on
screen in 3D, and author a scene's timeline from the cue grid — all without giving up the viewport you
were working in. (RECORDING a take is no longer one of these examples: capture is transport-independent,
so it left the drawer for the Lighting Takes / Tracking Takes dock panels. Placing one did not.)
It also means `TimelinePanel` **never remounts on a context switch** (it did, every time, while the
timeline was a context of its own — losing zoom, scroll and clip selection). Canonical:
[WORKSPACE.md → the full-width bottom drawer](WORKSPACE.md#the-full-width-bottom-drawer-workspacecontextbottom).

### In its own window — on another screen

The timeline's toolbar button **Open in its own window** moves the timeline to a window of its own,
which you can put on any screen. It reopens in the same place next time, and comes back with the editor.
While it is out, the drawer folds and says where the timeline went. **Show the timeline window** brings
the window to the front. **Back to the editor** in the window puts the timeline back in the drawer.

The window does everything the drawer does: play, pause and Stop, seek, edit clips and keys, waveforms
and filmstrips. Space plays and pauses from anywhere in that window. **Edit logic** switches the
**editor** to the Show Machine. Playback still runs in the editor, so the window is only a second place
to work from, and closing it never stops the show. The one thing missing in the window is **Maximize**,
because the window is already the whole room. Resize the window instead.

> **Scope invariant (clips):** clip editing is **UX-only** — the track header flags
> (`muted/solo/locked/enabled`) are visual aids, never engine inputs, and the engine still samples
> the **topmost clip per track** under the playhead (gaps → black). Multiple clips per track sequence
> naturally from this.
>
> **Deliberate engine changes (v0.12.0; clock re-bounded in Wave A):** the playback **clock** in
> `services/timeline.ts` bounds playback to `[timelineStart, timelineEnd)` — `Timeline.loop` wraps
> over that range (the whole timeline when no in/out region is set); with Loop off the playhead
> advances to the end and **parks on the last frame** instead of going black. See **Length bounds
> playback** below. A separate **state-machine** layer can drive transport — it never writes
> `playing` itself, only emits `TransportIntent`s that `App` turns into React state (App stays the
> single transport writer). Video sampling/compositing is otherwise untouched.

<!-- audience:contributor -->

## Where it lives

```
src/renderer/components/timeline/
  Timeline.tsx        container: ephemeral UI state, layout, wiring (the only stateful component)
  TimelineToolbar.tsx  transport, tool mode, snap toggle, marker, zoom, fps, length, add track
  TimelineRuler.tsx    HH:MM:SS:FF ticks, markers, in/out band, click-to-seek
  TrackHeader.tsx      name, M/S/L, show-hide, color, reorder grip, height-resize (React.memo)
  Lane.tsx             one track's clip lane: drop target, hosts ClipBlocks
  ClipBlock.tsx        one clip: move/trim/blade hit zones, hosts the Filmstrip / BlobSparkline (React.memo)
  Filmstrip.tsx        imperative <canvas> of thumbnails; decoupled from React render
  BlobSparkline.tsx    blob-density signature for tracking takes — on the clip and on the take row (v0.14.0)
  StateLane.tsx        always-present control lane: live state, manual-trigger buttons, time markers
  StateGraphEditor.tsx modal node-graph editor: states (draggable), transitions, entry actions/triggers
  AudioLane.tsx        one audio track's lane (Timeline.audio): clips, waveform, drag/trim/blade, fade handles, gutter
  audioPeaks.ts        cached waveform peaks (decodeAudioData) — path-keyed + deduped, never on the rAF path
  geometry.ts          layout constants (+ SM_LANE_H, AUDIO_LANE_H, PAGE_SECS) + px<->sec + timecode helpers
  operations.ts        PURE clip ops: split, blade, rippleDelete, liftDelete, rippleTrim (generic over video + audio clips)
  snapping.ts          PURE: collect snap points + nearest-within-threshold
  hooks/useTimelineKeys.ts  keyboard shortcuts scoped to the panel

src/renderer/services/
  timeline.ts          the playback engine (bounded clock + THE SHOW CLOCK: loops or stops at Length + per-track decode + transport intents + per-scene pools)
  selection.ts         render-free timeline-selection channel (ephemeral; published to plugin panels)
  timelinePreloader.ts tiered residency (ACTIVE/WARM/COLD) so per-scene timeline swaps stay hitless — see SCENE-TIMELINES.md
  stateMachine.ts      PURE-ish FSM runtime: tick/triggerManual/subscribeState, emits TransportIntents
  thumbnailCache.ts    async LRU thumbnail extraction, isolated from playback
  hapDecode.ts         + decodeFrameRaw(): one-shot HAP decode that bypasses the playback ring
```

State lives in `App.tsx` (`timeline: Timeline`) and persists to `ProjectData.timeline`. That is the
**shared global** timeline; each **Scene** may also own its own `timeline`, and the editor/engine bind
to whichever is *current* — see [SCENE-TIMELINES.md](SCENE-TIMELINES.md). The engine now holds a
**pool of per-layer decoders per scene** (one active at a time) with `warmPool`/`swap`/`releasePool`;
a tiered `services/timelinePreloader.ts` keeps scene swaps hitless.

## Data model (`src/renderer/types.ts`)

```ts
VideoLayer  { id, name, kind?: 'video'|'tracking'|'lighting', height?, color?, muted?, solo?,
              locked?, enabled? }                                            // flags are UX-only
VideoClip   { id, layerId, name, path, kind?, start, duration, inPoint, sourceDuration?, color?,
              content?: SurfaceContent,        // any surface source scheduled on the lane
              takeId?,                         // tracking clips → timeline.trackingTakes
              lighting?: LightingClip,         // lighting clips → take / effect / sequence + spread
              audio?: VideoClipAudio }         // the clip's own soundtrack
Marker      { id, time, color, note? }
SmAction    { kind: play|pause|stop|seek|setLoop|jumpMarker, seekTo?, loopOn?, markerId? }
SmTrigger   { kind: manual|afterDelay|atTime|onMarker|onClipEnd|onTimelineEnd, seconds?, time?, markerId?, layerId? }
SmState     { id, name, x, y, entry: SmAction[] }
SmTransition{ id, from, to, trigger: SmTrigger }
StateMachine{ enabled, states[], transitions[], initialStateId }
AudioSpatial{ angle, elevation, omni?, order? }              // absent on a clip ⇒ non-spatial
AudioClip   { id, trackId, name, path, start, duration, inPoint, sourceDuration?, gain?, mute?,
              fadeIn?, fadeOut?, spatial?: AudioSpatial, effects? }
AudioTrack  { id, name, busId?, gain?, mute?, solo?, color? }   // NO height: audio lanes are a constant
TimelineAudio { tracks: AudioTrack[], clips: AudioClip[] }
Timeline    { layers, clips, duration, fps?, markers?, inPoint?, outPoint?, loop?, holdAtEnd?,
              trackingTakes?, lightingTakes?, lightingSequences?,
              automation?, audio?, boundedDuration?, stateMachine? /* @deprecated → ProjectData */ }
```

- **Three lane kinds.** `kind` on a layer and its clips is `'video'` (undefined ⇒ this),
  `'tracking'` (replays a recorded LiDAR take — [TRACKING_TAKES.md](TRACKING_TAKES.md)) or
  `'lighting'` (drives a fixture group in role space — [LIGHTING-SHOW.md](LIGHTING-SHOW.md)). A
  lighting clip's diamonds are its **pose keys**, and each one is a button: clicking it selects the
  key, seeks the playhead there, and opens the key in the clip inspector.

- The spatial field is **`spatial`**, not `position`. It is also the automation leaf: a clip's fadeable
  paths are `audio.clip.<id>.gain`, `audio.clip.<id>.spatial.{x,y,z}` and `audio.clip.<id>.fx.<id>.<param>`
  (`AUDIO_FADEABLE_RE`, `services/paramPath.ts`). Any other spelling is a **silent** failure: the fade gate
  rejects it (the cue snaps instead of gliding) and the provider has no such leaf (the write is a no-op, no
  error, no log). Never hand-type an audio path — take it from `provider.enumerate()`, which is the catalog.
- `VideoClip.inPoint` is the **source trim** (offset into the file). `Timeline.inPoint/outPoint` is a
  separate **timeline range** that narrows the timeline's own start/end (see below) — it now bounds
  playback whether `loop` is on or off, not only when looping.
- **Length bounds playback (restored in Wave A).** `Timeline.duration` — the **Length** field — is the
  end of the timeline. `inPoint`/`outPoint` narrow it:

      start = inPoint  ?? 0
      end   = outPoint ?? duration

  With **Loop** on, playback wraps over `[start, end)` — including with no in/out region set, in which
  case it loops the whole timeline. With Loop off, the playhead advances to `end` and **parks on the
  last frame** (`end - 1/fps`, standard NLE semantics — one frame back so a clip is still under the
  playhead and the output doesn't cut to black), and the engine emits a `pause` TransportIntent (it
  never writes `playing` itself — App owns that).

  **`Timeline.holdAtEnd` — the third outcome.** A clock that runs out can now do one of three things,
  and the third is what an interactive show is written in:

  | | at `end` | `playing` | the bed + global automation |
  |---|---|---|---|
  | **Loop on** | wraps to `start` | untouched | keep running |
  | **Loop off** | parks on the last frame, emits `pause` | → false | **stop** (both clocks are gated on `playing`) |
  | **Hold at end** | parks on the last frame, emits **nothing** | untouched | **keep running** |

  A **hold** is "this state's picture is over; the show is not". The scene clock freezes on the last
  frame, the projectors and the LED output keep showing it, and the audio bed plus the global
  automation play straight through — so a state can end and *wait* for a trigger (a person walking into
  a LiDAR zone) without the room going silent. **Loop wins:** `holdAtEnd` is ignored while `loop` is on,
  because a wrapping clock never reaches an end.

  It still pulses `hitEnd` exactly once, so an `onTimelineEnd` transition out of a held state fires
  normally. The hold is **published, not inferred**: `getStatus().held` — the twin of `showEnded` on the
  other clock, and required for the same reason (a consumer must never reconcile against a frozen
  clock; see the audio driver). `SmTransition.requireEnd` is the guard that waits on it.

  Authored in the toolbar: **Hold at end** (the snowflake, next to Loop) or **End state here**, which
  sets the out-point at the playhead and turns the hold on in one click.

  This reverses the v0.12.0 change that made the clock unbounded. That change left **Length** and
  **Loop** as controls that did nothing: `duration` was a hint nothing read, and Loop needed an in/out
  region settable only via the undocumented `I`/`O` keys. Projects saved under the old rule may hold
  clips past their Length; `normalizeTimeline` raises `duration` to the content end **at load** so none
  of them truncate — it never lowers it, since a deliberately long Length (trailing silence, a hold) is
  a legitimate authoring choice. Seeking past the end is still allowed — only *playback* is bounded.
- All new fields are optional and back-compatible. `normalizeTimeline()` defaults old projects on
  load (`loop:false`, an empty disabled `stateMachine`). Save/broadcast carry the whole object.

## Several clips on one track — what happens at the cut

A track plays one file at a time, so reaching the next clip means opening and seeking a different
decoder. Until that decoder answers, the track has **no frame to give** — and a track with no frame is
not a frozen picture, it is BLACK: the compositor clears and repaints from live drawables every frame,
and the projector pump reports the gap as `frameIdle`, which blanks every mirror as well. Measured on
two outputs: a hole at every boundary, 19-125 ms each, once per clip, for the length of the show.

So the track **holds the outgoing frame across the cut** (`captureCodecHold` in
`services/timeline.ts`) — a copy, not the codec's own object, because the mp4 decoder hands back a
live `VideoFrame` from a bounded ring and closes it on eviction. The visible result is a frame or two
of the old clip lingering instead of a black flash, which is the same trade the plain `<video>` path
has always made with `hold`. A **real** gap — nothing under the playhead — still goes black, which is
what it should do; the hold covers a decoder opening mid-cut and nothing else.

> ⚠ The hold depends on being able to MEASURE the frame it keeps, and `CanvasImageSource` spells its
> size three different ways. A `VideoFrame` — what the mp4 codec returns — uses `displayWidth`, and
> nothing else. Miss that spelling and the hold measures zero, declines to capture, and every cut goes
> black again with this code present and looking right. Nothing throws and nothing logs, which is why
> `npm run verify` asserts it. `window.__artluxNullLog()` names the reason a layer has no picture.

## Key design decisions (read before extending)

- **One track, one clip at a time.** Two clips on a track may **touch** (one ends exactly where the
  next begins) but never **overlap**. The engine tolerates an overlap — `activeClip()` takes the *last*
  matching clip — which is precisely why the UI must not author one: the covered clip does not break
  playback, it becomes **invisible and unpickable while still living in the document**, saved and
  reloaded forever. (A real show shipped two copies of the same file overlapping by 29.9 s from an
  accidental double-drop.) Placement is therefore clamped, never rejected silently: a drag **slides
  against** its neighbour, a trim **stops at** it, and a drop lands at the nearest free start —
  `nearestFreeStart()` / `freeSpanAt()` in [`operations.ts`](../src/renderer/components/timeline/operations.ts),
  which are pure and generic over `TimeClip` so the audio lanes can adopt them unchanged. Every
  clip-creation path goes through `freeStartOn()`, and it is called at the moment of **creation**, not
  of drop — three paths probe the file's duration first, and the length is what decides whether a gap
  fits. Guarded by `npm run verify:invariants`.
- **An automation lane's axis can READ in one unit and STORE in another.** `AutomationTargetDef`
  carries an optional `display { unit, min, max }` that maps storage onto the authored axis
  **linearly** — numbers, not closures, and general enough for an offset range like a zoom's 8..45°
  that does not pass through the origin. It exists because a Pan lane read `0.50` while a pose key
  for the same channel read `270°` — two units for one thing.

  **`min`/`max` stay 0..1 and that is not cosmetic.** They are not a drawing hint: `compileAutomation`
  **clamps** every keyframe to them and hands the result straight to `provider.write()`, which lands
  in `Fixture.dmx` — a normalised fraction. Publishing a Pan lane as 0..540 would let an operator
  draw to 540, clamp nothing, and pin the head at its end stop for the whole curve.

  So `display` is read **only** by the lane UI (axis readout, keyframe values, typed entry), never by
  the clamp and never by the write path. **Typed entry is the keyframe editor** — double-click a keyframe
  for a value / time / curve panel — and it is the one place `fromDisplay` is used: the field reads and
  writes the authored unit, and the keyframe stores what the engine wants. A field taking storage under a
  label printing degrees would have asked the operator to type `0.5` beside a readout saying `270 °`. That the engine — timeline, `automationOverlay`,
  `automation`, `frameEngine` — may not read it at all is invariant-guarded. A profiled channel gets
  its display map from its own declared physical range, and *only* when it declares one: a gobo wheel
  or a macro has no honest unit, and inventing one would be a label that lies.
- **Engine boundary.** Do not read `muted/solo/enabled` in `services/timeline.ts` `syncLayer()` — that
  would change playback and break the scope invariant. They only dim/highlight in the UI. (Making
  `enabled` actually hide a track would be a deliberate engine change.)
- **Thumbnails never disturb playback.** `thumbnailCache.ts` decodes on its own path: normal video via
  a small offscreen `<video>` pool (separate from the engine's layer videos); HAP via
  `hapDecode.decodeFrameRaw()` (a one-shot IPC decode that bypasses the playback decode-ahead ring) and
  rasterizes on a dedicated `hapGL` key `'__thumb__'` (never a live layer's canvas/context). Cache is
  LRU-bounded and time-quantized so adjacent strip slots share frames.

  **A separate path is not a free one, and that had to be measured.** Filmstrips and waveforms share the
  native decoder, the IPC bridge and the GPU with the live show, so three rules now bound them:
  1. **Nothing runs while the cold-start gate holds** (services/bootGate). Work asked for during the
     hold is remembered and woken ~2.5 s *after* the show arms — releasing it *on* the arm just moved
     the contention onto the first seconds of playback (measured: 35 fps, 45 long frames).
  2. **While the transport runs, one job per second across both pumps**, and **no new `<video>` loader
     at all** — opening one blob-reads the WHOLE file over IPC (99 MB and 127 MB of library video in one
     measured startup), which stalls the main process mid-read and cost ~20 dropped frames *per file*
     even at one job per second. Stopped, both pumps run flat out: that is authoring, when the strip is
     what you are looking at.
  3. **A waveform never decodes a video.** `audioPeaks` reads audio containers only. It used to
     `ensureBlobUrl` a clip's own source to draw its soundtrack — for a 1 GB HAP `.mov` that meant a 2.3 s
     whole-file read, main's RSS from 125 MB to 3.7 GB, and its event loop stalled 1.7 s. A video's sound
     belongs to the audio plugin's conform (main-side demux → cached WAV), not to a waveform.
  4. **A codec can opt out of playing time altogether** (`VideoCodecContribution.thumbnailWhilePlaying:
     false`). mp4 does: since 2026-10-23 its thumbnail awaits the EXACT frame (`frameExact`), which
     decodes up to a GOP on the same GPU video decoder the show plays from — measured with two 5.7K
     streams playing, ten thumbnails cost ~9 extra dropped frames with an idle main thread (~2 stopped).
     Its jobs are HELD in the queue, not dropped, so the strip fills the moment the transport stops.
  5. **Saving a thumbnail to disk waits for the transport to stop, too.** The sidecar encode
     (`convertToBlob`, a 160×90 WebP) profiled as the single largest main-thread item during playback —
     ~43 ms each, mostly a readback waiting on a busy GPU. Encodes queue while the show runs and drain
     when it stops.
  **And the show's own warming follows the same logic** (`warmMedia`, services/timeline.ts). Preparing a
  timeline used to read **every clip in it** — whole files, over IPC, at project open, on every GO and
  once per look-ahead state. A 40-clip scene meant 40 whole-file reads for material that might play
  twenty minutes later. It now warms a **relevance window**: each layer's *start* clip (exactly what the
  cold-start gate waits on) plus everything in the next 20 s, advanced ahead of the playhead as the show
  runs, with at most three reads in flight. Anything outside the window loads on demand when it becomes
  active — the path that already existed, and the reason the window is safe to be small.
- **Ephemeral vs persisted.** Tool mode, snapping toggle, selection, zoom, hover, and the live drag
  draft are **component state** — they must not enter `Timeline` (it broadcasts to the Scene/projector
  on every change and dirties the project). Only data fields persist.
- **Selection is ephemeral, and stays ephemeral even though a plugin can read it.** The clip selection is
  *mirrored* into a render-free singleton (`services/selection.ts` — `set`/`get`/`subscribe`, the
  `automationOverlay` idiom) and published to plugin panels as `host.show.getSelection()` /
  `subscribeSelection()`, which is how the audio mixer's clip inspector follows the timeline. It is a
  **channel, not a store**: nothing persists it, and it must never enter the `Timeline` type. (That
  indirection is exactly *why* it can be published without dirtying the project.)
- **Perf (whole-tree re-render, no app-wide memo).** `ClipBlock` and `TrackHeader` are `React.memo`'d
  and receive **stable** `useCallback` handlers that read live values from refs. Clip move/trim uses a
  local `setDraft` (not `onChange`) so the engine isn't re-warmed (`setData`) mid-drag; it commits once
  on release. The playhead, snap guide, filmstrip, and timecode all update imperatively.
- **Layout.** A single vertical scroller holds a **sticky** track-header gutter (left) and a **sticky**
  timecode ruler (top); the playhead/snap-guide are absolutely positioned in content coords. Pointer→
  time uses `clientXToTime()` (scroll container rect + `scrollLeft` − `GUTTER`).
- **Infinite width without per-frame setState.** Content width = `max(contentEnd, (pages+1)·PAGE_SECS)·
  pxPerSec`. `pages` is bumped (quantized to `PAGE_SECS`) in the engine subscription only when the
  playhead nears the right edge, so the growing canvas never re-renders the tree per frame. The ruler
  draws ticks across the rendered width, and `clientXToTime` clamps to the explored view edge.
- **Cursor-anchored zoom.** The wheel handler is a **non-passive** `addEventListener('wheel', …,
  {passive:false})` (React `onWheel` is passive and can't `preventDefault`). It preserves the
  time-under-cursor by setting `scrollLeft` in a `requestAnimationFrame` after the new width lays out,
  using the same `GUTTER` offset as `clientXToTime`.
- **…but not over the gutter.** A wheel event whose x falls inside the first `GUTTER` px of the viewport
  returns early **without `preventDefault`**, handing the event back to the browser, which scrolls this
  same `overflow-auto` container — vertically for a plain wheel, horizontally with Shift, with the
  platform's own momentum and rubber-banding. Nothing here reimplements any of that. The bound is measured
  from the container's left edge and stays correct under horizontal scroll for the same reason the zoom
  has to subtract `GUTTER` at all: the column is `sticky left-0`, so it is always the first `GUTTER` px
  of the viewport. Zooming the time axis from a column that does not move was the one gesture that could
  not be what anyone meant.

<!-- audience:operator -->

## With the native engine

When ArtLux runs with the native engine (on by default on Windows), the engine can draw a surface fed by the
timeline — a single track, a stack of tracks, or the whole program — on the fixtures, its projector outputs
and its 3D view. ArtLux still decides which clip plays and which tracks are muted or soloed; the engine works
out each clip's **fades** and its position in time from the playhead itself, draws each track's clip and
layers them the way the editor does (track opacity, and the **Normal**, **Add**, **Screen** and **Multiply**
blends). The result matches the editor's within one step in 255. While both still run, the engine checks its
fades and clip times against the editor's on every frame; if they ever disagree, the machine log says
`clock: differs`.

**Automation lanes** on a surface's **Opacity**, or an effect's **FX Speed** and **FX Intensity**, are played
by the engine too: it reads the curve and follows it exactly, every frame. The editor moves a slow curve
in steps of half a slider step, so the two can sit that far apart, never more; the engine checks it, and
the machine log says `automation: differs` if they ever drift further. Every other lane (text, fixture
channels, the master brightness, audio) is still played by the editor, which passes the result to the engine.

Tracks can carry **content clips** (a still image, a shader, text or an effect) and **video clips** played
through the HAP or MP4 decoders — the engine shows exactly the frame the editor shows. A video the editor plays
through a plain browser video element (a format no ArtLux decoder claims) keeps that surface in the editor, and
the engine leaves the outputs to it, as for any source it does not draw yet; the machine log says why.

## Infinite navigation, looping & the end-stop (v0.12.0; clock bounded again in Wave A)

- **Bounded clock.** `frame()` advances `playhead = (now − originMs)/1000` and tests it against
  `[timelineStart, timelineEnd)` every frame (see **Length bounds playback** above). Looping wraps over
  that range; not looping parks the playhead on the last frame at the end instead of running past it.
- **Loop region.** Toolbar loop toggle (**Shift+L**) sets `Timeline.loop`; the clock wraps over
  `[timelineStart, timelineEnd)` — the **whole timeline** when no `inPoint`/`outPoint` is set, or the
  narrower region when one is (re-anchoring `originMs` to keep cadence uniform). Loop is computed
  **only in the main window**; mirror windows (Scene/projector) receive the wrap as a bridged seek (the
  >0.5s branch snaps; the slew path is for small drift). The region's edges are **draggable on the
  ruler**, and toolbar **Set In** / **Set Out** buttons set them without needing the `I`/`O` keys.
  **Stop** returns to the in-point (not hard 0).
- **Mouse:** wheel = zoom (anchored at the cursor) **except over the track-name gutter, where it scrolls
  the track list**, **Shift+wheel** = horizontal scroll, **middle-button
  drag** = pan both axes (imperative — zero re-renders). Left-button-only guards on the lane/ruler seek
  handlers keep middle-click free for panning.
- **Maximize:** the dock is drag-resizable (top edge), and **F** / the toolbar button toggle a
  fullscreen overlay. The timeline renders in **exactly one** place at a time (dock XOR overlay) so its
  key hook and engine subscription are never doubled.

## The show clock (Wave B) — one transport, two playheads

The transport carries **two derived times**. There is still exactly **one** running transport — one
`playing` flag, one rAF loop, one `<video>` pool (see [SCENE-TIMELINES.md](SCENE-TIMELINES.md)); what is
new is a second *time value* riding the same clock, because a scene recall must restart the picture
**without restarting the music**.

> **This section exists because of audio, and it is the half of the story that lives here.** The other half —
> which container a sound goes in, and therefore which of these two clocks it rides — is
> **[AUDIO.md](AUDIO.md)**. If you are here because something restarted (or *didn't*) when you fired a cue,
> that is the page you want. To *hear* the difference in about four minutes, open
> **[`examples/audio/`](../examples/audio/README.md)**.

| | `playhead` — the SCENE clock | `showTime` — the SHOW clock |
|---|---|---|
| drives | the BOUND timeline's video, its own `Timeline.audio`, its automation lanes, the state machine | the global audio bed (`ProjectData.audio`) and the GLOBAL timeline's automation (the base layer) |
| bounded by | the BOUND doc's `[timelineStart, timelineEnd)` | the GLOBAL doc's `[timelineStart, timelineEnd)` |
| on a scene recall | **RESETS** to the scene's in-point | **NEVER RESETS** — the bed plays on |
| on exit to Global | **RECONVERGES**: `playhead := showTime` | unchanged |
| on a seek | always moves | only while the **global document** is bound |
| anchor | `originMs` | `showOriginMs` |
| read by | `subscribe(playhead)`, `getStatus().playhead` | `getShowTime()`, `getStatus().showTime` |

Both are **derived** — `(now − anchor) / 1000`, never accumulated — so every branch that *moves* a clock
must re-anchor its own origin. (`showTime` has no `prevShowTime` to re-baseline, because nothing
crossing-detects on it: `fsm.tick()` runs on `playhead` alone, deliberately.)

### The three rules

1. **The reset policy cannot live in `mainSeek`.** `mainSeek` is reached from five semantically distinct
   events (Stop, a user seek, a scene recall, play-from-the-parked-end, project open) and the policy
   discriminates among them. Instead the engine maintains the **identity** (`clocksCoincident()` ⇒ the show
   clock tracks the playhead) inside `seek()`, and *every other* move is an explicit `showSeek()` from a
   named call site or an explicit `swap()` option.
2. **The show clock is silent.** It emits **no** `TransportIntent` and pulses **no** `hitEnd` — it only
   wraps or parks. Firing `onTimelineEnd` from the bed looping would advance the state machine behind the
   operator's back. "Silent" is not "invisible": the park is published on `getStatus().showEnded`, because
   a consumer riding a **frozen** clock has to know it is frozen (the audio driver stops the bed on it —
   reconciling a live driver against a frozen clock does not go silent, it *buzzes*).
3. **ONE PREDICATE — `clocksCoincident()` = `activeKey === GLOBAL_POOL`.** *Are `playhead` and `showTime`
   the same number?* It gates **whether a seek moves both clocks** (`seek()`) **and which clock a lane
   rides** (`compileAutomation`). Those used to be two questions, asked by two functions, and the second
   function is gone.

   > ### ⚠ THIS INVARIANT USED TO SAY "TWO PREDICATES, TWO QUESTIONS — AND SWAPPING THEM IS A BUG."
   > The other predicate was **`isGlobalDocBound()`** = `activeKey === GLOBAL_POOL || data === globalDoc` —
   > *which **document** is bound* — and it existed for exactly one reason: **a scene with no timeline of
   > its own played the GLOBAL document under its own pool key**, so "the global doc is bound" and "the
   > clocks agree" could come apart. **That shape was deleted on 2026-07-14** (`Scene.timeline` is now
   > required — see [SCENES.md](SCENES.md)), and with it the only state the two questions could disagree in.
   >
   > **The predicate was not merely redundant — it was the blocker.** `compileAutomation` decided a lane's
   > clock by *document identity*, which is sound only under an unstated invariant: *a scene's automation
   > must never hold a lane copied from the global timeline*. **Three writers broke it** (Capture Scene's
   > `structuredClone`, the lazy fork, the plugin door), and a copied lane was then tagged `'scene'` **and**
   > shadowed the genuine base lane by `targetPath` — so a house fade on `audio.master.gain` **snapped
   > +9.6 dB in one frame on every GO**, and persisted to disk. No fix inside this file could work: by the
   > time it ran, the impostor was byte-identical to a lane the operator had drawn.
   >
   > `isGlobalDocBound()` is **deleted**. The two questions collapsed into one. Do not reintroduce it.

### The two audio containers — the clock follows the CONTAINER

| | `ProjectData.audio` — **THE BED** | `Timeline.audio` — **this doc's audio** |
|---|---|---|
| one per | project | timeline (the global one *and* every scene's) |
| rides | **`showTime`** | **the `playhead`** |
| on a scene recall | **never restarts** | restarts with its timeline |
| authored on | the Audio Bed panel's lane + the mixer | that timeline's audio lanes |

The clock follows the **container**, never the timeline the lane happens to be drawn next to. A bed clip
drawn on the global timeline's ruler still rides `showTime`; the global timeline's *own* `Timeline.audio`
rides the playhead and restarts whenever the global timeline does. A show can legitimately use both.

**The global timeline's Length is the SHOW's length**, and the bed lives inside it:

- **Global Loop ON** → `showTime` wraps `[globalStart, globalEnd)` and **the bed restarts with it**. That
  backward jump is read by the audio driver as a seek and hard-resyncs the bed — which is *correct*: the
  show looped. (A **scene's** loop wrap no longer touches the bed at all — that was the bug.)
- **Global Loop OFF** → `showTime` **parks** at `globalEnd − 1/fps`, `showEnded` goes true, and **the bed
  stops**. It stays stopped until Stop→Play, a `play` intent, or a longer global Length. Set the global
  Length to cover your show.

**An audio clip does NOT extend `Length`.** `normalizeTimeline`'s one-shot duration raise is
**video-only** (raising it for audio would re-break the "deliberately short Length" rule Wave A's
`boundedDuration` marker exists to protect). The affordance is instead the **overrun badge** on the ruler
— "content past the end" — with a one-click **Length → content end** fix. It counts video *and* audio
clips.

### THE SHOW-CLOCK RESET TABLE

`G` ≡ `clocksCoincident()` (`activeKey === GLOBAL_POOL` — the Global pill). `globalStart` / `globalEnd` ≡
`timelineStart(globalDoc)` / `timelineEnd(globalDoc)`.
**This is the specification** — the next person to touch `mainSeek`, `swap` or `frame()` needs all of it.

| # | Transport event | `playhead` | `showTime` | Enforced by |
|---|---|---|---|---|
| 1 | **Stop** (`{kind:'stop'}`) | → the **BOUND** doc's start | **RESET to `globalStart`** — `getStart()` is the *bound* doc's start, and while a scene is bound that number means nothing to the bed | an explicit `showSeek(getGlobalStart())` in App's `stop` intent handler |
| 2 | **Seek while GLOBAL is bound** — the pill (ruler scrub, `seekTo`, automation-lane click, Home/End, OSC, `host.show.transport`) | jumps | **MOVES to the same value** (the identity) | inside `seek()`: `if (!external && clocksCoincident()) showSeekInternal(clamped)` |
| 3 | **Seek while ANY SCENE is bound** (every scene owns a timeline) | jumps | **DOES NOT MOVE** | the same `if` — it simply does not fire. *(This row used to carve out "or the global doc under its pool key — a timeline-less scene", and cited that case as the reason the test is `clocksCoincident()` rather than `isGlobalDocBound()`. **That shape was deleted on 2026-07-14** and `isGlobalDocBound()` with it; see invariant 3 above. The rule is unchanged — a seek inside a scene never moves the show clock — but the exotic state it was defending against no longer exists.)* |
| 4 | **Scene recall / GO / cueBus / FSM hop / `enterAuthor` / `fireColumn`** | → the scene's in-point | **NEVER RESET** — *the defining requirement* | `swap`'s default `showClock:'preserve'`; `mainSeek` never touches `showOriginMs` |
| 5 | **Exit to Global** (pill → Global) | **RECONVERGES: `playhead := showTime`** | does not move | `swap(..., {transport:'reconverge'})`. Normally `showTime` is inside `[globalStart, globalEnd)` ⇒ nothing to clamp, **no `pause`**. ⚠ **Exception:** a **parked** show clock is at `globalEnd − 1/fps`, one frame inside the end, and `mainSeek` *clears* `endLatched` — so the raw end-stop would pulse `hitEnd` two frames later and fire `onTimelineEnd` **from a mouse click**. The arm therefore re-applies the latch: `endLatched = true` + a `pause` intent, **without pulsing `hitEnd`** |
| 6 | **Scene deleted while bound** | as row 5 | as row 5 | `'reconverge'` |
| 7 | **Loop wrap of the BOUND (scene) timeline** | wraps to the scene's `timelineStart` | **DOES NOT MOVE** — *the scene restarts, the bed rolls on* | the bound doc's wrap touches only `originMs` / `prevPlayhead` |
| 8 | **Loop wrap of the GLOBAL region** (`globalDoc.loop === true`) | unaffected (unless `G`, where it *is* the same wrap) | **WRAPS over `[globalStart, globalEnd)`**, re-anchoring `showOriginMs` | the show-clock branch in `frame()`. The driver reads the backward jump as a seek and restarts the bed — **correct: the show looped** |
| 9 | **End-stop of the GLOBAL region** (`globalDoc.loop === false`) | unaffected (unless `G`) | **PARKS at `globalEnd − 1/fps`**, and **`showEnded` goes TRUE** | the show-clock branch. **No intent, no `hitEnd`** — but the park is *published*, and the audio driver **stops the bed and skips `reconcile()`** on it. `playing` is no signal here: a scene looping underneath keeps it true |
| 10 | **End-stop of the BOUND (scene) timeline** (loop off) | parks on the last frame | **FREEZES — but only if the `pause` actually lands.** If the FSM re-armed the clock in the same tick the pause is swallowed, `playing` stays true, and the bed rolls on: **an auto-advancing show never freezes its bed** | falls out of the existing end-stop latch — no new mechanism |
| 10b | **HOLD at the end of the BOUND doc** (`holdAtEnd`, loop off) | parks on the last frame, **for as long as the hold lasts** | **KEEPS RUNNING — unconditionally.** Not "if the pause is swallowed" (row 10) but *by construction*: the hold raises no `pause` at all, so nothing can stop the bed. This is the whole reason the mode exists | the same park, minus the emit. `held` is **re-derived every frame** (never latched — a latch would have to be cleared at every site that re-anchors the clock: ten `originMs` writes today) and published on `getStatus().held`; the audio driver silences the two **playhead**-clocked containers on it, exactly as it silences the bed on `showEnded` |
| 11 | **Document edit of the BOUND doc** (Length lowered, `O` at the playhead, fps changed) | conditionally jumps + emits `pause` | **DOES NOT MOVE** | `clampPlayheadIntoDoc` never touches `showOriginMs` |
| 11b | **Document edit of the GLOBAL doc while a SCENE is bound** (`setData`'s guard does *not* run — `activeTimeline` is the scene's) | unaffected | **RE-ANCHORED INTO THE NEW REGION, SILENTLY** — no intent, no pulse, no phantom recall. ⚠ **But it is audible:** dropping the global Length 300 → 60 while `showTime` is at 300 **is** a −240 s move — the driver reads it as a seek and **the bed hard-cuts**; if the new region has already ended it *stops* (row 9) | `setGlobalDoc` re-anchors into `[globalStart, globalEnd)` in the same call, deterministically, and **never synthesises a transport event** |
| 12 | **Play from the parked end** | restarts the bound doc | **restarts the SHOW clock iff `showAtEndBound()`** | `setPlaying(true)` **and** App's `play` intent handler — **both**. A `play` arriving while `playing` is already true never reaches `setPlaying()`, and an FSM hopping between *looping* scenes keeps `playing` true forever; without the second site a show that ran out its global Length has a **permanently dead bed** and nothing says so |
| 13 | **Underrun** (Play at 0 on a doc whose in-point is 5 s) | jumps *forward* to the **BOUND** doc's in-point | its **own** underrun test, against `globalStart` — **a scene's in-point cannot drag the show clock** | a parallel `if (s < ga)` branch in the show clock |
| 14 | **Pause / resume** | frozen / seamless | **identical treatment on `showOriginMs`** — the paused hold runs every frame and is what keeps the anchor live | ⚠ `setPlaying` early-returns when unchanged: never put show-clock logic where that guard can skip it |
| 15 | **Project open** | resets | **RESET to `globalStart`** | `applyProjectData` passes `{transport:'restart', showClock:'reset'}` (rows 4/15/16 all reach `swap(..., 'restart')` and cannot be told apart *inside* `swap` — the caller says which it is) |
| 16 | **`handleCreateState`** | resets | **NEVER RESET** — a recall-shaped event: you drop into author mode on a new state and the bed keeps playing | `swap`'s default `showClock:'preserve'` ⇒ the call site does not change |
| 17 | **Mirror-window slew / snap** (projector) | slews / snaps | **TOLD, NOT DERIVED — then INTERPOLATED.** The bridge carries `showTime` (`{playing, playhead, showTime}`); each message re-anchors `showOriginMs` (`setExternalShowTime`), and between messages the mirror interpolates `showTime = (now − showOriginMs) / 1000` so a 60 fps effect surface does not judder at the bridge's ~30 Hz. **No clamp, no wrap, no end-stop, no intent** — the main window already applied every row above and sent the answer | the show-clock **rules** stay inside one `if (!external)` (**not** `!external \|\| hapLocal`); the mirror arm is the `else if (playing)` beside it, plus `setExternalShowTime`, which is a no-op in the main window. The audio driver still runs in the main window only. *(Corrected 2026-12-05: this row used to say "not computed at all" and that the bridge streams only `{playing, playhead}` — true before generative surfaces read `showTime` on the projector; found stale by the multi-machine-sync audit.)* |
| 18 | **`start()`** | init | init `showOriginMs` alongside `originMs` | mind the `if (!raf)` guard |
| 19 | **The `loop` intent** (an FSM `setLoop` entry action, or the Loop button) | unaffected | **does not move — but it flips the show clock between row 8 (WRAP: the bed restarts every lap) and row 9 (PARK: the bed stops)** | falls out of the `setGlobalDoc` push. `globalDoc.loop` is a **live input** to the show clock, and an unattended FSM can reach it |
| 20 | **New Project** | **RESET to `globalStart`** | **RESET to `globalStart`** — the show clock must not keep running into a project that no longer exists | `resetToNewProject` clears `activeSceneId` + the state machine and re-binds the engine to the global pool: `swap(GLOBAL_POOL, timeline, {transport:'restart', showClock:'reset'})`. ⚠ **The bare `showSeek` this replaces moved ONE clock and left the binding on a scene that no longer exists** — the engine stayed on the departed scene's pool, `handleTimelineChange` mapped every edit over an empty `scenes` array (silently discarded), and the mixer locked its seek on a phantom `activeSceneId` |

Rationale for every row (and the design calls behind it) lives in
[`docs/archive/superpowers/plans/2026-07-12-audio-scoping-wave-b.md`](archive/superpowers/plans/2026-07-12-audio-scoping-wave-b.md), Task 2.

### Engine API (`services/timeline.ts`)

| Method | Purpose |
|---|---|
| `setGlobalDoc(t)` | App pushes the **global** timeline (the engine's `data` is always the *bound* doc). Also re-anchors `showTime` into the new `[start, end)` — silently (row 11b). |
| `getShowTime()` | the show clock, in seconds. In a mirror window it is the main window's value, received over the bridge and interpolated between messages (row 17). |
| `getGlobalStart()` / `getGlobalEnd()` | the show's playable range. |
| `isShowAtEndBound()` | the show clock is **parked** at the global end (loop off). A driver reconciling against `showTime` **must** check this. |
| `isBoundHeld()` | the **bound** doc is holding its last frame (`Timeline.holdAtEnd`) while the transport runs on. Same contract as the row above, on the other clock: reconcile against `playhead` and you **must** check this. Surfaced as `getStatus().held`, and as `SmContext.held` for `SmTransition.requireEnd`. |
| `showSeek(sec)` | move the show clock explicitly (Stop, project open, New Project). No-op when `external`. |

## State-machine control layer (v0.12.0)

An always-present FSM (`Timeline.stateMachine`, kept outside `layers[]`/`clips[]` so video logic is
untouched) that can drive transport. It is **disabled by default**; enable it from the state lane or
the toolbar.

- **Model:** named `SmState`s with `entry` actions (play/pause/stop/seek/setLoop/jumpMarker) and
  `SmTransition`s whose `SmTrigger` fires on `manual`, `afterDelay`, `atTime`, `onMarker`, `onClipEnd`,
  or `onTimelineEnd` (the bound timeline reaching its end while playing and not looping — a loop wrap
  does **not** fire it). Note `onClipEnd` **never fires for a clip that runs to the end of the
  timeline**: the end-stop parks the playhead *inside* that clip (see above), so no gap ever opens on
  it; use `onTimelineEnd` for "the show finished". Author it in the **Edit logic** modal
  (`StateGraphEditor`): drag state nodes, use a node's *link* to connect, set the initial (star), edit
  entry actions and triggers in the inspector.
- **Runtime (`services/stateMachine.ts`):** the engine calls `fsm.tick()` once per frame **main window
  only**. It (re)initializes on the `enabled` rising edge or when the current state vanishes (so editing
  the graph while running doesn't reset it), then evaluates the current state's outgoing transitions in
  order, firing **at most one per frame**. Crossings use a `prev→cur` window that handles loop/seek
  wraps; `seek()` resyncs `prevPlayhead` so a deliberate jump doesn't fire every intermediate trigger.
- **Single transport writer:** entry actions emit `TransportIntent`s; the engine **never** sets its own
  `playing`. `App.subscribeIntent` maps them to `setIsVideoPlaying` / `engine.seek` / `setTimeline`
  (loop), and the existing `setPlaying` effect drives the engine — so App stays the one source of truth
  and the FSM-driven changes show in the UI play button and bridge to mirrors for free.
- **State lane:** shows the live current state (render-free via `subscribeSmState`) and **manual-trigger
  buttons** for the current state's manual transitions; `atTime` transitions appear as diamonds.

## Interactions

- **Drop** a video or image file onto a lane — or **right-click an empty part of a lane ▸ Add clip ▸
  Video / Image** and pick one — to create a clip at that time. **Either way the file is imported:**
  copied into the project's `assets/` and listed in the **Media** library, so it travels with the
  project folder. A video lands at its real length, an image at 5 s. Picking a file that is already in
  the project adds the clip without copying it again. On v0.33.6 and earlier, *picking* linked the file
  where it lay instead — no Media entry, and a show copied to another machine arrived with that clip
  missing; add that file to the lane again (drop it, or pick it) to bring it into the project, then
  delete the old clip.
- **Audio lanes** (`Timeline.audio`) behave like clip lanes: drop an audio file to place a clip, drag to
  move, drag an edge to trim, blade to split, snap to the same guides — plus **fadeIn / fadeOut corner
  handles** (drag the top corners of a clip) and a waveform. A clip past the **Length** raises the ruler's
  **overrun badge** (audio never extends Length by itself); one click sets Length to the content end.
  Selecting a clip drives the Audio Bed panel's clip inspector.
- **Select tool (V):** drag a clip body to move; drag its left/right edge to trim. Magnetic snapping
  (toggle **S/N**) aligns to clip edges, the playhead, markers, the in/out range and track start, with
  a live guide.
- **Blade tool (B):** click a clip to split it at the cursor; **C** blades at the playhead.
- **Tracks:** mute (M), solo (S), lock (L, blocks edits/drops on that lane), show-hide eye, cycle color,
  drag the grip to reorder, drag the header's bottom edge to resize height. **Order is depth:** the top
  track is front-most in the Program composite and the bottom one sits behind everything, so **+ Track**
  adds on top — what you just added is what you see. A reorder drags live and commits once on release.
- **Adding a track: `+ Track ▾`** on the toolbar, which never scrolls away. The button adds a **video**
  track in one click; the caret opens every kind — **Automation…** (then pick the parameter), **OSC**,
  **Colour** (over a light group), **Audio** (plays with this timeline) and **Bed** (rides the show
  clock). **Right-click anywhere on the timeline** for the same menu at the pointer — a track header,
  a curve, a colour row, an audio lane, the empty space below the last track. An entry that cannot be
  used right now is **shown greyed with the reason** rather than hidden, so the thing you are looking
  for is never simply missing.

  The one surface that answers differently is a **video lane's empty body**, where right-click means
  *add a clip here, at this time* and offers the content sources instead; **Add a track ▸** at the
  bottom of that picker leads to the same menu.
- **Automation keys:** drag a diamond to move it (shift = value only, alt = time only), double-click
  to edit its value, time and **ease**, right-click to delete. An ease of **bezier** gives the key two
  **handles**: select the key and drag them to shape that segment. They are bounded to the segment, so
  moving either end keeps the shape you drew, and a double-click resets a handle. A segment whose ends
  hold the same value has no handles — there is nothing for an ease to move.
  The ease list also holds the **named eases**: sine, quad, cubic, quart, quint, expo, circ and back,
  each as *in* (starts slowly), *out* (arrives slowly) and *in-out*, plus **elastic** and **bounce**.
  Back and elastic go past the next key's value before settling on it. To adjust a named ease, pick
  it and then pick **bezier**: the handles start on that ease's shape (elastic and bounce have no
  handle shape). Colour keys and lighting keys offer the same list.
- **Choosing an ease:** the ease opens a **picker of small curve drawings** rather than a list of
  names: *linear*, *hold* and *bezier* on top, then one row per family with columns *in*, *out* and
  *in-out*. The faint lines in each drawing mark the start and end values, so back and elastic show
  where they go past them. On an automation curve, **hovering a drawing previews it on the lane** and
  nothing changes until you click; on a colour row the hover previews on the colour strip.
- **Reading a key's ease:** every key (on a curve, a colour row or a lighting clip) is drawn in two
  halves, as in After Effects. The **right half** is the ease that *leaves* the key, the **left half**
  the ease that *arrives* at it (the previous key's):

  | Shape | Ease |
  |---|---|
  | ◆ point | linear |
  | ■ square | hold (steps, no fade) |
  | ● round | bezier and the in / out / in-out eases |
  | ▷◁ wedge | back, elastic, bounce (they go past the target value) |

  A half with no segment behind it (before the first key, after the last) is drawn faint. Hovering a
  key also prints its ease next to its value and time.
- **Selecting keys.** A click selects one key and drops the rest. To select several, on any mix of
  curves, colour rows and lighting clips:
  - **Ctrl-click** a key to add it to the selection, or take it out again;
  - **drag a box** starting on an empty part of a curve or colour row: every key inside it is
    selected, across lanes. Hold **Shift** (or Ctrl) as you start the box to add to the selection.

  A click on an empty part of a curve or colour row still moves the playhead there (on release) and
  also clears the selection. Selected keys are drawn highlighted.
- **Editing the selected keys: E.** Press **E** with the pointer over the timeline:
  - **one key selected:** opens its parameters without having to double-click it: value, time and
    ease on a curve; the colour panel on a colour key; the ease picker on a lighting key;
  - **several keys selected:** opens the ease picker for all of them at once, next to the last key
    you selected. Its header says how many keys it will change; a picked ease applies to every
    one, and a single **Undo** takes it back. When the keys already share an ease it is marked;
    when they differ, none is.

  With no key selected, E says so. E can be rebound in the shortcut editor (*Edit selected keyframe*).
- **Markers:** **M** adds at the playhead; click a marker to seek, Alt/right-click to delete,
  double-click to edit its note.
- **Range:** **I/O** (or the toolbar **Set In**/**Set Out** buttons) set the timeline in/out points,
  shown as a band on the ruler whose edges are also **draggable**.

### Keyboard shortcuts

Scoped to when the timeline panel is hovered/focused, suppressed while typing in an input.

| Key | Action | Key | Action |
|-----|--------|-----|--------|
| Space | play/pause | M | add marker |
| L / K / J | play / pause / (pause; no reverse yet) | I / O | set in / out |
| B / V | blade / select tool | Delete | ripple-delete (Shift = lift) |
| S / N | toggle snapping | + / − / wheel | zoom in / out |
| C | blade at playhead | Home / End | seek start / content end |
| F | maximize / restore | Shift+L | toggle loop region |
| E | edit the selected keyframe(s) | Ctrl-click key | add / remove from selection |
| Shift+wheel | horizontal scroll | middle-drag | pan both axes |

## Tracking takes (v0.14.0)

A special **tracking lane** (`VideoLayer.kind:'tracking'`) holds recorded LiDAR-blob **takes** instead
of video. The engine's `frame()` loop skips `kind:'tracking'` layers and `setData` skips `.lblob`
clips — replay is handled by a separate `trackingPlayback` service (the engine stays decoupled from
the tracking store). Takes are recorded from the **Tracking Takes** dock panel (or **Ctrl+Alt+R**),
dragged onto the lane as `kind:'tracking'` clips (rendered with a `BlobSparkline` instead of a
Filmstrip), and replayed into the tracking store as the playhead crosses them. The timeline owns the
PLACEMENT, not the capture. Full design in [TRACKING_TAKES.md](TRACKING_TAKES.md); takes are also
listed in the [asset library](ASSETS.md).

<!-- audience:contributor -->

## Verify

`npx tsc --noEmit` → `npm run build` → launch `env -u ELECTRON_RUN_AS_NODE npm run dev`, open the
**Timeline** dock tab. Drop a clip, check thumbnails, exercise blade/snap, resize/reorder tracks, add
markers, and confirm the `HH:MM:SS:FF` readout. Scope check: mute a track and confirm the projector
still shows it (engine unchanged). Save → reload to confirm new fields persist and old projects default
cleanly.

v0.12.0 checks: wheel-zoom toward the cursor (time under cursor stays put), Shift+wheel scroll,
middle-drag pan; **F** maximize and dock resize. Wave A checks: play to `Length` with **Loop off** and
confirm the playhead **stops and holds on the last frame** (no cut to black), pressing Play again
restarts from the in-point; toggle **loop** with **no** in/out region and confirm it wraps the whole
timeline on first press, then set a region and confirm it wraps that instead (projector/Scene stay in
sync); a project with content past its `Length` loads with `Length` raised to the content end. State
machine: build e.g. *Idle →(manual)→ Play →(atTime)→ Pause →(afterDelay)→ Play*, enable it, and confirm
the transport obeys the graph, the lane's current-state readout updates, the toolbar play button
reflects FSM-driven changes, and disabling reverts to manual. Confirm `onTimelineEnd` fires a
transition when the timeline ends (Loop off) and does **not** fire on a loop wrap.
