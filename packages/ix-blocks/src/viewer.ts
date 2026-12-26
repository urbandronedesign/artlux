// Model Viewer: a model on a floor, to turn, to zoom and to touch with the fingers on the table.
import { block, comes, gives, MORE, n, number, part, rgb, uses, words } from './make.ts';
import { rings } from './explore.ts';
import { accent, ground, titles } from './patches.ts';
import { sheet } from './tell.ts';

const fit = part('fit-model', 'Fit a model', [comes('Model', 'entity', 'Your model.'), number('Size', 1000, 1, 100000, 'How large it is.'), accent()], [gives('Entity', 'entity', 'The same, 1000 large. Without a model: rings.')], {
  notes: ['1000 divided by the size: so large must it be made.'],
  columns: [{ rings: uses(rings), many: n('divide', { A: 1000 }, { name: 'So many times' }) }, { scale: n('transform-3d') }, { group: n('group-3d', {}, { name: 'Model' }) }],
  wires: 'in.Size > many.B; many.Result > scale.Scale X; many.Result > scale.Scale Y; many.Result > scale.Scale Z; scale.Transform > group.Transform; in.Model > group.Entities; in.Model > rings.Model; in.Colour > rings.Colour; rings.Entity > group.Entities; group.Entity > out.Entity' });
const plinth = part('model-floor', 'Floor and light', [ground], [gives('Entity', 'entity', 'A round floor, the sun and the sky.')], {
  columns: [{ stone: n('pbr-material', { Roughness: 0.9 }, { name: 'Stone' }), low: n('transform-3d', { 'Translate Y': -11 }, { name: 'Below' }) }, { floor: n('cylinder', { Radius: 900, Top: 900, Height: 20, Detail: 96 }, { name: 'Floor' }), sun: n('directional-light', { X: 700, Y: 1300, Z: 900, Intensity: 2.4 }, { name: 'Sun' }), sky: n('ambient-light', { Sky: rgb('dfe8ff'), Ground: rgb('3a3440'), Intensity: 0.9 }, { name: 'Sky' }) }, { all: n('group-3d', {}, { name: 'All' }) }],
  wires: 'in.Ground > stone.Colour; stone.Material > floor.Material; low.Transform > floor.Transform; floor.Entity > all.Entities; sun.Entity > all.Entities; sky.Entity > all.Entities; all.Entity > out.Entity' });

const viewer = part('model-viewer', 'Model Viewer',
  [comes('Model', 'entity', 'Your model: from a ModelFile. Its parts are the objects with a name. Without one, rings stand there.'), number('Size', 1000, 1, 100000, 'How large your model is: the same number as Size on its ModelFile.'), words('Words', '', 'A line for each part: its name, a colon, and what to say about it.'),
    number('Yaw', 0.08, -1, 1, 'The first view: from which side, in turns round the model.', MORE), number('Pitch', 0.05, 0.01, 0.24, 'The first view: from how high, in turns.', MORE), number('Distance', 1900, 500, 4000, 'The first view: from how far away. The model is 1000 large.'), number('Speed', 1, 0.1, 5, 'How far the view goes when a finger pulls.'),
    accent(MORE), ground, words('Select', '', 'Selects a part without a finger, by its name.', MORE)],
  [gives('Picture', 'picture', 'For the Background of the Table.'), gives('Part', 'text', 'The part that somebody has selected. Empty: none.'), gives('Text', 'text', 'What Words says about it.'), gives('Selected', 'event', 'Somebody has selected a part.'), gives('Cleared', 'event', 'Nothing is selected any more.')], {
    notes: ['One finger goes around the model. Two fingers zoom. Three fingers move it. A double tap goes back to the first view.', 'A tap on a part selects it: ModelParts gives it light, and says where it is. TouchOrbit turns to it.', 'Fit a model makes it 1000 large, whatever it was. So the limits of TouchOrbit are right for every model.'],
    columns: [
      { fit: uses(fit), touches: n('touches') },
      { parts: n('model-parts', { Others: 0.35 }) },
      { orbit: n('touch-orbit', { 'Target Y': 420, 'Min Distance': 700, 'Max Distance': 3500 }) },
      { camera: n('orbit-camera'), stage: uses(plinth), look: n('effects', { Vignette: 0.35 }) },
      { space: n('renderer-3d', {}, { name: 'Space', set: { Size: 'As the screen' } }), none: n('equal', {}, { name: 'Nothing selected', set: { Kind: 'Text' } }) },
      { picture: n('draw-picture', { Height: 1000 }), some: n('not', {}, { name: 'Selected' }) }, { label: uses(titles) }, { sheet: sheet() }],
    wires: `in.Model > fit.Model; in.Size > fit.Size; in.Colour > fit.Colour; fit.Entity > parts.Entities;
      in.Words > parts.Words; in.Select > parts.Select; in.Colour > parts.Colour; touches.Double Tapped > parts.Clear; touches.Double Tapped > orbit.Reset;
      in.Yaw > orbit.Yaw; in.Pitch > orbit.Pitch; in.Distance > orbit.Distance; in.Speed > orbit.Speed; parts.Selected > orbit.Focus; parts.X > orbit.Focus X; parts.Y > orbit.Focus Y; parts.Z > orbit.Focus Z; parts.Size > orbit.Focus Size;
      orbit.Yaw > camera.Yaw; orbit.Pitch > camera.Pitch; orbit.Distance > camera.Distance; orbit.Target X > camera.Target X; orbit.Target Y > camera.Target Y; orbit.Target Z > camera.Target Z;
      in.Ground > stage.Ground; parts.Entity > space.Scene; stage.Entity > space.Scene; camera.Camera > space.Camera; look.Effects > space.Effects; in.Ground > space.Background;
      space.Picture > picture.Picture; parts.Part > none.A; none.Result > some.Input; some.Output > label.Show; parts.Part > label.Title; parts.Text > label.Words; in.Colour > label.Colour; in.Ground > label.Ground; sheet.Width > label.Wide; picture.Layer > sheet.Layers; label.Layer > sheet.Layers; sheet.Picture > out.Picture; parts.Part > out.Part; parts.Text > out.Text; parts.Selected > out.Selected; parts.Cleared > out.Cleared` });

export const VIEWER = [block(viewer, { about: 'A model on the table. Fingers go around it, zoom, and select its parts.', tags: ['3d', 'model', 'glb', 'orbit', 'touch', 'zoom', 'pinch', 'part', 'select', 'museum'], shelf: 'Explore', needs: ['model'] })];
