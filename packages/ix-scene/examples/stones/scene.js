// STONES: a layer. Nine stones that a finger can tap; each tap sends its number out of the node, on the pin "Tapped".
// Try first: change COUNT or the colours, and save.
//
// What a tap DOES is not decided here. It goes out as an event, the logic writes a channel, and the channel comes back in as
// an input, here "Glow". That is why this scene can be thrown away and made again in the middle of a visit.

const COUNT = 9, COLOURS = ['#d9c7ae', '#b98f73', '#8c9aa3', '#e4ddd2', '#6f7d86'];

export default function make({ THREE, table }) {
  // Made once for all layers of this file. Three shapes are enough: turned and stretched, nobody sees it.
  const shapes = [1, 2, 3].map(n => {
    const shape = new THREE.IcosahedronGeometry(1, 4), at = shape.attributes.position, p = new THREE.Vector3();
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i);
      // Soft bumps. They depend on the place only, so two points at the same place stay together.
      const bump = 1 + 0.09 * Math.sin(p.x * 3 + n) + 0.09 * Math.sin(p.y * 4 + n * 2) + 0.07 * Math.sin(p.z * 5 + n * 3);
      at.setXYZ(i, p.x * bump, p.y * bump, p.z * bump);
    }
    shape.computeVertexNormals();
    return shape;
  });

  return {
    // `random` gives the same numbers for the same visit: after a reload every stone lies where it was. Math.random() would not.
    layer({ random }) {
      const group = new THREE.Group(), stones = [];
      for (let i = 0; i < COUNT; i++) {
        const size = 32 + random() * 22;
        const stone = new THREE.Mesh(shapes[i % 3], new THREE.MeshStandardMaterial({ color: COLOURS[i % COLOURS.length], roughness: 0.85, emissive: '#ff9a3c', emissiveIntensity: 0 }));
        stone.scale.set(size, size * 0.6, size * (0.75 + random() * 0.25));
        stone.rotation.y = random() * 6;
        // Three columns and three rows, each stone a little beside its place: never two on each other.
        stone.position.set(table.width * (0.2 + 0.3 * (i % 3) + random() * 0.08), size * 0.35, table.height * (0.2 + 0.28 * Math.floor(i / 3) + random() * 0.06));
        stone.castShadow = stone.receiveShadow = true;
        stone.name = `stone ${i + 1}`;
        stone.userData.touch = true; // Without this line a finger goes through it.
        stones.push(stone);
        group.add(stone);
      }
      return {
        group,
        update({ t, inputs }) {
          stones.forEach((stone, i) => { stone.material.emissiveIntensity = inputs.Glow * (0.45 + 0.15 * Math.sin(t / 700 + i)); });
        },
        tap(hit, emit) { emit('Tapped', hit.object.name); },
      };
      // No dispose(): what hangs in the group is given back by the app.
    },
  };
}
