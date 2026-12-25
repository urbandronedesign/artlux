// PUCKS: a layer. A field of reeds that lean away from the pucks, and a ring around each puck that turns with it.
// Try first: change COUNT, or the input "Reach".
//
// Where a reed stands NOW follows only from where the pucks are now. So nothing has to be remembered, and after a reload the
// picture is right at once. If the reeds should come back slowly when a puck is lifted: README.md, "Recipes".

const COUNT = 1400, HEIGHT = 70; // millimetres

export default function make({ THREE, table }) {
  const reed = new THREE.ConeGeometry(4, HEIGHT, 5).translate(0, HEIGHT / 2, 0); // Its foot is at 0: it leans from there.
  const ring = new THREE.TorusGeometry(62, 2.5, 8, 64).rotateX(Math.PI / 2), mark = new THREE.SphereGeometry(7, 16, 12);

  return {
    layer({ random }) {
      const group = new THREE.Group();
      // A thousand things of one shape are one InstancedMesh: drawn at once, each with its own place.
      const reeds = new THREE.InstancedMesh(reed, new THREE.MeshStandardMaterial({ roughness: 0.9 }), COUNT);
      const feet = [], colour = new THREE.Color();
      for (let i = 0; i < COUNT; i++) {
        feet.push({ x: random() * table.width, z: random() * table.height, size: 0.6 + random() * 0.8, turn: random() * 6 });
        reeds.setColorAt(i, colour.setHSL(0.2 + random() * 0.12, 0.45, 0.3 + random() * 0.25));
      }
      reeds.castShadow = reeds.receiveShadow = true;
      group.add(reeds);

      // Two pucks at most: both rings are made now, and hidden while their puck is not there.
      const rings = [1, 2].map(number => {
        const around = new THREE.Group(), light = new THREE.MeshStandardMaterial({ color: '#fff4d6', emissive: '#ffcf70', emissiveIntensity: 0.6 });
        const dot = new THREE.Mesh(mark, light);
        dot.position.z = -62; // Towards the top of the table: where the front of the puck points at angle 0.
        around.add(new THREE.Mesh(ring, light), dot);
        around.name = `ring ${number}`;
        group.add(around);
        return around;
      });

      const place = new THREE.Object3D(), axis = new THREE.Vector3();
      return {
        group,
        update({ t, inputs, pucks }) {
          feet.forEach((foot, i) => {
            let x = Math.sin(t / 1600 + foot.x / 180) * 0.08, z = Math.sin(t / 1900 + foot.z / 150) * 0.08; // A little wind: how far it leans.
            for (const puck of pucks) {
              const dx = foot.x - puck.at.x, dz = foot.z - puck.at.y, far = Math.hypot(dx, dz) || 1; // `at.y` goes down the table: it is z in the scene.
              const push = Math.max(0, 1 - far / inputs.Reach) ** 2 * 1.3;
              x += dx / far * push; z += dz / far * push;
            }
            const lean = Math.hypot(x, z);
            place.position.set(foot.x, 0, foot.z);
            place.quaternion.setFromAxisAngle(axis.set(z, 0, -x).normalize(), Math.min(1.4, lean)); // Turned around the line across the way it leans.
            place.scale.setScalar(foot.size);
            place.updateMatrix();
            reeds.setMatrixAt(i, place.matrix);
          });
          reeds.instanceMatrix.needsUpdate = true; // Without this line nothing moves.

          rings.forEach((around, n) => {
            const puck = pucks.find(p => p.puck === n + 1);
            around.visible = puck !== undefined;
            if (!puck) return;
            around.position.set(puck.at.x, 12, puck.at.y);
            around.rotation.y = -puck.angle * Math.PI / 180; // `angle`: degrees, clockwise. three.js turns the other way, in radians.
          });
        },
      };
    },
  };
}
