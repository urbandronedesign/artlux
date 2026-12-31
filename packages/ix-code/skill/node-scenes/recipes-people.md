# Recipes: people on a floor

Whole and right. With the app (MCP): `{"do": "addRecipe", "name": …}` adds all of one.

## People on the floor: light under each one, and words when somebody comes

Words: people person visitors walk floor lidar sensor audience footprints light under feet step interactive floor entered left duration

Each person gets a circle, blue at first and orange after a while. A sentence is there while nobody is. Without a sensor, simulated people walk on the page Controls, People. The author connects one on the page Outputs, Sensor.

- `Points` goes straight into `At` of a drawing, one copy for each person. `Duration` is a list in the same order. Nobody there: empty lists, so nothing is drawn.
- **A sensor loses people for a moment, and they come back with another number.** Never build a story on one person. Ask `Count`, or `Entered` and `Left`.
- A copy with a memory of its own, such as a trail: a `foreach` with `Key` from `Ids`.
- A place on the floor or wall (somebody there, how many, how long, nobody for a while): `trigger-zone`, which needs no wire. See below. `hit-zone` is for pucks, and for many places at once with `Points`.
- One visitor who keeps a place, or the nearest one: `person`. Hands on a wall: `hands`. Everybody shown, with no drawing of your own: `tracking-picture`.
- Try it: `{"person": "ana", "at": [-400, 100]}`, `{"look": true}`, `{"person": "ana", "at": [400, 100], "within": 2}`, `{"take": "ana"}`.

```json
{ "scene": "People on the floor: light under each one, and words when somebody comes",
  "nodes": {
    "who": { "use": "people" },
    "long": { "use": "map-range", "name": "20 seconds", "in": {"In Max": 20} },
    "warm": { "use": "value-to-colour", "in": {"Colour 1": "#2f7de0", "Colour 2": "#ff8a1f"} },
    "soon": { "use": "map-range", "name": "Comes softly", "in": {"In Max": 0.6} },
    "ink": { "use": "fill-paint" },
    "light": { "use": "circle", "in": {"Radius": 110} },
    "none": { "use": "equal", "name": "Nobody is there", "in": {"B": 0} },
    "soft": { "use": "damper", "in": {"Time": 0.8} },
    "grey": { "use": "fill-paint", "in": {"Colour": "#9fb4c8"} },
    "words": { "use": "text-2d", "in": {"Text": "Step in", "Size": 90} },
    "sheet": { "use": "renderer-2d", "in": {"Background": "#0b1026", "Transparent": false} },
    "wall": { "use": "screen", "name": "Floor" }
  },
  "wires": [
    "who.Points -> light.At", "who.Duration -> long.Input", "long.Output -> warm.Value", "warm.Colour -> ink.Colour", "who.Duration -> soon.Input", "soon.Output -> ink.Opacity", "ink.Paint -> light.Paint",
    "who.Count -> none.A", "none.Result -> soft.Input", "soft.Output -> grey.Opacity", "grey.Paint -> words.Paint",
    "light.Layer -> sheet.Layers", "words.Layer -> sheet.Layers", "sheet.Picture -> wall.Picture"
  ] }
```

## A place on the floor that answers: stand here

Words: zone trigger place floor stand here step on somebody at the door enter leave occupied empty lidar sensor people

One place in the middle of the floor. A sentence asks to stand there, a ring of light comes while somebody does, and the sentence is back when they have gone. For a wall, set `Where` to the name of the wall.

- `trigger-zone` hears the sensor by itself: no `people` and no wire to it. `At`, `Width` and `Height` say where it is, in the picture.
- It waits `In After` and `Out After`, so it does not flicker.
- For a story, wire its event `Comes` into an Automata, and its switch `Long Empty` into a channel for the way back.
- Try it: `{"person": "ana", "at": [0, 0]}`, `{"look": true}`, `{"take": "ana"}`.

```json
{ "scene": "A place on the floor that answers: stand here",
  "nodes": {
    "here": { "use": "trigger-zone", "name": "Stand here", "in": {"Width": 500, "Height": 500} },
    "soft": { "use": "damper", "in": {"Time": 0.5} },
    "ink": { "use": "fill-paint", "in": {"Colour": "#ffb15c"} },
    "line": { "use": "stroke", "in": {"Colour": "#ffb15c", "Width": 10} },
    "plate": { "use": "circle", "name": "The place", "in": {"Radius": 250} },
    "words": { "use": "text-2d", "in": {"Text": "Stand here", "Size": 80} },
    "sheet": { "use": "renderer-2d", "in": {"Background": "#0b1026", "Transparent": false} },
    "wall": { "use": "screen", "name": "Floor" }
  },
  "wires": [
    "here.Inside -> soft.Input", "soft.Output -> ink.Opacity", "ink.Paint -> plate.Paint", "line.Paint -> plate.Paint", "here.Empty -> words.Enabled",
    "plate.Layer -> sheet.Layers", "words.Layer -> sheet.Layers", "sheet.Picture -> wall.Picture"
  ] }
```

## Hands on a wall wipe a picture clear

Words: hands hand wall wipe clear erase reveal uncover scratch clean fog steam window picture touch sensor lidar paint away

A wall is covered with fog. Wherever a hand moves, the picture behind it shows, and the fog comes back slowly. Without a sensor, simulated people walk on the page Controls, People. The author connects one on the page Outputs, Sensor.

- `hands` gives `Points`, one for each hand, straight into `Hands` of the `shader`: `uniform vec2 Hands[32];` with `uniform int HandsCount;`.
- `Stay` of `feedback-fx` says how fast the fog comes back: 0.998 keeps a wiped place for some seconds.
- For a film or an image of the author: put `video-file` or `image-file` in the place of `picture`.
- Try it: `{"person": "ana", "at": [-300, 0]}`, `{"person": "ana", "at": [300, 0], "within": 2}`, `{"look": true}`.

```json
{ "scene": "Hands on a wall wipe a picture clear",
  "nodes": {
    "where": { "use": "hands" },
    "spots": { "use": "shader", "name": "Under each hand", "in": { "Code": "uniform vec2 Hands[32];\nuniform int HandsCount;\nuniform float Size; // 170, 40 to 500\nvoid main() {\n  vec2 at = place(uv);\n  float a = 0.0;\n  for (int i = 0; i < HandsCount; i++) a = max(a, falloff(distance(at, Hands[i]), Size));\n  fragColour = vec4(vec3(a), 1.0);\n}" } },
    "kept": { "use": "feedback-fx", "name": "Stays wiped", "in": { "Stay": 0.998, "Zoom": 1 } },
    "picture": { "use": "gradient-fx", "name": "The picture", "in": { "From": "#ff5a36", "To": "#2a6bff", "Kind": "Radial" } },
    "clear": { "use": "mask-fx" },
    "fog": { "use": "noise-fx", "name": "Fog", "in": { "Scale": 3, "Colour A": "#8d99a8", "Colour B": "#c5ced9" } },
    "both": { "use": "blend-fx", "in": { "Fader": 1 } },
    "wall": { "use": "screen", "name": "Wall" }
  },
  "wires": [
    "where.Points -> spots.Hands", "spots.Picture -> kept.Picture", "kept.Picture -> clear.Mask", "picture.Picture -> clear.Picture",
    "fog.Picture -> both.Picture", "clear.Picture -> both.Picture 2", "both.Picture -> wall.Picture"
  ] }
```
