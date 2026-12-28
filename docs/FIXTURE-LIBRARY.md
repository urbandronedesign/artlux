# ArtLux — DMX fixture library (profiles)

How ArtLux knows what a **moving head** is, where that knowledge comes from, and how to regenerate it.

## Two kinds of fixture — the vocabulary

ArtLux has **two physically different things** called "Fixture", on two different wires:

| | **LED fixture** (`'pixel'`) | **Light fixture** (`'light'`) |
|---|---|---|
| What it is | tape, panel, pixel bar — an array of RGB/W cells | moving head, wash, beam, PAR |
| Driven by | **sampling** the surface it is mapped onto, on the GPU | **authored role values** (pan/tilt in degrees) |
| Footprint | `ledCount × channelsPerPixel` | its **mode's** footprint |
| Typical wire | Art-Net / sACN → an LED controller | a USB-DMX interface |
| Lives on | the 2D stage *and* the 3D scene | **the 3D scene only** |
| Reused as | a `FixtureTemplate` (a pixel shape) | a **profile + mode** — templates do not apply |

**The kind is DERIVED, never stored**: a fixture is a *light* iff it carries a `profileId`. That field
is already the truth, and a second stored copy could drift from it — so there is no migration, and
every `.artlux` on disk already carries the answer.

[services/fixtureKind.ts](../src/renderer/services/fixtureKind.ts) is the **only** place that decides,
the way [addressing.ts](../src/renderer/services/addressing.ts) is the only place that computes a
footprint, and for the same reason: the packer, the patch, the inspector and the 3D scene must not
drift. It also carries the three-way `lightState()` — `pixel` / `light` / **`light-unresolved`** (a
`profileId` we have no profile for) — because the renderers genuinely need that third answer, and the
two predicates that predated it disagreed about exactly that case. `verify:invariants` enforces the
single owner.

The UI words are **LED Fixture** and **Light Fixture**, from `KIND_LABEL`, so a browser row, a section
header and a routing badge cannot disagree.

### Where a fixture's controls live (the Fixture Editor shrank)

Once the inspector learned about kinds, the seven-card **Fixture Editor** dock became a second,
kind-blind rendering of controls that now explain themselves — a moving head was being offered a
colour order, a serpentine toggle and an LED count. It was cut down (2026-07-27, `mapping`
`layoutRev` 5) to the two things that exist nowhere else:

| Dock tab | Holds |
|---|---|
| **Library** (`core.dock.fixtureLibrary`) | the shipped DMX profiles + the operator's own LED templates |
| **Wiring & Ledmap** (`core.dock.fixtureWiring`, `appliesTo: ['fixture.pixel']`) | the `MatrixPreview` + physical-index strip, and load / export / clear / generate-serpentine |

Everything else moved: *Create* → the Mapping action bar (Add Fixture · Auto-patch); *Patch* →
`core.inspector.fixture.patch` (both kinds, showing the real footprint); *Pixel Type* and *Geometry* →
`core.inspector.fixture.output`; *Reverse* → `core.inspector.fixture.mapping`.

Two things worth keeping from that audit. **The plan undercounted the survivors** — it named two,
there were three, and a literal reading would have deleted the wiring preview, which nothing else in
the tree renders. It ships beside the ledmap deliberately: the preview shows the physical pixel order
and the ledmap remaps it, so they are the same question asked twice. And `FixtureEditor.tsx` keeps its
name so its history stays greppable, the same reason `RoutingModal.tsx` did. Guarded by *the fixture
docks hold only what exists nowhere else*.

### Mount — floor or ceiling

A moving head is bolted to the floor the right way up, or **hung upside down** under a truss. The DMX is
identical either way and so is the fixture; what differs is which way the housing faces. That is what
**Position ▸ Mount** says:

| | |
|---|---|
| **Floor** | upright. The base sits flat on the floor and the yoke and head stack above it — an uplighter, a floor pack, a bar of washes across the front |
| **Ceiling** | **inverted**. The base is bolted up under the truss and the yoke and head hang beneath it. What a new light is created as |
| **Free** | no implied orientation; Pitch / Yaw / Roll alone decide. Every project made before this setting existed reads as Free, so nothing moved |

