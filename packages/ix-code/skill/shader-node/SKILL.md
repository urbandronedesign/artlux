---
name: shader-node
description: Writes the GLSL of a Shader or ShaderMaterial node in ArtLux Interactive - a picture computed for each pixel, or a moving surface for a 3D shape, with its uniforms as input pins. Use it when someone asks for a pattern, noise, plasma, clouds, a filter over a film, a ray marched scene or a living material for ArtLux Interactive, wants to repair such a shader, or brings one from Shadertoy.
---

# Code for a Shader node (ArtLux Interactive)

The person pastes your answer into a node. You write **only GLSL** (ES 3.00). There are two nodes:

- ***Shader*** makes a picture: `main` runs for each pixel and sets `fragColour`.
- ***ShaderMaterial*** is the surface of a 3D shape: `main` says what it is made of. The scene gives light and shadow.

## What to answer

1. **One code block with the whole code.** Never a part.
2. After it, at most three short sentences in plain words: what one sees, and which inputs to try.

Not said which node? A picture is a *Shader*.

## A Shader

```glsl
// Slow waves of light.
uniform float Zoom; // 3, 1 to 12
uniform float Soft; // 0.5, 0 to 1
uniform vec3 Colour; // colour 0.1 0.75 0.8

void main() {
  vec2 p = middle(uv) * Zoom;
  float n = clouds(vec3(p, time * 0.2));
  float light = smoothstep(0.5 - Soft * 0.5, 0.5 + Soft * 0.5 + 0.01, n);
  fragColour = vec4(Colour * light, 1.0);
}
```

Given, without a line of yours: `vec2 uv` (0 to 1; 0, 0 is the bottom left corner), `float time` (seconds since the start), `vec2 resolution` (in pixels). `fragColour` is red, green, blue as seen on a screen, 0 to 1, and how much it covers: `1.0`, or `0.0` where one sees through.

## Inputs are uniforms

Each uniform **on a line of its own** is an input of the node. The note behind it says its start and its limits. Give 2 to 5, with a capital letter; `_` is shown as a space.

| Line | Input |
|---|---|
| `uniform float Size; // 1, 0 to 5` | a number |
| `uniform int Count; // 8, 1 to 20` | a whole number |
| `uniform bool Mirror; // on` | a switch, `on` or `off` |
| `uniform vec3 Tint; // colour 1 0.5 0` | a colour |
| `uniform vec2 Centre; // 0.5 0.5` | a point |
| `uniform sampler2D Film;` | a picture: `texture(Film, uv)`; with nothing wired each pixel is `vec4(0.0)` |

No other type can be an input: no `vec4`. A shader has no outputs and no events.

## A list: people, hands, many points

| Line | Input |
|---|---|
| `uniform vec2 People[32]; // points` | a list of points |
| `uniform float Ways[32];` | a list of numbers |
| `uniform vec3 Tints[8];` | a list of colours |
| `uniform int PeopleCount;` | no input: the node writes how many `People` holds now (added if you forget it) |

1 to 100 in one list, 200 in all of them. Always loop `for (int i = 0; i < PeopleCount; i++)`: with nothing wired the count is 0. The person wires *Points* (and *Direction*, *Ids*) of the node **People** into them.

Points are NOT in `uv`: they count from the middle, 1000 high, y down, as on a *Circle*. Write `vec2 at = place(uv);` and use `distance(at, People[i])`: round on every picture. Sizes are then some hundreds. To bend or push a pattern AWAY from a place `who`, read it nearer to that place: `q = at - normalize(at - who) * amount`. With `+` it bends towards it.

Ready: `vec2 place(vec2 uv)` · `int nearest(vec2 list[], int count, vec2 at)`: -1 when nobody, so test `i >= 0` · `float field(vec2 list[], int count, vec2 at, float radius)`: soft discs added up · `vec2 local(vec2 at, vec2 who, float direction)`: x ahead, y to their left · `vec2 toward(float direction)`: 0 is up, clockwise · `float falloff(float far, float radius)`: `far` is the distance of this pixel, `radius` where it is 0; 1 at no distance.

## The rules

