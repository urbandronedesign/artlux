# ArtLux Interactive: devices — boards, sensors and other programs

A small board with a sensor can move your piece, and the piece can switch a lamp or a motor on that board. A program for
sound, light or video can do the same. There are two ways to speak with them:

| Way | Good for | What goes over the wire | Nodes |
|---|---|---|---|
| **WebSocket** | a small board with Wi-Fi: ESP32, ESP8266 | small JSON: `{"distance": 12.3}` | **WebSocketReceiver**, **WebSocketSender** |
| **OSC** | other programs: TouchDesigner, Max, QLab, a light console, an app on a phone | an address and a value: `/fader/1` `0.5` | **OSCReceiver**, **OSCSender** |

You can try all of it without a board: open the help of one of these nodes. There a wave plays the sensor.

A box with big buttons or a barcode reader needs no network: see [buttons and barcode readers](#buttons-and-barcode-readers).

## A sensor in ten minutes

You need an ESP32 or an ESP8266, and a Wi-Fi that this PC is in too. That Wi-Fi must let its devices speak with each other:
in many schools and hotels it does not. These boards know only Wi-Fi of 2.4 GHz with one password for all. A small router
of your own is the surest way.

**In the app**

1. Open **Outputs**, press **Devices**, then **+ WebSocket**. The new device is called *Board*, and it connects to us on
   port 8090.
2. Tick **Open to the network**, read the question, and press **Open**. Windows may ask too: allow it.
   Before that, only programs on this PC can reach the port.
3. **It connects to** shows the address for the board, such as `ws://192.0.2.10:8090`. You need the numbers in the middle.
4. On the canvas add a **WebSocketReceiver**. Choose *Board* as its **Device**, and write `distance` as its **Name**.
5. Wire its **Value** into anything that takes a number.

**On the board**

1. In the Arduino IDE open the **Boards Manager** and install **esp32** by Espressif, or **esp8266** by ESP8266 Community.
   Plug the board in, and choose it and its port at the top of the window.
2. Make a new sketch, and put the whole text of
   [esp32_websocket](../examples/interactive-devices/esp32_websocket/esp32_websocket.ino) into it.
3. In the Library Manager install **WebSockets** by Markus Sattler (licence LGPL-2.1) and **ArduinoJson** by Benoit Blanchon
   (licence MIT).
4. Write the name and the password of your Wi-Fi, and the address from the app: only its numbers and dots.
5. Upload it. Open the **Serial Monitor** at 115200: there the board says what it does.
   In **Devices** the word changes to *there*, and **Heard** shows each message.

This is the heart of the sketch:

```cpp
void loop() {
  webSocket.loop();                 // as often as possible: no delay() in loop()

  if (millis() - lastLook < EVERY) return;
  lastLook = millis();

  float distance = analogRead(SENSOR_PIN) / SENSOR_MOST * 100.0;   // your sensor here

  if (webSocket.isConnected() && fabs(distance - lastSent) >= 0.5) {
    JsonDocument message;
    message["distance"] = distance;
    String text;
    serializeJson(message, text);
    webSocket.sendTXT(text);        // {"distance": 12.3}
    lastSent = distance;
  }
}
```

The other direction is in it too: a **WebSocketSender** with the **Name** `led` switches the small lamp of the board. Switch on
**Send to the room** for that.

## What a board can say

One message can have several names: `{"distance": 12.3, "button": true}`. Each receiver listens to one name, so two values are
two receivers with the same **Device**.

| Setting **Kind** | It takes | It gives |
|---|---|---|
| Number | `12.3`, `"12.3"`, `true` | a number |
| Switch | `true`, `1`, `"on"` | on or off |
| Text | anything | words |
| List | `[1, 2, 3]` | a list |
| Event | a message with this name, but not `false` and not `0` | only **Received** |

- A message that is only a value, such as `12.3`, has the name `value`.
- **Value** keeps the last one until the next one comes, also when the board is gone. **Connected** says if it is there.
- **Received** fires for each message, also when the value is the same.

A board loses its connection now and then. It comes back by itself, and then it gets the last value of each sender again.

## When the board waits for us

Some boards open a server of their own. Then choose **We connect to it** in the device, and write its address, such as
`ws://sensor.local:81`. Tick **Connect to it**. The app tries again by itself when the board is gone.

## OSC

Press **Devices**, then **+ OSC**. Each half may stay empty:

- **Hear on port**: the other program sends to this port of our PC. The first one is 9000.
- **Send to**: the address of the other PC or board, and its port. Only IPv4, such as 192.0.2.20, or a name.
  For another PC or board tick **Send to it** and press **Allow**: before that nothing is sent there.

In **OSCReceiver** and **OSCSender** write the same **Address** as in the other program, letter by letter. `*` and `?` stand for
themselves.

A number is sent as a float, a switch as 1 or 0, and a list as one message with several values. OSC does not say if somebody
is there: the word *there* means that something was heard.

For a board with OSC there is [esp32_osc](../examples/interactive-devices/esp32_osc/esp32_osc.ino). It needs no library.

## Send

A sender sends each new value by itself, at most as often as **Most Per Second** says; the last value always arrives. With a
wire on **Send** it sends only when that event comes, such as for a cue.

**Nothing goes out before you switch on Send to the room**, as with the lamps. What comes in is heard before that too.

To try a line without the piece, open the device and use **Try**: a name, a value, **Send**.

## Buttons and barcode readers

Many boxes with big buttons, and most barcode and card readers, are a **keyboard** to the PC. Plug one in, and the node
**KeyIn** hears it. A normal keyboard works too, and so do a gamepad and a MIDI device.

**A button**

1. Put a **KeyIn** on the canvas, from **Input > Devices**.
2. In its details press **Choose**, then press the button. Escape leaves the key as it was. You can also write the name,
   such as `Space`, `Enter` or `KeyA`. A single character, such as `a`, means that character.
3. Use **Pressed** to start something, or **Down** for as long as it is held.

A key chosen by pressing it is a place on the keyboard: `KeyQ` is the same button on a French and on an English PC.

**A barcode or card reader**

Set **Source** to **Reader**. **Read** fires for each code and carries it, and **Text** keeps the last one. A code is what comes
very fast and ends with Enter: what a person types is none. A reader types its letters, so a KeyIn with **Source** on
**Keyboard** hears them too.

The chat and an assistant need no keyboard to try it: **simulate** presses a key and reads a code.

**When keys count**

- On the table, on a screen in a window of its own, and in a show: always.
- While you build the piece: only after you press **Try keys**. Typing in a field never counts, and Escape ends it. The help
  of the node has a **Try keys** of its own.
- Escape, and what is pressed with Ctrl, Alt or the Windows key, never reaches the piece. AltGr characters do.
- While another program is in front, nothing is heard, and the node says **Another program has the keyboard**. All buttons
  count as let go.

**A gamepad**

Set **Source** to **Gamepad**, press **Choose**, and press a button or push a stick. The names are `Button 1` and up, and
`Stick 1 X`, `Stick 1 Y`, `Stick 2 X`, `Stick 2 Y`. A pad is usually seen only after one of its buttons was pressed. Until
then the node says **No gamepad yet: plug one in and press a button on it**.

- **Value** of a trigger goes from 0 to 1, of a stick from -1 to 1. **Down** of a stick is on when it is pushed more than half way.
- A stick has a rest zone: a fifth of the way from the middle says nothing, because a used stick does not come back to it. A
  trigger ignores its first twentieth.
- Of two pads, the first one counts.
- A gamepad is no typing: it counts while you build the piece too, without **Try keys**.
- While another program is in front, the node says **Another program is in front** and hears nothing.

**A MIDI device**

Set **Source** to **MIDI**, press **Choose**, and strike a pad or a key of the device, or turn a knob. The names are
`Note 60` for a note and `Control 7` for a knob or a fader, on every channel.

- **Value** is how hard a note was struck, or where a knob stands, from 0 to 1. A knob keeps its value while its device is
  there. After the app has started, its value is 0 until the knob is moved.
- **Down** of a knob is on in the upper half.
- MIDI is no typing: it counts while you build the piece too, and it **goes on while another program is in front**.
- A device can be plugged in later. When it is unplugged, its notes are let go. Without any, the node says **No MIDI device
  is connected**.
- Of two devices that send the same name, the first one counts.
- The app asks for the MIDI devices only when a node of the project is set to MIDI. It only listens: it sends nothing to a
  device and takes no system messages.

**On Windows, a screen that the engine draws takes no keys.** After a click or a touch on such a screen, click the window of
the app or of the table once.

Only the keys and codes that a KeyIn asks for reach the piece, and none goes into a log. The last code of a reader is the value
of its node, so it is kept with the visit like every other value, for after a crash.

## Who may speak with this PC

- The addresses are in the project, in the list **Devices**. Whether the network may reach a port, and whether this PC may
  connect or send by OSC to another one, is asked on each PC, for each project folder, and is not in the project. A project
  from somebody else opens nothing and sends no OSC to another PC by itself.
- In a show nobody is asked: what was not allowed before is not sent. So open each project once on the PC of the show.
- Another port or another address is asked again. So is a device that was removed and comes back, also with Undo, and another
  project that lies in the same folder.
- **There is no password and no encryption.** Everybody in the same network can send to an open port. Use a network of your
  own for the piece, not the Wi-Fi of the visitors.
- A web page in a browser is refused.
- Windows can ask once if the app may use the network. Choose *private networks*, and set your Wi-Fi to *Private network*.
- The assistant in the chat can use a device that is in the list. It cannot add one, change an address or open a port: it tells
  you what is missing.

## Limits

One message has at most 64 KB and 100 names, and one text 10,000 letters. Of one device up to 2,000 messages a second are
read: when more come, only the newest value of each name counts. It can use 1,000 names; the others are not heard. Up to 16 boards can connect to one port, and all of them
speak as one device. Two devices that connect to us need two ports.

## If it does not work

| What you see | What to do |
|---|---|
| *nobody yet*, and the board says that it tries again | Is **Open to the network** ticked? Are the numbers in the sketch those of **It connects to**? Are both in the same Wi-Fi? Does the firewall of the PC let the app in? |
| Only dots in the Serial Monitor | The board does not find the Wi-Fi: look at the name and the password. Is it a Wi-Fi of 2.4 GHz? |
| All is right, and still *nobody yet* | Windows calls a new Wi-Fi *public*, and then a permission for private networks does not count. In the settings of this Wi-Fi in Windows choose *Private network*. |
| It worked yesterday | The PC may have another address today. Look at **It connects to** again, or give the PC a fixed address in the router. |
| *there*, but the node gives nothing | Compare the **Name** of the node with **Heard** in the device, letter by letter. |
| The node has a mark, and says that the value is no number | Choose another **Kind**. |
| *port 8090 is taken by another program* | Close that program, or choose another port in the app and in the sketch. |
| The board gets nothing | Is **Send to the room** on? With OSC: is **Send to it** ticked? Try it with **Try**. |
| The board restarts again and again | Its power is often too weak: try another cable. |

## What is not tested yet

The sketches were not compiled and not tried on a real board. The app was tried with a made-up board, a program on the same
PC that sends and hears what the sketch does. The two parts of the OSC sketch that write and read a message were checked on a
PC. Nobody has tried it over a real Wi-Fi, with a second PC, or on a Mac or a Linux PC.

**KeyIn was tried with keys that a test sends to the app.** No real box of buttons and no real reader was tried yet. A reader
that ends its code with Tab, and not Enter, gives no code. No real gamepad and no real MIDI device was tried: only made-up ones.

See also: [every node](INTERACTIVE-NODES.md), [start here](INTERACTIVE-START.md).
