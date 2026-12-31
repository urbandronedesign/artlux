# KeyIn: buttons, readers, gamepads and MIDI

> **Status:** plan of 2026-12-31, being built. From [node-libraries.md](node-libraries.md), wave 2, row 2.5.
> **First to prove:** a box with big buttons and a barcode reader. Both act as a keyboard.

## In short

One node, *KeyIn* (`artlux/key-in@1`), in **Input > Devices**. The app is told what was pressed and hands it to each picture as facts, as with
devices ([talk.ts](../../packages/ix-contracts/src/talk.ts)) and people. The node never touches the hardware, so a visit can be played again,
and the assistant can press keys without a keyboard. No new dependency.

## 1. The node

| | Name | What |
|---|---|---|
| set | Source | *Keyboard*, *Reader*, *Gamepad*, *MIDI* |
| set | Key | which one. One presses it to choose it. Not for *Reader* |
| in | Enabled | off: hears nothing, and nothing is down |
| out | Down | on while it is held |
| out | Pressed, Released | events |
| out | Value | 0 to 1: a stick, a trigger, a knob, how hard a note was struck. For a key 0 or 1. A stick goes from -1 to 1 |
| out | Text, Read | only for *Reader*, in place of the others: the last code, and an event for each one |

- **Names of keys.** `Space`, `Enter`, `ArrowLeft`, `KeyA`, `Digit1` are places on the keyboard, as the browser calls them. A key that is
  learned is kept this way, so a button box works on every PC. One single character, such as `a`, means that character: that is what a
  person or the assistant writes. On a French keyboard the two differ.
- **Gamepad:** `Button 1`, `Stick 1 X`. **MIDI:** `Note 60`, `Control 7`; every channel. The first pad or MIDI device that has it counts.
- **Reader:** letters that come faster than 50 ms after one another and end with Enter are one code, of at most 200 letters. What a person types slowly is none.

## 2. Rules

1. **Typing never plays.** Keys count in the window of the table, on the outputs and in a show. In the editor they count only while *Try keys* is
   on, and never from a field. It goes off with Escape.
2. **The app keeps its own keys.** Escape, and everything with Ctrl, Alt or the Windows key, never reaches a piece.
3. **Nothing sticks.** When the window loses the keyboard, a device is unplugged or the visit ends, all goes up, with *Released*.
4. **No repeat.** A key that is held gives one *Pressed*.
5. **A short tap between two pictures is not lost:** *Pressed* and *Released* both fire.
6. **No event at the start.** A key that is down already when a block begins gives *Down*, not *Pressed*.
7. **Only what is asked for.** The app passes on the keys that a node of the project names, and codes only when there is a *Reader*. Nothing is
   written into a log. The last code is the value of its node, so it is in the copy of the visit that is kept for a crash, and in a visit that somebody records.
   A normal end removes the copy. We do not listen to keys while another program is in front: that would be spying. The node says so instead:
   "Another program has the keyboard".
8. **A press is somebody.** It counts for *Idle* and for the presence of a show. A stick must move by more than 0.15.
   Holding does not count: a button that is stuck in its box must not hold up a show for ever.
9. **MIDI** needs a permission of the browser: only for our own page, only when the project has such a node, never with system messages. Electron asks
   for both kinds by one name (`midiSysex`), so the door cannot tell them apart: the preload of our page refuses system messages.

## 3. Steps

Each one with its tests, committed alone.

| | What | Proof |
|---|---|---|
| K1, **built** | the contract, the node, the facts of a picture, *Idle* and presence; Keyboard and Reader | pure tests of rules 3 to 6 and 8 |
| K2, **built** | the app hears the keyboard: table, outputs, show, *Try keys*; choosing a key by pressing it. The node appears, with its help, its page and its skills, and offers *Keyboard* and *Reader* only | a walk through the hidden app; typing in a field presses nothing; help walk, `verify:docs` |
| K3, **built** | Gamepad, and *Source* offers it: a rest zone of 0.2 for a stick; not behind another program | made-up pads in the tests |
| K4, **built** | MIDI, with its permission, and *Source* offers it; goes on behind another program | made-up devices in the tests |
| K5, **built** | the assistant's `simulate` can press keys and read codes | its own tests |

K3 to K5 can be built at the same time after K2. The app has no way to hide an unfinished node, and a node comes with its help and its page: so both
come with K2, and not at the end.

## 4. Taken as defaults, to be looked at

- One node with a *Source*, not four nodes.
- Input only: no lights on a MIDI device.
- Two readers on one PC are not told apart: Windows sees one keyboard.

## Open

- **Outputs that the engine draws (Windows):** after a click or a touch on one, Windows gives it the keyboard, and it hears no keys. For a touch wall
  with a button box the app has to take the keyboard back. To be tried on a real screen.

## 5. Only a real thing can prove

A real button box, a real barcode reader (some end with Tab: to be seen), a gamepad, a MIDI knob, a French and an English keyboard, and who has the
keyboard after a touch on the table.
