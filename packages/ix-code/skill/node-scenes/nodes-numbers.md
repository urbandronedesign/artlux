<!-- Made by scripts/node-table.ts. Do not edit. -->
# Nodes: Time, Values, Lists, Controls

`Name=value` is an input and the value it has when you say nothing. `*`: it takes a list too. `=A/B/C`: a choice; it starts with the first. `<entity>`: it takes only a wire of this kind, never a value. After `→` stand the outputs; `[]` is a list. Renderers, `three` and the shader sources also have `Width=1920` and `Height=1080`, in pixels.

**Time**
- `timeline` Start<event>, Film 1<file>, Film 2<file>, Ends After=0 s, Volume=1, Length=10000 ms, Loop=false, Sound=false → Picture, Position, Level
- `animator` Play<event>, Seconds=1 s, Mode=Go/Go and come back/Repeat → Value. Goes once from 0 to 1 when Play arrives
- `lfo` Speed=1 per second, Shift*=0 turns, Shape=Sine/Triangle/Square/Sawtooth → Wave, Phase. A soft wave between 0 and 1, for all that swings or breathes
- `damper` Input=0, Time=0.5 s → Output. Makes a sudden change soft: the output follows the input slowly
- `wanderer` Speed=0.3 per second, Centre=0, Width=100, Count=1, Seed=0 → Value, Points[]
- `stopwatch` Speed=1 → Time. Counts the seconds since its block began
- `local-time` → Hours, Minutes, Seconds, Day, Time. The clock of this PC

**Values**
- `map-range` Input*=0, In Min*=0, In Max*=1, Out Min*=0, Out Max*=1, Mode=Clamp/Float/Wrap/Mirror → Output. Changes one range of numbers into another
- `lerp` A*=0, B*=1, Amount*=0.5, Kind=Number/Colour/Point → Result
- `round` Input*=0, Step*=1, Mode=Nearest/Down/Up → Output. Goes to the nearest step
- `multiply` A*=1, B*=1 → Result
- `add` A*=0, B*=0 → Result
- `subtract` A*=0, B*=0 → Result
- `divide` A*=1, B*=1 → Result. A divided by B
- `modulo` A*=0, B*=1 → Result. What is left of A after whole steps of B
- `power` A*=1, B*=2 → Result. A to the power of B
- `absolute` Input*=0 → Output. The number without its minus sign: -3 becomes 3
- `sine` Input*=0 turns → Output. A wave from -1 to 1
- `cosine` Input*=0 turns → Output. The same wave as Sine, a quarter of a turn earlier

**Values, Words**
- `format-number` Value*=0, Decimals*=0 (0 to 10), Digits*=1 (1 to 20), Before*="", After*="" → Text. Writes a number as a text
- `format-text` Text*="{A} {B}", A*="", B*="", C*="", D*="" → Result. Puts words and numbers into one text, such as "3 of 7 found"

**Lists**
- `linear-spread` Centre=0, Width=1000, Phase=0 turns, Count=10 → Values[]. A list of numbers with the same distance between them
- `random-spread` Centre=0, Width=1000, Seed=0, Count=10 → Values[]. A list of numbers by chance, to throw copies about
- `grid-spread` Columns=5, Rows=5, Width=1000, Height=800 → Points[], X[], Y[]. A list of places in rows and columns, around 0, 0
- `circular-spread` Count=12, Radius=300, Phase=0 turns, Part=1 → Points[], X[], Y[], Angle[]. A list of places on a circle, clockwise from the top
- `cons` Input<lists> → List[], Count. Makes one list of all that arrives, in the order of the wires

**Lists, Change and take**
- `get-slice` List<list>, Index*=0, Kind=Number/Text/Switch/Colour/Point → Value, Count. Takes one thing from a list

**Controls, Pucks**
- `puck` Which=This one/1/2, Units=Millimetres/Picture → Here, At, Angle, Turns. Tells where a puck is and how it is turned

**Controls, Touch**
- `touches` Where="Table", Units=Millimetres/Picture, Hold Seconds=0.6 s → Count, At, Points[], Direction, Id[], State[], Start[], Move[], Speed[], Duration[]. All fingers on the table or on a touch screen, also those on a button
