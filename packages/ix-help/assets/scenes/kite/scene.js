// KITE: the 3D scene of the help patches. One thing with a clear front, so that one sees where it is and how it is turned.
// It is made around its own point 0, 0 and points to the top of the table. A Transform (SRT) says where it stands.
// Sizes are millimetres of the table: x goes to the right, z goes down the table, y goes up towards you.

export default function make({ THREE }) {
  // Four corners on the ground, and a ridge above them: two halves that catch the light in two ways.
  const nose = [0, 8, -130], left = [-90, 8, 40], right = [90, 8, 40], tail = [0, 8, 90], top = [0, 60, 20];
  const half = (...points) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    g.computeVertexNormals();
    return g;
  };
  const sides = [half(nose, left, top, left, tail, top), half(nose, top, right, top, tail, right)], colours = ['#ff9d4d', '#e8583e'];
  const dot = new THREE.SphereGeometry(9, 20, 12);

  return {
    layer() {
      const group = new THREE.Group(), kite = new THREE.Group(), materials = colours.map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.55, emissive: '#ffd9a0', emissiveIntensity: 0, side: THREE.DoubleSide }));
      sides.forEach((shape, i) => { const m = new THREE.Mesh(shape, materials[i]); m.castShadow = true; m.name = 'kite'; m.userData.touch = true; kite.add(m); });
      // Its tail: three small balls behind it.
      [1, 2, 3].forEach(i => { const m = new THREE.Mesh(dot, new THREE.MeshStandardMaterial({ color: '#f6e7c8', roughness: 0.6 })); m.position.set(0, 12, 92 + i * 30); m.scale.setScalar(1.15 - i * 0.2); m.castShadow = true; kite.add(m); });
      group.add(kite);
      return {
        group,
        update({ inputs }) {
          kite.scale.setScalar(Math.max(0.001, inputs.Size));
          for (const m of materials) m.emissiveIntensity = inputs.Glow * 0.45;
        },
        tap(hit, emit) { emit('Tapped', hit.object.name); },
      };
    },
  };
}
