<!-- Made by scripts/node-table.ts. Do not edit. -->
# Nodes: Time, Numbers, Input, Tracking

`Name=value` is an input and the value it has when you say nothing. `*`: it takes a list too. `=A/B/C`: a choice; it starts with the first. `<entity>`: it takes only a wire of this kind, never a value. After `→` stand the outputs; `[]` is a list. Renderers, `three` and the shader sources also have `Width=1920` and `Height=1080`, in pixels.

**Time**
- `timeline` Start<event>, Film 1<file>, Film 2<file>, Ends After=0 s, Volume=1, Length=10000 ms, Loop=false, Sound=false → Picture, Position, Level
- `animator` Play<event>, Delay=0 s, Seconds=1 s, Mode=Go/Go and come back/Repeat, Easing=Straight/Soft/Soft start/Soft end/Overshoot/Bounce → Value. Goes once from 0 to 1 when Play arrives
- `glide` Target=0, Seconds=2 s, Seconds Back=0 s → Value, Moving. Goes to a number in a given time, with a soft start and a soft end
- `actor` From*<transform>, To*<transform>, Go*=false, Start<event>, Speed*=400, Stop Short*=0, Rhythm=0.3, Stay=2 s, Speed Back*=0, Soft=0.6 s, Turn Time=0.8 s, Arc*=0, Ground<transform>, Heights<list>, Seed=1, Looks=Front/Back/Left/Right, Upright=true → Transform, Way, At Home, On The Way, There
- `keys` Position*=0, Places="0, 0.5, 1", Values="0, 1, 0", Between=Soft/Straight/Steps, Zoom=false → Value
- `lfo` Speed=1 per second, Shift*=0 turns, Shape=Sine/Triangle/Square/Sawtooth → Wave, Phase. A soft wave between 0 and 1, for all that swings or breathes
- `damper` Input*=0, Time=0.5 s, Bounce=0, Kind=Number/Point/Colour/Angle → Output. Makes a sudden change soft: the output follows the input slowly
- `wanderer` Speed=0.3 per second, Centre=0, Width=100, Count=1, Seed=0 → Value, Points[]
- `stopwatch` Speed=1 → Time. Counts the seconds since its block began
- `local-time` → Hours, Minutes, Seconds, Day, Time, Date, Year, Month, Day Of Month. The clock of this PC

**Numbers**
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
- `formula` A*=0, B*=0, C*=0, D*=0, Formula="A + B" → Result. One line of maths with A, B, C and D, such as if(A > B, A * 2, floor(C))

**Numbers, Words**
- `format-number` Value*=0, Decimals*=0 (0 to 10), Digits*=1 (1 to 20), Before*="", After*="" → Text. Writes a number as a text
- `format-text` Text*="{A} {B}", A*="", B*="", C*="", D*="" → Result. Puts words and numbers into one text, such as "3 of 7 found"
- `separate` Text*="", Separator="" → Parts[], Count. Cuts a text into a list: one item for each line, or at each comma

**Lists**
- `linear-spread` Centre=0, Width=1000, Phase=0 turns, Count=10 → Values[]. A list of numbers with the same distance between them
- `random-spread` Centre=0, Width=1000, Seed=0, Count=10 → Values[]. A list of numbers by chance, to throw copies about
- `grid-spread` Columns=5, Rows=5, Width=1000, Height=800 → Points[], X[], Y[]. A list of places in rows and columns, around 0, 0
- `circular-spread` Count=12, Radius=300, Phase=0 turns, Part=1 → Points[], X[], Y[], Angle[]. A list of places on a circle, clockwise from the top
- `cons` Input<lists> → List[], Count. Makes one list of all that arrives

**Lists, take**
- `get-slice` List<list>, Index*=0, Kind=Number/Text/Switch/Colour/Point/Transform → Value, Count. Takes one thing from a list
- `sum` Input<lists> → Sum, Count, Average, Smallest, Largest, Smallest At, Largest At. Adds up all numbers of a list, or of several wires
- `sort` List<list>, By<list>, Order=Smallest first/Largest first/Turn round → List[], Index[], Count. Puts a list in order: numbers by size, words from A to Z
- `relations` Table*="# who | action /…", Who="", Action*="", When*="", There*="", Only*="", Not Now=Left out/Keep the place, Side=Both/Who does it/Done to Who → Partners[], Way[], From[], To[], Does[], Class[], Now[], Only When[], Count, Actions[], Later[], Things[]
- `look-up` Keys*="", Values<lists>, Look For*="", Kind=Transform/Point/Number/Text/Colour/Switch → Value, Index, Found. From a name to what belongs to it: its place, its text, its colour
- `nearest` At*=0,0, Places*=0,0, Names*="", Reach=100 → Name, Index, Place, Distance, Found. On which thing the puck stands: the nearest of several places, and its name

**Numbers, Data**
- `table-file` Row=0, Is="", Other File<file>, File<file>, Columns="", May Be Missing="", Give=All rows/One row, Only Where="", Sort By="" → Count. A table of the project, saved as CSV by Excel or another program

**Input, On the table**
- `puck` Which=This one/1/2/3, Units=Millimetres/Picture → Here, At, Angle, Turns, Waiting. Where a puck is and how it is turned
- `table-object` Object="", Units=Millimetres/Picture → Here, At, Angle, Turns, Moving, Near

**Input, Touch**
- `touches` Where="Table", Units=Millimetres/Picture, Hold Seconds=0.6 s → Count, At, Points[], Direction, Id[], State[], Start[], Move[], Speed[], Duration[]. All fingers on the table or on a touch screen, also those on a button

**Input, Devices**
- `key-in` Source=Keyboard/Reader/Gamepad/MIDI, Key="" → Down, Value

**Tracking, Who is there**
- `person` Place*=0, Where="", Choose=Place/Number/Nearest → Here, At, Transform, Direction, Speed, Duration, Number, Distance

**Tracking, To see**
- `tracking-picture` Behind<picture>, Radius=40, Seconds=1.2 s (0 to 60), Colour*=#ffffff, Where="", Colours=One for each/One for all, Numbers=false, Arrow=true, Size=As the screen/Own → Picture. A finished picture of everybody a sensor sees
