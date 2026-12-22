# Keyed cutout — a green-screen person standing IN the 3D scene

Status: **DECIDED** (owner, 2026-12-22): build **KC1–KC5**; the card **faces the camera**; light **as shot**; develop
and demo with the **Mixkit clips**. Shaded (Q4) not answered → the cutout shows in the editor's Shaded look too (the
operator's working view). KC6 (projector / LED) and KC7 (tracking) later. Branch: feat/e0-engine (native engine).

Progress: KC1–KC3 7d4b578b. KC4 + KC5 built (2026-12-22): the card on its feet, picture aspect, crop, facing each view's
camera (view3d.rs card_matrix, PlaneObject); Stand here (pointPick). Ray-traced: its live matte in the alpha-mask atlas's
last CARD_MASKS layers (CARD_MASK_WGSL), its record a PICTURE with ext.z = the matte, ext.w = the crop (rt_alpha_ok,
card_uv) — the person's shadow, AO and reflections; its light lights nothing. Measured: test:engine-card-shadow (floor
under transparent squares 226.4 = no card, solid 116.0 = opaque card) and test:engine-card-reflect (solid squares'
reflection green 62.9 = opaque 63.0, transparent 0.0 = no card). Deviation: the engine's edge is a 0.5 cutoff smoothed by
the upscaler (no blended edge pass yet).

The ask (owner, 2026-12-22): put a green-screen video in the truck scene, key it, and place it **between the screen and
the truck** — a person standing in the world, behind the truck and in front of the screen. Today ArtLux cannot: the Key
(VP-K, `keyer.rs`) outputs an opaque composite, and a 3D screen (`PlaneObject` / `view3d.rs` `ModelKind::Plane`) draws
its picture opaque. Before building, the owner asked how UE5 and disguise do it, "in order to build something
professional". §1 is that survey; §2 the design it leads to; §4 the decisions the owner makes before step 1.

## 1. How the professional tools do it

There are two families. They answer different questions.

### A. Layers + holdout (compositing in 2D, depth faked by masks)

- **Unreal Composure** (legacy; rebuilt as a layer-based, still Experimental system in 5.7). The camera plate is a
  *Media Plate element* whose first transform pass is **Chroma Keying** (key colours picked from the image). CG is rendered
  in separate *CG layers*; what must sit **in front of** the talent is cut out of the background by a **holdout** —
  since 5.4 an actor attribute ("primitive alpha holdout") renders that object's silhouette as a matte. The talent is
  never in the 3D world: depth is the operator choosing which objects go in the front layer.
