// Telstar 1 in one fragment shader: a ball of solar cells with a belt of windows, over the curve of the Earth.
// createSatellite(canvas).draw({ ...uniforms }) paints one frame; nothing moves by itself.
const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 res; uniform vec3 cam;      // camera: x, y offset of the ball in screen heights, and its radius
uniform float spin, tilt, lit, beamUp, beamDown, earth, night, stars, light;
const float PI = 3.14159265;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.; a *= .5; } return s; }
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec3 sky(vec3 r) {                       // what the metal and the cells reflect
  vec3 c = mix(vec3(.012, .018, .06), vec3(.05, .08, .26), smoothstep(-.3, .9, r.y));
  c += vec3(.35, .55, 1.) * .9 * exp(-pow((r.y + .52) * 5., 2.)) * earth;                 // the Earth's edge
  c += vec3(.03, .10, .30) * smoothstep(-.45, -1., r.y) * earth;
  c += vec3(1., .97, .9) * (smoothstep(.93, .985, dot(r, normalize(vec3(-.55, .62, .56)))) * 2.4   // softbox: the sun
     + .5 * smoothstep(.75, 1., dot(r, normalize(vec3(-.55, .62, .56)))));
  return c;
}
vec4 ball(vec2 p, float px) {
  float d2 = dot(p, p); if (d2 > 1.03) return vec4(0);
  vec3 n = vec3(p, sqrt(max(1. - d2, 0.)));
  vec3 q = n; q.xy = rot(tilt) * q.xy;
  float lat = asin(clamp(q.y, -1., 1.)), lon = atan(q.x, q.z) + spin;
  vec3 L = normalize(vec3(-.55, .62, .56)), col, N = n; float gloss, F;
  float dif = max(dot(n, L), 0.) * light, belt = .148, w = px / max(n.z, .12);
  vec3 glow = vec3(0);
  if (abs(lat) < belt) {                 // the belt: brushed aluminium with windows
    float k = 24., u = lon / (2. * PI) * k, id = mod(floor(u), k);
    vec2 c = vec2((fract(u) - .5) * 2. * PI / k * cos(lat), lat);
    float e = box(c, vec2(.080, .078), .018);
    float brush = .5 + .5 * noise(vec2(lon * 9., lat * 420.));
    col = vec3(.60, .63, .66) * (.16 + dif) * (.86 + .14 * brush); gloss = .34;
    float hole = smoothstep(w, -w, e);
    float on = smoothstep(id / k, id / k + .5 / k, lit);
    vec3 deep = vec3(.012, .014, .03) + vec3(1., .47, .015) * on * (.92 + .35 * smoothstep(.06, -.07, e));
    col = mix(col, deep, hole); gloss *= 1. - hole;
    col *= 1. - .55 * smoothstep(.014, .0, abs(e)) * (1. - hole);
    glow = vec3(1., .55, .06) * on * .34 * exp(-max(e, 0.) * 34.) * (1. - hole);
    col *= smoothstep(belt, belt - .012, abs(lat)) * .55 + .45;
  } else {                               // facets of solar cells, tilted one by one
    float s = sign(lat), a = (abs(lat) - belt) / (PI / 2. - belt);
    float rows = 4., row = min(floor(a * rows), rows - 1.), y = fract(a * rows);
    float m = row < 1. ? 18. : row < 2. ? 15. : row < 3. ? 10. : 5.;
    float u = lon / (2. * PI) * m + row * .5, id = floor(u), x = fract(u);
    float cl = cos(belt + (row + .5) / rows * (PI / 2. - belt));
    vec2 size = vec2(2. * PI / m * cl, (PI / 2. - belt) / rows), c = (vec2(x, y) - .5) * size;
    float e = box(c, size * .5 - .012, .016);
    float h = hash(vec2(id + 7. * row, row + s * 3.));
    N = normalize(n + (h - .5) * .11 * vec3(1, 0, 0) + (hash(vec2(id, row * s + 9.)) - .5) * .11 * vec3(0, 1, 0));
    vec2 g = c / .0415, f = abs(fract(g) - .5);
    float cell = smoothstep(.5, .5 - max(w / .0415 * 1.4, .06), max(f.x, f.y));
    float fing = .5 + .5 * cos(fract(g).x * PI * 2. * 5.); fing = mix(fing, .5, smoothstep(.004, .012, w));
    vec3 blue = mix(vec3(.035, .055, .36), vec3(.07, .13, .72), .35 + .5 * h + .15 * hash(floor(g) + id));
    col = mix(vec3(.30, .33, .40), blue * (.92 + .16 * fing), cell) * (.10 + 1.15 * dif);
    float frame = smoothstep(-w, w, e);
    col = mix(col, vec3(.70, .73, .76) * (.12 + dif), frame); gloss = mix(.62, .4, frame);
  }
  vec3 r = reflect(vec3(0, 0, -1), N);
  F = .10 + .90 * pow(1. - max(n.z, 0.), 4.);
  col += sky(r) * F * gloss * 1.5 * light + pow(max(dot(r, L), 0.), 60.) * gloss * 1.1 * light;
  col += vec3(.18, .34, 1.) * pow(1. - n.z, 3.) * smoothstep(.1, -.9, n.y) * .9 * earth;    // light from below
  return vec4(col + glow, smoothstep(1. + px, 1. - px, sqrt(d2)));
}
void main() {
  vec2 p = (gl_FragCoord.xy - .5 * res) / res.y, uv = p; float px = 1. / res.y;
  vec3 col = mix(vec3(.890, .902, .902), vec3(.020, .026, .085), night);
  if (night > 0.) {
    col += night * vec3(.05, .07, .30) * exp(-dot(p - cam.xy, p - cam.xy) * 2.2);
    for (int i = 0; i < 2; i++) { vec2 g = (p + stars * (.01 + .02 * float(i))) * (34. + 28. * float(i)), c = floor(g); float h = hash(c + float(i) * 31.);
      if (h > .93) { vec2 q = fract(g) - .5 - (vec2(hash(c + 3.), hash(c + 5.)) - .5) * .7; col += night * (h - .93) * 12. * smoothstep(.09, .0, length(q)); } }
  }
  if (earth > 0.) {                      // the planet, a big circle under everything
    vec2 c = vec2(.12, -2.62 + (earth - 1.) * .9); float R = 2.22, d = length(p - c) - R;
    vec3 air = vec3(.22, .46, 1.) * exp(-max(d, 0.) * 17.) * .95 + vec3(.75, .88, 1.) * exp(-abs(d) * 95.) * .85;
    col += air * night * smoothstep(1.35, -.4, p.x + .1);
    if (d < 0.) {
      vec2 s = (p - c) / R; float z = sqrt(max(1. - dot(s, s), 0.));
      vec2 m = vec2(atan(s.x, z) * 3.2 + stars * .05, asin(clamp(s.y, -1., 1.)) * 5.);
      float cloud = smoothstep(.50, .80, fbm(m * 3.1 + fbm(m * 5.) * 1.4)), land = smoothstep(.52, .60, fbm(m * 1.3 + 4.));
      vec3 e = mix(vec3(.012, .045, .20), vec3(.05, .10, .15), land); e = mix(e, vec3(.62, .70, .84), cloud * .75);
      e *= smoothstep(1.2, -.7, p.x) * .95; e += vec3(.16, .38, 1.) * pow(1. - z, 2.2) * .8 * smoothstep(1.2, -.5, p.x);
      col = mix(col, e, night * smoothstep(0., -px * 2., d));
    }
  }
  vec2 a = cam.xy;                       // the signal: two thin beams that carry packets
  for (int i = 0; i < 2; i++) {
    float k = i == 0 ? beamUp : beamDown; if (k <= 0. || k >= 2.) continue;
    vec2 g = vec2(i == 0 ? -.78 : .92, -.62), q = i == 0 ? g : a, r = i == 0 ? a : g, d = r - q;
    float h = clamp(dot(p - q, d) / dot(d, d), 0., 1.), dist = length(p - q - d * h);
    float seen = smoothstep(k, k - .02, h) * smoothstep(k - 1.05, k - .85, h);
    float dash = smoothstep(.5, .35, abs(fract(h * 15. - k * 5.) - .5) * 1.35);
    col += vec3(1., .62, .12) * seen * (dash * smoothstep(.0042, .0016, dist) * 1.25 + .20 * exp(-dist * 85.));
  }
  if (cam.z > 0.) { vec4 b = ball((p - cam.xy) / cam.z, px / cam.z); col = mix(col, b.rgb, b.a);
    float amber = clamp(lit, 0., 1.); col += vec3(1., .5, .05) * amber * .10 * exp(-max(length((p - cam.xy) / cam.z) - 1., 0.) * 5.) * (1. - b.a) * night; }
  col = mix(col, col / (1. + max(col - .72, 0.) * .62), night);
  col += (hash(uv * res + fract(spin) * 91.) - .5) / 255. * 2.;
  o = vec4(pow(max(col, 0.), vec3(mix(1., .86, night))), 1);
}`;
const DEFAULTS = { cam: [0, 0, .3], spin: 0, tilt: .314, lit: 0, beamUp: 0, beamDown: 0, earth: 1, night: 1, stars: 0, light: 1 };
function createSatellite(canvas) {
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
  if (!gl) return null;
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram();
  gl.attachShader(p, make(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,0,1);}'));
  gl.attachShader(p, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); gl.useProgram(p);
  const at = Object.fromEntries(['res', ...Object.keys(DEFAULTS)].map((n) => [n, gl.getUniformLocation(p, n)]));
  return { draw(u) {
    const v = { ...DEFAULTS, ...u };
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(at.res, canvas.width, canvas.height);
    for (const n in DEFAULTS) n === 'cam' ? gl.uniform3f(at.cam, ...v.cam) : gl.uniform1f(at[n], v[n]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  } };
}
