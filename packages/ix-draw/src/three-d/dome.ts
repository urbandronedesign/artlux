// Two skies behind the scene, one going over into the other. Each is read as it lies in its file: no cube is made of it, which would be the largest thing on the card.
import * as THREE from 'three';

export function dome(): THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial> {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({
    name: 'two skies', side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false, uniforms: { a: { value: null }, b: { value: null }, share: { value: 0 }, power: { value: 1 }, turn: { value: new THREE.Vector2() }, wide: { value: 1 }, soft: { value: 0 } },
    vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
    // The seam behind the panorama would be a line, if the card chose how fine to read.
    fragmentShader: `varying vec3 vWay; uniform sampler2D a, b; uniform float share, power, wide, soft; uniform vec2 turn;
#include <common>
void main() {
  vec3 w = normalize(vWay); vec2 at = vec2(atan(w.z, w.x) * RECIPROCAL_PI2 + 0.5, asin(clamp(w.y, -1.0, 1.0)) * RECIPROCAL_PI + 0.5); float lod = log2(max(max(length(fwidth(w)), soft * soft * 1.2) * wide * RECIPROCAL_PI2, 1.0));
  vec3 c = textureLod(a, vec2(fract(at.x - turn.x), at.y), lod).rgb; if (share > 0.0) c = mix(c, textureLod(b, vec2(fract(at.x - turn.y), at.y), lod).rgb, share);
  gl_FragColor = vec4(c * power, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }));
  m.frustumCulled = false; m.renderOrder = -1e9; m.visible = false; m.matrixAutoUpdate = false;
  // It goes along with the eye: nothing in it comes nearer.
  m.onBeforeRender = (_r, _s, camera) => { m.matrixWorld.copyPosition(camera.matrixWorld); };
  m.matrixWorldAutoUpdate = false; return m;
}
/** A twin of the box on which three.js draws one sky behind a scene (WebGLBackground there). That one asks for its shader in the middle of a picture; this one is never drawn, and asks for the same before. */
export function backdrop(): THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial> {
  const l = THREE.ShaderLib.backgroundCube!, g = new THREE.BoxGeometry(1, 1, 1), m = new THREE.ShaderMaterial({ name: 'BackgroundCubeMaterial', uniforms: THREE.UniformsUtils.clone(l.uniforms), vertexShader: l.vertexShader, fragmentShader: l.fragmentShader, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false });
  g.deleteAttribute('normal'); g.deleteAttribute('uv'); Object.defineProperty(m, 'envMap', { get() { return (this as THREE.ShaderMaterial).uniforms.envMap!.value as unknown; } }); return new THREE.Mesh(g, m);
}
