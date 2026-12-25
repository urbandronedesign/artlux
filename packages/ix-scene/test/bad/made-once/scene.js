export default ({ THREE }) => {
  const group = new THREE.Group(); group.add(new THREE.Mesh(new THREE.BoxGeometry(200, 20, 200), new THREE.MeshStandardMaterial({ color: '#c84' })));
  return { layer() { return { group }; } };
};
