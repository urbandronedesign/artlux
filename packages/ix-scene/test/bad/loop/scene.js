// A mistake on purpose: test/host.cjs wants scene-check to find it.
export default ({ THREE, assets, table }) => { return { layer() {
  const group = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(200, 20, 200), new THREE.MeshStandardMaterial({ color: '#c84' })); box.position.set(800, 10, 400); group.add(box); 
  return { group, update({ t, inputs, pucks }) {
    while (inputs.Wind >= 0) { box.position.y = 10; }
  } };
} }; };
