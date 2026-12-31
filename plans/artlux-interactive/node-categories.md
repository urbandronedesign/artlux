# Nodes sorted by category

Plan of 2026-12-31. **Nothing is built.** Asked by the owner: *"i would like also a sorting of the nodes by categories see vvvv or touchdesigner"*.

## 0. In short

The app already sorts its nodes, into 16 "shelves". So this is not a new system. What is weak:

- 16 entries are too many, and very uneven: from 1 (*Blocks*) and 2 (*Channels*, *Help*) to 55 (*Shaders*).
- The groups inside a shelf are only headings in a long list. One cannot jump to them.
- The Library (key **B**) shows the shelves without their groups.
- Names that look alike: *Controls* and *Interface*. *Values* and *Lists* are both arithmetic to a beginner.

Proposal: **12 categories**, one level of groups under them, the same everywhere. Node names and saved projects do not change.

In the UI and in words we say **category**. The code keeps the name `SHELVES`. The node field `category` (`Animation`, `Math`, `Video`…) stays as it is: see §5.

## 1. What exists today

All paths are under `packages/`.

| Where nodes are listed | File | Order |
|---|---|---|
| **The one list** of shelves and groups | `ix-contracts/src/shelves.ts:10-39` | 16 shelves, "the way a piece is made"; inside, most used first |
| Groups of drawing nodes (3D, 2D, SDF, Shader) | `ix-contracts/src/draw.ts:30,53` (`category`, `group` per node), read by `shelves.ts:9` | order of the catalogue |
| **Node browser** (double-click, or `Tab`: `ix-canvas/src/canvas.tsx:325`) | `ix-canvas/src/add.tsx:53-104`, data from `search.ts:58-64` | *Fits best*, *Last used* (6, `add.tsx:51`), the shelves, *More* |
| What fits a pulled wire | `add.tsx:56`, `search.ts:59-61`; first picks `search.ts:67` | only what would really wire |
| Search | `search.ts:78-99`; scoring `ix-contracts/src/words.ts:27-65`; French `french.ts` | best score, then list order |
| **Library** panel (`B`) | `ix-canvas/src/library.tsx:44-51` | block shelves (`blocks.ts:9`), project, then node shelves, **groups flattened** (line 47) |
| Help list (*Learn*) | `ix-canvas/src/helps.ts:22-26`, `help.tsx:126` | same shelves, plus *Your own node* |
| Puck UI designer palette | `ix-puck/src/shelf.tsx:29` | groups of *Interface* |
| Page [all nodes](../../docs/INTERACTIVE-NODES.md) | `scripts/gen-interactive-docs.cjs` (`npm run docs:gen`) | same shelves and order |
| Assistant: `find` with no words | `ix-mcp/src/library.ts:244-246` | same shelves and order |
| Skill tables | `ix-code/scripts/node-table.ts:13,21,65-68` | same shelves; file names and skipped shelves are **listed by name** |
| Family mark beside a row | `ix-canvas/src/model.ts` (`family`), `add.tsx:102` | not an order |

Guards that exist: every node stands on a shelf (`ix-help/test/help.test.ts:27`, `ix-canvas/test/helps.test.ts:13`, `ix-contracts/test/draw.test.ts:5`); a shelf without a skill file fails (`node-table.ts:105`).

## 2. From vvvv and TouchDesigner

