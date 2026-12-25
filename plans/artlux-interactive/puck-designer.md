# Drawing the UI of a puck, and trying it without a table

> **Status:** 2026-12-24, asked by the owner: *"we need a simulator for the pucks and a ui puck designer context"*. Being coded. How a panel behaves: [puck-ui.md](puck-ui.md). This page says what is drawn, where it is kept, and what the simulated table can do.

## 1. One drawing, three places

The UI around a puck is drawn by **one package, `ix-puck`**. The designer, the simulated table and the real table all use it. What the author sees in the designer is what the visitor gets, in millimetres.

It is made from the project and the values of one image, and remembers nothing.

## 2. The nodes stay the truth

A button is a node, as before. **The designer is a second view of the same patch**, not a second format: put a button in the designer and its node is in the patch; delete the node and the button is gone. Undo is the same undo.

New on the nodes of a puck UI, all with a value at the start, so an old project opens unchanged:

| Node | New |
|---|---|
| *Button* | settings *Place* (mm from the middle of the puck), *Size* (mm), *Shape*, *Colour*; inputs *Lit* and *Show* (switches, wirable) |
| *Dial* | settings *Place*, *Size*, *Look* (ring round the puck, slider), *Min*, *Max*; input *Show* |
| *Label* (new) | a text: the name of the node, or what is wired to *Text*; *Place*, *Size*, *Colour*, *Show* |
| *Picture* (new) | an image of the project; *Place*, *Size*, *Show* |
| *PuckPage* | settings *Faces* (nearest side, as placed, turns with the puck), *Colour* |

**No place set = automatic**: the elements of a page share a ring around the puck and never touch each other. So a first page needs no design at all.

What is moved while the piece runs moves at once: these settings never start a node again.

## 3. The context *Puck UI*

**The model is the Widget Blueprint editor of Unreal Engine** *(owner, 2026-12-24: "my inspiration for ui design is unreal engine widget blueprint")*. We take its arrangement and its habits, not its hundreds of fields: this must stay simple and visual.

```
 Pages:  [Menu] [Light] [Quiz] [+]                      [ Designer | Graph ]   [ ▶ Try ]
┌───────────────┬──────────────────────────────────────────┬────────────────────┐
│ PALETTE       │                                          │ DETAILS            │
│ search        │                                          │ name of the widget │
│ drawings,     │            the puck, life-size,          │ Slot  ring · angle │
│ by family     │            with its page around it       │ Look               │
├───────────────┤                                          │ Values   ⛓ bind    │
│ HIERARCHY     │                                          │ Events             │
│ Menu          │                                          │   Pressed    [ + ] │
│  ├ Ring       │                                          │                    │
│  │  ├ Start   │   zoom · size of the page in mm · grid   │                    │
└───────────────┴──────────────────────────────────────────┴────────────────────┘
```

| In Unreal | Here |
|---|---|
| *Designer / Graph* | the same switch, top right. *Graph* is the patch of this puck UI: the same nodes. What is selected in one is selected in the other. Both side by side: the split view |
| *Palette* | the shelf (§5): moving drawings, search, *My widgets* |
| *Hierarchy* | the tree of the page: rename, order, hide (eye), lock, drag one into a container |
| *Details* | our inspector, in the order: Slot, Look, Values, Events |
| the green **+** beside an event | **+** beside *Pressed*: goes to *Graph*, on this node, with a wire already in the hand |
| *Bind* on a property | a small link beside a value: a channel, or "make it a pin of the node" and wire it. Text, *Show*, *Lit*, colour, value |
| panels and slots: *Canvas, Horizontal Box, Overlay* | containers that suit a round object: **Ring** (shares the places on a circle), **Arc** (a part of it), **Row**, **Stack**, **Free**. A container is a node; what is inside it keeps its order |
| anchors | *Slot* is an angle and a distance from the puck, or free x and y. So a page can turn or move away from an edge without breaking |
| *Widget Switcher* | our pages |
| *User Widget* used in another one | *Keep as widget* (§5) |
| screen size preview | the table: in the middle, at an edge, in a corner, beside the other puck; seen from each side |
| animations | later, as a *Timeline* of the page. Now: ready-made *appear* and *press* of the style. The puck itself never drives a timeline |

