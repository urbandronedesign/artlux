// BAD on purpose: a shape is drawn once, taken out, and never given back.
export default ({ THREE }) => ({
  layer() {
    const group = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(200, 50, 200), new THREE.MeshStandardMaterial({ color: 'orange' }));
    box.position.set(800, 25, 450); group.add(box);
    const old = box.clone(); old.geometry = new THREE.SphereGeometry(30); group.add(old); let images = 0;
    return { group, update({ t, inputs }) { if (++images === 2) old.removeFromParent(); } };
  },
});
