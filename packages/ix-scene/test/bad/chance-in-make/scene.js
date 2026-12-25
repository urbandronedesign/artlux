export default ({ THREE }) => {
  const x = 200 + 1200 * Math.random();
  return { layer() { const group = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(200, 20, 200), new THREE.MeshStandardMaterial({ color: '#c84' })); box.position.set(x, 10, 400); group.add(box); return { group }; } };
};