- **disguise xR / AR.** A composite is a stack: **backplate** (the virtual world behind) → **camera pickup** (the real
  talent; keyed by a Notch chroma-key layer set to *Over-Alpha*, or a hardware keyer on the video input) → **set
  extension** → **frontplate** (virtual objects in front of the presenter — "anywhere within the depth of the
  composition" only by the operator's layering). Same model as Composure: front/back is a layer decision, not geometry.

Strength: the talent's pixels are never resampled — no softening, the keyer's edge as is. Limit: nothing can be *both*
in front of and behind the talent (a truck the talent walks around); no shadow or reflection of the talent in the world
unless faked per shot.

### B. The talent as a card in the 3D world (a billboard)

- **Aximmetry — the Billboard.** The keyed talent is a texture on a plane placed in the Unreal scene, and "the Billboard
  is necessary for applying shadows, reflections, and occlusion of the talent in your virtual scene". It is an
  **L-shaped** card (a vertical plane plus a strip on the floor), its **Lift** set so the talent's heel meets the floor
  for believable contact shadows and reflections. With **Allow Virtuals** on, virtual objects occlude the talent and
  the scene's lights light it; off, the talent is overlaid. Their stated limits: one flat depth casts one flat shadow
  ("a chair cast[ing] virtual shadow will never work"), feet are aligned by hand, and some ray-traced features
  (RT AO / translucency) are not supported on the card.
- **Zero Density Reality.** Projects "the talent's video pixels at the correct depth", positioned by **talent tracking**
  (markerless, AI) so the card follows the person; the engine then gives shadows, reflections and refractions on
  virtual elements. Its keyer uses a projected clean plate — what ArtLux's *Learn the screen* (VP-K K3) already is.
- **Unreal, by hand.** The keyed texture on a plane with a **Masked** material (opacity mask = the matte) or a
  translucent one; forum history shows alpha on the standalone Media Plate actor has been unreliable across 5.x —
  studios key in Composure and put the result on their own card material.

Strength: real occlusion both ways (behind the truck, in front of the screen), the world's light, shadows and
reflections of the talent. Limit: a flat card — wrong from a side angle, one-depth shadow; feet must meet the floor.

### What that means for ArtLux

ArtLux renders a 3D world (editor three.js, the native engine's view, the Virtual camera's Full look) **and** feeds LED
walls and projectors from it. The ask — "between the screen and the truck" — is occlusion both ways: **family B**. It is
also the one that pays off beyond VP: a keyed performer standing in a projection-mapped venue preview, or in content sent
to an LED wall. Family A is what the Key already does for a tracked camera (comp over the world); it stays.

## 2. The design — a **Cutout** on any 3D screen

Two pieces, each useful alone:

1. **A Key can output transparency.** New Key background choice **Transparent** (beside a surface / Black): the engine
   writes the keyed foreground **premultiplied, alpha = the matte** — exactly the picture VP-K K7-3's *Key & fill* already
   produces for SDI (`keyer.rs` `matte()`, RGBA16F) — as the surface's picture. Despill, Shrink/Soften, Learn the screen,
   the garbage matte and AI assist all apply unchanged; light wrap and shadow (K6) need a world behind and are off.
2. **A 3D screen can be a cutout.** New screen option **Cut out** (a plane model, and later a venue mesh's named screen):
   the screen uses its picture's alpha — transparent where the matte is 0, a soft edge where it is between. Default off,
   so every existing project draws byte-identically.

Then a **talent card** is a screen showing a Key with background *Transparent*, cut out, standing in the scene.

### 2.1 Drawing a cutout, per renderer

| Renderer | How | Notes |
|---|---|---|
| Editor, Shaded (three.js WebGL) | `MeshBasicMaterial` with `transparent`, `premultipliedAlpha`, `alphaTest` ~0.02 (depth for the solid core), `depthWrite` on | sorted after opaques by three; the soft edge blends |
| Editor, Rendered (three.js WebGPU) | same material path | `surfaceTextureCache` keeps the texture's alpha (check: today canvases are drawn opaque) |
| Engine 3D window + Virtual camera Full look (`view3d.rs`, `vpworld.rs`) | **two passes**: (1) the card in the opaque/G-buffer pass with an alpha **cutoff** (the existing `pbr.z` mask path, `view3d.rs:1952`) so depth, AO and lighting see a solid core; (2) the **edge** (alpha between cutoff and 1) blended over the lit frame, depth-tested, no depth write | professional edges without OIT; DLSS/DLAA must see the blended edge → draw it before upscaling, or mark the card in the reactive mask so it does not ghost |
| Ray-traced shadows / reflections (`rt.rs`) | the card joins the **alpha-mask atlas** (R1-3b, `rt.rs:55`) as a mask whose layer is fed from the live key each frame; any-hit tests it in all ray queries | gives the talent's **shadow** on the floor and its **reflection** in glossy floors (R4-4) — Aximmetry's L-shape benefit, here without the L |
| Projector / LED outputs (`calib3d.rs`, projected content) | a cutout screen inside a venue drawn for a projector is drawn the same way (pass 1+2) | lets a keyed performer appear in projection-mapped content |

### 2.2 Making it read as a person, not a card (the professional details)

- **Height and feet.** The card is sized from the plate's aspect and a **talent height** (m) the operator sets; its
  **anchor is the feet** (bottom centre at the model's origin), so placing it means placing the person on the floor. A
  **Floor snap** drops the feet onto the surface below (the scene's floor / a scan, as *Pick floor* does for splats).
  Option: **Crop** the plate (left/right/top/bottom) so the card is no wider than the person.
- **Facing.** **Face the camera** (yaw only, about the vertical through the feet — never tilted) for the 3D window and
  each Virtual camera separately, or **Fixed** (the card is a model like any other). Default: face the camera.
- **Light.** Default **as shot** (unlit, the plate's own light — what Aximmetry does with Allow Virtuals off), with an
  optional **Scene light** amount that multiplies the card by the world's light at the feet/height (diffuse
  irradiance), so a talent walking into a dark area darkens. Never full PBR on a photo: it double-lights.
- **Shadow.** On/off per card (default on in Rendered / Full): the ray-traced shadow from the matte (2.1). A soft
  **contact shadow** under the feet (screen-space AO already sees the solid core) anchors it.
- **Edges.** The engine's key already separates the edge colour from the screen (unmixing, K2); premultiplied alpha
  through the whole chain (key → texture → blend) is what keeps a green or dark line off the outline. A cutout is
  **never** filtered as straight alpha.
- **Motion.** The card follows the plate's frame clock (a timeline clip, as any film). For a **tracked** talent (VP),
  the card's position can follow a tracked person — ArtLux already has LiDAR / Augmenta / MediaPipe tracking sources:
  **Follow a tracked person** places the feet at that person's floor position (Zero Density's approach). Phase 2.

### 2.3 What it is NOT (honest limits, stated in the docs)

A flat card: from far to the side it thins to a line (facing the camera hides this for one camera; two cameras at 90°
see the trick). One-depth shadow (Aximmetry's limit too). The person cannot walk *around* a virtual object in depth
unless the card is moved (or tracked). Fine hair and motion blur are as good as the key — Learn the screen + AI assist
matter here exactly as for the VP comp.

## 3. Steps (each verified, one commit each, docs in the same commit — CLAUDE.md documentation rule)

| Step | What | Verified by |
|---|---|---|
| KC1 | Key background **Transparent**: engine writes premultiplied foreground + α=matte as the surface picture; the surface's picture keeps alpha end to end (engine textures, editor preview, the app path) | a test: key a stock clip (mixkit-28286) — matte α vs the matte view, no green in α<1 edges; Output Preview shows a checkerboard behind it |
| KC2 | 3D screen **Cut out** in the editor (Shaded + Rendered, three.js) | truck copy: a card between screen and truck — screenshots both looks; screen behind visible through the matte |
| KC3 | **Cut out** in the engine: 3D window + Virtual camera Full look (cutoff pass + blended edge), DLSS-safe | capture the engine window: truck occludes the card, card occludes the screen, edge clean at 200 %; `bench` cost < 0.3 ms at 4K |
| KC4 | Talent controls: height, feet anchor, floor snap, crop, face the camera | place the card in 3 clicks on the truck scan floor |
| KC5 | **Shadow + reflection** via the mask atlas (RT), contact shadow; Scene light amount | shadow on the truck scan's ground, reflection in a glossy floor; photo mode too |
| KC6 | Projector / LED path (calib3d) | a cutout in a projected venue preview |
| KC7 (later) | **Follow a tracked person** (LiDAR / Augmenta / MediaPipe) | the LiDAR emitter moving a card across the floor |

Docs: a **Keyed cutout** section in `docs/VIRTUAL-PRODUCTION.md` (the Key's *Transparent* background) and in the 3D
scene chapter (a screen's *Cut out*, the talent controls), each written as verbs and destinations; a CHANGELOG line per
step; `verify:invariants` guards: premultiplied end to end, the cutoff+edge passes both present, default-off.

## 4. Decisions for the owner (before KC1)

1. **Scope of v1**: KC1–KC3 (a clean cutout everywhere, no shadow yet) or KC1–KC5 (with shadow and talent controls)?
2. **Default facing**: face the camera (recommended) or fixed?
3. **Light default**: as shot (recommended) or scene-lit?
4. **The editor's Shaded look**: must the cutout show there too (it is the operator's working view), or the Rendered
   look and the engine only?
5. **Test plate**: the Mixkit clips (`E:/zaki/artlux-vp-artifacts/test-clips/`, testing only, Mixkit licence) for
   development and the truck demo — or a plate of your own talent shot on your green screen?

## Sources

- Unreal — Composure overview and the 5.7 layer-based rebuild: https://dev.epicgames.com/documentation/unreal-engine/composure ;
  realtime compositing quick start (Chroma Keying pass): https://dev.epicgames.com/documentation/unreal-engine/realtime-compositing-quick-start-for-unreal-engine ;
  CG behind a live key / holdout: https://forums.unrealengine.com/t/cg-elements-not-appearing-behind-live-green-screen-composite-in-ue5/672755 ;
  Media Plate alpha issues: https://forums.unrealengine.com/t/pre-keyed-media-plate-how-to-use-the-alpha-channel/695639 ,
  https://www.versluis.com/2024/11/changes-to-media-plate-actors-in-unreal-engine-5-5-no-transparency-fix/
- disguise — green screen workflow (Notch chroma keyer, Over-Alpha; keyed video input): https://help.disguise.one/workflows/vp/green-screen-workflow ;
  2.5D workflow: https://help.disguise.one/workflows/vp/2p5d-workflow ; xR layers (backplate / pickup / set extension /
  frontplate): https://medium.com/frame-work/mixed-reality-studios-a-primer-for-producers-part-1-bfe36e5183d1
- Aximmetry — billboards: https://aximmetry.com/learn/virtual-production-workflow/green-screen-production/virtual-camera-workflow/setting-up-billboards-in-virtual-camera-compounds/ ;
  occlusion: https://aximmetry.com/learn/virtual-production-workflow/green-screen-production/tracked-camera-workflow/tracked-camera-billboards-occlusion/ ;
  shadows and lights: https://aximmetry.com/learn/virtual-production-workflow/green-screen-production/tracked-camera-workflow/tracked-camera-billboards-shadows-and-lights/
- Zero Density — talent in 3D, tracking, projected clean plate: https://www.unrealengine.com/spotlights/zero-density-delivers-live-broadcast-virtual-production-solutions ,
  https://www.newscaststudio.com/2021/11/16/zero-density-adds-ai-powered-talent-tracking-solution
