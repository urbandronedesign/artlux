// Codes to begin from, for the code page. Data only: no import, so that any page can have it. Each has its inputs as uniforms.
export interface ShaderExample { name: string; about: string; for: 'shader' | 'material'; code: string }
export const SHADER_EXAMPLES: ShaderExample[] = [
  { name: 'Silk', about: 'A picture out of nothing', for: 'shader', code: `// Silk: noise that is pushed by noise, and pushed again.
uniform float Scale; // 2, 0.5 to 8
uniform float Folds; // 1.6, 0 to 4
uniform vec3 Dark; // colour 0.03 0.04 0.12
uniform vec3 Middle; // colour 0.65 0.16 0.35
uniform vec3 Bright; // colour 1 0.82 0.6

void main() {
  vec2 p = middle(uv) * Scale;
  float t = time * 0.15;
  vec2 push = vec2(clouds(vec3(p, t)), clouds(vec3(p + 9.0, t)));
  float n = clouds(vec3(p + push * Folds, t * 0.7));
  vec3 colour = mix(Dark, Middle, smoothstep(0.15, 0.6, n));
  colour = mix(colour, Bright, smoothstep(0.5, 1.0, n * (0.5 + push.x)));
  fragColour = vec4(colour, 1.0);
}
` },
  { name: 'Old screen', about: 'Changes a film or another picture', for: 'shader', code: `// Old screen: wire a film, an image or a renderer into Film.
uniform sampler2D Film;
uniform float Bend; // 0.12, 0 to 0.5
uniform float Lines; // 120, 20 to 400
uniform float Shift; // 0.004, 0 to 0.03

void main() {
  // The glass is round: places far from the middle are pushed outwards.
  vec2 p = uv - 0.5;
  p *= 1.0 + Bend * dot(p, p) * 2.0;
  vec2 at = p + 0.5;

  // Red, green and blue do not meet exactly.
  float wobble = Shift * (0.6 + 0.4 * noise(vec2(uv.y * 40.0, time * 6.0)));
  vec4 film = texture(Film, at);
  film.r = texture(Film, at + vec2(wobble, 0.0)).r;
  film.b = texture(Film, at - vec2(wobble, 0.0)).b;

  float line = 0.75 + 0.25 * sin(at.y * Lines * TAU);
  float dark = smoothstep(0.85, 0.3, length(p));
  float inside = step(abs(p.x), 0.5) * step(abs(p.y), 0.5);
  fragColour = vec4(film.rgb * line * dark * 1.25, film.a * inside);
}
` },
  { name: 'Wipe', about: 'From one picture to another', for: 'shader', code: `// Wipe: an edge of light runs over the picture and leaves the other one behind.
uniform sampler2D From;
uniform sampler2D To;
uniform float Fader; // 0.5, 0 to 1
uniform float Rough; // 0.25, 0 to 1
uniform vec3 Light; // colour 1 0.6 0.2

void main() {
  float way = mix(uv.x, clouds(vec3(middle(uv) * 5.0, time * 0.2)), Rough);
  float edge = Fader * 1.2 - 0.1 - way;
  vec4 a = texture(From, uv), b = texture(To, uv);
  vec4 c = mix(a, b, smoothstep(-0.005, 0.005, edge));
  float light = shine(abs(edge), 0.03) * smoothstep(0.0, 0.05, Fader) * smoothstep(1.0, 0.95, Fader);
  fragColour = vec4(c.rgb + Light * light, max(c.a, light));
}
` },
  { name: 'Shapes', about: 'Drawn by distance: always sharp', for: 'shader', code: `// Shapes: each function says how far a place is from a shape. Less than 0 is inside.
uniform float Size; // 0.26, 0.05 to 0.5
uniform float Spikes; // 6, 3 to 16
uniform float Melt; // 0.12, 0 to 0.4
uniform vec3 Colour; // colour 1 0.45 0.25

void main() {
  vec2 p = middle(uv);
  float d = star(rotate(p, time * 0.03), Size, 0.6, floor(Spikes));
  // Four balls go around, and melt into the star.
  for (int i = 0; i < 4; i++) {
    float turn = time * 0.07 + float(i) / 4.0;
    vec2 at = rotate(vec2(0.0, Size * (1.15 + 0.35 * sin(time * 0.5 + float(i) * 2.0))), turn);
    d = join(d, circle(p - at, Size * 0.24), Melt);
  }
  vec3 inside = mix(Colour, Colour * 0.35, smoothstep(0.0, -Size * 0.6, d));
  vec3 colour = inside * fill(d) + Colour * shine(d, 0.09) * 0.55 * (1.0 - fill(d));
  colour += vec3(1.0, 0.95, 0.9) * stroke(d + 0.012, 0.004) * 0.8;
  fragColour = vec4(colour, 1.0);
}
` },
  { name: 'Mirror room', about: 'A pattern in itself, again and again', for: 'shader', code: `// Mirror room: the picture is folded, made larger, and folded again.
uniform float Zoom; // 1.35, 1.05 to 2
uniform float Turn; // 0.08, 0 to 0.5
uniform vec3 Inner; // colour 1 0.75 0.35
uniform vec3 Outer; // colour 0.15 0.45 1

void main() {
  vec2 p = middle(uv) * 1.5;
  vec3 light = vec3(0.0);
  float size = 1.0;
  for (int i = 0; i < 6; i++) {
    p = abs(p) - 0.38 - 0.08 * sin(time * 0.2 + float(i));
    p = rotate(p, Turn + time * 0.005) * Zoom;
    size *= Zoom;
    float d = abs(ring(p, 0.42, 0.0)) / size; // lines of light: the nearer, the brighter
    light += mix(Inner, Outer, float(i) / 5.0) * 0.004 / (d + 0.003);
  }
  light *= 0.35 + 0.65 * smoothstep(1.1, 0.0, length(middle(uv)));
  fragColour = vec4(1.0 - exp(-light), 1.0);
}
` },
  { name: 'Marble in space', about: 'A 3D thing without a 3D scene', for: 'shader', code: `// Marble in space: from each pixel a ray goes out, step by step, until it meets something.
uniform float Melt; // 0.5, 0 to 1
uniform vec3 Colour; // colour 0.95 0.5 0.3
uniform vec3 Sky; // colour 0.12 0.2 0.35

// How far it is to the nearest thing.
float world(vec3 p) {
  float t = time * 0.3;
  float d = sphere(p, 0.62);
  for (int i = 0; i < 3; i++) {
    float a = t * (0.7 + 0.2 * float(i)) + float(i) * 2.1;
    d = join(d, sphere(p - vec3(cos(a), 0.6 * sin(a * 1.3), sin(a)) * 0.95, 0.3), Melt);
  }
  return min(d, p.y + 1.15 + 0.04 * sin(p.x * 3.0 + t * 2.0) * sin(p.z * 3.0));
}

void main() {
  vec2 p = middle(uv);
  vec3 eye = vec3(0.0, 0.35, 3.6), ray = normalize(vec3(p, -1.35));
  float far = 0.0;
  for (int i = 0; i < 90; i++) {
    float d = world(eye + ray * far);
    if (d < 0.001 || far > 14.0) break;
    far += d;
  }
  vec3 colour = mix(Sky * 0.5, Sky * 1.6, smoothstep(-0.3, 0.5, ray.y));
  if (far < 14.0) {
    vec3 at = eye + ray * far;
    vec2 e = vec2(0.002, 0.0);
    vec3 n = normalize(vec3(world(at + e.xyy) - world(at - e.xyy), world(at + e.yxy) - world(at - e.yxy), world(at + e.yyx) - world(at - e.yyx)));
    vec3 lamp = normalize(vec3(0.6, 0.9, 0.5));
    // Shadow: is something between this place and the lamp?
    float shadow = 1.0, s = 0.03;
    for (int i = 0; i < 30; i++) {
      float d = world(at + lamp * s);
      shadow = min(shadow, 9.0 * d / s);
      s += clamp(d, 0.03, 0.3);
      if (d < 0.001 || s > 5.0) break;
    }
    float light = max(dot(n, lamp), 0.0) * clamp(shadow, 0.0, 1.0);
    bool ground = at.y < -1.05;
    vec3 own = ground ? vec3(0.35) : Colour * (0.55 + 0.6 * clouds(at * 2.5));
    float shiny = pow(max(dot(reflect(ray, n), lamp), 0.0), 50.0) * light, rim = pow(1.0 + dot(ray, n), 3.0);
    vec3 lit = own * (light * 1.1 + 0.25 + 0.2 * n.y) + shiny * 0.8 + Sky * rim * 1.5;
    colour = mix(lit, colour, smoothstep(3.0, 11.0, far));
  }
  fragColour = vec4(colour, 1.0);
}
` },
  { name: 'Lava', about: 'A surface that moves and glows', for: 'material', code: `// Lava: the cold parts are high and dark, the hot ones low and bright.
uniform float Height; // 40, 0 to 150
uniform float Size; // 90, 20 to 400
uniform float Heat; // 1.5, 0 to 5

float crust(vec3 at) { return clouds(vec3((at.xy + at.z * 0.7) / Size, time * 0.15)); }

// Where each point of the surface goes. Shadows and light follow by themselves.
vec3 push(vec3 at, vec3 normal) { return at + normal * Height * crust(at); }

void main() {
  float cold = crust(at), hot = smoothstep(0.55, 0.25, cold);
  colour = mix(vec3(0.05, 0.04, 0.045), vec3(0.4, 0.33, 0.3), cold);
  glow = mix(vec3(1.0, 0.2, 0.02), vec3(1.0, 0.8, 0.35), hot * hot) * hot * Heat;
  roughness = mix(0.95, 0.4, hot);
}
` },
  { name: 'Net of light', about: 'Lines on a dark shape, open between', for: 'material', code: `// Net of light: a surface of cells. Between the lines one sees through it.
uniform float Size; // 70, 10 to 300
uniform float Width; // 0.08, 0.01 to 0.5
uniform vec3 Colour; // colour 0.2 0.9 0.8

void main() {
  vec3 c = cells(vec3((at.xy + at.z) / Size, time * 0.8));
  float line = smoothstep(Width, Width * 0.5, c.y);
  colour = vec3(0.02);
  glow = Colour * (line * 1.6 + 0.25 * c.z * smoothstep(0.6, 0.0, c.x));
  roughness = 0.2;
  opacity = max(line, 0.35);
}
` },
];
