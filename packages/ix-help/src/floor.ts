// What people ask for on a floor that no node does alone: a colour for each, a tail, a place that waits, people in a shader or in code.
// All run with the simulated people of the page Controls, and a sensor gives them the same node later.
import type { HelpPatch } from '@artlux/ix-contracts';
import { COLD, colours, DARK, is, node, of, patch, rgb, screen, strip, WARM } from './make.ts';
import type { Idea } from './make.ts';
import { r2, with_ } from './draw.ts';
import { PEOPLE_NEAREST, PEOPLE_RINGS } from './codes.ts';

const how = (word: string, find: string, idea: Omit<Idea, 'use' | 'show'>): HelpPatch => ({ ...patch({ use: of(word), show: 'people', ...idea }), words: find });
/** Black, and drawn anew in each image: a sheet that a Feedback or a strip reads. */
const black = (set: Record<string, boolean> = {}) => node('renderer-2d', { Size: 'As the screen' }, is({ Background: rgb('000000'), Transparent: false, ...set }));
const people = () => node('people');

/** Top view in the units of the picture: the camera is the sheet, so a point of People stands where the Circle of it would stand. */
const CONES = String.raw`// One cone for each person, all drawn at once: an InstancedMesh.
const MOST = 100;

export default function make({ THREE, stage }) {
  return {
    layer() {
      const group = new THREE.Group();
      const shape = new THREE.ConeGeometry(34, 110, 3); // three sides, its tip up
      const cones = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ color: 0xffb15c }), MOST);
      cones.frustumCulled = false;
      group.add(cones);

      // As the picture: 1000 units high, 0, 0 in the middle.
      const wide = 1000 * stage.width / stage.height;
      const camera = new THREE.OrthographicCamera(-wide / 2, wide / 2, 500, -500, 1, 2000);
      camera.position.z = 1000;

      const dummy = new THREE.Object3D();
      return {
        group,
        camera,
        update({ inputs }) {
          const points = inputs.Points, ways = inputs.Ways;
          cones.count = Math.min(points.length, MOST);
          for (let i = 0; i < cones.count; i++) {
            dummy.position.set(points[i].x, -points[i].y, 0); // y goes down in a picture, up in 3D
            dummy.rotation.z = -(ways[i] || 0) * Math.PI / 180; // 0 is up, clockwise
            dummy.updateMatrix();
            cones.setMatrixAt(i, dummy.matrix);
          }
          cones.instanceMatrix.needsUpdate = true;
        },
      };
    },
  };
}
`;
const PINS = JSON.stringify({ inputs: [{ name: 'Points', kind: 'list', value: [] }, { name: 'Ways', kind: 'list', value: [] }], outputs: [], events: [] });

