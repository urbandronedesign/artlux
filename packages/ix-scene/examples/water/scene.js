// WATER: a background for the table, and the light for everything that stands on it.
// Try first: change the colours in DAY, or the numbers in wave(), and save.
//
// Three rules make a scene safe, and all of them are here:
//   1. everything is made once, in make() or layer(); update() only moves it;
//   2. update() computes the picture from what it is given, never from what it did before;
//   3. 1 unit is 1 mm of the table: x to the right, z down the table, y is the height.

// The colours of the day: [hour, light water, dark water, colour of the sun, strength of the sun].
const DAY = [
  [0, '#1f4a70', '#0a1f3d', '#8fb4ff', 0.9],
  [6, '#e39a86', '#3b5f86', '#ffb27a', 1.6],
  [10, '#5fc3c6', '#1c7f9c', '#fff0d6', 3.0],
  [15, '#5fc3c6', '#1c7f9c', '#fff0d6', 3.0],
  [19, '#f0a070', '#4a5a8c', '#ff9a5c', 1.8],
  [24, '#1f4a70', '#0a1f3d', '#8fb4ff', 0.9],
];

export default function make({ THREE, table }) {
  return {
    layer() {
      const group = new THREE.Group();

      // The sun. It throws the shadows of all layers, so its square must hold the whole table.
      const sun = new THREE.DirectionalLight('white', 3), sky = new THREE.HemisphereLight('#dbe9ff', '#40607a', 1.4);
      const half = Math.hypot(table.width, table.height) / 2;
      sun.target.position.set(table.width / 2, 0, table.height / 2);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.bias = -0.0005;
      Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: half * 4 });

      // The water: one flat sheet. A normal material of three.js, so it receives light and shadows by itself…
      const material = new THREE.MeshStandardMaterial({ roughness: 0.5 });
      // …and a little code of ours that paints the waves on it. These values go from update() to that code.
      const uniforms = { uLight: { value: new THREE.Color() }, uDark: { value: new THREE.Color() }, uTurn: { value: new THREE.Vector4() }, uWaves: { value: 0.5 } };
      material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vPlace;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = (modelMatrix * vec4(position, 1.0)).xz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
            varying vec2 vPlace;
            uniform vec3 uLight, uDark; uniform vec4 uTurn; uniform float uWaves;
            // Four long waves that cross. 0 to 1.
            float wave(vec2 p) {
              p += 14.0 * sin(p.yx * 0.021 + uTurn.xy);
              return 0.5 + 0.125 * (sin(p.x * 0.031 + uTurn.x) + sin(dot(p, vec2(0.018, 0.027)) - uTurn.y) + sin(dot(p, vec2(-0.024, 0.033)) + uTurn.z) + sin(p.y * 0.052 - uTurn.w));
            }`)
          .replace('#include <color_fragment>', `#include <color_fragment>
            float w = wave(vPlace);
            // Flat bands, like cut paper, with an edge as thin as a pixel.
            float bands = w * 6.0, edge = fwidth(bands);
            float band = (floor(bands) + smoothstep(1.0 - edge, 1.0, fract(bands))) / 6.0;
            diffuseColor.rgb = mix(uDark, uLight, clamp(0.5 + (band - 0.5) * (0.5 + uWaves * 1.6), 0.0, 1.0));
            // A thin line of light on the top of the waves.
            float top = abs(w - 0.72);
            diffuseColor.rgb += uLight * uWaves * 0.5 * (1.0 - smoothstep(0.004, 0.004 + fwidth(w) * 1.5, top));`);
      };
      const water = new THREE.Mesh(new THREE.PlaneGeometry(table.width * 1.2, table.height * 1.2).rotateX(-Math.PI / 2), material);
      water.position.set(table.width / 2, 0, table.height / 2);
      water.receiveShadow = true;
      group.add(sun, sun.target, sky, water);

      const a = new THREE.Color(), b = new THREE.Color();
      return {
        group,
        update({ t, inputs }) {
          const hour = inputs.Hour;

          // Between which two lines of DAY are we, and how far?
          let i = 0;
          while (i < DAY.length - 2 && hour > DAY[i + 1][0]) i++;
          const from = DAY[i], to = DAY[i + 1], k = (hour - from[0]) / (to[0] - from[0]);
          uniforms.uLight.value.copy(a.set(from[1]).lerp(b.set(to[1]), k));
          uniforms.uDark.value.copy(a.set(from[2]).lerp(b.set(to[2]), k));
          sun.color.copy(a.set(from[3]).lerp(b.set(to[3]), k));
          sun.intensity = from[4] + (to[4] - from[4]) * k;
          uniforms.uWaves.value = inputs.Waves;

          // The sun goes from left to right during the day. It never goes flat: shadows would become endless.
          const turn = (hour - 12) / 12 * 1.1;
          sun.position.set(table.width / 2 + Math.sin(turn) * half, half * 1.3, table.height / 2 - half * 0.5);

          // The graphics card counts in small numbers: after a day, `t` would make the waves jerk. So we turn four hands
          // of a clock here, where numbers are precise, and send only where they stand.
          const s = t / 1000, full = Math.PI * 2;
          uniforms.uTurn.value.set(s * 0.37 % full, s * 0.29 % full, s * 0.23 % full, s * 0.41 % full);
        },
      };
    },
  };
}
