// BAD on purpose: a scene never reaches the network.
export default ({ THREE }) => ({
  layer() {
    const group = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(200, 50, 200), new THREE.MeshStandardMaterial({ color: 'orange' }));
    box.position.set(800, 25, 450); group.add(box);
    fetch('http://192.0.2.1/data.json').catch(() => {});
    return { group, update({ t, inputs }) {  } };
  },
});
