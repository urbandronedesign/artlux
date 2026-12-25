// BAD on purpose: a word is missing on line 4.
export default ({ THREE }) => ({
  layer() {
    const = 3;
    return { group: new THREE.Group() };
  },
});