export const FLOOR_HOW: Record<string, HelpPatch> = {
  'colour-each': how('modulo', 'colour for each person, colour by id, who is who, different colours, rainbow people', { title: 'People: a colour for each one', tryThis: 'Click on the floor to add people: each new one has another colour. Then set B of Modulo to 2.',
    notes: ['Ids gives each person a number. It stays with them, however they walk.', 'Modulo says where in a row of six the number falls. FromHSL makes a colour of it.'],
    columns: [{ people: people() }, { wrap: node('modulo', undefined, is({ B: 6 })) }, { part: node('divide', undefined, is({ B: 6 })) }, { hue: node('from-hsl') }, { paint: node('fill-paint') }, { dots: with_('circle', { Radius: 80 }) }, { sheet: r2() }, { wall: screen() }],
    wires: 'people.Ids > wrap.A; wrap.Result > part.A; part.Result > hue.Hue; hue.Colour > paint.Colour; people.Points > dots.At; paint.Paint > dots.Paint; dots.Layer > sheet.Layers; sheet.Picture > wall.Picture' }),
  tail: how('circle', 'tail, trail, light tail, footprints, where somebody walked, comet, footsteps', { title: 'People: a tail of light', tryThis: 'Watch the tails behind the walkers. Then click Feedback and set Stay to 0.99: they stay much longer.',
    notes: ['A Circle for each person. Feedback keeps the images before, and each one is a little darker.', 'The Renderer is black and not transparent: so the tail fades to black.'],
    columns: [{ people: people() }, { paint: with_('fill-paint', { Colour: WARM, Opacity: 0.9 }) }, { dots: with_('circle', { Radius: 40 }) }, { sheet: black() }, { kept: with_('feedback-fx', { Stay: 0.96, Zoom: 1 }) }, { wall: screen() }],
    wires: 'people.Points > dots.At; paint.Paint > dots.Paint; dots.Layer > sheet.Layers; sheet.Picture > kept.Picture; kept.Picture > wall.Picture' }),
  'where-most': how('map-colour-fx', 'heat map, where people stand, most used, popular places, footfall, density, dwell map', { title: 'Where people were most: a warm map', tryThis: 'Leave somebody on the floor, standing. Their place gets warmer and warmer. Then set Opacity to 0.2.',
    notes: ['Clear is off, so each image adds a little. Who stands long makes a bright place.', 'MapColour turns dark into blue and bright into orange.', 'When the floor is empty, Clear is on and the map begins again.'],
    columns: [{ people: people() }, { empty: node('equal', undefined, is({ B: 0 })) }, { paint: with_('fill-paint', { Opacity: 0.04 }) }, { soft: with_('soft', { Blur: 60 }), dots: with_('circle', { Radius: 90 }) }, { sheet: black() }, { map: node('map-colour-fx', undefined, is({ Dark: DARK, Bright: WARM })) }, { wall: screen() }],
    wires: 'people.Count > empty.A; empty.Result > sheet.Clear; paint.Paint > soft.Paint; soft.Paint > dots.Paint; people.Points > dots.At; dots.Layer > sheet.Layers; sheet.Picture > map.Picture; map.Picture > wall.Picture' }),
  'nearest-person': how('nearest', 'nearest person, closest visitor, who is closest, follow one, spotlight on somebody', { title: 'People: the nearest one', tryThis: 'Watch the ring: it goes to the person who is nearest to the middle. Click Nearest and set Reach to 200.',
    notes: ['Nearest looks from At, here the middle, at all the places in Points.', 'Place is where the nearest one is. The ring is drawn there.'],
    columns: [{ people: people() }, { near: node('nearest', undefined, is({ At: { x: 0, y: 0 }, Reach: 0 })) }, { line: with_('stroke', { Colour: WARM, Width: 14 }) }, { dots: with_('circle', { Radius: 30 }), ring: with_('circle', { Radius: 120 }) }, { sheet: r2() }, { wall: screen() }],
    wires: 'people.Points > near.Places; people.Points > dots.At; near.Place > ring.At; line.Paint > ring.Paint; dots.Layer > sheet.Layers; ring.Layer > sheet.Layers; sheet.Picture > wall.Picture' }),
  'step-aside': how('push-away', 'step aside, part around people, make room, repel, dots flee, flow around', { title: 'Things step aside for people', tryThis: 'Watch the dots make room for each walker. Then click PushAway and set Radius to 350.',
    notes: ['The dots stand in rows. PushAway moves those near a person, and they come back.', 'For things in 3D, MovePoints does the same.'],
    columns: [{ people: people(), rows: with_('grid-spread', { Columns: 29, Rows: 15, Width: 1700, Height: 900 }) }, { push: with_('push-away', { Radius: 220 }) }, { dots: with_('circle', { Radius: 8 }) }, { sheet: r2() }, { wall: screen() }],
    wires: 'rows.Points > push.Points; people.Points > push.Places; push.Points > dots.At; dots.Layer > sheet.Layers; sheet.Picture > wall.Picture' }),
  'nobody-so-long': how('mono-flop', 'nobody for a while, empty for, wait after leaving, keep light on, empty floor timer', { title: 'Nobody for so long: the light goes out', tryThis: 'Take everybody off the floor. The light stays for a while, then goes out. Set Seconds to 6.',
    notes: ['The zone says when the last one goes. MonoFlop keeps the light on for a while longer.', 'Somebody who comes back resets it, so it stays on.', 'TriggerZone has this built in: Long Empty, after Empty For. For the whole piece, Idle with Somebody does the same.'],
    columns: [{ people: people() }, { zone: with_('hit-zone', { 'Zone At': { x: 250, y: 0 }, Width: 600 }) }, { later: node('mono-flop', undefined, is({ Seconds: 2 })) }, { on: node('or') }, { colour: colours([DARK, WARM]) }, { lamps: strip() }],
    wires: 'people.Points > zone.Points; people.Ids > zone.Ids; zone.Goes Out > later.Start; zone.Goes In > later.Reset; zone.Inside > on.Input; later.On > on.Input; on.Output > colour.Value; colour.Colour > lamps.Colour' }),
  'hand-on-wall': how('hit-zone', 'hand on a wall, hands, wall zone, touch wall, wall button, lidar wall, main, mains, mur', { title: 'A hand on a wall lights a zone', tryThis: 'Click on the floor of the page Controls: here it stands for your wall, and each click is a hand. Then set Zone At of the HitZone somewhere else.',
    notes: ['Where of People is Wall: the name of an area of the room for hands. Without a name, People takes the floor.', 'Each dot of the sensor is one hand, with a number that stays. HitZone, Circle and Shader take them as they take people.'],
    columns: [{ people: node('people', { Where: 'Wall' }) }, { zone: with_('hit-zone', { 'Zone At': { x: 0, y: 0 }, Width: 700 }) }, { enough: with_('threshold', { Limit: 0.5 }) }, { colour: colours([DARK, WARM]) }, { lamps: strip() }],
    wires: 'people.Points > zone.Points; people.Ids > zone.Ids; zone.Count > enough.Value; enough.Above > colour.Value; colour.Colour > lamps.Colour' }),
  'three-at-once': how('threshold', 'at least three, group, enough people, several together, count in a zone', { title: 'People: three at once', tryThis: 'Put three people into the middle of the floor: the lamps light up. Then set Limit to 1.5.',
    notes: ['HitZone counts the people in one place. Two people close together may count as one.', 'Threshold turns the number into yes or no: more than 2.5 means three or more.', 'TriggerZone does it in one node: set People Needed to 3.'],
    columns: [{ people: people() }, { zone: with_('hit-zone', { 'Zone At': { x: 0, y: 0 }, Width: 900 }) }, { enough: with_('threshold', { Limit: 2.5 }) }, { colour: colours([COLD, WARM]) }, { lamps: strip() }],
    wires: 'people.Points > zone.Points; people.Ids > zone.Ids; zone.Count > enough.Value; enough.Above > colour.Value; colour.Colour > lamps.Colour' }),
  'people-shader': how('shader', 'people in a shader, glsl, floor shader, ripples around people, hands in a shader, positions, read points, list uniform', { title: 'People in a Shader', tryThis: 'Watch rings spread around each walker. Then click Shader and change Rings to 12.',
    notes: ['Points of People goes into the input People of the Shader. In the code it is a list, uniform vec2 People[32].', 'PeopleCount says how many there are now. place(uv) is the pixel, counted as Points counts, so the circles are round.'],
    columns: [{ people: people() }, { fx: node('shader', { Code: PEOPLE_RINGS }) }, { wall: screen() }],
    wires: 'people.Points > fx.People; fx.Picture > wall.Picture' }),
  'people-shader-nearest': how('shader', 'nearest person shader, follow each person, walking way, direction, hands shader, tracking shader', { title: 'Nearest person in a Shader', tryThis: 'Watch a ring around each walker, with a dot ahead of them. Then click Shader and change Radius to 200.',
    notes: ['nearest says which one is nearest to the pixel. What is drawn for that one is so drawn on everybody.', 'local turns the place with the way they walk. Ids gives each one a colour that stays.'],
    columns: [{ people: people() }, { fx: node('shader', { Code: PEOPLE_NEAREST }) }, { wall: screen() }],
    wires: 'people.Points > fx.People; people.Direction > fx.Ways; people.Ids > fx.Ids; fx.Picture > wall.Picture' }),
  'people-three': how('three', 'people in threejs, instanced mesh, own code for people, javascript people, custom people', { title: 'People in your own code', tryThis: 'Watch a cone for each walker, its tip where they go. Double-click the node to read its code.',
    notes: ['Both lists of People go into inputs of the node: Points and Ways.', 'One InstancedMesh draws all of them at once, even a hundred.'],
    columns: [{ people: people() }, { own: node('three', { Space: '2D', Pins: PINS, Code: CONES }) }, { wall: screen() }],
    wires: 'people.Points > own.Points; people.Direction > own.Ways; own.Picture > wall.Picture' }),
  'strip-where': how('led-strip', 'strip lights where somebody stands, led follows person, wall strip, light below a person', { title: 'A strip lights where somebody stands', tryThis: 'Walk along the floor: the light follows you along the strip. Then set Width of the Rectangle to 600.',
    notes: ['A tall soft bar stands at each person. The strip reads one line of the picture.', 'From and To of the LEDStrip say which line. Here it goes across the middle.'],
    columns: [{ people: people(), paint: with_('fill-paint', { Colour: WARM }) }, { soft: with_('soft', { Blur: 80 }) }, { bars: with_('rectangle', { Width: 260, Height: 2200 }) }, { sheet: black() }, { lamps: strip('Lamps', { From: { x: 0, y: 0.5 }, To: { x: 1, y: 0.5 }, Width: 0.02 }) }],
    wires: 'paint.Paint > soft.Paint; soft.Paint > bars.Paint; people.Points > bars.At; bars.Layer > sheet.Layers; sheet.Picture > lamps.Picture' }),
};
