# Sounds that are computed

Built 2026-12-28. Wish: the wind and wind turbines, water and the engine of a small boat, and a small library of such nodes that is
good for any other piece. No recordings.

**Nobody has listened to it yet.** What stands here was measured in files, and compared with what others have published.

## What there is as open source

The licence was read in the LICENSE file of each project, not in its description.

| Project | Licence | Taken? |
| --- | --- | --- |
| [AllWeatherJS](https://github.com/maxliebscher/AllWeatherJS) | MIT | **The best one.** Rain, wind, thunder in an AudioWorklet, with a seed, offline, 19 kB. No sea, turbine or engine. No code taken. The same way of working: a fixed step for all that wanders, and wandering goals in place of a wave that repeats. First choice for *rain* and *thunder* later, with its notice. |
| [engine-sound-generator](https://github.com/Antonio-R1/engine-sound-generator) | MIT | No. A car engine out of pipes, after Baldan and others (2015). Fixed 44,100 Hz, WebAssembly, many numbers to set, no change since 2022. |
| [enginesound](https://github.com/DasEtwas/enginesound) | MIT | No. A program in Rust with a window, the same model. |
| [Elementary](https://github.com/elemaudio/elementary), [Tone.js](https://github.com/Tonejs/Tone.js), [DaisySP](https://github.com/electro-smith/DaisySP) | MIT | No. Good tools to build sounds with, but none of these sounds is in them. |
| [jsfxr](https://github.com/chr15m/jsfxr), [ZzFX](https://github.com/KilledByAPixel/ZzFX) | Unlicense, MIT | No. Short sounds of old games. |
| [Faust](https://github.com/grame-cncm/faust), [faustwasm](https://github.com/grame-cncm/faustwasm) | LGPL; its library has a licence for each function | No. |
| [WebPd](https://github.com/sebpiq/WebPd), [SuperCollider](https://github.com/supercollider/supercollider), [garjan](https://github.com/MacCracken/garjan) | GPL or LGPL | No. Nothing was copied. |
| [SleepSounds](https://github.com/HamzaAnjum96/SleepSounds), [WindTurbineSoundSimulator](https://github.com/forcodex-cell/WindTurbineSoundSimulator) | none stated | No. Without a licence nothing may be taken. |
| The patches of Farnell, *Designing Sound* | none stated | Only the idea: bands of noise that open with the wind, and narrow ones that whistle a little later. |

**Own code, no dependency.** No project has a turbine or the sea with a licence we may use, and four of the six sounds would come from
nowhere. What they share (noise, a filter, something that wanders) is forty lines. Own code also keeps the rule of the app: the
graph counts gusts, swell and rotor, so the picture and the sound are one, and a visit that is played again is the same.

## How it is built

- **The graph says, the window plays**, as with AudioPlayer. A node keeps `{ is: 'made', … }` in its memory
  (`ix-contracts/src/sound-fx.ts`), `wantsOf` in `ix-graph/src/av.ts` lists them, `src/interactive/renderer/maker.ts` plays them in the
  same mixer. So Mute, Blackout, pause, the volume of the room, Delay, the limiter and the end of a block needed nothing new.
- **The samples** are made in `ix-graph/src/make-sound.ts`, plain TypeScript: numbers in, samples out. The thread of the sound card
  calls it (`maker.worklet.ts`), and a test calls it in Node.
- **What wanders is counted in the graph**: Gust, Rise, Angle. What only the ear needs, the grain of the noise, is beside the samples.
- **Nothing clicks:** every number glides, and what is loud or quiet goes in a straight line over 64 samples.
- **No new kind of wire.** A wire that carries sound would need effects, mixers and a second graph. *NoiseSound* and *ToneSound* have their
  filter and their rise built in. Effects on sound can come later without a change of these nodes.
- *SoundPlace* gives numbers only, so it works for AudioPlayer too.
- One *TurbineSound* is one turbine. They are not allowed in a ForEach: fifty would be fifty voices, and a wind farm is heard as one or two.

## What the numbers come from

- **Turbine.** One swish for each blade, 0.5 Hz at 10 turns a minute with three blades. Loudest under the blade that comes down. The
  swish is in the middle tones, hardly in the highest ones far away, and no two are alike
  ([Thorsson and others, 2019](https://research.chalmers.se/publication/506262)). Louder with about the fifth power of the speed of the tip.
  A generator without gears sings with the rotor, near 400 times the pass of the blades
  ([measured beneath two turbines](https://arxiv.org/abs/2612.14009)): 200 Hz at 10 turns.
  **On purpose stronger than in life:** measured are 1 to 5 dB of swish. Ours has 7 dB at the start value around 800 Hz and 12 dB at *Swish* 1, so that visitors know
  at once what it is. *Swish* 0.1 is near what was measured.
- **Sea.** Small waves have a hump near 1000 Hz, tall ones near 300 Hz. Above 2000 Hz it falls by 5 to 6 dB an octave. Papers of surf at a
  shore in *Canadian Acoustics*.
- **Bubbles** ring at 3 divided by their radius in metres, in Hz (Minnaert), die away and rise as in van den Doel (2005).
- **Under water** (built 2026-12-28, later). Sea beds of maerl in the Bay of Brest that are not fished were about three times louder than fished
  ones, and richer in tones, mostly by snapping shrimps
  ([Coquereau and others, 2017](https://hal.univ-brest.fr/LEMAR/hal-01483134v1)); fifteen kinds of sound from eight animals of that sea bed,
  one of them the shrimp *Athanas nitescens* ([2016](https://hal.archives-ouvertes.fr/hal-01447557)). Shrimps fill the high tones, fish the low ones
  ([Florida Keys](https://pmc.ncbi.nlm.nih.gov/articles/PMC7904201)). So *Crackle* and *Fish* follow life. The tones themselves (snaps
  around 2300, 3900 and 6100 Hz, a fish at 130 to 340 Hz) were set by hand and not taken from a recording, and the fish is none in particular.
- **Engine.** It fires turns × cylinders / 120 times a second, and that tone and those above it stand out, as in recordings of small
  fishing boats.

## Measured

At 48,000 Hz, start values, on one PC. *Of a core*: how much of one core of the processor one of them needs.

| | Level | Peak | Of a core | Loudest around |
| --- | --- | --- | --- | --- |
| WindSound | -23 dB | 0.37 | 0.3 % | 500 to 1000 Hz, then 4 to 7 dB less for each octave |
| TurbineSound, 200 m | -25 dB | 0.30 | 0.4 % | 500 to 1000 Hz |
| TurbineSound, 1500 m | -37 dB | 0.09 | 0.4 % | 250 to 500 Hz, and 23 dB less at 4000 |
| WaterSound | -30 dB | 0.20 | 0.4 % | 1000 Hz |
| UnderwaterSound | -29 dB | 0.3 | 0.3 % | below 500 Hz |
| EngineSound | -21 dB | 0.47 | 0.3 % | 63 Hz |
| NoiseSound | -22 dB | 0.33 | 0.1 % | between *Low* and *High* |
| ToneSound | -12 dB | 0.35 | 0.1 % | *Pitch* |

- The strongest beat of a turbine at 6, 10 and 15 turns a minute: 0.3, 0.5 and 0.75 Hz, as it must be. The same when the window gives only
  five images a second.
- All at the most, for 8 s with three seeds: never above 1.
- No click when a number jumps, at the end of a block, or with Enabled, Mute and Blackout. Two runs offline are the same to the last sample.
- Forty nodes at once: 32 sound, and it is still about twice to three times faster than real time in the offline test.
- In the app, hidden and without a speaker: the module loads, samples arrive, Gust, Angle and Rise move.

Tests: `packages/ix-graph/test/sound-fx.test.ts`, `tests/interactive/maker-page.cjs` (with a folder behind it, it writes files to listen to) and
`tests/interactive/maker-app.cjs`.

## Not done, not sure

- **Nobody has listened.** The ear decides, above all on the engine and on the slaps of the water.
- No real sound card, no Mac, no Linux.
- Two runs are the same in the graph. In the sound card the numbers come with each image, so two live runs are alike and not equal to the sample.
- No rain, thunder, birds, echo or filter for other sounds, and no *Level* output here.

**Next:** better sounds, a wire that carries sound and a library around it: [sound-library.md](sound-library.md) (a plan).