**What we do not take:** long lists of fields (only what is changed is shown, the rest under *More*), delegates, casts, variables to declare. A student who never saw Unreal must manage without help.

What one can do in the middle: add an element from a small row of pictures (Button, Dial, Slider, Label, Picture); drag it; pull its corner for the size; it catches the ring, the angle of 15° and its neighbours (Alt: free); several at once; arrow keys = 1 mm, Shift = 5 mm; copy, paste, delete, undo; double-click = the text; *Show in the patch*.

It warns, in place, about a button under 18 mm, one in the band of the fingers, two that touch.

**Edit / Try**, a switch. In *Try*, the running piece is used: a tap is a real tap, and the arrow it causes can be followed on the canvas.

## 4. The simulated table

A place of the rail, *Table*; it can also be docked in the canvas, or stand in a window of its own on the second monitor.

| With the mouse | It does |
|---|---|
| drag a puck | moves it |
| the handle of the puck, or the wheel over it | turns it |
| double-click | puts it down, lifts it |
| click a button, turn a dial | as a visitor's finger |
| click the glass | a finger. Shift + click leaves it there, up to four |
| *Lose feet* | the table does not see the puck for a moment; it must not count as lifted |
| *Record*, *Replay* | keeps a visit and plays it again, at 1× or faster, also after a change of the piece |

- **It goes through the real recognition**: the simulated puck has three feet, and `ix-table` finds it from these points, as on the real table.
- **Pages are the drawn ones** of §1. The sides where visitors stand are shown.
- On a touch screen, fingers work too.
- With the real table connected, the same view shows what it really sees. Later.

## 5. The shelf: ready-made widgets

Asked by the owner, 2026-12-24: *"in the ui designer we will need a library of widgets radial circular etc in order to quickly prototype"*. Being coded.

**The aim: a page that works in one minute, without a word of explanation.** The shelf shows small moving drawings, not a list of names. Drag one onto the puck: it stands on the ring, with example texts, and works at once in *Try*.

A widget is **one node** (or, for a starter, a few). So it is in the patch, can be wired, and has the same undo. Round things use the puck: they stand around it, and many of them turn with it.

| Family | Widgets | What comes out |
|---|---|---|
| **Choose** | *RadialMenu*: 2 to 8 slices around the puck, a whole ring or a part of it · *Carousel*: turn the puck, the next card comes · *ButtonRing*: round buttons on a ring, with icons | one event for each item, named as the item; the chosen one stays lit if a channel is given |
| **Set** | *Dial* (ring, slider) · *ArcSlider*: a finger on an arc · *StepRing*: notches, one for each value · *Toggle* · *XYPad* | writes its channel |
| **Show** | *Gauge*: a value as an arc · *Countdown*: a ring that empties · *Badges*: 3 of 4 done · *Card*: title, text, picture · *ArcLabel*: a text along the ring | nothing |
| **Starters** (whole pages) | Menu · Quiz with 4 answers · Hour of the day · Timer · Story with cards · Picture gallery | the nodes of the page, already wired to each other |

- **Items are written once**, in the inspector, one for each line: *Start, Films, Quiz*. Each gets its output pin. Changing the order or a name keeps the wires.
- **Swap.** A widget can become another of its family with one click (*RadialMenu* ↔ *ButtonRing* ↔ *Carousel*, *Dial* ↔ *ArcSlider* ↔ *StepRing*). Items, channel and wires stay. So one tries five ideas in a minute.
- **A style for the whole puck UI**, chosen from four drawings: *Line, Solid, Glass, Soft*. One colour, one type. Each widget can still have its own colour.
- **My widgets.** Choose some elements, *Keep as widget*: they are on the shelf of this PC, for every project. Sharing them with the team comes with the sharing of blocks.
- **The pucks only trigger events and states** and set values. No widget starts a timeline by itself: *Countdown* shows a time that comes from the logic.
- Everything keeps the rules of the glass: nothing for a finger under 18 mm, nothing in the band of the hand, readable from 50 to 80 cm, never off the edge of the table.

## 6. Not in this step

The 3D scene under the pages, the content table (one row for each puck), web elements.
