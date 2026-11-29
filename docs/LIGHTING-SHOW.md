# ArtLux — Encoding a light show

How movement is authored, stored and replayed for **DMX fixtures** (moving heads, washes, beams).
Fixture profiles themselves are [FIXTURE-LIBRARY.md](FIXTURE-LIBRARY.md); this is what makes them move.

## The problem

Forty heads with twenty channels each is 800 parameters. Nobody draws 800 curves. A console solves
this by encoding an **effect** — a form, spread across an ordered selection by a phase — and storing
the *generator plus the spread*, not the result.

ArtLux has something no console has: a real NLE timeline. So a light show here is

> a fixture-agnostic **movement**, instanced onto an ordered **group** by a timeline **clip** that
> spreads it in time.

A clip can play that movement from **three sources**, and they exist because each answers a question
the others cannot:

| Source | What it is | Where it comes from |
|---|---|---|
| **take** | a *recording* of a busk | you moved the rig with your hands |
| **effect** | a *generator* — form, role, centre, amplitude, period | you described a shape |
| **sequence** | *authored* pose keys — "at 0 s the group looks like THIS, at 4 s like THAT, ease between" | you built it, key by key |

The sequence is the one you can edit, and the gap it filled is the most ordinary request in lighting:
a show could be busked or phased but, until pose keys, never **authored**. Where a project carries
more than one, resolution order is **sequence → take → effect** — the authored thing is the one the
operator most recently meant.

## Role space — the decision everything else rests on

A take stores values by **what a channel means** (`pan`, `tilt`, `dimmer`), never by channel number,
and **pan/tilt are in degrees**.

That is what makes a take assignable to a group at all — the fixtures need not be the same model. It
is also what makes a show survive a rig change: a movement recorded on a 540° head replays as the
same *angle* on a 630° head, not the same fraction of travel. Consoles call this **head morphing**.

The conversion from role space to a specific fixture's channel value happens in `channelValue()`
([profilePack.ts](../src/renderer/services/profilePack.ts)), using that fixture's own declared range.

## The pieces

| Type | What it is |
|---|---|
| `LightingTake` | recorded movement: `parts[]`, each `{ channels: Partial<Record<ChannelRole, Keyframe[]>> }` |
| `LightingEffect` | a *generated* movement — form, role, centre, amplitude, period. No recording behind it |
| `LightingSequence` | authored `keys: LightingKey[]` — one **pose per slot** of the group at each moment |
| `LightingPose` | `Partial<Record<ChannelRole, number>>` — **sparse**: an absent role is not driven |
| `NamedPose` | a named reusable pose on `ProjectData.lightingPoses`. The one atom keys and cues share |
| `LightingClip` | a `VideoClip` with `kind: 'lighting'`: which take/effect/sequence, onto which group, with what spread |
| lighting lane | `VideoLayer` with `kind: 'lighting'` |

### One curve format in the app

A take part stores the **same `Keyframe`** an automation lane stores — not a sampled `{t[], v[]}`
polyline. So a take is sampled by the same O(1) cursor sampler, can carry hold/bezier segments, and
can be drawn by the same editor. Values stay in the **role's own unit** (degrees for pan/tilt, 0..1
otherwise), which is exactly what `Keyframe.v`'s "the target's native units" already meant.

`LightingCurve` (the old `{t[], v[]}`) survives as **read-only legacy**: the normalizer converts one
on load, and nothing writes it. That is invariant-guarded — reintroducing a second curve format is
the failure this replaced.

### Parts, and why a take is a list

A take with **one** part is a single movement fanned across however many fixtures the clip targets.
A take with **eight** is a recorded eight-fixture chase, kept intact. Part *i* drives fixture *i* of
the group, wrapping. One format covers both.

### The spread is the effect engine

[lightingTake.ts](../src/renderer/services/lightingTake.ts) `phaseOffset()` delays fixture *i* by:

| mode | behaviour |
|---|---|
| `spread` | linear — `phase × i`. A chase or a wave |
| `wing` | mirrored outward from the centre in *N* wings. The symmetric look |
| `block` | fixtures move in *N* blocks, in step within each block |
| `random` | stable per index, so the "random" spread is identical every playback — a show must repeat |

Plus `mirror` (flips pan about its centre for the back half of the group), `scale` and `offset`.

**Group order is the spread axis.** Nothing in the lighting path ever sorts a group — the order the
operator built is the order the wave travels in, exactly as a console's selection order is.

## Pose keys — authoring a look

