# Changelog

## ArtLux Interactive 0.40.0-rc.4 — pre-release, for testing

- **The sounds are not finished.** The computed sounds (*WindSound*, *WaterSound*, *EngineSound*, *TurbineSound*, *PdSound*) do
  not sound real enough yet, and will be worked on again. *PdSound* makes no sound in an installed app: the program that plays
  it is not in the installers yet. For a show, use recordings of your own.
- **The chat takes the IP address of a machine.** When the network does not carry the calls of LlmOnLan, press *Enter its
  address* and write where its models run, such as `192.168.1.20`. The app connects there by itself at the next start. **Not
  tried yet with a real machine.** See
  [write the IP address](docs/INTERACTIVE-CHAT.md#write-the-ip-address-of-the-machine).
- **MIDI.** *KeyIn* hears a note or a knob of a MIDI device: set *Source* to *MIDI*. It listens only, and also while another
  program is in front. **No real device was tried yet.**
- **Gamepads.** *KeyIn* hears a button, a trigger or a stick of a gamepad: set *Source* to *Gamepad*. **No real pad was tried
  yet.** See [buttons and barcode readers](docs/INTERACTIVE-DEVICES.md#buttons-and-barcode-readers).
- **Big buttons and barcode readers.** The new node *KeyIn* hears a key of a keyboard or of a button box, or the codes of a
  reader. Keys count on the table, on the outputs and in a show, and in the editor only with *Try keys*. **Not tried yet with a
  real box or reader.** See [buttons and barcode readers](docs/INTERACTIVE-DEVICES.md#buttons-and-barcode-readers).
- **A room with a floor, a wall and no table.** A new project asks whether there is a table. Two screens are a floor and a wall,
  and nothing speaks of pucks. **Not tried yet with a real sensor or in a real room.** See
  [people on a floor](docs/INTERACTIVE-SENSORS.md).
- **A LiDAR sensor can be connected.** The page *Outputs*, *Sensor* hears the tracking program that ArtLux Show hears too. It
  shows every dot, person and hand from above, lays the floor by four marks that one person walks, and says what is wrong. See
  [set the sensor up](docs/INTERACTIVE-SENSORS.md#set-the-sensor-up).
- **Hands on a wall press, and are places too.** Buttons and touch blocks work with them as on a touch screen, and their places
  go into zones, drawings and shaders. See [a wall one can touch](docs/INTERACTIVE-SENSORS.md#a-wall-one-can-touch).
- **Five nodes in the new category Tracking.** *People*, *Hands*, *Person* (one visitor who keeps a place, or the nearest one),
  *TriggerZone* (is somebody there, how many, how long, nobody for a while) and *TrackingPicture* (everybody at once, with
  tails). See [which one do I take](docs/INTERACTIVE-SENSORS.md#which-one-do-i-take).
- **Floor and wall as one picture**, folded where they meet, when the tracking program sends both as one surface. See
  [floor and wall as one picture](docs/INTERACTIVE-SENSORS.md#floor-and-wall-as-one-picture).
- **Takes.** Record what the sensor said, and play it at the desk. Takes of ArtLux Show open here, and the other way round. See
  [takes](docs/INTERACTIVE-SENSORS.md#takes).
- **A Shader reads a list of places**, so people and hands go straight into it. See
  [a list in a Shader](docs/INTERACTIVE-YOUR-NODES.md#a-list-people-hands-or-many-points).
- **Two examples without a table.** *Pond*: koi swim aside for whoever walks. *Trails*: a trail of light behind each person and
  each hand. See [examples](examples/README.md).
- **The assistant builds for a floor and a wall**, and tries the piece with people who walk through each zone, come together and
  leave. A refused step now says what to write instead, and the chat asks again by itself when the model is busy.
- **A large photo comes without a stop.** The first time a photo of several million points was shown, the picture stood still
  for about a tenth of a second. It now goes to the graphics card in pieces.
- **How long each node takes.** Point at any wire: every node shows its time, and it goes when the pointer leaves. A block
  shows the time of all its nodes. See [how long does each node take](docs/INTERACTIVE-START.md#how-long-does-each-node-take).
- **People: light that follows whoever walks on the floor.** The new node says how many people are there, where each one is, and
  when somebody comes or goes. On the page *Controls*, *People*, simulated people walk, also as unsteady as a real sensor sees
  them. A visit that you record keeps them. See
  [people on the floor](docs/INTERACTIVE-START.md#people-on-the-floor).
- **TableFile: words and numbers from a table.** Save a sheet of Excel as CSV and pull it onto the patch: each column is an
  output, as a list or one row at a time. It can sort, and find a row by a name. Save the file again and the piece shows it at
  once. A column that not every table has goes into *May Be Missing*. See
  [words and numbers from a table](docs/INTERACTIVE-START.md#words-and-numbers-from-a-table). **Not tested yet:** files that were really saved by Excel.
- **PictureFolder: one picture out of a folder**, by its number or its name. For a slide show, or for the picture that belongs
  to a row of a table. While a new picture is read, the one before stays. See
  [pictures out of a folder](docs/INTERACTIVE-START.md#pictures-out-of-a-folder).
- **Quiz from a table.** The new block on the shelf *Play* asks as many questions as your CSV table has rows, by chance or in
  order, with a time for each question and a score. The columns *C* and *Why* may be left out. See
  [blocks that are ready](docs/INTERACTIVE-YOUR-NODES.md#blocks-that-are-ready).
- **Pairs.** The new block on the shelf *Play* is a game with cards: up to 6 by 4, with the pictures of your folder, or with
  colours and letters. See [blocks that are ready](docs/INTERACTIVE-YOUR-NODES.md#blocks-that-are-ready).
- **Into the right place.** The new block on the shelf *Play* has words that people pull where they belong. Several people
  can play at once. See [blocks that are ready](docs/INTERACTIVE-YOUR-NODES.md#blocks-that-are-ready).
- **Scores.** The new block on the shelf *Play* counts the points of up to four people or teams and says who leads. See
  [blocks that are ready](docs/INTERACTIVE-YOUR-NODES.md#blocks-that-are-ready).
- **Quiz: a finger on the letters counts.** When somebody touched the word in the middle of an answer, it was taken for a wrong
  one. For a project that has a Quiz: select it, then *See what changes* and *Update*.
- **Attract and Story: each tap counts.** A tap that began on the words, on the moving dots or on the arrow, and slipped a
  little, was sometimes lost. For a project that has one of them: select it, then *See what changes* and *Update*.
- **PictureFolder may stand in a ForEach**, so each run has its own picture out of the folder.
- **A block can take a table or a folder of pictures from outside.** *TableFile* has the input *Other File* and
  *PictureFolder* the input *Other Folder*, both under More.
- **LocalTime knows the date.** *Date* is a text such as `2026-12-31`. Under More: *Year*, *Month* and *Day Of Month* as
  numbers. A visit that was kept before has no date, and the node says so.
- **QRCode: a page for the phone of the visitor.** The new 2D node draws a code from a text. It says when a text is too long or
  a colour too light. See [a code for the phone](docs/INTERACTIVE-START.md#a-code-for-the-phone).
- **Drag: things that fingers take, move and put down.** Several people at once. A thing never jumps to the finger, it clicks
  into the nearest free place, and *Place* says where each one lies. For sorting, for puzzles and for putting things in order.
- **Text letter by letter.** *Part* of the 2D *Text*, under More, says how many of its letters are seen. An *Animator* there is
  a typewriter. The lines stay where they are while it writes.
- **Animator with Easing, Delay and Reset, and an LFO that fires.** *Easing* makes the movement soft, lets it go too far or
  bounce. *New Wave* of the *LFO* fires once in each wave: with Speed 1 every second.
- **Damper for places, colours and angles, and a spring.** The new setting *Kind* says what it follows. An angle goes the short
  way over 0. A list works too, and with *Bounce* it swings like a spring. Old projects move exactly as before.
- **Sort: a list in order.** Numbers by size, words from A to Z, or names by their points. *Index* puts a second list in the
  same order.
- **Sum tells more.** Under More: the average, the smallest and the largest number of a list, and where they stand. With
  *Largest At* a *GetSlice* takes the name of the winner.
- **Formula: maths in one line.** The new node *Formula* works out one line such as `(A + B) / 2` or `if(A > 50, A * 0.9, A)`.
  The single maths nodes all stay. A line that cannot be read gives 0, and the node says what to write instead. The assistant
  knows when to take a Formula and when a single node, and a wrong formula of its own is refused. See
  [single nodes, or one line](docs/INTERACTIVE-START.md#calculate-single-nodes-or-one-line).
- **Nodes sorted in categories.** *Patch*, *Logic*, *Time*, *Numbers*, *Input*, *Interface*, *Pictures*, *Sound*, *2D*,
  *3D*, *SDF* and *Outputs*, the same in the node browser, the Library, the help, the page of all nodes and for the assistant.
  The former *Shaders* are in *Pictures*. The search still finds nodes by the old names. No node is renamed and no project
  changes. In the node browser the groups of a category stand under its name: click one, or press `Ctrl` with the arrow up or
  down. The Library shows the groups too. See [find a node](docs/INTERACTIVE-START.md#find-a-node).
- **A wind, water and a wind turbine that sound more real, and sounds of your own.** The new node *PdSound* has these three ready, made by
  comparing them with recordings from outdoors. It also plays a Pure Data patch from a `.pd` file: each `[r name]` in it becomes a pin. A patch that hangs or stops is started again, and the other sounds play on. See
  [a sound of your own](docs/INTERACTIVE-START.md). **Not tested yet:** a real sound card, macOS and Linux. The program that plays it
  is not in the installers yet: on a PC for development, run `npm run build:pd-sound`.
- **A plain block only tidies the canvas.** Two blocks can now give values to each other: one node of the first goes into
  the second, and another node of the second comes back. So a big page can be cut by its things. A real loop between nodes is
  still refused, and a FrameDelay inside a block ends one. Blocks with an *Automata*, a puck UI, a *Feedback*, a switch named
  *Awake*, a frame, or that a state plays, work as before. See
  [a block only tidies the canvas](docs/INTERACTIVE-YOUR-NODES.md#a-block-only-tidies-the-canvas).
- **Shapes that melt.** 24 nodes on the new shelf **SDF**: *Sphere*, *Box*, *Torus* and more are formulas and not meshes, so *Melt*
  lets them run into each other with their colours, *Cut* takes bites out of them, and *Twist*, *Bend*, *Ring*, *Shell* and
  *Displace* change them, all while the piece runs. *SDFThing* puts them into a normal 3D scene with its lamps, shadows, fog and
  Sea. *Slice* shows the inside as a picture. See [shapes that melt](docs/INTERACTIVE-SHAPES.md). **Not tested yet:** other cards
  than one fast NVIDIA card, macOS and Linux; a finger still feels the box around a shape and not the shape.
- **A land without an edge.** On the new shelf **SDF**: *Land* makes mountains, hills, islands, dunes or a canyon, and *World*
  shows it with its own sun, sky and haze. *Erode* lets the rain work, *Biomes* brings snow, woods and seasons, and *WorldPoint*
  puts houses, animals or the camera on the ground. Height, rain, snow and the level of a *Sea* change in every image, so a puck
  can turn the seasons. See [a land without an edge](docs/INTERACTIVE-WORLDS.md). It needs a real graphics card, and about 330 MB
  of its memory for each Renderer. **Not tested yet:** other cards than one fast NVIDIA card, macOS and Linux.
- **The assistant is better at shapes and lands.** It finds them by plain words such as *lava lamp*, *cave* or *coral reef*, has a
  new recipe, *a stone with corals that grow*, and is told what is wired rightly and still does not do what was meant: shapes that
  do not melt, more than 256 of them, a material that does not fit, one size alone, things that float over a land, waves as high
  as houses. The pages have a table each for when it does not look right.
- **The assistant can use its own node again.** A node with code that it wrote can stand on the canvas a second time, with other
  values. When it changes the code of one, the others with the same code change too, and it says so. Before, it made a copy.
- **One page for a puck, not two.** When the assistant put the page of a puck down twice, it was refused again and again without a
  way out. Now it becomes one page, and where two really are in each other's way it is told which ones and what to do.
- **The assistant no longer sees black for no reason.** On a PC without a graphics card its test pictures could be refused as
  *too heavy*, even a plain colour. What plays live is still stopped when it is too much for the card.
- **Find nodes in French.** *eau*, *bouton*, *bruit du vent* or *tourner le palet* find the same nodes as the English words, in the
  list of nodes and for the assistant. Accents, plural and small typing mistakes do not matter, and the first letters are enough.
  The names of the nodes stay English.
- **The chat speaks French with you.** Write in French, and what the app itself says there is in French too: its steps, what a
  proposal does, and why something did not work. Buttons and a few reasons, such as why a file cannot be taken, stay English.
- **The assistant is more honest at the end.** It no longer calls a piece ready when the last picture it saw was black. It no
  longer ends without a word. And it no longer repairs a piece that is right, only because nothing appears before the puck is
  turned.
- **Many wires as one: groups and cables.** Pins of a patch that belong together can be a group: one line on the node, such as
  *Camera 10*, and one thick wire for all of them. Point at it, and it tells each name with its value. Drag a group to another
  node, and each wire goes where its name is. A block that is made of nodes gets its groups by itself. A project does the same
  with groups and without, and an older version still opens it. See
  [groups and cables](docs/INTERACTIVE-YOUR-NODES.md#many-wires-as-one-groups-and-cables).
- **The assistant makes pieces that a person can read.** It plans named parts first, hears when a page is too full, and can turn
  a full page into named patches in one step: *Make parts of this page*. The wires and the order of the layers stay. It joins a
  whole group of pins at once, and reads a large piece by its parts first. See
  [a piece that you can read](docs/INTERACTIVE-CHAT.md#a-piece-that-you-can-read).
- **No wire to a pin that is not there.** The assistant could leave one inside a new block, and nobody noticed. Now it is
  refused or left out, with the right name beside it, and an old one is named each time the piece is read. A wire that was there before stays when
  its pin goes for a while, such as a slice of another screen, and works again when the pin comes back.
- **Ctrl+G keeps the order of the layers**, or says where it changed. See
  [a patch](docs/INTERACTIVE-YOUR-NODES.md#a-patch-is-a-node-too).
- **Sounds without a file: wind, water, an engine, a wind turbine.** The nodes *WindSound*, *WaterSound*, *EngineSound* and
  *TurbineSound* compute their sound, so it never repeats and no recording is needed. They also move the picture: the gust bends
  the grass, the swell lifts the boat, and one hears the blade that one sees. *NoiseSound* and *ToneSound* are for steam,
  a thud, a beep. *UnderwaterSound* is the sea from below: dull water, small animals that crackle, a fish, bubbles. *SoundPlace* makes any sound come from its place: far, near, left or right.
  See [sounds without a file](docs/INTERACTIVE-START.md#sounds-without-a-file). **Not tested yet:** nobody has listened to them
  with real speakers.
- **Water and foam from near and from halfway up.** The foam of a small boat is fine lace when one stands beside it. Looking
  down on a Sea from a middle height, the patches of wind are no longer grey stains.
- **The assistant knows the new nodes.** New recipes: one camera with three views, a live picture from outside, the room (lamps,
  boards, a thing on the table), and foam in the recipes about water. A recipe that is added twice no longer shares its channel.
- **No empty table at the first look at a new view.** When one picture is switched off and the one that comes in its place is
  not ready yet, the first stays, at most 20 seconds, and the change comes when the next is whole. Before, a large view with
  shaders of its own left the table dark for some seconds, once after each start. Such a view is also ready sooner now.
  See [views that are not seen yet](docs/INTERACTIVE-START.md#views-that-are-not-seen-yet).

## ArtLux Interactive 0.40.0-rc.3 — pre-release, for testing

- **Boards and other programs can speak with a piece.** *WebSocketReceiver* and *WebSocketSender* for a small board with
  Wi-Fi such as an ESP32, *OSCReceiver* and *OSCSender* for another program. The devices stand in **Outputs ▸ Devices**,
  with the last message and a line to try. See [devices](docs/INTERACTIVE-DEVICES.md), with two Arduino sketches.
- **DMX lamps, from a plain dimmer to a moving head.** Press **+ Light** in **Outputs**, look for the lamp by maker or name, and
  the node *DMXLight* gets the inputs that this lamp has: Dimmer, Colour, Pan, Tilt and more. Several equal lamps are one
  node, and a list gives each its own value. By Art-Net, sACN or a USB box. The window shows the light without any lamp.
  Your own lamps from ArtLux Show on the same PC are in the list, and **Import GDTF…** takes the file of a maker.
  A moving head that nobody turns looks straight ahead.
  See [lights](docs/INTERACTIVE-LIGHTS.md).
- **Nothing opens to the network by itself.** A port is only for this computer until you say yes, once for each project
  folder on each PC. What a piece sends goes out only while **Send to the room** is on.
- **OSC to another PC or board is asked once too.** Tick **Send to it** in the device. This PC itself needs no question.
- **The assistant can use a device of the room, and never adds one or changes an address.** It says which one is missing, and
  can try a visit with made-up messages.
- **Buttons and pages that wait for a state.** **While** in the details of a puck page now lists the states by name, beside the
  scenes. One button, dial or menu has the same choice: *shown* or *works*. No channel and no wire is needed. The link stays
  when you rename, copy, or put a scene into a new block. *Button* and *Dial* have a new input **Enabled**.
- **A page of a scene that was deleted waits, and says so.** Before, it was suddenly there always.
- **The assistant never removes a screen you have fitted, nor a lamp or LED strip that has an address.** It tells you instead.
- **A screen can go to the network as NDI (Windows).** Tick **Send as NDI** on a screen in **Outputs**. It goes out only while
  its window is open and **Send to the room** is on, and that question names it. Up to 1920 x 1080, 30 pictures a second.
  See [live pictures](docs/INTERACTIVE-START.md#live-pictures-from-and-to-other-programs).
- **Give a picture to other programs: the nodes *NDISender* and *SpoutSender*.** Press **+ Sender** in **Outputs**, and wire any
  picture into the node. No window is needed. NDI goes over the network (Windows and macOS), Spout to a program on the same Windows PC.
  It goes out only while **Send to the room** is on. See [a picture for another program](docs/INTERACTIVE-START.md#a-picture-for-another-program).
- **The water of the *Sea* looks more real.** Tens of thousands of small waves instead of a few, softer light on them, and finer foam on the
  crests. It repeats nowhere, also from high above. Each project with a *Sea* on *Real* gets it by itself.
- **White water: the nodes *FoamRing*, *Wake* and *FoamPatch*.** Foam around what stands in a *Sea*, the track of a boat, and foam that
  floats. One node for a hundred places, from the map down to a close look. See [water](docs/INTERACTIVE-LIVING-SCENES.md#water-and-the-sky).
- **Choose a live picture from a list.** *NDIReceiver* and *SpoutReceiver* show who sends now. A name can still be written.
- **A piece knows when a live sender is gone.** *NDIReceiver* and *SpoutReceiver* have a new output **Running**, on while
  pictures arrive.
- **Things on the table that are no pucks: the node *TableObject*.** A stone, a cup or a model has a name and a size in the
  project, and the node says when it is put down, where it stands and how it is turned. For now only the simulated table
  gives them: **a real table does not see them yet**.
  See [things on the table](docs/INTERACTIVE-START.md#things-on-the-table-that-are-no-pucks).
- **Not tested yet:** NDI with a heavy scene. A real board, a real Wi-Fi. The sketches were not compiled. Also no real DMX lamp and no real USB box.
- **Repaired after a review of the whole code:**
  - After **Ctrl+S** in a name, the next Backspace could delete the chosen node, widget or track.
  - A click beside a dialog threw away a name you had just typed.
  - A saved mapping larger than 32 MB was damaged when its project was added to a show.
  - One damaged HAP film made all projectors black. Now only that film is left out, and the app says which one.
  - A damaged JPEG, film or 3D model could hold the app for a long time or fill its memory.
  - A puck's buttons lost their scene when its block was updated or put back.
  - **Make a scene** accepted wires that go round in a circle. Now it refuses.
  - A third puck that waited was forgotten.
  - When the engine cannot start, the app now always says why.
  - The chat could stay stuck, or give an answer that was cut off as if it were complete.
  - Moving 300 nodes at once is about twice as fast.

## ArtLux Show — unreleased

- **Align, the alignment patterns, Identify and Mute work again with the native engine.** They did nothing on the projector,
  because the picture of the engine lay over them. See [Align](docs/user-guide/08-projector-outputs.md#align-cornerpin).
- **Calibrate no longer leaves the output black** when it shows a Virtual camera, a camera feed, a Key or a video.
- **Closing the app no longer ends in a Windows crash report.** The sound module was the cause. No project was harmed by it.
- **A lane on a lamp's channel no longer loads the native engine.** While a timeline lane moved a channel of a light, the
  app sent the whole show to the engine again 60 times a second. It now sends only the values. The lamps move as before.
- **A GDTF import reads every part of a channel.** Before, only the first was read: a shutter written as *closed*, *open* and
  *strobe* had no list to choose from. Now each part is in the list, also a reset, and the channel rests where the file
  says. Files in other scripts than Latin no longer replace each other. **Lamps you imported before stay as they are:**
  import the file again to get this, then look at the lamp's values once.
- **Fonts, `.blend` files and HDRIs are no longer left behind.** *Collect Assets* left the HDRI of a 3D scene on the PC
  where the show was made and did not say so. A show imported from another project came without its fonts, its `.blend`
  files and its HDRI, and one with a scan did not import at all. A font in use was shown as unused, and *Relink* did not
  change it. **Use *Collect Assets* again** in a project with an HDRI before you move it.
- **A projector whose picture stops comes back by itself.** After a fault of the graphics card, or of one output, the
  native engine could stay on its last picture for good. It now starts again; an output that keeps failing is shown by
  the app itself.
- **A damaged video file no longer stops the outputs.** It is refused with a message in the log.
- **The installed apps are about 200 MB smaller.** Libraries that were already inside the app's own files were packed twice.
- **Less work for the graphics card while the native engine sends the lights.** The app no longer computes the same LED
  colours a second time, unless a monitor or a 3D view shows them. It starts again by itself if the engine is lost.
- **Quitting really turns the lights off** when the native engine sends them. The engine's last picture came back just after
  the blackout, and the lights stayed on.
- **A still picture on a projector costs almost nothing.** It is drawn when it changes, not 60 times a second (outputs the
  app draws itself: macOS, Linux, and those the native engine leaves to it).
- **Collect Assets no longer freezes the app.** The outputs go on and you can keep editing while the files are copied;
  your changes are kept. A copy that fails leaves no half file in the project.

## ArtLux Interactive 0.40.0-rc.2 — pre-release, for testing

- **A new piece from the chat has a beginning and an end.** At rest a few words say what to do, in the language of your
  wish. After a minute with nobody there it goes back to its start. Say *without words* or *it stays as it is* if you want
  it otherwise. A piece that was there before is never changed by itself. See [the chat](docs/INTERACTIVE-CHAT.md).
- **Buttons are there for both pucks**, unless you speak of *the puck*.
- **The chat needs fewer steps for one wish.** In our own test 29 questions to the model instead of 40.
- **What the chat makes still needs your hand.** In the same test 3 of 18 pieces were good as they came, against 1 of 18
  before: too few to call it better. Play each one through before you show it.
- **Repaired:** after a larger wish the chat showed its last answer twice.
- **The About window is dark** and opens inside the app: version, authors and licence.
- **Not tested yet:** a real table, pucks, projector or lamps; any Mac or Linux PC by hand.
- **To install it:** Launcher 0.1.7 with *Test builds* chosen, or the installer from the release.

## ArtLux Interactive 0.40.0-rc.1 — pre-release, for testing

The first release with a number of its own. Show and the Calibrator are not part of it.

- **Living 3D scenes.** Particles, characters that walk and swim, links between named things, water, day and night.
  See [a living 3D scene](docs/INTERACTIVE-LIVING-SCENES.md).
- **More nodes and blocks:** touch with several fingers, sound, texture effects, points on a surface, *ForEach* and
  *Repeat*. See [every node](docs/INTERACTIVE-NODES.md).
- **The chat rehearses your piece.** After a larger wish it plays a copy with one person, two together, one who leaves
  and nobody. It finds pucks that do nothing and stories that never go back to the start, and says what nobody has tried.
- **New recipes for several visitors:** *Several people do one thing together* and *Everybody answers a question*.
- **One message to the chat has room for 60 steps.** The node *Idle* has an input *Busy*, so that a film is not cut off.
- **A new scene arrives with shorter stops**, and a film on the wall no longer jumps back.
- **A slow graphics card gets a smaller 3D picture by itself**, enlarged again with sharp edges. Words and buttons stay at
  full size. *Resolution* on the 3D *Renderer*: Automatic or Full. Not tested yet on a small card.
- **NVIDIA DLSS is in the Windows package.** It works in the 3D window of the native engine only, which Interactive does
  not use yet, so no picture changes.
- **What the chat makes still needs your hand.** In our own test few of its pieces were ready for visitors as they came.
  Play each one through, also with two people and with nobody, before you show it.
- **Not tested yet:** a real table, pucks, projector or lamps; any Mac or Linux PC by hand.
- **To install it:** Launcher 0.1.7 with *Test builds* chosen, or the installer from the release.

## v0.39.0-rc.10 — pre-release, for testing

- **ArtLux Interactive, the first test build.** A third app beside Show and the Calibrator, for pieces on a touch
  table: pucks with their own buttons, films, 3D scenes and lights, made with nodes or by saying it in a chat. Start
  with [ArtLux Interactive: start here](docs/INTERACTIVE-START.md). Not tested yet: a real table, pucks, projector or
  lamps, and any Mac or Linux PC by hand.
- **To install it:** Launcher 0.1.6 has its card, with *Test builds* chosen. Or take the installer from this release.
- **ArtLux Show and the Calibrator** have no new features here. They are built again from the same code, and Show's
  native engine carries the parts that Interactive needs (several objects on one projector, masks). For a show, the
  public release stays the one to use.

## v0.39.0-rc.9 — pre-release, for testing

*rc.9 over rc.8* (test rc.9, not rc.8):
- **NVIDIA hardware warp shows the picture again.** A hardware-warped output was black while the driver reported
  success: the mesh was sent in the wrong units. Seen fixed on an RTX 6000 Ada.
- **A hardware blend no longer shows steps.** The blend is sent at the display's own resolution (longest side up to
  1920) once you stop editing it.
- **Hardware warp reads the right part of the desktop when displays are scaled differently** (a 100 % projector beside
  a 4K screen at 150 %, for one). Covered by a test; not yet seen on hardware.
- **Manual calibration solves from 4 points on any venue, and says so when it cannot.** 4 or 5 points that were not on
  one plane never solved, without a word, and a flat venue could return a meaningless pose with an error of 0. With
  real depth in the points, 6 are now enough to estimate the lens (it was 8).
- **A flat wall that stands at an angle no longer counts as having depth** in Manual calibration, which could replace a
  right lens with a wrong one.

*rc.8 over rc.7* (from testing rc.7):
- **A keyed person can stand in the 3D scene.** A Key's *Over* can be **Transparent** — the keyed person alone — and a 3D
  screen showing it can be **Cut out**: the person then stands behind what is in front of the screen and in front of
  what is behind it, in the editor's 3D view, the engine's 3D window and a Virtual camera — see
  [Virtual production](docs/VIRTUAL-PRODUCTION.md#a-keyed-person-in-the-3d-scene).
- **The detached 3D view no longer goes white or freezes** when it opens, or when you resize or maximise it while the show
  is busy. Should its drawing stop for any other reason, it is opened again by itself, where it was.
- **Black shoes and dark clothes stay whole in a green-screen key.** Glossy leather and black cloth mirror a little of
  the green; the key took that for a badly lit piece of screen and cut holes in them, with the default settings. On
  full-body clips a black dress went from 2,975 cut-away pixels to 8, a pair of shoes from 609 to 27.
- **The keyed person is a talent card**: it stands on its feet, its height in metres, cropped to the person, turned to
  face each camera (or fixed), and **Stand here…** puts its feet where you click on the floor. With the ray-traced
  lighting it casts the person's own shadow and shows in reflections (`test:engine-card-shadow`,
  `test:engine-card-reflect`).

*rc.7 over rc.6* (from testing rc.6 on the truck scan — test rc.7, not rc.6):
- **The engine's 3D window shows a screen playing a timeline track** (engine on). A 3D screen bound to a timeline
  layer was drawn black in the 3D view's own window; it now plays the track, as the editor's 3D view and a Virtual
  camera do.

*rc.6 over rc.5* (from testing rc.5 — test rc.6, not rc.5):
- **A virtual camera films a screen that plays a timeline track** (Full look). A screen marked *Virtual world (VP)*
  and showing a track was filmed black, and when it filled the frame it hid the HDRI backdrop as well.
- **No more flashes on video screens in the 3D view's Rendered look.** Every few seconds a screen playing a timeline
  film showed a magnified corner of its picture for one frame.
- **No stutter on a playing film when the editor pauses** (engine on). While the editor paused (switching the 3D view to
  Rendered, for one), the engine could run a film up to twice too fast, then step it back and hold it for a moment.
- **The Windows rc builds now carry NVIDIA DLSS and NDI in the native engine.** DLSS upscaling and Ray
  Reconstruction in the engine's 3D window, as ArtLux Dev has them, and NDI shows drawn by the engine instead of
  being left to the app. DLSS is in rc builds only, credited on the splash and in About; a final release has none.
- **A GPU fault now names itself in the machine log** (engine on). A rare fault froze the whole screen for ~10 s while
  switching the 3D view to VP; nothing recorded what had faulted. The engine now writes one `GPU LOST:` line with the
  reason and the GPU work in flight — see [Logging](docs/LOGGING.md#a-frozen-screen-gpu-lost).
- **Looping films are seamless,** checked frame by frame (each test film carries its frame number, read back off the
  wire): the last frame is followed by the first with nothing skipped, repeated or held — on the timeline, a loop
  region and a film looping on a surface; H.264 at 24, 25, 29.97 and 30 fps, HAP Q, and a 5.7K HEVC and HAP Q show.
  Three faults went: most H.264 files (any with B-frames — cameras, phones, editors' exports) were drawn two frames
  late, so each loop froze on its first frame for ~0.1 s and never showed its last two; every HAP film was half a frame
  early, so the frame after a loop region flashed at each wrap; and with the engine off, a timeline loop re-seeked its
  film at every wrap, and a loop region inside a longer MP4 clip flashed a frame from past its end and skipped its
  first frame at each wrap (a second decoder now waits at the region's start and takes over).
- **NDI is full HD everywhere.** Streams you receive are used at up to 1920×1080 in every mode (it was 1280×720
  outside Broadcast, so a 1080p source was mapped at 720p), and a projector output sent as NDI goes up to 1920×1080
  in the editor too. A 4K stream is scaled to full HD. Checked frame by frame off the wire: 1080p at 60 and 30 fps and
  4K at 30 fps all arrive whole with the engine on — Spout too, at 1080p and 4K 60.
- **A 60 fps NDI source no longer drops frames in bursts** (engine on). The source and the engine are two clocks; when
  they drifted into step, a tick found no new frame and the next found two, keeping one — 9–13 % of a 1080p60 stream
  never reached the wire. The engine now keeps two frames and shows the oldest it has not shown.
- **A windowed output sent as NDI is exactly 1920×1080** (engine on). It used to send whatever size its window was
  (1264×680 on a one-screen machine); the window now only monitors the stream, scaled to fit.
- **An HDR environment no longer freezes the editor** when a 3D look first needs it (turning a Virtual cam to *Full*,
  opening the Rendered look). An 8K `.hdr` was decoded twice on the editor's own thread — two ~2 s freezes, during
  which the engine got no frames, so the LEDs and projectors dropped out and a film missed its cut. It is decoded once,
  in the background.
- **The Output Preview card shows a Virtual camera's picture** (and a Key's, and a camera feed's) instead of a black
  card. These are drawn only by the engine; the card now shows the engine's picture.
- **The 3D view comes back after the editor loses its GPU device** instead of staying white.
- **The LEDs and projectors keep running while the editor is busy** (engine on). The engine used to draw only when the
  editor sent it a frame, so anything that paused the editor — the first visit to a 3D view with a large scan, a shader
  compile — paused the show too. It now keeps drawing on its own clock through such pauses (films, timeline, lanes and
  lights move on; live values hold). Measured on a 1 M-splat scan: a 385 ms editor pause covered by 18 frames.
- **Opening a 3D view with a large scan is smoother.** The scan's preview and its splats are prepared in the background
  instead of on the editor's own thread (~250 ms less frozen on the first 3D visit with a 1 M-splat scan).
- **No output hitch when a Virtual cam is added or a film first plays** (engine on). Building a Virtual cam's
  renderer (~80 ms) and opening a film (~60 ms) ran on the engine's render thread, so every LED and projector missed
  about five frames; both now happen in the background and the surface appears when ready. A scene's pre-rolled film
  that is not ready at its cut is no longer waited for with every output held (up to 2 s): that one surface keeps its
  picture and the rest carry on.
- **A Virtual camera is drawn in its recording format.** Its picture was the sensor's shape (4:3 for the default
  Super 35 sensor) even when the camera records 1920×1080, so its 16:9 NDI was stretched. It is now the 16:9 crop the
  camera itself records — the LED wall's inner frustum and the 3D view's frustum follow the same shape.
- **An MP4 no longer freezes after a jump that lands exactly on a key frame** (engine on). Windows' decoder can
  mislabel the first frame after a seek; the engine now tells each frame by what it fed the decoder. Seen on a
  5360x1080 film entering a scene: frozen for the whole scene.

*rc.5 over rc.4* (from testing rc.4 on an RTX machine and a 5.7K-film show — test rc.5, not rc.4):
- **Virtual production arrives on this line:** tracked cinema cameras (VIVE Mars / FreeD), the inner frustum, the
  keyer and its AI assist, shoot mode — see [Virtual production](docs/VIRTUAL-PRODUCTION.md).
- **A scene change no longer flashes black.** A surface whose film changes keeps showing the outgoing film until the
  new one has a picture (see *Scene changes keep the picture* below).
- **Docking off: the 3D workbench fills the window** again, instead of sitting in the right half beside an empty one.
- **Large films no longer freeze on a jump** (engine on). Opening a project mid-film, a seek, a cut into a clip that
  starts late in its file or entering a scene made the engine decode the film from its first frame up to the time
  wanted: with a 5.7K film, up to 8 seconds of a frozen picture. It now starts from the nearest key frame (under a
  second).
- **A loop region plays through its wrap without a dropped frame** (engine on): the region's first frame is ready
  before the playhead gets there, as a film's own start already was.
- **Films play at their own rate with the native engine.** *Preferences ▸ Engine ▸ Engine rate* now defaults to
  **60** when the native engine runs (30 without it, as before). At 30, 24 and 25 fps films juddered, a 29.97 fps one
  repeated a frame every half minute and 60 fps films lost every other frame. A rate you set yourself is kept.
- **Heavy HAP films play smoothly with the engine.** With a 5.7K HAP Q film the editor no longer decodes the film a
  second time beside the engine (it shows the engine's preview, as it does for MP4), a headless show machine no longer
  either, and the engine keeps three frames ready instead of one, through a loop region's wrap. Measured on a
  5760x2880 HAP Q show: the editor from 43 to 60 fps, its CPU from ~2.5 cores to a fifth of one, the wire at the film's
  full rate with no hitch.
- **One film that cannot be decoded no longer stops every output.** Before, the engine stopped drawing anything and was
  restarted 3 s later; now that one surface keeps its last picture and the film is reopened.

*rc.4 over rc.3* (from a videos-only state-machine show run unattended):
- **Fades between scenes no longer go black** with the engine off (macOS, Linux, or the engine switched off): a fade
  that moved or resized a surface sent every LED black for its whole length — since at least v0.38.0.
- **Entering a scene with large films no longer freezes the show** with the engine on: every output could hold for
  1.5–4 s (and the engine restart). A film not ready at the cut now fills in on its own surface a moment later.

*rc.3 over rc.2* (from testing rc.2 on an RTX machine):
- **A typed address stays put.** Typing a universe or start address locks the fixture, so adding or deleting other
  fixtures no longer moves it (see *An address you type stays where you put it* below).
- **One mistyped colour order no longer stops all LED output**, with the engine on or off.
- **Without DLSS** (this release has none) the 3D panel's Upscaling shows *SMAA (no DLSS in this build)* instead of
  choices that all looked the same; the Rendering settings say when the engine is not running on this machine.
- The engine's 3D window is fully closed when you close it, not just hidden.
- The release notes now say that RGB strips keep their white — a change in what some rigs show (below).

*rc.2 over rc.1:* the engine's shader compiler (DXC) now comes from Microsoft's official redistributable release, with
its licence texts beside it — the same compiler version, so nothing should look different.

**A test build, not for shows.** It is published as a pre-release: installed ArtLux does not update to it and the
Launcher does not offer it. Install it by hand on a machine you can test on. This is the first release with the
native output engine; v0.38.0 stays the current release until this one has been tried on real rigs.

**Worth testing in particular:** a show you know, on Windows, with the engine on and then off (Preferences ▸ Engine);
the same show on macOS and Linux; sound; undo/redo, *unsaved changes* and autosave; panels opened in their own
windows; projectors using **projected** mapping (see below).


### Scene changes keep the picture

When a scene, cue or state-machine transition put a different film on a surface, that surface — and every LED it
feeds — went **black** for the moment the new film took to open: about 0.3–0.45 s for a 1080p film, up to 1.5 s for
a 5.7K one with the engine on, on every entry and not just the first. The outgoing film now keeps playing until the
new one has its first frame, so the cut reads as part of the fade. A film that shows nothing after 5 seconds (a
missing or broken file) still leaves its surface dark, so a fault stays visible. See
[Waiting for the destination's picture](docs/STATE-MACHINE.md#waiting-for-the-destinations-picture--waitforcontent).

### Your way back: the engine can be turned off

**Preferences ▸ Engine ▸ Native output engine** turns the engine off on that machine, from the next start: ArtLux
then draws the output itself, as v0.38.0 did. Measured before this release: the same show puts the same Art-Net
bytes on the wire as v0.38.0, with the engine on and with it off — apart from the two fixes below that change what
some LEDs show on purpose (*RGB strips keep their white* and *LEDs follow a surface that fitted itself to its picture*).

### The native output engine is on by default on Windows

On Windows, ArtLux now draws your output — LED pixels, light fixtures and projector outputs — in its native engine
by default. Shows look the same: anything the engine cannot draw stays with the app, output by output. If the engine
cannot run at all, ArtLux draws the output itself so the show keeps going, and the machine log says why. If the
engine restarts, your lights and projectors keep its last picture until it is back, rather than flicking to a
different drawing. See [Preferences](docs/user-guide/12-preferences-monitoring.md). macOS and Linux keep the output
they had. The 3D view's Rendered look, photo mode and upscaling need the engine, so they work on Windows only, and
in this release without NVIDIA DLSS.

### Panels in their own windows, and a safer document

Any panel — the timeline, the 3D scene, the Show Machine, Preferences, patching, the DMX monitor and more — can open
in its own window, on any screen, and dock back. Undo/redo, the *unsaved changes* question and a new **autosave**
(every 30 s) are kept by a background process (the Show Host) rather than by the editor window.

### The 3D scene

Four views at once, flat Top/Front/Right views, saved views, snapping and a measure tool; a **Rendered** look for
lighting simulation with beams, glow and HDRI lighting; Gaussian-splat **scans** of a venue (Windows).

### ArtLux Calibrator

The Calibrator no longer carries or starts the output engine — it makes calibrations and outputs no show.

Calibrated projectors whose venue model has image textures on its walls, floor or props (PNG or JPEG), glowing
(emissive) textures, surface relief (normal maps), painted vertex colours, glass or other see-through materials, or
cut-outs now stay on the engine too, and look the same as
before.

Projector outputs are decided one by one: calibrating one projector, or an output with no display chosen, keeps only
that output with the app — the show's other projectors stay on the engine.

### Projected content on a calibrated projector is the right way up

On a calibrated projector drawing the venue, a mesh set to **projected** mapping showed its picture upside down on
the wall, while the 3D view showed it correctly. It now shows the picture the right way up on the projector too.
See [Calibration](docs/CALIBRATION.md).

⚠ **If you flipped that content by hand to make it look right, it is now upside down** — undo your flip. Shows that
play from a calibration file are not affected: their baked picture was always the right way up.

### Fades and projector brightness reach a calibrated projector

A calibrated projector drawing the venue ignored the **projector brightness** and the surface's **opacity** unless
you had nudged its warp. A cue that faded the surface out left that projector at full. It now dims with every
other output.

### No more frozen seconds at start-up

Opening the sound card could take several seconds (over five on some onboard audio), and during that
time the whole app waited: LEDs held their last frame, the tablet did not answer, nothing loaded. The
sound card now opens in the background, and output starts straight away.

### HAP clips of any size play

A HAP clip whose width or height is not a multiple of 4 (a 1080×1350 portrait, a 1366×768) showed
**black**, with no error. It now plays like any other. See [Video codecs](docs/CODECS.md).

### LEDs follow a surface that fitted itself to its picture

When a picture or video loads onto a surface of another shape, the surface fits itself to the picture.
The LEDs on it kept sampling the surface's **old** outline until something else moved, so they showed a
different part of the picture than the preview. They now follow the fitted surface at once.

### Fades between scenes no longer go black

With the engine off — always on macOS and Linux, and on Windows when you switch it off in Preferences ▸ Engine — a
scene, cue or state-machine fade that moved or resized any surface sent **every LED black for the whole fade** (a 2 s
transition was 2 s of black), instead of crossfading. This had been so since at least v0.38.0. Fades now crossfade as
the [state machine](docs/user-guide/14-show-state-machine.md) describes.

### Entering a scene with large films no longer freezes the show

With the engine on, a scene change into big films (two 5360×1080 MP4s, say) could hold **every output** — LEDs and
projectors — for 1.5–4 seconds while the engine found the films' first frames, long enough that the engine was
restarted. Now a film that is not ready at the cut fills in a moment later on its own surface while everything else
carries on, and a state that leaves when its timeline ends gets its next scene's films ready in time, as a timed one
already did.

### An address you type stays where you put it

Adding or deleting a fixture re-runs auto-patch, which moves every fixture that is not **locked** — so a strip whose
universe you had typed in its **Patch** section could move on the next delete, and go dark on the rig. **Typing a
universe or start address now locks that fixture**, and the Patch section shows a **Locked address** box: untick it
to hand the fixture back to auto-patch. Projects from earlier versions keep their fixtures as they were — tick the
box on any you patched by hand. See [Patching & routing](docs/user-guide/04-patching-and-routing.md).

### One mistyped colour order no longer stops the output

A fixture whose colour order was not one ArtLux knows (`rgb`, `RGBW`, a typo in a hand-edited or generated project)
stopped **all** LED output, with the engine on or off. It is now read as RGB, as the engine always did.

### RGB strips keep their white

⚠ **This changes what some rigs show.** On a 3-channel (RGB) LED fixture whose RGBW mode had never been set, ArtLux
took the white part of every colour out for a white channel the strip does not have, so white and grey went **dark**
and colours looked over-saturated — and the RGBW control is hidden on 3-channel fixtures, so there was no way to fix
it. RGB fixtures now always send the full colour. If you compensated by hand (raised brightness, a whiter picture),
take that back. 4-channel (RGBW) fixtures are unchanged.

## v0.38.0

### A different NDI stream on each layer

Several NDI streams can now play at once. Put an NDI clip on one timeline layer and another on a
second layer, pick a different stream for each, and both play, stacked like any other layers. The same
goes for surfaces: each can watch its own stream. Until now ArtLux had a single NDI receiver, so the
last stream asked for replaced the others. Layers and surfaces that pick the same stream share one
connection; every extra stream costs network bandwidth and processing time. Two overlapping NDI clips
on different streams no longer get the conflict warning. See [NDI](docs/NDI.md).

## v0.37.2

### BeamZ Kratos LED tube

New profile for the **BeamZ Kratos LED Tube** (RGBW battery tube, set of 8), with its seven DMX
modes: 2, 4, 6, 11, 32, 64 and 128 channels. It is a different tube from the Zelos added in
v0.37.1, whose modes are 4 to 160 channels. See [Fixture library](docs/FIXTURE-LIBRARY.md).

## v0.37.1

### BeamZ Zelos LED tube

New profile for the **BeamZ Zelos** battery tube (also sold as a set of 8), with its ten DMX modes
from 4 to 160 channels. One fixture is one tube. See [Fixture library](docs/FIXTURE-LIBRARY.md).

## v0.37.0

### More keyframe curves

Double-click a keyframe and the **curve** list now offers the classic easing shapes next to linear,
hold and bezier: sine, quad, cubic, quart, quint, expo, circ and back (each as in, out and in-out),
plus elastic and bounce. The shapes that are plain curves load into the bezier handles, so you can
start from one and adjust it. See [Timeline](docs/TIMELINE.md).

### See and set the ease on many keys at once

Every key now shows its ease in its shape, the way After Effects does: the right half is the ease
leaving the key, the left half the ease arriving at it (point = linear, square = hold, round = ease,
wedge = overshoot). The ease is chosen from a **picker of curve drawings** instead of a list of names,
and hovering one previews it on the curve. Select keys with **Ctrl-click** or by **dragging a box**
over an empty part of a lane (across lanes, colour rows and lighting clips), then press **E**: with one
key it opens that key's settings, with several it sets one ease on all of them, undone in one step.
Clicking an empty part of a curve lane now moves the playhead there. See [Timeline](docs/TIMELINE.md).

### Fixtures for your own hardware

The fixture library's **New custom fixture** builds a light fixture from a name and a list of channel
names, and saves it to this computer's library. Ready-made **generic-1ch** to **generic-5ch**
fixtures cover hardware that only needs a few plain channels. New profiles: Briteq BT-THEATRE 60FC
and BT-HURRICANE, Cameo MOVO BEAM Z100 and MOVO BEAM 100, Stairville DDS 405. See
[Fixture library](docs/FIXTURE-LIBRARY.md).

## v0.36.0

### Move the show with a webcam: camera trigger zones

A webcam can now drive the show the way a LiDAR does, with no extra sensor. Mark the part of the
camera picture people interact with (a wall, a screen, the floor) in **View ▸ Pose Calibration…**, draw
trigger zones on it in the **Trigger Zones** editor (surface **Camera area (MediaPipe)**), and choose
what each zone counts: **hands**, **feet**, the **head**, the **body**, or a mix. A zone fires states
and transitions exactly like a LiDAR zone: someone enters, leaves, stays N seconds, or N people at once.
Both hands of one visitor in a zone count as one person.

The calibration window is rebuilt to be quick and safe on site: the camera picture at its true shape,
the people it sees drawn over it, **Walk the corners** (stand at each corner and hold a hand still),
a magnifier and arrow-key nudging, a grid that shows a bad corner at a glance, your zones drawn on the
picture, a **Test** tab, nothing saved until you press Save, and a warning if the webcam was swapped.
It explains the difference between its two tabs: the **interaction area** fires the show; the
**floor** only places people in the 3D preview.

With **Camera pose markers (MediaPipe)** on, the 3D view shows the camera picture as a panel, with the
area, a dot for every hand or foot the zones count, and the zones themselves, solid while occupied.

The transition trigger **LiDAR zone** is now called **Trigger zone**, since it works for both. Try the
[mediapipe-zones example](examples/mediapipe-zones/README.md). See [MediaPipe](docs/MEDIAPIPE.md) and
the user guide's tracking chapter.

### Trigger states from your own OSC devices

A tablet, an Arduino or another show PC can move the state machine with its own OSC addresses
(`/show/next`), and you decide which devices are allowed: name them in **Preferences ▸ OSC / Tracking ▸
State trigger senders**. A transition can wait for an OSC message, and a state can be jumped to from
anywhere by one. **Learn** fills in the address from the next button press. Projects keep the device's
name, so they work on the venue computer once that computer names the same device. Try the
[osc-states example](examples/osc-states/README.md). See [State machine](docs/STATE-MACHINE.md).

### Fixed

- **The 3D view froze** when the MediaPipe camera overlay was on and its outline changed (for example
  after a calibration). It now keeps drawing.
- **The camera floor calibration no longer travels with scenes.** It describes the room, like the
  trigger zones, so recalling an older scene can no longer bring back an old floor.

## v0.35.1

### NDI works on macOS

NDI was never available on a Mac: the app did not contain it. ArtLux Show for macOS now carries NDI
itself, with nothing else to install. The first time it looks for NDI sources, macOS asks whether ArtLux
may find devices on your local network — answer **Allow**, or the list stays empty. If you said no, turn
ArtLux Show on in **System Settings ▸ Privacy & Security ▸ Local Network**.

See [NDI](docs/NDI.md).

### Syphon on macOS

ArtLux Show on macOS receives a **Syphon** server as a surface's content, so the output of Resolume,
MadMapper, TouchDesigner, Isadora, VDMX or Millumin plays on your surfaces and fixtures with no file and
no network: the picture stays on the graphics card. It is Spout's counterpart on the Mac. Servers are
listed as **App — Name**, because many apps publish one unnamed server. A moment of nothing after you
switch servers is normal while the two apps connect.

See [Syphon](docs/SYPHON.md).

### Sound works on Macs older than macOS 26

On a Mac running anything older than macOS 26, ArtLux played no sound at all, and nothing said why: the
audio engine had been built for the newest macOS only. It now runs on every macOS ArtLux itself runs on
(12 and later).

## v0.35.0

### ArtLux is now two apps: ArtLux Show and ArtLux Calibrator

**Read this before you update a machine you calibrate on.**

- **ArtLux Show** builds and runs the show. Your installed ArtLux becomes ArtLux Show when it updates,
  in the same folder, with the same settings, recent projects and preferences.
- **ArtLux Calibrator** aligns the projectors. It is a **separate download**: ArtLux Show no longer
  contains the calibration workbench. Install it on the machine you calibrate with, and on a show
  machine that recalibrates on a schedule.
- Both open **the same project file**. **File ▸ Open in ArtLux Calibrator…** in the Show, and
  **File ▸ Open in ArtLux Show…** in the Calibrator, save the project and switch apps. Only one of the
  two runs at a time, because only one may drive the projectors.
- **Playing a calibration does not need the Calibrator.** ArtLux Show plays a calibrated rig, live or
  from a calibration file, exactly as before.
- A scheduled recalibration now hands the machine to ArtLux Calibrator and back to the Show.
- The **Launcher** (update it to 0.1.4) installs, updates and opens both apps.

See [ArtLux Calibrator](docs/user-guide/19-artlux-calibrator.md) and
[the Launcher](docs/LAUNCHER.md#install).

### When a calibration file is older than the calibration, the Calibrator offers to update it

Handing a project back to ArtLux Show checks the calibration file the show plays from. If you have
calibrated or blended since it was exported, ArtLux Calibrator offers to export it again, replacing the
file, before it hands over.

### Choose the calibration file for each projector

Calibration files can now be loaded side by side, and each projector can take its region from any of
them, or none, instead of all of them coming from one file. See
[Calibration ▸ Per projector](docs/user-guide/10-calibration.md#per-projector--which-part-of-which-file).

### Fixes

- A "Save before closing?" question left open for more than four seconds no longer closes the window
  anyway and loses the unsaved work.

### Calibration code loads only when you calibrate

A show no longer loads the calibration engine (OpenCV) or the calibration wizards at startup. They
load the first time you use them — opening the Calibration workbench, solving a rig blend, measuring
gamma with a camera, or a scheduled recalibration. Playing a calibrated rig, live or from a
calibration file, works exactly as before. The startup screen now says the calibration engine is
*present* rather than *loaded*, until it is used.

## v0.34.2

### After a graphics driver reset, the editor comes back by itself

A graphics driver reset could stop the editor's own process. The editor window stayed on screen but no
longer answered, every projector output waited for it forever, and an error box (*"A JavaScript error
occurred in the main process — Render frame was disposed…"*) could freeze the whole app.

There is no error box any more. The editor now loads again by itself about a second later, reopens the
last project you opened or saved, and the outputs reconnect. A message says what happened; changes
since your last save are lost. If it stops three times in five minutes it opens in Safe Mode, and a
fourth stop ends the reloading and asks you instead. Each stop is written to the machine log.

See [the watchdog page](docs/WATCHDOG.md#when-the-editors-own-process-stops).

## v0.34.1

### Saving in Blender no longer turns calibrated projectors black

With projectors on live calibration, saving the venue's `.blend` file turned them black, and they stayed
black until ArtLux was restarted. The 3D view also lost the model for a moment and logged an error on
every save. Projectors now keep playing through a save, and switch to the updated venue when it is ready.

## v0.34.0

### Import a Blender file directly

**3D Scene ▸ add model** now takes a `.blend` file. Blender runs in the background to convert it, so
it must be installed on the machine; ArtLux finds the newest version, or set its path in
**Preferences ▸ Blender**. Save the file in Blender and the venue updates in ArtLux a few seconds
later, on every window, projectors included. The project keeps the converted model as well, so it
still opens on a machine without Blender.

See [3D scene](docs/user-guide/09-3d-scene.md).

### Screens and projectors named in Blender

- An object named `screen…` is a **screen**: it gets its own content binding (a layer, a surface or a
  Program) and stays locked to the model. Its UVs come from Blender.
- A camera named `projector…` is a **projector placed in the venue**. It is drawn in the 3D view,
  reaching the venue, and a Manual calibration can **Start from it**: its lens and position are the
  starting point, and your points correct them against the real room. **Clear points** returns to
  that starting point.

Content on a Blender model is now the right way up, on screens and on the whole model.

### Three calibration templates

New examples to start from: **Manual calibration** (one flat screen, one projector), **Curved
calibration** (a curved screen) and **Multi-projector** (a 6 m curved panorama, two projectors
blended). Each comes with its Blender file and the steps to calibrate it.

See [the examples](examples/README.md).

### A seamless rig blend

**Solve blend** on calibrated projectors now computes each projector's share of the light exactly,
from where every point lands on every projector, and on the GPU. Measured on the two-projector
template, the overlap gives the same light as one projector alone (1.00), with a smooth fade. The fade
gets finer when the overlap is narrow, so a narrow overlap no longer shows bands. The blend inspector
now shows the real total of light at each point; it used to show a correct blend as too bright.

See [Calibration](docs/user-guide/10-calibration.md).

### Calibration files

- **Fixed:** with a calibration file loaded and the venue model in the project, the projectors were
  black. They now play, including video, in the editor and in broadcast.
- **Unload** keeps the live calibration on a machine that has the venue model. It used to return
  every output to its flat warp. Still images and paused video come back too, instead of blank grey.
- A file's blend now plays when imported, and exporting a file no longer fails when the 3D view is
  hidden or at some window widths.

### Other fixes

- A calibrated output was black in a plain launch (without `--calibrate`).
- After a calibration saved the project, the title still said *Unsaved changes*.
- Looking through a projector in the 3D view drew the move tool and the origin marker huge.
- The calibration **Edges** look was garbled.
- A projector window opened late could miss its calibration and show the wrong picture.

## v0.33.13

### New template: an interactive show the room drives

A new example, **Interactive show**, ready to pick from the Launcher's Examples tab: a lobby installation
where visitors choose what plays. Four states (an attract loop, a welcome and two stories), three LiDAR
zones on the floor, a branch, and one rule that returns to the attract loop when the room empties. Every
state has its own Full HD video, a title, and pads painted on the floor; the 3D view shows the room at
real size. A scripted visitor walks the whole show, so it can be tested with no tracker. It comes with a
five-chapter course, and its screenshots now illustrate the user guide's tracking and state-machine
chapters.

See [the example](examples/interactive-show/README.md).

### The 3D view no longer freezes when somebody is tracked

With LiDAR tracking shown in the 3D view, the view could stop drawing for good the moment the first
person was tracked: markers stopped moving, zones stopped lighting up, and a screen in the 3D scene
stayed on the previous state while the show moved on. The outputs and the 2D map were never affected.
It now keeps drawing. The same fix covers the Augmenta and camera-pose overlays.

### "Empty for" works on a zone nobody has entered yet

A trigger rule like *all zones empty for 6 s* (the usual way back to an attract loop) could not fire
until a visitor had stepped into every one of those zones at least once. A zone now counts as empty
from the moment it is watched.

### A screen in the 3D scene shows the whole picture

A 3D screen showing a surface with several tracks (a video with a title over it) could show only a
stretched corner of the picture, so a centred title was missing. It now shows the whole picture.

### The 3D view starts framed on the venue

When the LiDAR zones are shown, the 3D view now opens on the whole room (floor, wall and every trigger
zone) instead of a close-up of the origin.

See [Tracking](docs/user-guide/13-tracking.md).

## v0.33.12

### Broadcast no longer opens a blank show when a project file is missing

If the **project playlist** had an entry whose project file had been deleted, moved, or was on a drive
that wasn't plugged in, starting broadcast switched to that entry anyway. The file couldn't be read, so
the show ran an empty project: no projector windows, nothing on screen, and your own project was gone
too. Broadcast now skips a playlist entry whose file isn't there, keeps the show that is running, and
writes the missing path to the log. It switches as soon as the file is back.

The same applies to a project named at launch: if it can't be read, broadcast opens the last project you
had open instead of an empty one, and the log says which file failed.

See [Show control](docs/SHOW-CONTROL.md).

## v0.33.11

### "Send as NDI" works on a windowed output

Ticking **Send as NDI** on a projector output that runs **in a window** (rather than full screen on a
display) opened the window but never published it on the network — no NDI source appeared, and nothing
said why. A windowed output now sends exactly like a full-screen one, under the name *ArtLux — the
surface's name*.

See [NDI](docs/NDI.md).

## v0.33.10

### Everything comes back after a graphics crash — HAP, text, tracking, the 3D view

v0.33.9 brought the LEDs and the projector outputs back after a graphics crash. Testing every other
kind of content the same way found more that stayed dark for good: **HAP video** (on a surface, on the
timeline and on a projector), **text**, the **LiDAR / Augmenta / camera-pose overlays** and the **3D
view**. All of them now come back by themselves too, as do MP4, shaders, effects, Spout and NDI —
checked through two graphics crashes in a row while the show ran in broadcast mode.

### With Unattended on, a graphics crash no longer restarts the app

The watchdog used to restart the whole app straight after a graphics crash, because nothing came back
on its own. Now everything does, in about half a second while the last picture is held, so a restart
— a cold start of every video and every output — would only make the outage longer. The crash is
written to the watchdog log instead, and the app restarts only if the LEDs have still not come back 15
seconds later.

See [Unattended watchdog](docs/WATCHDOG.md).

## v0.33.9

### A graphics crash no longer freezes the LEDs or blacks out the projectors

When the graphics driver reset or the graphics side of the app crashed (a driver update, a GPU hang,
the GPU running out of memory, waking from sleep), the **LED output froze on one frame for the rest of
the show** and **every projector output went black** — while the app's own readouts (FPS, output rate)
still looked healthy. Now the LEDs come back by themselves in about half a second (also after a second
crash in a row), each projector output reloads itself and shows the picture again, and the editor shows
a red banner while it recovers. A new monitoring value, `artlux_gpu_device_lost`, reads 1 while the
LEDs are holding a frozen frame — alert on it, because the FPS readouts cannot tell you.

v0.33.6 said the show "keeps running through a real graphics crash". That was true of the video
decoders only; the picture reaching the LEDs and the projectors did not come back until this release.

**Still to do:** the **3D view** stays dark after a graphics crash until you reload the window. With
**Unattended** mode on, the app still restarts itself straight away after a graphics crash, as before —
that restart brings back everything, while the in-place recovery is not yet proven for HAP video,
shaders and the tracking overlays.

See [Unattended watchdog](docs/WATCHDOG.md) and [Monitoring](docs/MONITORING.md).

### A project that opens on a lighting take starts straight away

A project whose timeline starts with a recorded or generated **lighting take** waited **15 seconds** at
every open before the show started (the log said an item "never became ready" with no name). It now
starts as soon as its content is ready.

### An NDI source that comes online after ArtLux is picked up

If ArtLux started **before** the NDI sender it was set to receive, that surface stayed dark until
ArtLux was restarted. It now keeps looking every two seconds and shows the source as soon as it
appears, so the order the machines start in no longer matters.

See [NDI](docs/NDI.md).

### A restart keeps the profile it was started with

A watchdog or playlist restart of an ArtLux started with `--user-data-dir` (a second profile) came
back on the default profile. It now keeps the profile.

## v0.33.8

### MP4 video no longer flickers in a show that switches between states

In a project with several **states**, an MP4 clip could flicker while a state played: every quarter of a
second the picture dropped for a frame or two and the **previous state's last picture** flashed in its
place. It happened when states share a track — a state captured from another one keeps its tracks —
and each plays a different file on it, because getting the next states ready took over the decoder the
playing state was reading. Preparing the next states now leaves a playing track alone.

**A state change between such states can land a few frames late** (about 50–150 ms, longer for very
large video): the outgoing picture is held while the new file starts. HAP video was never affected.

See [Per-scene timelines](docs/SCENE-TIMELINES.md).

## v0.33.7

### A video or image added with right-click ▸ Add clip is now part of the project

**Right-clicking an empty part of a track ▸ Add clip ▸ Video / Image** and choosing a file only *linked*
to that file where it lay: it never appeared in the **Media** library, the project depended on its
original folder (say, the Desktop), and a show folder copied to another machine arrived with that clip
missing. It also landed as a 5-second clip named "Video" whatever its real length. It now does exactly
what **dragging the file onto the track** does: the file is copied into the project, appears in the
Media library, and the clip is named after it and placed at its real length. Choosing a file that is
already in the project adds the clip without copying it again.

**A clip added that way on an earlier version is still only linked.** Add the file to the track again
(drop it, or choose it from Add clip), then delete the old clip, to bring it into the project.

See [The timeline](docs/TIMELINE.md).

## v0.33.6

### A graphics-driver reset no longer closes the editor

If the graphics driver reset, or the graphics side of the app crashed, while an **MP4 played on a
surface**, the editor froze and then **closed itself within about five seconds**, taking every output
with it. An MP4 clip on the timeline froze instead, until the next loop or scrub. The video now **holds
its last frame and carries on** from the nearest keyframe — measured at well under a tenth of a second
after a failure — and the show keeps running through a real graphics crash. A clip that keeps failing
is retried every few seconds instead of hammering the graphics card, and the machine log says so.

See [Video codecs](docs/CODECS.md).

### MP4 clips open in a fraction of a second and use far less memory

An MP4 used to be **loaded whole into memory, up to three times over** — a 1.36 GB clip on a surface and
a timeline track held about 4 GB, and the show waited about 4 s before it could start. MP4 clips are now
**read from disk as they play**: the show starts in **0.3 s** on that same clip, and each clip keeps at
most a few hundred MB in memory however long it is.

**What this asks of the machine:** the media must sit on a drive that keeps up with the clip's bitrate.
Any SSD does, many times over; a slow network share or USB stick may not, and shows up as video that
holds its frame. **Copy show media to a local SSD.**

See [Video codecs](docs/CODECS.md).

### Projector outputs survive the editor reloading

After the editor reloaded — **View ▸ Reload**, **Ctrl+R**, or the reload the app does to recover from
its own crash — **every projector output went to "Waiting for the main window…" and stayed there** until
it was switched off and on again. In a broadcast show, recovering from a fault could leave a dark wall.
Outputs now **reconnect by themselves**: the picture holds its last frame for a fraction of a second and
carries on, with no caption.

See [Unattended operation](docs/WATCHDOG.md).

### Video surfaces keep playing after a bake

After **baking** a surface, every **video surface** (MP4, HAP or other video) **stayed paused** — sitting on
one frame while the timeline kept playing — until play/pause was pressed. Surfaces now carry on in the
state they were in before the bake: playing if they were playing, paused if they were paused.

See [Baking](docs/BAKE.md).

### MP4 filmstrips show the right picture

The pictures along an MP4 clip on the timeline could come from a **neighbouring moment** of the clip, or
not appear at all. Each one is now **the exact frame at that point**. Making one uses the same video
hardware the show plays from, so while the timeline plays they wait, and they **fill in a few seconds
after you stop**. They are kept with the project, so the next time it opens they are already there.
Pictures saved by older versions are made again once.

A **missing or unreadable MP4** in the project no longer stops the filmstrips and library pictures of
**every other MP4** for the rest of the session.

See [Video codecs](docs/CODECS.md).

## v0.33.5

### The 3D view no longer goes black when the floor is reflective

Ticking **Reflective floor** in **Venue & Rig ▸ Lighting** made the **whole 3D view go black**: no grid,
no models, no LEDs, and no error on screen. The reflective floor was built for the older graphics path
and crashed on every frame on the newer one, which the 3D view uses by default. The option is
**removed**. A project saved with it switched on opens normally; the setting is simply ignored.

### Glow (bloom) is removed

**Glow (bloom)** is gone from the Lighting section. It only ever worked on the older graphics path, so
on a show machine the switch did nothing. Projects that had it on open unchanged.

### Grid numbers lie on the floor, along their lines

The numbers on the 3D floor used to float over the picture as flat screen text: they stood across the
lines they measured, and they showed **through screens and models** standing in front of them. They are
now **painted on the floor**, running along the X and Z lines in the floor's perspective, turning round
when you move the camera to the other side so they always read the right way, and **hidden by anything
in front of them**, just like the grid.

They now show **whole metres only**, as plain numbers: `1`, `2`, `-3`, with no unit. A line between two
whole metres carries no number. They read best from above; very close to the floor, flat text gets thin.

See [The 3D scene](docs/user-guide/09-3d-scene.md).

## v0.33.4

### A live Spout input no longer wears the app down

A **Spout input left running for a long time** — about an hour — could end with the **3D view frozen
and white** and **HAP videos on the timeline stopped**, while the rest of the app still answered
clicks. It happened in a show whose timeline had reached its end while the Spout input kept running.

Every Spout frame left a small piece of graphics memory behind, and nothing ever gave it back. After
enough frames the graphics side of the app gave out, and the 3D view and video decoding went with it.
Measured on a test bench, the leftovers grew by one per frame, about sixty a second; with the fix
they stay level however long the input runs.

**Update any machine that runs Spout for long shows.** On an older version, quitting and restarting
the app clears it. **NDI inputs were checked for the same problem and do not have it.**

See [Spout ▸ After a long run](docs/SPOUT.md#after-a-long-run-the-3d-view-went-white-and-videos-stopped),
which also says how to confirm the fix on a machine with Task Manager.

## v0.33.3

### The tablet remote can no longer go silently dead

A phone or tablet could stop receiving updates from the show for good — states added or deleted in the
app never appeared, and its buttons did nothing — while the only sign was a small **red dot**. It
happened when the app no longer recognised the device: it had been kicked, the pairings had been
reset, or it had been paired with another machine at the same address. Reloading the page did not
help, and scanning the QR code again did not either, because the page kept its old login.

Now the remote **says what is wrong, in words, and recovers**:

- **No longer paired:** opening the QR link pairs it again in one step; otherwise the PIN screen
  appears and says *"This device is no longer paired with the app"*.
- **Connection lost:** the top of the screen reads **"Not connected — retrying…"** and the remote
  catches up by itself when it comes back, including after the phone has been locked.
- **A tap that did not arrive** shows **"Not delivered — no connection to the app"** instead of doing
  nothing.

A **kicked** tablet stays out: it lands on the PIN screen and does not pair itself back.

### One QR code per network

On a machine with more than one network — Wi-Fi and Ethernet, or a **VPN** — the Show Control panel
showed a single QR code for whichever network Windows listed first, which could be one no tablet in
the room could reach. It now shows **a QR code for each network, labelled with its name**. VPN and
virtual-machine adapters are listed last, folded away; Preferences ▸ Show Control lists the same
addresses by name.

See [Show Control ▸ When the tablet stops updating](docs/SHOW-CONTROL.md#when-the-tablet-stops-updating).

## v0.33.2

### Still images on projector outputs no longer wear the editor down

A show with a **still image on a track sent to a projector output** — two 4K photos on two outputs,
say — could take the editor down: the interface went **black** and every output showed **"Waiting
for the main window…"**. It happened on a venue machine, and it reproduces: with two photos on two
outputs the editor fell from 30 to **6 frames per second** at once, and with a video playing beside a
photo the GPU reset after about four minutes and the outputs lost their picture.

The cause was that a picture that never changes was treated like video. Each output was sent a fresh
full-size copy of its image about thirty times a second, and each output window uploaded it to the
GPU again every time — roughly 1 GB a second per output, for nothing.

Now a still image is **sent to its output once**. On the same two-photo show the editor holds **30
frames per second** with nothing blocked, memory stays flat, and both outputs keep their picture.
Fades still play: while a clip fades the output is updated every frame, and once it is fully on it
goes back to costing nothing. Video, cameras, effects and blended track stacks are sent as before.

Also, an output now tells the editor when it has received each picture, and the editor waits for that
before sending the next one, so a window that falls behind can no longer cause pictures to pile up in
memory.

## v0.33.1

### One door for adding a track, and a right-click that answers everywhere

Every kind of track now comes from **one menu**: the caret beside **+ Track** on the timeline toolbar,
which never scrolls away. It replaces the **+ Automation / + OSC / + Audio / + Bed / + Colour** row
that used to sit at the bottom of the lanes, where every track you added pushed it further out of
sight and five labels had to share a 188px column.

**Right-click anywhere on the timeline** opens the same menu at the pointer — a track header, an
automation or OSC curve, a colour row, an audio lane, the empty space below the last track. Before,
only the narrow header column answered, so on most of the timeline a right-click did nothing at all.
A **video lane's empty body** still offers the clip sources first, because there the gesture means
*add a clip here, at this time*; **Add a track ▸** sits underneath them.

An entry that cannot be used right now is **greyed with the reason** instead of disappearing —
*"Colour — no light group yet (make one in Venue & Rig)"* — so what you are looking for is never
simply absent.

Fixed: the clip-source picker was taller than the space it reserved for itself, so when opened from a
lane near the bottom of the screen its lower half was cut off. It now fits, and scrolls if it cannot.

## v0.33.0

### OSC tracks: the timeline can drive other devices

A new kind of timeline lane sends its value out over the network as **OSC** instead of changing
anything inside ArtLux. Use it to switch an LED or a relay on an **Arduino with an Ethernet shield**,
or to send cues to another computer or a console, on the same timeline as the show.

Click **+ OSC** under the timeline's lanes. Each track has its own settings:

- **Address**: what the receiver listens for, e.g. `/led`.
- **Type**: `bool` (on/off), `int` (a whole number, e.g. 0–255 for a dimmer) or `float`.
- **Destinations**: one or more `IP:port`. **Every destination gets every message**, so one track can
  drive one board or ten. An address ending in `.255` reaches every device on that network at once.

You draw the curve like any automation lane, with hold keys for on/off cues and linear or bezier keys
for fades. It sends whenever the value changes: during playback, while you scrub, and from a scene's
timeline or the global one. A fast fade is limited to **30 messages a second** (adjustable) and always
lands on its final value. **Re-send every** repeats the current value so a board that rebooted catches
up. Switching a track off stops it sending, and the device keeps its last value.

**When a board does nothing, the track helps you find out why.**

- The lane shows how many messages it has **sent**.
- **Send now** sends the current value again.
- **Test** buttons send a value immediately, even with the track off.
- Under each destination, the settings show what the computer saw when it tried to send there.
  `EHOSTUNREACH` means no network card on this PC is on that board's address range, the usual
  first-day problem on a direct cable. A warning says so before you even send.

A new track points at ArtLux itself, so with OSC receive on you can watch it in **View ▸ OSC Monitor**
before any hardware is plugged in.

### A tutorial: OSC → Arduino

**Help ▸ Docs & Tutorials** has a new four-chapter tutorial with two example projects and two Arduino
sketches, printed in full on the page:

1. See the messages with no hardware.
2. One board on a cable: wiring, giving the PC a fixed IP address, `ping`.
3. Several boards: one sketch, a number per board, which also gives each board its own MAC address.
   Two boards with the same MAC knock each other off the network.
4. A step-by-step checklist for when nothing happens.

### Fixed

- A link in the Docs browser to a file that is not a page, such as an Arduino sketch, did nothing.
  It now shows the file in its folder.

## v0.32.0

### Colour is one thing again

A light's colour used to be three or four separate rows on the timeline — Red, Green, Blue, White —
each an identical grey curve, with nothing on screen telling you what they added up to. The fixture
track now leads its COLOUR section with a single **Colour** row.

- A **live swatch** shows what the fixture is making right now, following the rig as it changes.
- The **strip** along the lane is the colour over time, drawn with the same maths that plays it.
- A **diamond** is a colour key: drag it to move it, click it to edit and jump there, double-click the
  strip to add one. The emitter rows stay underneath for trimming a channel by hand.

**The control is the fixture's own.** A head with red, green and blue gets a picker; a **tuneable
white** head gets Warm ↔ Cold and no hue at all, because it cannot make one; a **colour wheel** head
gets its slots; a fixture with no colour channel has no row. Under the picker you can see what each
emitter will actually be driven at, and if a colour is beyond what the fixture can reach it shows you
the nearest one it *can* make, beside the one you asked for.

### Fades that go where you meant

Every colour key carries two separate choices. **Ease** is how fast the fade moves — linear, hold or
bezier. **Path** is which colours it moves *through*: **oklab** changes at the most even rate and is
the default, **hsv** travels round the wheel for a chase, and **rgb** goes in a straight line, which
washes opposite colours out through white on the way.

**Bezier is now a curve you can shape.** Select a key on any automation lane — colour, pan, dimmer,
audio, anything — and drag its two handles. Until now `bezier` was a single fixed S-shape with no way
to alter it. A double-click resets a handle.

**A pose key can be eased too.** The clip inspector carries an Ease on the selected key. That setting
has existed and worked for a long time and nothing could ever set it, so every authored look eased
linearly whether you wanted it or not.

### One colour across a group

**+ Colour** at the bottom of the timeline colours a whole group with one lane. The row carries a
**phase**: `0` is unison, `0.2` walks the colour along the group a fifth of a second per head, and a
negative phase runs the chase backwards. It is the same spread a lighting clip uses.

A **mixed group is fine** — three RGBW washes and a tuneable-white key light together get the richest
control any of them can use, and each head then makes the colour its own way.

### Named colours

Save a colour to the project under a name — the house red, the gel everything matches — and keys
**follow** it. Retune the colour once and every key using it retunes with it. **Detach** copies it
onto one key so editing that key stops affecting the others. A key whose named colour has been deleted
is drawn hollow and drives nothing, rather than quietly playing something else.

### A light remembers its whole colour now

Recording a busk or storing a pose used to keep only red, green and blue. On a **tuneable-white** rig
that meant a recorded look came back with no colour in it at all, and on an **RGBW** head it was worse
than missing: `red` was stored as the *blended* value, so playing it back lit the wrong emitters at
the wrong levels. Takes and poses now carry **white, cold white, warm white, amber, UV, lime, indigo
and colour temperature**.

Takes recorded before this update replay exactly as they did — re-record one if you want it to carry
the extra channels.

### Fixes

- **Automation on a moving light was dead in show mode.** Curves aimed at a fixture's channels never
  ran in `--broadcast` or headless — the whole show, silently. They self-healed in the editor the
  moment you touched anything, which is why nobody saw it. **If you run unattended shows with
  automation on moving lights, this is the reason to take this update.**
- The Colour row says **▲ N shadowed** when a curve on a single channel is overriding it, names the
  channel, and offers to take it back. The emitter rows read **▲ Colour** while the Colour row is
  driving them, so a row that never moves tells you why.
- Two **Generic** fixtures added to the library, built from hand-written GDTF files: **Dimmer 1ch**
  and **RGBW 4ch**, plus **CW-WW 2ch** for tuneable white.

## v0.32.0

### Colour is one thing again

A light's colour used to be three or four separate rows on the timeline — Red, Green, Blue, White —
each an identical grey curve, with nothing on screen telling you what they added up to. The fixture
track now leads its COLOUR section with a single **Colour** row.

- A **live swatch** shows what the fixture is making right now, following the rig as it changes.
- The **strip** along the lane is the colour over time, drawn with the same maths that plays it.
- A **diamond** is a colour key: drag it to move it, click it to edit and jump there, double-click the
  strip to add one. The emitter rows stay underneath for trimming a channel by hand.

**The control is the fixture's own.** A head with red, green and blue gets a picker; a **tuneable
white** head gets Warm ↔ Cold and no hue at all, because it cannot make one; a **colour wheel** head
gets its slots; a fixture with no colour channel has no row. Under the picker you can see what each
emitter will actually be driven at, and if a colour is beyond what the fixture can reach it shows you
the nearest one it *can* make, beside the one you asked for.

### Fades that go where you meant

Every colour key carries two separate choices. **Ease** is how fast the fade moves — linear, hold or
bezier. **Path** is which colours it moves *through*: **oklab** changes at the most even rate and is
the default, **hsv** travels round the wheel for a chase, and **rgb** goes in a straight line, which
washes opposite colours out through white on the way.

**Bezier is now a curve you can shape.** Select a key on any automation lane — colour, pan, dimmer,
audio, anything — and drag its two handles. Until now `bezier` was a single fixed S-shape with no way
to alter it. A double-click resets a handle.

**A pose key can be eased too.** The clip inspector carries an Ease on the selected key. That setting
has existed and worked for a long time and nothing could ever set it, so every authored look eased
linearly whether you wanted it or not.

### One colour across a group

**+ Colour** at the bottom of the timeline colours a whole group with one lane. The row carries a
**phase**: `0` is unison, `0.2` walks the colour along the group a fifth of a second per head, and a
negative phase runs the chase backwards. It is the same spread a lighting clip uses.

A **mixed group is fine** — three RGBW washes and a tuneable-white key light together get the richest
control any of them can use, and each head then makes the colour its own way.

### Named colours

Save a colour to the project under a name — the house red, the gel everything matches — and keys
**follow** it. Retune the colour once and every key using it retunes with it. **Detach** copies it
onto one key so editing that key stops affecting the others. A key whose named colour has been deleted
is drawn hollow and drives nothing, rather than quietly playing something else.

### A light remembers its whole colour now

Recording a busk or storing a pose used to keep only red, green and blue. On a **tuneable-white** rig
that meant a recorded look came back with no colour in it at all, and on an **RGBW** head it was worse
than missing: `red` was stored as the *blended* value, so playing it back lit the wrong emitters at
the wrong levels. Takes and poses now carry **white, cold white, warm white, amber, UV, lime, indigo
and colour temperature**.

Takes recorded before this update replay exactly as they did — re-record one if you want it to carry
the extra channels.

### Fixes

- **Automation on a moving light was dead in show mode.** Curves aimed at a fixture's channels never
  ran in `--broadcast` or headless — the whole show, silently. They self-healed in the editor the
  moment you touched anything, which is why nobody saw it. **If you run unattended shows with
  automation on moving lights, this is the reason to take this update.**
- The Colour row says **▲ N shadowed** when a curve on a single channel is overriding it, names the
  channel, and offers to take it back. The emitter rows read **▲ Colour** while the Colour row is
  driving them, so a row that never moves tells you why.
- Two **Generic** fixtures added to the library, built from hand-written GDTF files: **Dimmer 1ch**
  and **RGBW 4ch**, plus **CW-WW 2ch** for tuneable white.


## v0.31.1

### Shaders that react to people

The shader node editor has a new **Tracking** category. A shader can now read the **people** the LiDAR
is tracking — the same visitors the trigger zones count, with two leg blobs already merged into one
person — on the **floor**, the **wall** or the combined zone, chosen on each node.

- **Person** — one visitor by index: where they are, which way they are walking, how fast, how long
  they have been there. A person keeps their index while they are tracked, so nobody jumps when
  someone else leaves.
- **Nearest person** — for every pixel, the closest visitor: distance, their own space, the way out
  from them, and a glow that adds everyone up. One node draws something on **everybody**.
- **Person space** — the picture seen by one visitor, pointing where they walk.
- **People count** — how many are on that surface.
- Two new help patches under **Examples**: **7 · A circle for every person** (a ring on each visitor,
  with a dot showing which way they walk) and **8 · People are particle emitters** (sparks thrown out
  by each visitor, drifting away and fading, leaving a trail as they move).
- **Walking direction** is measured once someone has walked about 40 cm and is **held** when they stop.
  It needs *Merge people (2 blobs → 1)* switched on.
- A shader that reads people **keeps reacting while the show is paused**, and works on projector
  outputs as well as in the editor.

⚠ Tested against simulated visitors, not yet at the venue: the walking-direction thresholds are to be
tuned on site.

### Give a surface its shape

**Transform ▸ Aspect** locks a surface to **16:9, 16:10, 4:3, 21:9 or 1:1**, in **landscape or
portrait**. Choose the ratio of the screen or projector the surface goes to, and a shader, text or
generative look is drawn at the real shape instead of being stretched.

- The surface reshapes about its centre, keeping its longer side. Portrait stands it on its end.
- Typing a **Width** moves the **Height** with it; the corner handle keeps the shape too.
- Dropping an image or video on a locked surface **no longer refits it** to the media — the media fills
  the shape you chose.
- **Free** removes the lock. Existing projects open unchanged.
- The Tracking nodes follow the surface's shape, so circles and particles stay round.

### Sharing shaders

The Shaders guide now says where your **effect library** and **saved subpatches** live on disk, and what
travels with a project: sharing a project carries every shader it uses, graph included — the library is
only needed for effects you want to reuse elsewhere.

## v0.31.0

### Scheduling you can actually use from a tablet

The tablet remote's scheduling was, in the owner's words, *"very confusing and not simple to use"* — and
part of that was the page itself fighting back: it rebuilt the form under your finger every five
seconds, and on the Control tab it snapped the scroll back to the top twice a second, so anything below
the fold could not be reached. Both are gone. A page now repaints only when something it actually shows
has changed, never while a field has focus and never while a confirm sheet is open.

- **Daily · Weekly · Once on a date.** A show can be booked for one evening — *the gala on the 20th* —
  which was not possible before at all. A one-off that has run is dimmed and marked *already ran*, and
  never fires again.
- **Every entry is editable**, on the tablet and in the app. Moving 18:00 to 18:30 is one edit, not a
  delete and a rebuild. Delete lives inside the editor, so a stray tap cannot remove a scheduled show.
- **The header says what is on now and what is next**, with the day spelled out (*today 18:00*,
  *Mon 09:00*, *2026-09-19 20:00*).
- Existing schedules carry over unchanged — no project migration.

### Every project on the machine, found

Point the remote at the top of your shows folder and it finds every project **in its subfolders too**,
loose `.artlux` files and portable project folders alike, with the subfolder shown so four shows all
called *Main* stay tellable apart. The list arrives with the page — no path to retype on a touch
keyboard. The walk stops at six levels or 500 projects, and says so when it does.

### Stop or restart the show from the room

A broadcast install has no window, and the tray and `Ctrl/Cmd+Shift+Q` both need somebody at the
machine. The tablet's **Control tab ▸ This machine** now has **Restart the app** (fresh process, same
mode, same project — the remote recovery for a wedged show) and **Shut down**. Both ask first, and both
respect the operator **Lock**.

The per-column fire tiles are gone from the Control tab. Firing a column still works over OSC and from
a scheduled entry.

### Closing the app puts the rig out

⚠ **Behaviour change.** Art-Net and sACN nodes hold the last level they were sent, so quitting used to
leave a venue lit at whatever was on screen — with no app running to fix it. Any **deliberate quit**
(tray, `Ctrl/Cmd+Shift+Q`, closing the window, the remote's *Shut down*) now sends one all-zero frame
over the whole patch first, USB-DMX included. A relaunch — a playlist switch, a watchdog self-heal —
does not: holding the look for the second or two it takes beats blinking the rig to black and back.

### A deliberate quit stays quit

⚠ **Behaviour change for unattended installs.** With the watchdog's Scheduled Task installed, quitting
ArtLux on purpose was silently undone about a minute later — from the operator's chair, the app
refused to close. A deliberate quit now tells the supervisor to stand down. Crash recovery is
untouched.

**This survives a reboot:** a machine that was shut down stays dark until someone starts ArtLux on it,
and starting it is what re-arms the automatic recovery. The watchdog log records the stop and
when, so a dark install reads as *stopped at 19:04*, not as a machine that died.

### Baking: a silent soundtrack says why

A ticked *render the show's sound* and a silent MP4 looked exactly like a broken encoder. The Bake
panel now names the tracks whose sound will not reach the file — usually a muted track audio strip —
before you render, and reports a silent soundtrack after, measured from what was actually encoded.

## v0.30.0

### Baking — pre-render an expensive surface to video

Some content costs more GPU per frame than a machine can hold at a steady rate: a shader graph, several
4K tracks stacked, type over video. **Surfaces ▸ Bake** renders that surface once, off the clock, to
an MP4 the show then plays back as an ordinary cheap video decode.

The render is *non-realtime*, and that is the whole point. It takes as long per frame as the decoders
and the GPU need, so the result is identical whether a frame took four milliseconds or four seconds.

**It bakes the scene that is live right now**, at the range your in/out points already describe, on the
clock that surface actually rides — the bound document's playhead for a surface fed by tracks, the
show clock for a shader or type. The panel says which, because reading the wrong one gives a
plausible-looking range that renders the wrong part of the show.

Frame rate and size follow the **material**, not the ruler. A 25 fps document showing 50p clips really
does put 50 distinct pictures a second on a wall, so the panel surveys every source the range touches
and matches the highest rate when the rates are multiples — lossless for all of them, where a lower
rate would throw away frames permanently. Mixed rates that are not multiples are reported rather than
papered over. Size follows the largest native frame in the range, not whichever clip happens to sit
under the playhead.

**Keep with the project** writes straight into the project's `assets/video` with no dialog, so the
render travels with the show and *Collect Assets* finds it. The filename carries its own provenance,
because a render outlives the thing it was made from:

```
tide__Finale__Wall__0-40s_25fps_playhead.mp4
```

### Transparency

A surface is often not opaque — type over video, a shader with alpha — and without transparency the
see-through parts render black over whatever is beneath. **Keep transparency** handles it, and the panel
detects whether you need it rather than making you guess, so it stays off when it would only cost a
second decoder for nothing.

### Sound

Rendered through the **real audio graph** — the same insert chains, the same ambisonic encode, the same
HRTF or speaker decode the venue hears. There is no second mixer to drift from the first. The audio
device is released while a render runs, so the room goes quiet until it finishes; that is correct, but
worth knowing before you wonder why.

### What a bake never contains

**Nothing the projector does to put the picture on a wall.** Corner-pin, Bézier warp, soft-edge blend,
gamma, calibration and NVAPI scanout all stay live and apply to the baked file exactly as they applied
to the original.

That is deliberate twice over: baking the warp in would apply it **twice** at show time, and it would
mean every re-calibration silently invalidated every render. As it is, you can re-align, re-blend and
re-solve a projector after baking and the render stays correct.

### It steps aside by itself

Edit the shader (or the tracks, or the text) and the bake marks itself stale and the live content comes
back — the original was never touched. **Use live** stops playing the file without discarding it;
**Forget** drops the binding and leaves the file on disk. Refusals are sentences, not a greyed-out
button: a live source, a slice, a soloed track elsewhere, a surface naming no tracks, a format whose
decoder cannot answer an exact frame.

### Wait for the destination to have a picture

A state-machine transition can now hold its cut until the incoming scene has decoded enough to show —
a buffer, not just a first frame. It was implemented in the engine and had no control anywhere, so in
practice it was off in every project that has ever run. Off by default: in front of an operator a GO
that silently hesitates reads as a broken button, so it is the unattended installation this is for.

## v0.29.0

### Text on a surface

A show can say things now. There was no way to put words on a wall — every `fillText` in the app was
chrome or a tracking overlay — so a title, a performer's name, a countdown or a credit had nothing.
**Content ▸ Text** types copy straight onto a surface: fixtures sample it, projectors show it, a 3D
venue mesh wears it, and a timeline clip can carry it.

Set the font, weight, size, line height, tracking, alignment, colour and an outline. **Justify** sets a
block flush to both edges and turns wrapping on with it, because justifying lines whose length you
chose would only stretch them across the surface. The last line of each paragraph stays flush, never
stretched. Lay the copy out in a **text box** rather than the whole surface when a wall carries more
than one thing, and anchor it top, middle or bottom.

Accents, ligatures and non-Latin scripts are simply correct — `Chœur`, `APRÈS`, `光の海` — because the
type is shaped by the same engine that draws the rest of the app.

> **If the show leaves this computer, carry the font.** Naming a family uses one installed on *this*
> machine; the venue machine may not have it and will quietly draw something else. **Carry it ▸
> Import…** copies the file into the project, where it travels with the folder and Collect Assets
> consolidates it. It is one click, and it is the difference between the wall reading as designed and
> the wall reading in Arial.

Each projector draws the type at its **own** resolution rather than being sent a picture, which is
where a letter's edge stops showing a resolution limit on a large output.

### The 3D floor is a ruler

Nothing in the 3D viewport said where `(0, 0, 0)` was or how big a metre was, so an imported model had
no judgeable scale — a `.glb` arrives at whatever unit its exporter used, and there was nothing to
compare it against. The floor grid now re-steps as you zoom and carries metre numbers lying along the
axes in perspective; three coloured arms mark the world origin and are exactly **one grid cell long**,
so they are a ruler you can hold against anything. Drop a model in, look at it against the floor, and
use **Fit** if it came in wrong.

Grid and Grid numbers are no longer part of a scene's look, so turning them off for a client
screenshot survives a cue.

### A surface can stack timeline tracks

A surface could show one track, or the whole timeline, and nothing in between — so "this video with
that title over it" was only expressible if every surface wanted the same pair, and with two outputs
carrying different content it was not expressible at all. **Content ▸ Layer** is now a checklist: tick
one and nothing changes, tick several and the surface composites them, honouring each track's own
opacity and blend mode. Output One can stack *Bed A + Title A* while Output Two stacks *Bed B + Title B*.

### Fades on picture clips

Drag the square in either top corner of a video or text clip inwards — the same handle, gesture and
shading as a fade on an audio clip, because it is the same idea. A clip's own **opacity** now applies
too, and the two multiply.

### Fixed

- **A surface's opacity never reached the projector.** It has always applied to the LEDs, the 2D stage
  and the 3D scene, and nothing in the projector path read it — so a surface dimmed, or faded out by a
  cue, played at full on the one output an audience is looking at. Fixed on all three output paths,
  including calibrated ones.
- **MediaPipe and Augmenta surfaces rendered black on any projector.** Both plugins already streamed
  their snapshots to projector windows; only the two sets that classify content never learned the names.
- **Content on a 3D venue mesh could be upside down** on the WebGPU backend — a flip compensation
  written for WebGL, which does not apply there.
- **Zoom to fit did not fit.** It borrowed the wheel's zoom floor, which capped what could fit at about
  2½ minutes in a docked drawer. It also left the view where it was, so content could be correctly
  sized and still off screen.
- **A clip's parameters were unreachable.** The timeline's clip inspector had no height limit inside a
  drawer, so anything past the first few controls ran off the bottom — present, rendered, and
  impossible to see.
- A still content source is no longer re-uploaded and re-encoded every tick to produce an identical
  frame.

## v0.28.0

### A show can be copied out of another project

There was no way to reuse work between projects. A state machine built in one show, the scenes it
drives, the cue bank beside it — all of it could only be rebuilt by hand, or the whole file copied and
edited down. **File ▸ Import from Project…** (also on the Mapping and Show Machine ribbons, Ctrl+K and
F1) reads a second `.artlux` and copies the parts you tick into the open show.

The unit you pick is small; what it carries is not. A state names a scene, and a scene is a full look
snapshot owning its own surfaces, fixtures, 3D snapshot and timeline — which owns clips, markers, takes,
pose sequences, automation and its own audio, and reaches out to the project's groups, lighting poses
and tracking zones. So the dialog's report, not its checkbox list, is the part to read: it names the
whole closure, every rename, and everything it is about to drop, **before** you commit.

**The source project is read, never opened.** Nothing about it changes, and — the part that took the
most care — nothing about the show you already have changes either. Opening a project rebuilds the list
of media the app is allowed to read; doing that while peeking would have revoked the open show's own
media mid-session, and a refused file is indistinguishable from one that will not decode. An image
would simply have stopped appearing.

**Names change on purpose.** Import a scene called `Ember` into a project that already has one and it
arrives as `Ember 1`. Scene recall matches on id and then falls back on **name**, so two scenes sharing
a name answer each other's cues.

**Two ways to meet your rig.** *Append* brings the other project's surfaces and fixtures along, added
after yours so nothing already patched changes address. *Map* adds no rig at all and binds the imported
looks onto the fixtures you already have — by name first, then by position among fixtures of the same
profile and LED count. Anything with no counterpart is **listed by name** before you commit, and its
look is not imported.

**Take one state or the whole graph.** A transition comes across only when both of the states it joins
do, so lifting one state out of a ring gives you the node and its look with no edges, and the report
says how many were left behind. An edge with one end missing would sit in the graph looking correctly
wired and either never fire or fire into nothing.

Media is copied into your project so the result stays portable — identical files are not duplicated,
and a same-named but different file is kept separately, compared byte for byte rather than by name and
size. The whole import is **one undo**, with the exception the dialog states: copied media and imported
poses stay.

### Fixed on the way past

- **The project file's field list was the save function, not the type.** `ProjectData` never declared
  `lightingPoses`, although it has always been written and read back. Anything written against the type
  — a merge, a migration, a generator — would have silently dropped the pose library.
- **An imported audio track kept a bus from the project it came from**, routing it to something that is
  not here. It now falls back to the master, and says so.
- **The command palette could not see File-menu actions at all.** *Import Rig*, *Export Rig* and both
  *Collect* actions were unreachable from Ctrl+K; typing their names found nothing.
- `SCENES.md` still said scenes "are not yet portable across project folders", which stopped being true
  some time ago.

## v0.27.2

A venue report — *"the lidar tracks 2 blobs for each person, so I had to put 4 instead of 2 to trigger
a zone that means 2 people"* — and everything that turned out to be behind it.

### Takes copied into a project are no longer invisible

A project folder is portable by design, so people copy recordings into it — off a USB stick, out of a
sync folder, from another machine's session. Every other media type is adopted when that happens; a
`.lblob` take was adopted by **nothing**, and nothing said so. Five venue recordings sat in a project
this way, present on disk and absent from the app, with no message and no way in: a take could only
enter a project by being *recorded* into it.

Opening a project now looks for takes the library does not list, and the **Tracking Takes** panel
offers to add them. The check is a **directory listing, not a read** — a take is several megabytes of
per-frame snapshots and this runs on every open, behind the boot gate — so only the takes you actually
add are parsed, and that is where their name and duration come from.

**They are not adopted automatically, deliberately.** Deleting a take removes it from the library but
leaves the file, so the delete stays recoverable — which makes a stray `.lblob` indistinguishable from
one you threw away. Takes are the most-deleted list in the app; adopting silently would resurrect four
in five on every launch, for ever.

### Every zone in a combination can now carry its own rule

A transition's **LiDAR zone** trigger had two modes, and only one of them could think. **One zone**
offered five rules — enters / leaves / occupied for… / empty for… / at least N people — while a
**Combination** could only ask about bare occupancy. So *"somebody has been in the entrance for 5 s and
the stage is empty"* was not one edge; it was a chain of intermediate states.

Each term now picks its own rule from that same list, with its own seconds or headcount, still with an
optional **NOT**. The change is smaller than it sounds: the rule evaluator always computed all five as
*levels* — `someone enters` is literally "the zone is occupied" — and the combination path was using a
hardcoded subset of a vocabulary that already existed. So **every project on disk means exactly what it
meant before**, and its edge labels are byte-identical; a term with no rule is `is occupied`, which is
what it always was.

Terms read in a different voice inside a combination — `is occupied`, `has N+ people` — because the
firing applies to the **whole sentence**, not to each word: a term is a state of the room, never an
event of its own. Two consequences are now stated where you author them. **NOT is not the opposite
rule** (`NOT (occupied for 5s)` is true when the zone is empty *or* somebody has been there under 5 s,
which is not `empty for 5s`). And a combination is **simultaneous and order-agnostic**, so *"stand here
5 s, then walk over there"* is not expressible as one rule when the visitor leaves the first zone — put
a state between the steps and the graph enforces the order properly.

Two defects fixed alongside. The arm-and-hold memo is keyed by the rule rather than the transition, and
that key did not include the per-term fields — so two edges differing only in a dwell would have shared
one memo and the plain one would have fired **60 times a second** for as long as somebody stood there,
with nothing thrown and two visibly different rules on screen. It is now covered by an invariant.
And the term dots were never live at all: the inspector had no subscription, so having selected a
transition you could walk the room and watch nothing change. They now tick, show the **term's** value
including its NOT, and distinguish "unanswerable" (a zone this scene does not listen to, which makes the
whole rule inert) from merely false.

### A trigger zone counts people, not blobs — and a wall counts hands

Reported from the venue: *"the LiDAR tracks 2 blobs for each person, so I had to put 4 instead of 2 to
trigger a zone that means 2 people."* The people-merge existed and was correct. Four separate things
stood between it and a right answer.

**What a blob means is now a property of the SURFACE.** One venue can need both answers at once: on the
**floor** the tracker paints ~2 blobs per visitor (legs), on the **wall** each blob is a **hand** and a
visitor raises one. A single project-wide *Merge people* flag could not say that — so turning merging on
for the floor was silently merging the wall too, and two people touching near each other became **one**
trigger. Set it per surface on **Trigger Zones**, beside the surface picker: *a blob is* → **part of a
person (merge)** or **one whole thing — a hand**. A hand surface is never merged but is still tracked,
so a hand the sensor loses for a frame does not drop the trigger.

**You can now see the number that decides the merge radius.** The zone map draws a ring around each
person it actually counts and reads `4 blobs → 2 people · closest pair 0.30m / merge 0.80m`, turning
**red** when the closest two blobs are further apart than the radius — the state in which nothing can
merge and the count silently stays doubled. Stand one person on the surface and the gap between their
own two blobs is right there. Previously the radius could only be guessed at from inside the app.

**The show and the screen now count with the same algorithm.** Trigger zones ran a bare spatial merge
while the projector outputs ran that *plus* the predictive tracker (flicker rejection, coasting through
dropouts). On a feed whose blob ids have a ~0.13 s median lifetime that is not a nuance — the number an
operator validated against was not the number the show acted on. Both now read one result computed once
per frame. Two consequences worth knowing: a zone no longer holds forever on a blob the sensor stopped
updating without releasing, and a person is held for up to **0.7 s** after they vanish, which adds to a
zone's exit dwell — lower **Zone exit dwell** if a release feels late.

**And the sensor settings stop riding the look.** *Merge people*, the merge radius, the new per-surface
meaning and the venue-wide zone dwell were captured into every scene snapshot and reassigned on every
GO, so tuning them on-site was undone by the next scene recall — merging back off, every count doubled,
mid-show, with nothing logged. They are the sensor and the room, not the look; they are now project
scope like the zone geometry. This is the same defect that once wiped the zones themselves; the fix
then was written out separately at each site, the sensor fields were added later and reached none of
them, so there is now **one** list and a guard that fails if a site stops using it.

Also: `scripts/lidar-emitter.cjs --pairs` emits each virtual person as two blobs 0.3 m apart, so the
whole chain is testable with no sensor, and `npm run test:people` checks the merge, the radius
boundary, the tracker and the hand case in about a second.

## v0.27.1

Documentation only — no code changed. The docs ship inside the app, so this is a real release: the
in-app Docs Browser, the F1 help search and the built HTML guide all carry what is below.

### The audio chapter described a subsystem two releases old

Three of its statements were not merely stale, they were **wrong in a way that costs time in a room**.

It described a **distance slider** on the positioner pad and told you the centre of the pad was silent.
There is no distance in this engine — the ambisonic encoder takes a bearing and a height and discards
everything else — and the centre of the pad means **omni**: equal in every speaker of any layout. An
operator dragging to the middle for silence got a sound in every box in the building. It listed
`x`/`y`/`z` as the automatable position lanes; the targets have been **Angle** and **Height** for two
releases, so anyone hunting the metres lanes the chapter promised found nothing and no explanation.
And it taught **two containers** when there have been three since 0.26.

Everything 0.27 added to audio was specified in the reference and taught nowhere: the mixer's three
writable lists and what stays read-only in each, a chain and a position authored **on the track**, and
the rule that separates them — chains **stack** (the clip's, then the track's, then the encoder) while
positions **rank** (the clip's own always wins). The tutorials teach it now, including a step where you
aim a track one way and a clip on it the other and hear which one takes.

### ASIO: two pages said the opposite of each other, about a rig-breaking fact

One said ASIO was off by default and WASAPI exclusive was the supported multichannel path. The other
had **measured** it, on a Scarlett 6i6, an hour apart: with the generic driver Windows installs by
itself, WASAPI opens 6 channels; with the manufacturer's own driver it opens **2**, in every mode, and
no setting reverses it. On that hardware ASIO is not a latency tweak — it is the only route to outputs
3 and up, which is why it ships enabled.

The reference now agrees with the measurement, and the answer is also in the **speaker-commissioning
procedure**, at the step where the "Open:" line says 2 and you are standing in the room. That chapter
did not mention ASIO at all, so the one place the failure appears had no route to the fix.

### macOS and Linux had download links and no instructions

Every instruction past the download table was Windows. The macOS build is **ad-hoc signed and not
notarised**, so Gatekeeper blocks it on first launch and says the app is damaged or the developer
cannot be verified — neither of which is true, and neither of which you can act on without being told
to right-click and choose **Open**, once. Now documented, with the quarantine command, the **Local
Network** permission (refusing it leaves a perfectly running app with nothing on the wire, which reads
exactly like a wiring fault), `chmod +x` and FUSE for the AppImage, and the UDP ports no installer
opens on either platform.

### Steps only a developer could follow, presented as step 1

Enabling camera tracking began with `npm run assets:mediapipe`. There is no `package.json` on an
installed ArtLux — and CI stages those assets into every build, so on a real install the step is not
merely impossible, it is unnecessary. It was also offered as the first troubleshooting answer for a
symptom it cannot cause there. The LiDAR emitter **is** packaged, so its path under the app's resources
folder is given; the Augmenta one is **not**, and the page says so instead of naming an absent file.

### Four pages were shipping Cargo layouts to venue techs

A page tagged `usage` is documentation for whoever runs a show, and a page with no audience markers is
declared entirely operator. **WATCHDOG**, **MONITORING**, **LEDMAP** and **LAUNCHER** were tagged
`usage`, carried no markers, and between them contained a Tauri source tree, a release procedure that
bumps a version in five files, `docker compose`, and a verification step that calls
`webContents.forcefullyCrashRenderer()`. All four are now `hybrid` with the seams marked, so the
implementation halves are demoted in search instead of being the first answer an operator gets. They
still ship; only the ranking changes.

### A troubleshooting index, and the network answer NDI was missing

Seven troubleshooting sections were scattered across seven pages, findable only if you already knew
which subsystem was at fault — which is the one thing you do not know at 3 a.m. There is now a
**symptom-first index**: you arrive knowing what you can see, and it routes you to the page that owns
the fix. It holds no answers of its own, deliberately, because the copy that gets updated is the one
next to the feature.

NDI's own troubleshooting covered building the addon and nothing about the commonest venue failure.
Discovery is **mDNS**, mDNS does not route, and a source on another VLAN is invisible however good the
link is. Also there now: IGMP snooping without a querier, the per-profile firewall rule that a
re-plugged switch can strand, why Wi-Fi discovers but will not carry, and the one-second scan window.

### Smaller, and one that was quietly wrong

- Chapter 9's lead figure was the **main-editor screenshot** captioned as the 3D split pane, while the
  correctly-named 3D shot sat unused on disk. Two other captured screenshots were also unreferenced;
  all three are now in the chapters that needed them.
- The keyboard reference calls `Ctrl+Tab` **"Next workspace"**. Since named workspaces landed, a
  workspace is a saved layout and those keys move between **workbenches**. That chapter is generated
  from the shortcut registry, so the label is corrected by a note rather than in the table — the source
  label is a code change, and this release changes none.
- Chapters 15–17 dead-ended at the index instead of continuing the guide's own chain.
- The wheel over the track-name gutter scrolls the track list instead of zooming the time axis.
- 39 menu paths used `→` where the convention is `▸` — a glyph this same prose also uses for data flow,
  so it was doing two jobs. One line had both.
- `SURFACES.md` listed 7 surface content types. There are 14, and the set is open to plugins.
- `CLAUDE.md` asserted that three documentation defects were live in the tree. All three had been fixed
  and replaced by machine checks; it now records which check replaced each, which is the actual
  argument for the gate.
- A new **[DOC-STYLE.md](docs/DOC-STYLE.md)** writes down what none of this had: how a page should read
  at each of the three tiers, grounded in this repo's own good and bad examples.

### How it was checked

Three review agents — one on the code, one on depth, one on tone — then the depth pass run **three
times**, because the second run found four errors the first pass had *introduced*, all of them in the
new style guide, including a grep result asserted without running it. The third run found two rows of
the new troubleshooting index pointing at pages that did not carry the promised fact, and an ASCII
diagram still drawing the retired `x`/`y` axes three paragraphs above the text correcting them.

Every factual claim in this release was verified against the source file that owns it before it was
written down. `npm run verify` covers the rest: 163 invariants, 11 documentation checks, 940 resolving
links, and every fragment in the new index checked by hand — because the link checker resolves files,
not anchors.

## v0.27.0

### The mixer lists every track that is making sound

The Audio Bed called itself the mixer and gave a partial account of the room. Its column listed two
containers -- the bed's tracks, and the bound timeline's, the latter **disabled** with a note sending you
off to the lane gutter. The video layers, which in a scene built out of video are usually every sound in
it, were not listed at all.

Three lists now, all writable. The timeline's tracks stop being read-only: that gate was honest when it
was written and had been stale since a track writer landed. The video layers get a list of their own,
derived, so it holds precisely the layers **contributing** -- a layer whose clips are all silent, switched
off, or still conforming is not drawn. That is the same set the clip inspector can select, so the two
surfaces agree about what exists.

Every track writer now takes its container, and that is the part that would have been a real bug rather
than a missing feature. Gain, mute, solo, name and the shaper all wrote the bed unconditionally -- correct
while the bed was the only editable list, and wrong the instant three containers share one column: a video
layer's mute would have gone to whichever bed track shared its id **in your eye and nothing in the data**.

Clicking a row hands the inspector to that track; selecting a clip hands it back. Both draw the same
controls writing the same fields, so there is no second implementation to drift. A row shows a dot when it
carries a position or a chain, so the column says which tracks are shaped without opening each one.

Two things stay read-only, both for one reason -- one owner per field. A video layer's **name** belongs to
its lane. And only the bed accepts a dropped audio file, because neither other container has clips that can
be minted there: a scene's are placed on its lane, a layer's are derived from its picture.

### Place and shape a whole track, instead of every clip on it

Asked for as a bus: put the FX and the position on the track and have them apply to every clip on it. The
engine cannot have a bus, and the reason is the ambisonics rather than the code -- a spatial source is a
point in a field, so the encoder needs each source's signal **on its own**. Summing a track's clips before
they are encoded destroys exactly that, so a track feeding a true bus could hold no spatial sources at all.

So the chain is authored once and run per clip: the driver appends the track's chain to each clip's own,
nothing is summed, and the engine still only ever sees a clip or the master. Order is the ordinary console
order -- the clip's chain, then the track's, then the encoder. That is acoustically identical here for a
reason the timeline enforces rather than hopes for: one track plays one clip at a time, so exactly one
instance is ever audible. The single audible difference is a reverb or delay **tail**, which stops at a cut
instead of ringing across it.

A position cannot work that way, and that is the one decision worth stating. A chain appends to a chain; a
position cannot be laid over a position, because a source has exactly one place in the field. So the two
**rank** instead:

- the clip has its own position → the clip's wins
- the clip has none → it is encoded where its **track** says

The clip is the more specific statement, which is the same precedence its fx lane already has over its
track's. The other order would have killed the clip's own pad -- a positioner that moves and changes
nothing the moment its track has a position is a control that lies. Instead the inspector says which is in
effect: a clip with no position of its own now reads *"Placed by its track (Video 1) at 90°"* where an
empty positioner used to be, and points at the checkbox that takes the position back.

### Automation reaches a scene's own audio, and a video clip's soundtrack

An automation lane could only ever move the **bed**. Put one on a scene's timeline and it rode that scene's
playhead correctly -- but the only targets on offer were the project's audio, so what it moved was the
show-clock bed, under a scene. A clip in a scene's own timeline audio, and a video clip's soundtrack, had no
lane and no curve at all.

The engine was already there; enumerating the targets was the whole of it. The read path has been
container-blind since the third container landed. Paths deliberately do **not** carry the container:
`audio.clip.<id>` names the clip holding that id, wherever it lives. Every clip and track id in all three
containers is a UUID, so a collision between them is not improbable, it is not producible -- and existing
documents' lanes keep their exact meaning, because bed-only is what those paths meant when they were
written.

One stale gate comes off with it, which is a fix in its own right. A timeline row refused to look itself up
in the drive map, on the reasoning that with a bed-only catalog an id could only resolve there by aliasing
onto someone else's lane. Both halves of that premise are now false, and keeping the gate would have caused
the very failure it prevented, one container over: a fader sitting at its authored value, live, while a lane
moves the room.

### ⚠ BEHAVIOUR CHANGE — the spatial angle spans one turn each way, not four

±1440° was chosen as "past anything anyone would ask a sound to do". The cost of that headroom fell on every
lane that is **not** spinning: a keyframe is dragged against its target's whole range over a lane a few
dozen pixels tall, so 2880° across ~48 usable pixels made one pixel about **40°**. An ordinary bearing could
not be set by hand at all, and the rest of the axis was empty space nobody ever visited.

±360° keeps the property the range exists for. A lane **interpolates**, so an angle penned into 0–360 makes
a full orbit unexpressible (0 → 360 is a lane that does not move) and makes 350 → 10 sweep *backwards*
through 180 -- the sound crossing the room the long way at exactly the moment it should pass the front.
Signed and a turn wide either way, every orbit is still a single straight ramp and the short way round is
still simply the shorter number. What is lost is a multi-turn spin in **one** segment; it is now two. The
drag is eight times finer.

The positioner still **reads** 0–360; only the stored and automated value winds. Scene and cue fades are
untouched and still take the short arc. A lane already carrying a keyframe past ±360 keeps its value in the
document -- nothing rewrites it -- but the lane draws it at its end stop and it is clamped on the way to the
engine. Only a hand-authored project can have one: the range was reachable only by dragging, which is the
gesture the old span made impractical.

### ⚠ BREAKING (project files) — a video clip has level; its layer has the position and the chain

Per-clip spatialisation of a video soundtrack is removed -- not hidden behind a flag, removed. A video layer
is a track of shots: placing *the layer* in the room is a gesture an operator has, while placing each cut
separately is a control nobody reaches for and one that would have to be re-dialled on every re-edit.

The split is now by scope, and the panel says so:

| | what | whose | scope |
|---|---|---|---|
| **level** | gain, mute | the clip | this shot |
| **place** | position, FX chain | the **layer** | every clip on the lane |
| **gate** | on/off, A/V offset | the clip | this shot |

Removed from the **model**, not just from the UI, and that is the part worth being deliberate about. Hiding
a control whose field is still read and still projected leaves a value that sounds, cannot be seen and
cannot be cleared. Nothing projects those two fields any more, so there is nothing left to be invisible.

Both fields had been declared for two releases and **neither was ever authorable** -- no control anywhere
in the app wrote one -- so no project this app has made can carry either. A hand-edited one might, and the
sanitizer strips them explicitly. A legacy 0.26 per-clip attenuation is still folded into the clip's
**gain** first: a level is not a thing to silently drop, so it survives where you can still see it.

Bed and timeline audio clips keep their own positions and chains untouched. Those clips are authored one at
a time on purpose, and that is the object-audio convention this engine is built on.

### Type a keyframe's value, time and curve

A keyframe could only be **dragged**. The lane is a few dozen pixels tall over the target's whole range, so
a pixel is a coarse quantum on any wide axis and an exact value -- `-180`, `0.25` -- was not hittable at
all. The value has been drawn beside the diamond for a while; this is the other half of it.

Double-click a keyframe for a panel with value, time and curve. The curve is **kept and made legible**:
double-click used to *cycle* it -- linear → hold → bézier, one step per click, with no way to see the three
options, no way back except all the way round, and nothing on screen saying the gesture existed. It is a
named dropdown now, on the same gesture. The same control, visible, rather than a control removed.

The field is in the **display unit**, which is the seam that could have been quietly wrong. A target may
read in one unit and store in another -- a Pan lane stores the fraction that lands in the fixture's DMX and
reads 0–540°. A field taking storage would have asked you to type `0.5` beside a readout saying `270°`, and
its own bounds would have rejected every legal bearing. Value, bounds, unit and seed all go through the
declared conversion.

Both fields are drafts. Committing per keystroke would make typing `-180` write `-`, then `-1`, then `-18`,
each one clamped to the target's range and each one a whole-document write. Time is clamped between its
neighbours exactly as a drag is, because the sampler walks a sorted array and a key typed past its
neighbour would put the curve out of order rather than reorder it.

### The keyframe editor appears where you can see it, and the wheel scrolls the track list

The editor panel was positioned inside the lane body, which was wrong twice: it was clipped, and it did not
follow the click. Clipped because the timeline is a lattice of stacking contexts -- a sticky ruler, a sticky
gutter per lane, a maximised timeline pinned over everything -- so the panel's z-index stopped meaning
anything globally and the scroller cropped whatever hung outside its 64px lane. Nothing threw: the panel was
in the DOM at correct geometry with correct text, and only the pixels were wrong, which is why it survived
every assertion and only an eye found it.

It is now portalled out and placed from the diamond's measured rect, clamped into the window and flipping
above when there is no room below -- which is the common case, because the timeline is a bottom drawer and a
keyframe near the foot of the window had its editor off-screen. Dismissing the panel by clicking away now
**commits** what you typed rather than trusting the field to blur first.

Separately: spinning the wheel over the **track names** scrolls that list instead of zooming the time axis.
The gutter is a list, and reading down it is the whole reason to put a cursor there; the column is pinned,
so zooming from it was the one gesture that could not be what anyone meant -- you watched the clips scale
sideways while the thing under your cursor sat perfectly still. Plain wheel scrolls vertically, shift+wheel
horizontally, with the platform's own momentum.

### Named workspaces — save, switch, lock, share

Name the shape of the app and get it back later, on any machine. A workspace is a snapshot of **every
workbench at once** -- dock trees, column widths, closed panels, dock tab, the timeline drawer, and which
workbench opens first -- switched from a chip in the title bar, **Context ▸ Workspace**, or `Ctrl+K`, and
carried between machines as a `.artws` file.

There is no Save: edits bank into the workspace you are in. **Lock** is what replaces a dirty flag --
panels still move, they are simply not written back, which is the answer to a show workspace drifting at
17:55. Reset recompiles from the live manifest, so it picks up a panel a plugin has contributed since.

What travels is UI shape. What stays per-machine is anything describing the machine or the room -- UI
scale, the 3D render scale, the calibration file, the media view, and your keyboard. A shared file that
quietly rewrote a colleague's UI scale or their shortcuts would be worse than no sharing at all, so an
invariant keeps it out. An install that never saves a workspace behaves exactly as before.

### A per-machine session log — config, timings, media, failures

Every run now writes one JSONL file that opens with `session.start` and closes with `session.end`: what the
machine is, how long the project took to open, which video cost that time, and everything that failed. On by
default.

Most of this was already **measured and then thrown away** -- the boot report, the open trace, the boot gate
and the perf monitor all reported to the console, which is visible to a developer with DevTools open and to
nobody else, ever. This gives it a durable home rather than a second measurement. The machine spec (OS, CPU,
RAM, every GPU adapter with its driver, displays with refresh rate, NICs, disk) is recorded with a **diff
against the last boot**, so *"what changed since it worked?"* is one line.

The console tap adopts the ~253 existing log lines with no call-site edits, and it redacts secrets: the
show-control PIN was being printed at startup and would have gone straight into the file.

### The app quits on the first ask, and no longer crashes on the way out

Reported together as "I have to quit twice and then it crashes". Two independent bugs; neither fixes the
other.

The first quit was **cancelled, not delayed**. Electron emits `before-quit`, then `close` on every window --
and a window that prevents its own close does not defer the quit, it cancels it, with nothing to re-issue
it. The unsaved-changes guard must prevent that close, because only the renderer knows whether the document
is dirty, so every quit died there: the window closed when the renderer answered and the process stayed up
with nothing on screen. Worse, all teardown lived in `before-quit`, which had **already run** -- so an
aborted quit left the app going with the watchdog stopped, the session log closed, NDI torn down and every
projector output dark, and answering "Keep editing" put you back in exactly that state with no way to tell
except by looking at the wall. `before-quit` now only records the intent; the guard resumes the quit once
the renderer answers, and "Keep editing" abandons it. Teardown moved to `will-quit`, which is emitted only
when the quit is really going through.

The second was a segfault in the JUCE audio engine's device teardown.

### macOS gets an application menu, so Cmd+Q quits

`Cmd+Q` did nothing on the Mac build, and the cause was not a missing accelerator: there was no application
menu at all. macOS hands the **first** submenu of any template to the application menu and titles it with
the app name, whatever label you gave it -- so *File* was being swallowed, its contents appeared under
"ArtLux", and every standard item the app menu is supposed to carry was absent. Quit among them. The only
way out was `Cmd+Shift+Q`, which is the system's Log Out.

Quit is a menu **role** now. The obvious alternative -- pointing the existing global shortcut at
`Cmd+Q` -- would have stolen Quit from every other application on the machine for as long as ArtLux was
running.

| | editor | broadcast |
|---|---|---|
| **macOS** | `Cmd+Q`, application menu | `Cmd+Shift+Q`, or the tray |
| **Windows / Linux** | `Ctrl+Shift+Q` | `Ctrl+Shift+Q`, or the tray |

On macOS the menu bar belongs to the application rather than the window, so a menu accelerator already
reaches a focused frameless projector output -- the one case the global hotkey existed to cover, covered for
free. Windows and Linux have per-window menus, so a frameless output there genuinely has no other route and
keeps the global registration.

### Downloads: permanent links, and a releases page that stays short

Every release now publishes **fixed-name copies** of its installers beside the versioned ones, so a download
link can exist that never needs editing:

```
…/releases/latest/download/ArtLux-Setup-x64.exe    # + ArtLux-arm64.dmg, ArtLux-x86_64.AppImage
…/releases/download/launcher-latest/ArtLuxLauncher-Setup-x64.exe
```

They are additional assets and inert to both updaters by construction: electron-updater and the launcher
each read the installer's filename out of `latest.yml`, never by scanning a release's asset list. Old
releases are now **retired to drafts** rather than deleted -- their notes, their installers and their tags
all survive, and one command puts a release back exactly as it was.

The launcher also walks the whole release feed instead of its first page. Two products publish into one
list and app releases land about ten times more often, so the newest launcher release sinks down it; the
first time it passed row 30, every installed launcher at once would have answered "no published launcher
release was found". It had twelve app releases of headroom when this was found. Nothing local changes and
CI cannot see it -- the break is remote, and it lands on the product whose whole job is installing things.

## v0.26.7

### The app stops opening a sound card nobody asked for

Starting ArtLux opened the audio device **twice**: once the platform's default one, then the one you
actually chose. The first open was invisible in the code — it hides inside a call named `initialise`,
which sounds like it only lists what is available — and it is the single most expensive thing the app
does at startup, because opening a sound card blocks the part of the app that also serves video frames,
preferences and everything else.

How expensive depends on which device you picked, and it is worst in the case that looks most innocent:

- pick the **system default** and the wasted open happens to be the device you wanted, so it costs about
  a third of a second and nothing looks wrong;
- pick **anything else** — an ASIO interface, a specific card — and the app opens the wrong device at
  full price, discards it, and opens yours. On the test machine that is **7.3 seconds of pure waste**.

It now looks up what is available without opening anything, and opens one device: yours. Measured end to
end on a ten-scene show: **7.8 s → 0.7 s** before the show is ready to start.

Two things had been quietly relying on that first open, and both are now handled properly rather than by
accident. A project naming a sound card that is not on this machine — a renamed interface, a different
venue PC — still falls back to the built-in output, so the room makes sound while somebody fixes the
name. And a machine that has never chosen a device at all now really gets the default one; it used to be
told everything was fine while opening nothing.

## v0.26.6

### Opening a project no longer waits twice for the sound card

Every cold start opened the audio device **twice**: once the moment the audio plugin woke up, against
the built-in defaults, and again a heartbeat later when the machine's own setup arrived from
Preferences and the right device had to be opened after all.

That is not a small waste, because opening a sound card is a blocking call in the part of the app that
also serves *everything else*. While it runs, no video byte reaches the screen, no preference can be
read, no soundtrack can be prepared. On the test machine each open takes 5.7 seconds, so the app spent
**11 seconds doing nothing else** — and the first of the two was the one blocking the very preference
read that would have said it was opening the wrong device.

The device is now opened **once**, when the app knows which one the machine wants. A machine that has
never chosen a device still gets one opened promptly, on the defaults, which for that machine are the
right answer.

Measured end to end on a two-scene project with four mp4s, together with the pre-roll fix below:
**21.1 s → 6.5 s** before the show is ready to start, and the project itself now opens at 0.5 s
instead of 6.1 s. What is left is a single device open; making that one not block the app is a
separate change.

### A show with an mp4 in its opening scene no longer waits the full preload timeout

Every cold open of such a project sat on the boot gate for the whole of **Preferences ▸ Engine ▸ boot
preload** (15 seconds by default) and then started anyway, reporting the clip as "buffering" the entire
time. It was not slow decoding. It was a tug-of-war.

A timeline layer's decoder has two things asking it for pictures during a start-up, and only one of
them owns the playhead. The transport is already rolling — the gate holds the *state machine*, not the
transport — so it asks for frames at an advancing point in the clip. The preload check asked the same
decoder for the clip's **first** frame, ten times a second. To the decoder that looked like someone
scrubbing backwards, so it threw away everything it had decoded and started again; the transport pulled
it forward; the next check pulled it back. Neither side ever got the small run of decoded frames the
gate is waiting for, so the gate waited until it ran out of patience — on every open, forever.

A readiness check is now a **question, not an instruction**: if something else is already driving the
decoder, the check tops it up where it actually is and reports on that, and only rewinds a decoder that
nobody is using. Measured on a two-scene project with four mp4s: **15.0 s, always by timeout → 5.7 s,
by readiness**, with the clip's own buffering falling from "never" to 0.1 s. The same rule is now
written into the codec contract in the SDK, because it applies to any codec a plugin adds, and
`npm run verify` fails if either half of it is lost.

The same bug was also lying to everything that skips repeated video frames — the 3D preview and the
projector windows were told the clip had jumped back to its first frame ten times a second.

**What is left of that 5.7 s**, measured, and none of it is this: 2.4 s waiting on the soundtracks of
the video clips (bounded on purpose), 3.0 s opening one 1.5 MB mp4 for the first time, 0.1 s actually
buffering.


### The 3D scene shows the video again, instead of one frozen frame

The sequel to the projector work below, and caused by it. With the outputs finally fluid, the **3D
viewport** was sitting on a single frame: the wall in the scene showed the first picture of the clip
and never moved, while the same clip played correctly on the projector and on the 2D stage. A still
image on the plane beside it kept updating, which is what made it look arbitrary.

It was not the video. The source frame advanced 25 times a second and the texture was handed to the
GPU driver on every one of them — and the driver was never asked to upload it. three.js's WebGPU
renderer decides whether a mesh needs new data by diffing a snapshot of its material, and that
snapshot is taken **once**, skipping anything that was empty at the time. A venue plane is created
with no picture and given one a few frames later — as soon as the decoder has opened — so `map` was
never in the snapshot, and from then on nothing about that texture could ever look changed. Measured:
the frame counter passed 14 000 while the picture on the GPU was still number 2.

It is a race, which is why a photo won it and a video never did. And it only became permanent with the
cut-hold above: before that, every clip boundary briefly had no picture, which threw the texture away
and built a new one — an accident that had been papering over this at every cut.

Every 3D material that can be given content is now **created with a 1×1 stand-in** rather than empty,
so the picture is watched from the first frame. The empty state looks exactly as it did.
`npm run verify` fails if a material goes back to being born blank.

### A full trigger-zone map is no longer a dead end

You draw a trigger zone by dragging on empty space — so a zone big enough to cover the map, which an
entrance zone spanning a whole floor usually is, left **no gesture anywhere in the panel that could
add another one**. Every drag landed on the big zone and moved it instead, and the hint line went on
advertising the gesture that could not happen.

Switching a zone's **eye** off now takes it out of the pointer's way as well as out of the show, so you
draw straight over it and switch the eye back on. The trade is stated where you need it: an eye-off
zone cannot be moved or resized until you switch it back on. **+ Zone in the centre** at the foot of
the list is still there as the always-works route.

Switching every zone back on also returns the scene to the plain default instead of leaving it holding
a list — which matters because such a list is frozen against the zones that existed when it was
written, and a zone drawn afterwards would have been silently ignored in that scene.


## v0.26.5

### Two 1080p videos, two outputs, without the stutter

Reported from a real rig: two windowed projector outputs, a wall and a floor, each playing its own
lane of back-to-back mp4s — and both stuttering. Selecting one output from the taskbar, so it was the
only thing on screen, made it play perfectly. That last detail is the whole diagnosis: nothing was
being *throttled*, there was simply more GPU work than the machine had, and hiding two windows gave it
back.

**A cut no longer blanks the output.** At every clip boundary the next file's decoder has to open and
seek, and until it answers the track had no picture at all — so the compositor painted black, and each
projector was *told* to go black. A quarter of a second, at every cut, forever. The track now shows the
outgoing frame through that gap, which is the same thing the plain-video path has always done. On the
test rig: **6-9 forced blackouts per 30 s per output → none**.

That fix was written twice before it worked, because the first version did nothing and said nothing.
It measures the frame it is about to keep, and the measurement did not understand the frame format the
MP4 decoder returns — so it read zero, decided there was nothing to keep, and returned. Every cut still
went black with the code sitting right there looking correct. `npm run verify` now fails if that
measurement loses the format again.

**Each output stops redrawing pictures that have not changed.** A projector was running a full
antialiased pass over its whole frame on every single display refresh, whether or not a new frame had
arrived — for 25 fps video on a 60 Hz screen, about half of that work redrew a picture already on the
wall. It now paints when something actually changes. Measured with all three windows visible, the
worst case: **the per-output GPU passes halve (55 → 29 per second) while the number of pictures
delivered goes UP**, and the worst frame interval falls by a third.

Uploading a frame no longer reallocates the texture every time either — same pixels, less work.

The mipmap chain is deliberately **kept**: it is what holds a projection onto an angled surface sharp,
and dropping it would buy frames by making exactly the surfaces a projector aims at look worse.

### An image on a track survives the show coming back to its state

Found by running a two-state show in a loop: an **image** dropped on a timeline track played on the
first pass through each state and then went **black on the second entry — and stayed black**, for that
state and every other, for the rest of the session. Nothing was logged, nothing threw, the transport
kept running and the state machine kept advancing. Only the picture was gone.

Recalling a state hands the outgoing state's tracks back — the right thing to do, since a track can be
holding a camera or an NDI feed that only the state on air should own. But the *engine* kept a private
note saying it still held them, so when the show returned, it checked its note, decided it had nothing
to acquire, and drew nothing. The note and the thing it described were freed by two different pieces
of bookkeeping, and only one of them ran.

It reads as an image bug because an image is what shows it: a generative effect quietly re-creates
itself when it finds nothing there, so effects healed and hid the fault. Video, camera, Spout, NDI and
DMX-in on a track were affected identically.

Two states cycling on a four-second delay, watched on the wire:

```
before   RED · BLUE · BLACK …and black from there on
after    RED · BLUE · RED · BLUE · RED · BLUE
```

Re-entering a state no longer flashes black either — an image is now decoded while its state is warm,
alongside the video that already was, so the cut arrives with the picture ready. A guard in
`npm run verify` fails the build if the two halves of that bookkeeping are ever separated again.

## v0.26.4

### A fixture now says where its DMX actually goes

Found the hard way in the same session, and it cost more time than the bug above: a moving head
patched to a correctly configured USB widget stayed dark, because the *fixture* carried its own stale
routing override pointing at Art-Net. A fixture's destination resolves **its own override → its
controller → the global default**, the override wins silently, and nothing on screen said which rung
had answered. Every panel looked right.

The control worked against you twice over. The Protocol list offered Art-Net and sACN but **not USB
DMX**, so it could only ever override a fixture *away* from a widget, never onto one — the sole route
to a widget was the blank entry. And that blank entry was labelled with the *global* protocol:
`Default (artnet)` on a fixture whose controller is a COM port, naming the one destination it would
never use. The entry that reaches the widget looked exactly like the entry that avoids it.

**Fixture ▸ Routing** now ends with the answer, always visible:

```
Sends to  USB DMX COM3 · from Controller 1      ← inherited, the normal case
Sends to  Art-Net 127.0.0.1 · fixture override  ← this fixture is ignoring its controller
```

**USB DMX is selectable**, the blank entry spells out where *this* fixture falls through to, and a
**Device** picker (with a rescan button, for a widget plugged in after launch) replaces Target IP and
Broadcast when the destination is serial — a widget has a port, not an address. A serial destination
with no device is called out as transmitting nowhere. The readout is computed by the same function
the frame loop and the address-collision detector use, so it cannot drift from the wire.

If a patched fixture will not light, this line is now the first place to look.

### A USB DMX interface that drops out comes back by itself

Found while running a real **ENTTEC DMX USB Pro** and an Art-Net universe at the same time — the first
time the USB DMX path had been driven against hardware at all.

The good news first: the two transports coexist exactly as designed. With a moving head on the widget
and an LED strip on Art-Net, both ran together indefinitely, and **unplugging the widget mid-run did not
disturb Art-Net in the slightest** — the network universe held 60 pkt/s straight across the yank. The
per-port writer thread that exists solely to stop a stalled USB device taking the show down did its job.

The bad news was on the other side of that. A failed write parked the port for the **life of the
process**, and nothing in the app ever called the one function that could clear it — so plugging the
widget back in did nothing at all. Recovery required quitting and relaunching ArtLux. A one-frame USB
glitch, a knocked cable, a hub brownout: your moving lights were gone for the rest of the show.

What made it genuinely dangerous is that it was *silent*. Art-Net carried on perfectly, every gauge
stayed flat and healthy, and the Routing panel went on showing a correct, connected interface. Half the
rig kept working, which is the best possible disguise for the other half being dead.

**Now a dead port is re-opened on a 2-second backoff.** Unplug a widget and plug it back in and it
resumes on its own, with no restart and nothing to click. Retries are silent — an absent widget would
otherwise write a log line every two seconds all night — but a successful re-open still logs
`serial DMX open on COM3`, so recovery is traceable after the fact.

**And it is now visible while it is happening.** Two new Prometheus series, `artlux_output_serial_ok`
and `artlux_output_serial_down`, report USB DMX writer health. `artlux_output_universes` never could:
it counts a serial destination whether or not the widget is attached. **Alert on
`artlux_output_serial_down > 0`.**

Also from the same session: the ENTTEC path is **confirmed against real hardware** for the first time —
115200 baud on an FTDI Pro, 15-channel mode, framing accepted at the full 40 packets/second. The Mk2's
second port remains unconfirmed.

Two known gaps, both documented rather than fixed: `artlux_output_pps` **over-reports** USB DMX (it
counts frames *queued* to a port, while the writer paces to the widget's 40 Hz ceiling and drops the
rest by design), and the Routing panel still shows a dead widget as healthy — per-port liveness has not
been plumbed to the UI yet.

## v0.26.3

### You can aim a moving head again

Dragging Pan, Tilt or any other channel in the fixture **Channels** strip now moves the rig **while you
drag** — and moves **every selected light**, not just the primary one.

Neither was true before, and together they made the whole light-show authoring loop unusable while every
piece downstream of it was correct. `Slider` commits on pointer release (deliberately: a React write per
drag tick re-renders the app and, through `handleUpdateFixture`, pushes an undo entry per tick), and
nothing implemented the `live override` layer the packer has named at the top of its precedence stack
since lighting shipped. Measured on the wire, a four-second pan drag produced **one** transition, at the
release. The head did not follow your hand; it jumped when you let go.

That is not only unpleasant to aim with. The take recorder samples the RESOLVED fixture signal, so a busk
recorded a **step**, not a movement:

```
pan [[0.02, 136.4], [5.68, 136.4], [5.83, 403.6], [10.11, 403.6]]
```

The fader now writes a render-free live layer — the top of the stack, above a running clip, because your
hand on a fader beats the show — and the document is still written once, on release, as one undo entry.
Across different makes of head the fan-out matches by **role in degrees**, so a 540° head and a 230° head
land on the same angle rather than the same fraction of travel: the same head-morphing rule that lets a
take replay on a rig it was not recorded on.

Same rig, same gesture, after: 96 distinct DMX values on all four heads during the drag, and a take whose
pan is *changing* for 53% of its own duration instead of 1.5%.

### A lighting take can be dropped on a lighting lane

The take chip has been draggable since recording left the timeline drawer, and its tooltip has said to
drag it onto a lighting lane. The lane never accepted it: `Timeline.onDropFile` had a branch for tracking
takes and none for lighting, so the drop fell through and nothing happened — silently, because a failed
drop looks exactly like a missed one. The only way to place a take was a clip inspector you could reach
only by first making a clip you did not want.

Dropping now makes a clip as long as the take, in the nearest **free space** (a lighting clip created by
right-clicking the lane no longer stacks on one already there either), with the target group filled in
when the answer is not a guess: a take carries one part per head it was recorded from, so a light group
of exactly that size is the rig it came off. Otherwise the clip inspector's *"Pick a group"* line still
explains the silence.

### CMY is a filter, not an emitter

A discharge head is a white lamp behind three dichroic flags, and the DMX convention is that 0 means the
flag is **out** — so cyan/magenta/yellow at zero is open white. They were being read off the additive
emitter table, which said *no light*: every MAC-class fixture rendered **black** in the 3D scene at full
dimmer, and the resolved signal published red/green/blue = 0. That is exactly what a busk records and a
pose key stores, so the colour half of a take on a CMY rig was not merely wrong, it was inverted.

Subtractive heads now start from the lamp and multiply the flags down. An RGB(W)+CM LED wash, where those
roles really are emitters, is unchanged — the two are told apart by whether the mode also emits
red/green/blue, never by the model name. And a colour recorded in RGB now reaches a CMY head at all: the
packer bridges `cyan = 1 − red` and so on, where before a recorded colour move landed on such a rig as
silence.

### The beams were invisible, and now they draw the cone

Two separate faults, and between them a rig of moving heads showed nothing in 3D but its housings.

**The beams did not render on the renderer the 3D scene defaults to.** They tinted per instance through
three's `instanceColor` + `setColorAt` — the natural WebGL idiom — and read it back on the node path as
`attribute('instanceColor')`, which resolves to *nothing* on a `WebGPURenderer`: three does not expose
instanceColor as a plain geometry attribute there, it wraps it into an `instancedDynamicBufferAttribute`
and hands it to the material as `instanceColorNode`. So every cone resolved to colour 0, and 0 through an
additive blend is exactly nothing. A material that draws black and a material that does not draw look
identical, which is why this went unnoticed from the day the scene moved to WebGPU. The tint now travels
in a buffer we own, named by us, read the same way in both shading languages.

**And a beam is now drawn as the diagram every fixture datasheet prints** — the apex at the lens, the
edges at the head's **beam angle**, the **optical axis**, and the **illumination boundary** where the
light lands. It comes off the head's live parameters, so it swings under Pan and Tilt and opens and
closes under **Zoom** while you drag; the boundary is intersected with the floor ray by ray, so it is a
circle under a vertical beam and a true ellipse under a tilted one. The **selected** heads get the whole
diagram and every other lit head keeps just its boundary, so a forty-head rig stays readable.

It is separate from Haze on purpose, because the two answer different questions: haze is how the room
will *look* — at 0 there is no shaft of light at all, exactly as a venue with no hazer looks — and the
diagram is where a head is *aimed*, which is precisely what you need in that venue. **Lighting ▸ Beam
cones** turns it off.

The costs are not comparable and only one of them is capped. The volumetric shell is fill-rate bound —
a cone is metres across, drawn with depth writes off, and they all overlap — so it keeps its hard cap on
the brightest few. The outline is lines: a few hundred pixels whatever the throw, so every lit fixture
gets one, uncapped. Measured on this machine at 200 heads with the camera among them: **60 fps**, vsync,
with all 200 cones drawn. The numbers still written into `Beams.tsx` were measured on WebGL, where the
same scene managed 10; they are now labelled as such, because that intuition has been wrong twice in
opposite directions.

### The black rectangle in the 3D scene was the floor

The ground grid was drei's `<Grid>`: a 30 × 30 plane, deliberately *unrotated*, whose **`ShaderMaterial`
is what flattens it onto the floor and makes it infinite**. three's node renderer rejects a raw
ShaderMaterial outright, so on the WebGPU backend — the one the 3D scene defaults to — the shader never
ran and what was left was the bare geometry: a black wall standing at the origin, thirty metres across,
occluding the rig behind it.

It is now `LineSegments` + `LineBasicMaterial`, which both backends render identically, with the
distance fade baked into its vertex colours and the fine 0.25 m cells kept near the origin where they
are legible. One honest change: the grid is **finite** now, out to 15 m, where the old one had already
faded to nothing at 12.

That makes three features lost the same way — the projector frustum (drei's fat `LineMaterial`), the
beam tint, and now the floor. A guard now fails the build for a raw `ShaderMaterial` anywhere in the 3D
scene that does not ship a TSL twin beside it, and for drei's `<Grid>` and `<Line>` outright.

### A light is bolted to the floor or hung from the ceiling

**Position ▸ Mount** — *Floor* stands the fixture upright with its base flat on the ground; *Ceiling*
**inverts** it, so the base is bolted up under the truss and the yoke and head hang beneath; *Free*
leaves the orientation to Pitch / Yaw / Roll alone.

The mount is where a fixture is **bolted**. Pan and tilt are where it **points** — exactly as on the
real thing, which beams horizontally with its tilt centred whichever way up it is. Inverting a hung head
is what makes tilting it sweep the beam down onto the stage instead of up into the roof. A newly created
light is given a quarter-turn of tilt so it starts aimed away from whatever it is bolted to.

Two things this had to get right, and the first version of it got both wrong:

- **A mounting is not a 90° tip.** Pitching the whole fixture does point the beam up or down, but it
  points the *housing* there too: the base ends up on its edge and the fixture lies on its back. It is
  a 180° inversion for a hung head and nothing at all for a floor one.
- **Y is the mounting FACE.** The body is drawn centred on the fixture's origin, which is invisible
  until you mount one — an operator who types Y = 0 for a floor light got it buried to the waist in the
  floor. With a mount declared, the number you type is the floor or the truss, and the body is lifted
  off it by half a base. One owner (`profileRig.mountShift`), shared by the body, the beam and the
  spotlight so they cannot disagree about where the head is.

Pitch / Yaw / Roll stay your own trim on top of the mounting: a hung head yawed 30° still reads as 30.
The composition order that buys that is `authored ∘ mount`, which is also what lets a world-space gizmo
delta stay `d ∘ authored`, so neither the gizmo nor the arrow-key nudge has to know a mount exists — as
long as both keep writing back the **authored** rotation. Guarded, because the failure is a fixture that
tips the first time it is nudged and corrupts the very field you would read to find out why.

It applies to the whole light selection in one undo step, because a rig is mounted a truss at a time.
Absent ⇒ *Free*, so **every existing project loads unchanged**; new lights are created *Ceiling*, which
is the half of `DEFAULT_TRIM_HEIGHT`'s own assumption — "a head is rigged on a truss, not stood on the
floor" — that nothing had been acting on.

### New: a lighting example set, and a runtime proof

[`examples/lighting/`](examples/lighting/README.md) — two openable projects on a rig with **no pixels in
it at all** (four Martin MAC 250 Beams and two ADJ RGB heads, zero surfaces), plus a four-chapter
walkthrough of the loop: aim, record, place, spread. `02-a-recorded-busk.artlux` replays a real recorded
take as a four-head chase the moment you press Play — verified on the wire, 0.60 s apart, looping.

`scripts/test-lighting-take.cjs` drives that loop against the running app and reads the answer off
Art-Net, phase stagger included, because not one of the four defects above was visible to a typechecker
or to a source-reading guard. Four new invariants now hold each of them.

## v0.26.2

### A sound can be in the middle of the room

Drop the source in the **centre of the positioner pad** and it plays equally in every speaker.

This is a place, not a level — it is the one position a ring of bearings genuinely cannot express, and
the pad's middle had been sitting there meaning nothing since attenuation was removed. In ambisonics
"everywhere" is order 0: **W alone**, with the directional components weighted to zero, which decodes to
the same gain in every speaker of any layout. Measured on a stereo pair: 0.0188 in both channels omni,
against 0.0375 in one channel and silence in the other when placed hard right.

The bearing is **retained** underneath, so dragging back out of the centre returns the source to where
it was rather than to dead ahead. The centre is drawn as a target and the dot goes hollow when it lands
there, because that spot has meant three different things across three releases — the listener, then
silence, now everywhere — and an operator who remembers either of the first two would never go looking
for the third.

Switching between everywhere and somewhere **fades** rather than clicks: the new coefficients go through
the same interpolator as a position change. (Two traps behind that, both recorded in the code: order
weights only reach the coefficients through a `Refresh()`, and `SetPosition` is what performs one — so
the weight must be set first. libspatialaudio has this bug itself in the cube decoder.)

An omni source is quieter *per speaker* than a directional one, because its energy is spread across the
whole array instead of concentrated at a bearing. Use the clip's gain if you want the two to match.

Note that unticking **spatial** is not the same thing and never was: a flat clip is copied to the device
channels with `min(channel, clipChannels-1)`, so a stereo file on a quad rig puts its left channel in
speaker 1 and its right channel in speakers 2, 3 and 4.

## v0.26.1

### ASIO ships

Windows installers now carry ASIO, and the device picker shows an `ASIO` driver type beside the WASAPI
ones with the machine's installed drivers under it.

This is not a latency nicety. Measured on a Scarlett 6i6, same machine and cables, an hour apart: with
the generic USB audio-class driver it opened **six** channels on every WASAPI mode; with Focusrite's own
driver installed it opened **two**, on every mode, at every requested count. A vendor driver commonly
gives Windows outputs 1-2 and routes everything above through ASIO alone — so on such an interface ASIO
is the only route to outputs 3 and up, and a venue installing ArtLux could not otherwise reach its own
speakers.

Nothing has to be downloaded. JUCE vendors the three ASIO headers byte-identical to the SDK's and uses
them unless told otherwise, so the previous `ARTLUX_ASIO_SDK` requirement was gating the build on a file
the compile never opened — which is why this used to be off by default and unbuildable in CI. Build
without it with `ARTLUX_ASIO=0`.

### The launcher's Health tab reports ASIO

A new `audio.asio` preflight check reports the registered ASIO drivers **and** whether the installed
ArtLux can use them — read out of the binary rather than assumed from a version number. The combination
that matters is "drivers present, build cannot use them": that is the machine whose Quad layout will
open with two channels and quietly drop half the rig, and it now says so before load-in rather than
after.

### There is no distance in the spatialisation any more

A source has an **angle** and a **height**. That is the whole model.

0.26 added a third component, `attenuation`, and called it "distance" in the Audio Bed. It was never a
distance — the ambisonic encoder has no such input, which the 0.26 notes below say at length. It was a
**gain**, quadratic, multiplied into the clip's level at playback. So the panel offered two controls
for loudness a few rows apart: the clip's own gain fader, under its real name, and a slider called
"distance" that did the same thing while implying a spatial dimension the engine does not have. The
positioner pad encoded it as radius, which meant one gesture authored two unrelated intentions and drew
a picture of a room with depth in it.

All of it is gone. The pad authors a bearing and the dot rides the ring. The `Attenuation` automation
lane is withdrawn — automate `gain`, which is what it always was.

**Your existing projects sound exactly the same, to the decibel.** The sanitizer folds a stored
`attenuation` into `clip.gain` using the same quadratic law the driver applied, so nothing changes
level. That fold matters more than it sounds: simply deleting the field would have made every clip that
used it **louder** — a source faded away to silence would have come back at full level, in a venue, on
a show nobody thought to re-check. The fold is idempotent (`migrateSpatial` never copies the field
through, so a second pass multiplies by 1), which is what lets it live in a sanitizer that runs on
every load *and* every save rather than in a one-shot migration that one of the four document doors
would eventually forget.

Automation lanes written against `spatial.attenuation` in a 0.26 project are inert rather than broken:
the fade gate still admits the path, so they neither error nor start snapping — they simply no longer
reach anything. Re-point them at `gain`.

## v0.26.0

### Settings that actually reach the disk

`artlux-prefs.json` holds everything a venue commissions: the audio interface, the channel count, and
the speaker patch that says which amplifier is speaker 5. It was written with a truncating
`writeFileSync` -- the first thing that call does is zero the file -- while an atomic writer with a long
comment about exactly this hazard sat seventy lines below it in the same module, used for projects only.
A power cut, or the watchdog's own `app.exit(0)` landing on the 400 ms settings debounce, left a stub.
Next launch parsed nothing, silently took the defaults, and overwrote the remains.

Three changes. Preferences now go through the same atomic write as projects, so what is on disk is
either the whole old file or the whole new one. A prefs file that cannot be parsed is **kept** as
`artlux-prefs.corrupt.json` rather than overwritten milliseconds later. And a write that fails is no
longer swallowed: `setPrefs` reports it, and the app says so once, in the room, while there is still
somebody there to act on it -- a machine that cannot persist its speaker patch used to behave perfectly
for an entire commissioning session and lose all of it at exit.

The debounce is also flushed before the window closes. The last gesture of a commissioning session is
usually a patch dropdown, and commissioning edits no document -- so the close handshake took its fast
path and the timer was cleared without ever firing. No save prompt appeared, because there was nothing
in the project to save.

### One answer to "how many outputs?"

Two places configured the same engine and disagreed. The preferences panel infers the count from the
layout when nothing explicit is stored -- Octagon means eight -- while the driver that runs
broadcast and headless kept its own `outputChannels ?? 2`. Since the panel never mounts in broadcast,
a venue that picked Octagon and never touched the channel buttons (they already highlight 8ch, so nobody
clicks them) **ran the show in stereo**. In the editor it was stranger: the panel opened eight and
reported "Open: 8 ch", then the next unrelated settings change had the driver silently re-open the same
device at two, with the panel still showing eight over a stereo rig.

The rule now lives beside the speaker table it depends on, and both callers ask it. The panel's separate
transcription of the speaker counts is gone as well -- they come from the table the decoder itself is
built from.

### A speaker patch survives a layout change

An octagon ring patched `[3,2,1,0,7,6,5,4]` -- because the amplifiers are not wired in order -- kept all
eight entries when the layout selector was dropped to Quad to check the front of house. The next patch
edit made under Quad wrote back four. Speakers 5-8 were gone, no warning, and back on Octagon those rows
read 5,6,7,8: plausible, identity, and wrong. Rebuilding a patch is a day with a ladder.

Both the row editor and "Reset to 1:1" now span the whole stored patch, so the rows you can see are
editable and the ones you cannot are carried through untouched.

### The audio panel stops contradicting itself

Four places where it stated something false, each of which sends an operator to the wrong end of the room:

- A stored channel the device does not have displayed as **"Channel 1"**. A `<select>` whose value
  matches no option does not render blank -- it shows the first one. So the warning said speaker 5 is on
  a channel this device lacks, the row said Channel 1, and channel 1 demonstrably worked. It now renders
  the real value, disabled, so the control and the warning agree.
- A **renamed or swapped interface** was reported as "usually a bumped USB cable", because the badge
  branched on whether a device had ever opened rather than on what the engine actually returned. The
  saved name simply not being in the device list is now its own sentence, with the fix in it.
- A **failed setup change** printed "Audio engine unavailable -- playback is disabled" over audible
  sound. The engine handles a rejected open by restoring the previous setup and carrying on, on purpose;
  that branch is only reachable when the engine is up and the room is playing.
- A **pinned device that is missing** rendered as "System default", and re-picking System default fires
  no change event -- so the one obvious escape was inert by construction. It is now visible as itself,
  with a button that clears it.

The device list is also no longer a snapshot taken once on mount. It can be rescanned, and Reconnect
rescans before retrying -- the rack is routinely powered on after this pane was opened, which is the
one case the old button could never recover from.

### ASIO, for the outputs Windows will not give you

Measured on a Scarlett 6i6, same machine and cables, one hour apart: on the generic USB audio-class
driver it opened **six** channels on every WASAPI mode; with the vendor's own driver installed it opened
**two**, on every mode, at every requested count. That is not a fault to debug and no setting reverses
it -- vendor drivers routinely present outputs 1-2 to Windows and route everything above that through
ASIO alone. So on a great many interfaces ASIO is not a latency optimisation, it is the only path to
outputs 3 and up.

The engine can now be built with it: set `ARTLUX_ASIO_SDK` and run `npm run build:audio`. Two things
that are not obvious and cost an afternoon each. Turning it *off* has to be said out loud -- a CMake
cache remembers, so clearing the variable and rebuilding used to produce a cheerful success and the same
ASIO binary. And packaging is gated: `npm run package` reads the built addon and refuses if ASIO is
compiled in, because the Steinberg SDK's proprietary branch requires an agreement countersigned by
Steinberg before publishing, and its GPLv3 branch requires the product itself be GPLv3. Building and
testing locally need neither. **Published releases are built without ASIO** until that is settled.

### Fixed

- The **Placed** speaker test lit up and played nothing whenever the layout had never been explicitly
  picked -- which is the normal case, since the selector already shows Stereo and nobody changes it. Two
  lookups defaulted the missing layout to an empty string where everything else defaulted it to
  `stereo`, so the table lookup returned nothing and the test returned before making a sound. The engine
  was decoding correctly the whole time; only the panel believed there was no layout.
- The Placed test's restart interval outlived the panel. Closing preferences with a toggle on stopped
  the clip but left a timer that started it again twenty seconds later, in a room with nothing on
  screen to stop it.

### Speaker check can now catch a mirrored room

Each speaker in Preferences ▸ Audio ▸ Speaker check gets a second button, **Placed**, beside the
existing one. The existing test writes pink noise straight onto a device channel -- it proves the
cabling and is blind to the decode, by design. Placed sends a source from the direction the positioner
draws for that speaker, through the same chain a real clip travels: encoder, B-format, decoder, patch,
device.

That difference is the point. If the software's idea of the room were mirrored, the old test would pass
perfectly on every speaker while every sound in every show came out of the opposite side. Hold both
buttons on one row: the same box means the layout and the room agree; different boxes mean the layout is
wrong, and re-patching channels will not fix it.

One asymmetry is deliberate and is spelled out in the panel: the direct tone is written after the master
fader on purpose, and Placed is not -- so a silent Placed beside a working Wiring is usually a master at
zero rather than a decode fault.

### A sound's position is an angle now — the metres were never real

A spatial source was authored as `{x, y, z}` in metres. It never was a point in a room. The engine
encodes with libspatialaudio's `AmbisonicEncoder`, whose own header says it "only takes the source's
azimuth and elevation into account" -- `toPolar` computes a distance and the encoder throws it away. So
dragging a source from 1 m to 6 m along the same bearing was **inaudible**, while the pad, the readout
and three automation targets all reported metres to two decimal places.

A position is now **angle** (degrees clockwise from front -- 0 front, 90 right, 180 behind, 270 left),
**height** (elevation in degrees) and **attenuation** (0 at the listener, 1 silent). All three are
automatable, including height, which was previously offered as "Position Y" in metres and meant nothing
on its own.

**The angle is unbounded**, and that is the feature. A lane interpolates, so an angle penned into 0-360
makes a full orbit unexpressible -- `0 -> 360` is a lane that does not move -- and makes `350 -> 10`
sweep backwards through 180, sending a sound the long way across the room at the exact moment it should
cross the front. The widget still reads 0-360; only the stored value winds, and dragging the pad round
past the front winds it too. The shipped automation example is now one straight ramp to 720: two laps,
one lane, which the old model could not express at all.

**A scene or cue fade between two angles takes the shorter way round.** A lane is left alone -- its
keyframes are the path, so `0 -> 720` means two turns and gets two turns -- but a recall interpolates two
stored numbers with nothing between them, and left linear a GO from 350 to 10 sent the sound the whole way
round through the back of the room over the length of the fade.

**Attenuation is a level, not a distance cue.** It is gain -- quadratic, -12 dB at 0.5, true silence at
1 -- folded into the number the driver already re-pushes only when it changes. `AmbisonicEncoderDist`
would give real distance cues and was deliberately not used: it puts a per-source delay line in the
path, and a source moving along a sliding delay is a pitch artefact in a show bed. So the pad's radius
is **level**: the ring is full level with a well-defined bearing, the centre is silence. That puts the
singularity where it belongs -- a direction is meaningless at zero radius, and at zero radius nothing
can be heard.

**Existing projects open unchanged.** Positions migrate on load, in the sanitizers, so the bed, the
global timeline, every scene's timeline and every video clip's audio block are covered by one edit. A
migrated position gets full level -- NOT a level derived from its old distance, which was inaudible;
deriving one would quietly change the loudness of every existing show in proportion to how far its
author had dragged a dot that did nothing. Lanes already written against `spatial.x` / `.y` / `.z` keep
playing: they are no longer offered for new work, but the driver still folds them back into a bearing
against the vector they were authored with.

## v0.25.6

### Fix: a dropped sound landed at the wrong length and could not be resized

Dragging an audio file from the Media library onto a **timeline** lane produced a clip of a default
length whose right-trim handle would not move -- while dropping the same file on an **Audio Bed** track
worked perfectly. That difference was the whole diagnosis: the bed asks the native engine for a file's
length (it reads the file directly), and the timeline asks Chromium over the `artlux-media://` scheme.

The scheme was refusing the file. `mediaAccess` -- the allowlist deciding what that scheme will serve --
was populated in exactly one place, `openProjectTimed`, so it only ever knew what a project referenced
**at open**. Anything acquired during the session was invisible to it: an import into a project that has
no folder yet, the folder a first **Save** creates, a **Scan**, a relink, a file picked in a dialog. And
a `403` does not look like a permission failure downstream -- it looks exactly like a file that will not
decode. The duration probe resolved null, the clip was placed at the fallback length with no
`sourceDuration`, and the trim cap then pinned the handle to that length (it refuses to invent source it
cannot prove exists, which is correct -- the wrong thing was upstream).

Media is now admitted as it arrives, one file at a time, and the docs that already claimed this happened
have been corrected to describe what is actually implemented. Same fix, same cause: a video picked from
the content editor's file button, and an image or video dropped on a lane with no project folder open,
were black for the same reason.

### MP3 support

`.mp3` can be imported, dropped on a lane or on a bed track, and played. It is **converted once** into a
cached WAV rather than decoded natively, which is a licence decision and not a limitation: JUCE's mp3
decoder is a build flag that attaches JUCE's own patent disclaimer to every build, and the conversion
machinery already existed for video soundtracks. Chromium's decoder does the work; the venue plays a WAV.
A file is silent for the seconds its first conversion takes and behaves like any other clip after that,
and the cold-start gate now waits briefly for a bed/timeline conversion the way it already waited for a
video's. AAC/`m4a` are still declined -- nothing converts a bare one, so a clip could not sound.

### Audition an audio asset from the Media library

Selecting a sound in the library gives it a play/pause button and a scrub bar, for the file whose name
does not say which take it is. It plays on the machine's **default output**, sharing nothing with the
native engine -- so it cannot put a sound in the room during a live cue, and it works when the audio
engine is missing entirely.

### The spatial positioner moves the sound while you drag it, and draws your speakers

The pad committed only on release, so a drag was silent and the sound jumped when you let go -- on the
one control whose entire purpose is hearing where a sound goes. It now pushes the position to the engine
on every pointermove and still writes the document exactly once, on release. The height slider does the
same.

It also draws the **speaker layout selected in Preferences**, taken from the decoder's own presets rather
than from the names of the layouts (the ring layouts run clockwise from a different start angle than the
discrete ones -- drawing them by eye would silently mirror the room). Each speaker is marked with the
**device channel** it is patched to, so a position on the pad and an output on the interface are the same
statement; a marker whose channel the device does not have is drawn amber, which is the silent-speaker
case Preferences warns about in words. Binaural draws no rig, because there is none.

## v0.25.5

### Fix: the macOS build was dead on arrival on Apple Silicon

Every mac dmg from **v0.19.1 through v0.25.4** installed an app macOS refused to launch, reporting
*"ArtLux is damaged and can't be opened. You should move it to the Trash."* -- and unlike the ordinary
un-notarized warning, the documented `xattr -dr com.apple.quarantine` workaround did **not** clear it.

The app was not damaged; its code signature was. On Apple Silicon every Mach-O must carry a *valid*
signature to run at all, so an invalid one is fatal rather than merely noisy. v0.2.1 had ad-hoc signed
the .app from an electron-builder `afterPack` hook, which worked. v0.19.1 then added
`electronFuses: { runAsNode: false }` to stop the packaged binary launching headless -- and
electron-builder flips fuses *after* `afterPack`, rewriting bytes inside the Electron binary and
invalidating the signature the hook had just applied. With no Developer ID in CI, the built-in signing
step that runs next re-signed nothing. Two correct fixes, six months apart, silently cancelled out.

Signing is now electron-builder's own job (`mac.identity: "-"`), which happens after the fuse flip and
signs nested helpers in the right order, with `electronFuses.resetAdHocDarwinSignature: true` re-sealing
the binary in between. `hardenedRuntime` is explicitly off -- unnotarized it buys nothing, and its
library validation would have blocked the bundled `.node` addons.

The release job never went red for this, so a new hard gate makes sure it would: `npm run verify:macsign`
runs `codesign --verify --deep --strict` on the packed .app in `npm run package` and in the macOS CI job,
and fails the build on an invalid signature. The install note in README now leads with `xattr` and covers
macOS 15, which removed the right-click -> Open shortcut.

macOS builds remain arm64-only and un-notarized: first launch still needs the one-time Gatekeeper bypass.

## v0.25.4

### A fixture can now be placed exactly, in 3D

The transform gizmo was a roughing tool: you could nudge a head about by eye and nothing told you by how
much. It is now precise, and three defects that made it lie are gone.

**Rotate double-applied a fixture's own rotation.** The handles are parked on the active fixture so they
start aligned to it, and the commit then read that *absolute* orientation as if it were the drag — a bar
sitting at yaw 30, dragged by 10, committed at yaw 70. A fixture at yaw 0 is the identity case, which is
why it survived this long. Gestures are now read as a delta between two snapshots taken at grab and at
release.

**W/E/R/Q existed only in the tooltips.** The tooltips and guide chapter 9 both told you to press them;
nothing was bound. There is now a `scene3d` shortcut scope, live while the pointer is over the viewport
and rebindable like everything else, and the tooltips read their key from the keymap rather than
hardcoding one.

**Scale silently meant two different things.** A fixture gains `scaleXYZ` beside the legacy `scale3D`,
resolved in one place — the commit read a single axis, so two of the three handles did nothing.

On top of that:

- **The rig follows the handle.** The document is still written once, on release — App owns all state,
  so a push per pointer-move would re-render the whole editor — so the drag is published on a
  React-free channel the 3D renderers poll in their own frame loop. Past 20k previewed LEDs only the
  fixture bodies follow; *Preferences ▸ GPU rendering ▸ Live gizmo preview* turns it off.
- **Snap**, from a magnet in the viewport header, with a step that follows the armed tool — millimetres
  to move, degrees to rotate, a factor to scale. **Hold Ctrl during a drag to invert it**, so leaving it
  on costs nothing on the tenth placement that does not want the grid. With the magnet off a drag is
  byte-identically what it always was.
- **Arrow-key nudge** on that same step: the arrows in the horizontal plane, PageUp/PageDown for height,
  Shift ×10, Alt ÷10, and in rotate mode the arrows turn the selection about its own centre. One press
  is one undo step. Left means left *on screen* — the camera chooses the axis and the world owns it, so
  a snapped step still lands on a round number instead of a diagonal.
- **A live readout** in the header while the drag is happening: offset and distance, angle turned, or
  scale factor — and *spread* rather than scale for a multi-selection, which is where that ambiguity
  stops being a secret.
- **World / object axes**, from a header button or `X`. Only the axes change; the pivot stays on the
  selection's centre.

### Move and turn a whole selection by an exact amount

Two rows in the multi-selection **Arrange** card, not a new panel: *Move by* (X/Y/Z, apply or reverse,
shape preserved) and *Turn about the centre* (an angle about Y/X/Z — positions orbit the centroid **and**
each fixture turns with them, so a row keeps its relative aim). Both are applied on a button, because a
relative field that committed per keystroke would move the rig 2 m, then 25 m, then 250 m on the way to
typing 0.25.

Found while building it: the Arrange card — align, distribute, line, arc, fan — was documented nowhere
and had no help entries. Guide chapter 9 now covers the whole card.

### An alignment aid can follow the warp instead of the raster

A rig setup has two halves that want opposite things, and only the first was served. On the ladder the
aid must stay in the projector's raw raster — you are moving light, and a grid that followed the
corner-pin would hide the very error you are chasing. Once the machine is hung and you are shaping the
picture in software, that same unwarped grid answers a question nobody is asking: what you need to see
is where the **warped** picture's edge falls against its neighbour's.

**Follow the warp**, beside Dim, sends the pattern through exactly the geometry the content takes — so
grid squares land on the picture and two outputs' grids can be matched across an overlap *after*
warping. The WARPED caption goes away, because the aid and the picture now agree. Off by default: the
ladder comes first.

Nothing else is applied to it — no soft edge, no gamma, no brightness — because an aid you hold up
against a neighbour's must not be feathered away in the overlap where you compare them. Dim still
works and still costs nothing. **1:1, White and Black stay in the raw raster always** (bending a
device-pixel checker destroys the one thing it measures), as does an output playing a baked
calibration file. One extra pass per output while an aid is up, and nothing when none is — and note
that a warped pattern is *in* the picture, so unlike the raster aid it also reaches that output's NDI
send.

### Shaders reach 1440p and 2160p on the cards that can take them

The Detail ladder stopped at 1080p for everyone because a 4K shader buffer killed the GPU process on
this project's Intel Iris Xe development machine — reproducibly, taking every shader on the wall with
it. That was the right cap to ship and the wrong one to keep: a machine driving projectors has a
discrete card, and 1080p shows its pixels on a 12 m wall.

The ceiling is now read from the GPU. Integrated parts and software renderers stay at 1080p; NVIDIA,
AMD, Apple silicon and Intel's discrete Arc get the full ladder; a card that will not name itself is
treated as the cautious case. This is about the hard failure, not about speed — a shader that is merely
slow is still caught by the frame budget and disabled with a message. The Detail select says which card
it read underneath, and **a project keeps the Detail it was saved with** even where that rung is not
offered here, because hiding it would silently reinterpret somebody's work.

## v0.25.3

### Shaders — content you write, patch by wiring, and reuse

A surface can now run a **GLSL shader**: nothing is decoded and nothing is loaded, so the picture never
loops, never runs out and costs no disk. Write it in the app — `Ctrl+Enter` compiles, and **only a
shader that builds is saved**, so a half-typed one never reaches the wall. Declare a parameter in the
header and it becomes an inspector knob, a timeline lane, an OSC address and a state-machine value at
once. Save it to an effect library that **copies the text into the project** rather than referencing
it, because a venue machine has a different `userData` and a project must carry what it renders.

Shaders hear the show: a 16-band FFT, an overall level, and four-channel beat detection (kick, snare,
mid, high) with per-shader damping, all as uniforms a shader can simply read.

### The node editor — build the same shaders by wiring boxes

**Shader Nodes** builds a shader out of 83 nodes and generates the GLSL. It is not a second kind of
content: everything downstream — the compile cache, the loop lint, the frame budget, the header, the
automation registry, the effect library, the projector path — sees an ordinary shader and never learns
a graph was involved.

Double-click the canvas (or press `Tab`) and a menu opens **at the cursor**, on its categories, with
search that answers to the other names for a thing — `lerp` finds Mix, `voronoi` finds Worley. Ports
are typed and coloured, so an illegal wire will not land; drop a wire on empty canvas and the menu
offers only the nodes that can receive it, then adds **and connects** the one you pick. **Tidy** lays
the whole graph out left to right by what feeds what. The inspector draws itself from the catalogue, so
a node added tomorrow is inspectable the day it is added.

**Subpatches:** drag a box over part of a graph, press `Ctrl+G`, and it collapses into one reusable
node — with the inputs and outputs the selection had, derived from the wires that crossed it. Go inside
to edit the definition and every copy follows; save it to a library and any project can use it. A
subpatch is expanded before the code is generated, so the GLSL is identical to the flat version and it
costs nothing at all on the wall.

**Six help patches** ship with it — coordinates, motion, feedback with `Last frame`, audio, noise, and
a domain warp — each an ordinary graph you can open, read and take apart.

### Documentation that cannot drift from the code

[SHADERS.md](docs/SHADERS.md) for using it, [SHADER-COOKBOOK.md](docs/SHADER-COOKBOOK.md) for technique,
and a per-node reference, [SHADER-NODES.md](docs/SHADER-NODES.md), whose **GLSL is produced by calling
each node's own generator** — so a node cannot be documented doing something it does not do.
`npm run verify` fails if the pages and the catalogue disagree.

The docs pane itself now reads the design tokens rather than a generic grey, and its in-page links
work: they were doing nothing at all, because the pane scrolls and the document does not.

### Spout is now a GPU path, end to end — and refuses rather than degrading

A Spout frame reaches the compositor as **the texture itself**. Nothing is read back to system memory
and no pixels cross IPC: the sender's texture is shared onto this machine's GPU, main imports it, and
the renderer is handed a `VideoFrame` — which is a `CanvasImageSource`, so it draws exactly where a
canvas used to. The picture is whatever size the sender publishes. There is no resolution cap, no
resample and no quality setting, because nothing is resized any more.

**If the texture cannot be shared, Spout says so and stops.** A sender running on a different graphics
card, a build without the API, a format we cannot describe — each is reported in the content inspector
in plain terms, and on the startup splash. It does **not** quietly fall back to reading pixels back.

That readback path existed, and this release deletes it. Two reasons. It was slow and lossy: ~9 ms of
main-thread stall and 8.3 MB of IPC per frame at 1080p, and for most of its life it also imposed a
512-pixel cap and a nearest-neighbour resample outside `--broadcast`, so a full-HD sender arrived as
512×288 of point-sampled pixels — visibly aliased, with nothing in the app to explain it. (Both were
fixed first, with a 1080p cap and a box filter, before the GPU path made the road unnecessary.) And as
a *silent* fallback it was worse than absent: it traded a hardware fact an operator can act on — "this
machine cannot share GPU textures" — for one they cannot: "the picture looks soft and the app is slow,
and nothing says why".

**Motion is smooth against a 60 fps sender.** The poll follows the *sender*, not the engine — floor 60,
which is what Spout senders overwhelmingly run at. Tying it to **Engine rate** looks correct (one frame
produced per frame consumed) and stutters: a 60 fps sender polled at 30 Hz is *sampled* at half rate
off an unrelated clock, so the picture advances by one source frame on some ticks and two on others.
Right frame count, visibly uneven motion. It is capped too, because Spout's own frame-new flag depends
on the sender publishing frame counts and answers "yes" forever against one that does not — so polling
above the sender's rate re-delivers the same picture at full price instead of costing a cheap no-op.

Delivery uses a first-party preload seam rather than the plugin IPC bridge, since a shared texture
cannot be structured-cloned. It is deliberately generic — the sender names a channel — so NDI receive
and any future GPU source can take the same road instead of growing a second copy of it.

## v0.25.2

### A projector can play a calibration instead of recomputing one

Replaying a calibration used to mean rendering the whole venue a second time, from the projector's
viewpoint, in its own 3D scene with a depth pass — at showtime, per output. Now the geometry is
**baked once into a file**: for every pixel of every projector, which point of the content belongs
there, with occlusion, the object's silhouette and the content's footprint edge already resolved into
it. Playback samples a picture through that map. **No venue model, no 3D scene, no depth pass.**

The map now *supersedes* the live venue render rather than drawing underneath it — which is what it
did at first, invisibly, because both paths draw the same silhouette and a screenshot agreed with the
map to 0.25% while the wrong one was on screen.

**A show machine boots calibrated.** The file's path is remembered per machine (never in the project —
a calibration describes the room, so one file serves every show run there) and re-read at startup.
Without that, a baked calibration could never reach `--broadcast` at all: it renders the show and no
editor chrome, so there is nothing to import from and nobody to click it.

**Playing a calibration no longer needs the app that makes one.** `--calibrate` now gates only
*authoring* — the wizards, the camera, OpenCV and the venue render you align against. Import and
playback are in every launch, so a plain editor has no Calibration entry on the rail but does have a
**Calibration File** panel under Projection Outputs.

### The projected picture stopped stair-casing

Two separate causes, one of them a regression from the above.

The baked silhouette was a **binary** hit flag, so the outline stepped from nothing to full in one
pixel and stair-cased along every slanted edge. The mesh path never had this: it drew a real warp mesh
into a multisampled buffer and got its outline antialiased for free. MSAA cannot help the baked path
at any cost — that edge is made by a branch in a fragment shader, so every sample in a pixel takes the
same side of it. The bake now renders at 2× and stores real coverage per texel, in a channel the file
already reserved. **Re-export to benefit.**

Content is also **mipped and anisotropically filtered** now. Content mapped onto a venue is almost
always minified, and undersampling does not merely blur — it crawls as the video plays, which on a
large projection is far more objectionable than a static jagged edge.

### A new timeline track lands on top, and the reorder grip is findable

**+ Track** appended, and on this timeline array position *is* depth: index 0 is both the top row and the
front-most contributor to the Program composite. So every new track was filed **behind** everything
already authored — you added a track, dropped a video on it, and the picture did not change. It now
lands on top, and the track list scrolls so you can see it arrive. Every NLE does this, and the in-app
help already promised it ("higher tracks composite over lower ones").

Reordering tracks by dragging the header grip has shipped for a while and **nobody could find it**. Two
reasons, and the second is the real one:

- The grip was a 12px glyph at the dimmest text tier carrying a native `title` and nothing else — the
  only control in that header not wired into the help system, while all seven of its siblings had a
  tooltip and a *? Learn more* link. It now has a real hit target, a hover chip, the brighter text tier,
  and its own help entry.
- **The drag's hit-test was 30px out.** It converted the pointer into content space and subtracted the
  ruler, but the row it measures from is the *first track*, and the always-present state-machine lane
  (30px) sits in between. Against a 36px default lane that is nearly a full row: the track swapped on the
  first pixel of movement and then trailed the pointer by most of a lane for the rest of the gesture. A
  feature can be present, documented and shipped and still read as absent if it does not track your hand.

The gesture itself is unchanged — it still drafts locally and commits **once** on release, so a reorder
on a running show is one document write rather than one per lane crossing. The carried row now takes an
accent ring and the cursor turns to `grabbing` for the duration.

Track order carries no other meaning: clips, surface bindings, 3D planes and audio all bind by id, so a
reorder moves depth and nothing else, and **no project file changes**. The Tracking and Lighting take
lanes still append — they are excluded from the composite, so the bottom keeps them out of the way.

### The mapping canvas is an open workspace, not a square

Drag a surface off the unit square and it kept sampling, kept reaching projectors, kept drawing in the
3D scene — and **vanished from the Stage**. The preview was a blit of a fixed 512×512 composite raster,
so anything outside it was silently cropped from the one view you author in. The output was right and
the picture lied.

The engine now paints and positions **one preview canvas per surface** at 30 Hz, fed from the effective
surfaces so automated geometry and opacity stay live, and content follows a surface anywhere. The square
chrome is hidden, the grid and snap guides tile the whole workspace at the cell size snapping already
used, and the legacy fixture-overlay clip is gone. Stored coordinates are untouched — the invisible
container stays as the percent frame — so **no project file changes**.

The square composite is no longer built on WebGPU at all. It remains, unthrottled, as the WebGL
fallback's sampling source, and in that reduced mode the frame comes *back*, labelled **Document UV
0–1**, with an amber black-on-LEDs chip on any surface outside it — because there it really is the
sampling extent, and cropping there is the truth rather than a rendering artifact.

### The state graph is an open workspace, and the show flows top to bottom

The same fence, in the other editor: a fixed 2600×1700 scroll-document. The graph canvas now adopts the
Stage camera and is **unbounded in every direction** — left-drag empty canvas or middle-drag anywhere
pans, the wheel zooms toward the cursor (0.1–5×), and **Fit** / **Reset** plus a rebindable `F` recover
a graph you have lost. Saved projects load pixel-identically; the coordinates just stopped being fenced.

Authoring now runs **top to bottom**. The link nub rides the node rim toward your cursor, dropping a
link on empty canvas **creates the linked state right there**, and a new **Tidy** relayouts the graph as
a BFS-layered vertical flow — unreachable states last, region membership re-derived spatially,
hand-drawn curves straightened, and idempotent, so a second Tidy moves nothing. **Build from scenes**
seeds a vertical column at the view centre.

**Build from scenes is a top-up now**, not a rebuild: scenes already bound to a state are skipped, so
running it again after capturing new scenes adds only the missing ones instead of duplicating the whole
graph. The button disables when every scene has a state, and shows the missing count when they do not.

**A state whose scene was deleted stops being pixel-identical to an unbound one.** The node carries a
scene-missing warning, the inspector explains the dead binding and offers an undoable clear, *Edit
timeline* no longer renders as a silent no-op, and a `recallScene` entry action pointing at a dead id
warns the same way. Deliberately **no auto-cleanup** when a scene is deleted — a cascade that quietly
unwires a flow is worse than a warning that doesn't.

Two details worth keeping: the wheel handler is a native non-passive listener, because React's root
`onWheel` is passive and its `preventDefault` was a console-warning no-op; and the auto-fit fires when
states *first exist*, because the editor can mount before the project arrives.

### An LED fixture reads as the device it is

On the 2D canvas a fixture was a plain rect that disappeared over bright content. It now has a blue
hatched body (one `.fixture-hatch` class, flipped red on selection through `--hatch-c`), so it stays
visible over anything, and **a resize handle on every edge**, anchored on the opposite edge and
rotation-aware through the existing anchor correction.

The created rect is also **derived from the pixel description** instead of being a fixed square: at 4px
cells, a strip is `ledCount` wide by one cell tall, and a matrix keeps its Cols × Rows aspect. It
re-derives on count and shape edits *only while the rect is still pristine* — the first hand-resize
makes it the operator's forever. Saved projects hold the old 0.2 square, which matches no derivation,
so **existing rigs are untouched by construction**.

### Undo reaches the rest of the document

The machine viewport wrote through a bare setter while `stateMachine` **is** in the undo snapshot. So
graph edits were not merely un-undoable: undoing any unrelated recorded gesture **silently reverted the
graph work done since**. Writes now record through the single chokepoint, coalesced per gesture — a live
bezier drag or a typing burst is one step, and 500 ms of quiet starts the next. Node and region drags
gained the Stage's moved-latch, because a drag-less click must not commit a no-op patch that recording
would turn into a junk step eating the operator's next `Ctrl+Z`.

That finished a sweep of every authored slice: each one now records, or is excluded on purpose with an
honest reason.

- **Scene deletion records.** `Ctrl+Z` resurrects the scene, its timeline, its cue cells, and heals any
  scene-missing states it stranded. The confirm now says *"Ctrl+Z can bring it back"* instead of lying
  the other way.
- **Surface deletion records**, with the asymmetry spelled out in the confirm: the surface returns, the
  projector-output binding does not, because `projectorOutputs` is deliberately outside the snapshot.
- **The 3D scene writers record** — add model, remove model, scene config — all discrete commits.
- **The gizmo commit paths stay record-free on purpose:** gizmos latch history at drag start, so a
  second post-mutation record would make the next `Ctrl+Z` a visible no-op. An invariant guards **both**
  directions.
- **Asset relink and delete stay un-recorded.** `assets` is outside the snapshot, so recording them
  would produce a *torn* undo — clips restored, library entry still gone — and their "can't be undone"
  confirms stay truthful.

### The engine has a frame rate now — and asking faster was making video *worse*

Heavy video stuttered: a looping clip, or a track with several clips, would visibly stop and start.
Three attempts to fix it in the decoder failed (one made it worse and was reverted) because they were
aimed at the wrong thing.

Every engine tick asks each video layer's codec for the exact frame at the playhead. **Asking faster
than the decoder can serve does not produce more pictures — it produces misses**: the decode ring hands
back the nearest frame it holds instead, and a burst of those is exactly what an operator sees as a
hitch. The engine ran at display rate, so on heavy media it was asking for frames nobody could supply.

Measured on a 1080p60 HAP show looping every 14 s:

| engine rate | exact frames missed | worst half-second |
|---|---|---|
| uncapped (~60 Hz) | **19.0%** | 78 |
| 25 Hz | **0.27%** | 9 |

Every scene cut was clean at the lower rate. The clue that found it: the **projector** window, decoding
the same media but only for the one surface it draws, missed **0.007%** throughout — the window doing
*more* work had almost no problem, which pointed away from the decoder and at how often it was asked.

> **Correction (2026-10-22).** The measurement above stands; its explanation does not hold for HAP. The
> engine tick never asked HAP video for its frames — HAP layers and surfaces are asked at the display's
> rate by their own loops, before and after this release — so the setting did not reduce those asks. What
> it does reduce is the engine's own work (and MP4 surfaces' asks), which is the likelier reason video
> got smoother; that has not been re-measured. Also, the engine can only tick when the display
> refreshes: on a 60 Hz display a setting of **25 actually runs at 20**. See
> [Preferences ▸ Engine](docs/user-guide/12-preferences-monitoring.md).

**Preferences → Engine → Engine rate (fps)**, default **30**. It is *not* the Art-Net rate — the wire
keeps running at **FPS** with keep-alive, so a slower engine never starves a node; only new pixel data
arrives less often. Machine-scoped, because the right value depends on the computer's disk and GPU
rather than on the show.

Also ships the instrumentation that found it, since three wrong guesses preceded it:
`window.__artluxLayerGaps()` (clip switches vs frames with no picture) and `__artluxHapPulls()` (who is
pulling on a decode ring, at which index, with what cached).

### A heavy show opens without reading itself

The cold-start gate held the show until the opening look was decoded — and had **never once reached
`ready`** on any project. It always failed open at its deadline, so the readiness logic, and the codec
pre-roll that exists to serve it, applied to nothing. Underneath it, everything scaled with the size of
the project rather than with what the show was about to display.

Measured on a 60-scene / 2400-clip / 3000-LED project over 2.3 GB of real HAP + H.264, and on a real
venue show:

| | before | after |
|---|---|---|
| bytes read over IPC at open | 887 MB | **0 MB** |
| peak main RSS | 1963 MB | **284 MB** |
| codec residency, walking show | 3793 MB, climbing | **~250 MB, flat** |
| cold-start gate, real project | 17.1 s, armed by TIMEOUT | **7.3 s, armed by READY** |

**Media streams instead of being read whole.** A privileged `artlux-media://` scheme answers HTTP Range
from a read stream, so a decoder pulls the byte windows it needs and nothing holds a file in memory — a
1 GB HAP `.mov` used to cost 2.3 s of read and take main's RSS from 125 MB to 3.7 GB for a few megabytes
of actual want. Only what the open project references is served, and closing a show revokes it. It also
deletes a correctness hazard: *"the blob has not landed yet"* was a state the timeline carried, and it is
what let a warm pool promote on an empty element — the show starting on black.

**Warming became a relevance window** rather than every clip in the document, **the residency budget now
binds** (it was bypassed by its own protect set, and a demoted pool never released its decoders at all),
and **the look-ahead is ranked** by how soon an edge can fire — including `fromAny` global rules, which
the old filter could never match, so the edge most likely to fire in an interactive show was the one edge
never preloaded.

**Three bugs surfaced only by measuring.** The gate waited on audio conforms that take *minutes* (a
transcode, not a decode). HAP keyed its decode ring by path alone, so a file used by both a surface and a
timeline layer had two playheads over one ring, each evicting the other — 88% ring miss. And a pre-roll
shared its retention claim with playback, so a 1 GB clip cycled 0 → 3 → 0 MB of cached frames forever —
that last one is what kept the gate from ever arming ready.

Also: the boot fraction is a ledger now (it could previously go backwards, or read `n/0`) and says what it
is waiting on; a warm scene keeps its **sound** loaded, so a cut into it no longer eats a sting's attack;
thumbnails persist in `<project>/.artlux-cache/`; the media grid is windowed; and
`SmTransition.waitForContent` lets an unattended installation wait briefly for a destination's picture —
off by default, because a GO in front of an audience should fail fast rather than hang.

Full record, including what was measured and **dropped**:
[plans/preload-optimization.md](plans/preload-optimization.md).


### …and the four places that assumed the engine ran at display rate

Capping the engine did not just change a number — it invalidated an assumption four unrelated places had
baked in, and every one of them was invisible in the editor preview. Found by running a **fullscreen
projector output in broadcast mode**, which is the path the rest of this release could not exercise.

**Three producer/consumer seams, all gated at 33 ms.** Each was written when the engine always ran faster
than it was sampled, so "every other tick" was stable. Against a 30 Hz producer they alias: sub-millisecond
jitter drops a whole update.

| Seam | Symptom on the wall |
|---|---|
| Transport → projector | The playhead arrived 33, 33, **66**, 33 ms apart. A projector decoding a HAP layer *locally* uses it as its time base → a visible hitch |
| Frame pump → projector | A codec's drawable generation only advances when the engine asks, so pump and producer beat against each other and frames were held |
| mp4 refill | `pump()` ran only from `frame()` — **the decoder refilled only when asked**. Half the asks, half the refill rate at a cold clip entry → most of a second of missing video |

The gates are now finer than any selectable producer period (15 ms passes every tick at both 30 and 60 Hz),
and the mp4 decoder tops itself up from its **own** rAF. Shipping did not get more expensive: the generation
dedup still decides when a bitmap is made. The consumers that *cannot* dedup — live sources with no
generation, the render-from-projector layer streams, the referenced-surface budget — explicitly keep the
original cadence.

**The fourth was the tablet's health tiles**, which is the one nobody would have reported. Both thresholds
were absolute (`fps < 50`, `p99 > 25 ms`), written when 60 Hz was the only possibility. A perfectly healthy
30 Hz show reads 30 fps with a ~33 ms p99 — so an unattended venue's remote would have sat **permanently
amber**, which is worse than no indicator: it teaches the operator to ignore the colour. Now judged against
the show's own frame period. The long-frames tile needed no change; it was already relative (`p50 × factor`),
which is the pattern the other two should have followed.

Verified in broadcast on a real fullscreen output, after resetting every counter so the window contains no
boot noise: **0 gap events across 5 clip switches, 0 HAP ring misses in 3055 asks, 5442 pump ships with 0
aliased skips**, frame delivery 33.3 ms median / 33.5 p95 / 66.5 max. The same run before the reset — which
included boot — showed 492 gaps and an 816 ms pump stall.

**And the Art-Net question is now measured, not argued:** `artlux_render_fps 30.12` with
`artlux_output_fps 61`, live in broadcast. A slower engine does not starve the wire; the native pacer sends
at its own rate with keep-alive.

### The design system is a page you can look at

`docs/design-system.html` renders every choice in DESIGN-SYSTEM.md **as the thing itself**: the surface
ladder, contrast-annotated text tiers, the hover/press film on working buttons, the z-tier cascade, live
kit mocks, the patterns, both brand marks, and a to-scale splash. The app's own IBM Plex faces are
embedded and the wordmark geometry comes from `shared/brandMarks.ts`, so it is exact offline with no CDN.
Dark-only, like the system it documents. Assembled by hand this once and **not wired into the build** —
regenerating means re-deriving from the doc and `tokens.css`.

### Also

- A calibration import reaches a projector window that **opens later**. It was sent when an output was
  *enabled*, which is before the window exists and its bridge port is up, so it landed on nothing.
- Contribution registries **replace by id** instead of appending. Four of them did not, so a plugin
  activating twice mounted its panels twice — a projector window reached eighteen canvases in one
  session of edits.
- **A measurement that had spread to three files was wrong.** "A calibrated output takes the app from
  60 fps to 17.6" compared two *different projects*; controlled, it was 38.9 against 34.4. It had been
  quoted into `runProfile.ts`, the plugin host and an invariant's rationale, and was the stated reason
  for a design decision. Corrected in all three.
- **A dropped download exited 0 and reported success** — which is how the first v0.25.2 build failed, on
  a missing VC++ redistributable that only surfaced four minutes later. All three fetch scripts settled
  their promise on four events, and a response that stops *without ending* hits none of them: `.pipe()`
  calls `end()` only on the source's end, the long-sent request never errors, and an unsettled promise
  keeps nothing alive, so the loop drains and node exits clean. One shared `scripts/lib/download.cjs`
  now pipes through `stream.pipeline()` (which is what detects a premature close), writes to `.part` and
  renames only after a size check, and retries three times. mediapipe's copy was the worst of the three
  — it skipped on `size > 0`, so one dropped connection would have parked a truncated pose model on disk
  that every later run accepted. Guarded by an invariant, which itself first shipped inspecting **zero**
  files because it walked `.ts`/`.tsx` only and passed.
- **A tooltip-wrapped child that carries a ref stopped logging a React 19 deprecation.** Refs ride on
  props now, and the clone-time merge read `element.ref` first — so every such child logged on render.
  Surfaced by the state-graph smoke test's console-error check, the first time it visited Scenes & Cues.


## v0.25.1

### Broadcast mode starts, and says so when it cannot

**The tray icon is back.** Broadcast is the one mode with no window and no menu, so the tray — and its
**Quit Broadcast** item — is the operator's way out of a running show. In an installed build it was
never there: the icon it loaded lives with the *installer's* artwork, which is not shipped inside the
app, so the tray silently failed to appear on every packaged run and left `Ctrl+Shift+Q` as the only
way to stop a show. It loads the app's own icon now.

**A show that cannot start no longer pretends to run.** If the interface fails to load at all, a
`--broadcast` or `--headless` install used to stay alive with no window, no output and nothing in the
log — holding the network ports and the audio device, invisible, indefinitely. Every check that could
have noticed was waiting for the interface to *finish* loading, which is exactly what had not happened.
It now reports the failure and exits, so a supervisor or the watchdog can act on it.

*For developers:* **Launch in Broadcast Mode** did nothing when run from `npm run dev`, and the process
it left behind broke the next run. A relaunch inherits the dev-server address but the exit that
performs it is what shuts that server down, so the new process loaded a port nobody was serving.
Broadcast and the calibration profile now run the **built** renderer — run `npm run build` first. See
[DEVELOPMENT.md](docs/DEVELOPMENT.md) and [OUTPUTS.md](docs/OUTPUTS.md).

### The watchdog can see a white screen

An unattended install had one way to die completely quietly. A single bad value in a project file can
make the interface throw while it is drawing; when that happens the whole UI unmounts and the window
goes blank — but the process **stays alive, stays responsive, and keeps its event loop turning.** Every
detector the watchdog had was looking for something that *stopped*, and nothing had. The output
engine's keep-alive kept re-transmitting, so the rig held its last look and the wire looked busy. The
projectors were the same lie: a video output froze on its final frame, while a generative one carried
on animating off its own clock and looked perfectly healthy.

So the venue showed a plausible picture, nothing alarmed, and nobody found out until the client called.
The one detector that *could* have seen it — the render-loop heartbeat — was armed only once the
interface had run at least one frame, which meant **a project that crashed while opening was never
detected at all.** Dead, silent, and invisible to every tier, indefinitely.

Three changes, each covering the others' blind spot:

- **The UI reports its own crashes** to the process that can do something about it. Every window
  reports; every fault is written to the watchdog's audit log — **including with the watchdog switched
  off**, which is how an editor install gets a record too. Armed broadcast installs relaunch.
- **A UI that never appears is now a fault.** The stall clock starts when the window finishes loading,
  not when the first frame arrives, so a project that crashes on load is treated like one that froze.
  Cold starts get a longer allowance than mid-show stalls, so a slow venue is not relaunched for being
  slow. This works even if the crash-reporting path is itself what broke.
- **Projectors stop lying.** If the main window goes quiet for ~5 s, each output goes black and re-shows
  its "Waiting for the main window…" caption. ⚠ **A venue unknowingly running on a frozen frame will
  now visibly go dark** — that is the fault becoming legible, not a new one.

Crash-on-load still ends with the circuit breaker tripping and the install down. The difference is that
it is now a dark install that **alarmed, wrote an audit trail, and reads `breaker tripped`** in
Preferences and on the tablet.

**And an operator gets a way out instead of a relaunch.** A crash that takes the whole interface now
shows a recovery screen rather than a blank window. If the *same project* fails to open **twice**, the
app offers **Start in Safe Mode**: it opens empty, with the default layout, and **does not reopen the
last project** — the autoload is the trap, because a project that crashes on load reopens itself every
launch until someone edits settings by hand. **Your project file is not modified.** It stays in *File ▸
Open Recent*, one click away once it is fixed. A crashed *panel* is not this: panels are contained
individually, so one shows a small card while everything else, output included, keeps running. Plugin
panels are contained too — in the editor, in Preferences, in the 3D scene and in a projector window,
where a throwing overlay used to take the output canvas with it.

Fixed alongside: closing the detached Docs window closed the editor; and a tripped circuit breaker
no longer writes a refusal line every second into a log that is only trimmed at startup — on an install
that has, by then, stopped starting.

### An LED fixture is no longer offered a DMX profile

Selecting an LED fixture used to open its parameters column with **"Choose a DMX profile…"**. It read
like an explanation of what a DMX profile is. It was in fact a conversion: it pinned the fixture's LED
count to 1, **unbound it from its surface** — losing the mapping — seeded a full channel block, and
**repatched the entire rig**, because a 14-channel head where a 120-channel strip used to be leaves a
hole that every fixture patched after it slides into. Nothing about the button said any of that.

The *DMX Profile* section is now shown for **light fixtures only**, and **Clear** is gone from it — that
was the same trap mirrored, turning an aimed moving head into a one-pixel strip bound to nothing.

**The kind is decided where the fixture is created**, where there is nothing yet to destroy: *Add
Fixture* (or Library ▸ **LED Templates**) gives you a strip, Library ▸ **Light Fixtures** gives you a
head. Added the wrong one? Delete it and add the other — a cost you can see, instead of a repatch you
cannot. A light still gets **Change…**, which swaps it to another profile or mode, and remains the way
out of a profile this machine's library does not have.

## v0.25.0

### The workspace is yours to arrange, and the engine no longer depends on it

Two things landed together, and the order matters: the second is only cheap because of the first.

**The rendering engine stopped depending on the UI.** The frame loop used to live in a `Stage` effect and bailed out if a DOM node was missing, so unmounting one component stopped Art-Net mid-show. It now lives in `renderer/engine/frameEngine.ts`: it starts itself when its module loads, reads no DOM at all, and reaches the native output engine over its own MessagePort. Proven by deleting the Stage's canvas *and* its container out of a running app while the native engine held 61 Hz — and re-provable any time with `node scripts/test-engine-output.cjs`.

That deleted the invariant every previous workspace design had to be built around.

**So the workbench became rearrangeable.** In any of the nine contexts you can drag a panel by its tab into another group, drop it on an edge to split, reorder, collapse, close it, add any panel from a menu, and reset the workbench to what it ships as. Per context, remembered, surviving a restart. It is on by default; *Preferences › Appearance › Dockable workspace* turns it off and restores the fixed layout exactly.

**It cost the plugin SDK nothing.** The arrangement is *compiled* from the flat manifest a context already declares, so contexts and plugins keep declaring what they always did — and because the absence of a saved arrangement is what triggers the build, upgrading changes nothing you can see: your column widths, dock height and dock tab come across.

**The editor also got quieter.** The timeline panel was re-rendering itself ten times a second for ever, in eight of nine contexts, to move a few characters of text — a clock sampled into React state. Removing it, and taking the ruler and toolbar out of a clip drag, took the idle editor from **177 ms/s of React work to 0.0**, and the frame-time tail with it: **p99 54 ms → 21 ms, long frames 18 → 0**.

*Full reasoning: [plans/engine-decoupling.md](plans/engine-decoupling.md) and [plans/dockable-workspace.md](plans/dockable-workspace.md), each carrying its own work-package tracker with what was measured and what was deviated from.*

### The timeline is a drawer now, and there are two fewer workbenches

The rail is down from **eleven contexts to nine**, and the timeline is not one of them. It is a full-width
**drawer** that eight of the nine workbenches pull up with **Ctrl+T** (or View ▸ Timeline, or a click on
the collapsed strip at the bottom of the window), with open/closed and height remembered **per
workbench**.

The reason is a mistake we nearly made. The light-show work needed the 3D scene and the timeline on screen
together — to record a lighting take against the rig you are aiming — and the only way to get that was a
twelfth context. Which exposed the real problem: **the timeline is a tool, not a place.** You want it
*while* cutting against the 2D stage, *while* recording a take against the 3D rig, *while* authoring a
scene's timeline from the cue grid. Reaching it cost you the viewport you were working in.

So it became a drawer, and the `timeline` context had nothing left of its own — its program monitor is the
`Program` dock tab (the same full-bleed component) and its media library is a new `Media Library` dock tab,
both now in **Mapping** along with Collect Assets. Two side effects worth having: the timeline **no longer
remounts** when you change context (it did, every time, losing your zoom, scroll and clip selection), and
the Show Machine's *Timeline* button and a scene card's *Edit Timeline* now open the drawer **underneath**
the graph or the cue grid instead of taking it away.

**`Tracking` merged into the 3D context, retitled Venue & Rig.** It had become a near-duplicate: no
browser column, one parameter section the 3D context already carried, and a default layout whose whole
purpose was to get the 3D scene on screen — because the 3D scene is where live blobs are drawn. Its four
plugin monitors (OSC, Trigger Zones, Pose, Augmenta) are dock tabs there now, in a dock region that was
previously empty. Venue & Rig also gained the DMX Profile + Channels parameter sections and a **Record
Lighting Take** action, so the whole light-show loop happens in one place.

Also fixed, found while merging: turning split view on inside a 3D context produced an **empty left pane**
— the shell pins the 3D scene to the right pane, so there was nothing to show. A context whose viewport is
the 3D scene now names a `companion` for the other pane; Venue & Rig names the 2D stage, which restores the
stage-beside-3D arrangement Tracking used to provide, as a toggle rather than a rail entry.

Your saved workspace is migrated: an install sitting on `Timeline` or `Tracking` opens on Mapping or Venue
& Rig rather than an unselected rail. Two new invariant guards were added for the failure modes this
touched, both of which are silent by nature — a menu entry or a plugin's dock tabs that resolve to a
context that no longer exists, and a context whose declared layout omits a banked flag (which made the
drawer's per-workbench memory behave like a global one on first run).

### Also in v0.25.0

> **The first release since v0.21.0.** v0.22.0, v0.23.0 and v0.24.0 were each prepared — version bumped,
> changelog written — and never tagged, so no build was distributed. This release therefore carries all
> three of those sections below as well as this one. It is also the **first release published with a
> `LICENSE`**, a settled JUCE election, and third-party notices that match what the installer actually
> ships (see [`NOTICE`](NOTICE)).

### A startup splash that says what actually loaded — and who made it, under what licence

ArtLux now opens with its own splash window: the wordmark and version, a plain-language explainer of what
the program is, **a console reporting every native addon and plugin as it loads**, and the credit +
licence line. It closes itself once the editor is up and the report is complete; click it or press Esc to
skip. **Preferences ▸ Appearance ▸ Startup splash** turns it off, and it never opens in `--headless` or
`--broadcast` — broadcast is the watchdog's relaunch mode, where an always-on-top window would flash over
live projector output, mid-show, unattended.

The console is the reason it exists. Every native-backed feature in ArtLux **graceful-degrades on
purpose**: a missing `.node` disables its feature, logs one line, and the app boots looking perfectly
healthy. On a load-in nobody is reading a terminal, so "why is there no NDI on this machine" — or worse,
"the audio UI all works and nothing plays" — cost real minutes to diagnose. Now each thing reports itself
on screen: `✓ loaded` / `! degraded` / `· inactive` / `✕ FAILED`, with what is missing and how long it
took. Nothing on it is faked — a row appears when that plugin's `activate()` actually returned, the
progress bar tracks the two real waves (main process, then renderer), and there is no spinner because
activation is synchronous. A plugin that *throws* at activation used to leave no trace outside
`console.error`; it is now a red line an operator can read out over the phone.

Plugins report via a new optional `status?()` on both SDK halves ([docs/SDK.md](docs/SDK.md)). `off` is
kept distinct from `degraded` on purpose: `nvwarp` is `off` on every machine without a Quadro/RTX-pro GPU,
and a splash that opened on "2 need attention" when nothing is wrong would teach operators to ignore it.

### ArtLux has a licence, and the JUCE question is settled

- **[`LICENSE`](LICENSE)** — a Non-Commercial Educational Licence, © **Zaki Jawhari and Bérenger
  Recoules**. Education, teaching and academic research are free; **commercial use is not permitted** —
  paid or sponsored shows, client work, promotion of a commercial product or venue, resale, or
  redistribution for a charge. It is deliberately **not** an open-source licence.
- **JUCE 8 → the free Starter tier, one seat per author, held personally**, recorded in [`NOTICE`](NOTICE)
  with the clauses quoted. JUCE offers AGPLv3 *or* its EULA; **AGPLv3 is expressly not elected**, because it
  would both force this application's source under AGPL-compatible terms and grant recipients the very
  commercial rights the licence above withholds. **Educational was rejected despite the authors qualifying
  for it** — §1.2.4 makes it endure only "for the period of time the Education Licence requirements are met",
  so it would lapse at graduation and take the right to keep distributing with it, and it bars "promotional"
  use, which catches exhibitions and open days. Starter is free, perpetual, and its
  revenue test on an individual counts only income *from use of the Framework* — zero here, and kept there by
  `LICENSE` §2.
  `JUCE_DISPLAY_SPLASH_SCREEN=0` is reconciled against that election, and ArtLux's own splash credits
  JUCE regardless.
- **libspatialaudio's LGPL static-link relinking obligation** is discharged by a written offer
  (`LICENSE` §5): object files + build instructions on request.
- Three of the five open licensing questions in `NOTICE` are now closed; the rest are named as still open,
  including that nobody has confirmed the Starter revenue test with JUCE. `appId` and the GitHub release
  owner still read *urbandronedesign* — those are machine identifiers (upgrade identity, release URL) and
  changing them would orphan installed machines; authorship is `LICENSE` + `shared/credits.ts`.

The credit and the licence line are a **licence requirement** (`LICENSE` §3), not chrome, so they live
once in `shared/credits.ts` — the same one-source treatment as the brand marks — and both the splash and
the About dialog are guarded by `verify:invariants` for rendering them. About's explainer had already
drifted from `package.json`'s description, and its footer credited a party that is not an author.

### Also

- **`bg-bg-stage` was a documented Tailwind class that never existed.** DESIGN-SYSTEM §1.1 has listed it
  from the start, but the `bg` colour key was missing from `tailwind.config.js`, so anything written from
  that row rendered **transparent** (Tailwind drops unknown colours silently). Found when the splash
  console's well had no background. The class is now real.
- New [DESIGN-SYSTEM §9](docs/DESIGN-SYSTEM.md) documents the splash: sizes, the four bands, and the rules
  that are load-bearing rather than taste (why red is confined to a badge, why `off` isn't a problem, why
  nothing 10–11px is on the dim text tier).
- **The MIT HRTF dataset was reviewed** and is MIT-licensed ("Copyright (c) 2007 Aristotel Digenis · Credit:
  Bill Gardner and Keith Martin"), so it is redistributable with that credit — which `NOTICE` now carries. No
  SOFA dataset is bundled at all (MySofa is deliberately not provided), so no SOFA terms attach.
- **The splash reveals on three paths, not one.** `ready-to-show` **does not always fire in a packaged
  build** — the editor window has known that for a long time, which is why it reveals on three. The splash
  was first cut relying on that event alone, and in the packaged installer it never arrived: the window was
  created and never shown, and because its close deadlines are measured from the show time, `Date.now() - 0`
  read as "long past" and destroyed it silently. It now reveals on `ready-to-show`, `did-finish-load` and a
  backstop timer, and refuses to close a window that was never shown. `verify:invariants` fails any
  main-process window reveal that depends on `ready-to-show` alone.

## v0.24.0

> Prepared but **never tagged** — no build was distributed. Released as part of v0.25.0 above.

### Keyboard shortcuts are configurable

Shortcuts used to be a static prose list in the Help panel, hand-maintained and quietly out of step with
the real bindings, with the actual keys hardcoded across a dozen independent handlers. That list is gone.
There is now one registry of every rebindable action, one keymap the handlers consult, and a full-page
editor (**Help ▸ Keyboard Shortcuts…**): an Excel-style table, one ruled row per action grouped by
category. **Click a shortcut cell and press the keys** — the cell records directly, no separate button —
and it applies and persists at once, with a per-row reset and **Reset all**. Colliding keys are blocked
*within a scope*
(Global / Timeline / State graph / Projector), while the same key may be reused across scopes on purpose,
since a Timeline shortcut only fires while the timeline is focused. Overrides are saved to
`artlux-prefs.json` as deltas from the shipped defaults. See [docs/SHORTCUTS.md](docs/SHORTCUTS.md).

### The first run of a show is smooth

A show's opening seconds were the worst seconds it had: on a real 1080p60 HAP project the editor went
61 → 22 → 61 fps over the first half-minute, with 251 decode-ring misses (each one a repeated frame on
the wall) and frame times spiking past 200 ms. Three causes, all measured, all fixed:

- **The show started on an empty decode buffer.** The cold-start gate waited for each layer's *first
  frame*, and a decode-ahead codec starts empty — so playback opened by missing the next hundred
  frames. Codecs can now report a primed buffer (`VideoCodec.preRoll`), and the gate's polling is what
  fills it. 167 of those misses lived in the first ten seconds; they are gone.
- **A waveform pulled a whole video into memory.** Drawing a clip's soundtrack blob-read the *source
  video* — a 1 GB HAP `.mov` read whole in 2.3 s, main's resident memory from 125 MB to 3.7 GB, its
  event loop stalled 1.7 s, and every HAP frame decode is answered on that same thread. Waveforms now
  decode audio containers only; a video's sound belongs to the audio conform.
- **Filmstrips competed with the show.** Thumbnails held off while the gate holds (and for a beat
  after — releasing them *on* the arm merely moved the stutter into the first seconds of playback),
  one job per second while the transport runs, and never a fresh whole-file read mid-show.

- **The show did not start at the top.** The transport runs from launch, so the playhead advanced for
  the entire preload: a project that took 11 s to get ready began its show **11 seconds in**, with the
  audio bed already playing under a picture that had not appeared. Both clocks are now rewound to their
  in-points the moment the gate releases — unless the operator armed it themselves by pressing Play,
  in which case the playhead is theirs.

Same project, same machine, after: **61 fps on every sample from launch to steady state**, zero long
main-thread tasks, and 1.27 GB of startup file reads reduced to 0.5 MB.

### Clips can no longer be stacked on a track

Two clips could be dropped at the same spot on the same track. The engine tolerates it — `activeClip()`
takes the last match — so nothing broke visibly, and that was the problem: the covered clip stayed in
the document, invisible and unpickable, saved and reloaded forever. (One real project carried two copies
of the same file overlapping by 29.9 s.) Drags now slide against their neighbour, trims stop at it, and
every drop lands at the nearest free start — computed at creation, not at drop, since three paths probe
the file's duration first and the length decides whether a gap fits. See
[docs/TIMELINE.md](docs/TIMELINE.md#key-design-decisions-read-before-extending).

### HAP: an unplayable file fails once, and one decode serves every window

Two defects found while investigating a report of 20 fps with HAP on two surfaces and one output.
Neither is confirmed as that operator's cause — measurements ruled out the canvas reads, the IPC
bandwidth, and the surface→output topology, and their picture plays normally — but both are real.

**An undecodable HAP used to retry forever, at full speed.** `open()` accepted any `Hap*` fourcc without
decoding anything, so the codec claimed files it could not play — **HAP Q Alpha (`HapM`)** above all, a
multi-image format carrying two textures where the decoder reads one. Every frame then failed, and the
renderer's decode-ahead ring re-issued three decodes per frame, forever, each doing a real seek + read
of a multi-MB sample in main and logging a warning, with black on the output. Now the native `open()`
validates the first frame's section header and refuses the file with one line naming the variant
(re-export as Hap Alpha `Hap5` for transparency); the ring remembers failed frames and gives up on a
file after a few; the main-side warning is once per path. See [docs/CODECS.md](docs/CODECS.md) for the
variant table.

**Decode work no longer multiplies by the number of outputs.** Every projector window runs its own
decode ring, and main had neither an in-flight dedupe nor a cache — so two windows asking for the same
frame ran the native decode twice. Worse, a mirror walked *every* layer in the document, so a projector
showing an image still decoded the timeline's HAP video. Decodes are now shared (in-flight dedupe + a
byte-bounded recent-frame cache), and a projector decodes only the layer it actually draws. Both guarded
by `npm run verify:invariants`.

### The show waits for its content before it starts

Opening a project used to start the show on the **next frame**. Everything that loads content is
fire-and-forget, so the state machine entered its initial state and ran its `play` action over decoders
that held nothing: a `<video>` below `readyState 2` is undrawable and the compositor clears to black, so
the opening seconds went out **black on the projectors and on Art-Net**, with the bed silent under them
(measured on a cold boot: ~6 s of genuine load) — and an `afterDelay` on the opening state burned its
dwell while the audience looked at nothing.

The machine is now **held** on every project open until the opening look is actually decoded — the first
frame of each of the opening scene's layers, the surfaces' own video/image media, and the audio plugin's
engine loads and conforms (plugins register their own readiness through the new `host.boot` service).
It **always fails open**: after *Preferences ▸ Engine ▸ Preload wait* (default 15 s) the show starts
regardless and the log names what never loaded. Live sources — camera, NDI, Spout, DMX-in, tracking —
are never waited on; one dark venue because a sending machine was off is not a trade worth making.

**The outputs say so too.** While the gate holds, every open projector window draws nothing and shows a
dim **PRELOADING SHOW** sign naming its surface — in the editor exactly as in broadcast. A projector is
pointed at a wall, and half a look (one layer on its first frame, the rest black) reads as *the show is
broken* to anyone standing in the room. It clears by itself. The LED output is not held: `Stage` must
keep publishing frames or Art-Net stops, so fixtures show whatever the surfaces have during the wait.

Pressing Play during the wait starts it immediately. The status bar shows a *Preloading n/m* chip, and
the show-control tablet says "Loading show content" rather than showing a stopped transport. Every cold start goes through the same door — editor open,
`--project=`, the watchdog's relaunch, the playlist's next show. See
[docs/STATE-MACHINE.md](docs/STATE-MACHINE.md#the-cold-start--the-show-waits-for-its-content-servicesbootgatets).

Also fixed on the way: a warm pool whose blob landed *after* its pre-roll pass waited for a later
`warm()` that, for the scene the show opens on, never came — that pool promoted on an empty element.

### The browser and parameter columns resize — and stay resized

Every workbench's side columns were hard-coded (288px / 320px). That was fine for an outliner and wrong
for everything else: a media library at 288px shows two tiles, a wide fixture patch reads as a column of
ellipses, and on a 4K panel both looked like slivers next to the viewport.

Both columns now **drag from their inner edge** — a handle over the viewport edge, the same idiom as the
dock and the timeline region — and **double-click resets** either to its default. The widths are banked
**per context** like every other size, so a wide media browser in Timeline does not force a wide
outliner in Mapping, and they persist to prefs, so they survive a restart.

The cap is the window width minus the other column minus ~420px, rather than a fixed number: the app is
also UI-scaled 80–200%, so a static cap either starves the viewport at 100% or wastes half a 4K panel.
A saved width too wide for the current window is clamped **for display only** — un-maximizing never
permanently shrinks a column you sized on a big screen. See
[docs/WORKSPACE.md](docs/WORKSPACE.md#the-two-side-columns).

### Media Library — **Scan** for media added by hand

Import copies files into the project, but on a venue machine most media arrives the other way round:
someone drops it into `assets/video/` in Explorer, off a USB stick or a sync tool. Those files were
**invisible in the library forever** — they showed up only if something happened to reference them *and*
Collect Assets ran.

The Media panel's import row now has a **⟳ Scan** button. It walks the project's own `assets/` tree
(recursively, into sub-folders you made yourself) and adds a library entry for every media file the
library doesn't already have — **reading only: nothing is copied, moved or rewritten**, so it is safe to
run at any time and running it twice does nothing. Files are typed by extension rather than by which
folder they sit in, dot-files and unknown extensions are skipped, and `.lblob` takes are left to the
timeline that owns them. The result is reported in the panel ("added 3 files" / "no new media"), because
a scan that found nothing must not look like a click that did nothing. See
[docs/ASSETS.md](docs/ASSETS.md#scan-media-added-by-hand).

### Media Library — search on top, and large / medium / list views

The search box was an 80px input wedged at the end of the wrapping filter row — the last place you look,
at the narrowest it could be, for the control that answers *"where is that file"*. It is now the **first
row under the title and spans the full width of the column**, with a clear (×).

The grid was a hard `grid-cols-2`: two absurd tiles when the browser column was wide, two cramped ones
when it was narrow. Tiles now **auto-fill** the available width, and a switch at the right of the filter
row picks the density — **large icons / medium icons / list**, as in Explorer. List view trades
thumbnails for names, which is what you want when the show has two hundred files. The choice persists in
prefs (`WorkspaceLayout.mediaView`), so the density you picked for your screen is still there tomorrow.

Also added: `useLayoutValue(sel)` — subscribe to ONE layout key. `layoutStore.set()` fires per pointer
tick during a resize drag, so an always-mounted sidebar reading the whole layout object would re-render
(and rebuild its usage index) all the way through someone dragging the dock.

## v0.23.0

> **Also carries everything under v0.22.0 below.** That version was prepared — package.json bumped, its
> changelog section written — but never tagged, so no v0.22.0 build was ever distributed. The last
> released version is **v0.21.0**; a v0.23.0 release would be the first to carry either set of changes.

### ⚠ BEHAVIOUR CHANGE — the editor is context-driven; layout presets are gone

The editor was one fixed three-region layout, and every feature added since (projector outputs,
calibration, the timeline, scenes/cues, audio, tracking, show-control) had to be bolted on as **a modal
or a dock tab**. Half the app was reachable only from a menu, the right-hand panel showed the same
section list whatever you were doing, and a plugin could contribute exactly one thing: a modal.

The shell is now built from **workspace contexts** — one active workbench at a time, chosen from a 48px
rail down the far left, each declaring its *whole* shell: browser column, viewport, dock tabs, parameter
sections and action bar. A context is a **manifest of panel ids** and owns no components, which is what
lets `contextRegistry.extend()` give a plugin the viewport of a context it does not own.
Canonical doc: **[docs/WORKSPACE.md](docs/WORKSPACE.md)**.

**Eleven contexts, four clusters.** Build: `timeline` · `mapping` · `3d` — Align: `project` · `calib` —
Show: `scenes` · `machine` · `audio` · `tracking` · `show` — App: `settings`.

**What happens to your layout.** `activePreset` migrates on first launch: `edit`→`mapping`,
`perform`→`show`, `calibrate`→`calib`. The `map`/`led` contexts merged into `mapping` and `media` was
retired into `timeline`, so a saved *active* context id pointing at one of those is remapped too — the
rail never boots with nothing selected. (Their banked panel sizes are simply left unused; nothing else
carries over from them.) Each context now keeps its **own** sizes, so switching restores that
workbench's ergonomics instead of carrying the last one's. Getting around: click the rail, `Ctrl+1..9`, `Ctrl+Tab`, the new **Context** menu (in both the
React and the native menu), or `Ctrl+K` for a command palette that searches every context *and* every
action any context declares — and switches context for you before running one.

**Almost every modal became a workbench.** `OutputsPanel`, `RoutingModal`, `StateGraphEditor`,
`AudioBedPanel`, both calibration wizards, `ShowControlPanel` and `Preferences` are contexts or panels
now; `AssetManager` was deleted outright (its detail pane folded into `MediaPanel`, whose library is the
Timeline context's browser column). Still modal, deliberately, because they are global and momentary:
About, the update notice, the audio-engine warning, and MediaPipe's floor calibration.

Three contexts have their viewport supplied by a **plugin** (`calib`, `audio`, `show`). With the plugin
disabled the host's declared viewport is the fallback, so the rail never carries a dead entry. This also
closes the ROADMAP 2b seam: `App.tsx` no longer mounts the calibration wizards or holds their state.

---

**Timeline replaced "Media & Content", and got the NLE shape.** A context may name one panel for a
**full-width bottom region** below everything else — the browser and parameter columns both stop above
it. Lanes squeezed between two side columns are too narrow to cut in. Above them sits a live **program
monitor**; its measured cost is *none* (60 fps with it open vs 61 without) because it only blits a
composite the engine already builds. The `project` context gained an **Output Preview**: one live tile
per enabled projector output, which for a surface spanned across several projectors shows what each
machine is actually putting on its screen, side by side.

**The Show context absorbed the tablet remote's whole feature set.** Schedule and project Playlist were
reachable *only* from the served PWA, so an operator at the machine could arm an unattended venue from a
phone but not from the app in front of them. The desktop Show context now carries the scene/cue/transport
deck, the wall-clock **Schedule**, the multi-project **Playlist**, and live engine/render/system
**metrics**. See [docs/SHOW-CONTROL.md](docs/SHOW-CONTROL.md).

**Preferences is a context, laid out as a mosaic.** It began as a 460px dialog over output protocol and
engine and grew into appearance, the unattended watchdog, GPU probing and every plugin's own
`SettingsSection` — a screen you read and *compare* (Engine FPS against the watchdog's render-stall
threshold; the DMX target against the OSC bind address), which a single scrolling column made impossible.
Each section is now a card, packed by CSS multi-column: 4 columns at 1392px, 3 at 1000, 2 at 700, 1 at
420. The count follows the width the shell actually gave the viewport rather than a viewport breakpoint,
because the window is also UI-scaled 80–200%. Eleven sections fit in roughly one screen instead of
~1300px of scrolling. `Ctrl+,`, the TopBar gear and the Context menu all land on it.

**Cues shows you the show, not the globals.** The `scenes` context's left column carries a program
preview and a timing monitor (both clocks) instead of the global parameter sidebar. **Tracking** got its
own parameter section in the 3D context.

### Every control now answers the pointer

Counted across `src/renderer` + `plugins`: **267** hand-rolled `<button>` elements, **193** with no
`hover:` class, and **267** — every single one, plus both kit primitives — with **no pressed state at
all**. Fixing that per site across 54 files would have drifted again by the next feature, so hover and
press are now a **floor**: one base-layer rule pair in `styles/index.css` films every `<button>`,
`[role="button"]`, `<summary>` and `.pressable`.

It is a film, not a background swap, so a selected cue pad or a toggled-on `IconButton` keeps its accent
tint and merely brightens — a blanket `background-color` would have wiped it and made *hovered* read as
*deselected*. That is what fixes the `sel ? tint : hover-classes` pattern used throughout this UI, whose
selected branch never had a hover. The strengths reproduce the palette's own steps: 5% white over
`surface-2` (`#1e1e1e`) computes to `#292929`, which *is* `surface-3`. Measured after: **642** enabled
controls across all 11 contexts, **0** not reached. Conventions:
[docs/UI-UX-AUDIT.md](docs/UI-UX-AUDIT.md) → Interaction states.

### Fixed — LED fixtures could not be selected in the 3D scene

Clicking a fixture in the 3D viewport did nothing, or worked exactly once. **Four independent causes**,
each of which alone was enough:

1. The 3D canvas mounted at 0×0 when its context was hidden, which leaves r3f's raycaster dead. It is
   now **lazy-but-sticky**.
2. `THREE.InstancedMesh` caches `boundingSphere` from the **first** raycast, and
   `instanceMatrix.needsUpdate` does not invalidate it — so `InstancedLeds` froze its pickable region and
   every later layout change (moving a fixture, editing its 3D position) made it unpickable. Hence
   "works once, then never".
3. **The actual blocker.** Venue screens are big planes and LEDs are 12mm spheres sitting *on* them, so a
   screen is almost always nearer the camera, and `PlaneObject`/`ModelObject` called `stopPropagation()`
   unconditionally — **648 of 649** probe clicks selected a screen. A model or plane now **yields** when
   an LED is in the same intersection list (`Simulator3D/pickPriority.ts`) and r3f carries the click
   through.
4. Selecting a fixture never cleared `selectedModelId`, and `Simulator3D` gates the gizmo on
   `!selectedModelId` — so the click landed with no visible effect.

A 12mm sphere is also not a target anyone can hit, so a fixture now has a **body**: one slim housing
each, drawn behind the LED line as a single `InstancedMesh` sharing one unit-cylinder geometry, so
hundreds of fixtures still cost one draw call.

### Build — the invariants these bugs kept breaking are now mechanical

`npm run verify` = **`verify:invariants` + typecheck**, and `npm run package` runs it first.
`scripts/verify-invariants.cjs` holds **10** checks, each carrying the bug it came from — the class where
the code compiles, the app boots, nothing throws, and the symptom is "I can't select my fixtures" or
"Art-Net stopped". It reads source, so it is instant. Guarded: `Stage`/`TimelinePanel` mounted exactly
once (unmounting `Stage` stops Art-Net mid-show); context switches go through `goToContext()` so a
shipped layout change actually reaches an operator who already opened that context; one 3D scene; the
`InstancedMesh` bounding-sphere recompute; backdrop objects yielding picks; fixture/model selection
staying symmetric; `EditorData` memoized; and the interaction floor staying `:where()`-wrapped so
components can still override it. **When you fix a bug of that shape, add a check** — and prove it fails
by breaking the invariant on purpose first.

## v0.22.0

### ⚠ BEHAVIOUR CHANGE — the installer is now per-machine, and provisions the PC itself

Installing on a second machine produced an app with **no NDI and no projector calibration**, silently.
Every native module degrades gracefully by design — a missing runtime logs one line to the main-process
console, disables its feature and never crashes — and a packaged app has no visible console, so a
half-provisioned machine is indistinguishable from a working one until someone reaches for the feature
mid-show.

Three build inputs are gitignored and were therefore absent from **every released installer**:
`native/calib/opencv_world4110.dll` (CI never ran `build:calib`), the NDI Runtime redistributable
(never bundled — the `customInstall` macro was a documented no-op), and the MediaPipe WASM + BlazePose
models (CI never ran `assets:mediapipe`). They went missing *silently* because electron-builder
resolves an `extraResources` source path as a **glob**: a literal path matching nothing is a skip, not
an error. The build stayed green and the failure surfaced at the venue.

**The installer now provisions the machine.** On first install and on every electron-updater update, it
installs the **NDI Runtime** and the **VC++ 2015-2022 x64 runtime** silently when absent, adds Windows
Firewall rules (Art-Net 6454/UDP, sACN 5568/UDP, OSC 10000/UDP, show-control 8788/TCP), and writes a
diagnostic report to `%APPDATA%\artlux\preflight.json`. Uninstall removes the rules and the watchdog
Scheduled Task, and deliberately leaves the two shared redistributables alone.

**`nsis.perMachine` is now `true`.** All of the above needs elevation, and a per-user one-click install
never prompts for UAC — `netsh` and both redistributable installers would have failed silently, which
is the exact failure mode this release exists to remove. ArtLux now installs to `%ProgramFiles%\ArtLux`
for all users.

> ⚠ **Existing per-user installs are NOT upgraded in place.** Windows treats the two scopes as different
> products, so the new installer will sit *beside* the old one. Uninstall the old
> `%LOCALAPPDATA%\Programs\artlux` first — step-by-step in **[docs/INSTALL.md](docs/INSTALL.md)**.
> Settings and LiDAR takes in `%APPDATA%\artlux` are untouched by either.

### A dependency preflight, and a build that cannot ship a missing resource

**`scripts/preflight.ps1`** — one dependency checker, two modes, no dependencies of its own.
`-Mode runtime` audits a venue PC: the VC++ runtime, the NDI Runtime, the installed `resources/`
against the full expected file set, GPU/driver, audio endpoints, firewall and network profile, port
availability. `-Mode dev` audits a build machine: Node/Rust/MSVC/CMake, the optional OpenCV + LLVM +
NDI SDK toolchains, and every artifact a correct `npm run package` needs. `-Json`/`-OutFile` for a
machine-readable report, `-Fix` to winget-install the two redistributables.

The check that pays for itself reads the **PE import table** of every `.node` rather than trusting
that the file exists — so `calib.node` present but with no `opencv_world4110.dll` beside it reports as
a failure instead of looking fine. It accounts for the directories the app injects itself
(`ensureNdiOnPath()`), so a correctly-installed NDI Runtime is not a false positive.

**`scripts/verify-package-resources.cjs`** re-reads the same `extraResources` declarations
electron-builder will use and **hard-fails** if a declared source is missing or zero-length. It runs in
`package`, `package:dir` and CI ahead of electron-builder, which is what makes this class of bug
impossible rather than merely fixed once.

**`npm run fetch:redist` / `npm run fetch:opencv`** stage the gitignored inputs at package time, so a
fresh clone produces a correct installer. Obtaining `opencv_world4110.dll` needs no OpenCV/LLVM/MSVC
toolchain — it is an unmodified redistributable, and the fetched file is byte-identical (SHA256) to
what `build:calib` produces. CI stages all three, then runs the verifier.

New **[docs/INSTALL.md](docs/INSTALL.md)**: build-PC and venue-PC walkthroughs, first install,
verification and troubleshooting. `NOTICE` gains a "redistributed verbatim" section — it previously
stated the NDI runtime was not bundled, which stopped being true here.

### One picture across several projectors — and a soft edge that actually blends

**Spanning.** Outputs ▸ **Spans** cuts a surface into a grid of overlapping **slices**, each routed to
its own projector. A slice is an ordinary Surface whose content is a cropped region of another
(`SourceType.SLICE`), so every piece keeps the full correction stack it always had — corner-pin and
Bézier homography, soft edge, gamma, colour gain, black lift, NDI send, NVAPI scanout warp,
structured-light calibration — while the source is decoded **once** no matter how many projectors it
feeds. Cols × rows × one overlap number derives every crop *and* every feather together; the map draws
the cut over the live picture and the pieces can be dragged. **Align span** puts the alignment grid up
on the whole wall at once. Spanning the **Timeline** surface spans the entire show composite.

Slicing resolves in `services/surfaceMedia.getDrawable`, the single seam the Stage composite, the
WebGPU LED sampler, the projector frame pump and the projector window all pass through — so the
output layer, the projector IPC, the SDK, the calibration plugin, NVAPI and NDI are untouched, and no
project migrates. The frame pump now ships each output an already-cropped, slice-sized `ImageBitmap`,
so a spanned wall costs *less* IPC traffic than one full-frame output, not more.

### ⚠ BEHAVIOUR CHANGE — soft-edge seams were inverted, and are now correct

`ProjectorGL`'s blend ramp was `alpha^γ` with γ defaulting to 2.2. A projector emits `signal^γ`, so
for two overlapping projectors' **light** to sum across the seam the signal must be `alpha^(1/γ)` —
the exponent was upside down. The middle of every soft edge emitted about **7%** of full light instead
of 100%: a black band exactly where the blend was supposed to be invisible. Fixed in the GLSL path and
mirrored in the NVAPI intensity map (`nvwarpApply.buildIntensity`, which also multiplied the
calibration plugin's partition-of-unity blend map in the wrong space).

`SoftEdge.gamma` keeps its name, its 2.2 default and its place in the file — it is now documented as
what it always had to be, **the projector's gamma**, measurable per machine with Outputs ▸
Auto-measure (camera). Nothing migrates, but **a show already using soft edge will look different**
(correct) on the first launch after updating.

### ⚠ BEHAVIOUR CHANGE — video clips now play their own soundtracks, in EVERY project

A video clip on a timeline plays the audio track inside its own `.mp4`/`.mov`, on that clip's playhead,
through the audio engine — the master chain, the commissioned speaker patch, the meters. There is nothing to
link and nothing to import: placement is derived from the video clip itself, so a move/trim/blade/slip/undo
carries the sound with the picture. It works the same for a HAP `.mov`, a WebCodecs `.mp4` and a plain
`<video>` file, because the sound comes from the *container*, not the codec.

**This changes what existing projects do.** `enabled` is absent in every project authored before this
existed, and **absent means audible** — so a show that has been silent for a year can start playing whatever
its masters happen to carry (a scratch take, room tone off a camera mic) on the first launch after updating.
That is deliberate, not an oversight. Three ways to stop it, coarsest first:

- **Preferences ▸ Audio ▸ Video clip audio — off.** The venue's switch: silences every video clip on the
  machine, with no document edit and no re-save, and it does not travel with the project.
- The **speaker button** on a track header — note this is *not* the `M` beside it, which is the picture flag
  for the Program composite. Hiding a layer does not silence it and silencing it does not hide it.
- **Audio ▸ On** in a clip's inspector, per clip.

Sound is **conformed, not decoded live**: the soundtrack is decoded once, at import, into a WAV cached in
`userData/audio-conform/` (keyed by path + mtime + size), so what plays in a venue is a plain WAV and no
decoder ever runs on the audio thread. The cache is derivable machine state — never in the `.artlux`, never
in `assets/`; delete it and it rebuilds, and a project handed to a venue conforms on first open. Multichannel
soundtracks are **downmixed** (ITU-R BS.775), not truncated to channels 1–2, which would drop the centre
channel — the dialogue. Lipsync trims live in Preferences ▸ Audio (per machine) and the clip inspector (per
clip); they add. Full detail: [docs/AUDIO.md](docs/AUDIO.md).

### ⚠ BREAKING (project files) — a project no longer reconfigures the machine that opens it

`AppSettings` — the audio output device, the Art-Net target, the OSC listen port — is the **machine**, not
the show, and is **no longer written into `.artlux` files** (it already persisted per-machine in
`Prefs.appSettings`). Previously, opening a show authored on another computer overwrote the local audio and
network configuration and made it stick: a project authored in binaural/2 ch would flip an octagon/8 ch venue
rig to a headphone mix the instant it loaded, with no dialog, and the machine stayed that way afterward.

**What happens to an existing project:** it **loads** unaffected. The file's old `settings` key, if present,
is still readable but is now deliberately **ignored on load** — this machine's own configuration is never
overwritten by a project's copy. The one show-scoped field that key used to carry —
`reserveLockedRanges`, the DMX patch policy — has moved into the project file proper
(`ProjectData.reserveLockedRanges`) and is **migrated automatically** from the legacy key on first load.
Nothing is lost and no action is needed. Nothing else about the file changes.

### ⚠ BREAKING (project files) — `Scene.timeline` is now REQUIRED

A Scene could once have **no** `timeline` and fall back to the shared global one. **That shape is gone.**
It was never reachable from the UI (nothing could create one), and it was the root of **two
automation-clock blockers**: a lane copied into a scene got retagged to the *scene* clock **and** shadowed
the genuine base lane by `targetPath` — so a house fade on `audio.master.gain` **snapped +9.6 dB in one
frame on every GO**, and the wrong value was persisted to disk. No fix inside the engine could work: by the
time it ran, the impostor lane was byte-identical to one the operator had drawn. So the *state* was deleted,
which makes two of the three writers that could break the invariant **structurally impossible**.

**What happens to an existing project:** it **loads**. A timeline-less scene is given an **empty** timeline
by the loader. It does **not** fall back to the global one — so such a scene now recalls to a **black
output** instead of silently playing the global timeline. **Delete the scene, or give it content.** Nothing
else about the file changes, and nothing is lost on save.

*(Also breaking, from Wave B: asset paths are now written per-container — every scene's timeline and the
audio bed included — which makes a saved project **forward-incompatible** with builds before Wave 3.)*

---

**Timeline transport — Length bounds playback again (Wave A).** Reverts the v0.12.0 unbounded-clock
change: `Timeline.duration` (the **Length** field) is once more the end of the timeline, and the
transport bar gains **Stop**, **Set In**, **Set Out**, and draggable loop-region handles on the ruler.

- **Length bounds playback.** `start = inPoint ?? 0`, `end = outPoint ?? duration`. With **Loop** on,
  playback wraps `[start, end)` — including with **no in/out region set**, in which case it loops the
  whole timeline (previously Loop needed a region, settable only via the undocumented `I`/`O` keys).
  With Loop off, the playhead now **stops and holds on the last frame** at the end (instead of running
  on unbounded into black), and the engine emits a `pause` transport intent — App remains the sole
  writer of `playing`. Seeking past the end is still allowed; only *playback* is bounded.
- **New state-machine trigger: `onTimelineEnd`.** Fires once when the bound timeline reaches its end
  while playing and not looping; a loop wrap does not fire it. This is what lets a scene auto-advance
  unattended — see [docs/STATE-MACHINE.md](docs/STATE-MACHINE.md).
- **`onClipEnd` narrowed — re-author affected projects.** Because the playhead now parks *inside* the
  final clip at the end-stop (so the output holds a picture instead of cutting to black), a clip that
  runs all the way to the end of the timeline never opens a gap, and `onClipEnd` no longer fires for it.
  **If a project used `onClipEnd` on a final, full-length clip as its "show over" signal, that
  transition will stop firing — switch it to `onTimelineEnd`.** A clip that ends *before* the timeline
  does is unaffected.
- **Transport bar:** new **Stop** (returns to the in-point, not hard 0), **Set In**, **Set Out**
  buttons; the loop region's edges are now draggable on the ruler.

> Old projects may hold clips past their Length (legitimate under the old unbounded rule).
> `normalizeTimeline` raises `duration` to the content end **at load**, once, so none of them truncate —
> it never lowers a deliberately long Length. No project-file migration; the change is purely in
> playback semantics. See [docs/TIMELINE.md](docs/TIMELINE.md).

> ⚠ **If you opened AND saved a project with a pre-release Wave A build, check its Length fields.**
> Those builds re-ran the back-compat raise on *every* load and then saved the raised value, so a
> **deliberately short Length** (e.g. 8 s over a 20 s ambient bed) was silently rewritten to the content
> end and persisted. The authored number is gone from the file — nothing can recover it, and no fix in
> this release can. Re-enter the intended Length once; from this build on it round-trips (the timeline
> now carries a `boundedDuration` marker, so the raise runs at most once per document, on files that
> predate it).

**Audio scoping — the bed no longer restarts on every scene recall (Wave B).** *One transport, two playheads.*

- **The show clock.** The global audio bed (`ProjectData.audio`) and the global timeline's automation now
  ride a second derived time, `showTime`, which a scene recall does **not** reset. A five-minute ambient
  bed plays continuously across every GO while the picture restarts. There is still exactly one transport
  (one `playing`, one rAF, one `<video>` pool) — see [docs/TIMELINE.md](docs/TIMELINE.md) for the full
  reset table. **Leaving a scene reconverges**: the playhead snaps to the show clock, so the picture
  rejoins the bed. (Clicking the scene pill back to Global used to *stop the transport* and kill the bed.)
- **The global timeline's Length is the SHOW's length.** The bed is bounded by it: with the global Loop on,
  the bed wraps with the show; **with it off, the bed ends at the global Length and stays silent** until
  you Stop and Play (or press Play again, or lengthen the timeline). **Set the global Length to cover your
  show.** ⚠ And note the edit case: **shortening the global Length below where the show has already
  reached ends the show immediately — the bed hard-cuts and stops.** That is honest ("you just told the
  show it is 60 s long, and it is now over"), but it is not a no-op, and it happens with **no dialog**.
- **Audio lanes.** Audio is authored on a timeline lane — drag, trim, blade, snap, waveforms, and **fadeIn /
  fadeOut corner handles** (which the driver now honours; the two fields have been persisted and silently
  ignored since Wave 3). The Audio Bed panel's `@ N s` numeric placement field is **removed** — the lane
  replaces it. **`AudioTrack.solo` is honoured too** (also silently ignored until now).
- **`Timeline.audio` — every timeline gets its own audio.** Additive, normalize-defaulted. It rides the
  **playhead** and restarts with its timeline — unlike the bed. The clock follows the *container*, not the
  ruler the lane is drawn next to.
- **The Audio Bed panel is now a mixer**: track faders + mute/solo, the master strip, and a clip inspector
  that follows the timeline selection.
- **Scenes and cues can recall audio params, with a fade** (`audio.master.gain`, clip/track gains, spatial
  position, effect params — continuous leaves only). **An automation lane always wins over a scene fade**,
  and disabling the lane hands the param to the fade, not back to the authored value. A manual fader move
  is a **takeover** — it releases that path's fade, so the mixer never goes dead after a recall.
- **Fixed: `Collect Assets` shipped a broken project.** `mapAssetPaths` never visited `data.scenes[]` or
  `data.audio`, so a file referenced only from a scene or only from the bed was **not copied, not rewritten,
  and not even reported as missing** — Collect said "copied 12" and the venue machine played nothing.
- **Fixed: the cue picker could not add an audio param at all** (`captureEntry` bailed on the `undefined`
  that `getByPath` returns for any `audio.*` path), and `labelForPath` rendered `audio.master.gain` as
  `fix · gain`.

> ⚠ **FORWARD-COMPAT:** a project saved by this build **will not fully load on an older one.** Scene and
> audio-bed asset paths are now relativized on save (they were written absolute, baked to the authoring
> machine); an older build's `resolveAssets` does not visit them and will never make them absolute again —
> so on an older build those scenes/bed clips resolve to nothing and play silence/black. **No schema
> version distinguishes the two** — `ProjectData.version` is *written* (`'1.2'`) but **read by nothing**,
> so there is no guard and no warning: the old build just opens the file and quietly comes up short.
> Back up before downgrading. Backward-compat is unaffected: old projects load exactly as they do today
> (absolute paths still resolve) and are converted on the first save.

## v0.21.0

- **New: In-app Docs & Tutorials browser + illustrated example tutorials (`src/main/docs.ts`, `src/renderer/components/DocsBrowser.tsx`).** A **Help ▸ Docs & Tutorials** viewer — a dockable right-side panel that **detaches into its own window** — renders the shipped example/tutorial sets and the **illustrated user guide** as in-app markdown, with sibling **images loaded inline** (a main-side reader hands the sandboxed renderer image bytes over a traversal-guarded IPC, which wraps them in blob URLs) and **"open example"** links that load the `.artlux` straight into the editor. Bundled into packaged builds via `extraResources` (examples + user guide). Ships two openable **tutorial courses** — **LiDAR blob tracking** (feed → calibrate → replay, driven by a bundled synthetic emitter, no hardware) and the **state machine** (looping show → triggers → interactive installation) — each now illustrated with **self-contained SVG diagrams** (state graph, hub-and-spoke, tracking zones, merge-people). Adds new reference docs (**STATE-MACHINE, EFFECTS, CODECS, SPOUT**) and a **`plans/`** folder of implementation plans (incl. the native audio engine) with a dev-sequencing guide. `tsc` + `npm run build` clean; all 23 doc image references validated (resolve + read), docs-scan + traversal guard exercised, in-app visual test confirmed.
- **New: Unattended self-healing watchdog (`src/main/watchdog.ts`).** Keeps a broadcast/show install
  alive without a human. **Two tiers:** Tier-1 (in-app, main process) detects renderer crash
  (`render-process-gone`), GPU crash (`child-process-gone` type GPU), an unresponsive window, a **frozen
  render loop** (no `render:stats` heartbeat), and **sustained Art-Net output loss** (`fps==0` after the
  wire was live), and recovers with a **full leak-safe relaunch** into `--broadcast --project=…` (the same
  clean-process pattern the playlist scheduler uses — no media/GPU/undo leaks). Tier-2 is a **Windows
  Scheduled Task** (logon + every-minute; `scripts/{install,uninstall}-watchdog-task.ps1` +
  `watchdog-check.ps1`) that relaunches the app if the whole process is gone (hard crash / reboot). A
  **crash-loop circuit breaker** (`maxRelaunchesPerHour`, persisted across relaunches) writes a tripped
  marker and stops rather than storming — **both tiers honor it**. A new **single-instance lock**
  guarantees the two tiers never run two copies. Every detection/recovery is written to a persistent,
  **tail-on-boot** JSONL event log (`userData/artlux-watchdog.log`) surfaced in **Preferences → Unattended
  / Watchdog** and the tablet **Metrics** tab, so an overnight run is auditable. **Off by default; arms
  only in `--broadcast`** (or `unattended.always`) so it never surprises a developer in the editor. Config
  lives on `Prefs.unattended`. `tsc` + `npm run build` clean; on-hardware unattended validation pending.
  See [docs/WATCHDOG.md](docs/WATCHDOG.md).
- **New: Show Control — tablet remote + scheduler + project playlist (`plugins/show-control`).** A
  cross-process first-party plugin: an embedded **HTTP + Server-Sent-Events** server (main) serves a
  self-contained tablet **PWA** (any phone/tablet browser, zero install) with tabs for **Control**
  (scenes / cue columns / transport), **States** (drive the state machine — enable, fire manual
  transitions, jump to any state; works in **broadcast** mode where the tablet is the only UI),
  **Schedule** (in-project time-of-day triggers), **Projects** (scan a folder, build a time-of-day
  playlist), and **Metrics** (the Grafana series — output fps/pps/universes, **renderer** fps/frame-p99/
  work-p99/long-frames, and system CPU/RSS/heap/event-loop-lag — live with sparklines, no Grafana
  needed). Secured by **PIN pairing** + per-device tokens with an operator **Lock**/kick; a **QR code**
  on the operator panel (View ▸ Show Control) encodes a `?pin=` URL so scanning opens the PWA and
  **auto-pairs**. Commands reuse the existing `cueBus`/`timeline` buses via a new **`host.show`** SDK
  service (no show-model coupling, **zero project migration** for triggers); adds `ProjectData.schedule`
  and a `ctx.onRenderStats` context hook. Two scheduler layers: in-project `ScheduleEntry` (renderer
  tick — this app disables renderer timer throttling, so it runs in broadcast) and a machine-global
  **project playlist** that switches whole projects unattended by **relaunch-per-project** (a fresh
  process each switch — no media/GPU leaks over days; stateless across relaunch, loop-guarded). Transport
  is SSE (zero deps, native `EventSource` reconnect — a tablet self-heals across a broadcast relaunch);
  the PWA + QR encoder are embedded (no second build, no CDN). `tsc` + `npm run build` +
  `verify:plugins` clean; server/pairing/command/SSE/scan + a live 3-series metrics frame verified
  end-to-end against the dev app, and the QR Reed–Solomon core asserted against the QR-spec test vector.
  On-hardware validation (physical tablet + a real broadcast project switch) pending. See
  [docs/SHOW-CONTROL.md](docs/SHOW-CONTROL.md).
- **New: Augmenta optical tracking (`plugins/augmenta`).** An [Augmenta](https://augmenta.tech) box +
  camera as a *tracking source* — each tracked object streamed over **OSC v2 / Fusion** becomes a
  normalized position that maps onto a surface like a LiDAR blob, from a self-contained pre-calibrated
  sensor. Standalone **renderer-only** plugin (own store + `SourceType.AUGMENTA`) that **shares the
  host's single OSC listener** — no main-process half, no native crate, no transport changes: point the
  box at the app's OSC port and the `/au/…` messages fall through the control router to the plugin. Adds
  an Augmenta content source (GPU markers / heading / trails, the LiDAR look), a projector
  snapshot+render channel, a 3D field-and-objects scene overlay, an **Augmenta Monitor** debug modal
  (View menu) for validating the wire on hardware, and an **Augmenta Tracking** Preferences section. The
  3D viz places objects at their real-world field position directly (the box reports field size in
  metres), so there is no floor-calibration wizard. `scripts/augmenta-emitter.cjs` drives the whole
  pipeline in dev without the box; parser + emitter→`oscManager`→store verified end-to-end. The exact
  `/au/` address/arg schema is finalized on hardware via the Monitor. See [docs/AUGMENTA.md](docs/AUGMENTA.md).

## v0.20.0

- **New: per-scene timelines + per-state authoring loop.** Each **Scene** may now own its own
  **Timeline** (its own tracks/clips/playhead). Recalling a scene **warm-swaps** the playback engine to
  that timeline; scenes without one fall back to the shared global timeline (additive, **zero project
  migration**). The engine holds **pool-keyed per-layer decoders per scene** (one active at a time —
  `warmPool`/`swap`/`releasePool`) with a **clean first-frame restart** on every trigger, and a tiered
  **preloader** (`services/timelinePreloader.ts`: ACTIVE / ≤`MAX_WARM` WARM / COLD, LRU + FSM
  look-ahead) keeps swaps hitless — steady-state load stays that of a single-timeline app, and only the
  active scene holds live NDI/camera/Spout receivers (one transport at a time). The timeline **editor
  binds to the current scene** (initial-state scene on load, and follows GO/cueBus/FSM), so "just
  editing" attaches to a real scene instead of Global; `buildSceneSnapshot` is now **look-only** so
  "Update Scene" never clobbers a scene's timeline; projector windows receive the current scene's
  timeline. UX: a Timeline **scene/state pill** + author strip (Prev/Save/Next), empty-timeline CTA,
  per-state **accent** identity, state-graph build-status badges + "Edit timeline", and a Scenes/Cues
  cell **Edit** + hover-preload. Verified end-to-end via `scripts/test-scene-timelines.cjs` (CDP,
  10/10). See [docs/SCENE-TIMELINES.md](docs/SCENE-TIMELINES.md).
- **New: camera pose tracking (`plugins/mediapipe`).** A webcam + Google MediaPipe **BlazePose** as a
  *tracking source* — each detected person becomes a normalized position that maps onto a surface like
  a LiDAR blob, so body-driven interactive mapping works with no specialized sensors. Standalone
  renderer-only plugin (own store + `SourceType.MEDIAPIPE`), inference runs **in-renderer via WASM +
  WebGL GPU delegate** (no native crate). Adds a MediaPipe content source (GPU markers / skeleton /
  trails), a projector snapshot+render channel, a 3D scene overlay, a **Pose Monitor** debug modal
  (View menu), and a **Pose Tracking (MediaPipe)** Preferences section (camera / model / delegate /
  max-people / confidence). Model + WASM assets are staged offline with `npm run assets:mediapipe`;
  when absent the feature logs and no-ops (graceful degrade). See [docs/MEDIAPIPE.md](docs/MEDIAPIPE.md).
- **New: MediaPipe floor calibration + real-world position preview.** For a camera pointed at a floor, a
  **Pose Floor Calibration** wizard (View menu) relates the video feed to real space with a 4-point
  homography — drag four handles onto a known floor rectangle, enter its width × depth (metres), save.
  The 3D scene then previews each person at their mapped real-world position on the floor (foot
  ground-contact mapped through the homography), mirroring the LiDAR floor viz. Calibration persists per
  project in `Scene3D.mediapipeFloor`. Display-only for now (content stays image-space). Reuses the
  projector corner-pin math (`squareToQuad`/`applyH`); no camera-intrinsics solve — a plane needs 4
  points. See [docs/MEDIAPIPE.md](docs/MEDIAPIPE.md).

## v0.19.2

- **Fix: packaged app started with no window at all.** On some packaged builds/GPU configs the
  window's `ready-to-show` event never fired, so the editor window (created hidden) was never
  revealed — the process ran but nothing appeared on screen (looked headless; not broadcast). Dev was
  unaffected. The editor window is now revealed on `did-finish-load` (which always fires) plus a
  backstop timer, in addition to `ready-to-show`, so it can never launch with no visible window.

## v0.19.1

- **Fix: packaged app no longer launches hidden.** On machines that set `ELECTRON_RUN_AS_NODE=1` in the
  environment (common with Python/ML tooling), a double-clicked packaged ArtLux inherited it and the
  Electron binary ran as plain Node — the process started but **no window was ever created**, looking
  like a stuck headless run. The Electron **`runAsNode` fuse is now disabled** in packaging, so the
  binary ignores that variable and always starts as the real app. (Dev was unaffected.)

## v0.19.0

- **A performance pass across the render/output loop — steady framerate under load.** Groundwork for
  demanding features (e.g. sound spatialization) that need frames to never drop.
  - **Frame-time instrumentation.** A rolling-window monitor of the renderer loop — both the
    inter-frame interval (jank / dropped frames) and in-frame work time (headroom) — surfacing fps,
    p50/p99, and a dropped-frame count. Read it via an editor debug HUD (**Ctrl/Cmd+Alt+P** or
    `?perf=1`) or the new **`artlux_render_*` Prometheus gauges**, so broadcast/headless shows (no
    on-screen chrome) finally have a frame-health signal next to the native output pacer.
  - **Leaner frame loop.** Hoisted the per-LED / per-channel allocations out of universe packing,
    precomputed a controller→fixture map (was a linear scan per fixture per frame), cached the 2D
    context + reused the surface sort; broadcast/headless **skip the redundant composite** (fixtures
    sample per-surface there); Art-Net send is **throttle-first**, so frames dropped by the ~44 Hz cap
    allocate nothing.
  - **Surface atlas (multi-projector fix).** The WebGPU mapper now composes all surfaces into one
    atlas texture and does a **single upload + compute pass** instead of one per surface. Per-surface
    uploads were each stalling the main thread on the GPU process when projector output windows
    contend for it — a heavy 12,800-LED / 12-surface / 4-projector show went from **~16 fps to a
    locked 60**, scaling to 24 surfaces. Output is byte-identical to the previous mapper.

## v0.18.0

- **Plugin architecture — features become first-party plugins.** A new in-process, contribution-based
  plugin foundation: an npm-workspaces monorepo with an internal `@artlux/sdk`, host contribution
  registries, and a generic plugin IPC bridge. **LiDAR tracking** and **NDI** are the first two features
  extracted into self-contained plugins (`@artlux/plugin-lidar-tracking`, `@artlux/plugin-ndi`) — same
  behavior, cleaner boundaries — laying the groundwork for the rest of the app (next: projector
  calibration; see [docs/ROADMAP.md](docs/ROADMAP.md)).
- **State machine — a project-level "Show" graph.** An always-available finite-state graph over scenes:
  each state binds a scene (recalled on entry) and/or runs transport actions, driven on a standalone
  wall clock. Triggers cover **manual / after-delay / at-time / on-marker / on-clip-end**, with an
  **AutomataUI** node editor (per-state lock time + per-transition fade time, curved bézier edges,
  grouping regions).
- **Drop images straight onto timeline lanes** — with a thumbnail preview and one-step import into the
  project's asset library.
- **Contributor docs** — a full `CLAUDE.md` entry point (build/run, repo map, plugin conventions,
  documentation index) plus the `docs/ROADMAP.md` plugin-architecture roadmap.

## v0.17.0

- **Timeline = a full content + compositing system.** Two big additions on one shared model:
  - **Any source type as a clip.** A timeline clip can now carry a full content source — **Camera,
    Image, DMX-in, Spout, NDI, Effect, Tracking** — not just video. Right-click a lane to pick a type
    (the same source picker used by surfaces, now shared) and place a clip; a clip inspector configures
    it. Live sources are **scheduled** (a clip routes the live feed onto its layer only while the
    playhead is inside it) via a shared, refcounted receiver registry, so a feed runs when either a
    surface or a clip needs it. Overlapping Spout/NDI clips that want different senders show a conflict
    badge (single-sender, last-one-wins). Existing video/HAP clips and projects are unaffected.
  - **Layered Program output.** The timeline now **composites all of its layers** (top track in front,
    per-layer **opacity + blend mode**, with **enabled/solo/mute** finally gating the output) into one
    Program image each frame. A surface can route to the **whole Timeline (Program)** in addition to a
    single **Layer**; projector outputs stream it through the existing path. Per-layer opacity/blend
    live in a track-header popover.
- **The timeline Program on a 3D screen.** A 3D scene screen (plane or mesh) can display the whole
  composited timeline, not just one layer — via a **★ Timeline (Program)** binding (dropdown or a
  one-click **TL** toggle).
- **One unified 3D scene.** The detached "3D Scene" window is gone; the **split-view 3D pane** now
  carries the full toolset — object import/add (GLB + screen planes), per-object transform, the
  lighting/tracking controls, and Save — plus a **collapse** toggle and a **maximize-3D** button.
  Removing the second renderer process and its MessagePort bridge (per-LED pixel copies, frame
  streaming, tracking fan-out) is also a real performance win.

## v0.16.0

- **Pro calibration workspace (big RGB camera ⟷ 3D)** — the calibration camera now fills a large
  viewport in the left pane, side-by-side with the 3D scene, with **wheel-zoom, drag-pan, and a
  magnifier loupe** for sub-pixel point picking. The feed is now **true RGB** for both the OpenCV
  (DirectShow) and browser sources — previously it was reduced to grayscale before display — via a new
  native `camera_grab_rgba` colour path (the grayscale path is unchanged for detection/decode). A
  collapsible **Camera parameters** panel exposes the full set: exposure/gain/gamma/brightness/contrast
  plus white balance, focus, saturation, hue, sharpness, zoom, and resolution/fps, capability-gated per
  source.
- **Edit placed anchor points** — already-placed camera↔model correspondences are now editable. Select
  one from the camera marker, the 3D sphere, or the list; **drag or arrow-nudge** its camera point and
  **click the model** to re-place its 3D point. The pose re-solves automatically after each edit.
- **Camera-measured projector gamma + colour** — an **Auto-measure (camera)** button per output projects
  a grayscale level ramp, samples the camera RGB in the projector's lit footprint, fits the per-channel
  response, and writes the output's **gamma** + **colour gain** (white-point match). Applied through the
  existing GLSL/NVAPI uniforms.
- **Auto-Align: anchor markers** — each placed camera↔model correspondence now shows a numbered marker
  in **both** views: a cyan crosshair + number on the camera preview (with a dashed orange ring for the
  pending point awaiting its model match) and a matching numbered marker in the 3D scene. Same colour +
  number on both sides so pairs are easy to verify; the 3D markers appear as you place them (no longer
  only after a full solve) and aren't hidden behind the model.
- **3D models: independent per-axis scale + numeric transform** — models can now be scaled
  **non-uniformly** (X/Y/Z independent), via the gizmo's per-axis handles or exact numeric entry. The
  main editor's 3D view gained a **transform inspector** (Position / Rotation / per-axis Scale) for the
  selected model, and the Scene window's Scale field is now per-axis. Numeric fields are buffered (type
  decimals/values freely, commit on Enter or blur). Data model: `SceneModel.scaleXYZ` supersedes the
  uniform `scale` when set; existing projects keep their uniform scale until edited.

## v0.15.0

- **Markerless camera auto-align (projection mapping)** — a new **Auto-Align wizard** (Outputs →
  Calibrate → *Board → Auto-Align*) calibrates a projector against the loaded venue 3D model **without a
  checkerboard**: anchor a few camera↔model points, scan Gray-code, optionally **self-calibrate the
  camera lens from the scan**, raycast the venue mesh, and resection the projector. A **residual
  heatmap** flags model/scale mismatches. The scene then renders from the recovered viewpoint (true
  projection mapping). See [docs/AUTO-ALIGN.md](docs/AUTO-ALIGN.md).
- **Hardware warp + edge-blend via NVIDIA NVAPI** — on **Quadro / RTX-pro** GPUs, ArtLux can apply each
  projector's geometry **warp** and **edge blend** at the GPU **scanout** (content-agnostic, persistent)
  instead of in GLSL. New native addon `native/nvwarp` (Rust/napi over an NVAPI C++ shim), per-output
  **Hardware warp/blend** toggle, and a panic **Ctrl/Cmd+Shift+W clear-all** + clear-on-quit so a warp is
  never left stuck. Built and validated on an **RTX 6000 Ada**; GLSL is the automatic fallback on every
  other GPU. See [docs/NVWARP.md](docs/NVWARP.md).
- **World-space multi-projector blend** — `blendCompute` computes a per-projector alpha map on the actual
  3D surface (partition of unity → seamless overlaps), feeding both the NVAPI intensity map and GLSL blend.
- **MPCDI export/import** — projector calibration round-trips through the **MPCDI** interchange format.
- **Calibration: black-camera hint** — if a camera opens but delivers all-black frames (almost always
  another app — Teams, the NDI Webcam tool, OBS — holding the device, or a USB hiccup), the wizard now
  says so ("Camera opened but the image is black…") with a close-it / replug / Restart prompt, instead
  of a silent black preview.

## v0.14.7

- **Projector calibration: PS3 Eye / OpenCV camera support** — the calibration wizard's Camera step
  now has a **Capture via** toggle: **Browser** (any `getUserMedia` webcam, as before) or **OpenCV
  (DShow)** for cameras the browser can't drive. The **PlayStation 3 Eye** and similar non-UVC
  cameras deliver frames to OpenCV's DirectShow backend but throw `NotReadableError` in Chromium's
  `getUserMedia`; ArtLux now captures those natively in the calibration addon (`VideoCapture` +
  `CAP_DSHOW`, MJPG 1280×720) and streams the frames into the same board-detect / structured-light
  pipeline — bypassing the browser entirely. OpenCV addresses DirectShow devices by **index**, so the
  wizard shows a **Device index** picker (try 0–5) instead of a name list, with the live board-detect
  overlay on a native preview. See [docs/CALIBRATION.md](docs/CALIBRATION.md) for PS3 Eye driver setup.
- **Camera start more robust** — the browser camera path now progressively relaxes the requested
  resolution (720p → 480p → any) so a limited camera that can't start at 720p is no longer misreported
  as "busy".

## v0.14.6

- **Tracking: robust person tracking** — the venue LiDAR feed flickers heavily (per-blob ids change
  ~8×/second), so the simple merge re-assigned person ids constantly. The merge now runs a small
  **predictive multi-object tracker** (velocity prediction + association gate + hit-confirmation to
  reject flicker + coasting through dropouts), giving each person a **stable id and steadier motion**.
  Validated against an on-site 3–4-person recording: distinct person-ids over 34 s dropped from ~152
  to ~23, with the count holding at 3–4 (median id now lives ~3.6 s, up to ~20 s). Default merge
  radius raised to 0.8 m. Off by default.

## v0.14.5

- **Tracking: merge blobs into people** — the venue LiDAR emits ~2 blobs per person on the floor
  (each with its own id). A new **"Merge people (2 blobs → 1)"** toggle (+ **Merge radius** slider) in
  the 3D Scene tracking controls clusters a surface's blobs within the radius into one centroid
  "person", feeding the 3D viz and projector outputs (raw OSC feed + recorded takes untouched).
  People get **temporally stable ids** (matched frame-to-frame by proximity, surviving the underlying
  blobs dropping/reacquiring). Off by default. See [docs/TRACKING_SYNC.md](docs/TRACKING_SYNC.md).

## v0.14.4

- **Custom single-line title bar** — the editor window is now frameless with its own VS Code-style
  top strip: the ArtLux logo, the `File/Edit/View/Window/Help` menus (app-styled dropdowns; all
  keyboard shortcuts unchanged), the toolbar action icons (3D Scene · Outputs · Routing · DMX
  Monitor · Preferences · Help), and the window min/maximize/close controls — all on one row. The
  separate toolbar row and the center play/pause button were removed (playback lives in the timeline
  panel + Space); the toolbar buttons are now icon-only with 3D Scene grouped on the right.
- **Dockable bilingual Help panel (EN/FR)** — a resizable right-side help panel (open with **F1**,
  the **?** toolbar button, or **Help ▸ Help Panel**). It shows contextual help for whatever control
  you hover/focus and a browsable set of topic guides (Getting Started, Surfaces, Outputs, OSC/LiDAR
  Tracking, Timeline, Shortcuts). An **EN/FR** toggle switches all help text and is remembered across
  sessions. Hover hints are now bilingual; the rest of the UI stays English.

## v0.14.3

- **Dark menu bar** — the native Windows menu bar (File/Edit/View/Window/Help) now renders dark
  instead of following the system light theme. Forced via `nativeTheme.themeSource = 'dark'` at
  startup.

## v0.14.2

- **OSC Monitor (sniffer)** — **View ▸ OSC Monitor** (`Ctrl+Shift+M`) opens a live view of the raw
  incoming OSC stream for testing the LiDAR feed: a receiving/listening status dot with live msg/s,
  per-surface blob cards (`active/total` + zone size, green when active), and an address table with
  per-address rate (Hz), count and last value, plus filter, pause, clear and a raw-message log. It
  taps the stream directly, so it shows the raw wire — including live blobs during take replay — and
  adds no load when closed. Ships `scripts/lidar-emitter.cjs` to drive it with synthetic blobs when
  no tracker is present. See [docs/OSC.md](docs/OSC.md).

## v0.14.1

- **Fix (tracking takes):** replayed takes now show on **fullscreen projector** and **3D Scene**
  outputs, not just the main canvas. The blob bridge's stale-frame filter was dropping a recorded
  take's original timestamps; applied snapshots are now stamped fresh so they survive the bridge.

## v0.14.0

**Record & replay LiDAR takes, and a managed media library.**

- **LiDAR take recording & replay** — capture the live LiDAR blob feed into reusable *takes* and
  place them on a dedicated **tracking lane** of the timeline, so a show can be simulated and
  rehearsed with no tracker present. Record from the timeline's Takes bin (independent of the
  transport), drop a take on the tracking lane, then play or scrub to replay the recorded blobs
  into the 3D Scene and projector outputs. While a take plays it drives the blobs and the live OSC
  feed is suppressed (global simulation override); past the clip the live tracker resumes. Takes are
  stored as compact `.lblob` sidecars.
- **Asset library + Asset Manager** — a new **Media** tab in the left sidebar manages all project
  media — video, image, 3D model, and take — in one place: import (files are copied into the
  project's `assets/` folder), thumbnails/previews, search + type filters, and *used / unused /
  missing* badges. Drag a tile onto a Stage surface or a timeline lane to place it. A full-screen
  **Asset Manager** adds per-asset usage (jump to where it's used), relink, reveal-in-folder,
  remove, and one-click **Consolidate**. **New Project** now always creates a project folder
  (prompts for a location and saves immediately), so imported and recorded media always has a home.
- **Monitoring (Prometheus + Grafana)** — ArtLux now exposes a Prometheus metrics endpoint from the
  main process at `http://127.0.0.1:9464/metrics` (output FPS/packets/universes/up, plus CPU, memory and
  event-loop lag). Pull-based and near-zero cost on the show machine: nothing is pushed and the page is
  only generated when scraped. Loopback-only by default; `ARTLUX_METRICS=0` disables it,
  `ARTLUX_METRICS_HOST`/`ARTLUX_METRICS_PORT` move it. Ships a ready local stack in `monitoring/`
  (Docker Compose with an auto-provisioned Grafana dashboard) and a guide in `docs/MONITORING.md`.

## v0.12.0

**Pro timeline — infinite, navigable, programmable.** The video-layer timeline becomes a full-screen
editing surface with a control layer. Clip editing stays UX-only; per-LED compositing is unchanged.

- **Infinite timeline** — the playhead now advances unbounded: place clips end-to-end to build long
  sequences and play right past the old fixed length. Where no clip sits under the playhead the output
  is black. Looping is now opt-in: toggle **Loop** (Shift+L) to wrap over the in/out region.
- **Mouse zoom & pan** — the mouse wheel zooms toward the cursor, **Shift+wheel** scrolls horizontally,
  and **middle-button drag** pans the timeline in any direction. The view grows as you explore.
- **Maximize** — drag the timeline dock's top edge to resize it, or press **F** (or the maximize
  button) to expand the timeline to fill the whole window; press again to restore.
- **State-machine control layer** — an always-present, optional logic layer that can drive the
  transport (play / pause / stop / seek / loop / jump-to-marker). Build a graph of states and
  transitions in the **Edit logic** editor; transitions fire manually (buttons on the state lane) or
  automatically after a delay, at a time, on a marker, or when a clip ends. Disabled by default; turn
  it off any time to return to manual control.

> No native rebuild required. Old projects load unchanged (new fields default in). Note: projects that
> previously looped at their set length now play unbounded unless you enable Loop.

## v0.11.0

**DaVinci-style timeline** — the video-layer timeline is reworked into a proper NLE editing surface.
Editing UX only; playback and per-LED compositing are unchanged.

- **Filmstrip thumbnails** — clips now show video-frame thumbnails along their length. Frames are
  decoded asynchronously into an LRU cache (a dedicated offscreen path for normal video, and a
  one-shot HAP decode on its own GPU context) so the strip never disturbs live playback.
- **Pro track headers** — per-track mute / solo / lock / show-hide, a color label, drag-to-reorder,
  and drag-to-resize track height. Lock blocks edits and drops on that lane. (Mute/solo/hide are
  visual aids — the output engine still shows the topmost clip per track.)
- **Blade, snapping & ripple** — a Blade tool splits clips at the cursor or playhead; magnetic
  snapping aligns drags to clip edges, the playhead, markers and the in/out range with a live guide;
  ripple-delete closes the gap left behind.
- **Frame-accurate timecode, markers & in/out** — an `HH:MM:SS:FF` ruler and readout at a settable
  project frame rate, colored timeline markers (add / seek / delete / note), and an in/out range band.
- **Keyboard shortcuts** — Space play/pause, L/K/J, B blade, V select, S/N snapping, M marker,
  I/O in/out, C blade-at-playhead, Delete ripple-delete, +/- zoom, Home/End — scoped to the timeline
  panel and suppressed while typing.

> No native rebuild required. Old projects load unchanged (new fields default in).

## v0.10.0

**Smoother HAP playback** — the HAP player is reworked for glitch-free, display-synced playback,
tuned for high-refresh output on high-end GPUs.

- **Vsync-locked cadence** — playback time is now derived from a single drift-free monotonic clock
  (instead of accumulating per-frame deltas) and the source frame is chosen by nearest-sample. On a
  display whose refresh is a multiple of the clip's rate (e.g. 30 fps on 120 Hz) each frame is held
  for an even beat, which removes the judder that came from uneven frame repeats.
- **No periodic hitch** — fullscreen projector outputs phase-lock their clock to the transport with a
  gentle continuous correction instead of a hard periodic resync, so the recurring stutter is gone.
- **Decode-ahead ring** — the decoder now keeps a short rolling buffer of upcoming frames decoded
  ahead of the playhead (and pre-warms the loop point), so the exact frame is ready in time instead
  of showing a stale/repeated one when decode briefly falls behind under load.
- **In-place GPU upload** — decoded blocks update the existing GPU texture in place rather than
  reallocating it every frame, removing per-frame allocation churn the driver could hitch on.

> Playback only — Art-Net output and per-LED sampling are unchanged. No native rebuild required.

## v0.9.0

**HAP video** — GPU-decompressed HAP playback. HAP-coded `.mov` clips now play natively: decoded
once in the main process (CPU/SIMD — no hardware video-decode session) and decompressed on the GPU,
so they run smoothly on timeline layers and video surfaces without the browser's H.264 decode limits.

- **HAP decoder** — new native addon (`native/hap`) parses the MOV container and the Snappy/chunked
  HAP sections; supports Hap (DXT1), Hap Alpha (DXT5), Hap Q (scaled YCoCg) and Hap 7 (BC7).
- **GPU decompression** — the renderer uploads the compressed DXT/BC blocks as an `s3tc` compressed
  texture (~8× less data over IPC than RGBA) and the GPU does the decompression.
- **Frame-accurate** — HAP is all-intra, so scrubbing decodes the exact frame; a small prefetch ring
  keeps playback smooth.
- **Drop-in** — assign a HAP `.mov` to a Video surface or drop it on a timeline layer; non-HAP `.mov`
  falls back to the browser `<video>`.
- **Broadcast** — fullscreen projector outputs decode HAP locally at full speed, so playback stays
  smooth even though the editor window is hidden.

Supporting changes: video sources are now decoded once in the main window and streamed to the
Scene/projector windows (avoids exhausting the GPU's concurrent hardware-decode sessions); a
broadcast-mode startup crash (eager auto-updater init) and a View-menu / DevTools crash are fixed.

## v0.8.0

Full-HD output in **Broadcast mode**. The low-res caps that keep the editor light now lift to
**1080p** when the app runs in `--broadcast` (show) mode, so projector outputs and NDI streams
carry full-HD quality; the editor keeps the lighter caps for responsive preview.

- **NDI send** — published projector outputs go out at up to **1080p** in Broadcast mode (≤720p in
  the editor).
- **NDI input** — received NDI sources are kept at up to **1080p** in Broadcast mode (≤720p in the
  editor), so they stay sharp on the projector and over NDI send.
- **Spout input** — received Spout sources are kept at up to **1080p** (aspect-preserving) in
  Broadcast mode (512² in the editor).

> The per-LED sampling resolution is unchanged — Art-Net output is identical; this only affects the
> projector display and NDI image quality. Lifting the NDI/Spout input caps requires the rebuilt
> native addons.

## v0.7.0

NDI® (network video) — the cross-platform counterpart to Spout.

- **NDI source** — receive an NDI stream as a Surface's content: pick **NDI** in the Inspector's
  Content section, choose a source, and it drives the surface (and the fixtures sampling it).
- **NDI send** — publish each **projector output** (the final corner-pin / Bézier-warped result) as
  its own NDI source (**“ArtLux — <surface>”**), so media servers / recorders / other software can
  receive the mapped output over the network. Toggle **Send as NDI** per output in the Outputs gear.
- Requires the free **NDI Runtime / NDI Tools** (<https://ndi.video>); ArtLux degrades gracefully and
  shows an install hint when it isn't present. NDI® is a registered trademark of Vizrt NDI AB.

> Note: NDI is **Windows-first**. Building the native NDI addon requires the NDI 6 SDK (`npm run
> build:ndi`); without it the app builds with NDI inactive.

## v0.6.1

- **Consistent quit**: **Ctrl/Cmd+Shift+Q** now quits from both the editor and broadcast mode —
  including when a frameless fullscreen projector window is focused (where the app menu can't be
  reached). The editor's File ▸ Quit shows the shortcut. Quitting always closes every projector
  window cleanly.
- Fixed **Launch in Broadcast Mode** when running unpacked/from source (the relaunch dropped the app
  path and opened Electron's default window). Packaged builds were unaffected.

## v0.6.0

Projection mapping — send each surface to a real projector — plus a broadcast (show) mode.

### Projector outputs
- **Send any surface to a physical display** as its own **fullscreen output** (projector). Open the
  **Outputs** panel (top bar), enable a surface, and pick a connected display — the output opens
  frameless-fullscreen on it while the editor keeps focus. Outputs are saved with the project and
  re-bind to a display by label across replug/reboot.
- **Corner-pin** alignment: click **Align** to drag the four corners onto the real projection surface
  directly on the projector (arrow-keys nudge, Shift ×10, **R** reset, **Esc** done), with a
  perspective-correct calibration grid.
- **Bézier warp**: enable per output for curved/irregular surfaces — a bicubic patch with 16 draggable
  control points (corners + curve handles) and a live curved calibration grid.
- **Soft-edge blend** (per-edge feather + blend gamma) for overlapping projectors, and a **per-screen
  gamma** control.
- **Anti-aliasing** (MSAA) on the warped output, and a **Performance mode** that caps projector output
  frame-rate (Off / 60 / 30 / 24).
- Outputs render content at native resolution; live camera / Spout / DMX-in sources are streamed to
  their output as well.

### Broadcast (show) mode
- Launch with **`--broadcast [--project=path]`** to run with **no editor interface** — only the
  fullscreen projector outputs and the Art-Net sender, from a saved project (falls back to the
  last-opened one). Controlled from a **system-tray icon** (Quit) and a global **Ctrl/Cmd+Shift+Q**
  hotkey.
- Or use **File → Launch in Broadcast Mode** in the editor to save the current project and relaunch
  straight into the show.

## v0.5.0

### Portable projects (project folders + Collect Assets)
- A project can now be a **folder** (`project.artlux` + `assets/{video,models,images}/`) instead of a
  lone file, so it's self-contained and shareable.
- New File menu items: **New Project Folder…** (Ctrl/Cmd+Shift+N), **Open Project Folder…**
  (Ctrl/Cmd+Shift+O), and **Collect Assets…**.
- **Collect Assets** copies every referenced video, 3D model, and image into the project's `assets/`
  tree (de-duped by name + size) and rewrites references to the local copies; a summary reports copied
  / skipped / missing counts. Asset paths inside a project folder are stored **relative to the folder**,
  so moving or copying the whole folder keeps every asset linked.
- **Surface videos/images now persist**: they're stored by file path instead of a temporary in-memory
  reference, so they survive reloads and are collected with everything else. (Previously surface
  video/image content was lost on reload.)
- Single `.artlux` files still open; run **Collect Assets** on one to migrate it into a folder. Project
  format bumped to `1.1`.
- Note: `.glb` collects cleanly; a `.gltf` referencing external `.bin`/textures won't have those
  companions collected — prefer GLB for portability.

### Fixed
- **CI release publishing**: the duplicate `builder-debug.yml` emitted per OS runner collided on a single
  asset name and failed the GitHub Release step (red CI since v0.4.1). It's now excluded from the release
  upload, so tagged releases publish cleanly.

## v0.4.1

- **Check for updates in About**: the About dialog now has a **Check for updates** button with inline
  status (checking / up-to-date / download / restart & install), so the updater is discoverable without
  the Help menu. (Auto-update still also runs on launch + Help → Check for Updates.)

## v0.4.0

A dedicated 3D Scene window and a video-layer timeline.

### 3D Scene window
- The **3D** view is now its own window (open from the top-bar **Scene** button) — put it on a second
  monitor while you map in the main window. It mirrors the live fixtures + LED colors over a fast
  renderer-to-renderer bridge.
- **Load GLB/glTF venue models** (multiple), each selectable in an **outliner** and transformable
  (**move / rotate / scale** gizmo, pivot at the mesh centre). Identical meshes are instanced; **Auto-fit**
  scales a model to a real-world size; per-object scale/position/rotation.
- **Real-time venue lighting**: each fixture casts a light coloured by its live LED output; plus
  environment ambient, exposure, a configurable grid, and an optional **reflective floor**.
- **Save** from the Scene window persists the scene into the project.

### Video-layer timeline
- A new **Timeline** dock tab: an NLE with **tracks** and **clips** — **drag-and-drop MP4s** onto a track,
  move/trim clips, scrub the playhead. The top-bar **Play** is the unified transport.
- Assign a **track (layer) to a surface** (Inspector → Content → **Layer**) so the surface (and the
  fixtures sampling it) show that track's video.
- Add **screen planes** in the 3D Scene and assign a **layer** to simulate a projection — the plane plays
  the track's video in sync with the main window.
- The timeline (tracks + clips), surface layer bindings, and plane assignments are saved with the project.

### UI / fixes
- **Slimmer top bar**: removed the logo/wordmark, undo/redo, save/open, and the Media/Map/Fixtures module
  buttons (those still live in the File/Edit menu + shortcuts). Added the **Scene** button.
- **No background throttling**: the engine, timeline, and DMX output keep running full-speed when the
  other window has focus (fixes video flicker / stutter while working in the Scene window).

## v0.3.1

- **Auto-update** (Windows / Linux): the app checks GitHub Releases on launch and from
  **Help → Check for Updates…**, then shows an in-app prompt. Nothing downloads or installs without
  your consent — you click **Download**, then **Restart & Install**. macOS shows a prompt linking to the
  Releases page instead (Squirrel.Mac needs a Developer ID signature, which these builds don't have).
  Note: auto-update works between releases that both ship the update metadata, so it takes effect for
  upgrades **from v0.3.1 onward** (install v0.3.1 manually once).

## v0.3.0

Workspace rework, content-aware surfaces, and an Art-Net output fix.

### Workspace UI
- **Three-region layout**: left outliners + sliders, center stage + dock, **right Inspector/properties**
  panel (toggle from the status bar). Left-panel sections are **independently collapsible**, and
  **Surfaces / Fixtures grow** to fill the panel.
- **Dock fixture workspace**: the Fixture Editor tab now also holds fixture **Create** (add / auto-patch)
  and the **Library**, and the dock opens there by default.
- **Multi-select fixtures** for grouping — click / ctrl·cmd-toggle / shift-range in the outliner and on
  the stage; "Master Layer" or **Ctrl·Cmd+A** selects all. Group create / add-to-group act on the whole
  selection.
- **Smooth sliders**: dragging commits React state only on release; master brightness drives a
  render-free live preview, so sliders no longer stutter.

### Canvas & surfaces
- **Square (1:1) UV canvas** with a **mid-grey backdrop** and a **configurable layout grid**
  (toggle + divisions); surfaces and fixtures **snap to the grid** when snapping is on.
- **Surfaces keep their content's aspect ratio** — a surface fits its media's aspect on load, and the
  corner handle **scales uniformly** (no distortion). Move / scale / rotate every surface in the square.
- **Move surfaces by mouse**: fixed a layering bug where the fixtures layer swallowed all clicks.

### Fixes
- **Camera / live input**: the main process now grants the `media` permission, so Camera surfaces work
  (`getUserMedia` was silently denied).
- **Art-Net dropped-packets warning**: the sequence number is now **per universe** (was a single global
  counter, which monitors read as missing packets) — in both the native engine and the TS fallback.
- **Preview fidelity**: surface preview renders at full opacity; the DMX Monitor folds the RGBW white
  channel back into RGB so whites display. (Output was always correct — these were preview-only.)

## v0.2.1

- **macOS dmg fix**: the app is now **ad-hoc signed** during packaging (`afterPack` hook), so it runs
  on Apple Silicon instead of failing with *"ArtLux is damaged and can't be opened."* It is still not
  notarized (no Apple Developer account), so first launch needs a one-time Gatekeeper bypass:
  **right-click → Open → "Open Anyway"**, or `xattr -dr com.apple.quarantine "/Applications/ArtLux.app"`.
  (Builds are arm64 / Apple Silicon.)

## v0.2.0

The **Surfaces** release — a MadMapper-class content/mapping/routing model, plus app polish.

### Surfaces engine
- **Surfaces** as content carriers: each surface (cyan on stage) holds its own content — video,
  image, camera, Spout, DMX-in, or a 2D **shader effect** (Solid / Rainbow / Palette Flow / Wave /
  Fire). Create/select/transform from the browser or on-canvas (move/resize/rotate).
- **Strict per-surface sampling**: each fixture is **linked to one surface** and samples only it,
  regardless of overlap (WebGPU per-surface compute dispatch; WebGL fallback = composite).
- **Fixture library**: save a fixture as a reusable template (LED definition), stored across projects.
- **Controllers + automatic patch**: define physical output devices; universes/addresses are packed
  automatically per controller (lock a fixture to patch it manually).
- **Routing spreadsheet**: manage controllers and patch every fixture in one grid
  (TopBar network icon or File → Routing).

### Features
- Persistence: native Save/Open (`.artlux`), auto-restore on launch, recent files, `.artrig` rig
  export/import.
- Art-Net **device discovery** (ArtPoll) and **ArtSync** synchronous output.
- **Headless mode** (`--headless --project=…`) — run the GPU compute + output with no UI.
- **Spout** receiver (Windows) as a content source.

### App
- Teal "A" app icon, native File/Edit/View/Window/Help menu, About dialog, fixed play/pause,
  source-aspect stage.

### Engine (since 0.1.0 baseline)
- Native Rust (napi-rs) Art-Net + sACN output engine, WebGPU compute mapper, 2D matrix/ledmap/
  color-order/RGBW/gamma, 3D simulator, groups & scenes.

## v0.1.0
- Initial release: Electron + WebGPU pixel mapper + native Art-Net/sACN output; Windows/macOS/Linux
  installers via CI.
