import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { nodes, isWebGPURenderer } from './renderer3d';
import { ENV_MAP_DEFAULTS, type Scene3DEnvironmentMap } from '../../../../shared/protocol';
import { loadPanorama } from '../../services/envAtlas';

// THE "RENDERED" DISPLAY MODE — a look for LIGHTING SIMULATION, not for judging content (owner,
// 2026-11-24: "a good rendering for lighting simulations; it will not be used for the final show").
//
// Shaded stays exactly what it is: no tone mapping, unlit LEDs and screens at the colour they are sent,
// so an operator can judge whether the picture matches the wall (Simulator3D's `flat`). Rendered trades
// that honesty for atmosphere, Blender-EEVEE style, on three's WebGPU renderer:
//   - a filmic tone curve (AgX), so bright LEDs and beams roll off instead of clipping;
//   - BLOOM — LEDs and beams glow;
//   - GTAO ambient occlusion — corners, trusses and the floor under things darken;
//   - THE RIG LIGHTS THE ROOM: the moving heads' spotlights on even at a scene Light gain of 0, and
//     RENDERED_LIGHT_GAIN brighter; the flat fill (Lighting.tsx) drops to a trace;
//   - an environment light (RoomEnvironment through PMREM) so the venue's PBR materials have
//     something to reflect — or (P3, scene3D.environmentMap) an HDRI panorama, through the same PMREM;
//   - SHADOWS from the moving-head spotlights (MoverLights), cast by the venue and the fixture bodies;
//   - A STAGE FLOOR: a dark, slightly glossy plane just under the grid. The grid is lines, and a rig
//     with no venue model (the lighting examples) had nothing to catch a beam — no pool of light, no
//     shadow, which is most of what a lighting simulation is for;
//   - (P4) the HDRI SEEN — a backdrop, Sky or Grounded (Unreal's HDRI Backdrop): the engine's bd_dir, in TSL.
//
// SPIKE (plans/3d-workbench.md → Rendered mode): one view only — the four-view renderer draws its own
// passes — and WebGPU only (the WebGL fallback keeps Shaded's look). Everything it changes on the
// renderer, the scene and the lights it puts back on the way out, so leaving the mode is exactly Shaded.
// Its parameters are what E4's native engine would implement; the three.js wiring is what E4 deletes.

/** How much brighter the moving heads' spotlights are in Rendered than in Shaded. Shaded's are a
 *  hint on the venue under flat fill light; here they are the only real light in a dark room. */
export const RENDERED_LIGHT_GAIN = 6;

type Saved = {
  toneMapping: THREE.ToneMapping; exposure: number;
  shadows: boolean; shadowType: THREE.ShadowMapType;
  env: THREE.Texture | null; envIntensity: number; envRotation: THREE.Euler;
  casts: Map<THREE.Object3D, [boolean, boolean]>;
};

/** `glow`: scene3D.glowStrength — a multiplier on the bloom's strength (0.8 × it), set live on the node's uniform. */
/** `env` (P3): scene3D.environmentMap — an HDRI lights the scene in the studio room's place (intensity, rotation). */
/** `noFloor` (G1-3c): a Gaussian-splat scan is in the scene — it brings its own ground, which a stage floor at 0 would bury
 *  (a levelled scan's floor sits ON it; the owner's truck was sunk to its windscreen). The engine leaves it out too. */