A `LightingSequence` is a list of moments. Each `LightingKey` carries `t`, one `LightingPose` per
**slot** of the target group (same index-wraps axis a take's `parts` use), an optional easing `curve`
plus `roleCurves` for per-role overrides, and an optional `name` — which is a cue label, and belongs
here.

**One slot means the whole group.** A forty-head unison look costs one entry, not forty, and stays
assignable to a group of a different size. `poseForGroup()` collapses to one slot whenever every
fixture agrees, so this is the normal case rather than an optimisation you have to reach for.

### The sampling rule is per-role and sparse

> To sample role R at time t, use the nearest keys before and after **that carry R**.

Every consequence is deliberate: a role in exactly one key is constant, a role in **no** key is not
driven at all. So "fade the dimmer up over 4 s while the pan holds" is two keys and no filler; a
movement-only sequence still leaves colour alone (preserving the layering that `sampleRole`
returning `undefined` exists to protect); and a take is simply the degenerate case where every
role's keys happen to be dense.

That also makes **removing** a role from a key a distinct verb from **zeroing** it: an unmentioned
role interpolates *across* the key, a zeroed one drags the curve to black.

### Compiled on edit, never resolved in the frame loop

Evaluated live, "the nearest keys that carry this role" is a scan over every key, per fixture, per
role, per frame — allocation and search on the exact hot path `lightingOverlay` exists to keep clean.
So [lightingSequence.ts](../src/renderer/services/lightingSequence.ts) applies the rule **once**, on
edit and on load, into per-slot/per-role `Keyframe[]`; the frame loop only ever calls `sampleLane` on
a plain array that is already correct. Invariant-guarded.

The cache is a **`WeakMap` on the sequence object**. State here is immutable, so a changed sequence
misses the cache and recompiles *by construction* — there is no revision counter to forget to bump,
and a dropped sequence is collected along with its compilation. It is keyed on the pose library too,
so editing a `NamedPose` cannot leave a key that references it frozen on the old look.

### `poseRef` — a key that plays a library pose

A key may name a `NamedPose` instead of inlining slots. **Inline wins** where both exist, and an
**unresolved ref drives nothing** — never a fallback to a plausible other look, the same rule
`fixtureFootprint` follows by returning 0 for an unresolved profile.

The consequence for editing: a `poseRef` key is **not** editable slot-by-slot on the clip, because
inline slots win and writing them would silently promote the key off the look it was sharing with
four other scenes. The inspector says so rather than doing it.

## Precedence

```
profile default  <  authored Fixture.dmx  <  LIGHTING CLIP  <  POSE CUE  <  automation lane  <  live override
```

A clip ranks **below** a hand-drawn automation lane deliberately: it matches the rule the rest of the
app already follows ("a lane always wins"), so there is one precedence story across audio, surfaces
and fixtures. Enforced in exactly one place — the packer asks `automationOverlay.owns(path)`
before consulting the lighting overlay.

The top rung is a **fader under your hand right now** — [livePreview](../src/renderer/services/livePreview.ts),
the render-free channel the channel strip writes while you drag. It sits above a running clip on purpose:
grabbing Pan during a show must aim the head, not lose to whatever is playing. An entry retires the moment
the released value is committed, so the layer never outlives the hand.

**A pose cue sits between the clip and the lane**, and the two obvious alternatives are both wrong.
Putting it on top would break "a lane always wins"; and the top layer means something specific —
`livePreview`, the render-free channel a fader drag writes to, which a cue fired by the scheduler at
3 a.m. with nobody in the building is not. Between clip and lane is what the console model and this
codebase's own rule both say: a fired cue beats a clip that happens to be running, an explicitly
drawn lane still beats the cue, and your hand on a fader beats everything. Invariant-guarded.

Within the lighting layer, overlapping clips merge **HTP for intensity-like roles** (dimmer, colour
emitters) and **LTP for everything else**. Two clips raising a dimmer should not fight; two clips
aiming a head must not average into a position neither asked for.

<!-- audience:contributor -->

## Why a separate overlay

[lightingOverlay.ts](../src/renderer/services/lightingOverlay.ts) is a nested map keyed by fixture and
role, double-buffered and rewritten each frame — not dot-paths like
[automationOverlay](../src/renderer/services/automationOverlay.ts). A clip addresses a whole group by
role; writing forty fixtures × twenty roles as freshly-built path strings every frame would be pure
garbage generation on the hot path.

<!-- audience:operator -->

## Playback

[lightingPlayback.ts](../src/renderer/services/lightingPlayback.ts) subscribes to the engine playhead
**every frame, even while paused**, so scrubbing moves the rig — a show is authored by dragging the
playhead and watching. It publishes one empty frame when the last clip ends, so the rig *releases*
back to its authored values instead of latching on the final pose.

A take shorter than its clip **repeats**, which is what makes a two-second movement usable as a
thirty-second look — and is required anyway, since a phase-delayed fixture is sampled past the end.

**With the native engine** (on by default on Windows), the engine evaluates the same show itself — every lighting
clip's roles (takes, generated effects, pose sequences, the spread, scale, offset and mirror, HTP against LTP
across clips) and every colour lane — from the playhead, with a port of these players
([engine light.rs](../engine/artlux-engine/src/light.rs)) — and then **solves every light's DMX itself**:
through the fixture's profile and mode, with the same colour solve (an RGB(W…) mix, a CMY head's flags, a
tuneable-white head's temperature, a colour wheel's nearest slot) and the same precedence stack as below
([engine lightpack.rs](../engine/artlux-engine/src/lightpack.rs)). Those are the bytes it puts on the wire. A
fired pose cue, a fader under your hand and an automation lane on a light's channel still come from the app
(they are events, not time), and they land in the same place in the stack. Every frame, the engine **checks**
its answer against the app's and the machine log says `lighting: differs` or `light bytes: differs` if the two
ever disagree. `test:light-eval-parity` and `test:light-pack-parity` hold them together offline, on the app's
own code and every mode of the fixture library; `test:light-show-parity` and `test:light-bytes` do it on a
playing show.

A mixed colour is solved at 1/255 steps of linear colour, with or without the engine. That is fine enough to be
invisible, and it means the same playhead always puts the same bytes on the wire, whatever played before.

## Pose cues — firing a look with no timeline involved

