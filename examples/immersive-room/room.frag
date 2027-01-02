/*{
  "TITLE": "Immersive room",
  "INPUTS": [
    { "NAME": "lines", "LABEL": "Lines",  "TYPE": "float", "MIN": 0, "MAX": 1, "DEFAULT": 1 },
    { "NAME": "glow",  "LABEL": "Lights", "TYPE": "float", "MIN": 0, "MAX": 2, "DEFAULT": 1 }
  ]
}*/
// The room unfolded, every point drawn from WHERE IT IS in the room: the same drawing as make-film.py, calculated for each pixel.
// Layout: the floor on the left, North and East above South and West, all at one scale.
const float SIZE = 10.0, TALL = 4.0, FULL = 10.06, PICTURE = 4.06;   // metres: floor, walls, and both with the spare around them
const float TURN = 6.2831853, LOOP = 10.0;                            // seconds: as long as the film

float line(float v, float width) { float d = abs(v - floor(v + 0.5)) / width; return exp(-d * d); }

vec4 shaderColor(vec2 uv) {
  vec2 m = vec2(uv.x * 3.0 * FULL, (1.0 - uv.y) * FULL);              // metres on the map, from its left and top
  bool ground = m.x < FULL;
  vec2 a; vec3 p;                                                     // a: along and up on this side; p: the point in the room
  if (ground) {
    a = vec2(m.x - FULL * 0.5, FULL * 0.5 - m.y); p = vec3(a.x, 0.0, -a.y);
  } else {
    float col = m.x < 2.0 * FULL ? 1.0 : 2.0, row = m.y < PICTURE ? 0.0 : 1.0;
    a = vec2(m.x - FULL * (col + 0.5), TALL * 0.5 + PICTURE * 0.5 - (m.y - row * PICTURE));
    if (m.y >= 2.0 * PICTURE) return vec4(0.0, 0.0, 0.0, 1.0);        // nothing of the room is here
    float h = SIZE * 0.5;
    p = row < 0.5 ? (col < 1.5 ? vec3(a.x, a.y, -h) : vec3(h, a.y, a.x)) : (col < 1.5 ? vec3(-a.x, a.y, h) : vec3(-h, a.y, -a.x));
  }
  // The spare is dark, or the next side would get its light twice: a bright line in every corner. It begins 1 cm past the edge, because
  // dark right at the edge would be a dark line there.
  vec2 over = abs(ground ? a : vec2(a.x, a.y - TALL * 0.5)) - 0.5 * vec2(SIZE, ground ? SIZE : TALL);
  if (max(over.x, over.y) > 0.01) return vec4(0.0, 0.0, 0.0, 1.0);
  float t = TURN * iTime / LOOP;
  float w = sin(0.7 * p.x + 1.1 * sin(0.5 * p.z + t) + t) + sin(0.6 * p.z - 0.9 * p.y + sin(0.45 * p.x - t));
  vec3 c = vec3(0.02, 0.07, 0.16) + (0.5 + 0.5 * sin(1.6 * w + 0.5 * p.y)) * vec3(0.03, 0.22, 0.30);
  for (int k = 0; k < 4; k++) {                                       // lights that fly round the room
    float f = float(k), q = t + f * TURN * 0.25;
    vec3 d = p - vec3(4.6 * cos(q), 1.6 + 1.1 * sin(2.0 * q + f), 4.6 * sin(q));
    vec3 tint = k == 0 ? vec3(1.0, 0.45, 0.12) : k == 1 ? vec3(0.10, 0.75, 1.0) : k == 2 ? vec3(0.95, 0.20, 0.55) : vec3(0.35, 1.0, 0.55);
    c += glow * tint * 1.1 / (1.0 + 1.6 * dot(d, d));
  }
  float r = length(vec2(a.x, ground ? a.y : a.y - TALL * 0.5)), rings = (r > 0.5 && r < (ground ? 5.01 : 1.5)) ? line(r, 0.014) * 0.45 : 0.0;
  c += lines * max(0.30 * max(line(a.x, 0.012), line(a.y, 0.012)), rings);
  return vec4(min(c, 1.0), 1.0);
}
