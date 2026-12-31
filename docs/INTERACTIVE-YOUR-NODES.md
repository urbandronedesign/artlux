# ArtLux Interactive: make your own node

[All the nodes](INTERACTIVE-NODES.md) do a lot, but not everything. This page shows how to make a node that is missing.
You can do it without code, and you can do it with code. Begin at the top: the first way is the easiest.

## Which way?

| You want | Take | Code? |
| --- | --- | --- |
| something that is ready: a title, a quiz, a slider | [a block of the Library](#blocks-that-are-ready) | no |
| to use the same group of nodes again and again | [a block](#a-patch-is-a-node-too) | no |
| the same nodes for each thing in a list, each with a memory of its own | [ForEach](INTERACTIVE-NODES.md#run-nodes-many-times-foreach-and-repeat) | no |
| to make a drawing, a 3D scene, a thing one can touch, or something that tells other nodes a value | [ThreeJS](#the-threejs-node) | JavaScript |
| to make a pattern, or to change a film pixel by pixel | [Shader](#the-shader-node) | GLSL |
| to give a 3D shape a surface that lives | [ShaderMaterial](#the-shadermaterial-node) | GLSL |

You do not need to know the code. [An assistant can write it](#let-an-assistant-write-the-code), and the app tells the
assistant how.

**See it run first.** Click a node *ThreeJS* and press F1. The row *Your own node* has one help patch for each idea:
a drawing, a touch, a film, many things, and a block. Change what you want there. Your own project stays as it is.
The lesson *Make your own node* under **Learn** goes step by step.

## A patch is a node too

A patch is a group of nodes with wires between them. Put it into a **block**, and it is one node, with its own inputs
and outputs.

1. Hold Shift and drag a frame around the nodes.
2. Press Ctrl+G, or click **Make a block** in *Details*. On a Mac, press Cmd+G.
3. Now there is one node. The wires that went in and out are still there: they are its inputs and outputs.
4. Give it a name in *Details*.
5. Double-click it to go inside. **Back** brings you out again.

What lies over what stays as it was. It cannot stay when another layer stands between two of your nodes: then a line says
where the order changed, and Ctrl+Z takes it back. Choose the layer between them too, or leave one out.

You can also begin empty: double-click the canvas and choose **New block**.

### A block only tidies the canvas

A plain block works as if its nodes stood on the page around it. So two blocks can give values to each other: one node
of the first goes into the second, and another node of the second comes back. You can cut a big page by its things, such
as *Map*, *Boat* and *Turbine*, and not only from left to right.

Only a real loop is refused: a value that comes back to the node it started from. A **FrameDelay** in the loop ends it
(a **Feedback** for pictures). It can stand inside one of the blocks.

Some blocks stay one thing, and wait for all of their inputs before anything inside is worked out. Between two of those,
there is no way there and back.
They can stand inside a plain block: that one stays plain.


- a block with an **Automata**, a puck UI or a **Feedback** of its own inside;
- a block with a switch input named **Awake**;
- a block that a state plays;
- every block inside a **ForEach** or a **Repeat**.

### Its inputs and outputs

Inside a block there are two special nodes. **In** has what comes from outside. **Out** has what the block gives.

- **A new input:** pull a wire from an input of a node inside, and drop it on the free place of *In*.
- **A new output:** pull a wire from an output inside, and drop it on the free place of *Out*.
- **Change them:** click *In* or *Out*. In *Details* you write the name, the kind, the first value, the limits and the
  unit. A sentence there says what it is for.
- Few inputs are better than many. Switch on *Seldom used* for an input that most people do not need. It is then under
  *More*.
- An output with the name `finished` and the kind *event* says that the block has come to its end. An *Automata* can
  wait for it.

### Many wires as one: groups and cables

Does a patch have many inputs or outputs? Put those that belong together into a **group**. On the node, a group is one
line with its name and the number of its pins, such as *Camera 10*. The wires between two groups are one thick line: a
**cable**. A group is only for the eye. The piece does the same with it and without it.

- **Look inside:** click the name of the group, and its pins stand below it. The node is longer now and may cover the
  one below. Click elsewhere on the canvas, and it closes. Point at a cable to see its name, and each value in it.
- **Join two groups:** drag the dot of a group to another node. Each wire goes to the pin with the same name, if the kind
  fits. A message says which found no place. All of it is one step to undo.
- **Give a group to a patch:** drag it to a block that has no pins with these names, or to the free place of *In* or
  *Out*. The patch gets the group, with all its pins.
- **One wire only:** hold the wire on a closed group for a moment. The group opens, and you choose the pin.
- **Make a group:** right-click a pin of a block and choose **New group**. For several pins, click the block, open **Its
  pins** in *Details*, and click **Group pins**. Inside a patch, click *In* or *Out*.
- **Change it:** right-click its name for **Rename** and **Take apart**. The pins and their wires stay.
- **By itself:** when you make a block of nodes, three or more wires from one node become a group with its name.

Click a cable to see its wires in *Details*. Delete takes the whole cable away. An *Automata* and an open *ForEach* show
their pins one by one: there, the cable parts into its wires.

### Use it many times

Copy the block, or take it from the node browser again. All of them are **the same block**: a change inside one is a
change in all. Only the values at their inputs are their own. Do you want one that is different inside? Click it, then
**Make it its own** in *Details*.

### Keep it for the next project

Click the block, then **Keep in the Library…** in *Details*. Write a name and a sentence, and choose a **Shelf**. At
**Where**, *Mine, on this PC* is for you, and a team folder is for all who can open that folder. Then press **Keep**. The key
**B** opens the Library.

Films and images do not go with it. So give the block an input for them. The window says what is missing.

A *ThreeJS* or *Shader* node can be kept too: choose it, make a block of it, and keep that block.

## Blocks that are ready

The key **B** opens the Library. Drag a block from it onto the *Automata*: it becomes a state. Each one works at once,
with an example. Then write your own words, and wire your own pictures.

| Shelf | Block | What it does |
| --- | --- | --- |
| Welcome | **Attract** | A moving picture and a call to begin. A touch says *Start*. |
| | **Title** | Large words that come, stay and go. With *Seconds* 0 they stay until *Next*. |
| Tell | **Film** | A film with a title. |
| | **Slides** | Pictures with words, one after the other. |
| | **Story** | Up to four pages with a picture and words. A finger on the right half goes on, on the left half back. |
| Explore | **Object** | A 3D thing that one turns. |
| | **Before and after** | Two pictures and a line between them. A finger pulls the line, or a tap puts it there. The puck moves it too. |
| | **Through time** | A curve of five values. A finger or the puck moves a point on it, and the year and the number follow. |
| | **Model Viewer** | A model on the table. Fingers go around it, zoom, and select its parts. |
| Play | **Quiz** | Three questions, answers and a score. |
| | **Quiz from a table** | As many questions as your table has rows, with a time for each and a score. |
| | **Pairs** | Cards that lie face down, two of each. One turns two at a time and looks for the pairs. |
| | **Into the right place** | Words to pull where they belong, such as animals into water, land and air. Several people at once. |
| | **Scores** | The points of up to four people or teams. The one with the most goes to the top. |
| | **Find them all** | Up to six things in a picture. One touches them, and it counts them. |
| Mood | **Living pattern** | Clouds, cells, water, colours or stripes that move. *Mirror* makes a flower of them. |
| | **Light mood** | A light strip that breathes from one colour to another. |
| Controls | **Menu** | Buttons around the puck. They change with what is on the wall. |
| | **Dial** | A ring around the puck that changes a number, from *Lowest* to *Highest*. It shows this number, with its *Unit*. |
| | **Language** | One button for each language, around the puck. |

The Library has more: the blocks for [a 3D scene that tells something](INTERACTIVE-START.md#a-3d-scene-that-tells-something),
**Things and actions** on the shelf *Controls*, and small ones for the inside of your own blocks on the shelf *Patches*.

- **Finished.** Blocks that wait for a person have *Wait* under *More*: when nobody does anything for so long, they say
  `finished`. So the next visitor begins at the beginning. *Wait* 0 waits for ever.
- **The puck turns it.** *Object*, *Before and after* and *Through time* have an input *Turn*. Wire the *Turns* of a
  *Puck* to it. For *Before and after* and *Through time*, one turn is the whole way.
- **Quiz from a table: what stands in the table?** Choose a CSV file at *Table*. Its first row is
  `Question, A, B, C, Right, Why`, and each row below it is one question. *Right* is a letter, `1` to `3`, or the words of
  the right answer. The words win: with the answers 2, 3 and 4, a 2 means the first one.
  When Right fits none of them, nobody can win that question, and the app does not say so. Look at each row once.
  Leave *C* empty for a question with two answers, and *Why* may be empty too. If no question needs them, leave the whole
  column out. The four others must be there, and the block says which one is missing. *Questions* 5 asks five of
  them, *Seconds* 0 has no clock. In Excel: File, Save As, *CSV UTF-8*. More about
  [tables](INTERACTIVE-START.md#words-and-numbers-from-a-table).
- **Pairs: your own pictures.** Choose a folder of the project at *Folder*. Without one the cards have colours and letters.
  4 by 3 cards need 6 pictures. With fewer there are fewer cards; with more, each round takes others. The picture is as
  high as the card, and what is too wide is cut off. *Look* is how long two different cards stay open. Under *More* are
  the words for the end: `{A}` in *Turns* is the number.
- **Into the right place: your own words.** *Places* has the names of the places, with a comma between them. *Things 1* are
  the things for the first place, *Things 2* for the second. *Things 4* is under *More*. An empty *Things* is a place where
  nothing belongs. It hears the fingers on the table and on every touch screen. When your table shows something else,
  open the block *The game* in it, and choose the screen at *Where* of the node *Fingers*.
- **Scores: who wins the points?** Wire the *Pressed* of a **Button** to *Point 1*, or *Right* of a quiz for one group. *Reset*
  begins again at 0. *Name 3* and *Name 4* are under *More*: without a name nobody plays there. *Step* is how many points one
  event gives. After *Wait*, 300 seconds without a point, all begin at 0 again.
- **Find them all: where are the things?** *Place 1* to *Place 6* are under *More*. 0, 0 is the middle of the picture,
  and its height is 1000. A *Hint* of 0 hides the small lights, and it gets hard.
- **Pull with a finger** in the picture of the block, or where the wall is shown in the app. To move the picture itself
  there, hold Shift. On a touch screen, and on the table when the picture is wired to its **Background**, a real finger does
  the same: see [touch](INTERACTIVE-START.md#touch-with-many-fingers).
- **Menu, Dial and Language go to the table by themselves.** The first one is for every puck, the second one for puck 2.
  A third one finds no free puck, and *things to do* says so: choose *puck 3* for it, and see
  [a third puck](INTERACTIVE-START.md#a-third-puck-to-choose-from). When the puck is lifted, Dial and Language go back to their
  start.
- **More languages.** Take **Words in a language** from the shelf *Patches*, once for each text. Wire the *Number* of
  *Language* to all of them, and *Words* to the block that shows the text.
- **A strip that follows the picture** needs no block: wire the picture of the wall to *Picture* of the *LEDStrip*.
  Remove that wire for *Light mood*, because a picture wins over a colour.

A block from the Library is a copy, and it is yours. Double-click it to see how it is made, and change it.

## The ThreeJS node

*ThreeJS* is an empty node that you fill with code. [three.js](https://threejs.org) is a library for pictures in 2D and
3D. The app brings it with it: there is nothing to install.

Double-click the node. The page **Code** opens:

- The picture stands beside the code. It changes half a second after you stop writing.
- **A mistake breaks nothing.** The last good code goes on, and the page says what is wrong and in which line.
- **Inputs, Outputs, Events** are the plugs of your node. Press **+**, write a name, press Enter.
- **Space** says where the picture lives: *3D*, *2D* or *Table*.
- **New from** gives you a code to begin with.
- **What the words mean** explains the words of the code.

### The shape of the code

There are three parts, one inside the other.

| Part | When it runs | What you do there |
| --- | --- | --- |
| `make` | once | load files |
| `layer` | once for each place where the node plays | make the things |
| `update` | for each image, 60 times a second | put the things where they are **now** |

Think of a puppet theatre: `make` opens the box, `layer` builds the puppets, `update` moves them.

### Step 1: something that turns

Copy this over the code in the page. The lines between `/* pins` and `*/` say what the node has. Here it is
only the space: no inputs, no outputs, no events yet.

```js
/* pins
{ "space": "3D", "inputs": [], "outputs": [], "events": [] }
*/
export default function make({ THREE }) {
  return {
    layer() {
      // Build: twelve balls on a wheel, each a little larger than the one before.
      const wheel = new THREE.Group();
      const ball = new THREE.SphereGeometry(0.3, 32, 16);
      const paint = new THREE.MeshStandardMaterial({ color: '#ff9a3c' });
      for (let i = 0; i < 12; i++) {
        const angle = i / 12 * Math.PI * 2;
        const mesh = new THREE.Mesh(ball, paint);
        mesh.position.set(Math.cos(angle) * 1.5, Math.sin(angle) * 1.5, 0);
        mesh.scale.setScalar(0.3 + i / 12);
        wheel.add(mesh);
      }

      return {
        group: wheel, // what one sees
        // Move: one full turn in ten seconds.
        update({ t, since }) {
          const seconds = (t - since) / 1000;
          wheel.rotation.z = seconds / 10 * Math.PI * 2;
        },
      };
    },
  };
}
```

`t` is the time now, and `since` is the time when the node began. Both are in milliseconds, so `(t - since) / 1000` is
seconds.

**Try it:** write `/ 5` in the place of `/ 10`. The wheel turns twice as fast.

### Step 2: inputs

An input is a value that comes from outside: from a field in *Details*, or from a wire. In the code it is
`inputs.` and its name. Write the name the same way in both places, also the capital letters.

```js
/* pins
{ "space": "3D",
  "inputs": [ { "name": "Colour", "kind": "colour", "value": { "r": 1, "g": 0.6, "b": 0.2 } },
              { "name": "Size", "kind": "number", "value": 1, "min": 0.2, "max": 1.5 } ],
  "outputs": [], "events": [] }
*/
export default function make({ THREE }) {
  return {
    layer() {
      const wheel = new THREE.Group();
      const ball = new THREE.SphereGeometry(0.3, 32, 16);
      const paint = new THREE.MeshStandardMaterial();
      for (let i = 0; i < 12; i++) {
        const angle = i / 12 * Math.PI * 2;
        const mesh = new THREE.Mesh(ball, paint);
        mesh.position.set(Math.cos(angle) * 1.5, Math.sin(angle) * 1.5, 0);
        mesh.scale.setScalar(0.3 + i / 12);
        wheel.add(mesh);
      }

      return {
        group: wheel,
        update({ t, since, inputs }) {
          const seconds = (t - since) / 1000;
          wheel.rotation.z = seconds / 10 * Math.PI * 2;
          wheel.scale.setScalar(inputs.Size);
          paint.color.set(inputs.Colour);
        },
      };
    },
  };
}
```

**Try it:** wire *Wave* of an *LFO* to *Size*. The wheel breathes.

The kinds of inputs are number, switch, text, choice, colour, point, list and picture. What they are stands in
[What goes into what](INTERACTIVE-NODES.md#what-goes-into-what).

**A colour** works as it is: `paint.color.set(inputs.Colour)` in 3D, and `ctx.fillStyle = inputs.Colour` on a sheet of
paper. `ctx.fillStyle = inputs.Colour.alpha(0.5)` is half seen through. In 3D that is `paint.opacity`. The colours in a list work the same
way: `inputs.Colours[0]`. It also has three numbers from 0 to 1, `r`, `g` and `b`. Older code that uses them goes on as before.

### Step 3: outputs and events

Your node can also tell the others something. There are two ways:

- **An output** is a value that stays: `out('Height', 0.5)`.
- **An event** is a moment: `emit('Round')`. Fire it once, not in each image.

```js
/* pins
{ "space": "3D",
  "inputs": [ { "name": "Size", "kind": "number", "value": 1, "min": 0.2, "max": 1.5 } ],
  "outputs": [ { "name": "Height", "kind": "number", "value": 0 } ],
  "events": [ "Round" ] }
*/
export default function make({ THREE }) {
  return {
    layer() {
      const wheel = new THREE.Group();
      const ball = new THREE.SphereGeometry(0.3, 32, 16);
      const paint = new THREE.MeshStandardMaterial({ color: '#ff9a3c' });
      for (let i = 0; i < 12; i++) {
        const angle = i / 12 * Math.PI * 2;
        const mesh = new THREE.Mesh(ball, paint);
        mesh.position.set(Math.cos(angle) * 1.5, Math.sin(angle) * 1.5, 0);
        mesh.scale.setScalar(0.3 + i / 12);
        wheel.add(mesh);
      }
      let before = null; // how many full turns there were in the image before

      return {
        group: wheel,
        update({ t, since, inputs, out, emit }) {
          const turns = (t - since) / 2000; // one turn in two seconds
          wheel.rotation.z = turns * Math.PI * 2;
          wheel.scale.setScalar(inputs.Size);

          // Between 0 and 1: how high the largest ball is.
          out('Height', 0.5 + 0.5 * Math.sin((turns + 11 / 12) * Math.PI * 2));

          const full = Math.floor(turns);
          if (before !== null && full > before) emit('Round');
          before = full;
        },
      };
    },
  };
}
```

**Try it:** wire *Height* to *Colour* of an *LEDStrip*: the lamps are bright when the largest ball is high. Then wire
*Round* to *Play* of an *Animator*: it starts at each round.

### Drawing in 2D

In the space *2D* you can draw on a sheet of paper. 0, 0 is its top left corner, and all numbers are pixels. Draw
everything again in each image, and say `paper.changed()` at the end.

```js
/* pins
{ "space": "2D",
  "inputs": [ { "name": "Word", "kind": "text", "value": "Hello" },
              { "name": "Waves", "kind": "number", "value": 3, "min": 1, "max": 10 } ],
  "outputs": [], "events": [] }
*/
export default function make({ stage }) {
  return {
    layer() {
      const paper = stage.paper();
      const { ctx, width, height } = paper;

      return {
        group: paper.mesh,
        update({ t, since, inputs }) {
          const seconds = (t - since) / 1000;
          ctx.clearRect(0, 0, width, height); // where nothing is drawn, one sees through

          ctx.strokeStyle = '#4ac8e8';
          ctx.lineWidth = height / 60;
          ctx.beginPath();
          for (let x = 0; x <= width; x += 8) {
            const wave = Math.sin(x / width * inputs.Waves * Math.PI * 2 + seconds);
            ctx.lineTo(x, height / 2 + wave * height / 4);
          }
          ctx.stroke();

          ctx.fillStyle = 'white';
          ctx.font = `${height / 6}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(inputs.Word, width / 2, height / 2);
          paper.changed();
        },
      };
    },
  };
}
```

### Things one can touch

Fingers work in all three spaces. Begin with the table; [in a picture](#fingers-in-a-picture) it is nearly the same.

In the space *Table* the numbers are **millimetres**: x goes to the right, z goes down the table, and y is the height. The
table has its own camera and its own light, so your code brings none.

The node gives an *Entity* now. Wire it to *3D Scene* of the node *Table*.

```js
/* pins
{ "space": "Table",
  "inputs": [ { "name": "Reach", "kind": "number", "value": 300, "min": 50, "max": 600 } ],
  "outputs": [ { "name": "Count", "kind": "number", "value": 0 } ],
  "events": [ "Touched" ] }
*/
export default function make({ THREE, table }) {
  return {
    layer() {
      const group = new THREE.Group();
      const shape = new THREE.CylinderGeometry(60, 60, 20, 48);
      const stones = [0.2, 0.4, 0.6, 0.8].map(place => {
        const mesh = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: '#e8d8c0' }));
        mesh.position.set(place * table.width, 10, table.height / 2);
        mesh.userData.touch = true; // a finger can touch it
        group.add(mesh);
        return { mesh, touched: -Infinity };
      });
      let now = 0, count = 0;

      return {
        group,
        // A finger has touched something: only note when.
        tap(hit, emit) {
          stones.find(s => s.mesh === hit.object).touched = now;
          count++;
          emit('Touched');
        },
        update({ t, inputs, out, pucks }) {
          now = t;
          for (const { mesh, touched } of stones) {
            // 1 at the touch, 0 after one second.
            const flash = Math.max(0, 1 - (t - touched) / 1000);
            // 1 under a puck, 0 where it is too far away. The place of a puck is at.x and at.y.
            let near = 0;
            for (const puck of pucks) {
              const far = Math.hypot(mesh.position.x - puck.at.x, mesh.position.z - puck.at.y);
              near = Math.max(near, 1 - far / inputs.Reach);
            }
            mesh.scale.setScalar(1 + near * 0.5 + flash * 0.5);
          }
          out('Count', count);
        },
      };
    },
  };
}
```

### Things one can pull

`tap` hears a short touch. `finger` hears the whole way of a finger that came down on a thing with `userData.touch`:

| `finger.…` | What it is |
| --- | --- |
| `kind` | `'down'`, `'move'`, `'up'`, or `'cancel'` when it was taken away, for example because the block ended |
| `id` | the number of the finger: there can be several |
| `x`, `y` | where it is: millimetres on the table, pixels in a picture |
| `point` | the same place in the scene. `ball.position.copy(finger.point)` puts a ball there |
| `hit` | what is under it now: `hit.object`; or `null` |
| `under(ball)` | where it meets this one thing, also when something stands before it; or `null` |

```js
/* pins
{ "space": "Table",
  "inputs": [ { "name": "Size", "kind": "number", "value": 120, "min": 60, "max": 200 } ],
  "outputs": [ { "name": "Where", "kind": "point", "value": { "x": 0, "y": 0 } } ],
  "events": [ "Dropped" ] }
*/
export default function make({ THREE, table }) {
  return {
    layer() {
      const group = new THREE.Group();
      const boat = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 48), new THREE.MeshStandardMaterial({ color: '#e2574c' }));
      boat.userData.touch = true;
      group.add(boat);
      const place = { x: table.width / 2, z: table.height / 2 };
      let holds = null; // the number of the finger that holds it

      return {
        group,
        finger(finger, emit) {
          if (finger.kind === 'down' && holds === null) holds = finger.id;
          if (finger.id !== holds) return;
          place.x = finger.x;
          place.z = finger.y; // y of a finger goes down the table, as z
          if (finger.kind === 'up') emit('Dropped');
          if (finger.kind === 'up' || finger.kind === 'cancel') holds = null;
        },
        update({ inputs, out }) {
          boat.scale.setScalar(inputs.Size);
          boat.position.set(place.x, inputs.Size * 0.15, place.z);
          out('Where', { x: place.x, y: place.z });
        },
      };
    },
  };
}
```

### Fingers in a picture

In the spaces *2D* and *3D* write the same `tap` and `finger`. They work on a touch screen, and in the preview with the mouse.

- The numbers are **pixels of your picture**: 0, 0 is its top left corner. This stays right when the picture is cropped,
  turned, bent by a *Mapping*, or drawn by a *Renderer*.
- `finger` hears every finger on the picture. `tap` hears a short touch on a thing with `userData.touch`, and on a sheet of
  paper everywhere.
- What lies on top gets the finger. A picture without `tap` and `finger` lets it through to what lies below.

This picture draws a circle under each finger:

```js
/* pins
{ "space": "2D",
  "inputs": [ { "name": "Colour", "kind": "colour", "value": { "r": 0.3, "g": 0.8, "b": 1 } } ],
  "outputs": [ { "name": "Fingers", "kind": "number", "value": 0 } ], "events": [] }
*/
export default function make({ stage }) {
  return {
    layer() {
      const paper = stage.paper();
      const { ctx, width, height } = paper;
      const down = new Map(); // which fingers are there, and where

      return {
        group: paper.mesh,
        finger(finger) {
          if (finger.kind === 'up' || finger.kind === 'cancel') down.delete(finger.id);
          else down.set(finger.id, { x: finger.x, y: finger.y });
        },
        update({ t, since, inputs, out }) {
          const size = height / 10 * (1 + 0.1 * Math.sin((t - since) / 300));
          // While nobody is there, one circle waits in the middle.
          const places = down.size ? [...down.values()] : [{ x: width / 2, y: height / 2 }];
          ctx.clearRect(0, 0, width, height);
          ctx.fillStyle = inputs.Colour.alpha(0.6);
          for (const at of places) {
            ctx.beginPath();
            ctx.arc(at.x, at.y, size, 0, Math.PI * 2);
            ctx.fill();
          }
          paper.changed();
          out('Fingers', down.size);
        },
      };
    },
  };
}
```

The picture also works on the **table**: wire *Picture* into *Background* of the *Table*, alone or through a *DrawPicture*, a
*Renderer* or an effect. There it comes two or three images later than your code draws it, and code that hears fingers takes
every finger that comes down on its picture. For things that lie on the table in millimetres, and for things that must stay
exactly under a puck, take the space *Table*. More than 16 such pictures at once are not shown on the table.

### Ready helpers

Some things are needed again and again. Ask for them in the brackets of `make`, as for `THREE`.

| Helper | What you get |
| --- | --- |
| `orbit({ distance: 5 })` | a camera for the space *3D*. One finger turns it, two fingers zoom, three fingers move it |
| `roundedBox(1, 1, 1, 0.1)` | a box with soft edges: width, height, depth, and how round |
| `mergeShapes([a, b, c])` | several things as one shape. This is faster |
| `textShape('Hello', { size: 1 })` | letters that stand in the scene. For another font write `const font = await assets.font('name.ttf')` in `make`, and give `{ size: 1, font }` |
| `noise(x, y)` or `noise(x, y, z)` | soft chance from 0 to 1, the same as in a [Shader](#the-shader-node). Good for clouds, wind and water |
| `clouds(x, y)`, `cells(x, y)` | noise in several layers; and cells: `cells(x, y).x` is small in the middle of a cell |

**Glow** is not asked for. Write `glow: 0.6` beside `group`, in the spaces *3D* and *2D*. What is bright then shines.
`glow: { strength: 0.6, from: 0.8 }` also says how bright a thing must be. For things in a *Renderer* take *Bloom* of the node *Effects*.

```js
/* pins
{ "space": "3D",
  "inputs": [ { "name": "Word", "kind": "text", "value": "Hello" },
              { "name": "Colour", "kind": "colour", "value": { "r": 1, "g": 0.8, "b": 0.4 } } ],
  "outputs": [], "events": [ "Tapped" ] }
*/
export default function make({ THREE, orbit, roundedBox, textShape, noise }) {
  return {
    layer() {
      const group = new THREE.Group();
      const sun = new THREE.DirectionalLight('white', 3);
      sun.position.set(2, 4, 5);
      const stone = new THREE.Mesh(roundedBox(3, 1.2, 0.6, 0.15), new THREE.MeshStandardMaterial({ color: '#334466' }));
      const letters = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
      letters.position.z = 0.35;
      stone.add(letters);
      stone.userData.touch = true; // also for what hangs in it
      group.add(sun, stone);
      let word = null;

      return {
        group,
        camera: orbit({ distance: 5 }), // pull with a finger: it turns
        glow: 0.6,
        tap(hit, emit) { emit('Tapped'); },
        update({ t, since, inputs }) {
          const seconds = (t - since) / 1000;
          if (inputs.Word !== word) { // new letters only when the word is another one
            word = inputs.Word;
            letters.geometry.dispose();
            letters.geometry = textShape(word, { size: 0.5, depth: 0.1 });
          }
          letters.material.color.set(inputs.Colour);
          stone.rotation.set(noise(seconds * 0.3, 1) - 0.5, noise(seconds * 0.3, 2) - 0.5, 0);
        },
      };
    },
  };
}
```

**Try it:** write `glow: 0` in the place of `glow: 0.6`. Then pull with a finger, or with the mouse.

### Films, images and 3D models

**From a wire** (the best way): make an input of the kind *picture*. It takes a film, an image, or the picture of another
node. While nothing is wired it is `null`, so ask for that first. A film needs a *Timeline* that plays it. When you pull the
wire from a *VideoFile* to your node, the app puts the Timeline between them.

```js
/* pins
{ "space": "3D",
  "inputs": [ { "name": "Film", "kind": "picture" },
              { "name": "Swing", "kind": "number", "value": 0.5, "min": 0, "max": 1 } ],
  "outputs": [], "events": [] }
*/
export default function make({ THREE }) {
  return {
    layer() {
      const paint = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); // Basic: the true colours of the film
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), paint);

      return {
        group: screen,
        update({ t, since, inputs }) {
          const film = inputs.Film;
          paint.map = film;
          paint.color.set(film ? '#ffffff' : '#446688'); // blue while no film is there
          const shape = film ? film.userData.width / film.userData.height : 16 / 9;
          screen.scale.set(2 * shape, 2, 1);
          screen.rotation.y = Math.sin((t - since) / 1000) * inputs.Swing;
        },
      };
    },
  };
}
```

**From the files of the project:** load them in `make`. Write `async` before `make` and `await` before each file.

```js
/* pins
{ "space": "3D", "inputs": [], "outputs": [], "events": [] }
*/
export default async function make({ THREE, assets }) {
  const wood = await assets.texture('wood.jpg'); // a file of your project

  return {
    layer() {
      const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial({ map: wood }));

      return {
        group: box,
        update({ t, since }) {
          box.rotation.set(0.5, (t - since) / 3000, 0);
        },
      };
    },
  };
}
```

A 3D model is `await assets.gltf('tree.glb')`, and in `layer` you take a copy of it: `assets.copy(tree.scene)`.

The page *Content* counts such a file as used, when its name stands in the code between quotes. When you give the file another
name there, change it in the code too: the app never changes your code.

### The rules

Most code from the web breaks one of these. They are the reason that a show can run for weeks, and that a timeline can
jump to any moment.

1. **Compute from the time, never add.** Write `x = Math.sin(seconds)`, not `x += 0.01`.
2. **Do not multiply the time with a speed that changes.** `seconds * inputs.Speed` jumps when Speed changes. Make an input
   *Time*, and wire a *Stopwatch* to it. The Stopwatch has a Speed.
3. **Make things in `layer`, not in `update`.** In `update` you only move, hide and colour them.
4. **Chance is `random()`.** Write `layer({ random })`, and use it in `layer`. Not `Math.random()`.
5. **No `import`.** `THREE` is given. For the add-ons that most people want there are [ready helpers](#ready-helpers).
6. **No page and no internet.** There is no `document`, no `window`, no `fetch`, no `setTimeout`. The page
   says so when your code uses them.
7. **Many of the same? Use one `THREE.InstancedMesh`.** From about 100 things on it is much faster. The help patch *Many
   things* shows it.
8. **`update` is short.** It should need less than 4 milliseconds.

### What the app says, and what to do

| The app says | What to do |
| --- | --- |
| `inputs.size is not one of its inputs` | The name in the code and the name of the input are not the same. Look at the capital letters. |
| `It sets "High", which is not one of its outputs` | Add the output with **+**, or correct its name in the code. |
| `It sends "Top", which is not one of its events` | Add the event with **+**, or correct its name in the code. |
| `stage is not defined` | The word was not asked for. Write it into the brackets: `make({ THREE, stage })`. |
| `make() must give back an object with a function layer()` | A part is missing. Compare with step 1. |
| `must begin with: export default function make` | The first line is missing, or it has another name. |
| `Take THREE from make({ THREE })` | Delete the line `import … from 'three'`. |
| `There are no addons of three.js here` | Delete this `import`, and what uses it. The message names the [helper](#ready-helpers) when there is one. |
| `It makes new shapes, textures or materials in each update()` | Move the lines with `new THREE.…` from `update` to `layer`. |
| `There is no file "wood.jpg"` | The project does not have this file. Bring it into the project, or correct its name. |
| `is still being loaded` | Write `await` before `assets.…`. |
| `There is no THREE.` | The name is written wrong, or it is an old one, or an addon. The message says the right one when there is one. |
| `finds no file here` | Files come with `await assets.texture('wood.jpg')` in `make`. |
| `Ask for it: make({ …, noise })` | A helper was not asked for. Write its name into the brackets of `make`. |
| `calls fetch(), and there is no network here` | Bring the file into the project, and read it in `make`: `await assets.json('name.json')`. |
| `calls alert(), which shows nothing here` | Give the value to an output with `out`. Then you see it on the node. |
| `It uses setTimeout()` | Compute from the time: `if (t - since > 2000)` is after two seconds. |
| `The font has no letter` | Take a font that has it: `await assets.font('name.ttf')`. |
| `orbit() is a camera, and on the table there is one camera for all` | Take the space *3D* for it. |
| `"glow" of layer() is a number` | Write `glow: 0.6`. |
| `It cannot be exchanged, only changed` | Write `mesh.position.set(1, 2, 0)`, not `mesh.position = …`. |
| `Is it "await"?` | `await` may stand only in `make`. Write `export default async function make`. |
| `only JavaScript runs here` | Take the types away: `const speed = 2`, not `const speed: number = 2`. |
| `that is not a number, so nobody sees it` | Something was computed wrong: a name with a mistake, or a division by 0. |
| `Its update() takes` | Compute less in each image. What stays the same belongs in `layer`. |
| `The group is a sheet of stage.paper()` | Write `group: paper.mesh`. |
| `A puck has no "x"` | The place of a puck is `puck.at.x` and `puck.at.y`. |
| `Only the background lights the table` | Delete the lamps in your code. The table has its own light. |
| `This code never came to an end` | There is a loop that never stops. Look at each `for` and `while`. |

**You see nothing, and there is no message?** Perhaps the camera stands inside the thing, the size is 0, the thing is in
no group, or `paper.changed()` is missing.

### Code from a page of the internet

Paste a whole example of three.js over the code. The app sees that it is a web page of its own, and offers **Make it fit**. It
takes away the page, the renderer and the loop, and keeps the picture. Where it is not sure, it changes nothing and tells
you the lines.

## Let an assistant write the code

Use the assistant that you like: a chat in the browser, or one on your own PC.

1. Open the code and click **Copy for an assistant**. This copies the rules, your code, and what is wrong with it.
2. Paste it into the chat. Write below it **what one sees**, **what moves**, and **what you want to change with a wire**.
3. Copy the answer and paste it over the code. You can paste the whole answer. The app takes the code, and makes the
   inputs and outputs from it.
4. Is there a message? Click **Copy for an assistant** again. The message goes with it. Ask to repair it.

A good wish:

> 300 paper birds that fly in a large circle, seen a little from above, in the evening. Inputs: how many, how high, the
> colour of the sky. An event each time the first bird has flown one round.

Ask for one change at a time. Ask also "explain this line to me": it is a good way to learn. Do not paste names, addresses
or other private things into a chat in the internet.

**Copy for an assistant** gives the assistant a text that we call a *skill*. There is one for *ThreeJS*, one for the two shader
nodes, and one for whole scenes of ready nodes. Is your assistant a small model on your own PC? Then hold Shift when you click
**Copy for an assistant** beside your nodes: it gets a text half as long, with the nodes that most scenes need. An assistant that is connected to the app has them already.

## The Shader node

A shader is a very small program. The graphics card runs it for **each pixel**, all at the same time. It answers one
question: which colour does this pixel have?

It has `uv`, the place of the pixel: 0, 0 is the bottom left corner, and 1, 1 is the top right one. It has `time`, in
seconds. And it sets `fragColour`: red, green, blue, and how much it covers.

**Each line with `uniform` is an input.** The words behind `//` say its first value and its limits.