Keyframes are the **storage** of a light show: scrubbable, seekable, spreadable. What they cannot do
is fire a named look from *outside* a timeline — from the cue grid, the show-control tablet, an OSC
GO, or a state's entry action. `Cue.lighting?: LightingCueEntry[]` is that, and it works because both
models share one atom: **a pose**. Keys are the storage, cues are the invocation.

```ts
LightingCueEntry { poseId; groupId; fadeSec?; transition? }
```

[lightingCue.ts](../src/renderer/services/lightingCue.ts) is **render-free** like every other overlay
here: the fade animates at frame rate by being *sampled*, not by pushing React state. Its semantics,
each hand-checked:

- **fade from held** — a cue fades from whatever the fixture is *currently* showing, not from the
  profile default;
- **re-target** — firing a second cue at the same group while the first is mid-fade re-aims from the
  live value rather than snapping;
- **slot wrap** — a 2-slot pose on a 6-head group repeats, as everywhere else;
- **an unresolved `poseId` or `groupId` drives nothing** — no substitute look;
- **clear is a release**, not a write of zeros: the layer stops contributing and the clip (or the
  authored `dmx`) is what shows again.

The arm is optional and additive, so an older build ignores it and still fires the cue's ordinary
`entries`.

## Aiming a head — the channel strip

Every verb below (Store Key, Save Pose, Record) captures **what the rig is doing right now**, so the one
control that changes it is worth a section of its own: the **Channels** section of the parameter column,
in *Venue & Rig* (the `3d` workbench) or *Mapping*. It is the selected head's real channel strip, drawn
from its profile — Pan and Tilt read in **degrees**, a gobo wheel reads *"Beam three dots"* rather than
0.42, and a 16-bit channel has 16-bit resolution under the thumb.

Three things about it that decide how a busk comes out:

