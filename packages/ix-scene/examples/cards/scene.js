// CARDS: a layer. Pictures and a film on floating cards, each with its name. A finger chooses one: "Chosen" goes out with its name.
// Try first: put a picture of yours in this folder, and write its file and its name in CARDS.
//
// Two inputs come back from the logic: "Front", the name of the card in front, and "Lift", from 0 (lies) to 1 (is in front).
// Send Lift through a Damper and the card rises softly. The movement is not made here: so it is right again after a reload.

const CARDS = [
  { file: 'forest.svg', name: 'Forêt' },
  { file: 'evening.mp4', name: 'Soirée d’été' },
  { file: 'summer.svg', name: 'Là-haut, le soleil' },
];
const WIDTH = 300, HEIGHT = 188, EDGE = 12, NAME = 56; // millimetres

export default async function make({ THREE, assets, table }) {
  // Everything is loaded here, once, before a visitor needs it.
  const contents = await Promise.all(CARDS.map(card => /\.(mp4|webm)$/.test(card.file) ? assets.film(card.file) : assets.texture(card.file)));
  const names = CARDS.map(card => write(card.name));

  const paper = new THREE.BoxGeometry(WIDTH + EDGE * 2, 4, HEIGHT + EDGE + NAME);
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); // It lies on the table; its size is given by `scale`.

  /** A text as a picture: drawn four times too large, so that it stays sharp when the card comes near. */
  function write(text) {
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
    canvas.width = WIDTH * 4; canvas.height = NAME * 4;
    pen.font = '600 104px "Segoe UI", "Helvetica Neue", sans-serif';
    pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = '#2b2f36';
    pen.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width); // The last number: a long name becomes narrower, it is never cut.
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
    return texture;
  }

  return {
    layer() {
      const group = new THREE.Group(), films = [];
      const cards = CARDS.map(({ name }, i) => {
        const card = new THREE.Group(), content = contents[i];
        const back = new THREE.Mesh(paper, new THREE.MeshStandardMaterial({ color: '#fbf8f2', roughness: 0.9 }));
        back.castShadow = back.receiveShadow = true;
        back.position.z = (NAME - EDGE) / 2;

        // A film gives every layer a screen of its own, because each one can be at another moment.
        let texture = content;
        if (content.screen) { const screen = content.screen(); films.push(screen); texture = screen.texture; }
        // MeshBasicMaterial: the picture keeps its own colours, whatever the light of the table.
        const picture = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: texture }));
        picture.scale.set(WIDTH, 1, HEIGHT); picture.position.y = 2.5;
        const label = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map: names[i], transparent: true }));
        label.scale.set(WIDTH, 1, NAME); label.position.set(0, 2.5, HEIGHT / 2 + NAME / 2);

        card.add(back, picture, label);
        card.name = name;
        card.userData.touch = true; // For the card and all that is on it.
        group.add(card);
        return card;
      });
      return {
        group,
        update({ t, since, inputs }) {
          const seconds = (t - since) / 1000;
          // Which moment of the film? The rest of the division makes it start again at its end.
          for (const film of films) film.at(seconds % film.duration);
          cards.forEach((card, i) => {
            const lift = card.name === inputs.Front ? inputs.Lift : 0;
            const x = table.width * (i + 0.5) / CARDS.length, z = table.height * (0.47 + 0.05 * Math.sin(i * 2));
            // From its own place to the middle of the table, higher and larger. It floats a little all the time.
            card.position.set(x + (table.width / 2 - x) * lift, 40 + 8 * Math.sin(seconds * 0.9 + i * 2) + 160 * lift, z + (table.height * 0.45 - z) * lift);
            card.rotation.y = (i - 1) * 0.06 * (1 - lift) + 0.02 * Math.sin(seconds * 0.6 + i);
            card.scale.setScalar(1 + 0.8 * lift);
          });
        },
        tap(hit, emit) { emit('Chosen', hit.object.name); },
      };
    },
  };
}
