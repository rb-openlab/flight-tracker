/* The last stage of the picture: glare around bright things, the way film turns strong light into white, fine grain against stripes in the dark, and the blurred glass of the panels. */
import * as THREE from 'three';
import { make, val } from './glsl.js';
const FULL = 'in vec3 position; out vec2 uv; void main() { uv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const DOWN = 'in vec2 uv; uniform sampler2D map; uniform vec2 px; uniform float first; vec3 g(float x, float y) { vec3 c = texture(map, uv + vec2(x, y) * px).rgb; return first > .5 ? min(c, vec3(40.)) / (1. + .08 * lum(c)) : c; } void main() { vec3 a = g(-1., -1.) + g(1., -1.) + g(-1., 1.) + g(1., 1.), b = g(-2., 0.) + g(2., 0.) + g(0., -2.) + g(0., 2.); O = vec4(max(a * .15 + b * .0625 + g(0., 0.) * .15, 0.), 1.); }';
const UP = 'in vec2 uv; uniform sampler2D map, own; uniform vec2 px; uniform float k; vec3 g(float x, float y) { return texture(map, uv + vec2(x, y) * px).rgb; } void main() { O = vec4(texture(own, uv).rgb + k * (g(0., 0.) * 4. + (g(1., 0.) + g(-1., 0.) + g(0., 1.) + g(0., -1.)) * 2. + g(1., 1.) + g(-1., 1.) + g(1., -1.) + g(-1., -1.)) / 16., 1.); }';
const LAST = `in vec2 uv; uniform sampler2D map, glow, frost; uniform vec2 px; uniform vec3 screen; uniform vec4 pane; uniform float glowOn, black, day, wide, sharp;
vec3 film(vec3 x) { x *= .92; vec3 a = clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); float l = lum(x), m = clamp((l * (2.51 * l + .03)) / (l * (2.43 * l + .59) + .14), 0., 1.); vec3 b = x * (m / max(l, 1e-4)); b = mix(b, vec3(1.), smoothstep(1., 1.7, max(b.r, max(b.g, b.b)))); return clamp(mix(a, b, .42), 0., 1.); }
void main() {
#ifdef PANE
  vec2 at = uv * screen.xy, q = abs(at - pane.xy) - pane.zw + screen.z; float e = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - screen.z; if (e > 0.) discard; vec2 f = 1. / vec2(textureSize(frost, 0)); vec3 c = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture(frost, uv + vec2(x, y) * f).rgb * float((2 - abs(x)) * (2 - abs(y))) / 16.;
#else
  vec3 c = texture(map, uv).rgb; if (sharp > 0.) { vec3 n = texture(map, uv + vec2(0., px.y)).rgb, s = texture(map, uv - vec2(0., px.y)).rgb, e = texture(map, uv + vec2(px.x, 0.)).rgb, w = texture(map, uv - vec2(px.x, 0.)).rgb, lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w))); c = clamp(c + (c * 4. - n - s - e - w) * sharp, lo, hi); }
  c += texture(glow, uv).rgb * glowOn;
#endif
  vec2 v = (uv - .5) * vec2(min(wide, 1.6), 1.); c *= 1. - .24 * smoothstep(.25, 1.1, dot(v, v) * 1.5); c = film(max(c, 0.)); c = pow(c, vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .12); c *= 1. - black; c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 200.; O = vec4(c, 1.); }`;
export function createLens(renderer, U, float) {
  const type = float ? THREE.HalfFloatType : THREE.UnsignedByteType, cam = new THREE.Camera(), room = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; room.add(quad); const run = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(room, cam); }, target = (w, h, more) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...more });
  const down = make(FULL, DOWN, { map: val(null), px: val(new THREE.Vector2()), first: val(0) }), up = make(FULL, UP, { map: val(null), own: val(null), px: val(new THREE.Vector2()), k: val(.9) }), u = { ...U, map: val(null), glow: val(null), frost: val(null), px: val(new THREE.Vector2()), screen: val(new THREE.Vector3()), pane: val(new THREE.Vector4()), glowOn: val(.06), black: val(0), day: val(0), wide: val(1.6), sharp: val(0) }, last = make(FULL, LAST, u), pane = make(FULL, LAST, u, { defines: { PANE: 1 } }); let main = null, downs = [], ups = [];
  return {
    get main() { return main; }, materials: [down, up, last, pane],
    size(w, h) { if (main && main.width === w && main.height === h) return; for (const t of [main, ...downs, ...ups]) t?.dispose(); main = target(w, h, { depthBuffer: true }); downs = []; ups = []; for (let k = 1; k <= 7; k++) { downs.push(target(w >> k, h >> k)); if (k < 7) ups.push(target(w >> k, h >> k)); } },
    show({ panes = [], width, height, ratio, black = 0, glow = .06, sharp = 0 }) {
      renderer.autoClear = false; let from = main; downs.forEach((t, i) => { down.uniforms.map.value = from.texture; down.uniforms.px.value.set(1 / from.width, 1 / from.height); down.uniforms.first.value = i ? 0 : 1; run(down, t); from = t; });
      from = downs.at(-1); for (let i = ups.length - 1; i >= 0; i--) { up.uniforms.map.value = from.texture; up.uniforms.own.value = downs[i].texture; up.uniforms.px.value.set(1 / from.width, 1 / from.height); up.uniforms.k.value = .92; run(up, ups[i]); from = ups[i]; }
      u.map.value = main.texture; u.glow.value = ups[0].texture; u.frost.value = downs[3].texture; u.px.value.set(1 / main.width, 1 / main.height); u.wide.value = width / height; u.black.value = black; u.glowOn.value = glow; u.sharp.value = sharp; run(last, null);
      if (panes.length) { renderer.setScissorTest(true); for (const p of panes) { renderer.setScissor(p.x, height - p.y - p.h, p.w, p.h); u.screen.value.set(width, height, Math.min(p.r, p.w / 2, p.h / 2)); u.pane.value.set(p.x + p.w / 2, height - p.y - p.h / 2, p.w / 2, p.h / 2); run(pane, null); } renderer.setScissorTest(false); } renderer.autoClear = true;
    },
  };
}