```glsl
uniform float Rings; // 6, 1 to 20
uniform vec3 Colour; // colour 1 0.6 0.2

void main() {
  vec2 p = middle(uv);              // 0, 0 is the middle now
  float far = length(p);            // how far away the middle is
  float light = 0.5 + 0.5 * sin(far * Rings * TAU - time);
  fragColour = vec4(Colour * light, 1.0);
}
```

**A filter** takes a picture and changes it. Wire a film to *Film*:

```glsl
uniform sampler2D Film;
uniform float Amount; // 0.3, 0 to 1

void main() {
  vec4 here = texture(Film, uv);
  vec3 other = vec3(1.0) - here.rgb;      // light becomes dark, red becomes cyan
  fragColour = vec4(mix(here.rgb, other, Amount), here.a);
}
```

- `middle`, `rotate`, `noise`, `clouds`, `circle`, `star`, `hsv` and more are ready to use. Write their names.
- A shader has no outputs and no events.
- Code from [Shadertoy](https://www.shadertoy.com) with `mainImage` works too, when it has only one part. Look at its licence
  before you use it.
- Many shaders need no code at all: the category [Pictures](INTERACTIVE-NODES.md#pictures) has ready nodes that you wire one
  after the other.

### A list: people, hands, or many points

A line with a number in brackets is an input that takes **a list**. So a shader reads where people walk, or where hands are
on a wall: wire *Points* of the node **People** into it.

```glsl
uniform vec2 People[32];  // Points of People
uniform int PeopleCount;  // how many there are now. The node writes it: it is no input

void main() {
  vec2 at = place(uv);    // this pixel, counted as Points counts
  float light = 0.0;
  for (int i = 0; i < PeopleCount; i++) light += falloff(distance(at, People[i]), 200.0);
  fragColour = vec4(vec3(light), 1.0);
}
```

- A list holds **points** (`vec2`), **numbers** (`float`) or **colours** (`vec3`). Its count has its name and `Count`. If you forget its line, the app adds it, and your code stays as you wrote it.
- One list holds up to 100, all lists of a shader together 200: more do not fit on every graphics card. When more arrive,
  the node takes the first ones and says so.
- Nothing wired, or an empty list: the count is 0. Behind the count a point is very far away, a number and a colour are 0.
- **Points** counts from the middle of the picture, 1000 high, and y goes **down**, as on a *Circle*. `uv` counts in
  another way. So write `place(uv)` and compare with that: the circles are round on every shape of picture. Keep *Units* of
  **People** on *Picture*.
- *Direction*, *Speed*, *Size*, *Duration* and *Ids* of **People** are lists too, in the same order:
  `uniform float Ways[32];`. The order changes when somebody leaves, so take *Ids* for what must stay with one person,
  such as a colour.

Ready to use with them. They do what the nodes *Person*, *Nearest person* and *Person space* of ArtLux Show do:

| Write | What it gives |
| --- | --- |
| `People[i]`, with `i < PeopleCount` | one of them, by its place in the list |
| `PeopleCount` | how many there are |
| `int i = nearest(People, PeopleCount, at);` | which one is nearest to this pixel; -1 when nobody is there |
| `vec2 p = local(at, People[i], Ways[i]);` | this pixel as that one sees it: x ahead the way they walk, y to their left |
| `field(People, PeopleCount, at, 300.0)` | a soft disc around each, added up: brighter where they crowd |
| `falloff(far, 300.0)` | 1 at no distance, 0 at 300 |
| `toward(Ways[i])` | one step the way they walk. Who stands still keeps the last one |

F1 on **Shader** shows two patches: rings around each person, and the nearest one.

## The ShaderMaterial node

*ShaderMaterial* works in the same way, but for the surface of a 3D shape. You say what the surface is made of. The lamps
of the scene do the rest. Set what you want of `colour`, `glow`, `roughness`, `metalness` and `opacity`. Wire it to
*Material* of a shape.

With `push` you also move the surface itself:

```glsl
uniform float Height; // 30, 0 to 100
uniform vec3 Colour; // colour 0.2 0.6 1

float hills(vec3 at) { return noise(vec3(at.xy / 60.0, time * 0.3)); }

// Where each point of the surface goes. You may leave this out.
vec3 push(vec3 at, vec3 normal) { return at + normal * Height * hills(at); }

void main() {
  colour = Colour * (0.3 + 0.7 * hills(at));
  roughness = 0.4;
}
```

### What a shader says, and what to do

| The app says | What to do |
| --- | --- |
| `is not known here` | The word is written wrong, or its line `uniform …` is missing. |
| `A whole number stands where one with a point is needed` | Write `1.0`, not `1`. |
| `There is no ; at the end of this line` | Each line that does something ends with `;`. |
| `This loop never ends` | Give the loop an end: `for (int i = 0; i < 10; i++)`. |
| `One uniform on each line` | Write each input on a line of its own. |
| `got 40: the shader takes the first 32` | More arrive than the list holds. Write a larger number in its brackets, or lower *Most* of **People**. |
| `Too heavy` | The graphics card needs too long. Make the loops shorter, or the picture smaller. |

## Where to go on

- F1 on *ThreeJS*: five patches with your own node, to play with.
- **Learn** in the app: the lessons *Your own three.js code* and *Make your own node* go step by step.
- [All the nodes](INTERACTIVE-NODES.md), with their inputs and outputs.
- The [manual of three.js](https://threejs.org/manual/), for shapes, lights and materials.
