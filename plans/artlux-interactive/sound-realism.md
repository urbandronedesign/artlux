# Wind that is nearer to real wind: notes, 2026-12-29

Nobody has listened to it. Numbers find faults; they do not say that it sounds real.
Signs: **[page]** read in the text itself, **[excerpt]** read only as a quote in a search result, **[code]**, **[measured]** here, **[memory]** not checked.

## What was wrong with the first wind

1. **It pulsed.** One gust signal drove everything, and it was strongest at 0.3 to 3 changes a second. Real wind in the recordings swings slowly (3 to 10 s) and is nearly steady in between [measured].
2. **All pitches jumped together, also quickly** (0.89; recordings 0.05 to 0.12). In real wind and waves only the *slow* changes run together, the fast ones are independent, and without this the result sounds artificial: McDermott & Simoncelli 2011 [page], https://mcdermottlab.mit.edu/papers/McDermott_Simoncelli_2011_sound_texture_synthesis.pdf
3. **The place in the headphones coloured it.** After the headphone stage of the trial the loudest band is 2.5 kHz and the bass is 11 dB weaker than in the patch itself; left and right sway by 6 to 11 dB [measured]. Likely cause: the ear filters are not evened out, so a listener hears an ear canal twice [guess, the code was not read]. **This will hit every sound that goes through that stage.**
4. **Far too much above 10 kHz.** `lop~` in Pd stops filtering above 7.6 kHz at 48 kHz (its factor ends at 1) [code, d_filter.c]. `lop~ 5000` is hardly a filter either.
5. Mono: the patch gives one channel.

**The WindSound of today (`make-sound.ts`) has the opposite fault:** its pitch balance is good, but it hardly moves (range 2.4 dB, recordings 7 to 12).

## What helped most, in this order

1. Slow gusts: noise through `lop~ 0.045` and `lop~ 0.35`, then `exp~`, so gusts rise further than lulls fall.
2. Four layers that grow differently with the wind: roar (power 1.2), middle (1.5), leaves (2.5), air at the ear (2). High tones then change more than low ones, as in the recordings.
3. A real low-pass (`biquad~`) in place of `lop~` for the high end.
4. Left and right: the same gust reaches the right side 0.37 s later; deep tones shared, high ones separate.

Three versions were made (`patches/wind-better-v1.pd`, `-v2.pd`, `wind-better.pd`). After the third the numbers had no more to say.

## Numbers (`node tools/compare.mjs`, about 2 s)

| | first wind as heard | first wind, patch alone | WindSound today | **better** | three recordings |
|---|---|---|---|---|---|
| level per band, dB outside the recordings | 5.2 | 1.0 | 1.2 | **0.1** | |
| change per band, dB outside | 2.1 | 1.5 | 1.8 | **0.0** | |
| loud to quiet, dB | 24 | 19 | 2.4 | **11** | 7 / 11 / 12 |
| swing 0.3 to 1 a second, dB | 3.1 | 2.9 | 0.6 | **1.1** | 0.9 / 0.4 / 0.7 |
| fast changes together, 0 to 1 | 0.89 | 0.89 | 0.56 | **0.23** | 0.12 / 0.05 / 0.09 |
| slow changes together | 0.98 | 0.99 | 0.91 | 0.98 | 0.24 / 0.92 / 0.89 |
| middle pitch, Hz | 1882 | 865 | 734 | 769 | 303 / 909 / 603 |

"As heard" also holds the trial's change of speed; the others stand at 0.7. The balance was set by these same recordings, so being near them is no proof for other winds. All three come from one person, on land, among trees. **None is from a boat.** One CC0 item with sea wind was found and left out: it was recorded by a friend of the person who set the licence, from a hotel terrace, MP3 only (https://archive.org/details/Garbinada). The whole table: `out/table.txt`.

## The patch

