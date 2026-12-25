// BAD on purpose: the graphics card refuses this shader.
export default ({ THREE }) => ({
  layer() {
    const group = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(200, 50, 200), new THREE.MeshStandardMaterial({ color: 'orange' }));
    box.position.set(800, 25, 450); group.add(box);
    box.material = new THREE.ShaderMaterial({ fragmentShader: 'void main() { gl_FragColor = vec4(nothing); }' });
    return { group, update({ t, inputs }) {  } };
  },
});
