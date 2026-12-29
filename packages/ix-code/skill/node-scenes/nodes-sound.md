<!-- Made by scripts/node-table.ts. Do not edit. -->
# Nodes: Sound

`Name=value` is an input and the value it has when you say nothing. `*`: it takes a list too. `=A/B/C`: a choice; it starts with the first. `<entity>`: it takes only a wire of this kind, never a value. After `→` stand the outputs; `[]` is a list. Renderers, `three` and the shader sources also have `Width=1920` and `Height=1080`, in pixels.

**Sound, Made sounds**. All have: Volume=1, Pan=0, Fade Out=1 s (0 to 60)
- `wind-sound` Strength=0.5, Gusts=0.5, Howl=0.2, Fade In=1 s (0 to 60), Seed=1 → Gust, Playing. Wind that is computed, without a recording: it never repeats
- `water-sound` Sea=0.35, Lapping=0.5, Rush=0, Fade In=1 s (0 to 60), Seed=1 → Rise, Playing
- `underwater-sound` Water=0.5, Depth=0.5, Crackle=0.4, Fish=0.2, Bubbles=0.2, Fade In=1 s (0 to 60), Seed=1 → Playing
- `turbine-sound` Speed=10 (-40 to 40), Rotor=0°, Swish=0.5, Hum=0.3, Distance=200, Fade In=1 s (0 to 60), Seed=1 → Angle, Playing
- `engine-sound` Speed=900, Load=0.4, Fade In=1 s (0 to 60), Cylinders=3 (1 to 12), Seed=1 → Playing. A small diesel engine, as in a fishing boat
- `noise-sound` Play<event>, Attack=0.01 s (0.002 to 60), Length=0.5 s (0.01 to 60), Low=200, High=4000, Dark=0, Flutter=0, Seed=1 → Playing
- `tone-sound` Play<event>, Attack=0.01 s (0.002 to 60), Length=0.4 s (0.01 to 60), Pitch=440, Shape=Sine/Triangle/Saw/Square → Playing. One tone, to build with: a beep at a touch, a hum, a signal

**Sound, Place**
- `sound-place` Place<transform>, Camera<camera>, Listener<transform>, Near=500, Far=10000, Metre=100 → Volume, Pan, Distance

**Sound, Your own**
- `pd-sound` Volume=1, Pan=0, Around=null°, Fade In=1 s (0 to 60), Fade Out=1 s (0 to 60), Patch="" → Playing. A sound that you patch yourself in Pure Data
