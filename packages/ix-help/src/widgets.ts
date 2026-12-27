// Help for what stands around a puck: one patch for each node of the shelf *Puck UI*, in its order. Each shows one idea, and its answer is seen on the page itself:
// what one presses, turns or pulls moves something else, so that one reads the wire between them. The puck is down when it opens.
import { FORMAT, NEW_FADE } from '@artlux/ix-contracts';
import type { Arrow, Channel, Graph, GraphNode, HelpPatch, Machine, Value, ValueKind } from '@artlux/ix-contracts';

type Nodes = Record<string, GraphNode>;
/** On the page, in a column of its own: the order from the top down is the order around the puck. */
const n = (word: string, x: number, y: number, name?: string, set?: GraphNode['set'], more?: Partial<GraphNode>): GraphNode => ({ use: `artlux/${word}@1`, at: [x, y], ...(name && { name }), ...(set && { set }), ...more });
const wires = (list: string): Graph['wires'] => list.split(';').map(l => { const pin = (p: string): [string, string] => { const s = p.trim(), i = s.indexOf('.'); return [s.slice(0, i), s.slice(i + 1)]; }, [a, b] = l.split('>'); return { from: pin(a!), to: pin(b!) }; });
const ch = (name: string, kind: ValueKind, start: Value, more: Partial<Channel> = {}): Channel => ({ name, kind, start, of: 'table', write: 'all', ...more });
/** Two states and the word that leads to each. */
const pair = (a: [word: string, name: string], b: [word: string, name: string]): Machine => ({ first: a[0], states: { [a[0]]: { name: a[1], at: [0, 0] }, [b[0]]: { name: b[1], at: [208, 0] } }, arrows: [{ id: 'there', from: a[0], to: b[0], when: { word: b[0] } }, { id: 'back', from: b[0], to: a[0], when: { word: a[0] } }] });
const auto = (x: number, y: number, name: string, machine: Machine): GraphNode => ({ use: 'automata', name, at: [x, y], machine });

/** Where the notes stand: over the patch, in a row, the first one first. What is explained stands below, from y 0 on. */
const NOTE = 300, NOTE_AT = 324, ABOVE = -112;
interface Idea { word: string; title: string; tryThis: string; notes: string[]; nodes: Nodes; wires: string; channels?: Record<string, Channel>; /** Not with `Page` on its PuckPage: it comes over a wire. */ paged?: true }
function patch({ word, title, tryThis, notes, nodes, wires: list, channels = {}, paged }: Idea): HelpPatch {
  const right = Math.max(...Object.values(nodes).map(x => x.at[0] + (x.machine ? 480 : 264)));
  return { use: `artlux/${word}@1`, title, tryThis, show: 'puck', project: {
    format: FORMAT, name: title, channels, blocks: {}, room: { format: FORMAT, outputs: { table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 } } },
    pucks: { ui: { format: FORMAT, id: 'ui', name: 'PuckUI', inputs: [], outputs: [{ name: 'Puck UI', kind: 'picture' }], graph: {
      nodes: { in: { use: 'in', at: [-216, 0] }, ...Object.fromEntries(notes.map((Text, i) => [`note${i + 1}`, { use: 'artlux/note@1', at: [i * NOTE_AT, ABOVE], set: { Text, Width: NOTE } } satisfies GraphNode])), ...nodes,
        page: n('puck-page', right, 0, undefined, undefined, paged ? {} : { in: { Page: { value: 'Page' } } }), out: { use: 'out', at: [right + 240, 0] } },
      wires: wires(`${list ? `${list}; ` : ''}page.Puck UI > out.Puck UI`) } } },
    root: { nodes: { puck: { use: 'puck:ui', at: [0, 0] }, table: n('table', 240, 0, undefined, { Output: 'table' }) }, wires: wires('puck.Puck UI > table.Puck UI') } } };
}
const PHOTOS = { 'Picture 1': 'assets/widgets-hill.png', 'Picture 2': 'assets/widgets-sea.png', 'Picture 3': 'assets/widgets-moon.png' };
const part = (name: string, start = 0): Channel => ch(name, 'number', start, { min: 0, max: 1 });
const round = { Look: 'Round' };

