# A library for sound: better sounds, and nodes to build your own

> **Status:** 2026-12-28, a plan, **postponed by the owner the same day**: *document this plan but we will not implement right now*. Nothing here is built, and nothing is to be built without a new yes. When it is taken up again, begin with §14 (four decisions) and step 1 of §11. **Asked for by the owner:** *enhance the sound generation algorithms and make a node library, start with a very detailed plan.*
> Part of [ArtLux Interactive](../artlux-interactive.md). What exists and where its numbers come from: [sound-effects.md](sound-effects.md). Beside it: [node-gaps.md](node-gaps.md) (sound of files and films), [node-standard.md](node-standard.md), [regions.md](regions.md).
> Signs: **[code]** read in our code · **[web]** read on the page of the maker, 28 December · **[memory]** known from the literature, the source must be opened before its number is used · **[guess]** to be measured.

## 1. In short

1. **A wire that carries sound.** Today each sound node goes straight to the speakers, so nothing can be put behind it: no echo, no filter, no mix. With a wire, a sound is patched like a picture.
2. **Better sounds.** The seven that exist get a second generation, one at a time, each compared with real recordings. Five new ones follow: rain, thunder, fire, a hit, a creak.
3. **A sound from a recording that never repeats**, for all that cannot be computed well: birds, a real reef, a crowd.
4. **A real place for each sound**: distance, dull far away, behind a wall, under water. First for two speakers, then for speakers around a table.
5. **Your own sound node**, in code, as there is one for pictures.

**The ear decides.** Nobody has listened to a sound of ours and judged it yet. So the first step builds the way to judge, before any sound is changed.

**Good moment:** the sound nodes are in no release yet (0.40.0-rc.3 is older than they are). Until the next one, pins may still change without breaking the project of anybody but us. **If a release comes before this plan is taken up, that is over:** then pins may only be added, never renamed or removed, and a new sound needs a new version of its node.

## 2. What we have, and what is weak

Eight nodes make sound or place it: *WindSound, WaterSound, UnderwaterSound, TurbineSound, EngineSound, NoiseSound, ToneSound*, and *SoundPlace* [code]. Each costs 0.1 to 0.4 % of one core.

| | Weak today [code] | What one hears |
|---|---|---|
| **All** | go straight into the mixer; nothing between | cannot be shaped or combined |
| **All** | what wanders goes from one random place to the next at one speed | after a minute it feels even; real weather has long and short changes at once |
| **All** | dry: no room, no reflection from water or ground | "beside the picture", not in it |
| **Wind** | three bands of noise, three fixed whistles | the same wind at every place: no leaves, no ropes of a certain thickness |
| **Turbine** | one source at the hub that gets louder and quieter | the blades do not come and go in space |
| **Water** | washes and slaps come by chance, not from the wave one sees | sound and picture agree only through *Rise* |
| **Underwater** | tones of snaps and fish set by hand | the least certain of all; one kind of fish call |
| **Engine** | pulses through four fixed filters | small and thin; no exhaust above or below the water, no start that struggles |
| **Tone** | one steady tone | a lab tone; nothing between it and a file |
| **SoundPlace** | gives *Volume* and *Pan* as numbers, for two speakers | far things are quieter, but not duller; nothing is behind, or behind something |

## 3. What others have

