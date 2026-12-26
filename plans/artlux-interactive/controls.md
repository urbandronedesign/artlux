# Controls: pucks are one of them

> **2026-12-25, owner's decision.** People act on a piece in many ways. A puck is one kind of control, not the centre of the app.

- The context that was called *Puck UI* is now **Controls**. It lists the controls of the piece by kind.
- The shelf *Table* of the node browser is now **Controls** (Pucks, Touch, Anyone). The shelf *Puck UI* is now **Interface**: buttons, dials, labels.
- *Puck UI* stays the name of one thing only: what is drawn around a puck. Saved projects do not change.

| Kind | Gives the patch | Has a face to design | State |
|---|---|---|---|
| **Pucks** | place, angle, turns, placed, lifted | the UI around it | built |
| **Touch** | fingers with their states, gestures, taps on drawings and on parts of a model | no | built, on the table and on every screen |
| Panel | what is pressed on it | an interface that stands on the table without a puck | next |
| Sensors, buttons, OSC, MIDI, phone | values and events | no | later |

**The rule for each kind, so that the logic never needs to know which one it was:** values come out as pins, moments as events, and both may write a channel. A block that listens to a channel works with a puck today and a sensor tomorrow.

## Touch (2026-12-26)

**The way of a finger.** Glass → the window of the output (`ix-browser/src/page/glass.ts`, or `engine/artlux-engine/src/touch.rs`) → main (`src/interactive/main/touch.ts`), back through Mapping (`ix-map/src/touch.ts`) to a place in the picture → the app window, as `screens` in the input of a frame → *Touches*, *TouchGesture*, *TouchOrbit*; and by way of the layers of the room (`ix-room/src/touch.ts`) to the drawing that lies there. The table window goes its own older way through `ix-table`, because only there are pucks.

- One message for each 8 ms, and only what has changed. A finger that comes or goes is told at once.
- The numbers of fingers of screens begin at 1,000,000,000 and are never used again, so they never meet those of the table.
- A finger keeps the slice and the drawing on which it began, up to one picture beside it. It is taken back (`cancel`: no tap) when the window closes, the output or the mapping changes, the project changes, or the page dies.
- Nobody hears fingers on an output that is dark, faded under a half, or blinking to be found. A layer under half opacity lets them through. So do films and images.
- **The numbers** for tap, swipe, long press are in `ix-contracts/src/touch.ts` (`HAND`), in mm. A screen counts 2.5 units for 1 mm: it does not know how large it is, and an average hand on a 1 m picture fits.
- **The native engine** owns its window, so the fingers arrive there. winit already asks Windows for raw touch: no long-press menu, no zoom. The engine only says them, when the app asks with `ARTLUX_ENGINE_TOUCH=1`; the picture is not touched. winit tells a finger that Windows takes back mostly as lifted, so there it can count as a tap. A window of the engine cannot be hidden, so it was tested only in parts.
- **Edge swipes** of Windows belong to the system: a page cannot stop them. In fullscreen the first swipe only shows a handle. For an exhibition, switch them off in Windows.
- **The *3D Scene* of the table keeps its own view**, straight from above and in mm: pucks and fingers are in mm, and a free camera would break the way from one to the other. A 3D picture with its own camera goes to *Background*, from a *Renderer*.
