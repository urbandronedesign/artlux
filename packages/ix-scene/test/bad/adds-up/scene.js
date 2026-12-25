// BAD on purpose: the turn depends on how many images there were.
export default ({ THREE }) => ({
  layer() {
    const group = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(200, 50, 200), new THREE.MeshStandardMaterial({ color: 'orange' }));
    box.position.set(800, 25, 450); group.add(box);
    
    return { group, update({ t, inputs }) { box.rotation.y += 0.01; } };
  },
});
