// BAD on purpose: it lies elsewhere each time.
export default ({ THREE }) => ({
  layer() {
    const group = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(200, 50, 200), new THREE.MeshStandardMaterial({ color: 'orange' }));
    box.position.set(800, 25, 450); group.add(box);
    box.position.x = Math.random() * 1600;
    return { group, update({ t, inputs }) {  } };
  },
});
