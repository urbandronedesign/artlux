# Recipes: water, boats and fish

Whole and right. Connected to the app (MCP)? `{"do": "addRecipe", "name": …}` adds all of one; then change its values. In a chat, answer with the JSON of the scene.

## A lake that is cut open, and a puck that dives

Words: lake sea pond ocean water underwater cut section depth deep dive diver puck boat floats waves cross-section

Water seen from the side: the surface is a line, below it one looks into the depth. The puck lies in the picture as in the water, and the deeper it lies, the darker it gets (`Dark` of the `sea-3d`, through a `damper`). The front is cut flat at z = 0, and the level camera stands at Z 1207: so 1 unit is 1 unit of `puck.At`, and what lies under a puck is what one sees there. Change first: `SVG Path` of the bed, `Level`, `Colour`, `Deep`. A boat or a buoy goes through `Places` and `Afloat`. White water: the next recipe. One sea in each scene; nothing see-through stands in it.

```json
{ "scene": "A lake that is cut open, and a puck that dives",
  "nodes": {
    "clock": { "use": "stopwatch" },
    "puck": { "use": "puck", "in": {"Which": "1", "Units": "Picture"} },
    "place": { "use": "point-split" },
    "deep": { "use": "map-range", "name": "How deep", "in": {"In Min": -60, "In Max": 380} },
    "soft": { "use": "damper", "in": {"Time": 0.8} },
    "sea": { "use": "sea-3d", "name": "Water", "in": {"Look": "Real", "Level": 120, "Scale": 260, "Wave Height": 14, "Clear": 900, "Colour": "#3f8f86", "Deep": "#0b3140", "Left": -760, "Right": 760} },
    "darker": { "use": "map-range", "in": {"Out Min": 0, "Out Max": 0.9} },
    "earth": { "use": "pbr-material", "in": {"Colour": "#7a5a3c", "Roughness": 0.95} },
    "back": { "use": "transform-3d", "in": {"Translate Z": -350} },
    "bed": { "use": "path-3d", "name": "Banks and bed", "in": {"SVG Path": "M-1300 -170 C-1000 -190 -800 -160 -700 -110 C-620 60 -420 330 0 340 C420 330 620 60 700 -110 C800 -160 1000 -190 1300 -170 L1300 900 L-1300 900 Z", "Depth": 700} },
    "boatplace": { "use": "transform-3d", "in": {"Translate X": -250, "Translate Z": -120} },
    "wood": { "use": "pbr-material", "in": {"Colour": "#b4502e", "Roughness": 0.6} },
    "boat": { "use": "path-3d", "in": {"SVG Path": "M-100 -40 L100 -40 L70 25 L-70 25 Z", "Depth": 70} },
    "sun": { "use": "directional-light", "in": {"X": -500, "Y": 900, "Z": 600, "Intensity": 2.5, "Colour": "#fff1d8"} },
    "sky": { "use": "skybox-light", "in": {"Intensity": 0.7} },
    "eye": { "use": "camera", "in": {"X": 0, "Y": 0, "Z": 1207} },
    "view": { "use": "renderer-3d", "in": {"Background": "#cfe6ee"} },
    "table": { "use": "table" }
  },
  "wires": [
    "clock.Time -> sea.Time", "puck.At -> place.Point", "place.Y -> deep.Input", "deep.Output -> soft.Input", "soft.Output -> darker.Input", "darker.Output -> sea.Dark",
    "boatplace.Transform -> sea.Places", "sea.Afloat -> boat.Transform", "wood.Material -> boat.Material", "back.Transform -> bed.Transform",
    "earth.Material -> bed.Material", "sea.Entity -> view.Scene", "bed.Entity -> view.Scene", "boat.Entity -> view.Scene", "sun.Entity -> view.Scene",
    "sky.Entity -> view.Scene", "eye.Camera -> view.Camera", "view.Picture -> table.Background"
  ] }
```

## Many platforms in the sea, their white water, and a boat

Words: sea ocean platforms platform piles pillars rocks buoys lighthouse turbines foam white water ring wake track boat ship sails harbour offshore many above

An open sea from above, the water not cut: `Cut` nearer than the camera. The platforms are one list of places: the same `transform-3d` goes into the piles and into ONE `foam-ring`, so a hundred places are still one node. The deck is a second one with another height, fed with the same lists.

