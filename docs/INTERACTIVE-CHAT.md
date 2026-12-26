# ArtLux Interactive: the chat

Say what you want in your own words. A model proposes it, you look at it, and you say yes or no. **Nothing changes in
your piece before you press Accept.**

## The first time

Press **Chat** in the bar at the top. The chat opens beside your piece and looks for a machine called **A6000 PRO** in
your network. If it is there, the chat connects by itself, and the name of the model stands beside **Send**.

The app listens for these machines only while the chat is open. Windows may ask then if the app may use the network: say
yes for a private network. If the machine goes away, the chat says so, and connects again when it is back.

### Choose the model

Click the name beside **Send**. One list shows every model of every machine in your network, by its real name, and
Claude. A green dot: it is free. A yellow one: it is busy, and the list says how many wait. *Long memory* means that a
long chat fits in. **Automatic** connects by itself, as at the first time.

You can change the model in the middle of a talk. The new one gets the last messages, so it knows what was said. If you
do not want that, press **New chat** first.

**Other models, keys and addresses…**, at the end of the list, opens the rest:

| Who | What you need | What it costs |
| --- | --- | --- |
| **A machine in this network** | A farm of LlmOnLan. All that are found stand in the list. | Nothing |
| **A model on this PC** | A program such as Ollama that is running. **Look for it** finds it. | Nothing |
| **Claude** | The internet, and your own key from platform.claude.com. | A little for each message |
| **Another address** | Any program that speaks the chat API of OpenAI. Write its address, such as `127.0.0.1:4000`. | It depends |

Before the first word goes to a machine or a company, the app shows **What leaves this PC**. Read it, and press
**OK, begin**. You see it once for each of them. It comes again when a machine has another address or another name, or
when its password comes or goes: it may be another machine. Then it gets nothing of what you said before.

**Turn the chat off** is also there. Then the app listens to nothing, and connects to nobody, until you press
**Turn it on**.

## Ask for something

Write one wish, and press **Enter**. **Shift+Enter** makes a new line. Use your own language: it answers in the same one.

Good first wishes:

- *What does this piece do?*
- *Add a quiz at the end*
- *Make twenty fish, and each one swims by itself*
- *Call the title of the film "The sea at night"*
- *If nobody touches anything for one minute, go back to the start*

You can begin with an empty project. One wish at a time works best, but a large one is allowed too: it is built part by
part, and that can take some minutes. Say what a visitor sees or does. You do not need the names of the nodes.

The chat builds what you ask for from nodes, so that every part of it can be changed. If you want one of the finished
**Building blocks**, name it: *Put in the building block Slides with hills.jpg and sea.jpg, and the words "Two places"*.
Then it puts that block in, with your texts, films and pictures.

**Stop** ends the answer at once.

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

## Yes, no, or try it

A proposal comes as a card with a few short lines.

| Button | What it does |
| --- | --- |
| **Try it** | Plays your piece with the change, only to look. Your piece and the room stay as they are. Press **Stop** to go back. |
| **Accept** | Puts the change into your piece. It is one step: **Ctrl+Z** takes it back. |
| **No** | Throws it away. |
| **Change it** | Write what should be other: *"larger"*, *"only on the wall"*. The new proposal takes the place of the old one. |

Before you see a proposal, the app has tried it: it plays a short visit, presses the buttons and looks at the screens. If
something does not work, or things lie on each other, the model hears it and must repair it. That is why a large wish
takes longer. **Details**, under an answer, shows the technical side. You never need it.

If the model stops before all is done, the card holds the part that works. Take it, and ask for the rest.

### Pucks

Say which puck, and what one can do there:

- *Put three buttons around the first puck: Sea, Forest, City*
- *Give the second puck a round slider for the light*
- *Make the buttons larger*
- *Let me change the light by turning the puck itself*

Each puck can have its own interface. The model hears the size of everything in millimetres, and if two things lie on each
other. *Larger* is one step of about a quarter: ask again for more. Look at it yourself too, on the page **Table**: put
the pucks down with **Puck 1** and **Puck 2**, press the buttons with the mouse, and turn a puck with the wheel.

### Which project plays when

If a show is open, you can also write a list: *"The sea in the morning from 10, the quiz from 14, closed on Mondays"*. The
card shows the days, line by line. A line with **Look** says what is special, or what of your wish is not in it. **Accept**
changes the list of the show, and **Undo** in the tab **Show** takes it back. It never starts or stops a show.

**New chat** begins again with nothing said, and a proposal that still waits goes away. Your piece stays as it is. The chat stays with your project until you close
the app. It is not saved.

## What it cannot do

- It cannot save, and it cannot open, change or delete your files.
- It cannot send anything to the lamps or the projectors, or press *Send to the room*.
- It cannot change where something is sent: an address, a port, a display.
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
| **Looks for a machine in this network…** for a long time | Is LlmOnLan open on that machine, and is this PC on the same network? Or press **Change** and write the address under **Another address**. |
| **… is not there now** | Wait: the chat connects again by itself. Or press **Change** and take another model. |
| **"tide.mp4" is not there. Is the path right?** | Correct the path in your words, and press **Send** again. |
| **This message was not sent… Save it first** | A sketch needs the folder of the project. Save, then press **Send** again. |
| **This model cannot see pictures** | Click the name beside **Send** and choose one that can. Or say in words what is in the picture. |
| **… cannot be shown to the model** | The app cannot read this picture. Take it away with **×**, save it as PNG or JPEG, and give it again. |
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