| | What it has [web] | What we take |
|---|---|---|
| **vvvv, [VL.Audio](https://github.com/vvvv/VL.audio)** | links that carry sound; Oscillator, Noise, ADSR, WaveTable, Granulator, sampler with buffers, StepSequencer; Filter, IIR, WaveShaper; StereoMixer, MatrixMixer; FFT, WaveForm; WavWriter; its own processor patched by the user | the idea of the wire, the granulator, the matrix for many speakers, the own processor. No code |
| **[cables.gl](https://cables.gl/ops/Ops.WebAudio)** | AudioBufferPlayer, Input, Output, Gain, BiquadFilter, CutFilter, ThreeBandEqualizer, Delay, Convolver, Waveshaper, Panner, Mixer, Analyzer, FFTAreaAverage, AnalyzerTexture, WaveformMesh, ClockSequencer, MusicalScales | the small set of effects a beginner needs, and the sound as a picture |
| **Neither** | wind, sea, a machine, rain, ready to use | this is what makes ours worth having |

**Code that may be used**, licences read from GitHub on 28 December. Before anything is taken, its LICENSE file is read again and its notice goes along.

| Project | Licence | For |
|---|---|---|
| [CloudSeedCore](https://github.com/GhostNoteAudio/CloudSeedCore), [dattorro-verb](https://github.com/el-visio/dattorro-verb) | MIT | the shape of a good reverb |
| [Signalsmith dsp](https://github.com/Signalsmith-Audio/dsp) and [basics](https://github.com/Signalsmith-Audio/basics) | MIT | filters, delays, a limiter |
| [AllWeatherJS](https://github.com/maxliebscher/AllWeatherJS) | MIT | rain and thunder: compare, perhaps take |
| [omnitone](https://github.com/GoogleChrome/omnitone) | Apache-2.0 | headphones and sound around, if ever wanted |
| DaisySP, STK | GitHub names no clear licence; read file by file | only if something is missing |
| Faust, SuperCollider, Sound Design Toolkit | LGPL or GPL, or mixed | **no code**. Papers may be read |

## 4. The wire

### 4.1 How it feels

```
WindSound ──────────────┐
                        ├─► MixSound ─► ReverbSound ─► (speakers)
EngineSound ─► PlaceSound┘
```

- Each sound node has a new output **`Sound`**. **Nothing wired there: it plays, as today.** Wired: it goes only where the wire goes, and the last one of the chain plays. So a beginner puts down one node and hears it, and every project of today sounds as before.
- One output may go to several places (dry, and into a reverb).
- A *SoundOut* is only needed to choose speakers or to give a group one name, volume and mute in **Outputs**.
- *AudioPlayer* gets the same output, and a *Timeline* gives the sound of its films there.
- The wire has the look of the other kinds and a word when one hovers over it. No new colour: colour stays for selection and status.

### 4.2 How it is built

- **A new kind of reference, `sound`**, beside `layer`, `entity`, `camera` … (`REF_KINDS` in `ix-contracts/src/draw.ts`) [code]. A wire carries *which node*, not samples. This is the way pictures work already.
- **The graph says, the window plays**, unchanged. The graph gives a small tree with each image: which nodes, how they are joined, their numbers. `src/interactive/renderer/` builds it in Web Audio and changes only what is new.
- **Volume and place may be wired from the picture as today.** Numbers come with each image and glide in between.
- **Sources** stay our own code in the thread of the sound card. **Effects**: what Chromium has and does well is used (gain, filter, delay, compressor); reverb, muffling and place are our own, because they need to be the same on all three systems and testable without a sound card.
- **Circles** (an echo into itself) are not allowed on the canvas; *EchoSound* has *Repeat* inside.
- **End of a block:** its sources fade with *Fade Out*; the tail of an echo or a reverb rings on for its own length, at most 10 s, and then goes.
- **Limits:** 32 sources, 32 effects. Beyond that the newest is silent and its node says so.
- **Blackout, Mute, pause, Delay, the volume of the room, the limiter** sit behind everything, as today.

### 4.3 What it touches

`ix-contracts` (kind, pins, texts) · `ix-graph` (the tree) · `ix-canvas` (wire, small meter on the node) · `src/interactive/renderer/{maker,sound,av}.ts` · `ix-blocks` (blocks may have sound pins) · `ix-mcp` (what may be joined with what) · help, skills, pages. Pages that draw know nothing of it: they stay silent.

## 5. Better sounds

### 5.1 Tools they share (`ix-graph/src/sound/`)

`make-sound.ts` is split: one file for the tools, one for each sound.

| Tool | What for |
|---|---|
| **Slow and fast at once**: noise with more of the slow changes, built of several speeds | gusts, sea, engine, everything that must not feel even |
| **Events by chance, in groups** | waves, bubbles, snaps, drops, crackling: real ones come in bursts |
| **Ringing body**: a bank of up to 32 damped tones, with tables for wood, metal, glass, stone, hull | hits, slaps, engine, creaks |
| **Pipe**: a delay that answers itself | exhaust, wind in an opening |
| **Stick and slip** | ropes, doors, a fender |
| **Soft edge**: distortion at double rate | loud engine, thunder, without false tones |
| **Air**: takes the high tones away with distance | everything that is far |
| **Water surface**: the same sound a little later and upside down | near water, and under it |

### 5.2 Those that exist, second generation

For each: the pins that exist stay; new ones under **More**.

| Node | What changes | New pins |
|---|---|---|
| **WindSound** | gusts with long and short changes; whistles from the thickness of a rope and the speed of the wind (a tone near 0.2 × speed ÷ thickness [memory]); a layer of leaves that begins with the gust | *Leaves*, *Rope* (mm), *Height* |
| **TurbineSound** | three blades as three sources that go round: each comes nearer, rises and falls; brighter towards the edge of the blade; a soft thump as each passes the tower; duller with distance through *Air* | *Tower*, *Turned* (from the front, from the side) |
| **WaterSound** | breaking waves as groups of bubbles, not only noise; the slap at the hull through a ringing hull; each wave may be started by the sea of the picture | *Hull* (wood, plastic, steel), *Wave* (event) |
| **UnderwaterSound** | the fall of its tones from published curves; snaps with one hard edge and an echo from the surface; distant boats; fish as a damped bladder with a beat | *Boats*, *Call* (some general kinds, named by what one hears) |
| **EngineSound** | pressure of each cylinder into a pipe, exhaust above or below the water, the hull sings along, starting and stopping that struggle | *Exhaust* (above, below), *Start* (event), *Size* |
| **NoiseSound** | white, pink and brown as a choice; steeper filters | *Kind* |
| **ToneSound** | several tones at once, a second tone that bends the first (bells, hums, alarms) | *Partials*, *Bend* |
| **SoundPlace** | stays for *AudioPlayer* and for lights; *PlaceSound* (§6) replaces it for wires | |

**Names of animals:** a call gets the name of a species only with a published source for its sound. Otherwise it is "a low grunt".

### 5.3 Five new ones

| Node | Model | Pins |
|---|---|---|
| **RainSound** | many small drops as events, a bed of far ones, a ringing surface | *Strength*, *On* (water, leaves, tin, glass, stone), → *Drop* (event, at most 20 a second) |
| **ThunderSound** | a crack, then many late arrivals along a crooked line, duller with distance | *Strike* (event), *Distance* → *Flash* (0 to 1, comes first) |
| **FireSound** | a low breath, hiss, crackles in groups | *Strength*, *Crackle* → *Flicker* |
| **HitSound** | a ringing body that is struck | *Hit* (event), *Force*, *Material*, *Size* |
| **CreakSound** | stick and slip into a ringing body | *Pull* (0 to 1, wire a movement), *Material* |

Published listening tests say that computed sounds are still told from recordings: in a [study of thunder](https://www.aes.org/e-lib/download.cfm/22409.pdf?ID=22409) none seemed as real as the true one [web, only the summary]. So *ThunderSound* is built last, and may be dropped for §5.4.

### 5.4 From a recording, without a loop

**TextureSound**: takes a sound file of the project, cuts it into overlapping grains, and lays them in a new order for ever. Ten seconds of a real shore become an endless shore.

- Pins: *File*, *Grain*, *Scatter*, *Pitch Spread*, *Speed*, *Volume* → *Sound*, *Level*.
- **This is the honest way to a real reef, birds or a crowd.** It needs a recording with a licence: own ones, or CC0. Many on Freesound are CC0; each clip has its own licence, so each is looked at.

**ManyPlayer**: a folder of sounds, one by chance at each *Play*, never the same twice in a row, a little higher or lower each time. For steps, drops, calls.

## 6. Shape, place, mix, read

| Group | Nodes | |
|---|---|---|
| **Shape** | *FilterSound* (low, high, band), *EqualizerSound* (bass, middle, treble), *EchoSound*, *ReverbSound* (*Room* from a cupboard to a cathedral, *Wet*), *MuffleSound* (behind a wall, under water: 0 to 1), *DistortSound*, *ChorusSound* | seven. *MuffleSound* is what a dive needs: one number takes the world above away |
| **Rise and fall** | *EnvelopeSound* (*Attack, Hold, Release*, by event or by switch) | gives a number too, for lights |
| **Place** | *PlaceSound*: *Sound*, *Places* (one or a list), *Camera* → *Sound* | loudness, side, dullness, and a higher tone when it comes nearer (*Doppler*, off at the start). **With a list: the four nearest are real, all others become one far bed.** So fifty turbines cost five voices, and nobody needs a ForEach |
| **Mix** | *MixSound* (up to 8, each with its volume), *BlendSound* (from one to another), *DuckSound* (music goes down while a voice speaks), *SoundOut* (name, volume, mute, speakers) | |
| **Read** | *SoundLevel* (*Level, Bass, Middle, Treble*, a *Beat* event), *SoundSpectrum* (a list of 8 to 64 bands), *SoundPicture* (wave or spectrum as a picture) | the same words as *AudioIn*, which gets a *Sound* output only if somebody asks: a microphone in speakers howls |

**All in all** with §5 and §7: 7 made sounds today and SoundPlace, 5 new ones, 2 from files, 7 to shape, 1 envelope, 1 for place, 4 to mix, 3 to read, 1 in code. The shelf **Sound** gets the groups *Files, Made sounds, Shape, Place, Mix, Read*.

**Ready blocks**, patched from these, to open and change: *Wind farm*, *Shore*, *Boat*, *Under water*, *Storm*, *Workshop*.

## 7. Your own sound: *SoundCode*

- One function in JavaScript: it gets the numbers of its pins and fills left and right. The same editor, the same way to declare pins as the node for three.js code, and a skill for the assistant.
- It runs in the thread of the sound card. **One that is too slow, or wrong, is switched off after 50 ms and says so on the node**; the others must go on. If that cannot be made safe in one thread, it gets one of its own. This is tried first, on a page alone.
- Examples in its help: a siren, a plucked string, rain in twelve lines.

## 8. Speakers

| | Now | Then |
|---|---|---|
| Two | left, right, loudness | the same, with *Air* and *Muffle* |
| **More, around a table** | no | **Outputs ▸ Sound ▸ Speakers**: how many, dragged to where they stand around the table, a test sound for each. *PlaceSound* shares each sound among the nearest ones |

- **Loudness by distance to each speaker**, not one perfect chair: the visitors stand on three sides.
- Chromium can address more than two channels if the sound card offers them [web]. There are old reports of cards that promise six and play two. **Tried on a real card with 4 or 6 outputs before anything is built.** If it fails: several stereo cards, or the sound engine of Show, which knows directions already.
- **Open:** how many speakers the room will have.

## 9. How we judge

**9.1 Real ones to compare with.** For each made sound two or three recordings, CC0 or made by us, 30 s each, kept on this PC and never delivered. **The best ones are your own:** a phone held still, out of the wind, on the boat and at the shore.

**9.2 Numbers** (each time, by a script in Node, no speaker): loudness in 30 bands, how strongly and how fast each band goes up and down, single events in a minute, what differs left and right. A sound of ours should lie within the spread of its recordings. A number only finds faults. It does not say that something is beautiful.

**9.3 The ear.** A small page **Listen**: recording and ours in any order, same loudness, without saying which. Two questions: *What is it? How real, 1 to 5?* Five people, ten minutes. **A new generation replaces the old one only if it is preferred.**

**9.4 In the piece:** the same sounds under the picture. Many that seem thin alone are right there, and the other way round.

## 10. Cost

| | Limit |
|---|---|
| One made sound | below 1 % of a core (0.1 to 0.4 today) |
| A whole piece: 16 sources, 8 effects, one reverb | below 15 % of one core [guess] |
| From a touch to the sound | as today; no effect may add more than 5 ms, except those that are meant to be late |
| Graphics card | nothing |

If one fails: that part in WebAssembly. Not before, because it makes every test and build heavier.

## 11. Steps

Each step ends with something to hear, its help patches, pages, skills and tests, and may be the last one. My own time for all is about five hours, without your listening and without the trials with real speakers.

| | What | Done when |
|---|---|---|
| **1. To judge** | recordings, the script of §9.2, the page **Listen**, the seven of today measured | there is a table: which one is worst |
| **2. The wire** | §4, with *MixSound*, *FilterSound*, *MuffleSound*, *ReverbSound*, *SoundOut*; *Sound* output of all sources and *AudioPlayer* | every project of today sounds the same, sample by sample; no click when a wire is pulled while it plays |
| **3. Place** | *PlaceSound* with lists and *Air* | fifty turbines, five voices; one walks past and hears it |
| **4. Second generation** | shared tools, then one after another, the worst first. My guess: engine, underwater, water, turbine, wind | §9.3: preferred to the old one |
| **5. From files** | *TextureSound*, *ManyPlayer* | ten seconds become ten minutes, and nobody finds the seam |
| **6. The rest** | the other shapes, *EnvelopeSound*, *BlendSound*, *DuckSound*, *Read* | the lights follow the storm |
| **7. New sounds** | *HitSound, RainSound, FireSound, CreakSound*, then *ThunderSound* | as 4 |
| **8. Your own** | *SoundCode* | a bad one cannot silence the piece |
| **9. Speakers** | §8, after the trial with a real card | a sound goes round the table |

**Together:** 1 and 2 can run beside each other. 5, 6 and 7 need 2, and then run beside each other. 3 comes before 9.

**After step 4** the piece on this PC gets the new sounds, in a new copy.

### 11.1 Tests

- Samples in Node: the same for the same seed, never above 1, silent when it should be, no click when a number jumps, right at 44,100 and 48,000 Hz. As today, for each new one.
- The whole way offline on a hidden page: wires put in and pulled out while it plays, a block that ends with a reverb, forty nodes, Mute, Blackout, pause.
- Saved projects of before: the same samples before and after step 2.
- **No speaker and no microphone in any test.** Only the page **Listen** plays, and only when a person presses.

## 12. What may go wrong

| | Then |
|---|---|
| A computed sound stays worse than a recording | §5.4 for that one. We say so in its text |
| The assistant builds a wall of noise | the skill says: three or four at once, one in front; `check` warns above eight |
| **The skill files are full**: 20,983 of 21,000 letters in the short one | sound gets its own file with a short word list; something else must leave the short one first |
| Reverb on a projector in a hall that rings already | *ReverbSound* starts at a small *Wet*; the page says it |
| Too many nodes for a beginner | six ready blocks first on the shelf; the rest below |

## 13. Not in this plan

Notes, scales, sequencers, MIDI and plug-ins (VST): this is sound for a piece, not a music program. Voices made by a computer. Recording to a file. Sound of NDI. Any of them can come later on the same wire.

## 14. To decide

1. **The wire** (§4): yes or no. Everything else hangs on it. *Advice: yes.*
2. **Where first after step 3:** better sounds (4), or more nodes (5, 6)? *Advice: better sounds.*
3. **How many speakers?** Until we know, two.
4. **Your own recordings** for §9.1: the boat, the shore, the harbour. *Advice: yes, with a phone, two minutes each.*
