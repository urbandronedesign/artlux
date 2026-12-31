// One sentence for each pin of the library: what it does, and what 0 or nothing means. Read by people: in Read (F1), at the pins, in Details, and in docs/INTERACTIVE-NODES.md.
// They stand here and not beside the pins, so that one can read and correct them as a text. A pin without a sentence, and a sentence without a pin, fail the test (test/says.test.ts).
// One line for each: `Name: sentence`. Inputs and settings share their names; `> Name` is an output. Limits, units and the first value are not told: the pins know them.
import type { LibraryPins } from './library.ts';
import type { PinSpec } from './nodes.ts';

/** What means the same on each node of this category. A word that means something else somewhere is not here. */
const SHARED: Record<string, string> = {
  '3D': `
    Transform: Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies.
    Material: What its surface looks like. Nothing wired: plain grey.
    Shadow: On: it throws a shadow.
    Enabled: Off: it is not there.
    X: Where it stands from left to right.
    Y: How high it stands.
    Z: Where it stands from back to front.
    Target X: The place it points to, from left to right.
    Target Y: The place it points to: its height.
    Target Z: The place it points to, from back to front.
    Detail: How many parts the round surface has. More is smoother, and slower.
    Opacity: 1 is solid, 0 cannot be seen.
    Wireframe: On: only the lines between its corners.
    Intensity: How bright the light is. 0 is dark.
    > Entity: The thing, for the Scene of a Renderer or for a Group.
    > Material: The surface, for the input Material of a shape.
    > Camera: The view, for the input Camera of a Renderer.`,
  '2D': `
    Transform: Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies.
    At: Where its middle stands. 0, 0 is the middle of the sheet; 1000 units are its height.
    Paint: How it is filled or outlined. Several wires lie over each other. Nothing wired: white.
    Opacity: 1 is solid, 0 cannot be seen.
    Enabled: Off: it is not there.
    > Layer: The drawing, for the Layers of a Renderer or a Group.
    > Paint: The paint, for the input Paint of a shape.`,
  Shader: `
    Picture: The picture that is changed.
    Picture 2: The second picture.
    Time: The time that moves it. Wire a Stopwatch here. Without a wire it stands still.
    At: Where its middle is. 0, 0 is the middle of the picture; 1000 units are its height, Y goes down.
    Size: As the screen: as large as the screen it goes to. Own: Width and Height count.
    Width: How many pixels it is wide, when Size is Own.
    Height: How many pixels it is high, when Size is Own.
    > Picture: The finished picture, for a screen, a strip or the next shader.`,
  Interface: `
    On Page: The page it stands on. Empty: it is on every page.
    In: The Group that arranges it. The designer writes it. Empty: none.
    Place: Its middle, from the middle of the puck. X goes right, Y down. 0, 0 finds a free place.
    Show: Off: it is not there, and nobody can touch it.
    Enabled: Off: it is pale, and nobody can touch it.
    Channel: The channel that it writes and shows.
    Text: The words. Empty: the name of the node.
    Distance: From the middle of the puck to its near edge. 0 is the first free ring.`,
};

const RENDERER = `
    Size: As the screen: as large as the screen it goes to. Own: Width and Height count.
    Width: How many pixels it is wide, when Size is Own.
    Height: How many pixels it is high, when Size is Own.
    Enabled: Off: the picture is empty.
    > Picture: The finished picture, for a screen, a strip or a shader.
    > Width: Its width in the units of a drawing. It is larger than 1000 on a wide screen.
    > Height: Its height in the units of a drawing: always 1000.`;
const SHADER_SIZE = RENDERER.replace(/^ *Enabled.*\n/m, '');
const TINT = `
    Colour: Its own colour. Nothing: the colour of the PuckPage.`;
const LIMITS = `
    Min: The lowest value. Min and Max both 0: the limits of the channel.
    Max: The highest value. Min and Max both 0: the limits of the channel.`;
const ITEMS = `${TINT}
    Items: What one can choose, one on each line, 2 to 8. Each gets an event output with its name.
    Channel: The chosen item is written here, and the item that stands here is lit.
    Size: How wide the ring is. 0 is the usual width.
    Words: Other words for the items, one on each line, for a second language. The outputs keep the names in Items. Empty: the items.
    > Chosen: The item that is chosen. Empty: none.`, CHOOSING = `
    Tap: Press: an event. Choose: the tapped one stays chosen, also without a channel. Or let go: tapped again, none is chosen.
    Chosen Colour: The surface of the chosen one. Nothing: Colour.
    Button Colour: The surface of the others. Nothing: the one of the Style. Letters and icons turn black or white on it.
    Choose: The logic chooses an item, or its number. 0 or empty: none. It counts when it changes, so a finger may choose after it.
    Let Go: Chooses none.
    Possible: The items that are possible now, by name. The others are faint and cannot be tapped. Empty: all. An empty list: none.
    > Chosen Number: Its place in the list, 1 for the first. 0: none is chosen.
    > Changed: Fires when another one is chosen, or none, whoever did it.`;
const SHOWS = `${TINT}
    Text: The words on it. Empty: the name of the node.
    Look: Ring stands around the puck. Round has a Place of its own.
    Size: How wide the ring is, or how large the round one is. 0 is the usual size.`;
const SRT = `
    Transform In: Another Transform that carries this one: when that moves, this moves with it.
    Scale X: How wide it is: 1 stays as it is, 2 is twice as wide.
    > Transform: The place, for the input Transform of a thing or of a picture.`;
const TWO = `
    A: The first number.
    B: The second number.
    > Result: The answer.`;
const ROW = `
    Centre: The number in the middle of the list.
    Width: From the lowest place to the highest one.
    Count: How many numbers the list has.
    > Values: The list. On a node that draws it makes that many copies.`;
const LIVE = `
    Source: The name of the sender. Empty: no picture.
    > Picture: The live picture. It is empty while nobody sends.
    > Running: On while pictures of this sender arrive. Off until the first one has come, and a few seconds after the last one.`;
const TOUCHED = `
    > Down: On as long as a finger is on it.
    > Which: Which one was touched last: 0 is the first. The words on three cards count too, as 3 to 5.
    > Tapped: Fires when one is tapped.`;

