# Recipes: boards, other programs, lamps and things of the room

Whole and right. They need the app (MCP): `{"do": "addRecipe", "name": …}` adds all of one. **The person adds the device, the lamp or the sender** on the page Outputs: you never can. Build the nodes all the same, leave `Device` or `Output` out, and say in one sentence what is missing. What goes out does so only while *Send to the room* is on.

## A sensor on a board changes the scene

Words: sensor board arduino esp32 esp wifi wi-fi distance ultrasonic websocket measure measured message device osc temperature light led somebody comes near approaches

A board says `{"distance": 80}`, in centimetres. Who comes nearer than about 1 m wakes the scene: the circle grows with each step, the words change, and the board hears `{"awake": true}` back, for a lamp of its own. While no board is there (`Connected` is off) a slow `lfo` takes its place, too small to wake anything, so the picture lives and does not lie. A number that trembles goes through a `damper`, and a `threshold` makes the two events of it, with a `Margin` against flicker.

- **When:** `websocket-receiver` for a small board with Wi-Fi that you program. `osc-receiver` for a program that speaks OSC (light desk, sound, TouchDesigner): in its place the same wires, with `Address` "/distance". It has no `Connected`, for OSC does not say who is there: take the `choose` out.
- One node for each value, all with the same `Device`. A button of the board: `Kind` "Event", its `Received` goes straight to a word of the Automata.
- Try it: `{"message": "board/distance", "to": 40}`, `{"wait": 1}`, `{"look": true}`. It needs the device in the room.

```json
[
  {"do":"setChannel","id":"sensorsays","channel":{"name":"sensor/says","kind":"text","start":"Come nearer","of":"table","write":"logic"}},
  {"do":"addNode","id":"far","use":"websocket-receiver","name":"Distance","in":{"Name":"distance"}},
  {"do":"addNode","id":"nearness","use":"map-range","name":"1 is near","in":{"In Min":20,"In Max":200,"Out Min":1,"Out Max":0}},
  {"do":"addNode","id":"alone","use":"lfo","name":"While no board is there","in":{"Speed":0.08}},
  {"do":"addNode","id":"small","use":"map-range","name":"Too little to wake it","in":{"Out Max":0.4}},
  {"do":"addNode","id":"which","use":"choose","name":"Board or not","in":{"Kind":"Number"}},
  {"do":"addNode","id":"calm","use":"damper","in":{"Time":0.6}},
  {"do":"addNode","id":"limit","use":"threshold","in":{"Limit":0.55,"Margin":0.1}},
  {"do":"addNode","id":"sensor","use":"automata","name":"Sensor","machine":{"first":"sleeps","states":{"sleeps":{"name":"Sleeps","sets":[{"channel":"sensorsays","to":"Come nearer"}]},"awake":{"name":"Awake","sets":[{"channel":"sensorsays","to":"There you are"}]}},"arrows":[{"id":"a1","from":"sleeps","to":"awake","when":{"word":"near"}},{"id":"a2","from":"awake","to":"sleeps","when":{"word":"gone"}}]}},
  {"do":"addNode","id":"tell","use":"websocket-sender","name":"To the board","in":{"Name":"awake"}},
  {"do":"addNode","id":"wide","use":"map-range","in":{"Out Min":120,"Out Max":420}},
  {"do":"addNode","id":"glow","use":"gradient-paint","in":{"Kind":"Radial","From":"#ffd58a","To":"#c8452e"}},
  {"do":"addNode","id":"disc","use":"circle"},
  {"do":"addNode","id":"ink","use":"fill-paint","in":{"Colour":"#ffffff"}},
  {"do":"addNode","id":"words","use":"text-2d","in":{"Text":{"channel":"sensorsays"},"Size":70}},
  {"do":"addNode","id":"sheet","use":"renderer-2d","in":{"Background":"#14202c","Transparent":false}},
  {"do":"addNode","id":"wall","use":"screen"},
  {"do":"connect","from":"far.Value","to":"nearness.Input"},
  {"do":"connect","from":"alone.Wave","to":"small.Input"},
  {"do":"connect","from":"small.Output","to":"which.Input 1"},
  {"do":"connect","from":"nearness.Output","to":"which.Input 2"},
  {"do":"connect","from":"far.Connected","to":"which.Which"},
  {"do":"connect","from":"which.Output","to":"calm.Input"},
  {"do":"connect","from":"calm.Output","to":"limit.Value"},
  {"do":"connect","from":"limit.Goes Above","to":"sensor.near"},
  {"do":"connect","from":"limit.Goes Below","to":"sensor.gone"},
  {"do":"connect","from":"limit.Above","to":"tell.Value"},
  {"do":"connect","from":"calm.Output","to":"wide.Input"},
  {"do":"connect","from":"wide.Output","to":"disc.Radius"},
  {"do":"connect","from":"glow.Paint","to":"disc.Paint"},
  {"do":"connect","from":"ink.Paint","to":"words.Paint"},
  {"do":"connect","from":"disc.Layer","to":"sheet.Layers"},
  {"do":"connect","from":"words.Layer","to":"sheet.Layers"},
  {"do":"connect","from":"sheet.Picture","to":"wall.Picture"}
]
```

## A thing on the table tells its story, and a real lamp shines with it

Words: thing object stone cup model real put placed laid down lifted table story lamp lamps dmx moving head spotlight stage light follows pan tilt room

A stone is put on the table: a ring appears around it, a sentence tells of it, and a lamp of the room takes its colour. Lifted, all of it goes back. `setObject` says which thing and how large, `table-object` where it lies. **A real table does not see such things yet**, only the simulated one: say so. For now a `puck` does the same with the same outputs.

