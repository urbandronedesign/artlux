# Recipes: people on a floor

Whole and right. With the app (MCP): `{"do": "addRecipe", "name": …}` adds all of one.

## People on the floor: light under each one, and words when somebody comes

Words: people person visitors walk floor lidar sensor audience footprints light under feet step interactive floor entered left duration

Each person gets a circle, blue at first and orange after a while. A sentence is there while nobody is. **No sensor can be connected yet**: simulated people walk on the page *Controls*, *People*. Say so.

- `Points` goes straight into `At` of a drawing, one copy for each person. `Duration` is a list in the same order. Nobody there: empty lists, so nothing is drawn.
- **A sensor loses people for a moment, and they come back with another number.** Never build a story on one person. Ask `Count`, or `Entered` and `Left`.
- A copy with a memory of its own, such as a trail: a `foreach` with `Key` from `Ids`.
- Whoever stands in one place: `hit-zone` with `Points`.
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