const SAYS: Record<string, string> = {
  'key-in': `
    Source: Keyboard, Reader, Gamepad or MIDI. Many button boxes and barcode readers are a keyboard to the PC: Reader takes their codes.
    Key: Press it to choose it, or write its name, such as KeyA, Button 1 or Note 60. A single character means itself.
    Enabled: Off: it hears nothing, and nothing is down.
    > Down: On while it is held.
    > Pressed: Fires when it goes down. Once, however long it is held.
    > Released: Fires when it comes up.
    > Value: 0 to 1: a key, a trigger, a knob, how hard a note was struck. A stick goes from -1 to 1.`,
  'video-file': `
    File: The film. It must be in the project.
    > Film: The film, for a Timeline.`,
  'film-info': `
    Film: The film from a VideoFile.
    > Length: How long it is. 0 while that is not known.`,
  lfo: `
    Speed: How many waves in one second. 0 stands still.
    Shift: Begins later in the wave: 0.5 is half a wave. A list gives a wave for each copy.
    Shape: The form of Wave. Sine is soft, Triangle even, Square jumps between 0 and 1, Sawtooth goes up and falls back.
    > Wave: Goes softly up and down between 0 and 1.
    > Phase: Goes evenly from 0 to 1, then begins again. For things that turn.
    > New Wave: Fires each time a new wave begins. With Speed 1 that is once each second.`,
  damper: `
    Input: What it follows. With a list, each copy goes its own way.
    Time: How long it takes to get nearly there. 0 follows at once.
    Bounce: 0 stops softly. Above 0 it goes too far and swings back, like a spring. 1 swings for long.
    Kind: What it follows. Angle goes the short way: from 350 to 10 degrees over 0.
    > Output: The same, soft.`,
  multiply: TWO, add: TWO,
  subtract: TWO.replace('The second number.', 'The number that is taken away.'),
  divide: TWO.replace('The first number.', 'The number that is divided.').replace('The second number.', 'The number to divide by. 0 has no answer.'),
  modulo: TWO.replace('The first number.', 'The number that counts.').replace('The second number.', 'Where the counting begins again. 0 gives 0.').replace('The answer.', 'From 0 up to B, and again.'),
  power: TWO.replace('The first number.', 'The number.').replace('The second number.', '2 is A times A, 0.5 is the square root, 1 changes nothing.'),
  absolute: `
    Input: Any number.
    > Output: The same number, never below 0.`,
  sine: `
    Input: Where in the wave: 1 is one whole wave.
    > Output: From -1 to 1. It is 0 at the start.`,
  cosine: `
    Input: Where in the wave: 1 is one whole wave.
    > Output: From -1 to 1. It is 1 at the start.`,
  'map-range': `
    Input: The number that comes in.
    In Min: The lowest number that comes in.
    In Max: The highest number that comes in.
    Out Min: What the lowest number becomes.
    Out Max: What the highest number becomes.
    Mode: What happens outside: Clamp stops, Float goes on, Wrap begins again, Mirror goes back.
    > Output: The number in the new range.`,
  'format-number': `
    Value: The number to write.
    Decimals: How many digits stand after the point.
    Digits: How many digits stand before the point, at least: with 3, a 7 is written 007.
    Before: Words before the number.
    After: Words after the number.
    > Text: The number as words, for a Label or a Text.`,
  'point-join': `
    X: From left to right.
    Y: From top to bottom.
    > Point: Both together, for the input At of a shape.`,
  'point-split': `
    Point: A place, as the At of a puck.
    > X: Its place from left to right.
    > Y: Its place from top to bottom.`,
  'from-hsl': `
    Hue: Which colour: 0 is red, 0.33 green, 0.67 blue, and 1 is red again.
    Saturation: How strong the colour is: 0 is grey.
    Lightness: 0 is black, 0.5 the full colour, 1 white.
    > Colour: The colour.`,
  stopwatch: `
    Speed: 1 is real time, 2 is twice as fast, 0 holds it. The time never jumps.
    Reset: Begins again at 0.
    > Time: The seconds, for the input Time of a shader or a model.`,
  'local-time': `
    > Hours: 0 to 24, and also what is between: 14.5 is half past two.
    > Minutes: 0 to 60, and also what is between.
    > Seconds: 0 to 60, and also what is between.
    > Day: The day of the week: 1 is Monday, 7 is Sunday.
    > Time: The time as words, like 14:05.
    > Date: The date as words, like 2026-12-31.
    > Year: As 2026.
    > Month: 1 is January, 12 is December.
    > Day Of Month: 1 to 31.`,
  show: `
    Next: Asks the show for the next project.
    Back: Asks the show for the project before.
    Go To: The name of a project of the show. Large and small letters are the same.
    Go: Asks the show for the project that is written in Go To.
    > Name: The name of this project in the list of the show. Empty while no show plays.
    > Row: Its place in the list, from 1. 0 while no show plays.
    > Time Left: The seconds until the next project. 0 when it has no fixed time.
    > Playing: On while the show plays. Off while it is paused, or while you edit.
    > Started: Fires when this project has come and its pictures are there.`,
  'hour-to-value': `
    Hour: The hour of the day: 0 and 24 are midnight, 12 is noon.
    > Value: How light it is: 0 at midnight, 1 at noon.`,
  threshold: `
    Value: The number to watch.
    Limit: Above this number, Above is on.
    Margin: How far below Limit the value must fall before Above goes off. It stops flicker.
    > Above: On while the value is above the limit.
    > Goes Above: Fires when the value rises above the limit.
    > Goes Below: Fires when the value falls back.`,
  switch: `
    In: The picture to send on.
    Which: Below 0.5 it goes to Left, from 0.5 on to Right.
    > Left: The picture, or nothing.
    > Right: The picture, or nothing.`,
  framedelay: `
    Input: The value to keep for one image.
    Kind: What kind of value it is.
    > Output: The value from the image before.`,
  timeline: `
    Start: Begins from the start. Without a wire it begins with its block.
    Film 1: The first film, from a VideoFile.
    Film 2: The second film. It comes after the first.
    Ends After: Its length, from a wire. 0: the setting Length counts.
    Length: How long it is, when Ends After is 0.
    Volume: How loud its films are: 0 is silent, 1 is as loud as the files.
    Loop: On: it begins again at the end.
    Sound: On: one hears its films. Off: they are silent.
    Tracks: What lies on its tracks. Double-click the node to change it.
    > Picture: The picture now, for a screen, a strip or a shader.
    > Position: How far it has played.
    > Finished: Fires at the end. With Loop it never fires.
    > Level: How loud its films are at this moment, 0 to 1. Wire it to a light or to the size of a thing.`,
  animator: `
    Play: Begins again from 0. Without a wire it begins with its block.
    Delay: How long it waits at 0 after Play. Another Play begins the wait again.
    Reset: Puts it back to 0, where it waits for the next Play.
    Seconds: How long the whole way takes.
    Mode: Go stays at 1. Go and come back ends at 0. Repeat never ends.
    Easing: How it moves. Soft starts and stops gently. Overshoot goes a little too far, Bounce falls and jumps.
    > Value: Goes from 0 to 1. With Overshoot it goes a little above 1 on the way.
    > Finished: Fires at the end. With Repeat it never fires.`,
  transition: `
    Input: The value that changes suddenly.
    Kind: What kind of value it is.
    Seconds: How long a change takes. 0 changes at once.
    > From: The old value.
    > To: The new value.
    > Amount: Goes from 0 to 1 during the change. Use it to fade from the old to the new.`,
  'value-to-colour': `
    Value: 0 gives the first colour, 1 the last one.
    Colours: How many of the colours below are used.
    Colour 1: The colour at 0.
    Colour 2: The second colour.
    Colour 3: The third colour, when Colours is 3 or more.
    Colour 4: The fourth colour, when Colours is 4 or more.
    Colour 5: The fifth colour, when Colours is 5.
    Loop: On: after the last colour comes the first one again. For values that go round.
    > Colour: The mixed colour.`,
  fill: `
    Colour: The colour of the whole picture.
    > Picture: The picture, for a screen.`,
  'image-file': `
    File: The image. It must be in the project.
    > Picture: The image, for a screen, a strip or a shader.`,
  'ndi-receiver': LIVE, 'spout-receiver': LIVE,
  'transform-video': `
    Picture: The picture to move.
    Transform: Where it goes, from a Transform (SRT). Nothing wired: it fills the screen.
    > Picture: The moved picture, for a screen.`,
  'transform-2d': `${SRT}
    At: A place that is added, as the At of a puck. The thing goes with it.
    Rotation: How far it is turned, clockwise. 90 is a quarter of a turn.
    Scale Y: How high it is: 1 stays as it is, 2 is twice as high.
    Translate X: Moves it to the right. Below 0 it goes to the left.
    Translate Y: Moves it down. Below 0 it goes up.`,
  'transform-3d': `${SRT}
    At: A place on the table that is added, as the At of a puck. The thing goes with it.
    Rotate X: Leans it forwards or backwards.
    Rotate Y: Turns it on the spot, clockwise seen from above, as a puck turns.
    Rotate Z: Leans it to the left or to the right.
    Scale Y: How high it is: 1 stays as it is, 2 is twice as high.
    Scale Z: How deep it is: 1 stays as it is, 2 is twice as deep.
    Translate X: Moves it to the right. Below 0 it goes to the left.
    Translate Y: Lifts it. Below 0 it goes down.
    Translate Z: Moves it towards the reader. Below 0 it goes away.`,
  'scene-file': `
    File: The folder of the scene, in the project.
    > Scene: The scene, for a Layer.`,
  layer: `
    Scene: The scene from a SceneFile.
    Transform: Moves, turns and sizes the whole scene. Nothing wired: as it was made.
    Pins: The inputs and events of the scene. The app reads them from the scene.
    > 3D Scene: The scene, for the Table.`,
  three: `
    Space: 3D and 2D make a picture. Table makes a thing that stands on the table.
    Width: How many pixels the picture is wide.
    Height: How many pixels the picture is high.
    Pins: The inputs, outputs and events of your code. The page Code writes them.
    Code: Your three.js code. Double-click the node to open it.
    > Picture: What your code draws, for a screen, a strip or a shader.`,
  puck: `
    Which: This one is the puck of the puck UI it stands in; anywhere else it is puck 1. A project knows up to three; two play at once.
    > Here: On while the puck is on the table.
    > At: Its middle, as Units says. It stays when the puck is gone.
    > Angle: How it is turned, clockwise. 0 points to the top of the table.
    > Turns: How far it was turned since it was put down. 0.5 is half a turn, below 0 is to the left.
    > Placed: Fires when the puck is put down.
    > Lifted: Fires when the puck is taken away.
    > Waiting: On while this puck lies there as the third one. It plays as soon as another one is lifted.`,
  idle: `
    Busy: While it is on, the time does not begin, such as during a film. Afterwards all of it counts. It wakes nobody.
    Somebody: While it is on, the piece is used. For people on a floor or hands on a wall: People.Count, through a Threshold.
    Seconds: How long nobody must touch the table or move a puck.
    > Active: On while somebody uses the table.
    > Since: The time since somebody used it.
    > Goes Idle: Fires once, when nobody has used it for that long.
    > Goes Active: Fires when somebody comes back.`,
  button: `
    Place: Its middle, from the middle of the puck; in a block from the top left corner of the table. 0, 0 finds a free place.
    Lit: On: it is bright, to show that it is chosen.
    Text: The words on it. No wire: the name of the node. An empty text from a wire hides the button.
    Size: How high it is.
    Shape: The form of the button.
    Colour: The colour of the button.
    > Pressed: Fires when a finger is lifted from it.`,
  dial: `${LIMITS}
    Channel: The channel that the dial changes.
    Turned By: The puck: turning it changes the value too, one whole turn from Min to Max. A finger: only a finger on the dial does.
    Look: Ring stands around the puck. Slider is a line with a Place of its own.
    Size: How wide the ring is, or how long the slider is. 0 is the usual size.
    Text: The words beside the number. No wire: the name of the node. An empty text from a wire: no words.
    Show Text: Off: only the number, without words.
    Lowest: The number that one reads at the beginning. Lowest and Highest both 0: the value of the channel.
    Highest: The number that one reads at the end. The channel keeps its own value.
    Unit: What stands behind the number, such as % or m. Empty: that of the channel, if the number is its value.
    Decimals: How many digits stand after the point. Automatic: more of them when the way is short.
    > Value: The value in the channel.`,
  label: `
    Size: How high the letters are.
    Colour: The colour of the letters.
    Plate: On: a dark surface behind the words, so that one can read them on a bright picture.`,
  picture: `
    File: The image. It must be in the project.
    Size: Its longer side.`,
  'radial-menu': `${ITEMS}${CHOOSING}
    Span: How much of the circle it takes. 360 is the whole circle.`,
  'button-ring': `${ITEMS}${CHOOSING}
    Things: The names of the buttons, as a list from a wire, 8 at most, instead of Items. Near the reader they stand from left to right.
    Later: Those possible at another time, as Later of Relations. They get a small sign and can be tapped.
    Later Sign: The small sign of those in Later: Clock or another sign of Icon 1, a file, or an SVG path.
    Not Possible: Faint: it is seen and dead. Left out: only buttons that lead somewhere are there.
    > Later Chosen: Fires when one of Later is chosen: the piece can say when, or change the time.
    Icons: For Things, one on each line: name = Play, or a file, or an SVG path. The signs are those of Icon 1.
    > Tapped: With Things: fires when a button is tapped, before Chosen changes. The buttons of Items have an output each.
    Button Size: How wide one button is. 0 is the usual size, about 29.
    Angle: Where the first button stands, or the middle of a part of the ring. 0 is away from the reader, 90 is to the right.
    Span: How much of the circle the buttons take. 360 is the whole circle.
    Turn With Puck: On: the buttons go round with the puck, and their words stay upright. At the edge of the table they stand still.
    Words At: Where the word stands on a button with an icon. Nowhere: only the icon.
    Rim: How thick the line around each button is, in the Colour. 0: as the Style has it.`,
  carousel: `${ITEMS}
    Things: What one can choose, as a list from a wire, 60 at most. It takes the place of Items. An empty list: nothing.
    Pictures: The files for Things, one on each line. With "name = file" each finds its thing wherever that stands.
    Choose: The logic brings a card to the front, by its name or its number. It counts when it changes.
    Look: Cards: a picture with its name, or a name. Round: only the picture; its name where there is none.
    Turn Sign: On: an arc with two arrows beside the puck says that one can turn it. Turn it off after the first turn.
    Chosen Colour: The surface of the card in front. The others then stand back a little. Nothing: all are alike.
    Button Colour: The surface of the others, and without Chosen Colour of all. Nothing: the one of the Style.
    Rim: How thick the line around the front one is. Only for Round. 0: the usual one, 1.8.
    Card Size: How wide the front card is. 0 is the usual size: about 60. The others are smaller.
    Angle: Where the front card stands. 0 is away from the reader, 90 is to the right, 180 is near the reader.
    Span: How much of the circle the cards take: more of it shows more of them. 0 is one on each side.
    > Chosen Number: Its place in the list, 1 for the first. 0: there is none.
    > Changed: Fires when another card is in front, whoever did it.
    > Tapped: With Things: fires when the front card is tapped. The cards of Items have an output each.
    > Between: How far the puck is turned to the next card: 0 is on a card, 1 and -1 are the next ones.`,
  'arc-slider': `${TINT}${LIMITS}
    Text: The words on it. Empty: the name of the node.
    Size: How wide the ring is. 0 is the usual width.
    Middle: Where its middle stands: 0 is away from the reader, 90 is to the right.
    Span: How long it is, as a part of the circle. 360 would be all of it.
    > Value: The value in the channel.`,
  'step-ring': `${TINT}${LIMITS}
    Text: The words on it. Empty: the name of the node.
    Size: How wide the ring is. 0 is the usual width.
    Steps: How many notches it has.
    > Value: The value in the channel.
    > Between: How far the puck is turned to the next notch: 0 is on a notch, 1 and -1 are the next ones.`,
  'time-ring': `${TINT}${LIMITS}
    Text: The words on it. Empty: the name of the node.
    Marks: One on each line: its number and its words, like "12 One year". The puck holds there. A list of numbers is good too.
    Reads: What one reads instead of the number, like a year. Empty: the number of the channel.
    Size: How wide the ring is. 0 is the usual width.
    Turns: How many whole turns of the puck go from the lowest value to the highest one.
    Magnet: How far before a mark the puck is caught, in degrees of turning. 0: nowhere.
    Plays: When it runs by itself, slowly to the end. Turning the puck stops it at once.
    Seconds: How long it takes from the lowest value to the highest one when it runs by itself.
    > Value: The value in the channel.
    > Mark: The words of the last mark that it has come to. Empty: none yet, or a mark without words.
    > Mark Number: The place of that mark, 1 for the first. 0: none yet.
    > Reached: Fires at each mark that it comes to, forwards and back. It carries the words of the mark.
    > Playing: On while it runs by itself.
    > Between: How far the puck is turned on past an end: 0 is not at all.`,
  toggle: `${TINT}
    Text: The words on it. Empty: the name of the node.
    Size: How high it is.
    > On: On while the channel is on.`,
  'xy-pad': `${TINT}
    Text: The words on it. Empty: the name of the node.
    Channel: The channel that it writes: a point, X and Y together.
    Size: How wide and how high it is.
    > X: From 0 at the left to 1 at the right.
    > Y: From 0 at the bottom to 1 at the top.`,
  gauge: `${SHOWS}
    Value: The number to show.
    Min: The number where the arc is empty.
    Max: The number where the arc is full.`,
  countdown: `${SHOWS}
    Done: 0 is a full ring, 1 is an empty one. Wire the Value of an Animator here.
    Seconds: The whole time, for the number in it. 0 shows no number.`,
  badges: `${TINT}
    Text: The words on it. Empty: the name of the node.
    Done: How many are done.
    Of: How many there are.
    Size: How large each one is.`,
  card: `${TINT}
    Title: The words at the top. Empty: the name of the node.
    Text: What one reads below the title.
    File: An image at the left. Nothing: only the text.
    Size: How wide the text is.
    Align: Where each line begins.
    Title Letters: How high the capitals of the title are. 0 is the usual size, about 7.
    Text Letters: How high the capitals of the text are. 0 is the usual size, about 5.
    Look: Light: dark letters on paper. Dark: white letters on black. Both also when the page looks otherwise.
    Side: Where it stands, seen by the reader. Without room there it goes to another side. A Place of its own counts more.
    Distance: How far from the middle of the puck it begins. 0 is as near as it can.`,
  'arc-label': `${TINT}
    Size: How high the letters are.
    Side: Above or below the puck.`,
  group: `
    Show: Off: all of them are gone.
    Layout: Ring: around the puck. Arc: on a part of it. Row, Stack: in a line. Free: each at its own Place.
    Distance: From the puck to them. 0 is as near as they can.
    Angle: Where a ring begins, or the middle of an arc. 0 is in front.
    Span: How much of the circle an Arc takes.
    Gap: The space between them.`,
  'puck-page': `
    Page: The name of the page to show. Empty: nothing is shown.
    Glass: A half dark disc under the whole page, so far from the middle. It grows when a ring needs more room. 0: none.
    Faces: Where the reader stands. South: the lower edge. Nearest side: as the puck comes down. With the puck: without a Dial.
    Colour: The colour of everything on the page that has no colour of its own.
    Style: How everything on the page is drawn.
    Otherwise: The page for a name that is not there. Empty: nothing is shown.
    > Puck UI: The page, for the Table.`,
  table: `
    Background: The picture under everything. Nothing wired: black.
    3D Scene: The things that stand on the table. They share one light.
    Puck UI: What is drawn around the pucks, from each puck UI.
    Output: Which table this is, in Outputs.`,
  screen: `
    Picture: What it shows. Nothing wired: black.
    Output: Which screen this is, in Outputs.`,
  'ndi-sender': `
    Picture: What is sent. Nothing wired: black.
    Output: Which sender this is, in Outputs. Its name is what the other programs find.`,
  'spout-sender': `
    Picture: What is sent. Nothing wired: black.
    Output: Which sender this is, in Outputs. Its name is what the other programs find.`,
  'led-strip': `
    Colour: One colour for all lights, or a list that is stretched along the strip.
    Picture: The lights read their colours from this picture. Nothing wired: only Colour.
    Output: Which strip this is, in Outputs.
    From: Where in the picture the first light reads: 0, 0 is the top left corner.
    To: Where in the picture the last light reads: 1, 1 is the bottom right corner.
    Width: How much of the picture one light reads. Large is calm, small is lively.`,
  'dmx-light': `
    Dimmer: The brightness, 0 to 1. Left alone it is full, as soon as Colour is used. Both alone: dark.
    Colour: The colour, made with what the lamp has. Left alone it is white, as soon as Dimmer is used.
    Output: Which light this is, in Outputs.`,
  preview: `
    Picture: The picture to look at.
    > Picture: The same picture, for the next node.`,
  'linear-spread': `
    Centre: The number in the middle of the list.
    Width: What they share. Each one stands in the middle of its part: 10 on a width of 1000 go from -450 to 450.
    Count: How many numbers the list has.
    > Values: The list. On a node that draws it makes that many copies.
    Ends: Between: half a gap stays free at both ends. On the edge: the first and the last one stand at the ends.
    Phase: Pushes all numbers along. 1 brings them back to where they were.`,
  'random-spread': `${ROW}
    Seed: Another number gives other places. The same number always gives the same.`,
  'grid-spread': `
    Columns: How many stand beside each other.
    Rows: How many stand below each other.
    Width: What the columns share. Half a gap stays free on the left and on the right.
    Height: What the rows share. Half a gap stays free above and below.
    Ends: On the edge: the outer columns and rows stand at the ends of Width and Height, with no free half gap.
    > Points: All places, for the input At of a shape.
    > X: The places from left to right, for a Transform.
    > Y: The places from top to bottom, for a Transform.`,
  'circular-spread': `
    Count: How many places there are.
    Radius: From the middle to each place.
    Phase: Turns the whole circle. 1 is once round.
    Part: How much of the circle is used. 1 is all of it.
    > Points: All places, for the input At of a shape.
    > X: The places from left to right, for a Transform.
    > Y: The places from top to bottom, for a Transform.
    > Angle: Where each one is on the circle. Wire it to Rotation, and all look outwards.`,
  cons: `
    Input: Several wires, one after the other. Lists are taken apart.
    > List: Everything in one list.
    > Count: How many there are.`,
  'get-slice': `
    List: The list to take from.
    Index: Which one: 0 is the first. After the last one it begins again.
    Kind: What is in the list.
    > Value: The one that was taken.
    > Count: How many are in the list.`,
  sum: `
    Input: The numbers. A switch that is on counts as 1.
    > Sum: All of them added up. Of an empty list it is 0.
    > Count: How many there were.
    > Average: Sum divided by Count. Of an empty list it is 0.
    > Smallest: The smallest number. Of an empty list it is 0.
    > Largest: The largest number. Of an empty list it is 0.
    > Smallest At: Where the smallest one stands in the list: 0 is the first. -1: the list is empty.
    > Largest At: Where the largest one stands: 0 is the first. Of two alike the first one counts. -1: the list is empty.`,
  note: `
    Text: The words on the canvas.
    Width: How wide the note is.`,

  'renderer-3d': `${RENDERER}
    Scene: Everything one sees, with its lights. Several wires stand together.
    Camera: From where one looks. Nothing wired: the mouse moves the view on the node.
    Effects: What is done to the finished picture, from the node Effects.
    Background: The colour behind everything.
    Opacity: How solid the background is. At 0 one sees through it.
    Edges: How smooth the edges are. Best costs a lot in 4K. Fast is for a small computer. Automatic: best in Full HD, fast in 4K.
    Resolution: Automatic: on a slow graphics card the scene is drawn smaller and enlarged. Full: never.`,
  box: `
    Size X: How wide it is.
    Size Y: How high it is.
    Size Z: How deep it is.
    Round: How round its edges are. 0 is sharp.`,
  sphere: 'Radius: From its middle to its surface.',
  plane: `
    Width: How wide it is.
    Height: How deep it is as a ground, how high it is as a wall.
    Facing: Up is a ground. Front is a wall.
    Detail: How many parts each side has. Only a material that moves the surface needs more than 1.`,
  cylinder: `
    Radius: How wide it is at the bottom, from the middle.
    Top: How wide it is at the top, from the middle. 0 is a cone.
    Height: How high it is.`,
  torus: `
    Radius: From its middle to the middle of the tube.
    Thickness: How thick the tube is.
    Part: How much of the ring is there. 1 is all of it.`,
  capsule: `
    Radius: How thick it is, from the middle.
    Length: How long it is between its round ends.`,
  quad: `
    Picture: The film or image on it. Nothing wired: nobody sees it but you.
    Size: How high it is. Its width follows the picture.
    Facing: Front stands, Up lies on the ground, Camera always turns to who looks.
    Lit: On: the lamps of the scene light it. Off: it has its true colours.`,
  'text-3d': `
    Text: The words. A list gives a text for each copy.
    Size: How high a capital letter is.
    Depth: How thick the letters are. 0 is flat.
    Align: Which side of the words stands at its place.`,
  'path-3d': `
    SVG Path: The letters and numbers of a path, as a drawing program writes them. A list gives a path for each copy.
    Size: How long its longest side is, around its middle. 0 leaves it as it was drawn, where it was drawn.
    Depth: How thick it is. 0 is flat.`,
  'curve-3d': `
    X: A list: the places from left to right.
    Y: A list: the heights.
    Z: A list: the places from back to front.
    Thickness: How thick the line is.
    Closed: On: its end goes back to its start.
    Part: How much of it is drawn, from its start. 0 is nothing, 1 is all of it.`,
  'model-file': `
    Size: How long its longest side is, in units. 0: as it was made, and 1 m in the file is 1000 units, as high as the picture.
    Time: Where its movement is. Wire a Stopwatch here.
    Material: Another surface for the whole model. Nothing wired: its own.
    File: The model, a glb file. It must be in the project.
    Animation: The name of its movement. Empty: the first one.`,
  'axis-and-grid': 'Size: How wide the grid is.',
  'group-3d': 'Entities: The things that belong together. Several wires are taken.',
  scatter: `
    Entities: The shape, model or Group that gets the points. To see it too, wire it to the Renderer as well.
    Count: How many points there are, up to 100,000. More are added at the end; the others stay where they are.
    Seed: Another number gives other places. The same number always gives the same ones.
    Distance: How far the points keep from each other, at least. 0: they lie as they fall. If no more fit, there are fewer.
    Slope: Only where the surface is not steeper than this. 180 is everywhere, 90 the upper half, 20 only what is nearly flat.
    Density: A picture on the surface, as a material lays it there. Bright parts get points, black ones none.
    Size: How large each point is: what stands on it gets this size. A list gives each point its own.
    Colour: Colours what CopyToPoints puts there. A list gives each point its own.
    Index: The number of the point that X, Y and Z tell of. 0 is the first.
    > Points: The points, for CopyToPoints, or for Transform of any 3D thing.
    > Found: How many points there really are. 0 while a model is still loading.
    > X: Where the point Index is, from left to right.
    > Y: How high the point Index is.
    > Z: Where the point Index is, from back to front.`,
  'copy-to-points': `
    Transform: Moves all copies together. A list repeats all of them.
    Entities: What is copied: a shape, a model or a Group. With several wires each point gets one of them.
    Points: Where the copies stand: points of a Scatter, a list of Transforms, or Points of GridSpread. Nothing wired: one copy.
    Size: How large each copy is. 2 is double. A list gives each point its own.
    Random Size: How different their sizes are. 0: all the same. 0.5: from half to one and a half.
    Turn: Turns each copy around the direction it stands in.
    Random Turn: How differently they are turned. 0: not at all, 1: in all directions.
    Offset: Moves each copy away from the surface. Below 0 it sinks in.
    Upright: On: they stand up like trees on a hill. Off: they stand off the surface like the needles of a hedgehog.
    On Foot: On: a single shape stands on the surface. Off: its middle is there. A model or a Group always stands as it was made.
    Choose: Which of several things a point gets: by chance, or one after the other.
    Seed: Another number gives other sizes, turns and choices.`,
  'move-points': `
    Points: The points that move: of a Scatter, a list of Transforms, or Points of GridSpread.
    Move: Wind and Lean Away lean each copy from its foot. The others move it: Push Away moves it away from Places.
    Amount: How strong it is. For Wind and Lean Away in degrees, for the others how far they go.
    Speed: How quick it is. At 1 a wave passes in four seconds. A change makes no jump.
    Scale: How large the waves are. Small: neighbours move differently. Large: they move together.
    Direction: Where the wind or the wave goes. 0 is to the right, 90 to the back. Noise does not use it.
    Time: The seconds of the movement. Wire a Stopwatch here. Lean Away and Push Away do not need it.
    Places: For Lean Away and Push Away: Places of TouchPlaces, or on the table Points of Touches and At of a Puck.
    Reach: How far around a place the copies are pushed.
    Strength: How strong the places are. Below 0 they attract. A list gives each place its own.
    Return: How long the copies need to come back when the finger has left.
    Enabled: Off: the points are where they were laid.
    > Points: The moved points, for CopyToPoints or for another MovePoints.`,
  flock: `
    Count: How many there are. A change lets some appear or go, slowly.
    Length: How long one of them is, from nose to tail. Give your model the same Size.
    Speed: How far they swim in a second. Below one Length a second they nearly stand still.
    Body: How a body moves: a fish beats its tail, an eel is all wave. Stiff: it does not bend.
    X: The middle of their space, from left to right.
    Y: The middle of their space, up and down.
    Z: The middle of their space, from back to front.
    Size X: How wide their space is. They turn back softly before its sides, and never leave it.
    Size Y: How high their space is. Its top may be the surface of the water.
    Size Z: How deep their space is, from back to front.
    Together: How much they like to be near each other. 0: each one alone. 1: one tight group.
    Apart: How much room each one wants around it.
    Same Way: How much they swim in the same direction. 1: like one body.
    Size Spread: How different their sizes are. 0: all the same.
    Shade Spread: How different their brightness is. 0: all the same.
    Come To: Where they gather: Places, a Transform, or a point on the table.
    Come: How strongly they are called. 0: not at all.
    Flee From: What frightens them: Places of TouchPlaces, a point on the table, or the Points of a hunter.
    Reach: From how far away they see what frightens them.
    Obstacles: What they swim around. A Transform is a ball. A flat point is a pole, at every height.
    Radius: How thick the obstacles are. A list gives each its own.
    Others: The Points of another Flock. This one makes room for them; the other one does not.
    Seed: Another number gives another group. The same number always gives the same one.
    Reset: Starts again from the beginning.
    > Points: Where they are, for Points of CopyToPoints. The nose of your model must look to the right.
    > Scared: How many of them are fleeing now, from 0 to 1.
    > Arrived: How many of them are at the place that calls them, from 0 to 1.
    > Restarts: How often Reset came.`,
  'particle-system': `
    From: Where they are born: places, or Points. Nothing wired: everywhere in their space. Wired and empty: nowhere.
    To: Where they go: then they are a stream from From to here. Both ends may move. An end that is missing: no stream.
    Count: How many there are at a time. A change lets some appear or go, slowly.
    Life: How long one of them lives.
    Burst: So many more are born at once, for a splash or sparks.
    Burst Count: How many are born with each Burst.
    Speed: How fast they leave the place where they are born, in units a second.
    Drift X: A current that carries all of them to the right, in units a second. Below 0: to the left.
    Drift Y: A current that lifts all of them, in units a second. Below 0 they sink, as snow does.
    Drift Z: A current that carries all of them to the front, in units a second. Below 0: to the back.
    Turbulence: How strongly they whirl, in units a second. They never gather in heaps by it.
    Size: How large one dot is. Models have their own size: see Size of CopyToPoints.
    Colour: The colour of the dots. No lamp changes it. A list: see Colours.
    Opacity: How much one hides what is behind it.
    Density: Lets them fade away, one after the other. 0: none is seen. Good for a link that comes and goes.
    X: The middle of their space, from left to right.
    Y: The middle of their space, up and down.
    Z: The middle of their space, from back to front.
    Size X: How wide their space is.
    Size Y: How high their space is.
    Size Z: How deep their space is, from back to front.
    Stay In Space: On: who leaves the space on one side comes back on the other one. With From or To it does nothing.
    Life Spread: How different their lives are. 0: all as long as Life.
    Seed: Another number gives other ones. The same number always gives the same ones.
    Width: How far around its place one is born. For a stream: how wide it is in the middle.
    Bow: How high a stream goes up on its way, as a share of its length. 0: straight. Below 0 it hangs down.
    Spread: In how wide a cone they leave their place. 0: straight out of the surface, 180: to all sides.
    Gravity: How they fall, faster and faster. Below 0 they rise, as smoke does.
    Scale: How large the whirls of Turbulence are.
    Come To: What draws them: Places, a Transform, or a point on the table. At most 16.
    Pull: How fast they come to these places, in units a second.
    Vanish There: On: who arrives at Come To is gone, as if it was eaten.
    Flee From: What pushes them away, such as Places of TouchPlaces, or At of a Puck. At most 16.
    Push: How fast they flee, in units a second.
    Reach: From how far away they are drawn or pushed.
    Obstacles: What they go around. A Transform is a ball, a flat point is a pole at every height. At most 16.
    Radius: How thick the obstacles are. A list gives each its own.
    Floor: No lower than this. They lie there until their life is over.
    Colours: With a list on Colour. One each: by chance. Through life: from the first to the last while it lives.
    End Size: How large one is at the end of its life. 1: as at the beginning, 0: it shrinks away.
    Size Spread: How different their sizes are. 0: all the same.
    Fade: Which part of its life one needs to appear, and to go.
    Softness: 0: a disc with a clear edge. 1: soft from its middle on.
    Blend: Cover hides what is behind, as snow does. Light makes it brighter, as sparks do.
    Picture: A small picture in the place of each dot.
    Columns: How many small pictures stand side by side in Picture.
    Rows: How many rows of small pictures Picture has.
    Frames: One each: a small picture by chance. Through life: from the first to the last, as a film.
    Turn: How fast each picture turns, about, in degrees a second.
    Enabled: Off: there are none, and nothing is computed.
    > Entity: The dots, for the Scene of a Renderer. Do not wire it when only your models are to be seen.
    > Points: Where they are, for Points of CopyToPoints. The nose of your model must look to the right.
    > Bursts: How often Burst came.`,
  'world-to-screen': `
    Points: The places: transforms, or Points of a Flock, a Scatter or a ParticleSystem that is in the picture.
    Camera: The same Camera that the Renderer has. Nothing wired: the view of a Renderer without a Camera.
    Ratio: How wide the picture is for its height: Width divided by Height of the Renderer.
    Transform: Where the Group around these things stands, if they lie in one.
    Count: How many points of a Flock, a Scatter or a ParticleSystem are followed. Transforms: always all.
    > At: Where they are in the picture, in units from its middle. For At of a Circle, or of any 2D shape.
    > Seen: On: inside the picture, also behind something. Off for a name that LookUp did not find.
    > Scale: How large one unit of the scene is there. Multiply it by a size, and a ring fits around its fish.
    > Distance: How far from the camera they are.`,
  'touch-places': `
    Entities: The thing that is touched, such as a hill. What stands on it does not belong here.
    Fingers: Off: only the Points below count.
    Points: More places on the glass, such as At of a Puck. They hit what one sees under them.
    Units: What Points are: millimetres on the table, or units of a picture from its middle.
    Enabled: Off: there are no places. The thing is still seen.
    > Entity: The same thing, for the Scene of a Renderer.
    > Places: Each place on the thing, standing on its surface. For MovePoints, or for the Transform of a shape.
    > Count: How many places there are.
    > X: Where the first place is, from left to right. It stays when the finger is gone.
    > Y: How high the first place is.
    > Z: Where the first place is, from back to front.`,
  'touch-3d': `${TOUCHED}
    > At: Where the finger is: on the table in mm, as Touches says it; in a picture in units, from its middle.
    Entities: The things that a finger can touch.
    Enabled: Off: a finger does nothing. The things are still seen.
    > Entity: The same things, for the Scene of a Renderer.`,
  'model-parts': `
    Entities: The model: a ModelFile. Its parts are the objects with a name in the file, as Blender shows them.
    Select: The name of a part. A new name selects it, as a finger does; empty selects nothing. The last word counts.
    Clear: Selects nothing any more.
    Words: What to say about the parts, a line for each: its name, a colon, and the words. Roof: It turns to the wind.
    Colour: The light of the selected part.
    Glow: How much the selected part shines.
    Others: How bright all the other parts are while one is selected. 1 changes nothing.
    Material: Another surface for the selected part, instead of the light.
    Enabled: Off: a finger selects nothing. What is selected stays.
    > Entity: The same model, for the Scene of a Renderer.
    > Part: The name of the selected part. Empty: none.
    > Text: What Words says about the selected part.
    > Selected: Fires when another part is selected, and X, Y, Z and Size are its own by then.
    > Cleared: Fires when nothing is selected any more, also after a tap beside the model.
    > X: The middle of the selected part in the scene.
    > Y: The same, Y.
    > Z: The same, Z.
    > Size: How large the selected part is, all around.
    > Which: Which copy of the model it is, from 0. -1: all of them, because a wire has chosen.
    > Parts: The names of all parts.
    > Answer: Only for the program: what the picture has said last.`,
  'colour-material': 'Colour: The colour of the surface. No lamp changes it.',
  'pbr-material': `
    Colour: The colour of the surface.
    Metalness: 0 is plastic, wood or stone. 1 is metal.
    Roughness: 0 is a mirror, 1 is chalk.
    Glow: Light of its own, also in the dark. Black is none.
    Glow Amount: How strong this light is. 0 is none.
    Picture: A film or an image on the surface.
    Normal Map: A picture that makes small bumps.
    Roughness Map: A picture that says where it is rough: bright is rough.
    Metalness Map: A picture that says where it is metal: bright is metal. Set Metalness to 1 with it.
    Shade Map: A picture of the shade in cracks and corners: dark gets less light from around.
    Relief: How high the bumps of the Normal Map are. 0 is flat.
    Repeat: How often the pictures are repeated on it.
    Both Sides: On: one sees it from behind too.`,
  'glass-material': `
    Colour: The colour of the glass. White is clear.
    Roughness: 0 is clear, 1 is frosted.
    Bend: How much it bends the light: 1 is air, 1.33 water, 1.5 glass, 2.33 diamond.
    Thickness: How thick the glass is. Thick glass bends and colours more.`,
  'shader-material': 'Code: Your GLSL code. Double-click the node to open it.',
  'directional-light': `
    Colour: The colour of the light.
    Shadow Detail: Fine draws the shadow with four times as many points, for a large scene. It costs a little more.
    Shadow Softness: How soft the edge of the shadow is. 0 is sharp.
    Shadow Area: How far around the target there are shadows. Small is sharper. 0: chosen for you.`,
  'point-light': `
    Colour: The colour of the light.
    Radius: How far the light reaches.`,
  'spot-light': `
    Colour: The colour of the light.
    Angle: How wide the cone is.
    Softness: How soft the edge of the light is. 0 is sharp.
    Radius: How far the light reaches.
    Picture: A picture that it throws, like a slide. Nothing wired: plain light.`,
  'ambient-light': `
    Sky: The colour of the light from above.
    Ground: The colour of the light from below.`,
  'skybox-light': `
    File: A sky, a hdr file. Its light is as strong as outside. It must be in the project.
    Picture: A panorama picture, all around. It comes before File. Without both: a soft studio.
    Turn: Turns the panorama around the scene.
    Background: On: one sees the panorama behind the scene.
    Blur: How soft the panorama is behind the scene. 0 is sharp.
    Sun: On: the sun in the File shines and throws shadows, when the scene has no DirectionalLight.
    File 2: A second sky, for another weather or hour. Mix goes over to it.
    File 3: A third sky.
    Mix: 0 is File, 1 is File 2, 2 is File 3. Between them one sky goes over into the next, with its light.
    Turn 2: Turns the sky of File 2.
    Turn 3: Turns the sky of File 3.`,
  fog: `
    Colour: The colour of the fog. Best is the colour of the background.
    Near: Nearer than this there is no fog.
    Far: Farther than this one sees only fog.
    From Sky: On: the fog has the colour that the sky of a SkyboxLight has at the horizon. It needs a hdr file there.`,
  'sea-3d': `
    Look: Real looks like a photo, taken half under water. Drawn looks like a picture book, with clear lines.
    Level: How high the calm water stands, along Y.
    Wave Height: From the lowest to the highest place of the waves. A twentieth of Scale is a normal sea, a tenth a rough one, 0 is flat.
    Scale: The length of the longest wave, in units of the scene. It also says how large all small things of the water are.
    Time: The seconds of the water. Wire a Stopwatch here, else it stands still.
    Speed: How quick the waves are. A change while it runs makes a jump: change the Speed of the Stopwatch then.
    Direction: Where the waves go. 0 is to the right, 90 to who looks.
    Ripples: How rough the water is between the waves. 0 is no wind. Only for Real.
    Colour: The colour of the water near the surface.
    Deep: The colour of the water far down.
    Sky: The sky that the water shows when there is no SkyboxLight with a picture.
    Clear: How far one sees in the water. After so many units most of a thing is gone.
    Richness: 1 is the full colour. 0 is pale and quiet, with the same waves, so two pictures can lie over each other.
    Cut: Where the water is cut open, along Z. All that stands nearer to the camera stays dry.
    Left: Where the water ends on the left, for land. The waves get flat there.
    Right: Where the water ends on the right.
    Line Width: How thick the line is where the water touches the glass. 0 takes it away.
    Bend: How much the water bends what is close under the line.
    Rays: How much one sees the rays of the sun in the water.
    Light Net: How bright the net of light is that the waves throw on the ground.
    Foam: White on high waves, and around what stands in the water.
    Specks: Small things that drift in the water.
    Drops: Drops on the glass above the line. Only for Real.
    Dark: How quickly it gets dark on the way down. For a dive, let it grow with the depth.
    Places: Where things float: a Transform for each. Its Y counts from the water, 0 is on it.
    Lean: How much they lean with the wave. 0: they stay upright.
    > Entity: The water, for the Scene of a Renderer. A scene has one. Fog colours it too.
    > Afloat: Each of the Places, lifted by its wave. Wire it to the Transform of a boat.`,
  'foam-ring': `
    Transform: Where, and how large. A list makes one ring for each place. Only X and Z count: the foam lies on the water by itself.
    Radius: How wide the thing is at the water, from its middle.
    Width: How wide the foam around it is. It gets broader and narrower with the waves.
    Streak: How long the foam drifts away behind it, the way the waves go (Direction of the Sea). 0 is a ring only.
    Amount: How much foam. A little is lace with holes, 1 is nearly closed.
    > Entity: For the Scene of the same Renderer as the Sea, or for a Group.`,
  wake: `
    Transform: Where the boat is. Its red side (X) is the bow, and the foam lies behind it.
    Length: How far one sees the track behind the boat. A quick boat has a long one.
    Width: How wide the boat is at the water.
    Spread: How far the two arms open.
    Amount: How much foam. Wire the speed of the boat here, so that 0 is a boat that lies still.
    > Entity: For the Scene of the same Renderer as the Sea, or for a Group.`,
  'foam-patch': `
    Transform: Where it floats, and how it is turned. A list makes many. Only X and Z count: it lies on the water by itself.
    Size X: How long the patch is.
    Size Z: How wide the patch is.
    Amount: How much foam. A little is lace with holes, 1 is nearly closed.
    > Entity: For the Scene of the same Renderer as the Sea, or for a Group.`,
  camera: `
    X: Where the camera is from left to right.
    Y: How high the camera is.
    Z: Where the camera is from back to front.
    Angle: How wide it sees. Small is like a telescope.
    Flat: On: far things are as large as near ones.
    Roll: Leans the camera to its side.
    Shift X: Shows what is farther right, without turning the camera. 0.5 is half the width of the picture.
    Shift Y: Shows what is higher, without turning the camera. 0.5 is half the height. Upright lines stay upright.`,
  'orbit-camera': `
    Yaw: Goes around the target. 1 is once round. Wire the Phase of an LFO here.
    Pitch: Goes up or down: 0.25 looks from above, -0.25 from below.
    Distance: How far away it is.
    Angle: How wide it sees. Small is like a telescope.`,
  effects: `
    Exposure: How bright everything is. 1 changes nothing.
    Bloom: How strongly bright things glow. 0 is none.
    Bloom From: How bright a thing must be to glow.
    Focus: How far away things are sharp. 0: at the target of the camera.
    Blur: How blurred all other things are. 0 is none.
    Vignette: How dark the corners are. 0 is none.
    Grain: Fine noise, like in an old film. 0 is none.
    Contrast: 1 changes nothing, 0 is grey, 2 is hard.
    Saturation: 1 changes nothing, 0 is black and white, 2 is colourful.
    Tone: Film takes strong light in as a camera does: it becomes white slowly. Best with a sky from a hdr file.
    Warmth: 1 is warm like the evening, -1 is cold. 0 changes nothing.
    Shade: How dark it gets where things come close to each other. 0 is none.
    Shade Size: How far this shade reaches.
    Blur Clear: On: a thing with Opacity below 1 is sharp at the focus. Off: it is as blurred as what lies behind it. Not for glass.
    > Effects: For the input Effects of a Renderer.`,

  'renderer-2d': `${RENDERER}
    Layers: The drawings. The one whose node stands highest on the canvas is behind.
    Background: The colour behind them, when Transparent is off.
    Transparent: On: where nothing is drawn, one sees through.
    Clear: Off: what was drawn before stays, so things leave a trail.`,
  rectangle: `
    Width: How wide it is.
    Height: How high it is.
    Round: How round its corners are. 0 is sharp.`,
  circle: 'Radius: From its middle to its edge.',
  arc: `
    Radius: From its middle to its outer edge.
    Inside: From its middle to its inner edge. 0 is a slice of a pie.
    From: Where it begins: 0 is the top, 0.25 the right side.
    To: Where it ends. From 0 to 1 is a whole ring.`,
  line: `
    From: The place where it begins.
    To: The place where it ends.`,
  polygon: `
    Points: Its corners, a list of points.
    Closed: On: the last corner goes back to the first one.
    Smooth: 0 has corners, 1 is a soft curve.`,
  star: `
    Radius: From its middle to its points.
    Inside: How deep it goes in between the points. 1 is a regular shape without spikes.
    Spikes: How many points it has.`,
  points: `
    Points: Where the dots are, a list of points.
    Size: How large a dot is. A list gives each dot its own size.
    Shape: Round dots or square ones.`,
  'svg-file': `
    Part Name: Only this part of the drawing, at its place, by its name in the drawing program. Empty: all of it.
    Size: How high the whole drawing is; its width follows. 0 leaves it as it was made.
    Part: How much of all its lines is drawn, one after the other. 1 is all of it.
    Colour: One colour for everything in it. Nothing set: its own colours. A list gives each copy its own.
    > Names: The names of its parts, a list.
    > Width: How wide the whole drawing is, before Transform.
    > Height: How high the whole drawing is, before Transform.
    File: The drawing, an SVG file. It must be in the project.`,
  'qr-code': `
    Text: What the phone gets: an address with https:// in front, or any words. Shorter is easier to read.
    Size: How wide it is, with the free border around it.
    Ground: On: a white field behind the code, with the border that a phone needs. Leave it on when you can.
    Paint: The colour of the code. Nothing wired: black. Take a dark one.
    > Fits: Off when the text is too long for a code. Then nothing is drawn.`,
  path: `
    SVG Path: The shape, in the letters and numbers of an SVG path.
    Part: How much of its line is drawn, from its start. 1 is all of it.`,
  'text-2d': `
    At: The middle of the lines. 0, 0 is the middle of the sheet; 1000 units are its height.
    Text: The words. A list gives a text for each copy.
    Size: How high a capital letter is.
    Break: How wide a line may be before a new one begins. 0 never breaks.
    Part: How many of its letters are seen, from the first. 1 is all. An Animator here writes it letter by letter.
    Align: Which side of the words stands at its place.
    Font: A font file of the project, or the name of a font on this PC, which works only there. Empty: the usual one.
    Bold: On: thick letters.
    Italic: On: leaning letters.`,
  'draw-picture': `
    Picture: The image, the film or the shader to draw.
    Height: How high it is. Its width follows the picture.`,
  'group-2d': `
    Layers: The drawings that belong together. The one whose node stands highest on the canvas is behind.
    Mix: How it is laid over what is behind it.`,
  'mask-2d': `
    Layers: The drawings that are cut.
    Mask: The shape that cuts them.
    Invert: On: they are seen only outside of the shape.`,
  'touch-2d': `${TOUCHED}
    > At: Where the finger is, also beside the drawing: in units, from the middle. It stays there when the finger is lifted.
    Layers: What a finger can touch. Of cards only the plates, not the words.
    Enabled: Off: a finger does nothing. The drawings are still seen.
    > Layer: The same drawings, for the Layers of a Renderer.`,
  'fill-paint': 'Colour: The colour inside the shape.',
  stroke: `
    Colour: The colour of the line.
    Width: How thick the line is.
    Dash: How long each piece of the line is. 0 is one whole line.
    Dash Phase: Pushes the pieces along the line. 1 is one piece and one gap.
    Ends: Round ends or flat ones.`,
  'gradient-paint': `
    From: The first colour.
    To: The second colour.
    Kind: Linear goes across, Radial goes from the middle outwards, Around goes like a clock.
    Angle: Where it goes: 0 is to the right, 90 is down.`,
  soft: `
    Paint: The paint that is made soft.
    Blur: How soft its edge is. 0 is sharp.
    Glow: How far it shines. 0 is none.
    Shadow: How soft its shadow is. 0 is none.
    Shadow At: Where the shadow falls: X to the right, Y down.`,

  shader: `${SHADER_SIZE}
    Code: Your GLSL code. Double-click the node to open it.`,
  'noise-fx': `
    Scale: How many clouds there are from top to bottom.
    Detail: How many fine parts the clouds have.
    Colour A: The colour between the clouds.
    Colour B: The colour of the clouds.`,
  'cells-fx': `
    Scale: How many cells there are from top to bottom.
    Edge: How thick the lines between the cells are. 0 is none.
    Colour A: The colour of the lines.
    Colour B: The colour of the cells.`,
  'gradient-fx': `
    From: The first colour.
    To: The second colour.
    Kind: Linear goes across, Radial goes from the middle outwards, Around goes like a clock.
    Angle: Where it goes: 0 is to the right, 90 is down.`,
  'checkerboard-fx': `
    Count: How many squares there are from top to bottom.
    Colour A: The colour of one half of the squares.
    Colour B: The colour of the others.`,
  'stripes-fx': `
    Count: How many stripes there are in the height of the picture.
    Phase: Pushes the stripes along. 1 is one stripe further. Wire the Phase of an LFO here.
    Angle: Where they go: 0 is to the right, 90 is down.
    Soft: How soft their edges are. 0 is sharp.
    Colour A: The colour between the stripes.
    Colour B: The colour of the stripes.`,
  'plasma-fx': `
    Scale: How fine the pattern is. More is smaller.
    Colour A: The first colour.
    Colour B: The second colour.
    Colour C: The third colour.`,
  'water-fx': `
    Scale: How fine the waves are. More is smaller.
    Bright: How bright the light on the water is.
    Colour: The colour of the water.`,
  'blur-fx': 'Strength: How soft it is. 0 changes nothing.',
  'glow-fx': `
    Strength: How far the light shines.
    From: How bright a part must be to shine.
    Amount: How much light is added. 0 changes nothing.`,
  'colour-fx': `
    Brightness: Adds light. 0 changes nothing, below 0 is darker.
    Contrast: 1 changes nothing, 0 is grey, more is harder.
    Saturation: 1 changes nothing, 0 is black and white, more is colourful.
    Hue: Turns all colours round. 0 and 1 change nothing.
    Temperature: Above 0 is warmer, like evening light. Below 0 is colder.
    Vibrance: Adds colour where there is little. What is colourful already stays nearly as it is.`,
  'map-colour-fx': `
    Dark: What dark parts become.
    Bright: What bright parts become.
    Amount: How much is changed. 0 changes nothing.
    Palette: A picture with the new colours in a row: left for dark parts, right for bright ones. It takes the place of Dark and Bright.`,
  'threshold-fx': `
    Level: How bright a part must be to become white. All else becomes black.
    Soft: How soft the border between them is.`,
  'edge-fx': `
    Width: How thick the lines are.
    Amount: 1 shows only the lines, 0 only the picture.`,
  'pixelate-fx': 'Count: How many large pixels there are from top to bottom.',
  'kaleidoscope-fx': `
    Slices: How many slices are mirrored around the middle.
    Turn: Turns the slices. 1 is once round.
    Zoom: 2 is twice as large, 0.5 half as large.`,
  'displace-fx': `
    Map: Where this picture is bright, the pixels are pushed. Black leaves them.
    X: How far they are pushed to the right. 1000 units are the height of the picture.
    Y: How far they are pushed down. 1000 units are the height of the picture.`,
  'shift-rgb-fx': `
    Amount: How far red and blue go apart. 0 changes nothing.
    Angle: Where they go: 0 is to the right, 90 is down.`,
  'key-fx': `
    Colour: The colour that goes away.
    Range: How much a colour may differ from it and still go away.
    Soft: How soft the border of the cut is.
    By: Colour takes away one colour, Bright all bright parts, Dark all dark parts.`,
  'transform-fx': `
    X: Which place of the picture is in the middle, from left to right. 0 is its own middle.
    Y: Which place of the picture is in the middle, from top to bottom. 0 is its own middle.
    Zoom: 2 is twice as large, 0.5 half as large.
    Turn: Turns the picture.
    Outside: What is seen beside the picture: nothing, the picture again, or its mirror.`,
  'feedback-fx': `
    Stay: How much of the image before stays. 0 is no trail, 1 stays for ever.
    Zoom: How much the trail grows in each image. 1 stays as large, below 1 shrinks.
    Turn: How much the trail turns in each image.`,
  'blend-fx': `
    Fader: How much of Picture 2 is seen. 0 is none.
    Mode: How the two are mixed. Normal covers, Add makes brighter, Multiply makes darker.`,
  'dissolve-fx': `
    Fader: 0 shows Picture, 1 shows Picture 2.
    Scale: How many spots there are from top to bottom.
    Soft: How soft the borders of the spots are.`,
  'mask-fx': `
    Mask: Where it is bright, Picture is seen. Where it is black, one sees through.
    Invert: On: Picture is seen where Mask is black.`,
  'halo-fx': `
    Radius: From its middle to the ring.
    Thickness: How thick the ring is.
    Soft: How far the light goes. 0 is a hard edge.
    Colour: The colour of the light.`,
  'tunnel-fx': `
    Shape: The form of the tunnel.
    Count: How many squares there are around it. Always an even number.
    Twist: How much the tunnel turns like a screw. 0 is straight.
    Colour A: The colour of one half of the squares, and of what is far away.
    Colour B: The colour of the others.
    Picture: A picture for the walls. It takes the place of the squares.`,
  'levels-fx': `
    Black: What is as dark as this becomes black.
    White: What is as bright as this becomes white.
    Middle: 1 changes nothing. More makes the grey parts brighter, less makes them darker.
    Darkest: How bright black is at the end.
    Brightest: How bright white is at the end.`,
  'invert-fx': 'Amount: 1 is the negative, 0 changes nothing.',
  'posterize-fx': `
    Steps: How many steps are left from dark to bright.
    Kind: Each colour makes steps of red, green and blue. Brightness keeps the hue.`,
  'directional-blur-fx': `
    Length: How far it is smeared. 1000 units are the height of the picture, 0 changes nothing.
    Angle: Where it goes: 0 is to the right, 90 is down.`,
  'radial-blur-fx': `
    Strength: How soft it is. The middle stays sharp. 0 changes nothing.
    Kind: Zoom goes away from the middle, Turn goes around it.`,
  'sharpen-fx': `
    Strength: How much clearer it gets. 0 changes nothing.
    Radius: How large the parts are that get clearer.`,
  'emboss-fx': `
    Strength: How deep it is pressed.
    Width: How wide the edges are.
    Angle: Where the light goes: 0 is to the right, 45 to the right and down.
    Amount: 1 shows only the relief, 0 only the picture.`,
  'dilate-fx': 'Size: How far bright parts grow. Below 0 dark parts grow. 0 changes nothing.',
  'drop-shadow-fx': `
    Shadow At: Where the shadow falls: X to the right, Y down.
    Blur: How soft the shadow is. 0 is sharp.
    Opacity: How strong the shadow is. 0 is none.
    Colour: The colour of the shadow. A bright one is a light behind the picture.`,
  'hexagonize-fx': `
    Count: How many hexagons there are from top to bottom.
    Gap: How wide the space between them is. 0 is none.
    Colour: The colour of the space between them.`,
  'led-panel-fx': `
    Count: How many lamps there are from top to bottom.
    Size: How large a lamp is. At 1 they touch.
    Shape: Round lamps or square ones.
    Colour: The colour of the wall between the lamps.`,
  'halftone-fx': `
    Count: How many dots there are in the height of the picture.
    Kind: Colours prints with four inks. Two colours takes Dark and Bright.
    Angle: How the rows of dots are turned.
    Dark: The colour of the dots, when Kind is Two colours.
    Bright: The colour of the paper, when Kind is Two colours.`,
  'dither-fx': `
    Count: How many squares there are from top to bottom.
    Steps: How many steps there are from dark to bright. 2 is only on and off.
    Kind: Colours keeps the colours. Two colours takes Dark and Bright.
    Dark: What dark parts become, when Kind is Two colours.
    Bright: What bright parts become, when Kind is Two colours.`,
  'ascii-fx': `
    Count: How many lines of letters there are.
    Colours: On: each letter has the colour of the picture. Off: all have the colour of Ink.
    Ink: The colour of the letters, when Colours is off.
    Behind: The colour behind the letters.`,
  'crt-fx': `
    Lines: How many lines the television has.
    Strength: How dark it is between the lines. 0 is no lines.
    Dots: How much one sees the red, green and blue dots.
    Bend: How round the glass is. 0 is flat.`,
  'grain-fx': `
    Amount: How strong the grain is. 0 changes nothing.
    Size: How large a grain is.
    Coloured: 0 is grey grain, 1 is grain in all colours.`,
  'vignette-fx': `
    Amount: How strong it is. 0 changes nothing.
    From: Where it begins: 0 is the middle, 1 is the corner.
    Colour: The colour of the corners.`,
  'glitch-fx': `
    Strength: How much is broken. 0 changes nothing.
    Count: How many strips the picture can break into.`,
  'oil-paint-fx': 'Size: How large the strokes are. 0 changes nothing.',
  'tiles-fx': `
    Columns: How many stand beside each other.
    Rows: How many stand over each other.
    Shift: Pushes every second row to the side. 0.5 is like bricks.
    Mirror: On: every second one is mirrored, so that they fit together.
    Gap: How much space is between them. One sees through there.`,
  'mirror-fx': `
    Angle: Where the mirrored half is: 0 is to the right, 90 is down.
    Both Ways: On: the other direction is mirrored too, so that one quarter fills all.`,
  'twirl-fx': `
    Turn: How far the middle is turned. 1 is once round, below 0 is the other way.
    Radius: How far from the middle it goes.`,
  'ripple-fx': `
    Phase: Lets the rings run outwards. 1 is one ring further. Wire the Phase of an LFO here.
    Height: How much the picture is bent. 0 changes nothing.
    Length: From one ring to the next.`,
  'bulge-fx': `
    Amount: Above 0 it is larger, below 0 smaller. 0 changes nothing.
    Radius: How far from the middle it goes.`,
  'lens-fx': `
    Amount: Above 0 it is bent outwards like a ball, below 0 inwards. 0 changes nothing.
    Fill: On: the picture fills the whole area. Off: all of it is seen, and its bent border too.`,
  'polar-fx': `
    Kind: Bend makes a disc: the lower edge becomes its middle. Unroll does the opposite.
    Turn: Turns the disc. 1 is once round.
    Radius: How large the disc is, from its middle to its edge.`,
  'wipe-fx': `
    Fader: 0 shows Picture, 1 shows Picture 2.
    Kind: The form of the change.
    Angle: Where it goes: 0 is to the right, 90 is down. For Clock: where it begins.
    Soft: How soft the border between them is.
    Count: How many blinds there are, when Kind is Blinds.`,
  'frame-difference-fx': `
    From: How much a place must change to be seen.
    Memory: How long it remembers the picture before. A long one also finds who stands still for a while.
    Show: White on black, good for a Mask, or the parts of the picture that move.`,
  'reaction-diffusion-fx': `
    Kind: Which pattern grows.
    Scale: How fine the pattern is. A change begins it again.
    Speed: How fast it grows. 0 stops it.
    Colour A: The colour of the ground.
    Colour B: The colour of what grows.
    Picture: It grows only where this picture is bright. Nothing wired: everywhere.`,
  // The pins of the category Tracking. Each step writes only at its own mark, and takes the mark away.
  hands: `
    Where: Which wall: the name of an area of the room. Empty: the first wall for hands.
    Units: Picture: from the middle, 1000 high, for a Renderer. Millimetres: on the wall, from its middle.
    Most: More hands than this are left out. Those who came first stay.
    > Count: How many hands are on the wall. 0: none.
    > Points: Where each hand is, as Units says. Empty when there is none.
    > Ids: A number for each hand, for Key of a ForEach. It stays with the hand, and no other one gets it in this visit.
    > Comes: Fires when a hand comes, and carries the place. Not for those that are there at the start.
    > Goes: Fires when a hand goes, and carries its last place.
    > Duration: How long each hand has been there.
    > Running: On while something tells about the wall. Off: nobody knows where hands are.`,
  //
  //
  //
  person: `
    Where: Which floor or wall: the name of an area of the room. On a wall it is one hand. Empty: the first floor.
    Choose: Place: kept from coming to going, from 0. Number: as Ids of People. Nearest: whoever is closest to At.
    Place: 0 is the first place. Who comes takes the lowest free one and keeps it. A list, such as 0 and 1, gives several.
    > Here: On while this person is there. When off, the other outputs keep their last value.
    > At: Where they are, in the picture: from the middle, 1000 high. It stays when they have gone.
    > Transform: Their place, turned the way they walk. For Transform of a shape, a model or a Group.
    > Comes: Fires when they come, and carries the place. Not for who is there at the start.
    > Goes: Fires when they go, and carries the last place.
    > Direction: Where they walk to: 0 is up, 90 is to the right. 0 on a wall. Who stands still keeps the last one.
    > Speed: How fast they walk, in metres a second.
    > Duration: How long they have been there.
    > Number: Their number in this visit, as in Ids of People. 0: nobody has been there yet.
    > Distance: With Nearest: how far they are from At, in the units of the picture. Else 0.`,
  //
  //
  //
  'trigger-zone': `
    Where: Which floor or wall: the name of an area of the room. On a wall it counts hands. Empty: the first floor.
    Shape: The form of the zone.
    At: The middle of the zone. 0, 0 is the middle of the picture, 1000 high.
    Width: How wide the zone is. For a circle, all across.
    Height: How high the zone is.
    Stay For: After so long with somebody inside, Stays is on. 0: at once.
    Empty For: After so long with nobody inside, Long Empty is on. 0: at once.
    People Needed: So many must be inside, or it counts as empty.
    In After: How long they must be inside before it counts. 0: at once.
    Out After: A gap shorter than this does not end it. 0: it ends at once.
    Enabled: Off: nobody is asked, and all switches are off, also Empty.
    > Inside: On while enough are in the zone.
    > Count: How many are in the zone now, without waiting.
    > Comes: Fires when Inside goes on. Not for who is there at the start.
    > Goes: Fires when Inside goes off.
    > Stays: On when somebody has been inside for Stay For.
    > Long Empty: On when nobody has been inside for Empty For.
    > Empty: On while Inside is off.
    > Time: How long it has been occupied. 0 when empty.
    > Empty Time: How long it has been empty. 0 when occupied.`,
  //
  //
  //
  'tracking-picture': `
    Behind: A picture or a film behind the dots. It fills the height, in the middle. Nothing wired: one sees through.
    Radius: How large a dot is, from its middle to its edge: its size. The picture is 1000 high.
    Seconds: How long the tail is, as the time it shows. 0: no tail.
    Colour: The colour of all of them, when Colours is One for all.
    Opacity: 1 covers, 0 is not seen.
    Where: The name of a floor or wall of the room. Empty: the first floor. A wall for hands: a dot for each hand, no arrows.
    Colours: One for each: everybody has a colour of their own, which stays with them. One for all: the input Colour.
    Numbers: On: the number of each one stands above their dot.
    Arrow: On: a white arrow in each dot shows the way, only while somebody walks.
    Size: As the screen: as large as the screen it goes to. Own: Width and Height count.
    Width: How wide the picture is.
    Height: How high the picture is.
    > Picture: Everybody, their tails and what is Behind.`,
};