export const RenderedMode: React.FC<{ quality: 'high' | 'low'; glow?: number; env?: Scene3DEnvironmentMap; noFloor?: boolean }> = ({ quality, glow = 1, env, noFloor = false }) => {
  const glowRef = useRef<{ strength: { value: number } } | null>(null);
  const glowValue = useRef(glow);
  glowValue.current = glow;
  useEffect(() => { if (glowRef.current) glowRef.current.strength.value = 0.8 * glow; }, [glow]);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const pipeRef = useRef<{ render(): void; dispose?(): void } | null>(null);
  const saved = useRef<Saved | null>(null);
  // P4: the HDRI's prefiltered texture (the one scene.environment holds) — what the backdrop reads.
  const [envTex, setEnvTex] = useState<THREE.Texture | null>(null);

  // ── Renderer, environment, shadows: on while mounted, restored on unmount ─────────────────────
  useEffect(() => {
    if (!isWebGPURenderer(gl) || !nodes()) return;
    const r = gl as unknown as THREE.WebGLRenderer;   // the fields used here exist on both renderers
    const s: Saved = {
      toneMapping: r.toneMapping, exposure: r.toneMappingExposure,
      shadows: r.shadowMap.enabled, shadowType: r.shadowMap.type,
      env: scene.environment, envIntensity: scene.environmentIntensity, envRotation: scene.environmentRotation.clone(),
      casts: new Map(),
    };
    saved.current = s;
    r.toneMapping = THREE.AgXToneMapping;
    r.toneMappingExposure = 1.1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;

    return () => {
      r.toneMapping = s.toneMapping; r.toneMappingExposure = s.exposure;
      r.shadowMap.enabled = s.shadows; r.shadowMap.type = s.shadowType;
      scene.environment = s.env; scene.environmentIntensity = s.envIntensity; scene.environmentRotation.copy(s.envRotation);
      for (const [o, [c, rcv]] of s.casts) { o.castShadow = c; o.receiveShadow = rcv; }
      scene.traverse((o) => { const l = o as THREE.SpotLight; if (l.isSpotLight) l.castShadow = false; });
      saved.current = null;
    };
  }, [gl, scene]);

  // ── The environment: the studio room, or (P3) the project's HDRI — prefiltered by three's PMREM, the same panorama
  // (loadPanorama) the engine window's atlas is made from. A panorama that does not load keeps the studio room.
  const envPath = env?.path ?? '';
  useEffect(() => {
    if (!isWebGPURenderer(gl) || !nodes()) return;
    let disposed = false;
    let tex: THREE.Texture | null = null;
    void (async () => {
      const pano = envPath ? await loadPanorama(envPath) : null;
      const { RoomEnvironment } = pano ? { RoomEnvironment: null } : await import('three/examples/jsm/environments/RoomEnvironment.js');
      if (disposed) { pano?.dispose(); return; }
      // Named first, never `new (nodes()!.…)(…)`: Babel (the dev server) drops those parentheses because of the `!`, and
      // `new nodes()` then CALLS the class. Under `npm run dev` the Rendered look had no environment light at all.
      const { PMREMGenerator } = nodes()!.webgpu;
      const pm = new PMREMGenerator(gl as never);
      tex = pano ? pm.fromEquirectangular(pano as never).texture : pm.fromScene(new RoomEnvironment!(), 0.04).texture;
      pm.dispose();
      pano?.dispose();
      if (disposed) { tex.dispose(); return; }
      scene.environment = tex;
      if (pano) setEnvTex(tex);
    })();
    return () => {
      disposed = true;
      setEnvTex(null);
      if (tex && scene.environment === tex) scene.environment = saved.current?.env ?? null;
      tex?.dispose();
    };
  }, [gl, scene, envPath]);
  // The studio room at a trace (enough for PBR materials to read, not enough to light the floor — 0.35 turned it flat
  // grey at a grazing angle); an HDRI at its own intensity (1 = as photographed), turned about the vertical.
  const envIntensity = envPath ? (env?.intensity ?? 1) : 0.08;
  const envTurn = envPath ? ((env?.rotation ?? 0) * Math.PI) / 180 : 0;
  useEffect(() => {
    if (!isWebGPURenderer(gl) || !nodes()) return;
    scene.environmentIntensity = envIntensity;
    scene.environmentRotation.set(0, envTurn, 0);
  }, [gl, scene, envIntensity, envTurn]);

  // ── The post chain: scene (colour + normals) → AO → bloom. Rebuilt when the camera changes ──────
  useEffect(() => {
    if (!isWebGPURenderer(gl) || !nodes()) return;
    let cancelled = false;
    void (async () => {
      const [{ bloom }, { ao }, { smaa }] = await Promise.all([
        import('three/examples/jsm/tsl/display/BloomNode.js'),
        import('three/examples/jsm/tsl/display/GTAONode.js'),
        import('three/examples/jsm/tsl/display/SMAANode.js'),
      ]);
      if (cancelled) return;
      const { RenderPipeline } = nodes()!.webgpu;
      const { pass, vec3, vec4, renderOutput } = nodes()!.tsl;
      const pipe = new RenderPipeline(gl as never);
      // NO MSAA on the scene pass: depth-reconstructed AO cannot read a multisampled depth texture
      // (measured: the GTAO shader failed to compile — textureDimensions on texture_depth_multisampled_2d).
      // Anti-aliasing is SMAA at the end instead, after the tone curve, which is where it belongs.
      const scenePass = pass(scene, camera, { samples: 0 });
      const color = scenePass.getTextureNode('output');
      let lit = color as unknown as ReturnType<typeof vec4>;
      if (quality === 'high') {
        // NORMALS FROM DEPTH, not a normal MRT: the grid's lines (and the beam diagrams) are transparent
        // and write no depth, but they DID write their garbage normals into an MRT target, and the AO
        // read them as creases — measured as black speckles along every grid line. Depth-only is also
        // one render target less.
        const aoPass = ao(scenePass.getTextureNode('depth'), null, camera);
        aoPass.resolutionScale = 0.5;   // half-res AO: most of the look for a quarter of the cost
        lit = color.mul(vec4(vec3(aoPass.getTextureNode().r), 1)) as never;
      }
      // Bloom on the HDR colour: strength, radius, threshold. LEDs and beams sit near or above 1.
      const glow = bloom(lit as never, 0.8 * glowValue.current, 0.4, 0.6);
      glowRef.current = glow as never;
      pipe.outputColorTransform = false;   // the tone curve + sRGB happen in renderOutput, BEFORE the AA
      pipe.outputNode = smaa(renderOutput(lit.add(glow) as never)) as never;
      pipeRef.current = pipe as never;
    })();
    return () => { cancelled = true; pipeRef.current?.dispose?.(); pipeRef.current = null; };
  }, [gl, scene, camera, quality]);

  // ── Shadows: the moving heads' spotlights cast, the venue and fixture bodies cast and receive ───
  // Re-applied every half second, cheaply: models load late and the spot count changes with the rig.
  const tick = useRef(0);
  useFrame((_, dt) => {
    tick.current -= dt;
    if (tick.current > 0 || !saved.current) return;
    tick.current = 0.5;
    const casts = saved.current.casts;
    scene.traverse((o) => {
      const l = o as THREE.SpotLight;
      if (l.isSpotLight) {
        if (!l.castShadow) {
          l.castShadow = true;
          l.shadow.mapSize.set(quality === 'high' ? 1024 : 512, quality === 'high' ? 1024 : 512);
          l.shadow.bias = -0.0005;
          l.shadow.normalBias = 0.02;
        }
        return;
      }
      const m = o as THREE.Mesh;
      if (!m.isMesh || casts.has(m) || m.userData.renderedFloor) return;
      // Lit geometry only: unlit (Basic) materials — LEDs, screens' content, beams — neither need nor
      // take shadows, and beams casting would black out the very cones they draw.
      const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material & { isMeshBasicMaterial?: boolean; transparent: boolean };
      if (!mat || mat.isMeshBasicMaterial || mat.transparent) return;
      casts.set(m, [m.castShadow, m.receiveShadow]);
      m.castShadow = true;
      m.receiveShadow = true;
    });
  });

  // ── P4 — THE BACKDROP (owner: "like the HDRI Backdrop plugin in Unreal Engine"): the panorama SEEN — Sky (at infinity
  // behind everything) or Grounded (a dome of radius Size about C = (0, camera height, 0), cut flat by the floor, the
  // panorama projected from C). view3d.rs's bd_dir, line for line, so the engine window and this view show one backdrop:
  // the background is a node (the view ray from the camera), the ground replaces the stage floor's material. The
  // ground CATCHES LIGHT AND SHADOWS: its colour is the albedo the photograph implies (what it shows ÷ the environment's
  // light on a floor) for the heads and the fill, its emission the photograph itself in the environment's place (that
  // material reads no scene.environment), so unlit and unshadowed it is exactly the panorama; the AO darkens it under
  // things, a head's pool adds to it and a body's shadow takes that pool away. The rotation is three's own: pmremTexture
  // turns its direction by scene.environmentRotation (materialEnvRotation) — no turn here.
  const backdrop = envTex ? (env?.backdrop ?? ENV_MAP_DEFAULTS.backdrop) : 'off';
  const u = useMemo(() => {
    const T = nodes()?.tsl;
    if (!T) return null;
    return { mode: T.uniform(0), blur: T.uniform(0), h: T.uniform(1.7), r: T.uniform(100), k: T.uniform(1), cx: T.uniform(0), cz: T.uniform(0), ld: T.uniform(0.5) };
  }, []);
  useEffect(() => {
    if (!u) return;
    u.mode.value = backdrop === 'grounded' ? 2 : backdrop === 'sky' ? 1 : 0;
    u.blur.value = Math.max(0, Math.min(1, env?.blur ?? ENV_MAP_DEFAULTS.blur));
    u.r.value = Math.max(5, Math.min(2000, env?.groundSize ?? ENV_MAP_DEFAULTS.groundSize));
    u.h.value = Math.max(0.05, Math.min(u.r.value * 0.9, env?.groundHeight ?? ENV_MAP_DEFAULTS.groundHeight));
    u.k.value = envIntensity;
    u.cx.value = Math.max(-u.r.value, Math.min(u.r.value, env?.groundX ?? ENV_MAP_DEFAULTS.groundX));
    u.cz.value = Math.max(-u.r.value, Math.min(u.r.value, env?.groundZ ?? ENV_MAP_DEFAULTS.groundZ));
    u.ld.value = Math.max(0.01, Math.min(1, env?.lightingDistance ?? ENV_MAP_DEFAULTS.lightingDistance));
  }, [u, backdrop, env?.blur, env?.groundSize, env?.groundHeight, env?.groundX, env?.groundZ, env?.lightingDistance, envIntensity]);
  // The nodes, made once per panorama: the background's and the ground's material.
  const bd = useMemo(() => {
    const N = nodes();
    if (!N || !u || !envTex) return null;
    // TSL's typings do not follow a node through Fn / toVar; the shapes are checked by the WGSL three writes.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const T = N.tsl as any;
    const { Fn, If, vec2, vec3, dot, sqrt, max, min, normalize, select, smoothstep, length, pmremTexture, cameraPosition, positionWorld, normalWorldGeometry } = T;
    const dir = Fn(([o, d]: unknown[]) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const [O, D] = [o, d] as any[];
      const c = vec3(u.cx, u.h, u.cz);
      const oc = O.sub(c);
      const b = dot(oc, D);
      const disc = b.mul(b).sub(dot(oc, oc).sub(u.r.mul(u.r)));
      const p = O.add(D.mul(b.negate().add(sqrt(max(disc, 0))))).toVar();
      // Below the floor: the ray met the dome's flat bottom first.
      If(p.y.lessThan(0).and(D.y.lessThan(0)).and(O.y.greaterThanEqual(0)), () => { p.assign(O.add(D.mul(O.y.negate().div(D.y)))); });
      return select(u.mode.lessThan(1.5).or(disc.lessThan(0)), D, normalize(p.sub(c)));
    });
    const radiance = (o: unknown, d: unknown) => pmremTexture(envTex, dir(o, d), max(u.blur, 0.001)).rgb.mul(u.k);
    const background = radiance(cameraPosition, normalWorldGeometry);
    const photo = radiance(cameraPosition, normalize(positionWorld.sub(cameraPosition)));
    const floorLight = pmremTexture(envTex, vec3(0, 1, 0), 1).rgb.mul(u.k);
    const ground = new N.webgpu.MeshStandardNodeMaterial({ roughness: 0.8, metalness: 0 });
    // Unreal's Lighting Distance Factor: the ground catches the rig's light within ld × the radius of the centre (the
    // engine's ground_fade — its albedo faded over the last 15 %), the bare photograph beyond.
    const reach = u.ld.mul(u.r);
    const fade = smoothstep(reach.mul(0.85), reach, length(positionWorld.xz.sub(vec2(u.cx, u.cz)))).oneMinus();
    ground.colorNode = min(photo.div(max(floorLight, vec3(1e-4))), vec3(1)).mul(fade);
    ground.emissiveNode = photo;
    // Its room light is the photograph (emissiveNode): the scene's environment would light it a second time.
    (ground as unknown as { setupEnvironment(): null }).setupEnvironment = () => null;
    return { background, ground };
  }, [u, envTex]);
  useEffect(() => () => { bd?.ground.dispose(); }, [bd]);
  useEffect(() => {
    if (!bd || backdrop === 'off') return;
    const s = scene as THREE.Scene & { backgroundNode: unknown };
    const was = s.backgroundNode;
    s.backgroundNode = bd.background;
    return () => { s.backgroundNode = was ?? null; };
  }, [scene, bd, backdrop]);

  const floor = React.useMemo(() => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshStandardMaterial({ color: '#1c1c1c', roughness: 0.8, metalness: 0 }),   // a matte stage floor
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = -0.003;          // under the grid (1 mm) and the beam boundary (0)
    m.receiveShadow = true;
    m.raycast = () => {};           // never a pick, never a snap — it is atmosphere
    m.userData.renderedFloor = true;
    return m;
  }, []);
  useEffect(() => () => { floor.geometry.dispose(); (floor.material as THREE.Material).dispose(); }, [floor]);
  // P4: Grounded — the photographed ground in the stage floor's place.
  useEffect(() => {
    if (!bd || backdrop !== 'grounded') return;
    const was = floor.material;
    floor.material = bd.ground as unknown as THREE.MeshStandardMaterial;
    return () => { floor.material = was; };
  }, [floor, bd, backdrop]);

  // Draw through the chain instead of r3f's plain render (priority 1 hands r3f's render to us).
  useFrame(() => {
    const p = pipeRef.current;
    if (p) p.render(); else gl.render(scene, camera);
  }, 1);

  return noFloor ? null : <primitive object={floor} />;
};
