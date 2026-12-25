# Controls: pucks are one of them

> **2026-12-25, owner's decision.** People act on a piece in many ways. A puck is one kind of control, not the centre of the app.

- The context that was called *Puck UI* is now **Controls**. It lists the controls of the piece by kind.
- The shelf *Table* of the node browser is now **Controls** (Pucks, Touch, Anyone). The shelf *Puck UI* is now **Interface**: buttons, dials, labels.
- *Puck UI* stays the name of one thing only: what is drawn around a puck. Saved projects do not change.

| Kind | Gives the patch | Has a face to design | State |
|---|---|---|---|
| **Pucks** | place, angle, turns, placed, lifted | the UI around it | built |
| **Touch** | fingers, taps | no | built |
| Panel | what is pressed on it | an interface that stands on the table without a puck | next |
| Sensors, buttons, OSC, MIDI, phone | values and events | no | later |

**The rule for each kind, so that the logic never needs to know which one it was:** values come out as pins, moments as events, and both may write a channel. A block that listens to a channel works with a puck today and a sensor tomorrow.
