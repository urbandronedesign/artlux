// BAD on purpose: it sends an event that scene.json does not know.
export default ({ THREE }) => ({
  layer() {
    const group = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(200, 50, 200), new THREE.MeshStandardMaterial({ color: 'orange' }));
    box.position.set(800, 25, 450); group.add(box);
    box.userData.touch = true;
    return { group, update({ t, inputs }) {  }, tap(hit, emit) { emit('Opened'); } };
  },
});