type Told = { in: Map<string, string>; out: Map<string, string> };
function read(text: string): Told {
  const t: Told = { in: new Map(), out: new Map() };
  for (const l of text.split('\n')) { const m = /^\s*(> )?([^:]+): (.+)$/.exec(l); if (m) t[m[1] ? 'out' : 'in'].set(m[2]!, m[3]!.trim()); }
  return t;
}
/** Of the pins that settings make: they stand in no list. */
export const SAYS_ITEM = 'Fires when this item is tapped.', SAYS_ICON = 'The sign on this button. None: its name.', SAYS_ICON_FILE = 'An SVG drawing of the project in place of the sign. It gets the colour of the button; only its shape counts.', SAYS_ICON_PATH = 'The text of an SVG path in place of the sign. Closed shapes are filled, open lines are drawn.', SAYS_CARD = 'The image on this card. Nothing: only its name.', SAYS_FILM = 'A film, an image or a live picture for the tracks.', SAYS_TRACK = 'The value of this track now.', SAYS_MOMENT = 'Fires at each mark on this track.', SAYS_ENTITY = 'What your code makes, for the 3D Scene of the Table or for a Renderer.';
/** Gives each pin its sentence. New pins, because one spec serves many nodes; the same node, because DRAW and WIDGETS have it too. */
export function tell(library: Record<string, LibraryPins>): void {
  const shared = Object.fromEntries(Object.entries(SHARED).map(([k, t]) => [k, read(t)]));
  for (const [use, l] of Object.entries(library)) {
    const mine = read(SAYS[use.slice(7, -2)] ?? ''), all = shared[l.category], says = (side: keyof Told) => (p: PinSpec): PinSpec => { const about = mine[side].get(p.name) ?? all?.[side].get(p.name); return about === undefined ? p : { ...p, about }; };
    l.in = l.in.map(says('in')); l.out = l.out.map(says('out')); if (l.set) l.set = l.set.map(says('in'));
  }
}
/** For the test: lines that no pin has. */
export const unheard = (library: Record<string, LibraryPins>): string[] => Object.entries(SAYS).flatMap(([k, t]) => { const l = library[`artlux/${k}@1`], m = read(t); return l ? [...[...m.in.keys()].filter(n => ![...l.in, ...l.set ?? []].some(p => p.name === n)).map(n => `${k}: ${n}`), ...[...m.out.keys()].filter(n => !l.out.some(p => p.name === n)).map(n => `${k}: > ${n}`)] : [k]; });
