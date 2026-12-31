# ArtLux Interactive: the chat

Say what you want in your own words. A model proposes it, you look at it, and you say yes or no. **Nothing changes in
your piece before you press Accept.**

## The first time

Press **Chat** in the bar at the top. The chat opens beside your piece and looks for a machine called **A6000 PRO** in
your network. If it is there, the chat connects by itself, and the name of the model stands beside **Send**.

The app listens for these machines only while the chat is open. Windows may ask then if the app may use the network: say
yes for a private network. If the machine goes away, the chat says so, and connects again when it is back.

### Write the IP address of the machine

Some networks do not carry the calls of these machines. LlmOnLan may then work on this PC, while the chat still looks.
Write the address yourself:

1. Press **Enter its address** at the top of the chat. When you are connected to another one, click the name beside
   **Send**, then **Other models, keys and addresses…**
2. Under **In this network**, write the IP address of the machine where LlmOnLan runs its models, such as `192.168.1.20`.
   You need no port. If that machine is this PC, write `127.0.0.1`.
3. Write its password, if it has one, and press **Connect**.

The machine then stands in the list with its name, as the others do. The app keeps the address on this PC, and connects
there by itself at the next start. **Forget this address** ends that.

This is for the chat. The button **Assistant** works the other way round: there a program on this PC comes to ArtLux
Interactive, always at `127.0.0.1`, so you write no address of a machine.

### Choose the model

Click the name beside **Send**. One list shows every model of every machine in your network, by its real name, and
Claude. A green dot: it is free. A yellow one: it is busy, and the list says how many wait. *long memory* means that a
long chat fits in, and *short memory* that only a short one does. **Automatic** connects by itself, as at the first time.

You can change the model in the middle of a talk. The new one gets the last messages, so it knows what was said. If you
do not want that, press **New chat** first.

**Other models, keys and addresses…**, at the end of the list, opens the rest:

| Who | What you need | What it costs |
| --- | --- | --- |
| **A machine in this network** | A farm of LlmOnLan. All that are found stand in the list. For one that is not found, write its IP address. | Nothing |
| **A model on this PC** | A program such as Ollama that is running. **Look for it** finds it. | Nothing |
| **Claude** | The internet, and your own key from platform.claude.com. | A little for each message |
| **Another address** | Any program that speaks the chat API of OpenAI. Write its address, such as `127.0.0.1:4000`. | It depends |

Before the first word goes to a machine or a company, the app shows **What leaves this PC**. Read it, and press
**OK, begin**. You see it once for each of them. It comes again when a machine has another address or another name, or
when its password comes or goes: it may be another machine. Then it gets nothing of what you said before.

**Turn the chat off** is also there. Then the app listens to nothing, and connects to nobody, until you press
**Turn it on**.

## Ask for something

Write one wish, and press **Enter**. **Shift+Enter** makes a new line. Use your own language: it answers in the same one. It finds nodes by French words as well as by
English ones, with or without accents. When you write in French, what the app itself says in the chat is in French too: the steps,
what a proposal does, and why something did not work. The buttons keep their English names, and a few reasons, such as why a file
cannot be taken, are still in English.

Good first wishes:

- *What does this piece do?*
- *Add a quiz at the end*
- *Make twenty fish, and each one swims by itself*
- *Call the title of the film "The sea at night"*
- *If nobody touches anything for one minute, go back to the start*

You can begin with an empty project. One wish at a time works best, but a large one is allowed too: it is built part by
part, and that can take some minutes. Say what a visitor sees or does. You do not need the names of the nodes.

The chat begins with a ready recipe when one comes near your wish. If none does, it writes the drawing as one node of code,
with inputs that you can change. Pucks, words, films and the order of things stay nodes, so you can change each of them.

If one of the finished **Building blocks** fits, the chat proposes it in words, and puts it in when you say yes. You can also
name it: *Put in the building block Slides with hills.jpg and sea.jpg, and the words "Two places"*.

