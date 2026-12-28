/* Pieces shared by all shaders. Every body is a flat card with a ball worked out exactly in each pixel, so edges are always smooth and there is nothing to load. */
import * as THREE from 'three';
export const val = value => ({ value });
export const HEAD = `precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DArray; precision highp samplerCube;
#define PI 3.14159265359
uniform mat4 VP; uniform float pix; uniform float time;
float sat(float x) { return clamp(x, 0., 1.); } float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); } vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }
float logz(float km) { return clamp((log2(km + 1e-3) + 10.) / 100., 0., 1.); }
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
uvec3 pcg(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 hash3(vec3 p) { return vec3(pcg(uvec3(ivec3(floor(p)) + 32768))) / 4294967295.; }
`;
/* slow but smooth noise, only for things that are painted once */
export const NOISE = `
float gn(vec3 p) { vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.); float r = 0.; for (int k = 0; k < 8; k++) { vec3 o = vec3(k & 1, (k >> 1) & 1, k >> 2), g = hash3(i + o) * 2. - 1.; vec3 w = mix(1. - u, u, o); r += w.x * w.y * w.z * dot(g, f - o); } return r * 1.25; }
float fbm(vec3 p, int n) { float a = .5, s = 0.; for (int i = 0; i < n; i++) { s += a * gn(p); p = p * 2.03 + 17.3; a *= .5; } return s; }
float ridge(vec3 p, int n) { float a = .5, s = 0., w = 1.; for (int i = 0; i < n; i++) { float q = 1. - abs(gn(p)) * 1.9; q *= q; s += q * a * w; w = sat(q * 1.4); p = p * 2.07 + 9.1; a *= .5; } return s; }
`;
/* quick noise out of a small block of numbers: x and y smooth at two sizes, z cells, w several sizes added up. All between -1 and 1 */
export const QUICK = `uniform sampler3D dice; vec4 dn(vec3 p) { return texture(dice, p) * 2. - 1.; }`;
export const VERT = `
in vec3 position; uniform vec3 uC; uniform float uRb; out vec3 vR; uniform vec4 lens;
uniform mat3 VIEW_INV;
void main() { float c = length(uC); if (c < uRb * 1.25) { gl_Position = vec4(position.xy, 0., 1.); vR = VIEW_INV * vec3((position.xy + lens.zw) * lens.xy, -1.); return; }
  vec3 z = uC / c, x = normalize(cross(abs(z.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.), z)), y = cross(z, x); float h = c - uRb * uRb / c, s = uRb * sqrt(1. - uRb * uRb / (c * c)) * 1.01 + pix * h * 1.5; vR = z * h + (x * position.x + y * position.y) * s; gl_Position = VP * vec4(vR, 1.); gl_Position.z = 0.; }`;
export const card = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; })();
/* light goes on top of what is behind it: colour already multiplied by how solid it is */
export const over = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
export const plus = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation };
export const make = (vertexShader, fragmentShader, uniforms, more = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: HEAD + vertexShader, fragmentShader: HEAD + 'out vec4 O;\n' + fragmentShader, uniforms, toneMapped: false, side: THREE.DoubleSide, depthTest: false, depthWrite: false, ...more });