**The mount is where it is BOLTED. Pan and tilt are where it POINTS** — exactly as on the real fixture,
which beams horizontally with its tilt centred whichever way up it is. Inverting a hung head is what
makes tilting it sweep the beam *down onto the stage* instead of up into the roof; a floor pack tilted
the same way throws up the wall. A newly created light is given a quarter-turn of tilt so it starts
aimed away from whatever it is bolted to, rather than at the back wall.

**Y is the MOUNTING FACE, not the middle of the fixture.** With a mount declared, the number you type
is the floor (or the truss): `0` stands a light on the floor with its base flush, and the trim height
hangs one with its base against the truss. Without a mount it is the body centre, as it always was.

**Pitch / Yaw / Roll stay your own trim, on top of the mounting.** A hung head yawed 30° still reads as
30 — not 180 and something you have to work out. That is the whole reason it is a mode and not a number.

It applies to the **whole light selection**, because a rig is mounted a truss at a time, and it is one
undo step. In the 3D scene the body, the beam, the spotlight and the
[cone diagram](LIGHTING-SHOW.md#the-cone--what-you-are-aiming-drawn-as-a-diagram) all follow it.

## The problem this solves

A `Fixture` ([types.ts](../src/renderer/types.ts)) began as a **pixel array**: `ledCount` cells
of RGB/W occupying `ledCount × channelsPerPixel` channels from `startAddress`. That describes LED tape
and panels and nothing else. A wash, a beam, a moving head has *named* channels — Pan, Tilt, Gobo,
Shutter — some of them 16-bit pairs, some of them discrete slot lists, arranged differently in each of
the fixture's **modes**. None of that could be expressed, so none of it could be patched or driven.

A **`FixtureProfile`** ([shared/protocol.ts](../shared/protocol.ts)) is that description.

<!-- audience:contributor -->

## The model

| Type | What it is |
|---|---|
| `FixtureProfile` | one product: manufacturer, model, aliases, channels, modes, physical data, provenance |
| `ProfileChannel` | one named parameter: `role`, `resolution` (1–3 bytes), `default`, physical `min`/`max`/`unit`, optional discrete `ranges` |
| `ProfileMode` | one personality: a `footprint` and a flat `slots` array, **indexed by DMX offset** |
| `ChannelRole` | what a channel *means* (`pan`, `dimmer`, `goboWheel`, … or `unknown`) |
| `ProfileGeometry` | GDTF only — the real meshes plus the pan/tilt axis tree (see *GDTF* below) |

Three fields on `Fixture` opt into it, all optional so **every existing project loads unchanged**:
`profileId`, `profileMode`, `dmx` (authored channel values, keyed by channel key, normalised 0..1).

Setting `profileId` is therefore what turns an LED fixture into a light, and it changes five things:
its footprint becomes its mode's; it is driven by named channels instead of sampled pixels;
`ledCount` is **pinned to 1** (a head is one emitter — and the pin is enforced on the fixture-update
funnel, because raising it shifts every fixture patched after it in the canonical pixel buffer while
the head's own DMX looks fine); its `surfaceId` is dropped (a light samples nothing); and it gets an
explicit `position3D`, because it now lives in the 3D scene rather than on the 2D stage.

### The kind is chosen at CREATION — there is no in-place conversion in the UI

Because that list is what "setting `profileId`" costs, it is not something an operator should be able
to trigger from an inspector section describing the fixture they just selected. It used to be:
`core.inspector.fixture.profile` applied to **both** kinds — it was the one section that legitimately
did, on the grounds that it was how you *changed* the kind — so selecting an LED fixture opened its
column with **"Choose a DMX profile…"**. That button reads like an explanation of what a DMX profile
is. Clicking it silently pinned `ledCount` to 1, unbound the fixture from its surface (losing the
mapping), and **repatched the whole rig**, because a 14-channel head where a 120-channel strip used to
be leaves a hole every fixture after it slides into. Its mirror, **"Clear"** on a light, was the same
trap in reverse: an aimed head became a one-pixel strip bound to nothing.

So (2026-07-28) the section is `appliesTo: ['fixture.light']` and **"Clear" is gone**. The kind is
decided where the fixture is *created*, where there is nothing yet to destroy:

| To add | Do |
|---|---|
| a **light fixture** | Library dock ▸ **Light Fixtures** ▸ pick a profile |
| an **LED fixture** | **Add Fixture** on the Mapping action bar, or Library ▸ **LED Templates** |

Picking the wrong one now costs a delete and a re-add instead of a silent repatch. What the section
still offers a light is **Change…** — swap this head for another profile/mode — which is also the way
out of an *unresolved* profile: re-point it at one this machine actually has. `handleSetFixtureProfile`
keeps its `null` branch (the reverse conversion is still a legal state transition); nothing in the UI
calls it. Guarded by *every fixture inspector section declares a kind*, whose allow-list of both-kinds
sections is now three: `patch`, `routing`, `arrange`.

### Two decisions worth knowing

**`ProfileMode.slots` is a flat array, not a map.** Index = offset from `startAddress`, so emitting a
frame is a loop with no lookup and no runtime ordering decision. `null` is a channel the manufacturer
reserves but does not use — it still *occupies* its slot and is written as 0. The invariant
`slots.length === footprint` is enforced at build time, and a profile that violates it is dropped:
a mode whose slot array is shorter than its footprint mis-addresses every fixture patched after it.

**Pan/tilt ranges are stored in DEGREES.** Not raw DMX. That is what lets a recorded movement replay
correctly on a head with a different total sweep (a 540° take on a 630° head — consoles call this
*head morphing*), and what lets the 3D scene aim a beam at a point in the room.

## Where the footprint comes from — one owner

`fixtureFootprint(fixture, profiles?)` in
[services/addressing.ts](../src/renderer/services/addressing.ts) is the **only** place that answers
"how many channels does this fixture occupy?". It was open-coded in seven places before profiles
existed; a profiled fixture's footprint is its *mode's*, and the pixel product is simply wrong for it.

`verify:invariants` fails the build if any file outside `addressing.ts` multiplies `ledCount` by
`channelsPerPixel`. Miss one site and nothing throws — auto-patch overlaps two fixtures, or the
collision detector promises a clean patch while the packer writes over its neighbour.

An **unresolved** profile (a `profileId` with no profile behind it) returns footprint **0**, not the
pixel fallback. Falling back would hand back a plausible wrong span and mis-patch the rig around it.

## Regenerating the library

```bash
npm run build:fixtures                 # from the pinned upstream HEAD
npm run build:fixtures -- --ref <sha>  # from a specific commit
```

[scripts/build-fixture-library.mjs](../scripts/build-fixture-library.mjs) shallow-clones the
[Open Fixture Library](https://github.com/OpenLightingProject/open-fixture-library) into a temp cache,
converts it, validates hard, and writes `resources/fixture-library/`. The output is **committed** — so
`npm run package` needs no network, and a change to a thousand channel tables is a reviewable diff.

**Idempotence is a requirement**: same source commit in ⇒ byte-identical output. Run it twice and
`git diff` must be empty. (`.gitattributes` pins the directory to LF so this holds on Windows too.)
Regenerate with the `--ref` pinned to the sha in `MANIFEST.json` unless you *mean* to move upstream —
the default is upstream `HEAD`, which rewrites hundreds of channel tables in the same commit as
whatever you were actually changing.

### Shipping a profile OFL does not have

[resources/fixture-library-local/](../resources/fixture-library-local/) is the seam: every `*.json`
there (one profile or an array, the same shape as `userData/fixture-profiles`) is **layered over the
OFL set by id, local wins** — the precedence a user profile already has at runtime — so it can add a
fixture *or* correct a shipped one. Keep whatever it was derived from next to it (the `.gdtf`, the
PDF) so the derivation can be redone, and note the id in `MANIFEST.json ▸ local`, which the build
writes. A malformed local file **fails the build** rather than landing in the skip report: it was
written by hand in this repo, so the person running the build is the one who can fix it.

The profiles with no GDTF (generic-Nch, Briteq, Stairville, Cameo Movo, BeamZ Zelos and Kratos) are written by
[scripts/make-local-fixtures.py](../scripts/make-local-fixtures.py), which holds their channel tables
and names the manufacturer document each was transcribed from — edit the script, not the JSON.

Three more are **hand-written GDTFs** kept beside their profile, and all derived the same
way: run the app's own `importGdtf` on the `.gdtf`, then prune the import timestamp so the generated
output stays byte-stable.

| Profile | Mode | The GDTF beside it |
|---|---|---|
| **Generic ▸ Dimmer 1ch** (`generic/dimmer-1ch`) | `1ch` — one `Dimmer` | `Generic@Dimmer_1ch.gdtf` |
| **Generic ▸ RGBW 4ch** (`generic/rgbw-4ch`) | `4ch` — `ColorAdd_R/G/B/W` at offsets 1–4 | `Generic@RGBW_4ch.gdtf` |
| **Generic ▸ CW-WW 2ch** (`generic/cw-ww-2ch`) | `2ch` — `ColorAdd_CW` then `ColorAdd_WW` | `Generic@CW_WW_2ch.gdtf` |

OFL already ships near-equivalents of all three (`Generic ▸ Desk Channel`, `RGBW Fader`, `CW/WW
Fader`, each with 8/16/24-bit modes). These exist anyway because they are the **smallest GDTF-sourced
profiles we control**: a GDTF import regression shows up against them first, and the `.gdtf` files
themselves are what you hand to a console or a GDTF editor when reproducing one.

**Naming a channel function is naming a CHANNEL.** The importer keys a channel on
`slug(<ChannelFunction Name>-<role>)` and takes its operator-facing label from that same name — so
`Name="Cold White"` is what puts *Cold White* in the inspector, and two functions sharing one name
**collapse into a single channel** unless their labels differ. Spaces are fine, in the name and in
the `InitialFunction` node reference; write the label you want to read.

**Every emitter the fixture has is recorded** — see *What a take captures* below. Until 2026-09-25
only red/green/blue were, which made a tuneable-white rig unrecordable; the CW-WW fixture above is
what surfaced it.

Never edit `resources/fixture-library/` itself — the build wipes it.

### What it produces

| File | Contents |
|---|---|
| `index.json` | the catalogue — one small row per profile. ~270 KB, loaded eagerly |
| `<manufacturer>.json` | full profiles, fetched lazily when a fixture is actually patched |
| `gobos/` | gobo images referenced by `ProfileRange.goboKey` |
| `MANIFEST.json` | source commit, counts, and **the skip report** |
| `LICENSE-OFL.txt`, `NOTICE.txt` | attribution — see below |

Current output: **521 profiles** (506 from OFL + 15 local), 117 manufacturers, 1700 modes, 46 gobos —
but read `MANIFEST.json ▸ counts`, not this line, which is typed by hand.

**The beam's optics as numbers (D5a).** OFL describes an iris, a focus, a frost and a gobo's or a prism's rotation as a
quantity at each end of a capability (a percentage, a unit, or a keyword — OFL's own table: closed 0, open 100, near 1,
far 100, off 0, low 1, high 100, slow CW 1, fast CW 100, slow CCW −1, fast CCW −100, stop 0). The build keeps them, one
unit per role (`opticsOf`): on a BANDED channel each `ProfileRange` gets `q` (its quantity at `from` and `to`, linear
between), `a` (an indexed rotation's angle, degrees) or `facets` (a prism's; a bare "Prism" capability counts 3); on a
CONTINUOUS channel the quantity is its physical range — `min` / `max` in `fraction` (iris open 0…1, focus near 0 … far 1,
frost 0…1) or `turns/s` (a rotation's speed, CW positive; a percentage is of 1 turn a second, OFL giving no maximum).
`fixtureSignal.resolveFixture` and the engine's `lightpack` resolve them into a light's state (iris, focus, frost,
goboSpin / goboAngle, prism, prismSpin / prismAngle), held equal by `test:light-pack-parity`.

### Read the skip report, not the profile count

`MANIFEST.json` lists every fixture that did **not** convert, with why. A conversion that quietly
dropped a third of the library still reports a big number. Today the skip list is exactly
**114 multi-cell (matrix) fixtures** and nothing else.

Multi-cell fixtures address per-pixel channels generated from templates — a second addressing model on
top of the flat one. They are also the *only* source of mode entries the converter cannot resolve
(verified: zero unresolvable entries among non-matrix fixtures), so skipping them costs no partial
correctness. The build **fails** if the skip rate exceeds 35%, which is how an upstream format change
announces itself here rather than in a venue.

### The five kinds of mode entry

Every entry in an upstream mode's channel list is one of these, and all five must be handled or
fixtures are silently mis-addressed:

| Entry | Handling |
|---|---|
| a channel name | the base channel → one slot, `byte: 0` |
| a **fine alias** (`"Pan fine"`) | folded into the base channel's `resolution`; slot gets `byte: 1`/`2` |
| a **switching-channel alias** — the mode says `"Gobo Rotation"` while the channel list has `"Gobo Rotation Angle"`/`"…Speed"` | resolved through the dependency channel's `switchChannels`; the default capability's target wins |
| `null` | reserved-but-unused → `slots[i] = null` |
| a matrix insert | fixture skipped (above) |

### Roles are mapped by TYPE, never by channel name

Two traps worth keeping in mind if you touch the converter, both of which bit the first version:

- **Wheels are classified from their slot types**, not from the channel's name — `'Color Gobo Wheel'`
  defeats name-sniffing, and many fixtures call the channel something like `'Effects Wheel'`.
- **The upstream `wheel` property is usually absent, and absent means "the channel's own name"**, not
  "no wheel". Missing that default is not cosmetic: colour wheels classify as gobo wheels, every range
  label degrades to the literal string `"WheelSlot"`, and every slot colour and gobo image is dropped.
- **A `defaultValue` is not necessarily expressed at the channel's own resolution.** `dmxValueResolution`
  overrides it, and a value may arrive as an explicit `[value, resolution]` pair. The MAC 250 Krypton
  declares Pan as 16-bit (it has a `Pan fine` alias) but writes `"dmxValueResolution": "8bit"` with
  `defaultValue: 128` — *centred*. Normalising that by 65535 instead of 255 gives 0.00195: the head
  powers up hard against its end stop, 269° out. 95 channels across 60 fixtures declare a resolution
  that differs from their own, so this is not an edge case — and it is invisible until you look at a
  fixture in degrees rather than at a 0..1 number.

**One reader of a role, and the list it draws from sits next to it.** `roleValue()` — "what is this
fixture's *pan* right now?" — existed three times identically, and the copies had **already drifted
from their own list**: both copies of the captured-role list named `white`, and no copy of the switch
had a case for it, because a white emitter is folded into r/g/b and never reaches `FixtureState` as
its own field. So every consumer silently dropped a role the list promised — a busk never recorded a
white channel and a pose key never stored one. The resolver and `ROLES_CAPTURED` now live adjacent in
[fixtureSignal.ts](../src/renderer/services/fixtureSignal.ts) so they cannot disagree, and the
effect-driveable list is `ROLES_GENERATABLE`, named for its own question rather than being a second
alias for the same array. Invariant-guarded.

**That fix made the promise honest and left the hole open**, which is worth knowing as a shape: the
list was shrunk to what the resolver could answer, and what the resolver could answer was decided by
a rendering concern — the emitter fold exists to give the 3D scene one tint. So *"the code is
consistent"* and *"a tuneable-white rig can be recorded"* were two different questions, and closing
the first one read as closing both. `FixtureState` now carries the fold **and** the unfolded `emit`
map, and a fixture is captured in the colour model it actually has —
[LIGHTING-SHOW.md ▸ What a take captures](LIGHTING-SHOW.md#what-a-take-captures). Also invariant-guarded,
because the way to reintroduce the bug is a one-character edit: `??` in place of the ternary silently
records the tint *alongside* the named emitters.

`unknown` is an honest label, not a failure: ~8.5% of channels land there. Such a channel is still
addressed, still occupies its slot and is still controllable by hand — it just gets no role-aware
behaviour. What `unknown` must never mean is *dropped*. `Hue`/`Saturation` are deliberately left
unknown: upstream types them `Generic`, so the only signal is the name, and nothing consumes a hue
role yet.

<!-- audience:operator -->

## GDTF — the manufacturer's own file

The bundled library has the channels and **no meshes**. A `.gdtf` has both, so importing one is how a
fixture gets its real 3D model.

**Fixture picker → Import .gdtf.** It produces a complete user profile — channels, modes, defaults,
physical ranges, discrete slots *and* geometry — rather than bolting geometry onto an OFL profile,
which would mean reconciling two descriptions of the same fixture that nobody could verify. It is
marked `verified: true`: a GDTF is the manufacturer's own description, as authoritative as the
shipped library.

### A channel with several functions

A maker often writes one channel as several functions: *Closed* from 0, *Open* from 10, *Strobe* from 20. The import reads
all of them, and the named steps inside each, as one list for the channel.

- The channel rests where the file says: at the default of the function it starts in.
- **Pan** and **Tilt** stay a number in degrees, also when a second function on the channel makes the head spin.
- A function that counts only while *another* channel has a certain value is read only when it fits the start of the
  lamp. Resets are always listed.
- A fixture you imported earlier keeps the description it got then. Import the file again to replace it. A channel may
  then have another name inside, so check the values of that fixture in your project.

### A GDTF does not ship one mesh

Every geometry node has its **own** model file (`Body.glb`, `Yoke.glb`, …) and the tree says how they
hinge. That is the point — a single baked mesh could not articulate. `GdtfFixture` builds a real
three.js hierarchy, parents each node's mesh under it, and rotates the nodes the DMX channels
identified as pan and tilt.

Rotations are applied as **deltas from the home pose**: the mesh as authored *is* the fixture at
pan-centre/tilt-centre, so the model never has to be reconciled against an absolute frame.

### The coordinate convention, confirmed against the spec

Worth stating because getting it wrong renders every fixture on its side, and the sample file alone
was not enough to settle it:

- The transform is stored **row-major but is mathematically column-major**, so the translation is the
  **4th column** — the fourth number of each of the first three rows, *not* the fourth brace group
  (which is always `{0,0,0,1}`).
- GDTF is **Z-up** (X left→right, Y into the screen, Z bottom→top), a device is described **hanging**,
  and the beam "emits its light into negative Z" — downward.
- `Model` maps **Length→X, Width→Y, Height→Z**.

Sanity-checked on a real file: the sample PAR puts its Beam at Z −0.134 (13 cm below the body, at the
lens) and its Yoke at Z +0.161 (16 cm above, the bracket). Both correct for a hanging fixture.

**The meshes are not in that space.** glTF mandates Y-up, so an exporter converts the geometry while
the XML keeps GDTF coordinates — confirmed by measuring the sample's `Body.glb`, which comes out
X = Length, Y = Height, Z = Width. Only the XML offsets need converting; the meshes arrive Y-up.

### Which axis is pan?

GDTF declares an `<Axis>` per moving part but never says which is pan and which is tilt. It is
determined by **which DMX channel targets that geometry** — a `Pan` channel with `Geometry="Yoke"` is
what makes the yoke the pan axis. Get it backwards and the head yaws while the yoke tilts. When no
channel drives an axis, the import says so rather than leaving a fixture that mysteriously will not
move.

### Verified, and not

Against the real `BlenderDMX@LED_PAR_64_RGBW` file: 5 channels with exact roles, one 5-channel mode,
RGB defaults full and W zero, the three-node geometry tree with correct Y-up offsets, all three
meshes extracted, beam angle read from the file, and the no-axis case reported. Three imported PARs
then render in the 3D scene from userData at 59 fps.

**Articulation is implemented but NOT verified**, because the only GDTF available here is a PAR with
no pan or tilt channels — the importer correctly reports that nothing will articulate. Confirm the
pan/tilt hinging with a moving-head GDTF before relying on it.

<!-- audience:contributor -->

## Resolution order at runtime

[src/main/fixtureLibrary.ts](../src/main/fixtureLibrary.ts) serves the library over
`fixtureLibrary:index` / `fixtureLibrary:get`. A `profileId` resolves, highest priority first:

1. **the project** — `ProjectData.fixtureProfiles`, embedded on save with only the profiles in use;
2. **the operator** — `userData/fixture-profiles/*.json` (imported or hand-authored), which **wins over
   the bundle** so a shipped profile can be corrected without editing a generated directory;
3. **the bundled library**.

Projects embed their profiles because a project is portable: copied to a venue PC whose library is
older, an unembedded profile is simply absent, and a fixture with no known footprint shifts the patch
for everything after it.

The renderer never imports the library — main reads it off disk (`process.resourcesPath` when packaged,
`resources/` in dev) and hands over the small index plus one manufacturer at a time. Several MB of JSON
does not belong in a bundle that hot-reloads.

<!-- audience:operator -->

## Your own hardware — generic and custom fixtures

Not everything on a DMX line is a product with a manual: a relay board, a home-made LED driver, a
motor controller. Two ways to patch one, both in the fixture picker (Library dock ▸ **Light Fixtures**):

- **Generic ▸ generic-1ch … generic-5ch** are ready-made fixtures of one to five plain channels,
  named *Channel 1*, *Channel 2*, … Search `generic-3ch` and add it.
- **New custom fixture** asks for a **name**, the **number of channels**, and a **name for each
  channel** (*Pump*, *Valve*, *Motor speed*). **Save fixture** writes it to this computer's fixture
  library, where it is found under **Custom** like any other fixture. A project that uses it carries
  it along, so it opens on another computer too.

Each channel is a plain 0-255 value: you set it in the inspector, automate it on the timeline and
store it in cues. Nothing is assumed about what it does, so it draws no beam in the 3D scene. A custom
fixture's name must be new: to change one, save it under another name.

Shipped from manufacturer documents rather than the Open Fixture Library: **Briteq BT-THEATRE 60FC**
(six modes) and **BT-HURRICANE** (fan speed), **Stairville DDS 405** (four dimmer channels), **Cameo
MOVO BEAM Z100** and **MOVO BEAM 100**. The two Movo heads are marked unverified: their manuals do not
state how far the pan and tilt position channels turn, so one full turn (360°) is assumed. If a head
aims short or long in the 3D scene, that is the number to correct.

**BeamZ Zelos** (battery LED tube, sold alone or as a set of 8) has no GDTF and is not in the Open
Fixture Library, so it is written from its manual. One fixture is **one tube**: patch eight for the
set, each at the address shown on its own display. Pick the mode the tube's menu shows:

| Tube menu | Mode in ArtLux | What you get |
|---|---|---|
| 5CH, 6CHB, 7CH | 5CH, 6CH B, 7CH | red, green, blue, cool white, warm white (6CH B adds a dimmer, 7CH a dimmer and a strobe). The colour picker drives these |
| 4CHA, 4CHB, 6CHA | 4CH A, 4CH B, 6CH A | dimmer and strobe with a colour temperature and/or a hue channel |
| 12CH | 12CH | the tube's own colour and effect programs, then the five colours |
| 40CH, 80CH, 160CH | 40CH, 80CH, 160CH | the tube in 8, 16 or 32 sections, five channels each (*Red 1*, *Green 1*, … ). Each is a plain channel: the colour picker does not drive them |

It is marked unverified because the manual prints its channel tables without naming the mode above
each: which 4-channel table is A and which is B (the same for 6CH) is read from their order. If
4CH A behaves like 4CH B on your tube, pick the other one.

**BeamZ Kratos LED Tube** (the display says *BeamZ Pro Kratos*; set of 8: 150.658) is the RGBW
sibling of the Zelos and looks much the same, so check which one you have: if the tube's *DMX
channel* menu offers **2CH / 4CH / 6CH / 11CH / 32CH / 64CH / 128CH**, it is a Kratos. As with the
Zelos, one fixture is one tube.

| Tube menu | What you get |
|---|---|
| 2CH | dimmer and a colour temperature (2800K to 10000K in steps) |
| 4CH, 6CH | red, green, blue, white (6CH adds a dimmer and a strobe in front). The colour picker drives these |
| 11CH | dimmer, strobe, the tube's own colour and effect programs, then the four colours |
| 32CH, 64CH, 128CH | the tube in 8, 16 or 32 sections, four channels each (*Red 1*, *Green 1*, … ). Each is a plain channel: the colour picker does not drive them |

It is written from the manual and has not been tried on a tube yet, so it is marked unverified.

## `verified: false` — drafts

A profile extracted from a supplier PDF, or authored by hand in a hurry, carries `verified: false`.
Such a draft is deliberately **usable** — you may need one at 2am in a venue — but never silently
trusted: it is badged everywhere it appears, and only a human review comparing it to the manual sets
`verified: true`. Everything generated from the upstream library is `verified: true`.

## Licence — load-bearing

The Open Fixture Library is **MIT**, repo-wide; the licence covers the fixture definitions and the
gobo images, so redistribution is fine **provided the notice travels with the data**. The build copies
`LICENSE-OFL.txt` and writes `NOTICE.txt` beside the generated files. **Do not remove them.**

Separately: **BlenderDMX is GPLv3.** It is the best open reference for beam and gobo rendering
technique, and its code must be read for *approach only, never copied* — copying it would relicense
ArtLux.

## Related

- [OUTPUTS.md](OUTPUTS.md) — controllers, patching, routing
- [LEDMAP.md](LEDMAP.md) — pixel remapping (**pixel fixtures only**; a profiled fixture has no ledmap)
- [ROADMAP.md](ROADMAP.md) — GDTF meshes, the show-encoding takes, Enttec USB output