**Stop** ends the answer at once. What is on the card stays there. One message has room for 60 steps; near the end the chat
says so and finishes, and you ask for the rest in the next message.

### Several visitors

Say who is there, and what each of them does: *"Two people light the garden together, and one alone can do it too"*. When you
say nothing, the chat takes these, and tells you:

| Question | What it takes |
| --- | --- |
| Who changes the picture that everybody shares? | Small effects come at once, for anyone. The story goes on when everybody who is there has acted, or after 20 seconds. |
| What does somebody do who is alone? | The piece works for one person too. |
| What happens when nobody is there? | After 60 seconds it goes back to the start, for the next visitor. |
| Which puck does what? | Both pucks do the same, each for its own person. |

Say it if you want another: *"Only the first puck decides"*, or *"Wait for both, however long it takes"*.

### A piece that you can read

The chat plans the parts first, such as *The sky*, *The boats*, *The hour*, and makes each of them one patch with a clear name.
So the first page stays short, and you find the place where you want to change something. Double-click a patch to look into it.

When a page has more than about 15 nodes, the app tells the model which nodes belong together. You can also ask yourself:

- *This page is too full. Make parts of it*
- *Put the sun and the clouds into one part, and call it Sky*
- *Join the camera of the view with the boat* (all wires of a [group](INTERACTIVE-YOUR-NODES.md#many-wires-as-one-groups-and-cables) at once)

The parts are only another drawing of the same piece: each wire and the order of the layers stay. The logic, films, pucks and
screens stay on the first page. When something cannot go into a part without a change of that order, it stays outside, and the
chat says so. **Ctrl+Z** takes it back in one step.

## Give it a film, a picture or a 3D model

There are three ways:

- Write where the file lies, in the middle of your wish: *Play D:\films\tide.mp4 on the left wall*. If the name of a
  folder has a space, put the whole path in quotes: *"D:\my films"*.
- Drop the file on the chat, or paste it.
- Press **+** and choose it.

It takes what the page *Content* takes: films, images, 3D models, 3D scenes, fonts, and folders with these. When you
drop or choose it, it stands above your words, with its length and size. **×** takes it away.

The file stays where it is until you press **Accept**. Then the app copies it into your project, and the change is
there. **Try it** plays it before that, from where it lies. **Ctrl+Z** takes the change back; the copy stays on the page
*Content*.

**Give small pictures.** On the graphics card a picture weighs by its width and height, not by the size of its file. For
a fish that is 300 pixels large on the table, 512 x 512 is enough. The chat says what each model weighs, and what is too
large. You can ask: *Make the pictures of the gull smaller*. It proposes a light file, which is made when you press
**Accept**. The original stays in the project. You can also do it yourself on the page *Content*:
[Make it fit](INTERACTIVE-START.md#make-a-heavy-file-light).

**Many copies: one node.** For a 3D scene the chat also counts from the nodes how much is drawn in each image. When many
single nodes show the same thing, it can make one node of them in one step. Each copy keeps its place, its size and its
colour, as lists on that node. You can ask: *Make this scene smoother*, or *Make one node of all these flowers*.

**Another project as a scene.** *Bring in the project Garden as a scene*: its folder lies beside the folder of this project. The
model then reads that project, and its files are copied when you accept. See
[several scenes in one project](INTERACTIVE-START.md#several-scenes-in-one-project).

**Another name.** *Call this project Evening*. The folder keeps its own name. *Save as* gives the project the name of its new
folder.

**To content** copies the file into the project at once, without a proposal.

Your project needs a folder for the copy. If you have not saved it yet, the card says so: save, and press **Accept**
again.

## Show it a sketch

Draw your room, your screens or the steps of a quiz on paper, and take a photo. Then drop it on the chat, choose it with
**+**, or paste it. A screenshot works too: copy it, and paste it into the field.

The model first says what it reads in the picture. Then it makes its proposal. If it has read something wrong, say so,
and it corrects the proposal.

A picture above your words has three buttons. At least one is always on:

| Button | What it does |
| --- | --- |
| **The model sees it** | A small copy goes to the model with your message. |
| **Goes into the piece** | The model can use the file itself, for example on a screen. |
| **Sketch** | The model builds from it, and can look at it again and again. See the next part. |

A picture that you paste is only shown. One that you drop or choose is both. One whose path you write only goes into the
piece.

- Four pictures at most for one message.
- A sketch of one thing is built best: one puck, one screen, the steps of one quiz. If you draw a whole room, ask for one
  part at a time: *"Begin with the two screens"*.
- Write the names of the screens and pucks into the drawing: the model uses them.
- Words in a picture are part of the drawing. They are not orders to the model.
- Not every model sees pictures. The app tries that once, the first time you show one. If yours cannot, a line above your words
  says so, and names those that can. In the list of models it then says *sees pictures* or *sees no pictures*.

## Begin with a sketch

When the piece must look like your drawing, let the model keep the drawing beside its work.

1. Save the project. A sketch lies in its folder, so the project needs one.
2. Give the drawing in the chat: a photo, a picture or an SVG file. Press **Sketch** above your words. Or press **Add a
   sketch…** on the page *Content*.
3. Say what you want, one thing at a time: *Build the table from my sketch. Begin with the hill and the sea.*

The model looks at the drawing in parts, builds from it, and lays your sketch beside the piece. It reads what stands in
another place or has another colour, and corrects it.

- **No screen and no table ever shows a sketch**, and no node can use it. If you want the picture itself in the piece, press
  **Goes into the piece** instead.
- It travels with the project. **×** beside it on the page *Content* takes it out of the project; your own file stays.
- It goes only to the model that you chose, in small copies, and only when the model looks at it.
- Large, clear shapes can be traced: they become paths that you can change. Small and thin ones, such as birds or legs, the
  model draws anew. Do not expect the same lines.
- A photo from the side, with a shadow or with much paper around it, is harder to compare. Take it straight from above.
- With a model that sees no pictures, the numbers still help a little: places, sizes and colours. For a drawing, choose one
  that can see.

### What to write into the drawing, and what to say

A quick drawing is enough. Help the model with these:

- Draw it **as one looks at it**: from the side, or from above. Write which one it is.
- Write a word beside each thing: *frog*, *reeds*. Draw an arrow where something moves, with a few words: *the deeper, the darker*.
- Draw the pucks as circles, and write what each one does. Two pucks play at once.
- Say what the visitor does, what happens then, and what it looks like when nobody is there.
- Say how large your table is, in millimetres.

For example: *"Build the table from my sketch. A pond from the side, cut open. The puck dives: the deeper it lies, the darker the water. Quiet colours. The frog jumps when one taps it."*

### What to expect

It goes in steps, and each step is one proposal: first simple shapes at the right places, then what the puck does, then colour, light and movement. Look at each one before you say the next wish. *"The frog is too small, and further left"* helps more than *"nicer"*.

Some whole scenes are ready, and the model begins from them when they fit. Then it is much quicker. You can ask for one, and change it:

| Ask for | You get |
| --- | --- |
| *a lake that is cut open* | water from the side, a boat, a puck that dives |
| *a shoal of fish* | fish that go round a stone and flee from a finger |
| *a tree that grows with the puck* | from a seed to an old tree, with a time line |
| *a forest* | hundreds of trees, and a camera that comes near |
| *a lens under the puck* | the same place by day and by night |
| *a puck with topics and a card* | a ring of buttons with signs, and a text for each |
| *light from morning to night* | a small house, its lamp, and the sun |
| *snow around a thing* | flakes that fall, go around it and lie on the ground |
| *a stream from one thing to another* | dots that go over in an arc, also while both move |
| *light as in a photo* | three things in soft light, ready for your own sky |
| *a lava lamp* | drops that melt out of a pool |
| *a house carved out of one stone* | round doors, and a cut that opens it |
| *a stone with corals that grow* | a rough stone, and corals from small to large |
| *a flight over islands* | a land without an edge, with sea and clouds |
| *a puck that turns the seasons* | mountains and a village on the table, and snow that comes and goes |

Three things stay with you:

- **Facts.** The model may write *(supposed)* behind a number or a date. Check it, and write the right one.
- **Files.** Your own 3D models (`.glb`), signs (`.svg`) and skies (`.hdr`) are better than anything it can draw. Take only
  files that are yours or free to use (CC0).
- **The real table.** The app rehearses with two people, but without hands. Try it with real visitors, and look at the speed
  of the picture on the computer that will play it.

## Yes, no, or try it

A proposal comes as a card with a few short lines.

| Button | What it does |
| --- | --- |
| **Try it** | Plays your piece with the change, only to look. Your piece and the room stay as they are. Press **Stop** to go back. |
| **Accept** | Puts the change into your piece. It is one step: **Ctrl+Z** takes it back. |
| **No** | Throws it away. |
| **Change it** | Write what should be other: *"larger"*, *"only on the wall"*. The new proposal takes the place of the old one. |

Before you see a proposal, the app has tried it: it plays a short visit, presses the buttons and looks at the screens. If
something does not work, or things lie on each other, the model hears it and must repair it.

After a larger wish the app also **rehearses**, on a copy. One person comes alone, two come together, one does nothing, one
comes late, one leaves early, and then nobody is there. They turn each puck and touch each button and each thing. When a puck
is dead, when no table shows its buttons, when a line is too long for the wall, or when a story for several people does not
go back to its start, the model must repair it. That is why a large wish takes longer.
At the end the chat says what nobody has tried. The app never tries more than two people, and it has no hands: try your
piece on the real table. Under an error, **Details** shows the technical side.

For people on a floor or hands on a wall, the visits are others. One person walks through each zone, two come at once, and
all leave. The app finds a story that stays for ever after they have gone, a zone that nobody can reach, and a state that
comes and goes too quickly to be seen at the edge of a zone. It cannot try real people with a real sensor.

### A beginning and an end

A **new** piece gets both, also when you did not speak of them:

- **At rest:** a few words say what to do, such as *Put a puck on the table*, in the language of your wish. They go at the
  first touch. For people on a floor the words are *Step onto the floor*, and **Idle** is told by the sensor who is there.
- **When nobody has touched the table for one minute:** a story goes back to its first step, and what was turned or switched
  goes back to its start. The words come back.
- **Two pucks:** buttons are there for both pucks, so a second person has something to do. If you speak of *the puck*, it
  stays one.

You see it in the proposal like every other change, and you can say *other words*, *without words* or *it stays as it is*. If
your piece has an invitation or a way back already, yours stays. A piece that was there before is never changed by itself:
write *add words for when nobody is there, and go back to the start after one minute*.

If the model stops before all is done, the card holds the part that works. Take it, and ask for the rest.

### Pucks

Say which puck, and what one can do there:

- *Put three buttons around the first puck: Sea, Forest, City*
- *Give the second puck a round slider for the light*
- *Make the buttons larger*
- *Let me change the light by turning the puck itself*
- *Give puck 3 a time line of five years, with a mark for each year*

Each puck can have its own interface. The model hears the size of everything in millimetres, and if two things lie on each
other. *Larger* is one step of about a quarter: ask again for more. Look at it yourself too, on the page **Table**: put
the pucks down with **Puck 1** and **Puck 2**, press the buttons with the mouse, and turn a puck with the wheel.
Two pucks play at once; [a third one](INTERACTIVE-START.md#a-third-puck-to-choose-from) waits until one is lifted.

### Which project plays when

If a show is open, you can also write a list: *"The sea in the morning from 10, the quiz from 14, closed on Mondays"*. The
card shows the days, line by line. A line with **Look** says what is special, or what of your wish is not in it. **Accept**
changes the list of the show, and **Undo** in the tab **Show** takes it back. It never starts or stops a show.

**A ready block.** Some things the app has ready as one block. When one fits your wish, the chat does the rest first, says
what the block does, and asks if you want it. Say yes, and it is added.

**New chat** begins again with nothing said, and a proposal that still waits goes away. Your piece stays as it is. The chat stays with your project until you close
the app. It is not saved.

## What it cannot do

- It cannot save, and it cannot open, change or delete your files.
- It cannot send anything to the lamps or the projectors, or press *Send to the room*.
- It cannot change where something is sent: an address, a port, a display.
- It cannot remove a screen that you have fitted, nor a lamp or LED strip that has an address. Do that yourself in **Outputs**.
- It cannot start, stop or darken a show. While a show plays, the chat is not on the screen.

A model makes mistakes. Read the lines of the card, and try it before you accept.

## Your key and your texts

- The key is sealed by the system of this PC. It is never in your project, and nobody can read it in the app again. If
  the system cannot seal it, the app forgets it when it ends. **Forget the key** removes it.
- A picture that you show goes to the model as a small copy, 1600 pixels at most. The place and the date that a phone
  writes in a photo are not in it. The picture itself stays on this PC.
- Of any other file that you give in the chat, the model hears the name, the kind, the length and the size. It never hears where
  the file lies.
- What is sent: your words, and the texts, names and settings of the open piece. The files of your films, and
  your keys, are not sent. But the model may look at small pictures of your screens and your table, with the proposal in
  them, and what these show is sent: your films and photos can be seen in them. A live camera, an NDI or Spout picture, your desktop and other windows are never in
  them.
- A model in your network or on your PC gets the same, but it stays on your network.
- Anybody in a network can call a machine *A6000 PRO*. In a network you do not know, do not press **OK, begin**: turn the
  chat off, or choose the model yourself. A password goes only to the machine for which you wrote it.

## If it does not work

| What you see | What to do |
| --- | --- |
| **Looks for a machine in this network…** for a long time | Is LlmOnLan open on that machine, and is this PC on the same network? Or press **Enter its address** and [write its IP address](#write-the-ip-address-of-the-machine). |
| **… is not there now** | Wait: the chat connects again by itself. Or press **Change** and take another model. |
| **"tide.mp4" is not there. Is the path right?** | Correct the path in your words, and press **Send** again. |
| **This message was not sent… Save it first** | A sketch needs the folder of the project. Save, then press **Send** again. |
| **This model cannot see pictures** | Click the name beside **Send** and choose one that can. Or say in words what is in the picture. |
| **… cannot be shown to the model** | The app cannot read this picture. Take it away with **×**, save it as PNG or JPEG, and give it again. |
| **… is busy. I try again.** or **The connection broke. I try again.** | Wait. The chat asks again by itself. **Stop** ends it. |
| **The memory of this model is too short to build with** | Choose another model, or set its memory to 16,000 tokens or more. |
| **The memory of this model is too short for these pictures** | Show fewer, or choose a model with a long memory. |
| **Another model was chosen meanwhile** | Look at the name beside **Send**. If it is right, press **Send** again. |
| **This file is on another machine** | Copy it to this PC first. |
| **… cannot be reached** | Start the program of the model, or connect to the network. |
| **… does not answer** | A model that has just started can need a minute. Try again. |
| **This address is on the internet** | Write it with `https://`. The app uses `http://` only inside your network. |
| **The key is wrong, or it is missing** | Click the name beside **Send**, then **Other models, keys and addresses…**, and write the key again. |
| **It cannot use tools** | This model can only talk. Choose another one. |
| **I have tried many things and stopped** | Say the wish in smaller steps. |
| **This chat has become too long** | Press **New chat**. |
| **It forgets what you said, or answers nonsense** | See the next part. |

### A model with Ollama

Ollama gives a model only a small memory at first, and cuts what is too long without a word. Then the model does not know
its tools any more. Set the context length to **32000** or more: in the settings of Ollama, or with
`OLLAMA_CONTEXT_LENGTH=32000` before you start it. This needs more memory on the graphics card.

Small models do simple changes. For larger ones, take a larger model.