- **`Here` for what is there while it lies, `Placed` and `Lifted` for the story.** `Placed` does not fire for a thing that was there at the start. One that is left lying holds the story: `makeRest`, if it should end.
- **The lamp** (`dmx-light`) has `Dimmer` and `Colour` until the person has chosen one; then `look` at the node says what else it can do. The same colour goes to the drawing and to the lamp.
- **A moving head that looks at the thing:** with `Units` "Picture", `At` through a `point-split`, then a `map-range` for each: `X` from -889 to 889 into its input Pan, `Y` from -500 to 500 into Tilt, and a `damper` (0.8 s) before the lamp. Begin with 40 degrees to each side, `Out Min` -40 and `Out Max` 40: the person turns the numbers until the light lies on the thing.
- Several equal lamps are one node: a list gives each its own value.
- Try it: `{"put": "Stone", "at": [600, 400]}`, `{"wait": 1}`, `{"look": true}`, `{"take": "Stone"}`.

```json
[
  {"do":"setObject","id":"stone","object":{"name":"Stone","width":90,"depth":70}},
  {"do":"setChannel","id":"stonesays","channel":{"name":"stone/says","kind":"text","start":"Put the stone on the table","of":"table","write":"logic"}},
  {"do":"addNode","id":"thing","use":"table-object","in":{"Object":"stone","Units":"Picture"}},
  {"do":"addNode","id":"tale","use":"automata","name":"Stone","machine":{"first":"rest","states":{"rest":{"name":"Rest","sets":[{"channel":"stonesays","to":"Put the stone on the table"}]},"told":{"name":"Told","sets":[{"channel":"stonesays","to":"A river made it round"}]}},"arrows":[{"id":"a1","from":"rest","to":"told","when":{"word":"placed"}},{"id":"a2","from":"told","to":"rest","when":{"word":"lifted"}}]}},
  {"do":"addNode","id":"soft","use":"damper","name":"Comes and goes","in":{"Time":0.5}},
  {"do":"addNode","id":"tint","use":"from-hsl","name":"Its colour","in":{"Hue":0.09,"Saturation":0.9,"Lightness":0.6}},
  {"do":"addNode","id":"lamp","use":"dmx-light","name":"Lamp of the room"},
  {"do":"addNode","id":"edge","use":"stroke","in":{"Width":10}},
  {"do":"addNode","id":"ring","use":"circle","name":"Ring around it","in":{"Radius":120}},
  {"do":"addNode","id":"words","use":"text-2d","in":{"Text":{"channel":"stonesays"},"Size":50,"At":{"x":0,"y":400}}},
  {"do":"addNode","id":"sheet","use":"renderer-2d","in":{"Background":"#1c2630","Transparent":false}},
  {"do":"addNode","id":"table","use":"table"},
  {"do":"connect","from":"thing.Placed","to":"tale.placed"},
  {"do":"connect","from":"thing.Lifted","to":"tale.lifted"},
  {"do":"connect","from":"thing.Here","to":"soft.Input"},
  {"do":"connect","from":"thing.At","to":"ring.At"},
  {"do":"connect","from":"soft.Output","to":"lamp.Dimmer"},
  {"do":"connect","from":"tint.Colour","to":"lamp.Colour"},
  {"do":"connect","from":"soft.Output","to":"edge.Opacity"},
  {"do":"connect","from":"tint.Colour","to":"edge.Colour"},
  {"do":"connect","from":"edge.Paint","to":"ring.Paint"},
  {"do":"connect","from":"ring.Layer","to":"sheet.Layers"},
  {"do":"connect","from":"words.Layer","to":"sheet.Layers"},
  {"do":"connect","from":"sheet.Picture","to":"table.Background"}
]
```

## A live picture, another one while nobody sends, and a copy for a program

Words: live picture stream ndi spout signal lost gone missing nobody sends sender fallback instead obs resolume touchdesigner another program pc camera running

The live picture of another program or PC lies over a quiet one of your own. `Running` of the `ndi-receiver` is on while pictures arrive; through a `damper` it goes into `Fader` of a `blend-fx`, so a stream that stops becomes the quiet picture and never a black wall. The finished picture goes to the screen and, with a second wire, to an `ndi-sender` for a program that records or shows it.

- **When:** NDI goes over the network, also to another PC. Spout (`spout-receiver`, `spout-sender`) only to a program on the same Windows PC, without loss. For a camera on this PC: `video-in`.
- The person chooses `Source` from the list of who sends now, and adds the sender in Outputs. Until then nothing arrives, and the quiet picture is seen.
- `Running` also goes to a `threshold`, whose events lead an Automata to other words or another scene.
- Try it when `Source` has a name: `{"off": "the name"}`, `{"wait": 2}`, `{"look": true}`, `{"on": "the name"}`.

```json
{ "scene": "A live picture, another one while nobody sends, and a copy for a program",
  "nodes": {
    "live": { "use": "ndi-receiver", "name": "Live" },
    "clock": { "use": "stopwatch", "in": {"Speed": 0.3} },
    "quiet": { "use": "noise-fx", "name": "While nobody sends", "in": {"Scale": 3, "Colour A": "#0b1f33", "Colour B": "#2f6f8f"} },
    "soft": { "use": "damper", "in": {"Time": 0.6} },
    "over": { "use": "blend-fx" },
    "wall": { "use": "screen" },
    "copy": { "use": "ndi-sender", "name": "For another program" }
  },
  "wires": [
    "clock.Time -> quiet.Time", "live.Running -> soft.Input", "soft.Output -> over.Fader", "quiet.Picture -> over.Picture", "live.Picture -> over.Picture 2",
    "over.Picture -> wall.Picture", "over.Picture -> copy.Picture"
  ] }
```