`native/pd-sound/patches/wind.pd`, 234 objects, plain Pd, stereo, 1 % of one core (first wind 0.25 %). Written by `make.py` beside it.
Inputs: `strength` 0-1 (0 is silent), `gust` 0-1, `leaves` 0-1, `ropes` 0-1, `rope` (2-30 mm), `ear` 0-1. It has start values, so it plays alone.
Twice the wind gives about 8 dB more [measured]; for trees 23 to 35 x log(speed) was measured, which is 7 to 10 dB [page: Bolin 2006, https://puc.sd.gov/commission/dockets/electric/2018/EL18-053/prefiledexhibits/intervenors/kilby/K28.pdf].
**For the scene:** if the picture has gusts of its own, set `gust` to 0 and drive `strength`, so that both stay one. At sea: `leaves` 0 to 0.2, `ropes` 0.3 to 0.6.

What it is built on:
- Leaves: colliding leaves give a hump near 3 to 4.5 kHz, over a pink part from the branches [page, Bolin].
- Ropes: pitch = 0.2 x speed / thickness [excerpt, Selfridge et al.]; loudness with the third power of speed and how narrow the tone is: [memory] and [guess].
- At the ear: flat below about 300 Hz, then falling; 12 dB for twice the speed [excerpt; the sources disagree on the slope: 6, 12 and 26 dB an octave].

## What is still not right

- **Not listened to.** First question for the ear: is it wind, or a sea far away? Shared bands of noise easily become surf.
- Nothing happens in it: no twig, no flapping, no creak, no single gust that comes through a place. Real recordings have such events, and the numbers do not see them.
- Slow changes are still a little too much alike in all layers (0.98).
- Ropes are the least sure part: no recording to compare with, no slapping of a halyard, no harmonics.
- Left and right are too alike near 1 kHz (0.70; recordings 0.12 to 0.41).
- Dry: no reflection from hull or water. `biquad~` numbers are for 48 kHz (8 % lower at 44.1).
- All inputs at 1 reaches 0.91 of full scale; the limit is a hard clip and needs a soft limiter behind it.

## The other sounds: what is likely to help most

**All of them.** Check the headphone stage first (point 3 above): even it out, or send wide sounds (wind, sea, rain) past it in plain stereo. Then the rule of point 2: one slow signal for all layers, no shared fast one.

**Water**
1. Build a breaking wave from many bubbles, each a short ringing tone, sizes by a measured spread, not from filtered noise. Loewen & Melville modelled it so [excerpt], https://airsea.ucsd.edu/wp-content/uploads/sites/10/2019/06/1991_LOEWEN_MELVILLE-JOURNAL_OF_THE_ACOUSTICAL_SOCIETY_OF_AMERICA_vol_90.pdf
2. 1 mm radius rings at about 3.3 kHz, 6 mm at 543 Hz [excerpt]. Our bubbles follow that already [code]; there are too few (40) for a wave. Bubbles alone do not explain the whole roar in air [excerpt], so a bed of noise stays.
3. Start each wave from the wave one sees.

**Underwater**
1. One slow swell on everything, high tones truly cut, more so with depth.
2. Snaps as single hard clicks with a late, upside-down copy from the surface [memory], in groups.
3. Rain heard from below is a good new layer: light rain peaks at 13.5 kHz (Scrimger 1985, https://www.nature.com/articles/318647a0) [excerpt], heavy rain is louder and lower.

**Turbine**
1. Less depth: measured swish is generally 2 to 3 dB, now and then 5 (Dunbabin, https://www.ioa.org.uk/system/files/proceedings/p_dunbabin_an_investigation_of_blade_swish_from_wind_turbines.pdf) [excerpt]. Ours goes from 1.5 to 12.5 dB [code].
2. Three blades as three moving sources, loudest on the way down (https://arxiv.org/pdf/1306.2752) [excerpt].
3. Put `strength` of the wind into the noise of the blades, so that no two passes are alike.

**Engine**
1. Pulses into pipes that answer themselves (`delwrite~`/`delread~`), not four fixed filters. Baldan et al. 2015 and https://arxiv.org/abs/2603.09391 work with pulses and ringing pipes [excerpt].
2. Each cylinder a little different, always the same way, and speed that wavers under load.
3. Two outlets: exhaust in air, hull in the deck, each with its own place.

**Rain**
1. A few near drops as events, and a bed of far ones; the bed alone is only hiss.
2. The thing it falls on makes the sound: a small bank of ringing tones each for water, leaves, tin, glass.
3. Drop sizes with a spread: many small, few large [memory].

## Where a recording stays better

- **Good for computing:** wind, rain, hum, blades, far sea. In McDermott's listening test computed "wind blowing" got 6.33 of 7 for realism, "heavy rain on hard surface" 6.57, but "seaside waves" 4.57 and "lapping water" 5.70 [page]. That was made *from* a recording's numbers, so it is a ceiling, not our result.
- **Better as grains of a CC0 recording:** near waves and lapping at a hull, leaves close by, a flapping sail or halyard, birds, voices, a real reef.
- **Engine near the listener:** loops of one real engine at several speeds will likely win over a computed one [guess].
- **Best for wind:** both. This patch for the moving bed, driven by the scene, and single real events on top (a halyard, a creak).
- **To fetch ourselves:** two minutes of wind on the boat and in the rigging with a phone out of the wind. This is the reference that is missing.
