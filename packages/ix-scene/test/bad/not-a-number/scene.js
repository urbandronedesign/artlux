// BAD on purpose: at one end of the input it divides nothing by nothing.
export default ({ THREE }) => ({
  layer() {
    const group = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(200, 50, 200), new THREE.MeshStandardMaterial({ color: 'orange' }));
    box.position.set(800, 25, 450); group.add(box);
    
    return { group, update({ t, inputs }) { box.position.x = 800 + inputs.Size / inputs.Size; } };
  },
});