Sources: [vvvv gamma NodeBrowser](https://thegraybook.vvvv.org/reference/hde/the_nodebrowser.html), [vvvv categories](https://thegraybook.vvvv.org/introduction/lo_7_catAndVers.html), [TouchDesigner OP Create Dialog](https://docs.derivative.ca/OP_Create_Dialog), [operator families](https://docs.derivative.ca/Operator_Family).

| Idea | Take? | Why |
|---|---|---|
| Open at the pointer by double-click or `Tab` (both) | **have it** | |
| A list of top categories first (both) | **yes** | what the owner asks for |
| Enter a category to narrow it (vvvv) | **yes, one level** | click a group to jump to it. No deeper tree: hunting in trees is slow |
| Typing searches everything, tags too (vvvv) | **have it** | plus French and words from other programs |
| Only what fits the wire (vvvv pin fitting) | **have it** | |
| Whole catalogue visible, grouped by kind of data (TD families as columns) | **no** | 270 nodes do not fit; a beginner does not know the data kinds |
| Families named TOP, CHOP, SOP… (TD) | **no** | they name the data. We name the wish |
| One colour for each family (TD) | **no** | our colour means selection or status only (DESIGN-SYSTEM.md) |
| Filter switches: experimental, advanced, obsolete (vvvv) | **no** | few words, few controls. Search finds all |
| Ctrl to place several, Shift to chain (TD) | **no** | another wish; not in this plan |
| "Pictures" holds sources, filters and movie files together (TD TOP) | **yes** | a person wants a picture, not a "shader" |

## 3. The categories

In the order in which a piece is made. Inside a group: most used first, never the alphabet. `[…]` only where two nodes have one name.

| Category | The wish |
|---|---|
| Patch | I make my own parts, and write on the canvas |
| Logic | decide what happens, and when |
| Time | make something move by itself |
| Numbers | calculate, write words, make many |
| Input | react to people and devices |
| Interface | give them something to press, turn and read |
| Pictures | show a film, an image, a colour, an effect |
| Sound | be heard, and hear |
| 2D | draw flat shapes and words |
| 3D | build a scene |
| SDF | shapes that melt, lands without an edge |
| Outputs | send it to a table, screen, light or program |

Against today: *Blocks* + *Channels* + *Help* → **Patch**; *Values* + *Lists* → **Numbers**; *Controls* → **Input**; *Pictures* + *Shaders* → **Pictures**. Logic, Time, Interface, Sound, 2D, 3D, SDF, Outputs keep their names.

### 3.1 Every node, once

Checked by a script against the library on 2026-12-31: 270 library nodes and 6 things one makes (*Automata*, *New block*, *New puck UI*, *New channel*, *ForEach*, *Repeat*), 276 entries, none twice, none left out.

| Category | Group | Nodes (in this order) | n |
|---|---|---|---|
| **Patch** (6) | Blocks | New block, New puck UI | 2 |
|  | Channels | New channel, Channel | 2 |
|  | On the canvas | Note, IOBox | 2 |
| **Logic** (14) | States | Automata | 1 |
|  | Decide | Switch, Route, Threshold [Logic], =, AND, OR, NOT, Changed | 8 |
|  | Keep and count | S+H, Counter, MonoFlop, FrameDelay | 4 |
|  | Several projects | Show | 1 |
| **Time** (12) | — | Timeline, Animator, Glide, Actor, Keys, LFO, Damper, Wanderer, Transition, Stopwatch, LocalTime, HourToValue | 12 |
| **Numbers** (30) | Calculate | Map (Range), Lerp, Round [Math], Random, \*, +, -, /, Modulo, Power, Absolute, Sine, Cosine | 13 |
|  | Words | FormatNumber, FormatText, Separate | 3 |
|  | Make a list | LinearSpread, RandomSpread, GridSpread, CircularSpread, Cons | 5 |
|  | Use a list | Randomizer, GetSlice, Sum, RandomItem, Relations, LookUp, Nearest | 7 |
|  | Many times | ForEach, Repeat | 2 |
| **Input** (9) | Pucks and objects | Puck, TableObject | 2 |
|  | Touch | Touches, TouchGesture, TouchOrbit, HitZone | 4 |
|  | Devices | WebSocketReceiver, OSCReceiver | 2 |
|  | Anyone | Idle | 1 |
| **Interface** (19) | Press | Button, RadialMenu, ButtonRing, Toggle, Carousel | 5 |
|  | Set a value | Dial, ArcSlider, StepRing, TimeRing, XYPad | 5 |
|  | Show | Label, Card, Picture, ArcLabel, Gauge, Countdown, Badges | 7 |
|  | Page | PuckPage, Group [Interface] | 2 |
| **Pictures** (65) | Files | VideoFile, FilmInfo, ImageFile | 3 |
|  | Live | VideoIn, NDIReceiver, SpoutReceiver | 3 |
|  | Make | Noise, Cells, Gradient, Checkerboard, Stripes, Plasma, Water, Halo, Tunnel | 9 |
|  | Colour | Fill [Colour], ValueToColour, FromHSL, ColourAdjust, Levels, MapColour, Invert, Threshold [Shader], Posterize, Key | 10 |
|  | Move and shape | Transform [Video], Crop, Tiles, Mirror [Shader], Kaleidoscope, Twirl, Ripple, Bulge, Lens, PolarCoordinates, Displace [Shader] | 11 |
|  | Blur | Blur, DirectionalBlur, RadialBlur, Glow | 4 |
|  | Edges | Edge, Sharpen, Emboss, Dilate, DropShadow | 5 |
|  | Look | Pixelate, Hexagonize, LEDPanel, Halftone, Dither, ASCII, CRT, Grain, Vignette, Glitch, ShiftRGB, OilPaint | 12 |
|  | Mix | Blend, Mask [Shader], Dissolve, Wipe | 4 |
|  | In time | Feedback, FrameDifference, ReactionDiffusion | 3 |
|  | Your own | Shader | 1 |
| **Sound** (11) | Play and hear | AudioPlayer, AudioIn | 2 |
|  | Made sounds | WindSound, WaterSound, UnderwaterSound, TurbineSound, EngineSound, NoiseSound, ToneSound | 7 |
|  | Place | SoundPlace | 1 |
|  | Your own | PdSound | 1 |
| **2D** (27) | Renderer | Renderer [2D] | 1 |
|  | Shapes | Rectangle, Circle, Arc, Line, Polygon, Star, Points, Path [2D], SVGFile, Text [2D], DrawPicture | 11 |
|  | Group | Group [2D], Mask [2D], Touchable [2D] | 3 |
|  | Paint | Fill [2D], Stroke, GradientPaint, Soft | 4 |
|  | Place | Transform (SRT) [2D], Point (Join), Point (Split), Distance, Heading, PushAway, MakeRoom, SamplePath | 8 |
| **3D** (45) | Renderer | Renderer [3D] | 1 |
|  | Shapes | Box [3D], Sphere [3D], Plane [3D], Cylinder [3D], Torus [3D], Capsule [3D], Quad, Text [3D], Path [3D], Curve, ModelFile, AxisAndGrid | 12 |
|  | Group | Group [3D], Touchable [3D], ModelParts | 3 |
|  | Points | Scatter, CopyToPoints, MovePoints, Flock, ParticleSystem, TouchPlaces | 6 |
|  | Material | ColourMaterial, PBRMaterial, GlassMaterial, ShaderMaterial | 4 |
|  | Light | DirectionalLight, PointLight, SpotLight, AmbientLight, SkyboxLight, Fog | 6 |
|  | Water | Sea, FoamRing, Wake, FoamPatch | 4 |
|  | Camera | Camera, OrbitCamera, WorldToScreen | 3 |
|  | Effects | Effects | 1 |
|  | Place | Transform (SRT) [3D], Decompose | 2 |
|  | Your own | ThreeJS, SceneFile, Layer | 3 |
| **SDF** (29) | Shapes | Sphere [SDF], Box [SDF], Cylinder [SDF], Capsule [SDF], Cone, Torus [SDF], Plane [SDF], Shape | 8 |
|  | Put Together | Melt, Cut, Intersect | 3 |
|  | Bend Space | Transform [SDF], Repeat, Ring, Mirror [SDF], Twist, Bend, Stretch | 7 |
|  | Skin | Round [SDF], Shell, Displace [SDF], Ripples | 4 |
|  | Show | SDFThing, Slice | 2 |
|  | World | Land, Erode, Biomes, World, WorldPoint | 5 |
| **Outputs** (9) | Table, screens, lights | Table, Screen, LEDStrip, DMXLight, Preview | 5 |
|  | Other programs | NDISender, SpoutSender | 2 |
|  | Devices | WebSocketSender, OSCSender | 2 |

### 3.2 Doubtful ones

| Node | Put in | Also thinkable | Found there by |
|---|---|---|---|
| VideoIn, NDIReceiver, SpoutReceiver | Pictures ▸ Live | Input | `camera`, `input`, `live` |
| AudioIn | Sound | Input | `microphone`, `input` |
| WebSocket and OSC | Receiver in Input, Sender in Outputs | one "Devices" category | `device`, `board` |
| Puck (the node) / New puck UI | Input / Patch | together | `puck` finds both |
| Button | Interface | Input: it also lies on the table in a block | `tap`, `touch` |
| TouchOrbit, HitZone | Input | 3D | `camera`, `orbit` |
| Touchable (two), TouchPlaces | 2D and 3D | Input | `tap`, `finger` |
| Transform [Video] | Pictures ▸ Move and shape | 2D | `srt`, `move` |
| Point (Join/Split), Distance, Heading, PushAway, MakeRoom, SamplePath | 2D ▸ Place | Numbers | `vector`, `xy` |
| ForEach, Repeat | Numbers ▸ Many times | Patch | `many`, `loop`, `copies` |
| Random | Numbers | Time (it changes) | `chance` |
| Keys, Actor, Timeline | Time | Pictures (they play content) | `sequence`, `tracks` |
| Show | Logic ▸ Several projects | Outputs | `playlist`, `next` |
| ShaderMaterial | 3D ▸ Material | Pictures | `shader` |

### 3.3 Found from a second category, never listed twice

1. **Tags of the node** (as today). Where a tag above is missing, add it.
2. **Words of the category and of the group**: a new field `words`. They count as "where it stands" in the search (`search.ts:89`). Old names stay as words, so nobody is lost: Patch `blocks channels help`; Numbers `values lists math`; Input `controls sensor`; Pictures `shaders effect filter image video texture`; SDF `melt land`.

No "see also" rows in the list.

### 3.4 Ready blocks, and one's own

- **Ready blocks** stay in the Library (`B`), on their own shelves by moment of a visit (`blocks.ts:9`). Unchanged.
- **The blocks and puck UIs of the project** stand in **Patch ▸ Blocks**, after *New block* and *New puck UI*.
- **One's own nodes of code** (ThreeJS, Shader, PdSound) stay in their category, group *Your own*.
- **Blocks kept in *Mine* or *Team*** stay in the Library.

### 3.5 Room for new node libraries

`node-libraries.md` was not there yet when this was written. The rule for it:

- A new node names one of the 13 categories and a group. It may make a new group.
- A 14th category needs the owner's yes. The test caps the number at 13. The 13th is *Tracking* ([tracking-nodes.md](tracking-nodes.md)): a room with a sensor is a kind of piece of its own, and in *Input* its nodes would stand among pucks and boards.
- Likely places: sensors and boards → Input and Outputs › Devices; text, tables, network data → Numbers ▸ Words, or a new group *Data*; sound of [sound-library.md](sound-library.md) → Sound; physics and crowds → 3D.
- A node from a library file declares it in its manifest (`category`, `group`); it is added after the built-in ones. Built together with the libraries, not before. No manifest is read today.

## 4. How it is used

```
 ┌ Search: smooth, film, button… ─────────────────────┐
 │ Last used     │ Shapes                             │
 │ Patch         │  ▪ Box      A box, in a 3D scene.  │
 │ Logic         │  ▪ Sphere   A ball, in a 3D scene. │
 │ …             │  …                                 │
 │▸3D            │ Group                              │
 │   Renderer    │  ▪ Group    Puts things together…  │
 │   Shapes   ◂  │                                    │
 │   Group …     │                                    │
 │ SDF           │                                    │
 └────────────────────────────────────────────────────┘
```

- **Browsing:** left, the categories. Only the chosen one shows its groups under it. A click on a group scrolls the right side to it. The selected token marks where one is. No colour for a category.
- **Typing:** searches everything, as today. Each row names its category at the right. `3d box` narrows without a filter control.
- **Keys:** as today (`↑↓`, `→` into the list, `←` back, `Enter`, `Esc`, `F1`). New: `Ctrl+↑` / `Ctrl+↓` jumps to the group before or after. An expert never needs the categories: `Tab`, a few letters, `Enter`.
- **A pulled wire:** as today. Only what fits; *Fits best* on top; categories with nothing are hidden, and groups too. The row says which pin is wired.
- **Recent:** as today, *Last used*, 6. Nothing to add.
- **Order:** the order written in `shelves.ts`. What cannot stand here goes to the end, with its reason.
- **Library (`B`):** the same categories, now with group headings.
- **Not now:** the *First day / First week / All* levels of [node-design.md §8](node-design.md). Another wish.

The box grows from 504 px only if the group names do not fit (to be seen in the app).

## 5. One source of truth

**`ix-contracts/src/shelves.ts` stays the one declaration** of category, group and order. All the lists of §1 already read it. It stands beside the library, in the same package.

A field on each node is the other way. It is worse here: the order inside a group would need rank numbers in 270 places, and 270 lines change for nothing. Drawing nodes already say their `group` beside them; that stays.

**The field `category` of a node is not touched.** Behaviour depends on it: what runs in ForEach (`ix-project/src/region-of.ts:33-35`), checks (`check.ts:287`), the readable text (`scene-text.ts:134-139`), pin sentences (`says.ts:1204`), and the word in brackets (`ix-canvas/src/model.ts:60`).

Tests (`ix-contracts/test/shelves.test.ts`, new):

- every library node stands in exactly one group of one category (so a node with none fails);
- every name in the list exists;
- at most 12 categories; group names are unique inside a category;
- `node-table.ts` has a file for each category that makes a scene (exists already).

**Saved projects:** nothing changes. A project stores `use` only.

## 6. Steps

Each is one commit, green with `npm run ix`, `verify:docs`, `verify:invariants`, `verify:plugins`. My time: about 1 to 2 hours of work for all three, without waiting for the app.

**C1. The twelve categories.** `shelves.ts` (new lists, `words`); `search.ts` (words into `where`, *Blocks*/*Controls* special cases at line 60, `everything` shelf names at 37-43); `node-table.ts` (`FILES`, `NO_SHELF`); texts that name an old shelf (`ix-canvas/src/controls.tsx:68`, `ix-help/src/draw.ts:247`, `ix-contracts/src/words.ts:160`); regenerate skills (`node-table.ts`, `ix-mcp/bin/skills.ts`) and `npm run docs:gen`; fix the anchor `#shaders` in INTERACTIVE-YOUR-NODES.md (the two "shelf *Controls*" in the pages are the block shelf, which keeps its name). Tests: new `shelves.test.ts`; update `helps.test.ts`; `find.test.ts` must pass as it is. Window walks to update: `ix-canvas/test/walk.cjs` (~850-880), `tests/interactive/help-walk.cjs`, `orbit.cjs`. Usage: a short section *Find a node* in INTERACTIVE-START.md.

**C2. Groups in the node browser.** `add.tsx`, `canvas.css:302…`; jump by click and `Ctrl+↑↓`. Pure part (which group comes next) with a test. A line in *Find a node*.

**C3. Groups in the Library.** `library.tsx`, `library.css`; test in `library.test.ts`; a line in *Find a node*.

After C2: the owner or the coordinator looks at it in the app (the walks open windows).

## 7. Open questions

| Question | My recommendation |
|---|---|
| Put *Shaders* into *Pictures* (65 nodes, 11 groups)? | **Yes.** One wish, and the groups can be jumped to. If it feels long: a 13th category *Effects* |
| *SDF* is no everyday word. Rename it? | **Keep *SDF*.** Pages and messages use it. Its tooltip and search words say *melt, land* |
| Is *Patch* the right name for blocks, channels and notes? | **Yes.** It is the word of vvvv, and short |
| Should ready blocks also come up in the double-click search? | **Not now.** `B` searches both already |

## 8. Files I will touch

- `packages/ix-contracts/src/{shelves.ts, words.ts, library.ts (tags only)}`, `test/shelves.test.ts` (new)
- `packages/ix-canvas/src/{search.ts, add.tsx, library.tsx, library.css, canvas.css, controls.tsx}`, `test/{helps,library}.test.ts`, `test/walk.cjs`
- `packages/ix-help/src/draw.ts` (one sentence)
- `packages/ix-code/scripts/node-table.ts`, `packages/ix-code/skill/**` (generated), `packages/ix-mcp/src/skills.ts` (generated)
- `tests/interactive/{help-walk,orbit}.cjs`
- `docs/INTERACTIVE-{START,YOUR-NODES}.md`, `docs/INTERACTIVE-NODES.md` (generated)

**Shared with other plans:** `canvas.css` and `docs/INTERACTIVE-START.md` (node timings). I do not touch `pane.tsx`, `values.ts` or `nodes.ts`. New node libraries add lines to `shelves.ts`: **do C1 before them.**
