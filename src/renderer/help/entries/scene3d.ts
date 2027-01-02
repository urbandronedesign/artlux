import type { HelpEntry } from '../types';

// 3D scene / simulator controls (group: "3D Scene"). Filled during migration.
export const scene3dHelp: HelpEntry[] = [
  // ── Transform gizmo (viewport toolbar) ──────────────────────────────────────────────────────
  {
    id: 'scene3d.gizmo-translate',
    title: 'Move',
    short: 'Switch the transform gizmo to move (translate) mode.',
    body: 'Drag the on-object handles to reposition the selected fixture or model along an axis. Use it to place things in the venue rather than reorient or resize them.',
    group: '3D Scene',
    keywords: ['translate', 'position', 'gizmo', 'transform', 'move'],
    shortcut: 'W',
  },
  {
    id: 'scene3d.gizmo-rotate',
    title: 'Rotate',
    short: 'Switch the transform gizmo to rotate mode.',
    body: 'Drag the rings to reorient the selected fixture or model around an axis. Use it to aim a fixture or angle a screen.',
    group: '3D Scene',
    keywords: ['rotate', 'orientation', 'gizmo', 'transform'],
    shortcut: 'E',
  },
  {
    id: 'scene3d.gizmo-scale',
    title: 'Scale',
    short: 'Switch the transform gizmo to scale mode.',
    body: 'Drag the handles to resize the selected object. Use it to size a screen plane or an imported mesh in the scene.',
    group: '3D Scene',
    keywords: ['scale', 'resize', 'gizmo', 'transform'],
    shortcut: 'R',
  },

  {
    id: 'scene3d.gizmo-space',
    title: 'World / Object axes',
    short: 'Align the gizmo handles to the world, or to the fixture itself.',
    body: 'World keeps the handles on the room\'s X/Y/Z, which is what you want for hanging things level. Object turns them to match the selected fixture, so a bar angled across a truss can be slid along its OWN length or aimed around its own axis. With several fixtures selected, the handles take the orientation of the last one you clicked and still pivot on the middle of the selection.',
    group: '3D Scene',
    keywords: ['world', 'object', 'local', 'space', 'axes', 'gizmo', 'align', 'orientation'],
    shortcut: 'X',
  },

  {
    id: 'scene3d.gizmo-snap',
    title: 'Snap',
    short: 'Make a drag land on a grid, and set the step it uses.',
    body: 'With the magnet on, dragging the gizmo moves in whole steps — the one next to it — so a fixture can be placed at exactly 250 mm or turned exactly 15°. Hold Ctrl while dragging to invert it for that drag only, so a snapped rig can still be nudged freely without hunting for the toggle. The same step is what the arrow keys move by: with a fixture selected, the arrows shift the whole selection one step (Shift for ten, Alt for a tenth) and PageUp / PageDown raise and lower it. Left and right follow YOUR view — whichever world axis currently points leftish — so they keep meaning the same thing after you orbit.',
    group: '3D Scene',
    keywords: ['snap', 'grid', 'step', 'magnet', 'nudge', 'arrow', 'precise', 'increment'],
    shortcut: 'S',
  },

  {
    id: 'scene3d.engine-view',
    title: '3D view in its own window',
    short: 'The 3D view in a separate window you can put on any screen, drawn by the native engine.',
    body: 'Opens a window that shows the 3D scene — the venue models, the screens with their live pictures, every LED in its live colour, the light fixtures and the floor grid — drawn by the native engine rather than by the editor. It is an ordinary window: drag it to another screen, resize it, maximise it. Left-drag orbits, right- or middle-drag pans, the wheel zooms; it opens looking from where the editor’s 3D view looks. Moving or resizing it costs the editor nothing. The projection preview comes with it: screens named in a Blender model show their bound picture, a whole model shows its surface through its UVs or projected (with the same edge fade and shadowing), and every projector frustum is drawn. It needs ArtLux started with the native engine (--native-engine). This first version draws the scene and the light housings; beams, the Rendered look, selection and the gizmo stay in the editor’s 3D view for now. Close it with its own close button or this button again.',
    group: '3D Scene',
    keywords: ['detach', 'window', 'second screen', 'monitor', 'engine', 'native', 'separate', 'pop out', 'undock'],
  },
  {
    id: 'scene3d.measure',
    title: 'Measure',
    short: 'Click two points: the distance between them, its X / Y / Z parts and the angle from level.',
    body: 'Turn it on, click a first point, click a second: a line joins them with the distance, how much of it is along X, Y (height) and Z, and how steeply it climbs. Each click lands on the same object snaps as a drag — a corner, the middle of an edge, a fixture end or centre — and on any surface under the cursor; with nothing there, on the floor. Before the second click the line follows the cursor, so you can read a distance without committing it. A third click starts a new measurement, Esc clears it, M or the button leaves the tool. Measuring never selects or moves anything, and dragging still orbits.',
    group: '3D Scene',
    keywords: ['measure', 'distance', 'ruler', 'tape', 'length', 'height', 'angle', 'dimension'],
    shortcut: 'M',
  },
  {
    id: 'scene3d.osnap',
    title: 'Object snaps',
    short: 'Drag an object onto a corner, an edge, a surface, a centre or a fixture end.',
    body: 'Press on something that is already selected and drag it. The point you pressed is what lands — and when you press near one of its own ends, corners or centre, it grabs that point exactly, so a LED bar taken by its end chains onto the end of another with one pitch across the joint. While you drag, a marker names the snap under the cursor: End, Mid, Edge, Face, Centre, Fixture end, Fixture centre. The menu beside this button chooses which ones are on; the button (O) turns them all off and on. With nothing to snap to, the object slides on the floor-level plane (in a flat view, on that view’s plane) and lands on the grid step when the magnet is on. With Face on, a fixture or a screen dropped on a surface also turns to lie flat against it, facing out (Turn to face the surface, in the same menu, switches that off). Hold Alt to ignore object snaps for one drag, Ctrl to invert the grid, Esc to put it back.',
    group: '3D Scene',
    keywords: ['osnap', 'object snap', 'snap', 'vertex', 'corner', 'end', 'midpoint', 'edge', 'face', 'centre', 'center', 'chain', 'drag', 'align', 'rhino'],
    shortcut: 'O',
  },

  // ── Objects browser + header actions ────────────────────────────────────────────────────────
  {
    id: 'scene3d.model-visibility',
    title: 'Show / hide object',
    short: 'Toggle whether this object is drawn in the 3D scene.',
    body: 'Hides the model from the venue view without removing it or its transform. Handy for decluttering while you position other objects.',
    group: '3D Scene',
    keywords: ['visibility', 'hide', 'show', 'eye'],
  },
  {
    id: 'scene3d.add-projector',
    title: 'Add projector',
    short: 'Place a real video projector in the venue.',
    body: 'Opens the projector library: search by maker, model or lens, choose the lens, and press the name to place it. Throw, zoom and lens shift stop where the maker says they stop. New model takes a projector typed from its spec sheet. Move it with the gizmo, link it to an output, and start the Manual calibration from it.',
    group: '3D Scene',
    keywords: ['projector', 'lens', 'throw', 'shift', 'beamer', 'video projector'],
  },
  {
    id: 'scene3d.fit-pictures',
    title: 'Fit the pictures',
    short: 'Give each projector the part of the picture that lands where it points, on a flat screen or on a model.',
    body: 'Calculates from where the projectors stand which part of the picture each one shows, and how wide its soft edge is. Press it again after you move one. A projector without an output gets one, switched off, with a test picture to replace by yours. Projectors that look at a slant are left alone. Undo does not take back the outputs and soft edges. With a model chosen in Pictures on, each projector shows what the model wears, as seen from where it stands, and overlaps are evened out on the model. That is for the simulation only, and undo takes it back.',
    group: '3D Scene',
    keywords: ['fit', 'slice', 'soft edge', 'overlap', 'blend', 'output', 'projector'],
  },
  {
    id: 'scene3d.add-person',
    title: 'Add a person',
    short: 'Stand someone in the projectors’ light, to see their shadow.',
    body: 'A standing person, 1.8 m tall unless you say otherwise. Move them with the gizmo: their shadow on the walls shows where a visitor hides the picture, and which projector to move.',
    group: '3D Scene',
    keywords: ['person', 'visitor', 'shadow', 'people', 'audience'],
  },
  {
    id: 'scene3d.light-view',
    title: 'Light view (lux)',
    short: 'How much light the placed projectors put on each surface.',
    body: 'Colours every surface by its lux, all projectors together, each showing a full white picture. Point at a surface to read its lux, its brightness in cd/m², the size of a pixel there and whether the picture is sharp. '
      + 'Set how much the surfaces reflect, and the room’s own light, under the Projectors list. The lumens are those of a new machine on its brightest setting, so a real room gets less.',
    group: '3D Scene',
    keywords: ['lux', 'lumen', 'brightness', 'nits', 'candela', 'light', 'focus', 'sharp', 'contrast', 'false colour'],
  },
  {
    id: 'scene3d.night-view',
    title: 'Night view',
    short: 'See the projected pictures as in a dark place.',
    body: 'Switches the 3D view’s own working light off. Only the placed projectors light the venue then, so colours are as strong as they will look in the dark. The outlines of the beams are hidden, except those of the selected projector. It changes only what you see, nothing in the project.',
    group: '3D Scene',
    keywords: ['night', 'dark', 'colour', 'washed out', 'pale', 'projector', 'picture', 'mapping'],
  },
  {
    id: 'scene3d.add-plane',
    title: 'Add screen plane',
    short: 'Add a flat screen plane to the 3D scene.',
    body: 'Drops a rectangular surface you can position and bind to a timeline layer or Program. Use it for a wall, floor or projection screen.',
    group: '3D Scene',
    keywords: ['screen', 'plane', 'add', 'surface'],
  },
  {
    id: 'scene3d.add-model',
    title: 'Add GLB mesh',
    short: 'Import a GLB/GLTF mesh into the 3D scene.',
    body: 'Loads a 3D model of the real venue or a prop so fixtures and projections can be placed against it. Scale it to real-world size after import. '
      + 'Real glass in the file (glTF transmission, as Blender exports it) is clear and bends what is behind it in the engine window on a ray-tracing graphics card, '
      + 'and the light through it is tinted by its colour (an amber figure throws an amber shadow).',
    group: '3D Scene',
    keywords: ['glb', 'gltf', 'mesh', 'import', 'model'],
  },
  {
    id: 'scene3d.add-scan-url',
    title: 'Add a scan from a URL',
    short: 'Open a scanned venue hosted on a web server, streamed as you look around.',
    body: 'Paste the address of a scan saved with Save for streaming (the Scan card) and put on a web server — any server that answers byte ranges, which almost all do. '
      + 'Nothing is downloaded up front: the whole venue shows coarse at once and sharpens where you look, as a big scan on disk does. '
      + 'What has been seen is kept on this machine, so the scan opens again without the network, as far as it was seen. '
      + 'It also opens a SuperSplat Streamed SOG (its lod-meta.json), a Spark .rad and a 3D Tiles tileset of splats (its tileset.json, e.g. from Cesium): '
      + 'a coarse version of the whole venue shows first, and the full detail replaces it once it has downloaded.',
    group: '3D Scene',
    keywords: ['scan', 'splat', 'url', 'web', 'stream', 'streaming', 'cloud', 'http', 'remote', 'gaussian', 'rad', 'spark', 'sog', 'supersplat', '3d tiles', 'tileset', 'cesium'],
  },

  {
    id: 'scene3d.view',
    title: 'View',
    short: 'Perspective, or a flat Top / Front / Right / Back / Left / Bottom view.',
    body: 'The orthographic views show the venue without perspective — a plan from Top, an elevation from Front — so a row of fixtures that should be straight reads as straight. They pan and zoom; rotating is for Perspective. Keys over the 3D view: numpad 1 Front, 3 Right, 7 Top, Ctrl for the opposite side, 5 or 0 back to Perspective where you left it.',
    group: '3D Scene',
    keywords: ['view', 'top', 'front', 'right', 'orthographic', 'ortho', 'plan', 'elevation', 'perspective', 'numpad'],
  },
  {
    id: 'scene3d.zoom-extents',
    title: 'Zoom extents',
    short: 'Frame every model and fixture in the current view.',
    body: 'Moves the camera so the whole venue and rig fit the viewport, keeping the direction you look from. Home does the same; F or the numpad . frames only what is selected.',
    group: '3D Scene',
    keywords: ['zoom', 'extents', 'frame', 'fit', 'home', 'focus', 'selected'],
  },

  {
    id: 'scene3d.display-mode',
    title: 'Venue display',
    short: 'Shaded, Wireframe or X-ray — how the venue models and screens are drawn.',
    body: 'Wireframe draws the venue as its edges; X-ray makes it see-through, so fixtures and LEDs behind a wall or a screen stay visible while you place them. The rig itself always draws as it is. Z steps through the three. It only changes this view — not the project, not the projectors.',
    group: '3D Scene',
    keywords: ['wireframe', 'x-ray', 'xray', 'shaded', 'display', 'transparent', 'see through', 'shading'],
  },
  {
    id: 'scene3d.rendered',
    title: 'Rendered look',
    short: 'A lighting simulation: solid beams down to pools of light, shadows and glow.',
    body: 'For seeing what the light will look like, not for judging content. Moving heads throw solid beams in their colour all the way to the floor, land as pools of light, and cast shadows; LEDs and lenses glow; a dark stage floor catches the light even without a venue model, and the room is lit by the rig alone — even with Light gain at 0. Colours are tone-mapped, so they are NOT the exact values sent to the wall: switch back to Shaded to judge content. Shift+Z toggles it and returns to the mode you were in. One view only, and only on the WebGPU renderer; in four views it draws as Shaded.',
    group: '3D Scene',
    keywords: ['rendered', 'render', 'eevee', 'lighting simulation', 'beams', 'shadows', 'bloom', 'glow', 'visualiser', 'visualizer', 'pools'],
    shortcut: 'Shift+Z',
  },
  {
    id: 'scene3d.views-panel',
    title: 'Saved views',
    short: 'Viewpoints of this venue, saved with the project.',
    body: 'Save where you are looking from — a flat view or a perspective — under a name, and come back to it from the view picker or this list. Rename or delete them here. They travel with the project and a scene recall never changes them.',
    group: '3D Scene',
    keywords: ['view', 'named view', 'saved view', 'bookmark', 'camera', 'viewpoint'],
  },

  {
    id: 'scene3d.layout',
    title: 'Four views',
    short: 'Top, Perspective, Front and Right at once — or back to one view.',
    body: 'Rhino’s four-view layout. Perspective (top right) is where you orbit. In the three flat views, wheel to zoom about the pointer and right- or middle-drag to pan. Select, move with the gizmo and drag objects in any of the four; the pane you clicked last has its title outlined. Double-click a pane’s title to make it the only view. Ctrl+Alt+Q switches between one view and four; the choice is kept on this machine.',
    group: '3D Scene',
    keywords: ['quad', 'four views', 'multi view', 'layout', 'split', 'viewports', 'rhino'],
  },

  // ── Selected-model transform ────────────────────────────────────────────────────────────────
  {
    id: 'scene3d.model-layer',
    title: 'Screen content (layer)',
    short: 'Choose which timeline layer or content this object displays.',
    body: "Planes show the chosen layer directly; meshes get it UV-mapped onto their GLB. Reads the bound timeline, so a model shows what the engine is currently playing.",
    group: '3D Scene',
    keywords: ['layer', 'content', 'texture', 'timeline', 'program'],
  },
  {
    id: 'scene3d.screen-content',
    title: 'Named screen content',
    short: 'Choose what one named screen inside the model displays.',
    body: "Any object you named screen… in Blender (screen_left, SCREEN-02, Screen.001) is listed here and takes its own layer or surface, mapped through the UVs you made in Blender. Leave it on \"as the model\" to show whatever the whole model shows. A name shown in amber is no longer in the file — usually a rename in Blender — and its binding is kept until you clear it.",
    group: '3D Scene',
    keywords: ['screen', 'blender', 'glb', 'gltf', 'named', 'layer', 'surface', 'uv'],
  },
  {
    id: 'scene3d.model-program',
    title: 'Show Program',
    short: 'Display the whole timeline (Program composite) on this object.',
    body: "Binds the object to the Program layer so it shows every contributing timeline layer, z-ordered. Toggle off to return to a single layer or the GLB's own materials.",
    group: '3D Scene',
    keywords: ['program', 'composite', 'timeline', 'tl'],
  },
  {
    id: 'scene3d.model-uvs',
    title: 'UV source',
    short: 'Texture the mesh with its own UVs, or UVs projected from a viewpoint.',
    body: 'Mesh UVs uses the TEXCOORD map authored in the GLB — if the file has none (common for CAD '
      + 'exports) the content collapses to a single flat color, and if the exporter flipped V it '
      + 'arrives upside down. Projecting sidesteps both, because the mapping comes from a matrix '
      + 'rather than from the file. Projected from view freezes the current 3D viewpoint. Projected '
      + 'from a projector is the live option: it follows that calibrated projector, so re-solving it '
      + 'or moving the mesh re-projects instead of leaving a stale mapping behind — content lands on '
      + 'the real object the way that projector actually sees it.',
    group: '3D Scene',
    keywords: ['uv', 'texture', 'projection', 'projected', 'mapping', 'texcoord', 'projector'],
  },
  {
    id: 'scene3d.model-uv-soft',
    title: 'Projected edge falloff',
    short: 'Fade the projected content out at the edge of the frustum.',
    body: 'Softens the boundary of the projected footprint, in normalized units (0 = a hard edge, '
      + '0.5 = fading across half the frame). With two projectors covering one object this is what '
      + 'makes their content cross-fade instead of meeting at a visible cookie edge. It affects only '
      + 'where the content lands on the geometry, not the rig blend that balances projector brightness.',
    group: '3D Scene',
    keywords: ['uv', 'projected', 'soft', 'edge', 'falloff', 'feather', 'frustum'],
  },
  {
    id: 'scene3d.model-uv-under',
    title: "Outside the camera's view",
    short: 'What the screen shows where the projection does not reach — the outer frustum.',
    body: 'Without it, everything outside the projected footprint is black. Pick a surface and the screen shows it '
      + 'there instead, cross-fading into the projected picture across the edge feather. Show it through the mesh UVs, '
      + "or project it from a camera — usually a Fixed stage eye, so the outer world is seen from the stage's point "
      + "of view while the tracked camera's own view follows it. On a fast pan, overscan on the tracked camera keeps "
      + 'this outer picture from showing inside the shot before the render catches up.',
    group: '3D Scene',
    keywords: ['virtual production', 'vp', 'outer frustum', 'inner frustum', 'feather', 'under', 'outside', 'stage eye'],
  },
  {
    id: 'scene3d.model-vp-world',
    title: 'Virtual world (VP)',
    short: 'This model is part of the virtual world, not the room.',
    body: 'Marks a model as the virtual set a tracked cinema camera looks into. It stays visible in the 3D view, '
      + 'where you lay the world out, and a Virtual camera surface renders it from the tracked camera. Projectors '
      + 'leave it out: they never draw it, it never hides the venue from them, and nothing is projected onto it.',
    group: '3D Scene',
    keywords: ['virtual production', 'vp', 'world', 'inner frustum', 'virtual set'],
  },
  {
    id: 'scene3d.model-cutout',
    title: 'Cut out',
    short: 'The screen shows only what its picture covers — a keyed person standing in the scene.',
    body: 'Uses the transparency of the picture on this screen: where it is transparent you see the scene behind, '
      + 'and its edge stays soft. Show a Key whose Over is Transparent on it and the keyed person stands in the 3D '
      + 'scene — behind what is in front of the screen, in front of what is behind it. A screen whose picture has no '
      + 'transparency looks the same with or without it.',
    group: '3D Scene',
    keywords: ['cutout', 'cut out', 'transparent', 'alpha', 'key', 'green screen', 'billboard', 'talent', 'person'],
  },
  {
    id: 'scene3d.card-height',
    title: 'Talent card height',
    short: 'How tall the cut-out card is, in metres — the person\'s height once the picture is cropped to them.',
    body: 'A cut-out screen stands on its feet at the model\'s position. Its height is set here, and its width follows its '
      + 'picture. Crop the picture to the person (Crop top / bottom), then set their real height.',
    group: '3D Scene',
    keywords: ['talent', 'card', 'height', 'cutout', 'person', 'scale'],
  },
  {
    id: 'scene3d.card-face',
    title: 'Face the camera',
    short: 'The card turns to face whoever looks at it, staying upright.',
    body: 'A flat card seen from the side thins to a line. Facing the camera, it turns about the vertical through its feet '
      + 'toward each view\'s own camera — the 3D view, the engine\'s window, a Virtual camera — so it always reads as a '
      + 'person. Off, it keeps the model\'s own rotation.',
    group: '3D Scene',
    keywords: ['talent', 'card', 'billboard', 'face', 'camera', 'cutout'],
  },
  {
    id: 'scene3d.card-crop',
    title: 'Crop',
    short: 'Cut the picture down to the person.',
    body: 'Percentages of the picture cut away on each side. Crop the bottom to the person\'s feet so they stand on the '
      + 'floor, and the sides so the card is no wider than they are.',
    group: '3D Scene',
    keywords: ['talent', 'card', 'crop', 'cutout', 'feet'],
  },
  {
    id: 'scene3d.card-stand',
    title: 'Stand here',
    short: 'Click the floor in the 3D view: the person\'s feet go there.',
    body: 'Click a point on the scanned or modelled floor where the person should stand; the card\'s feet move to it. '
      + 'Press again to cancel.',
    group: '3D Scene',
    keywords: ['talent', 'card', 'floor', 'place', 'stand', 'feet'],
  },
  {
    id: 'scene3d.model-uv-cull',
    title: 'Cull back faces',
    short: 'Do not project onto faces turned away from the projector.',
    body: 'A real projector cannot light the far side of an object, so this drops faces pointing away '
      + 'from it — without this the content wraps around and appears mirrored on the back. It answers '
      + 'only "is this face turned away?", never "is something else in the way?" — that is what '
      + 'Occlude is for. On a closed convex object this is exact and free; on a concave venue you '
      + 'want Occlude as well.',
    group: '3D Scene',
    keywords: ['uv', 'projected', 'cull', 'back face', 'backface'],
  },
  {
    id: 'scene3d.model-uv-occlude',
    title: 'Occlude',
    short: 'Do not light geometry another surface is standing in front of.',
    body: 'A real projector cannot light what it cannot see. With this on, a nearer surface shadows a '
      + 'farther one exactly as the light itself would: content stops at the silhouette of whatever '
      + 'is in front, instead of carrying on through onto the wall behind. Everything visible in the '
      + '3D scene casts, including screens and meshes with no content of their own. Turn it off to '
      + 'get the old behaviour, where the whole frustum is lit through. If a surface breaks up into '
      + 'shadow stripes, raise Bias.',
    group: '3D Scene',
    keywords: ['uv', 'projected', 'occlusion', 'occlude', 'shadow', 'hidden', 'depth', 'concave'],
  },
  {
    id: 'scene3d.model-uv-bias',
    title: 'Occlusion bias',
    short: 'How much closer than the blocker a surface may be and still be lit, in metres.',
    body: 'The margin the occlusion test allows before it calls a surface hidden, in metres. Too '
      + 'small and a surface shadows itself — you get stripes or a speckled pattern across flat '
      + 'geometry, worst where the projector rakes across it at a shallow angle. Too large and '
      + 'content creeps a little past a silhouette onto what is behind it. The default of 0.02 m '
      + 'suits venue-scale geometry; raise it a few centimetres at a time until the stripes go.',
    group: '3D Scene',
    keywords: ['uv', 'projected', 'occlusion', 'bias', 'acne', 'stripes', 'shadow', 'depth'],
  },
  {
    id: 'scene3d.model-uv-bake',
    title: 'Project UVs from view',
    short: 'Freeze a projection from the current 3D camera position.',
    body: 'Captures the current viewpoint and projects the content onto the mesh from it. Frame the '
      + 'mesh the way the content should land, then press it. This viewpoint is FROZEN — it does not '
      + 'follow the camera, and it clears any live projector source. To have the mapping track a real '
      + 'projector instead, pick that projector in the UVs list.',
    group: '3D Scene',
    keywords: ['uv', 'bake', 'project', 'view', 'camera', 'reproject'],
  },
  {
    id: 'scene3d.model-fit',
    title: 'Fit to size',
    short: 'Scale the mesh so its longest dimension matches the given size.',
    body: "Uses the model's natural bounds to compute a uniform scale, so an imported GLB lands at real-world meters. Set the target length first, then apply.",
    group: '3D Scene',
    keywords: ['fit', 'scale', 'size', 'meters', 'glb'],
  },

  // ── Lighting ────────────────────────────────────────────────────────────────────────────────
  {
    id: 'scene3d.light-gain',
    title: 'Light gain',
    short: 'Overall intensity of the scene lighting.',
    body: 'Scales the lights that illuminate meshes and the venue model. Raise it if imported geometry looks too dark.',
    group: '3D Scene',
    keywords: ['light', 'intensity', 'brightness', 'gain'],
  },
  {
    id: 'scene3d.haze',
    title: 'Haze',
    short: 'How much atmosphere the room has — how visible the beams are.',
    body: 'A beam is only visible because of what is suspended in the air. This scales the volumetric '
      + 'cones drawn for every lit DMX fixture: at 0 you see pools of light on surfaces and no beams at '
      + 'all, which is exactly what a venue without a hazer looks like; turn it up to preview the same '
      + 'rig once the hazers are running. It changes the PREVIEW only — no DMX, no output, nothing the '
      + 'audience sees.',
    group: '3D Scene',
    keywords: ['haze', 'fog', 'atmosphere', 'beam', 'volumetric', 'smoke'],
  },
  {
    id: 'scene3d.glow',
    title: 'Glow',
    short: 'How much bright lights glow in the Rendered look.',
    body: 'The soft halo round anything bright — a lens, an LED, a beam, a lit screen — in the Rendered look, in the '
      + 'viewport and in the engine window alike. 1 is the standard look; 0 turns the glow off; higher makes the rig '
      + 'bloom more. It changes the PREVIEW only.',
    group: '3D Scene',
    keywords: ['glow', 'bloom', 'halo', 'rendered', 'bright', 'lights'],
  },
  {
    id: 'scene3d.upscaling',
    title: 'Upscaling',
    short: 'How the engine window smooths edges, and whether it draws smaller to go faster (DLSS).',
    body: 'For the engine\u2019s 3D window in the Rendered look, on an NVIDIA RTX graphics card. Auto, the default, uses '
      + 'DLAA up to a 1440p window and Quality above it (a 4K window), where full size would halve the frame rate. '
      + 'DLAA draws the scene at the window\u2019s full size and smooths it with DLSS \u2014 the sharpest. Quality, '
      + 'Balanced, Performance and Ultra performance draw the scene smaller and let DLSS rebuild the full picture: each '
      + 'step is faster and a little softer \u2014 use them for a 4K window or a big rig in haze. Off uses the plain '
      + 'edge smoothing (SMAA) and turns off the traced light (bounces, screens lighting the room, reflections); it is '
      + 'NOT the fast choice \u2014 without DLSS a big rig in haze is slower than on Auto. On a computer without DLSS the '
      + 'window always uses SMAA. On a card that traces rays DLSS also cleans the grain from the soft shadows and the '
      + 'contact darkening (Ray Reconstruction). It changes the PREVIEW only.',
    group: '3D Scene',
    keywords: ['dlss', 'dlaa', 'auto', 'upscaling', 'antialiasing', 'performance', 'resolution', 'nvidia', 'rtx', 'smaa'],
  },
  {
    id: 'scene3d.refine-still',
    title: 'Refine when still',
    short: 'Let the engine window refine the picture whenever the view stops moving (photo mode).',
    body: 'For the engine’s 3D window in the Rendered look, on an NVIDIA RTX card. Once the camera and the show have '
      + 'not moved for a moment, the window keeps tracing light — more bounces, truer soft light and reflections — '
      + 'and the picture settles over a few seconds; the line under the switch counts the progress. Anything that moves '
      + '(the camera, a cue, a light) returns the real-time look at once. The beams in the haze stay as they are. Off by '
      + 'default, because the picture visibly changes when refining starts. It changes the PREVIEW only.',
    group: '3D Scene',
    keywords: ['photo', 'path tracing', 'refine', 'still', 'render', 'quality', 'rtx'],
  },
  {
    id: 'scene3d.render-haze',
    title: 'Rendering — Haze',
    short: 'How the haze and the beams in it are drawn in the engine window.',
    body: 'Scattering: how bright a beam is in the haze (× the Haze amount). Absorption: how fast light fades as it '
      + 'travels through the haze — more makes far beams and far walls dimmer. Range: how far from the camera the haze '
      + 'is drawn, in metres. Beam smoothing: how much the beams are averaged over frames while things move — more '
      + 'is calmer but trails a little behind a moving head. Beam samples: how many points are taken along each beam — '
      + 'more is cleaner and slower; 0 chooses for you. Saved with the show; ↺ puts a value back.',
    group: '3D Scene',
    keywords: ['haze', 'fog', 'volumetric', 'beam', 'scattering', 'absorption', 'density', 'render'],
  },
  {
    id: 'scene3d.render-bloom',
    title: 'Rendering — Bloom & exposure',
    short: 'The engine window’s exposure and the glow round bright lights.',
    body: 'Exposure: how bright the whole picture is. Bloom strength: how much a bright light glows on the lens. Bloom '
      + 'radius: how far the glow spreads. Bloom threshold: how bright something must be before it glows — lower makes '
      + 'more things glow. The Glow slider (Lighting) still scales the bloom on top. Saved with the show.',
    group: '3D Scene',
    keywords: ['bloom', 'glow', 'exposure', 'brightness', 'lens', 'threshold', 'render'],
  },
  {
    id: 'scene3d.render-lighting',
    title: 'Rendering — Lighting',
    short: 'What light the engine window traces, and how.',
    body: 'Room fill: the soft light from the built-in studio room around the stage (an HDRI has its own Intensity, '
      + 'under Environment). Contact shadow reach: how far the darkening where '
      + 'things meet reaches, in metres. Reflections up to roughness: surfaces smoother than this show traced '
      + 'reflections. The switches turn each kind of light on or off: shadows, soft shadow edges, contact shadows, '
      + 'light bouncing off surfaces, screens lighting the room, reflections, the beams in the haze seen in reflections, '
      + 'projectors lighting the room. Most of '
      + 'them need an RTX card. Saved with the show.',
    group: '3D Scene',
    keywords: ['shadows', 'ao', 'ambient occlusion', 'bounce', 'reflections', 'environment', 'fill', 'render', 'rtx'],
  },
  {
    id: 'scene3d.render-environment',
    title: 'Rendering — Environment (HDRI)',
    short: 'Light the scene with a photographed panorama instead of the built-in studio room.',
    body: 'Choose HDRI… picks a panorama — an .hdr or .exr file, the kind HDRI libraries such as Poly Haven offer — and '
      + 'the Rendered look is lit by it: its sky, its windows and its lamps light the venue and show in every glossy '
      + 'surface. Intensity: how bright its light is (1 = as photographed). Rotation: turns it about the vertical, to '
      + 'bring its sun or its brightest window round to where you want the light from. ↺ goes back to the studio room. '
      + 'The file travels with the project when you collect it. The first time a panorama is used the engine window '
      + 'takes a moment to prepare it. In the engine window on a ray-tracing graphics card the panorama\u2019s sun (and a '
      + 'studio\u2019s softboxes) are lit as real lights, so the venue casts their shadows; elsewhere the panorama lights '
      + 'the scene evenly. Saved with the show.',
    group: '3D Scene',
    keywords: ['hdri', 'hdr', 'exr', 'environment', 'panorama', 'sky', 'image based lighting', 'ibl', 'poly haven', 'render'],
  },
  {
    id: 'scene3d.render-backdrop',
    title: 'Rendering — Backdrop (the HDRI seen)',
    short: 'Show the HDRI panorama behind the scene — as a sky, or as a dome whose ground the venue stands on.',
    body: 'Off (the default) keeps the dark stage: the panorama only lights the scene. Sky shows it behind everything, at '
      + 'infinity, and keeps the stage floor. Grounded works like an HDRI backdrop in a game engine: the panorama is '
      + 'wrapped on a large dome whose bottom is flattened into the ground, so the venue stands on the photograph\'s '
      + 'floor — that ground replaces the stage floor, and the rig lights it and the venue shadows it. Camera height: how '
      + 'high above its ground the panorama was shot (about 1.5–2 m for most libraries) — raise or lower it until the '
      + 'ground sits flat under the venue instead of stretching. Size: the dome\'s radius in metres — larger makes the '
      + 'photographed ground reach further before it turns into the walls. Centre X / Z move the point the panorama is '
      + 'projected from (with Camera height, a game engine’s projection centre) — put it under the venue so its ground '
      + 'is the least stretched; Move centre in 3D drags it with a handle in the 3D view, the ring round its foot showing '
      + 'the lighting distance. Lighting distance: how far from the centre (a share of Size) the ground catches the rig’s '
      + 'light and shadows — beyond it the ground is the bare photograph. Blur softens the backdrop (0 = sharp) without '
      + 'changing the light. Seen in the Rendered look only — the editor\'s Rendered view and the engine window. Saved '
      + 'with the show.',
    group: '3D Scene',
    keywords: ['hdri', 'backdrop', 'background', 'sky', 'skybox', 'grounded', 'dome', 'ground projection', 'unreal', 'panorama', 'blur', 'render'],
  },
  {
    id: 'scene3d.render-scans',
    title: 'Rendering — Scans',
    short: 'How much of a scanned venue the 3D view draws, and how much graphics memory it may use.',
    body: 'Splat budget: the most splats the 3D view draws at once, in millions, all scans together. Up close you get '
      + 'every splat of the capture; across the venue, fewer, larger ones — the budget is where that stops. Lower it if '
      + 'the 3D view is slow with a big scan; raise it if far parts look soft. Splat memory: how much graphics memory a '
      + 'big scan may hold at once, in MB; the rest is read from disk as you look around. Lower it on a card with little '
      + 'memory; with too little, parts stay soft while you move. Changing either reloads the scans in the engine '
      + 'window for a moment. Saved with the show.',
    group: '3D Scene',
    keywords: ['splat', 'gaussian', 'scan', 'budget', 'memory', 'lod', 'level of detail', 'streaming', 'render'],
  },
  {
    id: 'scene3d.render-photo',
    title: 'Rendering — Photo mode',
    short: 'How far Refine when still refines the picture.',
    body: 'Samples: how many it refines to before it stops — more is cleaner and takes longer. Bounces: how many times '
      + 'the light is followed off surfaces — more lights deep corners, slower. Start after still: how long the view '
      + 'must not move before refining starts, in seconds. Saved with the show.',
    group: '3D Scene',
    keywords: ['photo', 'path tracing', 'samples', 'bounces', 'refine', 'render'],
  },
  {
    id: 'scene3d.save-still',
    title: 'Save still',
    short: 'Save the engine window’s picture as a PNG.',
    body: 'Saves what the engine’s 3D window shows right now, at the window’s size, as a PNG wherever you choose — '
      + 'with Refine when still on, wait for the progress line to say Refined for the cleanest picture. Whatever the window '
      + 'draws is saved, a selected object’s handles included: clear the selection first for a clean shot. The engine’s '
      + '3D window must be open.',
    group: '3D Scene',
    keywords: ['screenshot', 'png', 'image', 'export', 'photo', 'still', 'render'],
  },
  {
    id: 'scene3d.projector-beams',
    title: 'Projector beams',
    short: 'How bright a projector’s beam is in the haze (engine window, Rendered).',
    body: 'In the Rendered look the engine window shows each calibrated projector’s light in the air, in the picture’s '
      + 'colours. This scales only that beam: 1 is the same physics as the moving heads’ beams, lower makes it '
      + 'subtler, 0 hides it. What the projector lights on surfaces — its screen, the floor, a set piece — is unchanged. '
      + 'It changes the PREVIEW only.',
    group: '3D Scene',
    keywords: ['projector', 'beam', 'haze', 'volumetric', 'rendered', 'strength'],
  },
  {
    id: 'scene3d.led-lights',
    title: 'LED light',
    short: 'How much the LED fixtures light the room (engine window, Rendered).',
    body: 'In the Rendered look the engine window lets every LED fixture — pixel tape, battens, bars — light what is around '
      + 'it in its own colours: the floor, the set, the haze. A chase runs across the room as it runs along the tape. '
      + '1 is the standard brightness, lower is subtler, 0 turns it off; the LEDs themselves still glow. It changes the '
      + 'PREVIEW only.',
    group: '3D Scene',
    keywords: ['led', 'pixel', 'tape', 'bar', 'light', 'spill', 'rendered', 'strength'],
  },
  {
    id: 'scene3d.beam-cones',
    title: 'Beam cones',
    short: 'Draw each lit fixture as the cone diagram: beam angle, optical axis, illumination boundary.',
    body: 'The outline every fixture datasheet prints — an apex at the lens, the cone edges at the fixture’s BEAM ANGLE, the optical axis, and the ILLUMINATION BOUNDARY where the light lands. It is drawn from the head’s live parameters, so dragging Pan, Tilt or Zoom in the Channels strip swings and opens it as you drag. The SELECTED heads get the whole diagram; every other lit head keeps just its boundary, so a big rig stays readable. Separate from Haze on purpose: haze is how the room will LOOK, this is where a head is AIMED — which you need most in a venue with no haze, where the volumetric cone is invisible by design. Lines, so leaving it on costs nothing.',
    group: '3D Scene',
    keywords: ['beam', 'cone', 'angle', 'aim', 'boundary', 'axis', 'zoom', 'diagram', 'previz'],
  },
  {
    id: 'scene3d.ambient-env',
    title: 'Ambient (env)',
    short: 'Toggle image-based ambient environment lighting.',
    body: 'Adds soft, even fill light from an environment map so meshes are lit from all sides. Turn off for a darker, more contrasty look.',
    group: '3D Scene',
    keywords: ['ambient', 'environment', 'ibl', 'lighting'],
  },
  {
    id: 'scene3d.grid',
    title: 'Grid',
    short: 'Toggle the floor grid and the coloured arms marking the world origin.',
    body: 'A floor grid that re-scales as you zoom, so it reads as a ruler from a 20 cm prop to a 40 m arena. It follows what you are looking at, and its lines always land on round coordinates. The three coloured arms — red X, green Y, blue Z — stand at the world origin (0, 0, 0), which is where every position you type in an inspector is measured from, and they are exactly ONE GRID CELL long: check an imported model against them and you can see at a glance whether it arrived at the right scale. Hide the lot for a clean preview or screenshot; it stays hidden when you fire a cue.',
    group: '3D Scene',
    keywords: ['grid', 'floor', 'reference', 'origin', 'axis', 'axes', 'gnomon', 'scale', 'ruler', 'metres', 'meters'],
  },
  {
    id: 'scene3d.grid-labels',
    title: 'Grid numbers',
    short: 'Print whole metres on the floor, along the X and Z lines.',
    body: 'Numbers the grid lines in whole metres — 1, 2, 3 — painted on the floor along the axis each one measures. There is no unit: the floor is always read in metres, and a line between two whole metres carries no number. They turn round when the camera moves to the other side of a line so they always read the right way. Anything standing in front of them — a screen, a model — hides them, exactly as it hides the grid. Turn them off when you want the floor for reference but not the figures, as in a screenshot for a client. Needs Grid to be on.',
    group: '3D Scene',
    keywords: ['grid', 'numbers', 'labels', 'ruler', 'scale', 'metres', 'meters', 'centimetres', 'measure', 'dimensions'],
  },

  // ── Tracking scene-viz overlays + tuning ────────────────────────────────────────────────────
  {
    id: 'scene3d.tracking-viz',
    title: 'Tracking zones (LiDAR)',
    short: 'Show LiDAR tracking blobs and trigger zones in the 3D scene.',
    body: 'Overlays live tracked people and the LiDAR trigger zones so you can see what the show is reacting to (camera zones show with Camera pose markers). Reveals per-source smoothing and dwell tuning below.',
    group: '3D Scene',
    keywords: ['lidar', 'tracking', 'zones', 'blobs', 'viz'],
  },
  {
    id: 'scene3d.tracking-smoothing',
    title: 'Tracking smoothing',
    short: 'How much incoming tracking positions are smoothed (0-1).',
    body: 'Higher values steady jittery blobs at the cost of responsiveness. Lower it if tracked people feel laggy.',
    group: '3D Scene',
    keywords: ['smoothing', 'filter', 'jitter', 'tracking'],
  },
  {
    id: 'scene3d.tracking-predict',
    title: 'Tracking predict (ms)',
    short: 'How far ahead tracked positions are extrapolated.',
    body: 'Compensates for tracking latency by projecting motion forward in milliseconds. Raise it if visuals trail moving visitors.',
    group: '3D Scene',
    keywords: ['predict', 'latency', 'extrapolate', 'tracking'],
  },
  {
    id: 'scene3d.tracking-labels',
    title: 'Show IDs',
    short: 'Draw the numeric id next to each tracked blob.',
    body: 'Labels each tracked person with their stable id, useful while debugging tracking or tuning zones. Turn off for a clean stage view.',
    group: '3D Scene',
    keywords: ['ids', 'labels', 'tracking', 'debug'],
  },
  {
    id: 'scene3d.zone-enter-dwell',
    title: 'Zone enter dwell (s)',
    short: 'Venue-wide default time a visitor must dwell before a zone triggers.',
    body: 'Raise it when a zone flickers or fires on people passing through; lower it when arrivals feel laggy. A zone can override it in the Trigger Zones panel.',
    group: '3D Scene',
    keywords: ['dwell', 'enter', 'zone', 'trigger', 'debounce'],
  },
  {
    id: 'scene3d.zone-exit-dwell',
    title: 'Zone exit dwell (s)',
    short: 'Venue-wide default time before an emptied zone is considered exited.',
    body: 'Raise it if a standing visitor briefly drops out and re-triggers the zone; lower it for a snappier release. Overridable per zone.',
    group: '3D Scene',
    keywords: ['dwell', 'exit', 'zone', 'trigger', 'release'],
  },
  {
    id: 'scene3d.mediapipe-viz',
    title: 'Camera pose markers (MediaPipe)',
    short: 'Show the webcam pose tracking, its interaction area and its trigger zones in the 3D scene.',
    body: 'Overlays a marker per person the camera sees. When an interaction area is marked, the camera picture stands as an upright panel showing the area, a dot for every hand, foot or head the zones count, and the camera trigger zones themselves (solid while occupied). Independent of the LiDAR tracking source.',
    group: '3D Scene',
    keywords: ['mediapipe', 'blazepose', 'camera', 'pose', 'markers'],
  },
  {
    id: 'scene3d.augmenta-viz',
    title: 'Augmenta field + objects',
    short: 'Show the Augmenta tracking field and detected objects.',
    body: "Draws the Augmenta box's coverage area and its tracked objects in the venue view. Use it to confirm the OSC tracking source is aligned.",
    group: '3D Scene',
    keywords: ['augmenta', 'osc', 'field', 'objects', 'tracking'],
  },
  {
    id: 'scene3d.merge-people',
    title: 'Merge people',
    short: 'Combine the two blobs a person emits into one tracked person.',
    body: 'The venue emits ~2 blobs per visitor; this spatially clusters them into a single stable person id. Reveals the merge radius below.',
    group: '3D Scene',
    keywords: ['merge', 'cluster', 'blobs', 'people', 'tracking'],
  },
  {
    id: 'scene3d.merge-radius',
    title: 'Merge radius (m)',
    short: 'Maximum distance between blobs that get merged into one person.',
    body: 'Blobs within this radius are treated as the same person. Tune it to the venue: too small splits a person, too large fuses neighbours.',
    group: '3D Scene',
    keywords: ['merge', 'radius', 'cluster', 'distance', 'tracking'],
  },
];
