# Projectors in the 3D scene, and a projector database

> **Status:** 🚧 **Phases 0, 1 and the library of phase 3 built 2027-01-02, not committed.** What was built and where it differs from this
> plan: [§12](#12-what-was-built). Next: the lens state in the solver (phase 2), then the simulation (phase 5, asked for by the owner).
> **App:** ArtLux Calibrator. Show opens the same project and draws the projectors.
> **Placement:** saved types in core, database in main, calibration in `plugins/calibration` · **Risk:** 🟡 Medium ·
> **Breaking changes:** none; every new field is optional.

**Owner's request:** place video projectors in the 3D scene and calibrate them; a database of professional projectors; add an
entry by typing a projector's specifications; a plan first, with the state of the art.

## In one minute

- **Calibration itself exists.** The Calibrator has three ways to solve a projector (Manual, Auto-Align, Board), a multi-projector
  blend and a 3D frustum. What is missing comes *before* the solve: choosing a real projector and lens, and placing it.
- **The feature is one chain:** pick a model and lens → place it in 3D → see what it covers → link it to an output → calibrate
  from that starting point → compare planned with measured.
- **The database alone does not make calibration better.** Lens *limits* do not help on a flat wall facing the projector. Knowing the
  lens's *present* zoom and shift does, a lot ([§3b](#3b-what-lens-data-gives-the-solver)). So the wizard must ask for them.
- **The main trap is the data, not the 3D.** Makers do not agree on what "50 % lens shift" means, and entering each lens for each
  body by hand is the largest single piece of work.

## 1. What exists today

| Part | Where | State |
|---|---|---|
| Solve from clicked points, lens included (from 6 points) | `calibWorkspace.ts` `solvePose` | Works; checked on a real projector |
| Lens from throw ratio + shift, typed by hand | `manualLens.ts` `manualK` | Works; no model, no limits |
| Camera-based solve without a board | `markerlessController.ts` | Built; the hardware pass is still open |
| **Start from a position in the venue file** (Blender camera named `projector…`) | `ManualWizard.tsx` `startFromFile`, `poseSeed` | Works. **This is the door for placed projectors** |
| Frustum in 3D, view through a projector | `ProjectorFrustum.tsx`, `Scene3D.viewFrom` | Solved projectors only |
| Shadows and a render from the projector | `projectorDepth.ts`, `projectorBake.ts` | Work; reusable for coverage |
| A shipped library plus user entries that win | `src/main/fixtureLibrary.ts` (lights) | Works; the pattern to copy |

**Missing:** projectors as objects, any projector or lens data, and everything to do with planning.

## 2. State of the art

### Products

| Product | Projector data | Placing and planning | Calibration |
|---|---|---|---|
| **Mapping Matter** (disguise) | Catalogue with throw ratio, shift and lumens; lens presets with their own ranges; custom projectors with body mesh and lens position; users can flag wrong data | Lux from all projectors, pixels per unit, pixel stretch, focus zone, PDF and CSV export | None; it plans |
| **disguise QuickCal** | Resolution, throw ratio, shift, distortion | Place, rotate, look at | 10–15 points dragged onto the real object. From 6 points it finds throw and shift by itself |
| **disguise OmniCal** | As above | Simulates the camera plan first | Cameras and projected dots; under 1 pixel counts as good; each dot must be seen by 2 cameras; can correct the 3D model |
| **Pixera** | Large library; the lens choice limits throw and shift | Frustum shows at once if a lens cannot cover | Through VIOSO (extra licence), or MPCDI files |
| **ArtLux today** | **None** | **None** | Points like QuickCal (same 6-point rule), camera without board, board, blend, MPCDI |

So our calibration is of the same kind as the leaders'. The gap is the library and the planning.

### Research

| Work | Brings | For us |
|---|---|---|
| Willi & Grundhöfer, 2017 | Self-calibration of cameras and projectors together, no board and no known shape. Under 1 mm average deviation on their reference object; over 30 devices in under 45 minutes; needs at least 2 cameras | The right next step for Auto-Align. **A plan of its own** |
| Kawano et al., CVPR 2026 | A board with cameras inside, all projectors at once. About 0.9 px against 0.34–0.39 px for the classic board; all projectors must light a common area | Special hardware, less exact. Not now |
| GS-ProCams, 2024 | Learns surface, material and projector response from photos | Simulation, not alignment. Not now |

### Exchange formats

- **MVR 1.6** has a `Projector` object (position and picture source). **GDTF 1.2** has a throw ratio and lumens for a rectangular
  beam, but we found **no lens shift, no resolution and no interchangeable lens**. Good for an export later; not enough to be our
  database. (Read partly from a summary: check the text again before coding an export.)
- **No open database** of professional projectors with lenses turned up in our search.

## 3. What the maker data taught us

These four facts decide the data model. Each is from a maker's own document.

**1. A throw formula has two numbers, not one.** Christie publishes `distance = a × width + b`. For the Griffyn 1.13–1.66 lens at
its wide end: `1.129 × W + 0.236 m`, measured from the projector's front foot.

- `a` is the optical throw ratio. It gives the focal length: `fx = a × raster width`.
- `b` is where the optical centre sits: 0.236 m in front of the foot.
- The ratio printed on the sheet is close to `a`: 0 to 4 % off for the seven Christie values compared.
- **Measured** distance ÷ width is not: on a 3 m wide picture it is 1.208, **7 % above** 1.129. At 10 m wide it is 2 %.

So typing the sheet's ratio, as the wizard asks, is right. Typing a ratio measured with a tape is what goes wrong.

**2. "Lens shift 50 %" has no common meaning.**

| Maker | 0 % | 100 % |
|---|---|---|
| Sony | Centred | The **full** picture height |
| Barco (F50 manual) | Centred | **Half** the picture height |
| ProjectorCentral | Lens level with the **bottom** of the picture | The full height (implied) |

Our Manual wizard already shows the Barco way and stores the Sony way. An entry must record which one its source uses.

**3. Shift and throw belong to the lens *and* the body.** Panasonic's ET-D75LE95 moves 10 % up on one body and 0 % on another.
Panasonic also says that the throw ratio changes with the body's aspect ratio.

**4. Tolerances are large.** Christie: ±5 % on distance, ±7 % on centring. So the database can give a starting point and limits. It
can never replace the calibration.

Also: shift is limited per axis on paper, but the corners (full up *and* full right) are usually not reachable. ProjectorCentral
says there is no easy way to describe that area. We warn near the corners and do not invent a shape.

### 3b. What lens data gives the solver

Simulated for this plan: throw 1.4, lens shifted by 20 % of the height, 6 m away, 10 clicked points, 1 pixel of click error, 3 mm of model
error, 60 runs each. Each cell: **how far off the projector's position is / the error on an object 1 m in front of the wall.**

| What the solver knows | Wall facing it | Wall at 25° | Relief of 1 m |
|---|---|---|---|
| Shift assumed centred, zoom free | 495 cm / 163 mm | 26 cm / 20 mm | 18 cm / 10 mm |
| Zoom and shift free, no lens data | 789 cm / 269 mm | 10 cm / 8 mm | 8 cm / 4 mm |
| **Zoom and shift inside the lens's limits** | **156 cm / 83 mm** | 12 cm / 10 mm | 7 cm / 4 mm |
| **Present zoom ±2.5 %, present shift ±3.5 %** | **14 cm / 16 mm** | 9 cm / 8 mm | 5 cm / 4 mm |

On the picked wall itself the error stays between 2 and 10 mm in every case, so a purely flat job looks fine whatever the lens says.

- **Limits** only stop absurd answers. On a facing wall they are no cure.
- **The present state** is the cure, and a rough one is enough: Christie's ±7 % on centring does no harm.
- **A gain without any database:** on a wall at an angle, freeing the shift brings 26 cm down to 10. Today `solvePose` frees it only
  when the points have depth. A small fix of its own, but it must not apply to a facing wall, where it makes things worse.

This is a model, not our solver: it has no lens distortion. Repeat it against `calib.node` before relying on the numbers.

## 4. Design

### 4a. The data

Saved types, in `shared/protocol.ts`:

```ts
interface ProjectorModel {            // one body
  id: string; maker: string; model: string;
  lumens?: number; lumensStandard?: 'ISO' | 'ANSI' | 'center';
  native: [number, number];           // pixels
  size?: [number, number, number]; weightKg?: number;   // metres
  lensFromFoot?: [number, number, number];   // measuring point → lens axis
  fixedLens?: boolean; source: DataSource;
}
interface ProjectorLens {
  id: string; maker: string; name: string; partNumbers?: string[];
  fits: LensFit[];                    // numbers per group of bodies (fact 3)
  source: DataSource;
}
interface LensFit {
  bodies: string[];
  wide: ThrowLine; tele?: ThrowLine;  // no tele = fixed focal length
  shift: { up: number; down: number; left: number; right: number };  // ALWAYS a fraction of the full picture, 0 = centred
  shiftAsPrinted?: 'full' | 'half' | 'bottomEdge';                   // how the source wrote it
  distance?: [number, number]; mirror?: boolean;
}
interface ThrowLine { a: number; b?: number; from?: 'foot' | 'lens' | 'mirror' | 'unknown' }
interface DataSource { url?: string; document?: string; date?: string; checked: 'maker' | 'typed' | 'unsure' }
```

A projector in the scene:

```ts
interface VenueProjector {
  id: string; name: string; outputId?: string;        // the surfaceId of the output it drives, once linked
  modelId?: string; lensId?: string;
  position: [number, number, number]; rotation: [number, number, number];
  zoom: number; shift: [number, number]; mount: 'floor' | 'ceiling';
  locked?: boolean; visible?: boolean;
}
```

Why it is shaped this way:

- **A list at project level** (`ProjectData.venueProjectors`), not a field of an output. You plan before any output exists, and
  compare models for one position. Not in a scene either: the code already treats outputs as the building, not the show.
- **The project carries the entries it uses** (`ProjectData.projectorModels`, `projectorLenses`), as it already does for lights
  (`fixtureProfiles`). It then opens on a PC without them, and a database update never moves a planned projector silently. One copy
  per model, not one per projector.
- **It can be undone.** Outputs are kept out of undo on purpose, so that Ctrl+Z never reverts a calibration. Placing is normal
  editing, so this is an undoable slice of its own. The calibration stays on the output.
- **One owner for each fact.** Once linked, the name is the output's and the measured position is the calibration's. The projector
  keeps only the plan. Deleting the output unlinks the projector; deleting the projector leaves the calibration alone.
- **A planned projector is never "calibrated".** It uses the `poseSeed` rule: without `poseRms`, nothing renders from it.

### 4b. One module for the optics

`packages/projection/src/optics.ts`: pure functions, no three.js, tested in Node. The only place that turns maker numbers into a lens:

- printed shift → our fraction, for each convention; zoom → `a` and `b`; optics + raster → `K`;
- distance ↔ picture width; position of the body ↔ optical centre;
- a signal with another shape than the chip (16:9 into a 16:10 projector), which changes both `K` and the shift fraction;
- planned position → OpenCV pose.

It takes over `manualK`. The sign of **horizontal** shift needs its own test: in `K`, a positive value moves the picture to the
projector's *left*.

### 4c. The database

- **Shipped:** `resources/projector-library/`, one JSON file per maker and an index. **User entries:**
  `userData/projector-library/`; on the same id, the user's entry wins. Main reads both, as for lights.
- **Packaging:** the Calibrator build drops `resources/fixture-library`. This folder must be kept there, and the package test
  must check that it is.
- **Where the data comes from:** maker documents, entered one by one, each with its address and date. **No copying from
  ProjectorCentral, Mapping Matter or another app's list:** EU law protects databases as such, ProjectorCentral blocks our
  automated reader, and this repo is public. This is a cautious reading, not legal advice.
- **Trust is visible:** each entry shows *from the maker*, *typed by you* or *unsure*.

### 4d. Adding your own projector

A form in three parts, with a live drawing beside it:

1. **Projector:** maker, model, lumens, resolution, size.
2. **Lens:** throw ratio min and max, *or* the maker's formula, *or* **two measured pairs** (distance and picture width), from
   which we compute `a` and `b`. Same zoom for both, and the second picture at least twice as wide: with 1 cm of tape error,
   2 m and 4 m give `a` within 1 %, but 2 m and 2.5 m only within 4 %.
3. **Shift:** the numbers as printed, and "100 % means: full picture / half picture / from the bottom edge", with a small picture
   of each.

It refuses the impossible (min above max) and warns about the unlikely. **Duplicate and edit** starts from an existing entry.
Entries export and import as one file, to share them.

### 4e. Placing

In the Calibrator's **Venue & Rig** step: **Add projector** → search → choose the lens → it appears in front of the current view.

- Move and rotate with the handles that exist. **Aim at:** click a point on the venue. **Fit to screen:** click a screen and the
  distance, zoom and shift are found within the lens's limits, or it says why this lens cannot do it.
- The inspector has zoom and shift sliders that stop at the lens's limits, with picture width and distance shown live.
- The frustum is drawn to where the light lands, in another colour for *planned* (Show's native 3D window copies lines without dashes). The body is a simple box of the real size.
- **Look through** works for planned projectors too.

### 4f. From planned to calibrated

1. **Link** the projector to an output.
2. **Calibrate** opens the wizard with lens and position filled in (the `startFromFile` path). The wireframe appears on the real
   object before the first point, so each point is a small correction.
3. **The wizard asks how the lens is set now.** Two easy ways: zoom at its end stop and shift at its home position, or the measured
   distance and picture width, which the lens's formula turns into a zoom. **Digital keystone must be off:** it bends the picture in
   a way no lens does.
4. **The solver uses that state** as an expected value it may leave at a cost, and the limits as a check. OpenCV's `calibrateCamera`
   can hold a value or free it, nothing between, so this needs our own search: try focal lengths, solve the position for each, add the cost.
5. **Auto-Align gets it too.** Today it starts from a fixed guess (throw 1.0) and holds the shift at the centre, so a projector with
   lens shift starts wrong there.
6. **Planned against measured:** position, aim, throw and shift side by side. A measured value outside the lens's range means a
   wrong lens in the list, a wrong model scale or a bad point, and the wizard says so.
7. After the solve, the 3D view shows the measured position. The plan stays as a ghost that can be hidden.

### 4g. Seeing the result before hanging anything (phase 5)

All from one render per projector, as `projectorBake.ts` does today:

- **Coverage and shadows:** lit, unlit, hidden, and how many projectors overlap.
- **Pixel size** in mm on the surface.
- **Light in lux:** `E = lumens × (fx·fy / w·h) / z² × |n·d| / (a·d)`, where `z` is the depth along the lens axis, `d` the ray, `n`
  the surface and `a` the axis. It assumes an even picture at full output. The view says so, and a factor covers lamp age and eco mode.
- **Focus zone:** a simple near/far band at first, as Mapping Matter does. A true one needs the lens's f-number, which is rarely given.

## 5. Breaking changes

None. The new lists are optional and old projects load unchanged. An older ArtLux opens a new project but drops the list when it
saves. Calibrations are stored as today.

## 6. Risks

| Risk | Answer |
|---|---|
| A wrong number in the database gives a wrong plan | Source and trust on every entry; tests against the makers' own tables |
| The shift convention or sign is mixed up | One module, one stored form, a test per convention |
| The list is forgotten by one of the places that copy a project | Save, load, import from another project (`projectImport.ts`), New Project, the undo list and the host's list: a test that goes round each |
| A wrong lens entry or lens state spoils a good solve | The cost is soft; the wizard shows the solve with and without it, and offers "ignore the lens data" |
| A planned projector is taken for a calibrated one | It never gets `poseRms`; a new check in `verify:invariants` |
| Moving a projector makes the 3D view slow | Local state while dragging, one commit on release; `projectorCalibs` keeps its memo |
| Ultra-short-throw lenses with a mirror | Flagged `mirror`; the optics work, the body drawing comes later |
| The database goes out of date | User entries win, and one file can be shared. No online service in this plan |

## 7. Phases

**Phases 0 to 4 are what was asked for.** The order changed in the review: one projector goes the whole way, from form to wall, *before*
anyone types in a database.

| # | Delivers | Size | Done when |
|---|---|---|---|
| **0** | `projectorOptics.ts` and its test; the simulation of §3b against the real solver | S | It reproduces the Christie and Panasonic tables; §3b is confirmed or corrected |
| **1** | **One projector, end to end:** the form, place and move it, link it, calibrate from it | M | A projector typed by hand is placed, saved, reopened, undone, and calibrated on a real wall |
| **2** | The lens state in the solver, for Manual and Auto-Align; planned against measured | M | On a facing wall the position error drops clearly, and no other case gets worse |
| **3** | The database: files, search, import and export, **data entry** | L | Each first model is checked against its maker's table |
| **4** | Aim at, fit to screen, look through, sliders with limits | M | "Fit" finds the same zoom and distance as the maker's calculator, within 5 % |
| **5** | Coverage, shadows, pixel size, lux, focus | L | A flat wall matches the hand calculation; one lux-meter check in a real room |
| **6** | Rig sheet (PDF, CSV), MVR export | M | The sheet is enough for someone else to hang the rig |

**Stop after phase 1 if** the owner does not find placing useful on a real job. Nothing after it is worth building then.

Each phase brings its user page in the same commits: a new chapter for the database, plus changes to
[09 · 3D scene](../docs/user-guide/09-3d-scene.md), [10 · Calibration](../docs/user-guide/10-calibration.md) and
[19 · ArtLux Calibrator](../docs/user-guide/19-artlux-calibrator.md).

## 8. Checks

- `scripts/test-projector-optics.cjs`, in `npm run verify`: maker tables, every shift convention, both signs, mismatched signal shape.
- `scripts/verify-projector-library.cjs`: every entry has a source, sensible ranges, and lenses that name existing bodies.
- **The solver, on synthetic data:** the flat-wall case already recorded in `manualLens.ts` (a throw ratio 10 % wrong put the
  projector 0.60 m off at 6 m, with a good-looking 0.22 px error), without lens data, with limits only, and with the lens's state.
- **In the app:** `npm run dev:calibrator` with a windowed output, then the packaged Calibrator, which must contain the database.
- **On site:** one projector from the database, planned, hung, calibrated and compared. The owner's PC cannot judge this part.

## 9. Not in this plan

- Self-calibration with several cameras (Willi & Grundhöfer), correcting the 3D model from a scan, and planning camera positions.
- Controlling the projector over the network (PJLink): power, lens motors, test patterns.
- An online database with accounts.
- Detailed 3D bodies. A box of the right size answers "does it fit"; makers' CAD files have their own licences.

## 10. Decisions for the owner

1. **Which projectors first?** Proposed: **5**, with the lenses you really use, then more on demand, entered from the makers' documents.
   *The list is needed for phase 3; phase 1 needs only one you have at hand.*
2. **Is phase 5 (lux, pixel size, shadows) in the first release?** Proposed: no. **But if you mostly choose and quote projectors
   before a job, it is the most useful part and should come before phase 2.**
3. **Can Show edit placed projectors?** Proposed: no, it only draws them.

## 11. What the review changed

| The first draft said | Checked | Now |
|---|---|---|
| The lens's limits fix flat walls | Simulated: they do not. 156 cm off, against 14 cm when the present zoom and shift are known | The wizard asks for the lens's state |
| The spec sheet's throw ratio is 7 % from the optical one | Wrong. It is 0 to 4 % off; the *measured* ratio is the one 7 % off | §3 corrected |
| The solver will accept "the range plus tolerance" | OpenCV cannot take limits | A search of our own, sized in phase 2 |
| Only the Manual wizard is concerned | Auto-Align ignores the lens completely | Included |
| The database comes first, size M | Numbers are needed per lens *and* per body; no user value until placing works | After one projector goes end to end; size L |
| Numbers copied into each projector | Lights already embed the entries a project uses | Same way for projectors |

Still unproven: that a plan is close enough to be a good start in a real room, and the whole chain on a real projector.

## 12. What was built

The owner's answers (2027-01-02): mostly to calibrate on site, **and** the complete simulation before a job, so phase 5 is in scope.
First machine: Panasonic PT-RZ14K. Then a library for Panasonic, Barco, Epson, Optoma and BenQ, typed projectors with their lens and body
size, and a 3D body true to size.

| Part | Where |
|---|---|
| Lens arithmetic and its test (distance tables recomputed, corners checked against three.js) | `packages/projection/src/optics.ts`, `scripts/test-projector-optics.cjs` (`npm run verify:projectors`, in `verify`) |
| The library: what the maker printed, one file per maker | `packages/projection/library/`, converted by `packages/projection/src/library.ts` |
| How entries are made | `.claude/skills/projector-specs/SKILL.md` |
| The document: one undoable slice, saved as `ProjectData.projectorRig` | `services/projectorRig.ts` |
| List, card and form; the machine and its light in 3D | `contexts/panels/projectors.tsx`, `Simulator3D/ProjectorObject.tsx` |
| Its live picture on the venue, with soft edges and shadows | `Simulator3D/ProjectedPicture.tsx`, example `examples/two-projectors/` |
| Calibrate from it | `ManualWizard.tsx` `startFromPlaced` |

**Different from the plan above, and why:**

- **A model carries its own lenses** (§4a had a separate lens list). Makers print throw and shift per body, and the same lens gives other
  numbers on another body, so a shared lens entry would have been a list of exceptions.
- **The library is bundled** (§4c put it in `resources/`): a few hundred kB of JSON, in every build, and nothing to forget in a package.
  Typed projectors are kept in the preferences (`services/myProjectors.ts`), as fixture templates are.
- **No drawing and no two-measurement entry in the form yet** (§4d), and no import or export of a library file.

**In the library (2027-01-02):** Panasonic 10 models, Epson 16, Optoma 11, BenQ 10, Vivitek 5. Barco: none, its site refuses automated reading and
the sheets found elsewhere do not say what their shift percentages count.

**Open:** nothing has been tried on a real projector. The combined limit of both shifts (an octagon on most lenses) is not modelled.
§3b is not repeated on the real solver. Auto-Align still ignores the lens.

### Added later on 2027-01-02, not committed

- **Light, focus, shadows** (phase 4): one light per pixel and projector (`Simulator3D/beamMaterial.ts`), from `packages/projection/src/light.ts`; a lux view with a
  probe; focus per projector; people who throw shadows. Seen in the app on WebGPU and on the WebGL fallback. In the immersive room the probe reads
  379 lux on floor and wall, as planned.
- **The planner** (`packages/projection/src/plan.ts`, `scripts/plan-room.cjs`): what every beam does, and a room from its size with one setting for all
  machines. Example: `examples/immersive-room`. Skill: `projection-design`.
- **Open:** no F-number for Panasonic and most Epson lenses, so their blur is unknown. The focal lengths of BenQ LS1ST1A and LS1ST2A contradict
  their throw ratios, as if the names were swapped: check the sheet before using either. Nothing was tried on a real projector.

## Sources

**Products:** [Mapping Matter projectors](https://help.disguise.one/cloud/mapping-matter/projectors),
[its analysis](https://help.disguise.one/mapping-matter/viewport-and-analysis),
[its exports](https://help.disguise.one/mapping-matter/export-and-pdf-layouts) ·
[disguise: editing projectors](https://help.disguise.one/designer/stage-setup/projector-simulation/editing-projectors),
[QuickCal](https://help.disguise.one/workflows/calibration-projection/quickcal-overview),
[OmniCal](https://help.disguise.one/workflows/calibration-projection/omnical-overview) ·
[Pixera projector setup](https://pixera.helpjuice.com/101-projector-setup),
[Pixera camera calibration](https://pixera.helpjuice.com/working-with-projectors/camera-based-calibration)

**Makers:** [Christie Griffyn lenses, rev. 02-2026](https://www.christiedigital.com/globalassets/resources/public/020-103422-08-Christie-LIT-TECH-REF-Griffyn-Series-LTR.pdf) ·
[Panasonic ET-D75LE95, March 2026](https://pim-api.connect.panasonic.com/mediaStream/127262),
[Panasonic lens guide](https://docs.connect.panasonic.com/projector/optional_lens_guide/) ·
[Sony lens shift](https://helpguide.sony.net/vpl/fhz85/v1/en/contents/TP1000518821.html) ·
[Barco F50 manual](https://www.manualslib.com/manual/1165099/Barco-F50.html?page=44) ·
[ProjectorCentral on offset and shift](https://www.projectorcentral.com/Understanding-Lens-Offset-and-Lens-Shift.htm)

**Research:** [Willi & Grundhöfer 2017](https://la.disneyresearch.com/wp-content/uploads/Robust-Geometric-Self-Calibration-of-Generic-Multi-Projector-Camera-Systems-Paper.pdf) ·
[Kawano et al. 2026](https://arxiv.org/abs/2604.24024) · [GS-ProCams](https://arxiv.org/abs/2412.11762)

**Formats and law:** [MVR](https://github.com/mvrdevelopment/spec/blob/main/mvr-spec.md),
[GDTF](https://github.com/mvrdevelopment/spec/blob/main/gdtf-spec.md) ·
[EU database directive](https://eur-lex.europa.eu/eli/dir/1996/9/eng)

*Not read, so not claimed here: VIOSO's documentation (behind a login) and Barco's lens page (refused).*
