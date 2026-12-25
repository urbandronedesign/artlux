// BAD on purpose: a second copy of three.js.
import * as THREE from 'three';
export default () => ({ layer: () => ({ group: new THREE.Group() }) });
