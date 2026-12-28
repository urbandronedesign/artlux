# ArtLux Interactive: lights, from a plain lamp to a moving head

A lamp with DMX has channels, and each channel is one number: how bright, how red, how far it is turned. You do not count
them here. You say which lamp it is, and the node on the canvas gets the inputs that this lamp has.

**See it run first.** Click a node *DMXLight* and press F1. There a row of six lamps and a moving head play, and you need no
lamp for it.

## A lamp in one minute

1. Open **Outputs** and press **+ Light**. A window with the light opens, and a node *DMXLight* stands on the canvas.
2. Beside **Lamp**, press the name. Write the maker or the name of your lamp, and choose it.
3. **Mode**: choose the one that is set on the lamp itself. Its number of channels stands beside it.
4. **Sent by**: how the lamp is reached. See below.
5. **Channel**: set the same number on the lamp.
6. Press **Send to the room**, then **Test the light**.

On the canvas, pull **Dimmer** or wire something into **Colour**. The window in *Outputs* shows the light, also when no
lamp is there.

## How the lamp is reached

| Sent by | What you need | What you write |
| --- | --- | --- |
| **Art-Net** | A box between the network and DMX | The address of the box, four numbers. |
| **sACN** | The same. Many boxes can do both. | The address of the box, four numbers. |
| **USB box** | A box of the kind ENTTEC DMX USB Pro | A name for the box, and its **Port** on this PC. **Find** lists the ports. |

- The simple boxes called *Open DMX* do not work, although **Find** may show a port for them.
- The name of a USB box is in the project, its port is not: on another PC you choose the port once more.
- A box with several DMX outputs has several universes. Yours stands under **More ▸ Universe**.
- A new light takes the first free channel. When two use the same channels, it is said in red. Then press **Use the free
  channel**.

## The inputs

The plain ones come first, and only those that your lamp has. The others stand under **More** of the node.

| Input | What it does |
| --- | --- |
| **Dimmer** | How bright, 0 to 1. |
| **Colour** | The colour. White, as long as you do not use it. The lamp makes it with what it has: red, green and blue, white, a colour wheel. |
| **Pan**, **Tilt** | Turn the head, in degrees. In the middle of the two numbers it looks straight ahead. |
| **Zoom**, **Gobo**, **Shutter** … | What else this lamp can do. A wheel is a list of its places. |

- **One is enough.** Use only *Colour*, and the lamp is at full brightness. Use only *Dimmer*, and it is white.
- The shutter opens by itself when the lamp should give light.
- A head that you do not turn looks straight ahead. ArtLux Show is different: there many heads wait at one end of their way.
- What else you do not use stays as the maker of the lamp says.

## Several equal lamps

Write how many under **How many**. It stays one node.

- One value goes to all of them.
- A **list** gives each lamp its own value: the first to the first lamp, the second to the second. A short list begins
  again. *LinearSpread* and an *LFO* make a wave that way.
- The channels to set on the lamps stand below: *Set on the lamps: 1, 15, 29*.

Different lamps are different lights: press **+ Light** once for each kind.

## Which lamp is it?

**Test the light** lights one lamp of the row and makes the others dark. Go on with **‹** and **›**, and try the colours. A
head does not move while you test. **Stop** gives the lamps back to your piece.

## A lamp that is not in the list

**Your own lamps from ArtLux Show** are in the list too, when ArtLux Show or ArtLux Dev is on this PC. They stand first and
say *yours*, or *yours, not checked* when nobody has compared them with the real lamp. Then a line under **Lamp** tells you to
test it first. A lamp of yours takes the place of the
one in the library with the same maker and name. Interactive only reads them: you add and change them in ArtLux Show.

**A GDTF file** describes a lamp, and many makers give one on their site.

1. Beside **Lamp**, press the name, then **Import GDTF…**. You can also drop the file on the list.
2. The lamp is taken at once. Look at its **Mode**.

The app reads all parts of a channel, such as *closed*, *open* and *strobe*. So the shutter opens by itself here too. Parts
that count only while another channel has a certain value may be missing.

It stays in your list for the next project. Import the file again to replace it. The 3D model and the pictures of the
gobos in the file are not used. A mode with more than 512 channels is left out.

**Neither of them?**

- Many small lamps are the same inside. Take a *Generic* one with the same channels, such as *Generic Dimmer + RGB*.
- Or choose **Not in the list: by channels**, and write how many. Each channel is an input from 0 to 1. Under **More** you
  give the channels names, one on each line. The app cannot know what such a channel does, so there is no test for it.

## The picture without a lamp

- A lamp is a disc of its light.
- A moving head is seen from above. The large circle is as far as it can point to the side, and the disc is where its
  light falls.

It shows colour, brightness and direction. It does not show gobos, the width of the beam or the strobe.

## Dark, always

- Nothing is sent before you press **Send to the room**.
- **Blackout** takes the light away. A head stays where it is.
- When you remove a light or close the app, its lamps go dark first. There too a head stays where it is.

**A moving head moves for real.** Before you press **Send to the room**, look that nobody stands close and nothing is in
its way.

## If it does not work

| You see | Do this |
| --- | --- |
| The lamp stays dark | Is **Send to the room** on, and **Blackout** off? Is the channel on the lamp the same, and the mode? |
| Another colour, or the head turns when you change the colour | The mode is another one. Compare the number of channels with the one on the lamp. |
| The wrong lamp answers | Press **Test the light** and go through the row. Then compare the channels. |
| A lamp from a GDTF file stays dark | Some files do not say in a readable way where the shutter is open. Write a number on **Shutter**: the manual of the lamp has it. |
| A USB box: *sending*, and the lamp stays dark | The app cannot see whether the box answers. Choose another **Port**, and look that it is no *Open DMX* box. |
| *nobody has said yet which one that is on this PC* | Choose the **Port** of the USB box. |
| **Find** shows no port | Plug the box in and wait for its driver. Close other programs that use the box. |
| A lamp from ArtLux Show is missing | Its file may be damaged. Open the lamp in ArtLux Show and save it again. |
| *This is no GDTF file.* | Unpack it first if it came inside another zip. The files of other programs, such as .qxf, cannot be read. |
| Nothing at all by Art-Net or sACN | Is the address right, and the PC in the same network? Try **Universe** 0 and 1: some boxes count from 1. |
| The red words *use the same channels* | Press **Use the free channel**, and set the new channel on the lamp. |

## Good to know

- What the app knows of your lamp is copied into the project. It opens on another PC without the library.
- The assistant and the chat can use a light that is there. They cannot add one or import a file, and never
  change an address.
- No light goes over the end of a universe: the lamp that has no place begins in the next one, on channel 1.
- The library comes from the [Open Fixture Library](https://open-fixture-library.org/).
- Lights were tested with made-up receivers, not with real lamps yet.
