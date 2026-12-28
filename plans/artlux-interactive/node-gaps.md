# Node gaps: what is missing, measured against vvvv and cables

> **Status:** 2026-12-26. A comparison and a build list. **[Built since](#built-since)** says what exists now. The rest of the page is as it was compared, before that. Of part 4 the owner has answered 1, 2, 3, 7 and 8.
> **Rules for every node:** [node-standard.md](node-standard.md). **Lists:** [draw.md](draw.md). **Channels:** [channels.md](channels.md). **The older list:** [nodes.md](nodes.md).

**In short**

- We had 140 nodes in the library when this was compared, before the texture effects came, and four more things on the shelves: *New block*, *Automata*, *New puck UI*, *New channel*.
- Drawing, light, lists and puck UI are strong. **The middle of a patch is weak:** choosing, mixing, holding, counting, comparing, and writing the result into a channel.
- There is no sound, no camera and no table of data. (Sound, camera and microphone were built since: see 21 to 23.)
- **The search hides much of what exists.** Of 283 words a vvvv or cables user would type, 163 found nothing. For many of these we do have a node. This is the cheapest thing to repair, so do it first.
- The build list has **39 nodes**: 21, 12 and 6. Many more wishes are better as a pin, a setting or a help patch (part 3).
- Other hands already build the texture effects, *Scatter* with *CopyToPoints*, and the frames *ForEach* and *Repeat*. They are named here and not counted in the list.

## Built since

**2026-12-26, 20 nodes.** Each has tests, a help patch and its place on a shelf.

- **From the first batch:** Channel, Switch, Lerp, S+H, MonoFlop, Counter, Changed, AND, OR, NOT, =, Random, RandomItem, Randomizer, Wanderer, Round, Distance, FormatText, HitZone, IOBox.
- **Today's Switch is now Route.** Its id in saved projects is the same, so an old project opens unchanged.
- **Chance is new at every start.** Before, each start of a piece gave the same "chance". Tests and replays give a fixed number.
- **The search.** The words are in `ix-contracts/src/words.ts`, for the browser and the assistant together. `ix-contracts/test/wanted.ts` holds the words and what each must find.
- **Places that travel:** SamplePath (33), and two that were not in the list: *PushAway* (points make room for a puck or a finger) and *Heading* (a thing looks where it goes). All three count angles as *Rotation* does: 0 is right, 90 is down, not 0 is up as written at 33. *Points* and *Smooth* of 33 were left out.
- **Units on *Puck* and *Touches*:** Millimetres or Picture, as *TouchGesture* and *TouchPlaces* have it. The sum stands once, `pictureOf` in `ix-contracts/src/touch.ts`.
- **Words of the puck UI come from a wire:** *Card* has Title. *ArcSlider*, *StepRing*, *Toggle*, *XYPad*, *Gauge*, *Countdown* and *Badges* have Text. Open: the *Items* of the menus.
- **Repaired:** *LFO* has Shape. *FrameDelay* has Kind. *LinearSpread* and *GridSpread* have Ends. The texts of *RandomSpread* and *Transition* are right. The shelves have the order of part 3.

**Left from part 3:** *Animator* Easing, Delay, Reset · *Damper* Kind · *Timeline* Stop, Pause, Speed, Seek · *LFO* New Wave, Reset, Pause · *GetSlice* How Many · *Table* Width, Height, Middle · *FilmInfo* Width, Height · *LocalTime* Date, Month, Year · *CircularSpread* Part above 1 · *GridSpread* Shift Rows · *Text* Part · *Path* File · *Stroke* Arrow · the small curve on *IOBox*.
**Left on purpose:** the start values of *LFO* Speed and *Power* A. A project does not keep a value that nobody changed, so another start value would change every old project.

**How it was compared**

- **vvvv gamma 7.2:** its installed node files and help patches were read as text. It was not started. How often a node appears in the help patches decided what counts as *ordinary*.
- **vvvv gamma 8.0:** installed, but its folder holds no readable node files. So what is new in 8.0 is not known here. 7.1 was not read.
- **cables.gl:** its public list of operators. Not each page.
- **Fuse:** not in the installation. What is said about it is from memory and a short web search.
- Ideas and names only. No code and no text of theirs is copied.

## 1. Area by area

**The states**

| State | Meaning |
|---|---|
| there | We have it, and one can work with it. |
| other name | We have it, or another node or part of the app does it. |
| weak | We have it, but something ordinary cannot be done. |
| missing | We do not have it. |
| not | We leave it out on purpose. |
| taken | Someone else builds or decides it now. |

| Area | there | other name | weak | missing | not | taken |
|---|---|---|---|---|---|---|
| Logic | 1 | 3 | 3 | 6 | 1 | 1 |
| Time and animation | 2 | 2 | 6 | 2 | 1 | 0 |
| Values and math | 5 | 2 | 0 | 4 | 2 | 0 |
| Vectors and transform | 1 | 3 | 0 | 3 | 1 | 0 |
| Text | 1 | 2 | 1 | 2 | 2 | 0 |
| Lists and spreads | 3 | 3 | 5 | 5 | 1 | 0 |
| Colour | 2 | 1 | 0 | 2 | 1 | 0 |
| Pictures, video and camera | 3 | 0 | 3 | 1 | 3 | 0 |
| Sound | 0 | 0 | 0 | 2 | 3 | 0 |
| 2D | 4 | 2 | 3 | 0 | 0 | 0 |
| 3D | 7 | 3 | 0 | 1 | 4 | 0 |
| Particles and many copies | 1 | 1 | 0 | 2 | 2 | 1 |
| Shaders and texture effects | not counted | | | | | |
| Data and files | 1 | 1 | 0 | 1 | 3 | 0 |
| Input, devices and network | 2 | 1 | 1 | 3 | 4 | 0 |
| Interface | 2 | 2 | 1 | 0 | 1 | 0 |
| Help and debug | 2 | 1 | 1 | 1 | 1 | 0 |
| **Together** | **37** | **27** | **24** | **35** | **30** | **2** |

One line of a table is one idea, and may hold several nodes of theirs. So these are not numbers of nodes.

A number such as *(12)* points to the node in the build list. *P3* means: an improvement in part 3.

### Logic

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| State machine, Sequence, IfElse | *Automata* | there | The logic of the piece lives here. |
| Greater, Less, TogEdge | *Threshold* | other name | It also fires when the value crosses the limit. |
| Switch, SwitchNumber | *Switch* | weak | It sends one picture to one of two places. In vvvv it chooses one of several inputs, of any kind (2). |
| FrameDelay | *FrameDelay* | weak | Numbers only. P3. |
| Channel, Vars | *New channel*, and channels on pins | weak | A node cannot write a computed value into a channel. Only the puck UI and the Automata write (1). |
| S+H, FreezeNumber | – | missing | (4) |
| MonoFlop, DelayedTrigger | – | missing | *Automata* can wait, but only for the story, not inside a patch (5). |
| Counter, TriggerCounter | – | missing | A channel and *Automata* can count for the story. In a patch nothing counts (6). |
| Changed, TriggerOnChange | – | missing | (7) |
| AND, OR, NOT | – | missing | *Automata* has "all" and "any", but only for channels (8, 9, 10). |
| =, StringEquals | – | missing | *Automata* has "is", but only for channels (11). |
| Toggle, FlipFlop | *Toggle* in the puck UI; two states | other name | *Counter* from 0 to 1 with Wrap does it in a patch. |
| OnOpen | the start of the block | other name | An empty *Start* or *Play* begins with the block. Search word needed. |
| ForEach, Repeat | lists | taken | Frames on the canvas, handled with the owner separately, ForEach first. Until then a list on a pin does it. |
| Try, Cache, Task, reflection | – | not | For programmers. |

### Time and animation

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| Timeliner, TimeLine | *Timeline* | weak | Only *Start*. No Stop, Pause or Speed. P3. |
| LFO | *LFO* | weak | No other wave form, no event for each new wave, no list on Speed. P3. |
| Damper, Smooth | *Damper* | weak | One number. No list, point, colour or angle. P3. |
| Tween, AnimNumber, easing | *Animator* | weak | No easing, no list of starts, Seconds of each copy. The curves are already in the code. P3. |
| Crossfade, Transition | *Transition* | there | Pictures are faded with *Blend* or *Dissolve*. |
| Stopwatch, Timer, Integrator | *Stopwatch* | there | A wire on Speed makes it add up. |
| Date, Clock, Now | *LocalTime* | weak | No date: no day of the month, no month. P3. |
| Interval, Metronome | *LFO* | weak | It turns at the right speed but fires nothing. P3. |
| Oscillator, MassSpring, Spring | – | missing | (24) |
| Wanderer, PerlinNoise as a number | – | missing | *Noise* is only a picture (15). |
| ADSR | *Animator* and *Map (Range)* | other name | Too special for its own node. |
| Recorder, Sequencer | *Timeline* tracks | not | Writing by hand on a track does it. Recording may come later. |
| DeNiro, BezierFilter, Delay | *Damper* | other name | One soft follower is enough. |

### Values and math

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| +, -, *, / | the same | there | |
| Map, MapClamp, MapRange | *Map (Range)* | there | Mode Clamp is MapClamp. The search does not know it. |
| Clamp, Wrap, Mirror | *Map (Range)* | other name | Its Mode. |
| Mod, Frac | *Modulo* | other name | B is 1 for Frac. |
| Abs | *Absolute* | there | |
| Sin, Cos, SineWave | *Sine*, *Cosine* | there | |
| Pow, Sqrt | *Power* | there | B is 0.5 for the root. |
| Lerp, Interpolate, Mix | – | missing | (3) |
| Random, TriggerRandomNumber | – | missing | *RandomSpread* gives a list that holds still; it has no event (12). |
| Round, Floor, Ceil, Quantize | – | missing | (16) |
| Min, Max | – | missing | With *Cons*, one node does it for two numbers and for a list (29). |
| MathExpression, formula | *Shader* or *ThreeJS* code | not | Text code in a number node is hard to read and to repair. Ask again after a class. |
| Trigonometry, matrices, bits | – | not | For programmers. |

### Vectors and transform

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| Vector (Join), Vector (Split) 2D | *Point (Join)*, *Point (Split)* | other name | |
| Vector 3D | pins X, Y, Z | not | 3D nodes have three pins, and each takes a list. A new kind of wire costs more than it gives. |
| TransformSRT | *Transform (SRT)* 2D and 3D | there | |
| Distance, Angle | – | missing | (17) |
| Circle contains point, Rectangle contains point | – | missing | (19) |
| LookAt | *Camera* with a Target | other name | For a thing: Angle of *Distance*. |
| FromPolar, ToPolar | *CircularSpread*; *Distance* | other name | Count 1 gives one place. |
| SamplePath, AlignToPath | – | missing | (33) |

### Text

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| Text | *Text* 2D and 3D | there | Lists, own fonts, breaks. |
| ToString, NumberToString | *FormatNumber* | other name | |
| +, Concat, StringCompose | – | missing | Two texts cannot be put together (18). |
| Split | – | missing | (26) |
| StringTypeAnimation | – | weak | *Path* and *Arc* have *Part*, *Text* has not. P3. |
| SubString, Uppercase, Replace | – | not | Write the text as it should be. Ask again when one is needed. |
| Several languages | block *Words in a language* | other name | |
| Regex, encoding | – | not | For programmers. |

### Lists and spreads

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| LinearSpread | *LinearSpread* | weak | The first and last value never lie on the edge, but the help text says so. P3. |
| RandomSpread | *RandomSpread* | there | |
| Randomizer, ShuffleArray | – | missing | A list in random order (14). |
| ArrayRandomSelection, one item by chance | – | missing | (13) |
| RandomSpread (2D), flat places by chance | two *RandomSpread* | weak | They clump, and with the same seed they lie on a line (28). |
| GridSpread | *GridSpread* | weak | The same edge question. No shifted rows for a honeycomb. P3. |
| CircleSpread | *CircularSpread* | other name | |
| SpiralSpread, Phyllotaxis | *CircularSpread* | weak | Part stops at one turn, and Radius takes one number. P3. |
| Cons, Concat | *Cons* | there | Lists are taken apart, so it is both. |
| GetSlice | *GetSlice* | there | |
| GetSpread, Take, Skip | *GetSlice* with a list on Index | weak | It works, but nobody finds it. P3. |
| Count | *Cons*, *GetSlice* | other name | Their output Count. |
| Min, Max, Sum, Average | – | missing | (29) |
| Sort, Reverse | – | missing | (30) |
| Queue, RingBuffer | – | missing | (31) |
| Zip, GroupBy, Dictionary, Set | – | not | Nested lists are hard. Two lists on two pins do the usual work. |
| Resample | *Polygon* Smooth; *SamplePath* (33) | other name | |

### Colour

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| FromHSV, FromHSL | *FromHSL* | there | |
| ColorRamp | *ValueToColour* | there | |
| LerpRGBA, dimming a colour | – | missing | *Lerp* with Kind Colour, from black (3). |
| SetAlpha | Opacity of *Fill*, *Stroke*, materials | other name | Our colours have no alpha. |
| ToHSV, RGBA (Split) | – | not | *Lerp* does what it is mostly used for. |
| Pipet, TextureColorPick | – | missing | *LEDStrip* reads a picture, but no number comes back (36). |

### Pictures, video and camera

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| FileTexture, ImageReader | *ImageFile* | there | |
| VideoPlayer | *VideoFile* and *Timeline* | there | |
| Video info | *FilmInfo* | weak | Only Length. No width, height. P3. |
| VideoIn, Webcam | *VideoIn* | there | (22) |
| ImagePlayer, slideshow | block *Slides* | weak | Each picture is chosen by hand. No folder (25). |
| NDI, Spout | *NDIReceiver*, *SpoutReceiver* | there | |
| Syphon | *SpoutReceiver* | weak | On macOS it should receive Syphon. P3. |
| GifPlayer, LottiePlayer | – | not | Make a film of it. |
| SaveScreenShot, recorder | – | not | Belongs in a menu, not in the patch. |
| QR code | *ImageFile* | not | An image from any QR maker does it. |

### Sound

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| AudioPlayer | *AudioPlayer* | there | Films are still silent (21). |
| AudioIn, Meter, FFT4Bands, BeatDetector | *AudioIn* | there | Four numbers. No list of bands, no Beat (23). |
| Mixer, Gain, Pan | – | not | Volume and Pan on *AudioPlayer*. The room does the rest. |
| Synthesis, Granulator, scales | – | not | Another program is better at it. |
| Speech | – | not | Often needs a service on the internet. |

### 2D

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| Rectangle, Circle, Line, Polygon, Points | the same | there | |
| Segment, Star, Path, Text, DrawImage | *Arc*, *Star*, *Path*, *Text*, *DrawPicture* | there | |
| Fill, Stroke, Gradient, Blur, DropShadow | *Fill*, *Stroke*, *GradientPaint*, *Soft* | there | |
| Group, Mask, Blend | *Group*, *Mask* | there | |
| SVGReader | *Path* | weak | One must paste the letters of the path. No file. P3. |
| Arrow | *Line* | weak | No arrow head. A choice in Ends of *Stroke*. P3. |
| Camera2D | *Transform (SRT)* on a *Group* | other name | |
| Spiral, Grid | *Polygon* with *CircularSpread*; *Line* with lists | other name | |
| Touch on a drawing | *Touchable* | **built 2026-12-26** | Fingers of the screens and of the table reach flat and 3D drawings, back through Mapping. |

### 3D

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| Box, Sphere, Plane, Cylinder, Torus, Capsule | the same | there | |
| Materials, PBR, glass, own shader | four materials | there | |
| Lights, fog, sky | six nodes | there | |
| Camera, OrbitCamera | the same | there | |
| Effects after the picture | *Effects* | there | |
| Instancing | a list on Transform | other name | |
| Model loader, animation | *ModelFile* | there | |
| Parts of a model, explode, hide | – | missing | (35) |
| SplineMesh, tube | *Curve* | other name | |
| Text 3D | *Text* | there | |
| Projector texture | *SpotLight* with a Picture | other name | |
| HeightMap, terrain | *ShaderMaterial*, *ThreeJS* | not | One help patch. |
| Physics | – | not | Hard to repeat in the same way. *Oscillator* does much of what one wants from it. |
| Raymarching, distance fields | *Shader* | not | One help patch. |
| VR, volumetric light | – | not | Not for a table and projectors. |

### Particles and many copies

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| Many copies by lists | every drawing node | there | Up to 10,000. |
| Attractor | – | missing | A ready block, as soon as ForEach is there. |
| Scatter on a surface, CopyToPoints (Houdini), SurfaceScatter (cables) | – | taken | Another agent builds both. |
| Particle emitter | *ParticleSystem* [3D] | **built 2026-12-27** | On the graphics card, up to 100,000: [particles.md](particles.md). For flat drawings (34) is still missing. |
| Fuse particles, vector fields | *Feedback*, *ThreeJS* | not | Millions of points need compute shaders. Our renderer does not promise them on all three systems. |
| Point cloud | *Points* | other name | From lists. No scan files. |
| Fluid, reaction diffusion | *Feedback* and *Shader* | not | One help patch each. |

### Shaders and texture effects

**Taken by another agent.** About 30 effects in the manner of vvvv's TextureFX are being built: colour, look, blur, shape, mix, sources, time. That work also sorts the shelf. This page counts nothing here and gives no place in the build list to it.

Words that failed in this area before: `invert, sharpen, halftone, dither, posterize, emboss, flip, lumakey, compose, composite, chromakey, fbm, fresnel, matcap, phong, lut, alpha, rgb, wireframe`. With the first new effects in place, these still find nothing: `chromakey, lumakey, compose, composite, fbm, fresnel, matcap, phong, wireframe`.

New since then: `polar` brings *PolarCoordinates* first, and `levels` brings *Levels*. That is right for `levels`; for `polar`, *CircularSpread* should stand beside it.

### Data and files

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| Files of the project | *Content* | there | Everything lies in the project folder. |
| CSVReader, spreadsheet array | – | missing | (27) |
| JSON, XML | – | not | A table is enough for pictures, names and years. |
| HTTP, web service, database | – | not | A piece must run without the internet. |
| FileWriter | – | not | Writing files in a public place needs its own thinking. |
| Presets | channels, states | other name | Entering a state writes many channels at once. |

### Input, devices and network

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| Puck, marker (TUIO object) | *Puck* | there | Two at most. |
| Touch, TUIO cursor | *Touches* | **built 2026-12-26** | Id, state, long press, swipe, double tap, on the table and on screens. TUIO over the network is not part of it. |
| Drag, TouchGesture | *TouchGesture*, *TouchOrbit* | **built 2026-12-26** | Pull, zoom, turn, move; around a 3D model. Many places that one can pull are still 32. |
| Nobody there | *Idle* | there | |
| Art-Net, sACN | *LEDStrip* | other name | |
| OSC | – | missing | (37, 38) |
| MIDI | – | missing | (39) |
| Keyboard, mouse, gamepad | – | not | A visitor has none. For testing, the window shows the table. |
| Serial, Arduino, Firmata | – | not | A small program that speaks OSC does it. See question 5. |
| Body, hand, face tracking | – | not | For now. Question 4. |
| WebSocket, UDP, Redis | – | not | OSC is enough. |

### Interface

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| Button, Toggle, Slider, Knob, XY pad | *Button*, *Toggle*, *ArcSlider*, *Dial*, *XYPad* | there | |
| Menu, DropDown | *RadialMenu*, *ButtonRing*, *Carousel* | other name | |
| Label, card, gauge | *Label*, *Card*, *Gauge*, *Countdown*, *Badges* | there | |
| ColorPicker | *Dial* and *FromHSL* | other name | One help patch. |
| TextInput | – | not | No keyboard on a table. |
| UI on the table without a puck | *Touchable* and drawings | weak | It works in 3D. See 2D. |

### Help and debug

| vvvv or cables | Ours | State | What is wrong, or why |
|---|---|---|---|
| IOBox | – | missing | A value cannot be put on the canvas, turned by hand and sent to several nodes (20). |
| TextWindow, VizNumber, VizGraph | *Preview* | weak | Pictures only. *IOBox* shows the value; a curve is P3. |
| Pad, Comment | *Note* | there | |
| Help patch, F1 | a help patch for each node | there | Better than cables here. |
| Console, Log | problems on the node | other name | |
| FrameCounter, PerfMeter | the app's own display | not | Not a part of a piece. |

## 2. The build list

**39 nodes: 21, 12 and 6.** If fewer are wanted, leave out in this order: *PointScatter*, *MidiIn*, *CSVReader*, *Queue*, *Pipet*.

### What holds for all of them

- **Edges, if nothing else is said:** nothing wired gives the start value. An empty list gives an empty list. A list of different length repeats, as everywhere.
- **Start:** when the block starts again, the memory of the node is new. Nothing fires in the first image.
- **Lists:** "yes" means that each input marked * takes a list, and the answer is a list. At most 10,000.
- **Time** comes from the piece, never from the PC clock. **Chance** comes from the piece too, so a run can be repeated.
- **`Kind`** is a setting that changes what the pins take, as *GetSlice* has it.
- **Size:** S is a few hours, M one or two days, L more. These are guesses for one person and do not count the review.

**Where it is built**

| Recipe | Files |
|---|---|
| **C**: computes | The row in `packages/ix-contracts/src/library.ts` (with `PINS_BY_SETTINGS` when it has a Kind). The sentences in `ix-contracts/src/says.ts`. The shelf in `ix-contracts/src/shelves.ts`. The code in `ix-graph/src/library.ts`, or `lists.ts` for a list node; add it to `STEADY` when it has no memory. A help patch in `ix-help/src/patches.ts` or `draw.ts`. Tests in `ix-graph/test/nodes.test.ts`. Then `npm run docs:gen`. |
| **D**: draws | The row in `ix-contracts/src/draw.ts`, the maker in `ix-draw/src/two-d/shapes.ts` or `three-d/shapes.ts` with its tests. Sentences, shelf, help and docs as in C. |
| **V**: recipe C, and something to see on the canvas | also `ix-canvas/src/viewers.tsx` |
| **H**: recipe C, and facts from the app | also the app: `src/interactive/main/` and its worker, and a fact for the node, in the way `ctx.films` and `ctx.clock` are given today. For a new sort of file also `src/interactive/main/content.ts` and `ix-content/src/parts.tsx`. |

### First batch: what blocks ordinary pieces (21)

**1. `Channel`** [System] · C · M · lists: only when the channel holds one
Reads a channel, and writes a computed value into it. Already decided in [channels.md](channels.md), never built.
- In: `Value` (the kind of the channel), `Write` (event, More). Setting: `Channel` (name).
- Out: `Value` (same kind), `Changed` (event).
- Without a wire on Value it only reads. With a wire on Value and none on Write it writes when the value changes. With Write it writes only then.
- Edges: no name, or a name that does not exist: a problem on the node, and nothing is written. A hand wins over a node. A locked channel is not written. It reads the value of the image before, so a loop cannot hang. Starting again does not reset the channel.
- Use: a puck enters a zone, and `room/warm` goes on; the *Automata* reads it.

**2. `Switch`** [Logic] · C · M · lists: `Which` no; the inputs pass a list on as it is
Chooses one of several inputs.
- In: `Which` (number, 0), `Input 1` to `Input 4`, `Input 5` to `Input 8` (More). Setting `Kind`: Picture (start), Film, Number, Text, Switch, Colour, Point, List, Transform, Layer, Entity.
- Out: `Output` (Kind).
- `Which` is rounded down. 0 is the first, as in *GetSlice*. It goes round over the inputs up to the last one that is wired or written.
- Edges: a chosen input without anything gives nothing, or the empty value of its kind.
- Today's *Switch* does the opposite. See question 7.
- Use: the language channel chooses one of three pictures.

**3. `Lerp`** [Math] · C · S · lists: yes, all three
Mixes two values.
- In: `A`* (0), `B`* (1), `Amount`* (number, 0.5). Setting `Kind`: Number, Colour, Point.
- Out: `Result`*.
- Amount below 0 or above 1 goes on for numbers and points. A colour stays between 0 and 1.
- For Colour, A starts black and B white. So a colour on B and a dial on Amount dims it.
- Use: the strip goes from the colour of day to the colour of night.

**4. `S+H`** [Logic] · C · S · lists: passes a list on as it is
Keeps the value of one moment.
- In: `Input` (Kind), `Sample` (event). Setting `Kind`: Number, Text, Switch, Colour, Point, List.
- Out: `Output`.
- Before the first event it gives the value of the first image. Two events in one image: the later one counts.
- Use: keep the angle that the puck had when it was put down.

**5. `MonoFlop`** [Logic] · C · S · lists: no
On for a time after an event, then off.
- In: `Start` (event), `Seconds` (1 s, 0 or more), `Reset` (event, More). Setting `Again` (More): Begin again (start), Ignore.
- Out: `On` (switch), `Time Left` (number, s), `Ended` (event).
- `Ended` is also the delay of an event. 0 seconds: On stays off, and Ended fires in the next image.
- Reset switches it off, and Ended does not fire.
- Use: a tap lights a word for three seconds.

**6. `Counter`** [Logic] · C · S · lists: no
Counts events.
- In: `Up`, `Down`, `Reset` (events), `Min` (0), `Max` (10), `Step` (More, 1). Setting `Mode`: Clamp (start), Wrap, Mirror, Endless.
- Out: `Value` (number), `At Max` (switch), `Changed` (event).
- Starts at Min. Wrap from 0 to 1 is a toggle. Up and Down in one image cancel out. Max below Min: Min counts, with a problem.
- A score that must stay when the block ends belongs in a channel. Say so in its text.
- Use: each tap shows the next of seven pictures.

**7. `Changed`** [Logic] · C · S · lists: a whole list counts as one value
Fires when a value changes.
- In: `Input` (any value: number, text, switch, colour, point, list), `Margin` (More, 0: how much a number must change).
- Out: `Changed` (event).
- Not in the first image. Nothing arriving after something counts as a change.
- With a Margin it compares with the value at the last event, so slow drifting is found too.
- Use: a short flash when the menu goes to another item.

**8. `AND`**, **9. `OR`**, **10. `NOT`** [Logic] · C · S each
- `AND`, `OR` In: `Input` (switch, several wires, or lists: all are taken together). Out: `Output` (switch). Nothing wired or an empty list: off, for both.
- `NOT` In: `Input`* (switch, off). Out: `Output`* (switch). Lists: yes.
- A number counts as on from 0.5, as everywhere.
- Three nodes, because everybody looks for these three words.
- Use: both pucks lie in their places, and the film starts.

**11. `=`** [Math] · C · S · lists: yes
Are two values the same?
- In: `A`*, `B`* (number or text, 0), `Margin` (More, 0).
- Out: `Result`* (switch).
- A number and a text are never the same. Texts: large and small letters count.
- Not equal is `=` and `NOT`. Greater and less is *Threshold*.
- Use: one word is bright when the chosen item is its own.

**12. `Random`** [Math] · C · S · lists: no; `Count` gives a list
A new number at each event.
- In: `Roll` (event), `From` (0), `To` (1), `Count` (More, 1; 0 to 10,000). Settings: `Whole` (off), `Allow Duplicates` (More, on; off: a whole number never comes twice in a row).
- Out: `Value` (a number, or a list when Count is above 1), `Rolled` (event).
- **Before the first event** it already has a value by chance, rolled when the block starts. Rolled does not fire for it.
- With Whole, From and To can both come. If only one number is possible, it comes again. From above To: the same range.
- When From or To changes, the value moves with them and is not rolled again: the node keeps the share from 0 to 1, not the number.
- In vvvv: `Random`, with the pins Range, Seed, Allow duplicates, Enabled. It has no event; it is switched by Enabled. Ours rolls at an event, because our wires have events.
- Use: each puck that is put down turns the star to another angle.

**13. `RandomItem`** [List] · C · S · lists: takes one, gives one item
One item of a list by chance, another one at each event.
- In: `List`, `Roll` (event), `Reset` (event, More: forgets what has been). Settings: `Kind`: Number (start), Text, Switch, Colour, Point, as *GetSlice*. `Order`: Never twice in a row (start), Each once, Free.
- Out: `Value` (Kind), `Index` (number, from 0; wire it to *Switch* to choose a picture or a film), `Left` (More, for Each once: how many have not come yet), `All Seen` (event, for Each once).
- Each once: every item comes before any comes again. The last of one round is not the first of the next.
- Before the first event: one by chance, and it counts as seen. An empty list: the empty value, Index -1, and Roll does nothing. One item: always that one.
- The list changes: places that are gone are forgotten, new ones have not been seen. It remembers places, not values, so keep the list in one order.
- **It forgets when its block ends.** To see each question once in a whole visit, the node must stand outside the block.
- vvvv gamma has no such node in its library: one patches it from *Random* and *GetSlice*. The name is ours.
- Use: nine questions, another one each time, none twice.

**14. `Randomizer`** [List] · C · S · lists: takes and gives one
A list in random order.
- In: `List`, `Shuffle` (event), `Seed` (More, 0). Setting `Fixed` (off: another order at each start; on: the order comes from Seed and is always the same).
- Out: `List`, `Index` (list: where each one was before; for *GetSlice* on a second list).
- Before the first event the list is already mixed. Shuffle mixes again. With Fixed on it goes to the next fixed order.
- The order changes only at Shuffle, or when the list gets longer or shorter. A new value in the list stays in its place. An empty list: an empty list.
- In vvvv: `Randomizer`, with the pins Input, Seed, Output. Search words: randomize, shuffle, scramble, mix.
- Use: the cards of a memory game lie in another order for each visitor.

**15. `Wanderer`** [Animation] · C · S · lists: `Count` gives one
A value that goes about softly by chance.
- In: `Speed` (0.3 per second, 0 or more), `Centre` (0), `Width` (100), `Count` (More, 1; 0 to 10,000), `Reset` (event, More: another way from now on), `Seed` (More, 0). Setting `Fixed` (off), as *Randomizer*.
- Out: `Value` (a number, or a list when Count is above 1), `Points` (list: places on two ways, X and Y, in the same Centre and Width).
- It never leaves Centre plus or minus half of Width. A new Speed goes on from where it is. Speed 0 holds it.
- In vvvv: `Wanderer (2D)` and `(3D)`, a point that walks about, and `SimplexNoise`, the same idea without memory. One node is enough for us.
- Use: twenty fireflies; a light that breathes and never repeats.

**16. `Round`** [Math] · C · S · lists: yes
Goes to the nearest step.
- In: `Input`* (0), `Step`* (1, 0 or more). Setting `Mode`: Nearest (start), Down, Up.
- Out: `Output`*.
- Step 0 changes nothing. Down for -0.5 gives -1.
- Use: a puck that turns snaps to 12 places.

**17. `Distance`** [2D] · C · S · lists: yes
How far apart two places are, and in which direction.
- In: `From`* (point, 0, 0), `To`* (point, 0, 0).
- Out: `Distance`* (number, in the unit of the points: mm on the table), `Angle`* (degrees, 0 to 360, 0 is up, clockwise, as *Puck*).
- The same place: distance 0, angle 0.
- For the nearest of many: `Distance`, then `MinMax` (29), then *GetSlice*.
- Use: the closer the two pucks, the brighter the line between them.

**18. `FormatText`** [String] · C · S · lists: yes
Puts words and values into one text.
- In: `Text`* (start: `{A} {B}`), `A`*, `B`*, `C`* (More), `D`* (More): text or number, empty.
- Out: `Result`*.
- `{A}` is replaced by A. A letter in braces that does not exist stays as it is. A number is written with at most three digits after the point; for more control *FormatNumber* comes before it.
- Text is an input, so a translated sentence can arrive on a wire.
- Use: "3 of 7 found".

**19. `HitZone`** [Controls] · C · M · lists: yes
Is something inside a zone?
- In: `Points`* (point, 0, 0), `Here`* (switch, on), `Zone At`* (point, 0, 0), `Width`* (200), `Height`* (200), `Margin` (More, 10: how far out it must go before it counts as gone). Setting `Shape`: Circle (start; Width is its diameter, Height is hidden), Rectangle.
- Out: `Inside`* (switch, one for each zone), `Zone` (number: the first zone with something in it, -1 when none), `Count`* (how many points in each zone), `Goes In`, `Goes Out` (events).
- Two lists here do not repeat each other: every point is tested with every zone. `Here` goes with the points. Wire *Puck* Here to it: At stays where the puck was when it is lifted. At most 1,000 zones and 100 points.
- The start is quiet: what already lies in a zone is Inside but fires nothing.
- Use: the puck on one of five places on a map opens the story of that place.

**20. `IOBox`** [Help] · V · M · lists: yes, shows the first items and the count
A value on the canvas: write it, pull it, or look at it.
- In: `Input` (Kind; nothing wired: the value written by hand). Settings: `Kind` (Number, Text, Switch, Colour, Point, List), `Value`, `Min` and `Max` (for the slider).
- Out: `Output` (Kind).
- With a wire it only shows. An event can be looked at with *Counter* before it. Showing must not cost images: at most 10 times a second.
- Min and Max limit only the hand, not the wire.
- Use: one number that sets the speed of four things, and can be tried out in the lesson.

**21. `AudioPlayer`** [Sound] · H · L · lists: no
Plays a sound from the project.
- In: `Play` (event; without a wire it begins with its block), `Stop` (event), `Volume` (1, 0 to 1), `Speed` (More, 1, 0.25 to 4), `Pan` (More, 0, -1 to 1), `Enabled` (More, on). Settings: `File` (content: wav, mp3, ogg, m4a), `Loop` (off).
- Out: `Position` (s), `Length` (s), `Playing` (switch), `Finished` (event; never with Loop).
- No file: silent, no problem. A file that cannot be read: a problem on the node. Play while it plays begins again. When the block ends, it fades out in 0.2 s. At most 32 sounds at once.
- Volume is softened over 20 ms, so a dial makes no clicks.
- A paused piece pauses the sound. Muted in the editor by one button of the app.
- Needs question 1. The sound of films is another job: a switch `Sound` on *Timeline*.
- Use: a sea is heard while the puck lies on the coast.

**As built (21, 22 and 23)**

- **Who plays.** The main window of the app. The one visit runs there, so each sound comes once, however many windows and projectors show the piece. That window is never slowed down while hidden, and may sound without a click. The pages that draw stay silent.
- **Who decides.** The graph (`ix-graph/src/av.ts`) only says which voices there are and where they stand. It is told lengths, levels and devices as facts, so a visit that is played again is the same. `src/interactive/renderer/{av,sound,capture,media}.ts` do it.
- `AudioPlayer` differs from the plan: *Length* is *Duration*, `Start`, `Fade In`, `Fade Out`, `Level` and the choice `Again` are new, and one node has at most 16 voices. Sounds longer than 3 minutes are read from the disk while they play.
- `VideoIn`: Width and Height instead of one Size; `Size` is an output. `AudioIn`: *Bass, Middle, Treble* instead of *Low, Mid, High*.
- **Devices.** The door in `src/interactive/main/devices.ts` opens only for our own main window, and only while a node that runs wants it. A hidden test gets only the made-up devices of Chromium.
- **Names stay.** The names of a camera and a microphone are not kept in a library block, as the name of a sender.
- **Left out:** the list `Bands`, `Beat`, "What plays" as a source, several speakers in the room, the values of camera and microphone in a recorded visit.
- Tests: `tests/interactive/{sound-page,capture-page,av}.cjs`. None can reach a real device.

**As built: the sound of films (2026-12-26)**

- **Who plays.** The same window and the same mixer. The pictures stay muted everywhere: preview, output windows, native engine. A film is one sound by its `player`, on however many screens it is.
- **Who decides.** `Timeline` keeps what one hears (`FilmSound` in its memory); `ix-graph/src/film-sound.ts` adds the fades of the Automata. A film in front that has a sound takes the sound of those behind it, as it takes the picture; a title, an image and a film without a sound do not.
- **Old projects.** `Sound` is a setting that counts as off where it is not written, and that is written into each new Timeline (`fresh`). So no saved project becomes loud. An input called *Volume* or a track called *Level* that was there before keeps its name, and ours is left out.
- **Own reader.** An `<audio>` on a film decodes its pictures too, and reads a HAP film whole: 405 MB in 8 s in a trial. `src/interactive/main/film-sound.ts` reads the plan of the file once, then only the sound of each second. `src/interactive/renderer/film-sound.ts` decodes blocks of 1 s and lays them on the clock of the sound card 0.6 s ahead.
- **In time.** The clock of the visit leads. Drift is taken out in steps of at most 2 ms where two blocks go over into one another; more than 30 ms for three images is a jump, with a soft cut. Loops and the starts of clips are told ahead, so they have no gap.
- **Measured** with a flash and a tone each second, software renderer, no speaker: see `tests/interactive/film-sound.cjs`. The picture is taken as seen 45 ms after its image was computed (`PICTURE`). The native engine was only read, not measured: its windows show an image one or two frames after it was told, much as the Chromium output does.
- **Delay** in *Outputs > Sound*, kept on this PC: above 0 a delay line for all sounds; below 0 only films, because nobody knows a touch before it comes.
- **Blackout** is a gain of its own behind the limiter, beside Volume and Mute. `main/outputs.ts` says it, so it is the same from the desk, the page Show and the remote page, and at the change of project in a show. *Level* follows the sound itself also in the dark: the piece goes on underneath, and nothing jumps when the light comes back.
- **Left out:** webm (no film for this app at all), MP3, Apple Lossless and Dolby in a film. Live feeds: the workers of NDI would have to hand over their sound frames as well; Spout has none. A film from a web address: a source of its own that loads and keeps it. A Timeline that is content of another Timeline is heard for as long as it runs, not by the fades of the outer one.

### Second batch: what makes a piece richer (12)

**22. `VideoIn`** [Video] · H · M · lists: no
The picture of a camera of this PC.
- In: `Enabled` (More, on). Settings: `Device` (name; empty is the first one), `Size` (1280 x 720 at the start), `Mirror` (on).
- Out: `Picture`, `Running` (switch).
- No camera, or it is taken by another program: nothing, and a problem on the node. It tries again every 3 s. The camera is closed when no node uses it. The project keeps the name, not a number, so another PC finds or misses it honestly.
- Needs question 2. Use: the visitor stands in the picture as a shadow of stripes.

**As built: sounds without a file (2026-12-28)**: *WindSound*, *WaterSound*, *EngineSound*, *TurbineSound*, *NoiseSound*, *ToneSound* and *SoundPlace*. What was found as open source, why it is own code, and what was measured: [sound-effects.md](sound-effects.md).

**23. `AudioIn`** [Sound] · H · L · lists: `Bands` is one
How loud it is, in all and by pitch.
- In: `Gain` (1, 0 to 20). Settings: `Source`: What plays (start), Microphone; `Device` (More); `Band Count` (More, 16; 1 to 64).
- Out: `Level`, `Low`, `Mid`, `High` (0 to 1), `Bands` (list, 0 to 1), `Beat` (event).
- No sound or no permission: all 0; no permission is also a problem on the node.
- The numbers are made in the app, not recorded. A replay of a run gets 0. Nothing is stored.
- `Beat` is a guess, at most 5 in a second.
- Needs questions 1 and 3. "What plays" needs no microphone. Use: the rings move with the music.

**24. `Oscillator`** [Animation] · C · M · lists: yes
Follows a value like a spring: too far, and back.
- In: `Input`* (0), `Time` (0.5 s, 0 or more: one swing), `Bounce` (0.5, 0 to 1: 0 does not swing over, 1 swings for ever). Setting `Kind`: Number, Point.
- Out: `Output`*.
- Starts at the first input, at rest. A list that gets longer: the new ones begin at their own value. Time 0 follows at once. Count in small fixed steps, so a slow PC gives the same swing.
- Use: a word that jumps into its place.

**25. `ImagePlayer`** [Video] · H · M · lists: no
A folder of images, one of them on the wire.
- In: `Index` (0). Setting `Folder` (a folder in Content).
- Out: `Picture`, `Name` (text), `Count` (number).
- In the order of the names, 2 before 10. Index goes round. An empty folder gives nothing, Count 0. At most 1,000 images. The next and the previous one are loaded ahead; until a picture is there, the last one stays.
- `Index` is one number: no node that draws takes a list of pictures today.
- Use: a slideshow; a time-lapse that the puck turns through.

**26. `SplitText`** [String] · C · S · lists: gives one
Cuts a text into parts.
- In: `Text` (empty). Setting `By`: Letters (start), Words, Lines, Comma.
- Out: `Parts` (list of texts), `Count`.
- An empty text gives an empty list. A letter with an accent or an emoji stays whole. Spaces around words are dropped.
- For words that write themselves use *Part* on *Text* (part 3), because there the line keeps its place.
- Use: the letters of a name fly on a circle.

**27. `CSVReader`** [Data] · H · M · lists: gives them
A table from a file: names, years, places, words.
- In: `Row`* (0). Settings: `File` (csv or tsv), `Column` (name of the column), `Kind`: Text (start), Number.
- Out: `Value`* (the cell in that row), `Column` (the whole column as a list), `Count` (rows), `Columns` (list of the names).
- The first line holds the names. Comma, semicolon and tab are found by itself; so is a decimal comma in a number when the separator is another. UTF-8, with or without a mark at the start. An empty cell is "" or 0. A cell that is no number: 0, and a problem that names the row. Row goes round. At most 10,000 rows and 5 MB. A changed file is read again while one edits.
- For several columns: several nodes with the same file. The file is read once.
- Use: 120 finds with year and place, drawn as dots on a map.

**28. `PointScatter`** [List] · C · M · lists: gives them
Places on a flat field by chance, but well spread: none lies on another. The small sister of the *Scatter* that is being built for surfaces.
- In: `Count` (50, 0 to 10,000), `Space` (0, 0 or more: the smallest distance between two places; 0 is automatic, as wide as Count allows), `Width` (1000), `Height` (800), `Centre` (point, 0, 0), `Seed` (0). Setting `Shape`: Rectangle (start), Circle (an ellipse when Width and Height differ).
- Out: `Points`, `X`, `Y` (lists, as *GridSpread*), `Count` (number: how many found a place).
- The same inputs always give the same places. A higher Count keeps the first ones where they are, when Space is not automatic. So 100 stars can appear one by one.
- When not all fit, it gives those that do, and a problem: "only 140 of 200 fit: make Space smaller". Count 0, or a Width or Height of 0: empty lists.
- The unit is that of what one draws with. **On the table it is mm from the top left corner,** so Centre must be the middle of the table; the new outputs of *Table* (part 3) give it. On a screen 0, 0 is the middle.
- No memory, so it belongs in `STEADY`. Chance comes from Seed only, by the `chance(seed, k)` of `lists.ts`. Another scatter at an event: *Random* with Whole on Seed.
- Today one needs two *RandomSpread* with two different seeds. With the same seed all places lie on one line, and with two they still clump.
- In vvvv: `RandomSpread (2D)`, which clumps too; the installation has no node for well-spread points. In cables the nearest are `Array.RandomNumbersArray` and `Array.ReduceArray3`, which takes near duplicates out. Search words: random points, poisson, strew, stars. The word "scatter" must bring the new *Scatter* first.
- **Before one builds it, look at the finished *Scatter*.** If that one also takes a flat rectangle, keeps a smallest distance and gives plain lists for 2D and the table, this node is not needed.
- Use: 80 leaves over the whole table, none on top of another.

**29. `MinMax`** [List] · C · S · lists: takes one or several
The smallest, the largest, the sum and the average of numbers.
- In: `Input` (number or list, several wires; lists are taken together).
- Out: `Min`, `Max`, `Sum`, `Average` (numbers), `Min Index`, `Max Index` (which one it was, from 0), `Count`.
- An empty list: all 0, and the two Index are -1. Two are the same: the first counts.
- One node instead of five. Two wires on Input give the smaller of two numbers. The name is ours.
- Use: the picture that lies nearest to the hand grows.

**30. `Sort`** [List] · C · S · lists: takes and gives them
Puts a list into order.
- In: `List`, `By` (list, More: sort by these values instead). Setting `Mode`: Up (start), Down, Reverse.
- Out: `List`, `Index` (list: where each one was before; for *GetSlice* on a second list).
- Numbers by size, texts by the alphabet, with numbers in them by size. Mixed: numbers first. Points and colours need By; without it the order stays, with a problem. A shorter By repeats.
- Random order is *Randomizer*. Use: the years of a table from old to new.

**31. `Queue`** [List] · C · S · lists: gives one; takes one value at a time
Keeps the last values: a trail.
- In: `Input` (Kind), `Every` (0.05 s, 0.01 or more), `Count` (30, 1 to 1,000), `Insert` (event, More: when wired, it keeps one value per event and Every does not count), `Reset` (event, More). Setting `Kind`: Number, Point, Colour, Text.
- Out: `List` (the newest first), `Count`.
- Begins with one value and grows. With Insert it begins empty. Every is in seconds, so the trail is as long on a slow PC.
- Use: a tail behind the puck; the last five words that were chosen.

**32. `PointDragger`** [Controls] · H · L · lists: gives one
Places that a finger can take and move.
- In: `Points` (list: where they lie at the start), `Radius` (60 mm, 1 or more), `Width`, `Height` (More, 0 is no limit: the field they stay in), `Centre` (More, point: the middle of that field), `Enabled` (on), `Reset` (event).
- Out: `Points` (list), `Down` (list of switches), `Which` (the last one that was touched, -1 at the start), `Dropped` (event).
- Several fingers move several places at once. Two fingers on one: the first holds it. The nearest place is taken, not the one on top. When Points changes from outside, the ones that were not moved yet follow.
- It uses the fingers of the table (mm), not a drawing. So it does not wait for touch on flat drawings. First, what *Touches* gets from the app must carry a number for each finger.
- Use: visitors put seven pictures into the right order.

**33. `SamplePath`** [2D] · C · M · lists: yes
A place on a line, for things that travel.
- In: `Part`* (0, 0 to 1; outside it goes round), `SVG Path` (text, as *Path*), `Points` (list, More: used instead of the path when wired), `Closed`, `Smooth` (More, off; only for Points).
- Out: `Point`*, `Angle`* (degrees, the direction of travel, 0 is up), `Length` (number).
- Even speed along the whole line. No line: 0, 0. A path of several pieces is taken as one, with a jump.
- The reading of a path must be shared with `ix-draw`, not written twice. Keep the result for one path; do not compute it in each image.
- Use: ships go along their routes.

### Third batch: larger pieces and other devices (6)

**34. `ParticleSystem`** [2D] · C · L · lists: gives them
**In 3D it is built** (2026-12-27, [particles.md](particles.md)), with other pins. What follows is the flat one, not built.
Small things that are born, fly and vanish.
- In: `At`* (point), `Rate` (50 per second, 0 to 1,000), `Life` (2 s, 0.1 to 20), `Speed` (200 per second), `Direction` (0 degrees, up), `Spread` (360 degrees), `Gravity` (0), `Turbulence` (More, 0), `Burst` (event, More), `Burst Count` (More, 50), `Seed` (More, 0), `Enabled` (on; off lets the last ones fly out).
- Out: `Points` (list), `Age` (list, 0 to 1, for colour and size), `Angle` (list), `Count`.
- At most 5,000 at once. When it is full no new ones are born, and a problem says so. Any drawing node makes them visible, also in 3D through *Point (Split)*.
- Compute each place from its birth, its seed and the time, and keep only the births. Then a run can be repeated and the memory stays small. **Measure first** whether 5,000 hold 60 images per second on a small PC, and set the limit by that.
- Use: sparks when an answer is right.

**35. `ModelParts`** [3D] · D · L · lists: yes
**Built 2026-12-26, with another aim: a finger or a wire selects a part, which is lit, named and placed.** It stands behind a *ModelFile* and has no `File` of its own. Its pins are in `ix-contracts/src/draw.ts`. Not built from the list below: `Part Transform`, `Explode`, `Show`, one entity for each part.
The parts of a glb file, one by one.
- In: `Transform`*, `Part Transform`* (one for each part), `Explode` (0, 0 or more: each part moves away from the middle by that share), `Show`* (switch, on), `Material`* (More), `Size`, `Shadow` (More), `Enabled` (More). Settings: `File`, `Parts` (names with a comma; empty is all).
- Out: `Entity` (list), `Count`. The inspector shows the names, to pick from.
- A name that the file does not have: a problem that lists the closest names. No file: nothing.
- The movement of the file does not play here. Its text must say so.
- Use: a machine opens when the puck turns.

**36. `Pipet`** [Colour] · H · L · lists: yes
The colour of a place in a picture.
- In: `Picture`, `At`* (point, 0.5, 0.5; 0, 0 is the top left corner, as *LEDStrip*), `Width`* (0.1, 0 to 1: how large a piece is averaged; 1 is the whole picture).
- Out: `Colour`*, `Brightness`* (0 to 1).
- The answer comes some images late. At most 30 times a second and 256 places. Nothing wired: black.
- It needs a way back from the graphics card, on both engines. A *LEDStrip* that follows a picture does not need this node.
- Use: the words take the colour of the film behind them.

**37. `OSCReceiver`** [IO] · H · M · lists: gives them
Hears values that another program or device sends.
- In: `Enabled` (More, on). Settings: `Address` (start `/value`), `Port` (9000), `Kind`: Number (start), Text, List.
- Out: `Value` (Kind), `Received` (event).
- Before the first message: the empty value of the Kind. The last one stays. Several numbers in a message: Number takes the first one. Several nodes share one port. A port that is taken: a problem. Many messages in one image: the last one counts.
- Needs question 5. Use: a sensor box makes the wind stronger.

**38. `OSCSender`** [IO] · H · M · lists: yes, as one message
Sends values to another program or device.
- In: `Value` (number, text, switch, or list), `Send` (event, More; without a wire it sends when the value changes). Settings: `Address`, `Target` (a device by its name in the room, so no network address stands in the patch), `Most Per Second` (More, 30, 1 to 60).
- Out: none.
- No target: it sends nothing and says so. While one edits it sends only when the outputs are on, so that nothing in the room moves by accident.
- Needs question 5. Use: a mark in the film starts the light desk.

**39. `MidiIn`** [IO] · H · M · lists: no
A knob, a slider or a key of a MIDI device.
- Settings: `Device` (name; empty is any), `Channel` (0 is any), `Kind`: Control (start), Note; `Number` (0 to 127), and *Learn*: move the knob, and it is filled in.
- Out: `Value` (0 to 1), `On` (switch), `Goes On` (event).
- Before it moves: 0. A device that is pulled out: the last value stays, with a problem; when it comes back, it goes on.
- Needs question 6. Use: the author tries out five values with real knobs.

### How chance works

The owner asked for a node that randomizes. In vvvv that word is *Randomizer*: a list in another order. People also mean other things by it:

| One wants | Node | In vvvv gamma |
|---|---|---|
| a new number at an event | *Random* | Random |
| one item of a list, not the same again | *RandomItem* | none; patched from Random and GetSlice |
| the whole list in another order | *Randomizer* | Randomizer |
| a value that wanders softly | *Wanderer* | Wanderer, SimplexNoise |
| flat places that are well spread | *PointScatter* | none; RandomSpread (2D) clumps |
| places on a shape or a model | *Scatter*, being built | none found |
| a list of numbers that hold still | *RandomSpread* (exists) | RandomSpread |

*Random* and *RandomItem* are not one node with a setting: From and To mean nothing for a list, and "each once" means nothing for numbers with a point. Whole numbers, "not twice" and "each once" are settings.

**Rules for the builder**

- `evaluateFrame` is pure. For the first four, take chance only from `ctx.random()`: it is made of the visit, the run, the node and how many it has drawn (`chance()` in `ix-graph/src/evaluate.ts`). So two nodes differ, a new run of the block differs, a new visit differs, and a saved visit goes on the same.
- **Draw only at an event or when the memory is made,** and the same number of times for each event. Never in every image: then 30 and 60 images per second would give different pieces. Two events in one image are two draws.
- *Randomizer* and *Wanderer* draw one seed and keep it. All else comes from that seed, by the `chance(seed, k)` that *RandomSpread* has in `ix-graph/src/lists.ts`. *Wanderer* adds up its time as *LFO* does, and is a soft line between fixed numbers. So no list stands in the memory.
- None of these four belongs in `STEADY`.
- **Tests:** the same visit twice is the same; saved in the middle it goes on the same; 30, 60 and 144 images per second give the same; two nodes, two runs and two visits differ.

**One thing to repair for all of them.** The number of the visit begins at 0 each time a piece is started from nothing (`startVisit` in `ix-logic/src/step.ts`), and nothing else in it tells one start from another. So the first visitor after each such start gets the same "chance" as after the last start, and an author who starts ten times sees the same number ten times. Give the visit one more number, chosen by the app at the start and saved with the visit, and mix it into `chance()`. Size S. Tests and replays give a fixed one.

**And the *Automata*?** It does not choose by chance today: an arrow has no weight, and its `step` is kept free of chance on purpose. So nothing contradicts. A story that goes on by chance is made like this: *Random* with Whole writes a *Channel*, and each arrow asks for its number (`next is 2`). Roll before the arrows leave, for example on entering the state, because a channel is heard later than the event. This should be a help patch. Do not build a second kind of chance into the arrows.

### Being built: Scatter and CopyToPoints

**Taken by another agent.** The owner means scattering as in Houdini: points on a shape or a model, and then a second node that puts another shape or model on each point. Both take none of the 40 places. What this comparison found, for whoever builds them:

- cables has `Gl.SurfaceScatter`. Its ways are: on the corners, in the middle of each face, along the edges, or by chance on the faces. It gives places, sizes and turns as lists, and has a seed. It also has `Array3Scatter`, which copies points to other points, and `Gl.TextureToRandomPoints`, which takes points from a picture.
- In the node library of vvvv 7.2 no such node was found.
- three.js has `MeshSurfaceSampler` in the version that we already use.
- Points only where a picture is bright: a wish for later, size L. It must read a picture back from the graphics card, as *Pipet* does.
- *PointScatter* in this list is only the flat case, as lists for 2D and the table.

### Frames: ForEach first, then Repeat

vvvv has the regions *ForEach* and *Repeat*: a frame on the canvas whose inside runs once for each item, or a number of times. **They are handled with the owner separately, ForEach first.** They are no nodes of this list and take none of the 40 places.

| What | With the frames |
|---|---|
| *Attractor* (pushes places away or pulls them) | **Taken out of this list.** *Distance*, *Map (Range)* and *Lerp* inside ForEach do it. Make a ready block of it. |
| *MinMax* | Possible with a Repeat that hands a value on. Keep it: one node instead of a loop. |
| Lists on *Damper*, *Threshold*, *Animator*, *Oscillator* | Not needed if each item in the frame keeps its own memory. Then build these for one value, and do not start their list form. |
| *HitZone* with many zones | One zone in a frame would do. Its list form stays easier. |
| All others | Still needed. *S+H*, *Counter*, *MonoFlop*, *Random* become more useful, with one memory for each item. |

Two things the frames must settle, because this list leans on them: each item keeps its own memory when the list gets longer or shorter, and the place of the item is mixed into `ctx.random()`. Without the second, every item would roll the same number.

### Considered, and better without a new node

| Wish | Instead |
|---|---|
| Score, progress, "already seen" | a channel and *Automata*, with a help patch |
| Clamp, Frac, Sqrt, Negate | *Map (Range)*, *Modulo*, *Power*, `*` with -1, and search words |
| Metronome | an event on *LFO* |
| Typewriter | *Part* on *Text* |
| Spiral | *CircularSpread* |
| Nearest | *Distance*, *MinMax*, *GetSlice*: a help patch |
| Hold a finger, long press | a pin on *Touches* and *Touchable* |
| Table size | outputs on *Table* |
| Syphon on macOS | *SpoutReceiver*, see part 3 |
| Chart, snow, stars, slideshow | help patches from *Rectangle* or *Points* with lists |
| Before and after, quiz, waiting | the ready blocks in the Library |
| Colour picker | *Dial* and *FromHSL*: a help patch |

## 3. What to improve in the nodes that exist

### Pins and settings, the useful ones first

| Node | Change | Size |
|---|---|---|
| *Touchable* [2D] | **Built 2026-12-26.** Not the node but the app: the real table and the screens must send their touches to flat drawings. This stops more pieces than any missing node. | L |
| *LFO* | Setting `Shape` for Wave: Sine (as today), Triangle, Square, Sawtooth. Event `New Wave` (that is the metronome). `Reset` and `Pause`. | S |
| *Animator* | Setting `Easing` from the curves that *Timeline* already uses (`ix-graph/src/ease.ts`). `Delay`. `Reset`. | M |
| *Damper* | Setting `Kind`: Number, Point, Colour, Angle (Angle goes the short way over 360). | M |
| *Timeline* | `Stop`, `Pause`, `Speed`, `Seek`. Later `Sound`. | M |
| *Touches* | **Built 2026-12-26 (not Held on *Touchable*).** `Down` (event), `Held` (event after `Hold Seconds`), a number for each finger as a list. The same Held on both *Touchable*. | M |
| *Table* | Outputs `Width`, `Height` in mm and `Middle` (point). | S |
| *Text* [2D] | `Part`, 0 to 1, as *Path*. The line keeps its place while it is written. | S |
| *CircularSpread* | `Part` above 1; a list on `Radius`, or an `End Radius`. Then it makes spirals. | S |
| *LinearSpread*, *GridSpread* | Setting `Ends`: Between (as today) or On the edge. *GridSpread* also `Shift Rows` for a honeycomb. | S |
| *GetSlice* | `How Many` (More, 1). Above 1 it gives a list from Index on. | S |
| *SpoutReceiver* | On macOS it receives Syphon, so one patch works on both. Its name says both. The receiver for macOS is in the repo; its way into Interactive is not tried. | M |
| *FrameDelay* | Setting `Kind`. | S |
| *Preview* | It says "see *IOBox*" for numbers. A small curve of the last 10 seconds belongs on *IOBox*. | M |
| *LocalTime* | `Date` (day of the month), `Month`, `Year`. | S |
| *FilmInfo* | `Width`, `Height`. | S |
| *Path* | A setting `File` for an svg. Shapes and lines only, no styles. | M |
| *Stroke* | Ends: Arrow. | S |
| *Damper*, *Threshold*, *Animator* | Lists. Only if ForEach does not do it. | M |

### Start values

| Node | Today | Better | Why |
|---|---|---|---|
| *LFO* Speed | 1 per second | 0.2 | One wave a second is hasty on a wall, and near to a flicker with Square. |
| *Power* A | 1 | 2 | 1 to any power is 1. One changes B and sees nothing. |

First check what an old project does: if it does not keep the value it was made with, leave both as they are.

### Words in the texts

- *LinearSpread*, Width says "from the lowest place to the highest one". In truth the values lie in the middle of their shares: Width 1000 and Count 10 go from -450 to 450. *GridSpread* has the same sentence for columns and rows. Correct the text, or add `Ends`.
- *RandomSpread* must warn: for X and Y take two different seeds, or all lies on one line. Move the word "scatter" from it to the new *Scatter*.
- *Transition* and its search words speak of a picture. Its Kind has none. Point to *Blend* and *Dissolve*.
- Several names stand on two shelves: *Threshold*, *Transform (SRT)*, *Group*, *Mask*, *Text*, *Fill*, *Renderer*, *Touchable*. The browser should always show the area behind them, also in help texts.
- *HourToValue* has one fixed meaning. Keep it, it is easy. Show it below *LocalTime*.
- `docs/INTERACTIVE-NODES.md` prints "**undefined:**" on the shelf Logic, because the first group there has no name. Repair it in `scripts/gen-interactive-docs.cjs`, or give the group a name.

### Shelves and order

- **Logic:** *Automata* first, alone. Then *Decide* (Switch, Threshold, =, AND, OR, NOT, Changed), *Keep and count* (S+H, Counter, MonoFlop, FrameDelay), *Several projects*.
- **Values:** Map (Range) first, then Lerp, Round, Random, the four signs, then the rest. A new group *Words*: FormatNumber, FormatText, SplitText.
- **Time:** LFO, Animator, Damper, Oscillator, Wanderer, Transition, Timeline, then the clocks.
- **Lists:** *Make* (the Spreads, PointScatter, Cons), *Change* (Sort, Randomizer, Queue), *Take* (GetSlice, RandomItem, MinMax).
- **Channels:** the node Channel beside *New channel*.
- **Controls, Touch:** Touches, HitZone, PointDragger.
- **Pictures** gets a group *Colour*. A new shelf **Sound** comes with the first sound node, and **Devices** with the first device. No empty shelves.
- The shelf Shaders is left to the other agent.

### The search

**Tested** with the real functions, on a sample project: the node browser (`findNodes` in `packages/ix-canvas/src/search.ts`) with 283 words, and the search of the assistant (`packages/ix-mcp/src/library.ts`) with 47.

| Result in the node browser | Words |
|---|---|
| The right node is in the first three | 81 |
| Something is found, but nothing that helps | 36 |
| A wrong node comes first | 3 |
| Nothing | 163 |

That was with 140 nodes. **Again with the texture effects, 171 nodes:** 79 right, 51 of no help, 5 wrong, 148 nothing. The lists below are from the first run.

In the assistant's search 30 of 47 answer "Nothing fits".

**A. Nothing is found, but we have it.** Add these as search words:

| Node | Words |
|---|---|
| *Map (Range)* | maprange, mapclamp, clamp, normalize |
| *Transition* | interpolate |
| *Power* | sqrt |
| `-` | negate |
| *CircularSpread* | polar, circlespread |
| *Point (Join)*, *Point (Split)* | vector2, vec2 |
| *LFO* | oscillator, sinewave, sawtooth |
| *Animator* | ease, tween |
| *Curve* | bezier |
| *Threshold* | `>`, `<`, greater than |
| *Automata* | ifelse, statemachine |
| *FormatNumber* | tostring |
| *LocalTime* | day of week |
| *VideoFile* | videoplayer, player |
| *NDIReceiver* | videoin |
| *ImageFile* | filetexture, show image |
| *Touches* | tuio, multitouch |
| *LEDStrip* | artnet, sacn |
| *Touchable* | hittest, raycast |
| *Dial* | knob |
| *Toggle* | checkbox |
| *ValueToColour* | colorramp |
| *Renderer* | scenewindow |
| *Transform (SRT)* | transformsrt, translate |
| *New channel* | publicchannel |
| *Switch* | router |
| *Camera*, *OrbitCamera* | lookat, orbitcontrols |
| the four Spreads | instancing, instancer, clone |
| *Points* | pointcloud |
| *Fill* | opacity |
| all with colour | color, colors, color picker |
| *Text* | text size |
| *Stopwatch*, *Timeline* | pause, restart, reset, timer 10 seconds |

**B. Nothing is found, and there is no node.** After the build list, many of these find one:
quantize, ceil, snap, max, minmax, lerp, vector3, xyz, wander, randomwalk, spring, square wave, interval, metronome, metro, bang, trigger, flipflop, monoflop, togedge, s+h, sample and hold, gate, onopen, xor, equals, =, foreach, iobox, integrator, ringbuffer, queue, sort, reverse, resample, zip, average, reduce, concat, replace, substring, uppercase, typewriter, expression, formula, csv, json, xml, spreadsheet, filereader, webcam, imageplayer, lottie, audio, sound, music, audioplayer, fft, beat, microphone, keyboard, gamepad, midi, serial, arduino, udp, http, websocket, syphon, gesture, swipe, pinch, dropdown, colorpicker, rgba, spiral, phyllotaxis, teapot, physics, collision, heightmap, particlesystem, select, sequencer, console, print, debug, tooltip, fps, framecounter, nearest, proximity, zone, hold finger, long press, two pucks, qr, screenshot, record, slideshow, before and after, language, graph, chart, snow, stars.

**C. A wrong node comes first:** fract and frac give *Noise* (want *Modulo*); texture gives *DrawPicture* (want *ImageFile*).

**D. Something is found that does not help.** Examples: round gives *CircularSpread*; floor gives *AxisAndGrid*; min gives *FilmInfo*; distance gives *Absolute*; delay gives *Feedback*; counter gives *FormatNumber*; count gives *LinearSpread*; angle gives *Puck*; not gives *Note*; osc gives *Kaleidoscope*; drag gives *XYPad*; length gives *FilmInfo*; folder gives *SceneFile*; log gives *Automata*; and, or give about 40 nodes each; rain gives *FromHSL* (from "rainbow"); fire gives *Button*; win gives *Preview* (from "window"); light gives *Glow* before *LEDStrip*; map gives *MapColour* before *Map (Range)*.

**Words of chance, tested later** (22 words): randomize, randomise, randomizer, shuffle, scramble, dice, roll, seed, random item, random points, poisson, surface scatter and for loop find nothing. random, chance and scatter find *RandomSpread*.

**How to repair it, best first**

1. **Names without signs.** `maprange` must find *Map (Range)*, `transformsrt` *Transform (SRT)*. Compare names without spaces and brackets. S.
2. **The two spellings.** color and colour, gray and grey, center and centre are the same word. S.
3. **The words of table A** as tags in `ix-contracts/src/library.ts` and `draw.ts`. S.
4. **A whole word beats the start of a word.** Then rain is not rainbow. S.
5. **Words that need an answer, not a node.** Bang, score, physics, arduino, http: one line in the browser, such as "Score: a channel that the Automata counts up", with a button to the help patch. M.
6. **The ready blocks** of the Library in the same search: slideshow, quiz, language, before and after. M.
7. **Signs:** `>`, `<`, `=`, `%`. Leave out "and", "or", "the" only when other words stand beside them. S.
8. **One list of words for both searches,** the browser and the assistant. Today they are two, and fail on different words. M.
9. **Keep it true:** a test with the words of this page and the node each must find. S.

## 4. Questions for the owner

1. **How does sound leave the app?** Two ways: the browser part of the app plays it on the sound card of the PC (quick, the same on all three systems, no new dependency), or the room mixer of ArtLux Show plays it (directions, many speakers, more work). *Recommendation: the first one now, in stereo. The pins stay the same if the mixer comes later.*
2. **May the app open a camera?** Today it refuses every permission. *Recommendation: yes, only for the app's own window, only while a VideoIn runs, with a sign on the node. Nothing is recorded.*
3. **May the app open a microphone?** *Recommendation: yes in the same way, but later. The setting "What plays" needs none and serves most pieces.*
4. **Body and hand tracking from the camera?** The library for it is already in the repo. *Recommendation: not now. First the camera; ask again after the first class.*
5. **OSC in and out on the network?** It is also the way to sensor boxes and light desks. *Recommendation: yes, in the third batch. Receiving only on a port that the author opens, sending only to devices named in the room. No other network, and no serial port.*
6. **MIDI devices?** They need a permission too, no new dependency. *Recommendation: yes, but last. Only input.*
7. **What happens to today's Switch?** In vvvv, *Switch* chooses one of several inputs. Ours sends one picture to one of two places. *Recommendation: the new node gets the name Switch. The old one is renamed Route and goes on working in all projects.*
8. **May a node write into a channel?** [channels.md](channels.md) says yes, and the node *Channel* does it. *Recommendation: yes, build it first. Without it, the logic cannot hear a number that a patch computes.*
9. **New kinds of files in Content: sounds, tables (csv), and folders of images?** *Recommendation: yes, all three, copied into the project like films.*
10. **Particles: up to some thousand, computed on the processor?** *(In 3D answered since: on the card, up to 100,000. Open for flat drawings.)* Millions would need another renderer path that does not run everywhere. *Recommendation: yes, some thousand. Measure before the limit is written down.*
11. **Shall chance be new at every start of the piece?** Today the first visit after a start from nothing repeats the chance of the last start. *Recommendation: yes, new each time, with a fixed number only for tests.*

## 5. What was not checked

- No node was run in the app for this page, and no student has tried a proposal. Sizes and limits are estimates.
- The texture effects were still being built when the search was tested the second time. Run the words again when they are done. The assistant's search was tested only before them.
- vvvv 8.0 and 7.1 were not read. Of the list of cables only the names and short texts were read, and one page (SurfaceScatter). Fuse is known only from memory.
- That chance repeats after a start was read in the code, not seen in the app.
- Whether both engines can give a colour back fast enough, and how many particles hold 60 images per second: to be measured by who builds it.