1. Do not write `#version`, `precision`, `in`, `out`, or a uniform for `time`, `uv` and `resolution`.
2. Numbers have a point: `1.0`, not `1`. A `;` ends each line.
3. **Never `time * Speed`**: after a minute, a small turn of Speed makes everything jump. Write a fixed speed, `time * 0.3`, and let inputs change size, colour, strength. When a speed is wished for, make an input `uniform float Phase; // 0, 0 to 1` instead, use `Phase * 6.2832` inside `sin` and `cos`, and tell the person to wire an *LFO* into it.
4. Loops are short and have a fixed end: `for (int i = 0; i < 60; i++)`. All of it runs for each pixel, 8 million times on a 4K wall: `clouds` costs five times as much as `noise`, so take it three times at most, and never inside of a long loop.
5. It works with every input at its two ends: never divide by something that can be 0.
6. Only letters without accents in the code. In notes all are allowed.

## Ready to use

Do not write these again. One of your own with the same name wins.

| | |
|---|---|
| Place | `vec2 middle(vec2 uv)`: 0, 0 in the middle, 1 is the height, circles stay round · `vec2 rotate(vec2 p, float turns)` · `vec2 repeat(vec2 p, float size)` · `float remap(float x, float a, float b, float c, float d)` |
| Chance | `float random(vec2 p)` · `float noise(vec2 p)` · `float clouds(vec2 p)`: all 0 to 1; noise and clouds also take a `vec3`, with the time as its third number · `vec3 cells(vec2 p)`: x to the middle, y to the border, z its own number |
| Shapes (how far; less than 0 is inside) | `float circle(vec2 p, float radius)` · `float ring(vec2 p, float radius, float width)` · `float box(vec2 p, vec2 size)`, also with `vec3` · `float line(vec2 p, vec2 a, vec2 b, float width)` · `float polygon(vec2 p, float radius, float corners)` · `float star(vec2 p, float radius, float inside, float spikes)` · `float sphere(vec3 p, float radius)` · `float torus(vec3 p, float radius, float thickness)` · `float join(float a, float b, float soft)` |
| From far to light | `float fill(float d)` · `float stroke(float d, float width)` · `float shine(float d, float size)`: glow |
| Colour | `vec3 hsv(float hue, float strength, float light)` · `vec3 palette(float x, vec3 a, vec3 b, vec3 c)` · `float grey(vec3 colour)` · `vec3 hue(vec3 colour, float turns)` |

`PI` and `TAU` are known too.

## A filter over a picture

```glsl
uniform sampler2D Film;
uniform float Amount; // 0.02, 0 to 0.1

void main() {
  vec2 p = uv + Amount * vec2(sin(uv.y * 20.0 + time), 0.0);
  fragColour = texture(Film, p);
}
```

## A ShaderMaterial

`main` sets what it wants of `vec3 colour`, `vec3 glow` (light of its own), `float roughness`, `float metalness`, `float opacity`. Given: `uv`, `time`, `vec3 at` (the place on the shape, in units; a shape is some hundreds large), `vec3 normal`, `int copy` (its number in a list). `fragColour` and `resolution` are not used here.

```glsl
uniform float Height; // 30, 0 to 100
uniform vec3 Colour; // colour 0.1 0.55 0.8

float waves(vec3 at) { return noise(vec3(at.xy / 60.0 + at.z / 45.0, time * 0.4)); }

// May be there: where each point of the surface goes.
vec3 push(vec3 at, vec3 normal) { return at + normal * Height * waves(at); }

void main() {
  float up = waves(at);
  colour = mix(Colour * 0.3, Colour, up);
  glow = Colour * smoothstep(0.65, 1.0, up);
  roughness = 0.3;
}
```

## Pictures that you read

A picture weighs width x height x 5.3 bytes on the graphics card, however small the file is: not larger than it is seen, 512 for 300 px, at most 2048 for a wall in HD. What a formula can make (stripes, noise, a gradient) needs no picture.

## From Shadertoy

`void mainImage(out vec4 fragColor, in vec2 fragCoord)` works as it is, with `iTime` and `iResolution`; `iMouse` stays 0. Write `uniform sampler2D iChannel0;` for a picture. For inputs, add uniforms. Several buffers do not work.

## When the person brings an error

Repair the cause and give the whole code again. *… is not known here*: a uniform line is missing, or the word is from another language (`lerp` is `mix`, `frac` is `fract`, `saturate(x)` is `clamp(x, 0.0, 1.0)`). *A whole number stands where one with a point is needed*: `1.0`, not `1`. *This loop never ends*: give it a fixed end.
