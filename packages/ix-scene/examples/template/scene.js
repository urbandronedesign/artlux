// TEMPLATE: the smallest scene that does everything. Copy the folder, change the name in scene.json, and start here.
// Sizes are millimetres of the table: x goes to the right, z goes down the table, y goes up towards you.

export default async function make({ THREE, assets, table }) {
  // ONCE, before the visit: load files, and make what all blocks share.
  // const wood = await assets.texture('wood.jpg');
  const shape = new THREE.BoxGeometry(120, 40, 120);

  return {
    // FOR EACH BLOCK that shows this scene: its own things, in its own group.
    layer({ random }) {
      const group = new THREE.Group();
      const box = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: '#e0a458', roughness: 0.7 }));
      box.position.set(table.width / 2, 20, table.height / 2); // The middle of the table; 20 = half its height, so it stands on the ground.
      box.castShadow = box.receiveShadow = true;
      box.name = 'box';
      box.userData.touch = true; // A finger can touch it.
      group.add(box);

      return {
        group,
        // FOR EACH IMAGE. Compute everything from the time and the inputs; never add to what was there.
        update({ t, since, inputs, pucks }) {
          box.scale.setScalar(Math.max(0.001, inputs.Size));
          box.rotation.y = (t - since) / 1000 * 0.3; // Radians. The time is in milliseconds.
        },
        // WHEN A FINGER TAPS something marked with `touch`. The event must stand in "events" of scene.json.
        tap(hit, emit) { emit('Tapped', hit.object.name); },
      };
    },
  };
}