- **It is LIVE.** The rig, the 3D scene and the take recorder all follow the fader *while you drag*, not
  when you let go. That is what makes aiming possible at all, and it is what makes a recorded sweep a
  movement rather than a jump — see [*Recording*](#recording).
- **It drives the whole selection, matched by ROLE.** Select four heads and one fader moves four heads.
  Pan is pan whatever the manufacturer named the channel, so a mixed selection works; and where both
  profiles declare a physical range the value travels in **degrees**, so a 540° head and a 230° head land
  on the same *angle* rather than the same fraction of travel. Same head-morphing rule as a take.
- **Only the release is an edit.** The drag writes a render-free live layer at the top of the precedence
  stack; the document is written once, on release. So one sweep is one undo step, and dragging a fader
  costs no React render.

The strip says how many lights it is reaching, so it cannot disagree with the recorder's *Arm* line.

### The cone — what you are aiming, drawn as a diagram

Every lit head in the 3D scene draws the outline a fixture datasheet prints: the apex at the **lens**,
the edges at the head's **beam angle**, the **optical axis**, and the **illumination boundary** where the
light lands. It is built from that head's live parameters, so it swings under Pan and Tilt and opens and
closes under **Zoom** as you drag — the same live layer the recorder samples feeds it.

The boundary is intersected with the floor **ray by ray**, which is why it is a circle under a vertical
beam and a true ellipse under a tilted one, and why a beam aimed at nothing draws a clean cone in the air
at its nominal throw rather than a pair of lines running off to the horizon.

Two limits, both deliberate:

- **The selected heads get the whole diagram**; every other lit head keeps just its boundary, so a
  forty-head rig stays readable while the one you are aiming stands out.
- **It is separate from Haze, and from the volumetric cone.** Haze is how the room will LOOK — at 0 there
  is no shaft of light, exactly as a venue without a hazer looks. The diagram is where a head is AIMED,
  which is precisely what you need in that venue. Turn it off in **Lighting ▸ Beam cones**.

The two representations also have completely different costs, which is why only one of them is capped —
see [*The beam budget*](#the-beam-budget) below.

## Driving one fixture — the super track

A pose key stores *a look across a group at a moment*. Sometimes what you want is the other thing
entirely: **this head's parameters, each on its own curve** — pan sweeping while the dimmer holds and
the zoom ramps. That is the **fixture track**.

Select a light and it gets a track of its own on the timeline, carrying **every parameter of the mode
it is patched in** — not only the ones you have already touched. A parameter you cannot see is a
parameter you do not know you have, so a Martin MAC 250 Beam in 16-bit arrives as eleven rows, grouped
the way you read a fixture:

```
▾ Head 1   ⧉11          Martin MAC 250 Beam · 16-Bit · ch 1–13 · 1 keyed      @ timeline
    ▾ INTENSITY   1
        Dimmer                60 %        ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
    ▾ POSITION    3
        Pan            312 °   ◆━━━━━━━◆              ◆━━━━━━━◆
        Tilt                  45 °        ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
        Pan/Tilt Speed        Slow        ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈
    ▸ COLOUR      3
    ▸ BEAM        2
    ▸ GOBO        1
    ▸ OTHER       1
```

A row with a curve is an ordinary automation lane — same gutter, same live readout, same editor, so
everything you already know about a keyframe applies. A row **without** one shows what the fixture is
parked at right now (a wheel reads *Eclipse*, never `0.42`) and a **+** that starts a curve there,
holding that same value — so creating it changes nothing about what the rig is doing until you move a
key.

**The filter (⧉) narrows the track to the parameters that actually carry keyframes**, and back again.
A patched mode can run to forty-one channels; once a look is authored, four of them are the show and
the rest are scenery. Go looking in *all*, work in *keyed*.

### Recording a move with the fader

You do not have to place keys by hand. In the **Channels** section, above the faders, is
**Record fader moves as keyframes**. Arm it and it turns red; from then on, releasing any fader lands
a keyframe at the playhead on that channel's row, creating the row's curve if it does not exist yet.
It records **every selected light**, matched by role and carried in degrees, so one move keys the whole
selection — and one fader move is one undo.

It is deliberately a **mode**, not always on. Half of what a fader is for is *looking*: sweeping the pan
to find the wall, running the dimmer up to see where the beam lands, putting it back. Recording that
would fill a show with keys nobody meant, and you would not notice until it ran. Disarmed, a fader
changes the fixture and records nothing.

The arm never survives a restart or opening another project — an install that came up recording would
quietly rewrite a show nobody opened to edit.

### Colouring a fixture — the Colour row

The COLOUR section of a fixture track leads with a **Colour** row, above the individual emitter rows
it speaks for. A colour is one decision; three or four unrelated `0..1` rows are not.

| | |
|---|---|
| **The swatch** | what this fixture is making **right now** — it follows the rig, including colour coming from a clip or a cue |
| **`+`** | starts a colour on this fixture at the playhead, holding the colour it is already making. Creating it changes nothing |
| **The strip** | the authored colour along the timeline, drawn through the same sampler that plays it. What you see is what the rig does |
| **A diamond** | a colour key. **Drag it to move it in time** (hold shift to ignore snapping), click it to edit and to seek there; double-click the strip to add one holding whatever was already there. A key cannot pass its neighbours |
| **`✕`** | removes the lane. The fixture keeps the colour authored on its own channels |

**The control is the fixture's, not a choice.** A head with red, green and blue gets a picker; a
tuneable-white head gets **Warm ↔ Cold** and no hue at all, because it cannot make one; a colour-wheel
head gets its slots; a fixture with no colour channel has no row. The label beside the swatch says
which — `RGBW`, `CW/WW`, `CMY`, `Wheel`.

Under the picker, the row prints **what each emitter will actually be driven at**, and if the colour
is outside what the fixture can reach it shows the nearest colour it *can* make, next to the one you
asked for. An unreachable colour must never look authored.

**Ease and Path are different questions.** *Ease* is how fast the fade moves — `linear`, `hold`,
`bezier`, the same vocabulary every curve in the app uses. *Path* is which colours it moves
**through**: `oklab` changes at the most even perceived rate and is the default, `hsv` travels round
the wheel (the chase look), and `rgb` goes in a straight line, which washes complementary pairs — red
to cyan — out through white. A temperature has no Path: warm↔cold is a line, and there is nothing to
route around.

⚠ **A curve on a single colour channel still wins**, and the row says so. Start one on the Red row
and red leaves the Colour row's control — a lane aimed at one channel is the more specific
instruction. Both directions are reported, because a rig that ignores you with no explanation is the
failure this whole area keeps producing:

- an emitter row the Colour row is driving reads **▲ Colour**, so a row that never moves says why;
- the Colour row itself shows **▲ N shadowed** when a curve is beating it. Click it and it names the
  channel and offers **Take back**, which deletes that curve so the colour drives it again — undo
  restores it. A curve living on the **Global** document is named but not removable from inside a
  scene, the same rule its own lane follows.

Taking back *deletes* the curve rather than folding it in, and that is deliberate: there is no way to
turn an arbitrary per-channel curve into a colour without inventing values nobody authored.

### Named colours — the house red

The key editor carries the project's **palette**: a row of swatches, and a **+** that saves the
colour you are looking at under a name. Click a swatch and the key **follows** that colour — retune
the named colour and every key using it retunes with it, which is the only reason a palette is worth
having over copying a hex around. A named colour lives on the project, beside the pose library, so a
colour used in five scenes is stored once.

**Detach** copies the colour onto that key alone, so editing it stops affecting the others. It is an
explicit verb because the alternative is a trap: editing a key that follows a palette colour would
otherwise have to choose silently between changing every other key that uses it and quietly promoting
this one off the palette. (`poseRef` documents the same choice.)

⚠ **A key whose named colour is missing drives nothing** — it does not fall back to a plausible
substitute. Its diamond is drawn hollow and says so, and the fixture keeps whatever it was doing.
That is the same rule an unresolved `poseRef` follows, for the same reason: a project opened without
its palette must go quiet rather than quietly perform a different show.

### Colouring a whole GROUP

**+ Track ▾ ▸ Colour** on the timeline toolbar offers the light groups; picking one gives the group its
own colour row, named after it, sitting outside the fixture tracks because it belongs to no single
head. One group, one lane.

**Order is the spread axis**, exactly as it is for a lighting clip. The row carries a **phase** in
seconds: `0` is unison, `0.2` walks the colour along the group a fifth of a second at a time, and a
**negative** phase runs the chase backwards. It is the same `phaseOffset` a clip uses — wing, block
and random included — so a colour chase and a movement chase cannot disagree about what "0.2 s per
head" means.

**A mixed group is the normal case.** Three RGBW washes and a tuneable-white key light in one group
get the **richest** control any member can use — a picker, here — and each head then realises the
colour with its own emitters: the washes mix it, and the key light lands on the nearest point of its
warm-cold line. Offering the poorest common control instead would take a hue away from heads that
have one, for no better reason than that something beside them cannot follow.

The swatch shows what the group's **first** head is making.

### What a fixture track is not

Its time axis is **the timeline**, not a clip — the header says `@ timeline` to make that plain. It does
not slide when you move a clip, does not wrap, does not repeat and has no trim handles. Repeat, phase
spread, wing and mirror are **group** verbs and belong to a [lighting clip](#the-pieces); a fixture
track is one head, on the show's own clock.

## The authoring loop — Store Key

> select a light → place it in 3D → aim it → change its parameters → **Store Key**

Everything before the last step is fixture and 3D work. `Store Key` (the **3D** action bar, next to
*Save Pose* and *Record Lighting Take* — the same capture at three time scales: one instant, one named
instant, one stream) is the last step, and it asks one question: *what does the
group look like right now, and where on the timeline does that go?*

[lightingStoreKey.ts](../src/renderer/services/lightingStoreKey.ts) is **pure** — it decides, the
caller mutates — which is what makes the table below checkable with no timeline, no rig and no
running transport:

| Situation | What one press does |
|---|---|
| a lighting clip under the playhead | writes the key into its sequence, replacing a coincident one (within 1/30 s — a click cannot mean two keys) |
| a lighting lane but no clip there | creates the clip + a sequence, writes key 0 |
| no lighting lane at all | creates the lane too, then as above |

**It never silently does nothing.** *"I pressed it and nothing happened"* is the failure that table
exists to prevent; creating a lane is cheap and undoable, hunting for why a keypress was ignored is
not. The one refusal left is having **no lights selected** — a key for nobody is meaningless, and
inventing a target would be worse than declining. It also reuses an existing group whose membership
matches the selection *in that order*, so a second press does not mint "Group 2", "Group 3"…

Selection order is the show, here as everywhere in this document: nothing sorts.

⚠ **Store Key stores what you SEE, and phase will be applied again on playback.** The plan wanted to
invert each slot's offset when storing; that does not work, because inverting properly means writing
slot *i* at curve time `t − phase×i` — N keys at N times, not one key — so it does not round-trip
either. What ships instead is a warning. In practice you are busking when you store, and phase is
normally added after the looks exist.

### The ease between two keys

A selected key carries an **Ease** in the clip inspector: `linear`, `hold` (snap at the next key) or
`bezier` (ease in and out). It shapes the segment **starting** at that key, so the last key's ease is
inert — there is nothing after it to move towards.

⚠ Until 2026-09-25 this was **data only**: `LightingKey.curve` had existed since pose keys did, the
compiler had always honoured it, and nothing could set it — so every authored look eased linearly
whatever anyone wanted. A field that works and cannot be reached is indistinguishable from one that
does not work. (`roleCurves`, the per-role override beneath it — a dimmer that snaps while the pan
eases through the same key — is still data-only.)

## Editing a stored key

A diamond drawn on a lighting clip is a **button**. Clicking one selects the key, seeks the playhead
to it — the rig live-scrubs, so you see the look land on the fixtures — and the clip inspector grows
a **Key** section: one row per slot, *named after the group's fixture at that index*, with a number
input per role in **role units** (degrees for pan/tilt/zoom).

No display map here, unlike an automation lane: a pose already stores degrees.

Two things the shape of the data forced:

- the selection is keyed by **(clip, time), not index** — Store Key re-sorts `keys` on every insert,
  so an index would silently point at a different key;
- a `poseRef` key is not editable here (see above); it says so.

> The bug this found is why the invariant exists: every prop on that four-file chain is optional, so
> `Lane` drew the diamonds while `Timeline` never passed `onSelectKey` — and the typecheck was green
> over a diamond that did nothing. `a pose key drawn on a clip can be selected and edited` now
> asserts the whole chain.

## Using it

1. Timeline → **Lighting lane**.
2. **Right-click** the empty lane → a clip appears, already carrying a slow pan sine. (It is created
   with a generated movement on purpose: a clip that does nothing until you have recorded something
   is a dead end the first time anyone tries the feature.)
3. Select the clip → the inspector asks the four questions in order: *what moves* (generated form, a
   take, or a pose sequence), *who moves* (the group), *how it spreads* (phase, mode, mirror), *how
   much* (scale, offset). It also **names any role an automation lane is already winning**, so a clip
   that appears to do nothing explains itself instead of being debugged.

Or skip all of it and press **Store Key** — case 3 above builds the lane, the clip and the sequence
for you.

<!-- audience:contributor -->

## Verified

Four MAC 250s in one group, a sine on pan (centre 270°, swing ±120°, period 4 s), phase 1 s per head
— captured off real Art-Net from a headless run:

```
head pan ranges .................. 113, 113, 113, 113   (identical movement)
correlation vs head 1 ............ 0.00, -1.00, -0.00   (quarter-cycle spread, head 3 antiphase)
pan span ......................... DMX 71..184 = 150°..390°   (exactly the authored sweep)
```

The sampler itself has 30 hand-computed checks (curve interpolation, all five forms, every spread
mode, take wrap, scale/mirror, role masking, curve reduction) — see DEVELOPMENT.md → Testing for the
throwaway-script pattern. The pose layer added 19 more for the sparse per-role rule (a role skipping
a key and interpolating *across* it, per-role curve overrides, slot wrapping) and 18 for the cue
layer (slot wrap, fade-from-held, re-target, unresolved drives nothing, clear-as-release).

**The move to one curve format did not change the wire**: that same four-MAC capture was reproduced
after it, byte for byte — ranges `113,113,113,113`, correlation `-0.06, -1.00, 0.06`, span DMX
71..184. A hand-built legacy `{t,v}` project still replays too (DMX **210** on all four heads =
444.7° on a 540° head), which is what `LightingCurve`'s read-only survival buys.

A sequence was proved the same way, headless and with no UI: pan 150°→390° landed on **DMX 71..184**
with a phase stagger of `173/144/116/88` ≈ the 28.25 predicted. And a pose cue beating a running
clip, on the wire: `[71,71]` → fire → `[184,184]`.

<!-- audience:operator -->

## Recording

**Do it in Venue & Rig** (the `3d` context) — the workbench this loop was shaped around, because it is
where you can see the heads you are busking. Select them in the 3D scene, aim them, then use any of:

- the **Lighting Takes** dock panel — its *Arm* line tells you how many fixtures are armed before you
  commit, and it holds **✕ Cancel** for a take you want to throw away;
- **Record Lighting Take** on the action bar, which shows REC and an elapsed clock while capturing;
- **Ctrl+Shift+R**, from any workspace at all.

All three drive the same `services/lightingRecorder` singleton, so they cannot disagree about whether
it is armed, and all three commit through `services/takeRecorder`, so the finished take always lands in
the document you were recording into. The **status bar** carries a REC light naming that document
(`REC lighting → Act 2`); clicking it stops. The Lighting Takes panel is also in **Scenes & Cues**,
where a scene's own timeline is authored.

Select the fixtures first: *their selection order becomes the take*, and therefore the order any later
phase spread runs along. With nothing selected the recorder refuses and says why.

Capture is **independent of the transport** — you busk the look with the playhead stopped, press
stop, and the take appears in the panel's library ready to drag onto a lighting lane or pick in a
clip's *Source*. **Dropping it on the lane makes a clip as long as the take, playing it** — placed in the
nearest free space, never stacked on top of a clip already there, and with the target group filled in when
the answer is not a guess (a take has one part per head it was recorded from, so a light group of exactly
that size is the rig it came off). Otherwise the clip inspector's *"Pick a group"* line is what speaks: a
clip with no group is silent. It records the RESOLVED fixture signal (the packer's own output), so a take comes out
in the same role space it will be replayed in. Each take lists its length, its part count and **the
roles it actually carries** — which is not decoration; see the second bullet below.

Two things happen at stop, and both matter more than they look:

- **Every curve is fitted into editable keyframes** — see [the fitter](#the-fitter) below. A
  recording arrives as something you can grab and move, not a polyline you can only re-record.
- **A role that never moved is dropped.** This is the important one. Playback only writes the roles a
  take carries, so a take that recorded a *static* dimmer would pin that dimmer wherever it happened
  to be — and a movement-only clip would then silently fight a colour clip layered under it. A
  pan-only busk must yield a pan-only take, so clips compose the way a console's effects do.

### What a take captures

Movement, intensity and **the colour the fixture can actually make** — per emitter, not as an RGB
approximation of their sum:

| | |
|---|---|
| **Movement** | `pan` · `tilt` · `zoom`, in degrees, so a move recorded on a 540° head replays as the same *angle* on a 630° one |
| **Intensity** | `dimmer`, already folded with the shutter |
| **Colour** | every emitter the mode addresses — `red` `green` `blue` `white` `coldWhite` `warmWhite` `amber` `uv` `lime` `indigo` — plus `colorTemp` for a CCT fader |

Deliberately **not** captured: gobo, prism, focus, iris, frost, speed, macro and maintenance. A take is
movement and look, not the whole desk.

**A head is recorded in the colour model it actually has.** A fixture that *names* its emitters is
captured emitter by emitter; one that cannot is captured as the rendered RGB it resolves to:

- an **RGBW** head records `red 0.5` when its red channel is at half — not the 1.0 it *renders*, which
  includes the white channel's contribution;
- a **CW/WW** head records cold and warm, and **no** red/green/blue. There is nothing to record them
  from, and recording the tint as well would author the same colour twice: a replay brighter than the
  busk;
- a **CMY discharge head** has no red channel at all, so it records the RGB it reads back *through* its
  dichroic flags — and [the bridge](#precedence) writes it back through the same assignment. That round
  trip is why cyan/magenta/yellow are not captured directly.

Only emitters the **mode** addresses are recorded: a channel the fixture has but this personality does
not reach is not a colour the rig can make.

⚠ **Before 2026-09-25 only red/green/blue were captured**, so a busk on a tuneable-white rig stored a
move with no colour in it — the CW/WW values were folded into a tint that matched no channel on the
fixture, and the replay was silent. On an RGBW head it was worse than missing: `red` was recorded as
the *folded* value, so a replay lit the wrong emitters at the wrong levels. **Takes recorded before
that date still replay exactly as they did** — they simply carry fewer roles, and an absent role is
"not driven". Re-record a take if you want it to carry W/CW/WW.

Recording refuses to start while a lighting clip is already driving the rig, so a take can never be a
recording of its own replay. That refusal — and the "nothing was selected" one, and "nothing moved, so
there is no take" — arrive as **toasts**: a recorder you can arm from a keyboard shortcut in a
workspace with no visible record button cannot fail silently.

### A lighting take belongs to ONE timeline — and a LiDAR take does not

This asymmetry is deliberate, and the Lighting Takes panel names the document its list belongs to so you
meet it before it costs you anything.

A **LiDAR take is captured reality**: a `.lblob` recording of what the venue actually did, on disk, that
any scene in the show might legitimately replay. It goes into the **project's media library**, and you
can drop it on any timeline (docs/TRACKING_TAKES.md).

A **lighting take is authored performance**. It is a busk of *these* heads in *this* look, keyframe-
fitted and stored inline in the document you recorded it against — it is material for the show you are
writing, not a recording of the room. Making it project-global would put every rehearsal take of every
scene in one flat list, and the useful ones are the ones sitting next to the clips they belong to.

If you do want a busk in another scene: place it on a lighting clip here, then **Capture Scene** — the
clone carries the take with it. Recording the take against the scene you mean is the cheaper path.

### The fitter

[curveFit.ts](../src/renderer/services/curveFit.ts) — what a busk goes through on the way to becoming
editable.

The reducer that came before it was **Ramer–Douglas–Peucker**, whose metric is the vertical distance
to a straight **chord**. That is the right tool for a polyline and the wrong one for a movement: a
pan sine never straightens, so RDP keeps points in proportion to curvature ÷ ε and a three-minute
capture lands as ~1200 dumb points. You cannot tune that; you can only re-record it.

This fits **cubic segments** instead — Schneider's method (Graphics Gems, 1990): parameterise the
samples, least-squares the control points, reparameterise by Newton, recursively split at the worst
remaining error. The output is `Keyframe[]` **with bezier handles** — the same thing an automation
lane stores.

Two constraints shape all of it, and both come from `Keyframe`'s bezier being a **CSS-style timing
function**, not a free 2-D cubic (`p0=(0,0)`, `p3=(1,1)` in the segment's unit box, `cx` clamped to
`[0,1]` so x stays monotone and solvable; `cy` deliberately unclamped, which is how you get
overshoot):

- the fit is **constrained, not general** — we solve for the four handle numbers of that form;
- **one segment cannot hold an inflection**, so a full sine period needs a key at each extreme. That
  is what a human would draw anyway, which is why the split step exists rather than being an
  optimisation.

`epsilon` is `reductionEpsilon(role)` — **the role's own unit**, so a degree means a degree.
Tolerances were chosen by measurement, not feel: 1° of pan is 0.19% of a 540° head's travel, about
17 cm at a 10 m throw, and tightening to 0.25° doubles the file for nothing anyone can see.

Two things worth keeping if you touch it:

- **It scores itself the way the SAMPLER will read it** — invert `x(s) = u`, then read y, exactly as
  `automation.ts`'s `bezierEase` does. Scoring at the parameters the fit happened to land on is how
  the first version passed its own check while producing a curve that was **238° out on the wire**:
  least squares is free to choose an s per sample; the sampler is not.
- **It falls back to RDP at the depth cap** (24), so the result is never *worse* than the reducer it
  replaced. That fallback is also why a 180 s sine only reaches ~1.7× compression — correct, but not
  finished; see [plans/lighting-rework-status.md](../plans/lighting-rework-status.md).

Measured, not estimated: a 10 s sine fits in **17 keys**. The plan predicted ~6 — optimistic by ~3×.

### Verified

A triangle sweep recorded on one fixture, reduced to 4 points, then replayed across four fixtures
with 0.25 s of phase:

```
peak value ....................... 444.7°  444.7°  444.7°  444.7°   (identical)
peak time relative to fixture 0 ... 0.000s  0.250s  0.500s  0.750s   (exactly the phase, wrapping)
```

Plus reduction fidelity on a jittered 10 s pan sine: 600 samples → 66 points, worst error 0.98°.

<!-- audience:contributor -->

## What only running it found (2026-08-30)

The sampler's 30 hand-computed checks, the 19 for poses and the 18 for cues were all green, the invariant
guards were green, and the loop above was still unusable on a rig — because every one of those checks
starts from a take, and **the take was wrong before any of them saw it**.

- **Nothing implemented the top of the precedence stack.** The packer has named `live override` since
  lighting shipped and `lightingCue`'s header calls it "the render-free channel a fader drag writes to",
  but `livePreview` held one number: master brightness. `Slider` commits on pointer RELEASE — correctly,
  because a React write per drag tick re-renders the app and pushes an undo entry per tick — so **nothing
  moved until you let go**. Measured on the wire: a four-second pan drag produced ONE transition. And
  since the recorder samples the RESOLVED fixture signal, the take that came back was a step:
  `pan [[0.02,136.4],[5.68,136.4],[5.83,403.6],[10.11,403.6]]`.
- **The channel strip drove one head.** The Lighting Takes panel promised *"4 lights · selection order is
  the take"* and the recorder duly opened four parts — three of them empty, and a phase spread with
  nothing to spread along.
- **A take could not be dropped on a lighting lane.** The chip set `application/artlux-take` and its own
  tooltip said to drag it there; `Timeline.onDropFile` had a `tracking` branch and no `lighting` one, so
  the drop fell through to *"a take can't go on a video lane"* and vanished. A failed drop looks exactly
  like a missed one.
- **CMY was read off the additive emitter table.** A discharge head is a white lamp behind three dichroic
  flags and 0 means *flag out*, so every MAC-class fixture rendered BLACK in the 3D scene at full dimmer
  and `roleValue` published red/green/blue = 0 — which is what a busk records and a pose key stores. The
  colour half of a take on a CMY rig was not merely wrong, it was inverted. And there was no way back
  either: a take stores colour as RGB, a CMY head has no channel with role `red`, so a recorded colour
  move landed on such a rig as silence.

All four are guarded now, and `scripts/test-lighting-take.cjs` drives the loop against the real app and
reads the answer off Art-Net. What it measured after the fix, on the four-MAC rig of
[examples/lighting/](../examples/lighting/README.md):

```
during a 4 s pan drag ....... 96 distinct DMX values, on all four heads   (was 1, on one head)
the take .................... 4 parts, each pan 94 keys + tilt            (was 1 part of 4 non-empty)
replayed off the lane ....... DMX 66..204 = 139°..432° on all four
phase 0.6 s, mid-travel at .. 7.93 / 8.53 / 9.13 / 9.71 s  → 0.60 s apart
```

The transferable part is the shape: **five layers of correct machinery, and an input that was never
live.** Every guard here reads the take; none of them could ask whether the take described anything that
happened.

## The beam budget

Two representations of the same beam, two completely different costs, and only one of them is budgeted.

| | volumetric cone | cone diagram |
|---|---|---|
| what it is | an additive hollow shell — the haze the light passes through | lines: apex, edges, optical axis, illumination boundary |
| cost | **fill rate.** A cone is metres across and drawn with depth writes off, so it shades every pixel it covers and they all overlap | a few hundred pixels, whatever the throw |
| budget | **fill** (`BEAM_SCREENS` = 64 screens' worth of cone), spent on the brightest — the same rule in the editor and the engine's 3D window | none — every lit fixture gets one |
| off switch | **Lighting ▸ Haze** = 0 | **Lighting ▸ Beam cones** |

"One InstancedMesh means 200 beams cost one draw call" is the trap the cap exists to correct: draw calls
were never the limit. The numbers in `Beams.tsx` were measured **on WebGL**, which is no longer the
renderer the 3D scene defaults to; re-measured on WebGPU, 200 cones with the camera among them held
**60 fps** (vsync) where WebGL had managed 10. The head cap (48) became a fill budget in D4b
(plans/engine-d4-beams-views.md): a cone off screen costs nothing, a narrow beam across the room a sliver, so a
300-head rig of pencil beams seen from the house is drawn whole (~10 screens) while 300 wide washes keep their
brightest ~150 (the engine logs *"N cut by the fill budget"*). Anyone tuning `BEAM_SCREENS` should re-measure on the backend
they actually ship, and say which one — the intuition being corrected here has now been wrong twice, in
opposite directions.

## Storage

Takes are stored **inline in the project**, not as sidecar files the way LiDAR takes are: a
keyframe-fitted curve is small, and inlining removes an entire class of problem (no sidecar to lose,
no asset path to rewrite when a project folder moves, no extra IPC). Revisit if takes ever get long
enough to bloat the project file.

Where each piece lives, and why:

| | Lives on | Why there |
|---|---|---|
| takes | `Timeline.lightingTakes` | recorded against a timeline |
| sequences | `Timeline.lightingSequences` | authored against a timeline |
| **poses** | **`ProjectData.lightingPoses`** | a cue fired from the tablet, an OSC GO or a state's entry action belongs to **no timeline at all**, so a per-timeline library could not hold its content. It also means a look used in five scenes is stored once |

### Reading a newer project with an older build

None of this needed a `ProjectData.version` bump — every field is additive-optional with a read-site
default. But a project saved by this build is **read incompletely** by a build from before it:

- `LightingTakePart.channels` is now `Keyframe[]` → an older build sees a take that drives nothing;
- `ProjectData.lightingPoses`, `Timeline.lightingSequences`, `Cue.lighting` → silently ignored;
- `Controller.drives` → that rig reverts to `controllers[0]` patching.

<!-- audience:operator -->

## Related

- [examples/lighting/](../examples/lighting/README.md) — **two openable projects and a four-chapter
  walkthrough** of exactly this loop, on a rig of nothing but moving heads: aim, record, place, spread
- [FIXTURE-LIBRARY.md](FIXTURE-LIBRARY.md) — profiles, roles, and why pan/tilt are degrees
- [TIMELINE.md](TIMELINE.md) — the NLE these clips live on
- [SCENES.md](SCENES.md), [STATE-MACHINE.md](STATE-MACHINE.md) — a lighting clip lives on a *scene's*
  timeline, so the show machine drives light shows with no extra machinery; and a scene recall folds
  only the **look** onto the live rig, which is what stops a GO from deleting the group a clip targets
- [plans/lighting-rework-status.md](../plans/lighting-rework-status.md) — what was built, how each
  claim was proved, and the three places building contradicted the plan. **This feature set is
  expected to be reworked**; treat the decisions as revisable and the findings as facts

<!-- audience:contributor -->

## Is lighting a plugin?

Asked and answered **no** (2026-07-27), and worth re-deriving rather than re-asking: the SDK has no
fixture-kind / DMX-packing contribution seam, the packing lives in the frame loop, and every shipped
plugin wraps a native addon or an optional input and graceful-degrades — lighting does neither. The
plugin-shaped thing hiding in that question is a **fixture-kind contribution**, worth designing only
when a *second* implementation (a laser, a media-server head) justifies it. GDTF import is the one
genuinely separable piece.