- **The ring must be wider than what covers it.** From above one sees only the foam that comes out from under the deck. Here the pile has `Radius` 34 and the deck 95: `Radius` of the foam is that of the pile, and `Width` 115 brings it out to 149. From a high camera wider still, or it is thinner than a line.
- **A `wake` is straight.** It lies behind the bow (+X of the boat) as if the boat had always gone that way. So give the boat a straight course, and let it begin and end outside of the picture. In a bend or a stop, `Amount` goes to 0 through a `damper`, or `Length` gets short. It takes the same `Afloat` as the boat. Another course: `Rotate Y` of the place, and `Translate X` and `Translate Z` that go the same way.
- **`foam-patch`** is for lonely foam far from everything: few and pale, `Amount` 0.3.
- **From the map to a close look** the sizes stay in units of the scene: nothing changes but the camera. Set `Scale` of the sea first, by the boat: the longest wave is one to two boats long.

```json
{ "scene": "Many platforms in the sea, their white water, and a boat",
  "nodes": {
    "clock": { "use": "stopwatch" },
    "xs": { "use": "cons", "name": "From left to right" },
    "left": { "use": "linear-spread", "in": {"Count": 4, "Width": 2000, "Centre": 0} },
    "right": { "use": "linear-spread", "in": {"Count": 4, "Width": 2000, "Centre": 200} },
    "pileplace": { "use": "transform-3d", "name": "Places of the piles", "in": {"Translate Z": [-900, -900, -900, -900, -250, -250, -250, -250]} },
    "deckplace": { "use": "transform-3d", "name": "The same, higher", "in": {"Translate Y": 130, "Translate Z": [-900, -900, -900, -900, -250, -250, -250, -250]} },
    "steel": { "use": "pbr-material", "in": {"Colour": "#e8b23a", "Roughness": 0.6} },
    "white": { "use": "pbr-material", "in": {"Colour": "#e9edf0", "Roughness": 0.5} },
    "pile": { "use": "cylinder", "in": {"Radius": 34, "Top": 34, "Height": 260} },
    "deck": { "use": "cylinder", "in": {"Radius": 95, "Top": 95, "Height": 22} },
    "foam": { "use": "foam-ring", "name": "White water of all piles", "in": {"Radius": 34, "Width": 115, "Streak": 260} },
    "patchplace": { "use": "transform-3d", "in": {"Translate X": [-700, 500, 1100], "Translate Z": [450, 700, 150], "Rotate Y": [20, -15, 40]} },
    "patch": { "use": "foam-patch", "in": {"Size X": 380, "Size Z": 140, "Amount": 0.3} },
    "sail": { "use": "lfo", "name": "Along its course", "in": {"Speed": 0.03, "Shift": 0.4} },
    "way": { "use": "map-range", "name": "Straight, from outside to outside", "in": {"Out Min": -2600, "Out Max": 2600} },
    "boatplace": { "use": "transform-3d", "in": {"Translate Y": 14, "Translate Z": 250} },
    "hull": { "use": "box", "in": {"Size X": 190, "Size Y": 46, "Size Z": 64, "Round": 20} },
    "cabinplace": { "use": "transform-3d", "in": {"Translate X": -30, "Translate Y": 42} },
    "cabin": { "use": "box", "in": {"Size X": 62, "Size Y": 50, "Size Z": 44, "Round": 6} },
    "boat": { "use": "group-3d", "name": "Boat" },
    "track": { "use": "wake", "in": {"Length": 900, "Width": 70} },
    "sea": { "use": "sea-3d", "name": "Sea", "in": {"Wave Height": 16, "Scale": 330, "Cut": 6000, "Foam": 0.2, "Colour": "#2f6f7a", "Deep": "#0c2c3c"} },
    "sun": { "use": "directional-light", "in": {"X": -1400, "Y": 1600, "Z": 900, "Intensity": 2.4, "Colour": "#fff0d6", "Shadow Area": 3200} },
    "sky": { "use": "skybox-light", "in": {"Intensity": 0.8} },
    "eye": { "use": "camera", "in": {"X": 0, "Y": 1150, "Z": 1500, "Target Z": -150} },
    "view": { "use": "renderer-3d", "in": {"Background": "#bcd3e0"} },
    "table": { "use": "table" }
  },
  "wires": [
    "clock.Time -> sea.Time", "left.Values -> xs.Input", "right.Values -> xs.Input", "xs.List -> pileplace.Translate X", "xs.List -> deckplace.Translate X",
    "pileplace.Transform -> pile.Transform", "pileplace.Transform -> foam.Transform", "deckplace.Transform -> deck.Transform", "steel.Material -> pile.Material",
    "steel.Material -> deck.Material", "patchplace.Transform -> patch.Transform", "sail.Phase -> way.Input", "way.Output -> boatplace.Translate X",
    "boatplace.Transform -> sea.Places", "sea.Afloat -> boat.Transform", "sea.Afloat -> track.Transform", "white.Material -> hull.Material", "white.Material -> cabin.Material",
    "cabinplace.Transform -> cabin.Transform", "hull.Entity -> boat.Entities", "cabin.Entity -> boat.Entities", "sea.Entity -> view.Scene", "pile.Entity -> view.Scene",
    "deck.Entity -> view.Scene", "foam.Entity -> view.Scene", "patch.Entity -> view.Scene", "boat.Entity -> view.Scene", "track.Entity -> view.Scene",
    "sun.Entity -> view.Scene", "sky.Entity -> view.Scene", "eye.Camera -> view.Camera", "view.Picture -> table.Background"
  ] }
```

