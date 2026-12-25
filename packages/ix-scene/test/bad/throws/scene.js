// BAD on purpose: it fails at one end of the input.
export default ({ THREE }) => ({
  layer() {
    const group = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(200, 50, 200), new THREE.MeshStandardMaterial({ color: 'orange' }));
    box.position.set(800, 25, 450); group.add(box);
    
    return { group, update({ t, inputs }) { if (inputs.Size === 2) box.missing.position.x = 1; } };
  },
});
