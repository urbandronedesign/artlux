// BAD on purpose: 6 ms of work for each image.
export default ({ THREE }) => ({
  layer() {
    const group = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(200, 50, 200), new THREE.MeshStandardMaterial({ color: 'orange' }));
    box.position.set(800, 25, 450); group.add(box);
    
    return { group, update({ t, inputs }) { const until = performance.now() + 6; while (performance.now() < until); } };
  },
});