## A shoal that goes round a stone and flees from a finger

Words: fish shoal swarm flock birds school swim flee flees finger touch away obstacle around stone puck scare hide

It stands on the glass itself: `3D Scene` of the `table`, in millimetres from the top left corner, seen from above, with x to the right and z down the table. No renderer, camera or light. The nose of a fish looks along +X. `Flee From` takes the fingers; wire `At` of a `puck` there too, in millimetres, and they flee from the puck. `Obstacles` takes the transforms of the things they swim round. In a picture instead of the table: the same nodes into `Scene` of a `renderer-3d`, and `Units` "Picture" for the fingers.

```json
{ "scene": "A shoal that goes round a stone and flees from a finger",
  "nodes": {
    "clock": { "use": "stopwatch" },
    "water": { "use": "water-fx", "in": {"Width": 1660, "Height": 930, "Scale": 3, "Bright": 0.12, "Colour": "#0a3a4a"} },
    "finger": { "use": "touches" },
    "stoneplace": { "use": "transform-3d", "in": {"Translate X": 1050, "Translate Z": 520, "Scale Y": 0.4} },
    "rock": { "use": "pbr-material", "in": {"Colour": "#6d7370", "Roughness": 0.95} },
    "stone": { "use": "sphere", "in": {"Radius": 110} },
    "shoal": { "use": "flock", "in": {"Count": 90, "Length": 75, "Speed": 170, "X": 830, "Y": 40, "Z": 465, "Size X": 1580, "Size Y": 40, "Size Z": 850, "Together": 0.5, "Same Way": 0.7, "Reach": 300, "Radius": 170} },
    "skin": { "use": "pbr-material", "in": {"Colour": "#ff9a3c", "Roughness": 0.4} },
    "flat": { "use": "transform-3d", "name": "Lies flat", "in": {"Rotate X": -90} },
    "fish": { "use": "path-3d", "in": {"SVG Path": "M32 0 C26 -9 8 -12 -6 -7 L-20 -2 L-34 -12 C-30 -4 -30 4 -34 12 L-20 2 L-6 7 C8 12 26 9 32 0 Z", "Size": 75, "Depth": 10} },
    "copies": { "use": "copy-to-points", "in": {"On Foot": false} },
    "table": { "use": "table" }
  },
  "wires": [
    "clock.Time -> water.Time", "water.Picture -> table.Background", "finger.Points -> shoal.Flee From", "stoneplace.Transform -> shoal.Obstacles",
    "stoneplace.Transform -> stone.Transform", "rock.Material -> stone.Material", "skin.Material -> fish.Material", "flat.Transform -> fish.Transform",
    "fish.Entity -> copies.Entities", "shoal.Points -> copies.Points", "stone.Entity -> table.3D Scene", "copies.Entity -> table.3D Scene"
  ] }
```