export const PUCK_HELP: HelpPatch[] = [
  // ── press ──
  patch({ word: 'button', title: 'Button: a press is an event', tryThis: 'Press Go. The gauge fills. Press again before it is full: it begins again.',
    notes: ['A Button knows nothing about the gauge. It only says: pressed, now.', 'The Animator hears it on Play and goes from 0 to 1 in two seconds.'],
    nodes: { go: n('button', 0, 0, 'Go'), run: n('animator', 240, 0, undefined, { Seconds: 2 }), full: n('gauge', 480, 0, 'Full', round) }, wires: 'go.Pressed > run.Play; run.Value > full.Value' }),
  patch({ word: 'radial-menu', title: 'RadialMenu: one of several', tryThis: 'Tap a slice. It stays lit, and the text above the ring says which one it is.',
    notes: ['Write the slices in Items, one on each line.', 'The Channel remembers which slice was tapped. Chosen reads it, as a text.'],
    nodes: { menu: n('radial-menu', 0, 0, 'Season', { Items: 'Spring\nSummer\nAutumn\nWinter', Channel: 'season' }), says: n('label', 264, 0, 'Says', { Size: 14, Plate: true }) }, wires: 'menu.Chosen > says.Text', channels: { season: ch('season', 'text', 'Spring') } }),
  patch({ word: 'button-ring', title: 'ButtonRing: topics to choose', tryThis: 'Tap Wind: it stays lit, and the text says it. Tap it again: none is chosen. Then tap Français: the words change.',
    notes: ['Tap on "Choose or let go" keeps the choice, also without a Channel. Chosen says which item it is.', 'Icon 2 is a sign. Icon Path 1 is a drawing as text. Icon File takes an SVG of the project.', 'Words are what one reads. Chosen and the events keep the names in Items. Possible is a list of names: the others get faint or go.'],
    nodes: { more: n('toggle', 0, 0, 'Français', { Channel: 'french', Place: { x: 0, y: 150 } }), words: n('choose', 264, 0, 'Words', { Kind: 'Text' }, { in: { 'Input 1': { value: 'Wind\nStars\nPeople' }, 'Input 2': { value: 'Vent\nÉtoiles\nHabitants' } } }),
      ring: n('button-ring', 528, 0, 'Topics', { Items: 'Wind\nStars\nPeople', 'Icon 2': 'Star', 'Icon Path 1': 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h7a3 3 0 1 1-3 3', 'Icon 3': 'Person', Tap: 'Choose or let go' }), says: n('label', 792, 0, 'Tap a topic', { Size: 14, Plate: true, Place: { x: 0, y: -150 } }) }, wires: 'more.On > words.Which; words.Output > ring.Words; ring.Chosen > says.Text', channels: { french: ch('french', 'switch', false) } }),
  patch({ word: 'toggle', title: 'Toggle: on or off', tryThis: 'Tap the switch: the lamp gets bright, slowly. Tap again: it goes out.',
    notes: ['A Toggle stays as it is until the next tap. Its Channel remembers it.', 'On is 1 and off is 0. The Damper makes the way from one to the other soft.'],
    nodes: { light: n('toggle', 0, 0, 'Light', { Channel: 'light' }), soft: n('damper', 240, 0, undefined, undefined, { in: { Time: { value: 1 } } }), lamp: n('gauge', 480, 0, 'Lamp', round) }, wires: 'light.On > soft.Input; soft.Output > lamp.Value', channels: { light: ch('light', 'switch', false) } }),
  patch({ word: 'carousel', title: 'Carousel: the puck turns the cards', tryThis: 'Turn the puck. The next card comes to the front, and the text below says its name.',
    notes: ['One card for each line of Items. Picture 1 is the image of the first card.', 'The card in front is written to the Channel. A finger on a card at the side brings it too.', 'Things takes up to 60 names from a list. Then Pictures has one line for each: name = file.'],
    nodes: { cards: n('carousel', 0, 0, 'Places', { Items: 'Hill\nSea\nMoon', Channel: 'place', ...PHOTOS }), says: n('arc-label', 264, 0, 'Says', { Side: 'Bottom', Size: 14 }) }, wires: 'cards.Chosen > says.Text', channels: { place: ch('place', 'text', 'Hill') } }),
  // ── set a value ──
  patch({ word: 'dial', title: 'Dial: a value around the puck', tryThis: 'Pull the knob around the puck with one finger. The gauge shows the same value.',
    notes: ['A Dial writes a Channel. Min and Max of the channel are the two ends of the ring.', 'Set Turned By to The puck, and turning the puck changes the value too. Lifted for longer than a second, it goes on from where it was.', 'Lowest, Highest and Unit let one read another number than the channel has, such as a year. Show Text off leaves only the number.'],
    nodes: { dial: n('dial', 0, 0, 'Water', { Channel: 'water' }), tank: n('gauge', 264, 0, 'Tank', round) }, wires: 'dial.Value > tank.Value', channels: { water: part('water', 0.3) } }),
  patch({ word: 'arc-slider', title: 'ArcSlider: a value on a part of the ring', tryThis: 'Pull the knob with one finger. The lamp goes from blue to orange.',
    notes: ['Middle says where the arc stands: 90 is at the right of the puck. Span is how long it is.', 'ValueToColour makes a colour of any value from 0 to 1. Here it is the Colour of the gauge.'],
    nodes: { warm: n('arc-slider', 0, 0, 'Warm', { Channel: 'warm', Middle: 90 }), mix: n('value-to-colour', 264, 0, undefined, { 'Colour 1': { r: 0.25, g: 0.55, b: 1 }, 'Colour 2': { r: 1, g: 0.55, b: 0.15 } }), lamp: n('gauge', 528, 0, 'Lamp', round, { in: { Value: { value: 1 } } }) }, wires: 'warm.Value > mix.Value; mix.Colour > lamp.Colour', channels: { warm: part('warm', 0.2) } }),
  patch({ word: 'step-ring', title: 'StepRing: notches', tryThis: 'Turn the puck. It goes from notch to notch, and each one lights one more dot.',
    notes: ['A StepRing gives whole numbers only: 1, 2, 3, 4 or 5. Between two notches nothing changes.', 'Badges light as many dots as the number that arrives on Done.'],
    nodes: { step: n('step-ring', 0, 0, 'Level', { Channel: 'level', Steps: 5 }), dots: n('badges', 264, 0, 'Dots', { Of: 5 }) }, wires: 'step.Value > dots.Done', channels: { level: ch('level', 'number', 1, { min: 1, max: 5 }) } }),
  patch({ word: 'time-ring', title: 'TimeRing: a time line around the puck', tryThis: 'Turn the puck. It holds at each mark, and the text says which one. Then tap the sign Play and let go.',
    notes: ['Marks has one line for each mark: its number, then its words. Magnet says how near the puck is caught.', 'Turning the puck stops the play at once. Plays can also start it when the puck is put down.', 'Value is the time as a number: wire it, or use its Channel, to let something grow.'],
    nodes: { time: n('time-ring', 0, 0, 'Months', { Channel: 'months', Seconds: 12 }, { in: { Marks: { value: '0 Empty\n6 Half\n12 Full' } } }), says: n('arc-label', 288, 0, 'Says', { Size: 14 }) }, wires: 'time.Mark > says.Text', channels: { months: ch('months', 'number', 0, { min: 0, max: 12 }) } }),
  patch({ word: 'xy-pad', title: 'XYPad: two values with one finger', tryThis: 'Pull the knob to the right, then up. One gauge follows each way.',
    notes: ['The Channel of an XYPad is a point: two numbers in one.', 'X is 0 at the left and 1 at the right. Y is 0 at the bottom and 1 at the top.'],
    nodes: { pad: n('xy-pad', 0, 0, 'Where', { Channel: 'where' }), x: n('gauge', 264, 0, 'X', round), y: n('gauge', 264, 96, 'Y', round) }, wires: 'pad.X > x.Value; pad.Y > y.Value', channels: { where: ch('where', 'point', { x: 0.3, y: 0.6 }) } }),
  // ── show ──
  patch({ word: 'label', title: 'Label: a text that can change', tryThis: 'Tap Next. The words above the puck change.',
    notes: ['What arrives on Text is shown. If nothing arrives, one reads the name of the node.', 'The Automata has two states. State is the name of the one it is in.'],
    nodes: { next: n('button', 0, 0, 'Next'), says: n('label', 744, 0, 'Says', { Size: 14, Plate: true }), logic: auto(240, 0, 'Words', { first: 'a', states: { a: { name: 'Good morning', at: [0, 0] }, b: { name: 'Good night', at: [208, 0] } }, arrows: [{ id: 'on', from: 'a', to: 'b', when: { word: 'next' } }, { id: 'back', from: 'b', to: 'a', when: { word: 'next' } }] }) }, wires: 'next.Pressed > logic.next; logic.State > says.Text' }),
  patch({ word: 'card', title: 'Card: something to read', tryThis: 'Tap the switch: the card speaks another language. Tap it again: it is as before.',
    notes: ['Title stands above, Text below it, and File is the picture. With no Title, the name of the node stands there.', 'Each Switch holds the words in two languages. On says which one goes on to the card.'],
    nodes: { more: n('toggle', 0, 0, 'Français', { Channel: 'french' }), title: n('choose', 264, 0, 'Titles', { Kind: 'Text' }, { in: { 'Input 1': { value: 'The hill' }, 'Input 2': { value: 'La colline' } } }), text: n('choose', 264, 264, 'Texts', { Kind: 'Text' }, { in: { 'Input 1': { value: 'One hour to walk up. From the top one sees the sea.' }, 'Input 2': { value: 'Une heure de marche. Du sommet, on voit la mer.' } } }), card: n('card', 528, 0, 'Hill', { File: PHOTOS['Picture 1'], Size: 80 }) }, wires: 'more.On > title.Which; more.On > text.Which; title.Output > card.Title; text.Output > card.Text', channels: { french: ch('french', 'switch', false) } }),
  patch({ word: 'picture', title: 'Picture: an image on the page', tryThis: 'Turn the puck a little to the right. The moon appears. Turn it back: it goes.',
    notes: ['Turns counts how far the puck was turned since it was put down: 0.1 is a tenth of a circle.', 'The Threshold says when that is above its Limit, and the picture listens on Show.'],
    nodes: { puck: n('puck', 0, 0), turned: n('threshold', 240, 0, undefined, undefined, { in: { Limit: { value: 0.1 } } }), moon: n('picture', 480, 0, 'Moon', { File: PHOTOS['Picture 3'], Size: 80 }) }, wires: 'puck.Turns > turned.Value; turned.Above > moon.Show' }),
  patch({ word: 'arc-label', title: 'ArcLabel: words around the puck', tryThis: 'Watch: every two seconds there is another word. Then click Says and set Side to Bottom.',
    notes: ['An ArcLabel bends its text around the puck. Side says if it stands above or below.', 'Here nobody has to press: the arrows of the Automata wait two seconds, then they go.'],
    nodes: { logic: auto(0, 0, 'Words', { first: 'a', states: { a: { name: 'Look closely', at: [0, 0] }, b: { name: 'Turn the puck', at: [208, 0] }, c: { name: 'Take your time', at: [104, 104] } }, arrows: [['a', 'b'], ['b', 'c'], ['c', 'a']].map(([from, to]): Arrow => ({ id: `${from}${to}`, from: from!, to: to!, when: { after: 2000 } })) }), says: n('arc-label', 480, 0, 'Says', { Size: 14 }) }, wires: 'logic.State > says.Text' }),
  patch({ word: 'gauge', title: 'Gauge: shows a value', tryThis: 'Watch both gauges move with the same wave. Then click Ring and set Look to Round.',
    notes: ['A Gauge only shows. No finger changes it, and it writes nothing.', 'Look is a ring around the puck, or a round one that stands beside it.'],
    nodes: { wave: n('lfo', 0, 0, undefined, undefined, { in: { Speed: { value: 0.25 } } }), ring: n('gauge', 264, 0, 'Ring'), one: n('gauge', 264, 96, 'Round', round) }, wires: 'wave.Wave > ring.Value; wave.Wave > one.Value' }),
  patch({ word: 'countdown', title: 'Countdown: the time that is left', tryThis: 'Press Start. The ring gets empty in ten seconds. Press again to begin again.',
    notes: ['A Countdown does not count by itself. Done tells it how much of the time is over: 0 is nothing, 1 is all.', 'The Animator counts. Its Seconds and those of the Countdown are the same: 10.'],
    nodes: { start: n('button', 0, 0, 'Start'), clock: n('animator', 240, 0, 'Clock', { Seconds: 10 }), left: n('countdown', 480, 0, 'Time left', { Seconds: 10 }) }, wires: 'start.Pressed > clock.Play; clock.Value > left.Done' }),
  patch({ word: 'badges', title: 'Badges: how many are done', tryThis: 'Press Found one, four times. Each press fills one more dot.',
    notes: ['Done takes a number. It can come from a channel: then no wire is needed.', 'In the Automata, the state Found adds 1 to that channel each time one enters it.'],
    nodes: { found: n('button', 0, 0, 'Found one'), dots: n('badges', 744, 0, 'Shells', { Of: 4 }, { in: { Done: { channel: 'shells' } } }), logic: auto(240, 0, 'Counting', { first: 'wait', states: { wait: { name: 'Wait', at: [0, 0] }, found: { name: 'Found', at: [208, 0], sets: [{ channel: 'shells', add: 1 }] } }, arrows: [{ id: 'one', from: 'wait', to: 'found', when: { word: 'found' } }, { id: 'back', from: 'found', to: 'wait', when: { after: 200 } }] }) }, wires: 'found.Pressed > logic.found', channels: { shells: ch('shells', 'number', 0, { min: 0, max: 4, write: 'logic' }) } }),
  // ── page ──
  patch({ word: 'puck-page', title: 'PuckPage: one puck, several pages', tryThis: 'Press More. The other page comes. Press Back to return.', paged: true,
    notes: ['On Page says on which page a thing stands. Without a name there, it stands on every page.', 'PuckPage shows the page whose name arrives on Page. Here that is the State of the Automata.'],
    nodes: { more: n('button', 0, 0, 'More', { 'On Page': 'First' }), read: n('card', 0, 96, 'Second page', { 'On Page': 'Second' }, { in: { Text: { value: 'You are here now.' } } }), back: n('button', 0, 216, 'Back', { 'On Page': 'Second' }),
      pages: auto(264, 0, 'Pages', { first: 'first', states: { first: { name: 'First', at: [0, 0] }, second: { name: 'Second', at: [208, 0] } }, arrows: [{ id: 'more', from: 'first', to: 'second', when: { word: 'more' }, fade: NEW_FADE }, { id: 'back', from: 'second', to: 'first', when: { word: 'back' }, fade: NEW_FADE }] }) }, wires: 'more.Pressed > pages.more; back.Pressed > pages.back; pages.State > page.Page' }),
  patch({ word: 'group', title: 'Group: things that belong together', tryThis: 'Tap the switch: all three go. Tap it again: they come back. Then click Letters and press Stack.',
    notes: ['A thing stands in a Group when its setting In names it. No wire is needed.', 'The Group gives each its place. The first one is the one that stands highest in this patch.'],
    nodes: { all: n('toggle', 0, 0, 'Show them', { Channel: 'all' }), row: n('group', 264, 0, 'Letters', { Layout: 'Arc', Span: 100 }), ...Object.fromEntries(['A', 'B', 'C'].map((name, i) => [name.toLowerCase(), n('button', 528, i * 80, name, { In: 'row', Shape: 'Round', Size: 26 })])) }, wires: 'all.On > row.Show', channels: { all: ch('all', 'switch', true) } }),
];
/** What a hand must touch when that is not the thing itself: a card shows what something else does. `puck`: the puck is turned, a little to the right. */
export const PUCK_HANDS: Record<string, string> = { 'artlux/label@1': 'next', 'artlux/card@1': 'more', 'artlux/picture@1': 'puck', 'artlux/countdown@1': 'start', 'artlux/badges@1': 'found', 'artlux/puck-page@1': 'more', 'artlux/group@1': 'all' };
