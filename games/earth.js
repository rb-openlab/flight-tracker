/* The Earth for the games, at true size in metres. It is separate from the flight tracker and shares no code with it at run time.
   Ground: Sentinel-2 imagery over real terrain, with streets, parks and water painted sharply near the player. Buildings, lamps and places: OpenStreetMap.
   Everything is drawn relative to a moving origin near the player, so close things stay steady. */
import * as THREE from 'three';
import { landAt, styleOf } from './lands.js';
import { createFinish } from './finish.js';
import { R, rad, clamp, smooth, TILE_LON, TILE_LAT, tileX, tileY, ball, metres, sample, level, facet, CELLS, FINE, PLAIN, WATER, seeded } from './geo.js';
export { seeded };
export { R, rad, clamp, smooth };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const onGlobe = (lat, lon) => V(...ball(lat, lon));
export const latLon = n => { const l = n.length(); return [Math.asin(clamp(n.y / l, -1, 1)) / rad, Math.atan2(-n.z, n.x) / rad]; };
export const frameAt = up => { const e = V(0, 1, 0).cross(up).normalize(); return [e, up.clone().cross(e)]; };       // east, north
export const distance = (a, b) => { const s = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(s))); };
export const bearing = (a, b) => { const y = Math.sin((b.lon - a.lon) * rad) * Math.cos(b.lat * rad); return (Math.atan2(y, Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lon - a.lon) * rad)) / rad + 360) % 360; };

export function skyAt(ms) {
  const n = ms / 86400000 + 2440587.5 - 2451545, T = n / 36525, e = (23.439 - .0130 * T) * rad, S = d => Math.sin(d * rad);
  const over = (lon, lat) => { const l = lon * rad, b = lat * rad, ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l)) / rad, dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l)) / rad; return onGlobe(dec, ra - (280.46062 + 360.98564737 * n) % 360); };
  const g = 357.528 + .9856003 * n, sun = over(280.46 + .9856474 * n + 1.915 * S(g) + .02 * S(2 * g), 0);
  const moon = over(218.32 + 481267.881 * T + 6.29 * S(135 + 477198.87 * T) - 1.27 * S(259.3 - 413335.36 * T) + .66 * S(235.7 + 890534.22 * T) + .21 * S(269.9 + 954397.74 * T) - .19 * S(357.5 + 35999.05 * T) - .11 * S(186.5 + 966404.03 * T), 5.13 * S(93.3 + 483202.02 * T) + .28 * S(228.2 + 960400.89 * T) - .28 * S(318.3 + 6003.15 * T) - .17 * S(217.6 - 407332.21 * T));
  return { sun, moon, moonlit: (1 - sun.dot(moon)) / 2 };
}
/* the moment today (local solar time) when the Sun stands where a chosen time of day wants it */
export function momentFor(kind, lat, lon, now = Date.now()) {
  if (kind === 'live') return now;
  const up = onGlobe(lat, lon), want = { day: .8, sunset: .06, night: -.6 }[kind]; let best = now, score = 1e9;
  for (let q = 0; q < 96; q++) { const t = now + q * 900000, s = skyAt(t).sun.dot(up), later = skyAt(t + 900000).sun.dot(up), d = Math.abs(s - want) + (kind === 'sunset' && later > s ? 2 : 0); if (d < score) { score = d; best = t; } } return best;
}

/* ───────── Shared light. Lengths inside the shaders are kilometres for air, metres for detail ───────── */
export const LIGHT = /* glsl */`
  #include <packing>
  uniform vec3 sun, moon, cam; uniform float moonlit, high, murk, shade, time; uniform sampler2D shadowMap, scanMap; uniform mat4 shadowMat, scanMat; uniform float scanOn; uniform mat3 toWorld; uniform float probing, wetness, snowy, fog, over, flash, beam, raining; uniform vec3 beamAt, beamTo;      // over: km above the ground; fog: how much light one km of it takes. scanOn: 1 a photographed city brings its houses, 2 it brings everything
  vec3 scanned(vec3 view) { vec2 q = (scanMat * vec4(view, 1.)).xy, e = min(q, 1. - q); return min(e.x, e.y) < 0. ? vec3(scanOn > 1.5 ? 1. : 0., 1., 0.) : texture2D(scanMap, q).rgb; }      // r: the scan has houses here, g: the footprint of a house
  float dayAt(float s) { return smoothstep(-.13, .09, s); }
  vec3 horizonLight(float s, float toward) {
    vec3 c = mix(vec3(.07,.10,.27), vec3(.78,.875,.955), dayAt(s)); float dusk = exp(-pow((s - .005) / .11, 2.)) * toward * (1. - shade * .7);
    c = mix(c, vec3(1., .64, .40), min(1., dusk * 1.05)); return mix(c, vec3(dot(c, vec3(.33))) * vec3(.92, .96, 1.), shade * .6) * (1. - shade * .16);
  }
  float towardSun(vec3 up, vec3 dir) { vec3 a = normalize(dir - up * dot(dir, up) + 1e-5), b = normalize(sun - up * dot(sun, up) + 1e-5); return .22 + .78 * pow(dot(a, b) * .5 + .5, 2.); }
  float moonOn(vec3 n) { return moonlit * smoothstep(-.02, .35, dot(n, moon)); }
  vec3 air(vec3 c, vec3 up, vec3 dir, float km) { float h = max(high, .02), o = max(over, .002), tau = km * 8. * (1. - exp(-h / 8.)) / h / 78. * murk + km * fog * .3 * (1. - exp(-o / .3)) / o; c *= 1. + flash * 5.; return mix(c, horizonLight(dot(up, sun), towardSun(normalize(cam), dir)) * (1. + flash * 2.), 1. - exp(-tau)); }
  /* headlamps: at and n in world axes, at measured from the eye. A dipped beam: bright and wide below, dark above */
  vec3 beams(vec3 at, vec3 n) { if (beam <= 0.) return vec3(0.); vec3 d = at - beamAt; float l = length(d); d /= l; vec3 up = normalize(cam), side = normalize(cross(beamTo, up)); float ahead = dot(d, beamTo), x = dot(d, side) / max(ahead, .01), y = dot(d, up) / max(ahead, .01); if (ahead <= 0.) return vec3(0.); float cone = exp(-x * x * 5.5) * smoothstep(.035, -.02, y) * smoothstep(-.75, -.12, y) + .05 * exp(-x * x * 3.); return vec3(1., .93, .80) * beam * cone * (.35 + .65 * abs(dot(n, d))) * 46. / (l * l * .55 + 26.); }
  float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1,0)), f.x), mix(hash2(i + vec2(0,1)), hash2(i + 1.), f.x), f.y); }
  float shadowed(vec3 view) {                                  // 1 in the light, 0 in shadow
    vec4 q = shadowMat * vec4(view, 1.); vec3 p = q.xyz / q.w; vec2 e = min(p.xy, 1. - p.xy); float edge = smoothstep(0., .06, min(e.x, e.y)); if (edge <= 0. || p.z > 1.) return 1.;
    float sum = 0.; vec2 o = p.xy * 2048. - .5, i0 = floor(o), f = o - i0; for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) { vec2 k = vec2(i, j), w = clamp(2. - abs(k - f), 0., 1.); sum += w.x * w.y * step(p.z - .0007, unpackRGBAToDepth(texture2D(shadowMap, (i0 + k + .5) / 2048.))); }
    return mix(1., sum / 9., edge);
  }`;
const image = (url, opts) => fetch(url, { signal: AbortSignal.timeout(25000) }).then(r => { if (!r.ok) throw new Error(`${r.status} for ${url}`); return r.blob(); }).then(b => createImageBitmap(b, opts));
const flat = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };

const heights = new Map(), decoder = new OffscreenCanvas(256, 256).getContext('2d', { willReadFrequently: true });
const seas = new Map();                                       // the free height data has false hills on the sea; these masks (one for each street tile) flatten it
function calm(h, z, x, y, m) {
  const k = 14 - z; if (k < 1 || k > 7 || m.x >> k !== x || m.y >> k !== y || !h.data) return false; const n = 256 >> k, ox = (m.x - (x << k)) * n, oy = (m.y - (y << k)) * n, s = 128 / n; let changed = false;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (m.sea[Math.floor((j + .5) * s) * 128 + Math.floor((i + .5) * s)]) { const q = (oy + j) * 256 + ox + i; if (h.data[q] > -.5) { if (h.data[q] > 0) changed = true; h.data[q] = -.5; } } return changed;
}
function heightTile(z, x, y) {
  const key = `${z}/${x}/${y}`; let h = heights.get(key);
  if (!h) {
    h = { data: null }; heights.set(key, h);
    h.ready = image(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${key}.png`, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).then(bmp => {
      decoder.drawImage(bmp, 0, 0); const px = decoder.getImageData(0, 0, 256, 256).data, out = new Float32Array(65536); for (let i = 0; i < 65536; i++) out[i] = px[i * 4] * 256 + px[i * 4 + 1] + px[i * 4 + 2] / 256 - 32768; h.data = out; seas.forEach(m => calm(h, z, x, y, m));
    }).catch(() => { h.data = new Float32Array(65536); });
    if (heights.size > 300) heights.delete(heights.keys().next().value);
  }
  return h;
}

/* Photographs of real surfaces (Poly Haven, CC0), one sheet of twelve squares. Colours are stored around a middle grey, so the map's own colour of a street, lawn or wall still counts */
const SURFACES = 12, SHEET = 512;
async function surfaces(arrays) {
  await Promise.all(arrays.map(async ([name, tex]) => { const bmp = await image(new URL(`./surfaces/${name}.jpg`, import.meta.url).href, { colorSpaceConversion: 'none' }), c = document.createElement('canvas'); c.width = SHEET; c.height = SHEET * SURFACES; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0); tex.image = { data: new Uint8Array(g.getImageData(0, 0, SHEET, SHEET * SURFACES).data.buffer), width: SHEET, height: SHEET, depth: SURFACES }; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8; tex.needsUpdate = true; }));
}
const PHOTO = /* glsl */`
  uniform sampler2DArray skin, relief; uniform float photo;
  /* colour of a surface around 1, and its shape: slope east, slope north, roughness. A second, turned and larger copy hides the repeats */
  void surface(vec2 g, float layer, float size, out vec3 tint, out vec3 shape) {
    vec2 a = g / size, b = mat2(.8, .6, -.6, .8) * g / (size * 2.7) + .37; float k = smoothstep(.35, .65, noise(g / (size * 1.9)));
    tint = mix(texture(skin, vec3(a, layer)).rgb, texture(skin, vec3(b, layer)).rgb, k * .6) * 2.217; shape = texture(relief, vec3(a, layer)).rgb; shape.xy = (shape.xy * 2. - 1.) * (1. - k * .4);
  }
  void laid(vec2 g, float layer, float size, out vec3 tint, out vec3 shape) { vec2 a = g / size; tint = texture(skin, vec3(a, layer)).rgb * 2.217 * (.9 + .2 * noise(g / (size * 3.1))); shape = texture(relief, vec3(a, layer)).rgb; shape.xy = shape.xy * 2. - 1.; }      // bricks, blocks and tiles stay in their rows`;

/* airports: { ICAO: [iata, city, country, lat, lon, elevation, [[lat, lon, lat, lon, width, name, name]]] } */
export function createEarth({ canvas, airports = {}, spans = [700, 6000], onProblem = console.warn }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }), small = Math.min(innerWidth, innerHeight) < 600;
  renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .95; renderer.debug.checkShaderErrors = false;      // asking for errors makes the page wait for the graphics card
  /* prepares something for the graphics card before it is shown, one thing after another and one picture per frame, so that nothing stutters when it appears */
  /* a shader that has been built once stays: streets come and go, and building it again would stop the picture */
  { const list = renderer.info.programs, push = list.push; list.push = function (...p) { p.forEach(x => { x.usedTimes++; }); return push.apply(list, p); }; } const kept = new Set(), scrap = m => { const k = m.vertexShader + m.fragmentShader; if (m.isShaderMaterial && !kept.has(k)) { kept.add(k); return; } m.dispose(); };
  /* one shadow material for each sort of thing, so none has to change its sort while drawing */
  const SHADOWS = {}, shadowFor = m => { const t = [m.material].flat()[0]; if (!m.castShadow || m.customDepthMaterial || !t || t.alphaTest > 0 || t.displacementMap) return; const side = t.shadowSide ?? [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide][t.side], k = `${side}${!!m.isSkinnedMesh}${!!m.isInstancedMesh}${!!m.instanceColor}`; m.customDepthMaterial = SHADOWS[k] ??= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side }); };
  const breathe = () => new Promise(ok => setTimeout(ok, 18)), warmed = new WeakSet(); let queue = Promise.resolve(); const warm = o => queue = queue.then(async () => { const maps = new Set(); o.traverse(m => { for (const t of [m.material].flat()) if (t) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) if (t[k]?.image && !warmed.has(t[k])) maps.add(t[k]); }); for (const t of maps) { warmed.add(t); renderer.initTexture(t); await breathe(); } { const was = renderer.getRenderTarget(); renderer.setRenderTarget(finish.target); const ready = renderer.compileAsync(o, camera, scene), swap = []; o.traverse(m => { if (m.isMesh) { shadowFor(m); if (m.castShadow && m.customDepthMaterial) { swap.push([m, m.material]); m.material = m.customDepthMaterial; } } }); let dark = null; if (swap.length && lamp.shadow.map) { renderer.setRenderTarget(lamp.shadow.map); dark = renderer.compileAsync(o, camera, scene); } swap.forEach(([m, t]) => { m.material = t; }); renderer.setRenderTarget(was); await ready; await dark; } await breathe(); }).catch(e => { console.warn('Preparing', e.message); });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .1, 4e5), eye = V(2 * R), origin = V(2 * R), white = flat(255, 255, 255), dark = flat(0, 0, 0);
  const S = { sun: { value: V(1) }, moon: { value: V(0, 1) }, moonlit: { value: 0 }, cam: { value: V(1) }, high: { value: 1 }, murk: { value: 1 }, shade: { value: 0 }, time: { value: 0 }, shadowMap: { value: white }, shadowMat: { value: new THREE.Matrix4() }, scanMap: { value: dark }, scanMat: { value: new THREE.Matrix4() }, scanFrom: { value: new THREE.Matrix4() }, scanOn: { value: 0 }, toWorld: { value: new THREE.Matrix3() }, wetness: { value: 0 }, probing: { value: 0 }, landA: { value: new THREE.Vector4(.46, 0, 0, .3) }, landB: { value: new THREE.Vector4(.45, 0, 0, 0) }, clayA: { value: new THREE.Vector3(.46, .24, .17) }, clayB: { value: new THREE.Vector3(.36, .22, .17) }, snowy: { value: 0 }, fog: { value: 0 }, over: { value: 1 }, flash: { value: 0 }, raining: { value: 0 }, beam: { value: 0 }, beamAt: { value: V() }, beamTo: { value: V(0, 0, 1) } };
  const placed = new Set(), put = (obj, at) => { obj.userData.at = at; obj.position.copy(at).sub(origin); obj.updateMatrixWorld(true); placed.add(obj); };
  const blank = v => { const t = new THREE.DataArrayTexture(new Uint8Array(4 * SURFACES).fill(v), 1, 1, SURFACES); t.needsUpdate = true; return t; }; Object.assign(S, { skin: { value: blank(115) }, relief: { value: blank(128) }, photo: { value: 0 } });
  { const pair = [new THREE.DataArrayTexture(), new THREE.DataArrayTexture()]; surfaces([['colour', pair[0]], ['shape', pair[1]]]).then(() => { S.skin.value = pair[0]; S.relief.value = pair[1]; S.photo.value = 1; }).catch(e => console.warn('Surfaces', e.message)); }
  const fresh = n => ({ ...S, ...n });

  /* Sky */
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: fresh({ moonDir: { value: V(0, 1) } }),
    vertexShader: `varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position.z = 0.; }`,
    fragmentShader: LIGHT + /* glsl */`
      varying vec3 dir; uniform vec3 moonDir; float hash(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main() {
        vec3 d = normalize(dir), up = normalize(cam); float r = length(cam), dip = acos(min(1., 1. / r)), above = max(0., asin(clamp(dot(d, up), -1., 1.)) + dip), space = smoothstep(14., 60., high);
        vec3 az = normalize(d - up * dot(d, up) + 1e-5), ground = up * cos(dip) + az * sin(dip); float s = dot(ground, sun), day = smoothstep(-.12, .10, dot(up, sun)), toward = towardSun(up, az), open = 1. - shade;
        vec3 zenith = mix(vec3(.022, .038, .145) + moonOn(up) * vec3(.02, .03, .06), mix(vec3(.26, .50, .86), vec3(.05, .10, .30), space), day); zenith = mix(zenith, mix(vec3(.05, .06, .10), vec3(.60, .66, .73), day), shade * .85);
        vec3 c = mix(zenith, horizonLight(s, toward), exp(-above * mix(mix(26., 4.2, day), 30., space) / (1. + (murk - 1.) * .25))); float dusk = exp(-pow((s + .02) / .13, 2.)) * toward * (1. - day * .75) * open;
        c += (vec3(.34, .20, .50) * exp(-above * 15.) * .8 + vec3(1., .74, .46) * exp(-above * 60.) * .28) * dusk; vec3 cell = floor(d * 260.), f = fract(d * 260.) - .5;
        c += step(.993, hash(cell)) * smoothstep(.3, 0., length(f)) * (1. - day) * smoothstep(.04, .3, above) * .8 * open;
        if (above > 0.) { float a = acos(clamp(dot(d, sun), -1., 1.)); vec3 tone = mix(vec3(1., .62, .32), vec3(1., .97, .90), smoothstep(-.02, .3, dot(up, sun)));
          c += tone * (smoothstep(.0085, .0070, a) * 1.4 + exp(-a * 26.) * .42 + exp(-a * 5.) * .13) * open; float m = acos(clamp(dot(d, moonDir), -1., 1.)), size = .009;
          if (m < size) { vec3 x = normalize(cross(moonDir, vec3(0., 1., .01))), y = cross(x, moonDir); vec2 q = vec2(dot(d, x), dot(d, y)) / sin(size); float z = sqrt(max(0., 1. - dot(q, q))); vec3 n = x * q.x + y * q.y - moonDir * z; float lit = smoothstep(-.04, .22, dot(n, sun)), sea = .74 + .26 * smoothstep(.35, .62, noise(q * 2.4 + 7.)); c = mix(c, max(c, mix(c, vec3(.98, .96, .90) * sea, .06 + .94 * lit)), smoothstep(size, size * .94, m) * open); }
          c += vec3(.55, .62, .80) * exp(-m * 26.) * .22 * moonlit * (1. - day) * open; }
        c = mix(c, horizonLight(s, toward), 1. - exp(-fog * .3 * exp(-over / .3) / max(sin(above), .02))); c += vec3(.62, .68, .85) * flash * (.25 + .75 * shade) * (.35 + .65 * exp(-above * 2.));
        gl_FragColor = vec4(c, 1.); if (probing > .5) gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.), vec3(2.2));
      }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), skyMat), skyScene = new THREE.Scene(); sky.frustumCulled = false; skyScene.add(sky);

  /* ── Ground ── */
  const N = CELLS, near = { box: V(), tex: { value: dark }, glow: { value: dark }, on: { value: 0 } }, wide = { tex: { value: dark }, on: { value: 0 } };
  const groundVertex = `attribute float h; attribute vec3 lay; varying vec2 u; varying vec3 up, n, view; varying float height; uniform vec3 centre; uniform float scanOn; uniform mat4 scanMat; void main() { u = uv; height = h; up = normalize(centre + position); n = lay; vec4 p = modelViewMatrix * vec4(position, 1.); if (scanOn > 1.5) { vec2 q = abs((scanMat * vec4(p.xyz, 1.)).xy - .5); p.xyz -= normalMatrix * up * 16. * smoothstep(.46, .53, max(q.x, q.y)); } view = p.xyz; gl_Position = projectionMatrix * p; }`;
  const groundFragment = LIGHT + PHOTO + /* glsl */`
    varying vec2 u; varying vec3 up, n, view; varying float height; uniform sampler2D map, night, nearMap, wideMap, glowMap; uniform vec4 nightBox, mapBox; uniform vec3 nearBox, wideBox, grit; uniform float nearOn, wideOn; uniform vec4 gone;
    vec3 pick(vec2 p, sampler2D t) { return texture2D(t, p).rgb; }
    vec3 clean(vec2 p) { vec2 z = vec2(textureSize(nearMap, 0)), i = floor(p * z - .5), f = p * z - .5 - i, w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w3 = f * f * f / 6., w2 = 1. - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3; vec2 a = (i - .5 + w1 / g0) / z + .0 , b = (i + 1.5 + w3 / g1) / z; return (textureLod(nearMap, vec2(a.x, a.y), 0.).rgb * g0.x + textureLod(nearMap, vec2(b.x, a.y), 0.).rgb * g1.x) * g0.y + (textureLod(nearMap, vec2(a.x, b.y), 0.).rgb * g0.x + textureLod(nearMap, vec2(b.x, b.y), 0.).rgb * g1.x) * g1.y; }
    void main() {
      if ((u.x < .5 ? (u.y > .5 ? gone.x : gone.z) : (u.y > .5 ? gone.y : gone.w)) > .5) discard;                      // a finer tile covers this quarter
      float m = length(view), dist = m / 1000.; vec3 dir = toWorld * (view / m), land = texture2D(map, mapBox.xy + u * mapBox.zw).rgb; vec2 g = vec2(u.x, 1. - u.y) * grit.x + grit.yz;       // g: metres over the ground
      float close = 1. - smoothstep(60., 900., m), fine = 1. - smoothstep(8., 60., m);
      float s = dot(up, sun), day = smoothstep(-.10, .12, s), water = smoothstep(.02, .10, land.b - land.r) * smoothstep(.40, .22, land.g) * step(height, 30.), deep = (1. - smoothstep(-45., -6., height)) * smoothstep(-.12, -.04, land.b - land.r); water = max(water, deep);
      /* what this spot is made of: r road, g path, b grass, r+g sand, all three water */
      vec2 a = vec2(u.x, 1. - u.y) * nearBox.x + nearBox.yz, b = vec2(u.x, 1. - u.y) * wideBox.x + wideBox.yz; vec2 ea = min(a, 1. - a), eb = min(b, 1. - b); float ia = smoothstep(0., .03, min(ea.x, ea.y)) * nearOn, ib = smoothstep(0., .08, min(eb.x, eb.y)) * wideOn, known = max(ia, ib), lamps = 0., corner = 0.; vec3 tint, shape, bump = vec3(0.); float skinNear = photo * (1. - smoothstep(90., 420., m));
      float town = 0., street = 0., pave = 0., green = 0., sand = 0., wet = 0., kerb = 0.;
      if (known > 0.) {
        vec3 q = mix(pick(b, wideMap), clean(a), ia), soft = texture2D(nearMap, a, 2.2).rgb; vec3 w = clamp(fwidth(q) * .8, .02, .5), c = smoothstep(.5 - w, .5 + w, q);
        wet = min(c.r, min(c.g, c.b)); sand = min(c.r, c.g) * (1. - wet); street = c.r * (1. - max(wet, sand)); pave = c.g * (1. - max(wet, sand)); green = c.b * (1. - wet); kerb = pave * smoothstep(.20, .34, soft.r) * ia; vec3 spots = pick(a, glowMap); town = smoothstep(.12, .5, spots.b) * ia; lamps = spots.r * ia; corner = min(1., spots.g * 1.5) * ia * (1. - wet);
        vec3 mean = land; float rough = noise(g / 1.7) * .5 + noise(g / 7.) * .5, speck = noise(g * 9.) * .5 + noise(g * 31.) * .5;
        vec3 tar = vec3(.235, .238, .247) * (.86 + .2 * rough) * mix(1., .8 + .4 * speck, fine); tar *= 1. - .22 * smoothstep(.035, .0, abs(noise(g / 5.) - .5)) * fine;
        vec2 slab = g / vec2(.9, .6); slab.x += step(1., mod(slab.y, 2.)) * .5; vec2 j = abs(fract(slab) - .5); float seam = smoothstep(.46, .49, max(j.x, j.y)) * fine; vec3 stone = vec3(.60, .585, .56) * (.86 + .12 * rough + .12 * hash2(floor(slab)) * fine) * (1. - seam * .3) * mix(1., .92 + .16 * speck, fine); stone = mix(stone, vec3(.74), kerb * .8);
        vec3 lawn = mix(vec3(.20, .33, .11), vec3(.34, .44, .17), noise(g / 13.) * .6 + rough * .4); lawn = mix(lawn, mean * vec3(.95, 1.1, .8), .35) * mix(1., .62 + .7 * speck, fine * .9 + .1); vec3 beach = vec3(.80, .71, .53) * (.88 + .14 * rough) * mix(1., .9 + .2 * speck, fine);
        if (skinNear > .01) {                                    // near the player the drawn patterns give way to photographs of the same material
          if (street > .02) { surface(g, noise(g / 23.) > .55 ? 11. : 0., 4., tint, shape); tar = mix(tar, vec3(.262, .264, .272) * tint * (.92 + .16 * rough), skinNear); bump += shape * street; }
          if (pave > .02) { laid(g, 1., 2.4, tint, shape); vec3 flag = mix(vec3(.56, .55, .53), vec3(.70, .69, .67), kerb * .8) * tint * (.94 + .1 * rough); stone = mix(stone, flag, skinNear); bump += shape * pave; }
          if (green > .02) { surface(g, 2., 2., tint, shape); lawn = mix(lawn, lawn * mix(vec3(1.), tint, .95) * 1.12, skinNear); bump += shape * green; }
          if (sand > .02) { surface(g, 3., 1.5, tint, shape); beach = mix(beach, vec3(.80, .71, .53) * tint, skinNear); bump += shape * sand; }
        }
        float cover = smoothstep(4500., 1200., m) * known, yard = town * (1. - max(max(street, pave), max(green, max(wet, sand)))); if (yard > .02) { vec3 floor_ = vec3(.40, .395, .385) * (.88 + .2 * rough) * (1. - .20 * smoothstep(.55, .75, noise(g / 3.1))); if (skinNear > .01) { laid(g, 7., 3.1, tint, shape); floor_ = mix(floor_, vec3(.42, .415, .40) * tint * (.88 + .2 * rough), skinNear); bump += shape * yard * .6; } vec2 joint = abs(fract(g / vec2(2.4, 2.4)) - .5); floor_ *= 1. - .22 * smoothstep(.488, .497, max(joint.x, joint.y)) * fine; land = mix(land, floor_, yard * cover * .94); } land = mix(land, lawn, green * cover * .8); land = mix(land, beach, sand * cover * .75); land = mix(land, stone, pave * cover * .92); land = mix(land, tar, street * cover * .94);
        water = mix(water, wet, known); deep *= 1. - known * (1. - wet);
      }
      float bare = (1. - max(max(street, pave), max(water, sand))) * (1. - town * (1. - green)); land *= 1. + close * bare * ((noise(g / 2.5) - .5) * .20 + (noise(g / 9.) - .5) * .22 + (noise(g / 31.) - .5) * .16) + bare * fine * (noise(g * 7.) - .5) * .35;
      if (skinNear > .01 && bare - green > .05) { bool soil = land.g < land.r * 1.04; surface(g, soil ? 4. : 2., soil ? 3. : 2., tint, shape); land *= mix(vec3(1.), tint, skinNear * (bare - green) * .8); bump += shape * (bare - green); }
      vec3 east = normalize(cross(vec3(0., 1., 0.), up)); bump.xy *= skinNear * (1. - smoothstep(12., 70., m));
      vec3 face = normalize(mix(n, up, water) + (east * bump.x + cross(up, east) * bump.y) * .9); float lightly = shadowed(view) * (1. - shade * .85), sunny = max(dot(face, sun), 0.) * lightly;
      /* rain darkens stone and tar and leaves puddles; snow lies on what is flat, and less where people walk and drive */
      float hard = max(street, pave), soak = wetness * (1. - water) * (1. - smoothstep(4000., 14000., m)), pool = soak * hard * smoothstep(.54, .68, noise(g / 3.4) * .65 + noise(g / 1.1) * .35 + (wetness - .7) * .25); land *= mix(1., .60, soak * hard) * mix(1., .86, soak * (1. - hard)); land *= mix(1., .58, pool);
      float white = snowy * (1. - water) * smoothstep(.45, .8, dot(n, up)) * (1. - smoothstep(20., 70., dist)) * (1. - .62 * street * (.7 + .5 * noise(g / 1.3))) * (1. - .35 * pave); white = smoothstep(.12, .6, white * (.65 + .7 * noise(g / 2.1))); land = mix(land, vec3(.86, .89, .94) * (.93 + .1 * noise(g * 3.)), white * min(1., snowy * 1.6));
      vec3 base = mix(pow(land, vec3(.80)) * 1.12, mix(vec3(.055, .16, .27) + land * .35, vec3(.07, .205, .34), deep), water), lit = base * (vec3(.42, .47, .55) * (1. + shade * .35) + vec3(1., .95, .86) * mix(vec3(1., .72, .5), vec3(1.), smoothstep(0., .3, s)) * (.25 * (1. - shade) * (.35 + .65 * lightly) + .85 * sqrt(sunny)) * mix(1., .66, smoothstep(.35, .95, s)) * smoothstep(-.05, .15, s)); lit *= 1. - corner * .42; lit = 1.32 * lit / (1. + .42 * lit);
      vec3 ripple = up; if (water > 0.) { float k = 1. - smoothstep(200., 6000., m); vec2 f = vec2(noise(g / 2.2 + time * .7) + .5 * noise(g * 1.9 - time * 1.1), noise(g / 2.2 + 31. - time * .6) + .5 * noise(g * 1.9 + 17. + time)) - .75; vec3 e = normalize(cross(vec3(0., 1., 0.), up)); ripple = normalize(up + (e * f.x + cross(up, e) * f.y) * .16 * k); }
      vec3 mirror = reflect(dir, ripple); float fres = pow(1. - max(dot(-dir, ripple), 0.), 5.);
      lit += water * (vec3(1., .86, .66) * (pow(max(dot(mirror, sun), 0.), 90.) * .9 + pow(max(dot(mirror, sun), 0.), 12.) * .16) * lightly + horizonLight(s, .4) * (.04 + fres * .55));
      float glow = smoothstep(.20, .92, dot(texture2D(night, nightBox.xy + u * nightBox.zw).rgb, vec3(.4, .4, .2))), mo = moonOn(up);
      vec3 black = base * (vec3(.10, .135, .25) + vec3(.26, .32, .46) * mo * (.4 + .6 * max(dot(face, moon), 0.))) + vec3(.012, .019, .055); black += water * (vec3(.55, .62, .75) * pow(max(dot(mirror, moon), 0.), 60.) * mo * .6 + horizonLight(s, .4) * fres * .5);
      float low = 1. - smoothstep(1., 9., high); glow *= mix(1., .16 + .3 * smoothstep(4., 40., dist), low); glow *= mix(1., .10 + .62 * smoothstep(.16, .58, dot(land, vec3(.34, .33, .33))), smoothstep(1., 5., high)); glow *= (1. - .85 * water) * (1. - known * (1. - smoothstep(1500., 5000., m)));
      black += (vec3(1., .66, .32) * glow * 1.15 + vec3(1., .9, .7) * glow * glow * .6) * mix(1., .4, close); black += base * vec3(1.9, 1.35, .82) * lamps * 1.25 + vec3(1., .66, .33) * street * smoothstep(300., 1500., m) * known * (.10 + .30 * noise(g / 24.));
      vec3 seen = mix(black, lit, day); seen += base * beams(dir * m, face);
      if (soak * hard > .01) { vec2 c2 = g * 3.2, i2 = floor(c2); float born = fract(time * 1.3 + hash2(i2)), away = length(fract(c2) - .5 - (vec2(hash2(i2 + 7.), hash2(i2 + 13.)) - .5) * .5), ring = raining * fine * step(hash2(i2 + floor(time * 1.3 + hash2(i2))), .25 + raining * .5) * sin((away - born * .45) * 60.) * smoothstep(.09, 0., abs(away - born * .45)) * (1. - born);
        vec3 wetFace = normalize(mix(face, up, .55 + .45 * pool) + (east + cross(up, east)) * (ring * .10 + (noise(g * 2.3) - .5) * .05)), back = reflect(dir, wetFace); float graze = pow(1. - max(dot(-dir, wetFace), 0.), 4.), shine = soak * hard * (1. - white) * (.03 + .55 * graze) * mix(.45, 1.15, pool), high_ = max(dot(back, up), 0.);
        vec3 above_ = mix(horizonLight(s, towardSun(up, back)), mix(vec3(.02, .03, .07), mix(vec3(.30, .50, .82), vec3(.58, .64, .71), shade), day), smoothstep(0., .7, high_)); above_ += vec3(1., .72, .40) * lamps * 1.1 * (1. - day) + vec3(1., .86, .66) * pow(max(dot(back, sun), 0.), 60.) * 1.5 * lightly * day; seen = mix(seen, above_, min(.8, shine)); }
      gl_FragColor = vec4(air(seen, up, dir, dist), 1.); if (probing > .5) gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.), vec3(2.2));
    }`;
  const gridUv = new Float32Array((N + 1) ** 2 * 2 + (N + 1) * 8), gridIndex = [], rim = [];
  for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++) { gridUv[k++] = i / N; gridUv[k++] = 1 - j / N; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; gridIndex.push(a, b, a + 1, b, b + 1, a + 1); }
  for (let i = 0; i <= N; i++) rim.push(i); for (let j = 0; j <= N; j++) rim.push(j * (N + 1) + N); for (let i = N; i >= 0; i--) rim.push(N * (N + 1) + i); for (let j = N; j >= 0; j--) rim.push(j * (N + 1));
  rim.forEach((v, i) => { const k = (N + 1) ** 2 + i; gridUv[k * 2] = gridUv[v * 2]; gridUv[k * 2 + 1] = gridUv[v * 2 + 1]; if (i + 1 < rim.length) gridIndex.push(v, k, rim[i + 1], k, k + 1, rim[i + 1]); });
  const uvAttr = new THREE.BufferAttribute(gridUv, 2), indexAttr = new THREE.BufferAttribute(new Uint16Array(gridIndex), 1);

  /* airports in one degree boxes, so the ground near any of them can be levelled */
  const fieldBox = new Map(), allFields = [];
  for (const icao in airports) { const [iata, city, country, lat, lon, elev, strips] = airports[icao]; if (!strips.length) continue; const f = { icao, iata, city, country, lat, lon, elev, strips, at: onGlobe(lat, lon) }, k = `${Math.floor(lat)},${Math.floor(lon)}`; allFields.push(f); if (!fieldBox.has(k)) fieldBox.set(k, []); fieldBox.get(k).push(f); }
  let survey = null; const surveyed = (n, s, w, e) => survey && n > survey.s && s < survey.n_ && e > survey.w && w < survey.e;
  function fieldsIn(n, s, w, e, out = near_(n, s, w, e)) { if (surveyed(n, s, w, e)) out.push(survey); return out; }
  function near_(n, s, w, e) { const out = [], pad = .06, wp = pad / Math.cos(clamp(Math.max(Math.abs(n), Math.abs(s)), 0, 84) * rad); if (e - w > 3) return out; for (let la = Math.floor(s - pad); la <= Math.floor(n + pad); la++) for (let lo = Math.floor(w - wp); lo <= Math.floor(e + wp); lo++) for (const f of fieldBox.get(`${la},${lo}`) ?? []) if (f.lat < n + pad && f.lat > s - pad && f.lon < e + wp && f.lon > w - wp) out.push(f); return out; }

  const heightZoom = z => z >= 15 ? 13 : clamp(z - 2, 0, 12), tiles = new Map(), nights = new Map(); let running = 0, frame = 0, wanted = [], refused = 0, streak = 0, pause = 0, loads = 0;
  function nightFor(t) {
    const z = Math.min(8, t.z), k = t.z - z, x = t.x >> k, y = t.y >> k, key = `${z}/${y}/${x}`; let n = nights.get(key);
    if (!n) { n = { tex: dark, users: new Set() }; nights.set(key, n); image(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/${key}.png`, { imageOrientation: 'flipY' }).then(bmp => { n.tex = new THREE.Texture(bmp); n.tex.flipY = false; n.tex.needsUpdate = true; n.users.forEach(u => { u.night.value = n.tex; }); }).catch(() => {}); }
    const s = 1 / 2 ** k; n.users.add(t.uniforms); t.uniforms.night.value = n.tex; t.uniforms.nightBox.value.set((t.x - (x << k)) * s, 1 - (t.y - (y << k) + 1) * s, s, s); t.nightKey = n;
  }
  function tileInfo(z, x, y) {
    const key = `${z}/${x}/${y}`; let t = tiles.get(key);
    if (!t) { const n = TILE_LAT(y, z), s = TILE_LAT(y + 1, z), w = TILE_LON(x, z), e = TILE_LON(x + 1, z), c = onGlobe((n + s) / 2, (w + e) / 2).multiplyScalar(R); t = { z, x, y, key, n, s, w, e, c, fields: z > 7 ? fieldsIn(n, s, w, e) : [], r: Math.max(...[[n, w], [s, w], [n, e], [s, e], [(n + s) / 2, w]].map(p => onGlobe(...p).multiplyScalar(R).distanceTo(c))) + Math.min(6000, 9000 / Math.max(1, z - 4)), width: metres((n + s) / 2, z), state: 0, used: 0, tries: 0 }; tiles.set(key, t); }
    if (!t.mid) lift(t, groundAt((t.n + t.s) / 2, (t.w + t.e) / 2)); return t;
  }
  const lift = (t, h) => { t.mid = t.c.clone().multiplyScalar(1 + h / R); };            // detail is judged from where the ground really is, not from sea level
  const aim = (box, t, p) => { const k = 2 ** (14 - t.z) / p.span; box.set(k, (t.x * 2 ** (14 - t.z) - p.cx) / p.span + .5, (t.y * 2 ** (14 - t.z) - p.cy) / p.span + .5); };
  /* the shape is built as soon as the heights are here and borrows the picture of the tile above it, so one slow or refused picture never leaves a hole */
  const source = t => { for (let z = Math.min(14, t.z); z >= 2; z--) { const a = tiles.get(`${z}/${t.x >> (t.z - z)}/${t.y >> (t.z - z)}`); if (a?.tex) return a; } return null; }, needs = t => t.z <= 14 && !t.tex && !t.none && !t.asking && !(t.again > performance.now());
  const boxOf = (t, a) => { const k = t.z - a.z, s = 1 / 2 ** k; return new THREE.Vector4((t.x - (a.x << k)) * s, 1 - (t.y - (a.y << k) + 1) * s, s, s); };
  function picture(t) {
    running++; t.asking = image(`https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${t.z}/${t.y}/${t.x}.jpg`, { imageOrientation: 'flipY' }).then(bmp => {
      if (tiles.get(t.key) !== t) { bmp.close?.(); return; } const map = t.tex = new THREE.Texture(bmp); map.flipY = false; map.anisotropy = 8; map.needsUpdate = true; loads++; streak = 0;
      for (const q of tiles.values()) if (q.mesh && q.z >= t.z && q.from < t.z && q.x >> (q.z - t.z) === t.x && q.y >> (q.z - t.z) === t.y) { q.from = t.z; q.uniforms.map.value = map; q.uniforms.mapBox.value = boxOf(q, t); }
    }).catch(err => {
      if (/^404/.test(err.message)) { t.none = true; return; }
      t.tries++; t.again = performance.now() + Math.min(20000, 600 * 2 ** t.tries) * (.7 + Math.random() * .6); refused++; pause = performance.now() + Math.min(10000, 500 * 2 ** streak++); if (refused === 1 || refused % 50 === 0) console.warn(`Ground tile ${t.key} (${refused} refused so far):`, err.message); if (!loads && refused > 12) onProblem(err);
    }).finally(() => { running--; t.asking = null; });
  }
  function load(t, own = true) {
    if (own && needs(t) && performance.now() > pause) picture(t); if (t.state) return; if (!source(t) && !t.asking) return;
    t.state = 1; build(t);
  }
  function build(t) {
    running++; const hz = heightZoom(t.z), k = t.z - hz, ht = heightTile(hz, t.x >> k, t.y >> k);
    Promise.all([source(t) ? null : t.asking, ht.ready]).then(() => {
      const host = source(t); if (!host || tiles.get(t.key) !== t) { if (!t.mesh) t.state = 0; return; }
      const count = (N + 1) ** 2 + rim.length, pos = new Float32Array(count * 3), up = new Float32Array(count * 3), h = new Float32Array(count), inv = 1 / 2 ** k, ox = (t.x - ((t.x >> k) << k)) * inv, oy = (t.y - ((t.y >> k) << k)) * inv, p = V();
      for (let j = 0, i3 = 0; j <= N; j++) { const lat = TILE_LAT(t.y + j / N, t.z); for (let i = 0; i <= N; i++, i3++) { const lon = t.w + (t.e - t.w) * i / N, raw = sample(ht.data, ox + i / N * inv, oy + j / N * inv), m = level(t.fields, lat, lon, Math.max(0, raw)); h[i3] = m > 0 ? m : Math.min(0, raw); p.copy(onGlobe(lat, lon)).multiplyScalar(R + m).sub(t.c); pos.set([p.x, p.y, p.z], i3 * 3); } }
      const a = V(), b = V(), at = i => p.fromArray(pos, i * 3), W = N + 1;
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const q = j * W + i; a.copy(at(j * W + Math.min(N, i + 1))).sub(at(j * W + Math.max(0, i - 1))); b.copy(at(Math.max(0, j - 1) * W + i)).sub(at(Math.min(N, j + 1) * W + i)); a.cross(b).normalize(); up.set([a.x, a.y, a.z], q * 3); }
      const drop = Math.min(20000, t.width * .03); rim.forEach((v, i) => { const q = W * W + i; p.fromArray(pos, v * 3).add(t.c); p.multiplyScalar(1 - drop / R).sub(t.c); pos.set([p.x, p.y, p.z], q * 3); up.set(up.slice(v * 3, v * 3 + 3), q * 3); h[q] = h[v]; });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('lay', new THREE.BufferAttribute(up, 3)); g.setAttribute('h', new THREE.BufferAttribute(h, 1)); g.setAttribute('uv', uvAttr); g.setIndex(indexAttr); g.computeBoundingSphere();
      const map = host.tex, box = boxOf(t, host); t.from = host.z; const lat0 = Math.round((t.n + t.s) / 2), one = metres(lat0, t.z), wrap = q => q - Math.floor(q / 4096) * 4096;
      const cut = t.uniforms?.gone.value, last = t.uniforms; t.uniforms = fresh({ map: { value: map }, mapBox: { value: box }, gone: { value: new THREE.Vector4() }, night: { value: dark }, nightBox: { value: new THREE.Vector4() }, centre: { value: t.c }, grit: { value: V(one, wrap(t.x * one), wrap(t.y * one)) }, nearMap: near.tex, wideMap: wide.tex, glowMap: near.glow, nearOn: near.on, wideOn: wide.on, nearBox: { value: V() }, wideBox: { value: V() } });
      if (near.at) aim(t.uniforms.nearBox.value, t, near.at); if (wide.at) aim(t.uniforms.wideBox.value, t, wide.at);
      const seen = !!t.mesh?.visible; if (seen) t.uniforms.gone.value.copy(cut);
      if (t.mesh) { scene.remove(t.mesh); placed.delete(t.mesh); t.mesh.geometry.dispose(); scrap(t.mesh.material); t.nightKey?.users.delete(last); t.nightKey = null; }
      t.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: t.uniforms, vertexShader: groundVertex, fragmentShader: groundFragment })); t.mesh.visible = seen; sendLess(t.mesh);      // a tile that is built again takes the place of the old one at once
      t.mesh.matrixAutoUpdate = true; put(t.mesh, t.c); scene.add(t.mesh); lift(t, h[(N / 2) * (N + 1) + N / 2]); t.state = 2;
    }).catch(err => { if (!t.mesh) t.state = 0; t.wait = performance.now() + 2000; console.warn(`Ground shape ${t.key}:`, err.message); }).finally(() => { running--; });
  }
  /* Sun, weather, shadow and the rest are the same for every piece of ground, and a shader keeps what it was sent. So only the first piece in each pass sends them; the others send what is their own. Its own pictures come first in both lists, so they always sit in the same places */
  let passNo = 0, sentIn = -1; const twins = [], same = (u, id) => twins.some(t => t !== u && t[id] === u[id]), sendLess = m => { if (twins.length < 2) twins.push(m.material.uniforms); m.renderOrder = 1; m.onBeforeRender = (_, scene_, cam_, geo_, mat) => { if (!mat.uniforms) return; const P = renderer.properties.get(mat), l = P.uniformsList, first = sentIn !== passNo; if (!l) { sentIn = -1; return; } if (l !== P.allOf_ && l !== P.ownOf_) { const own = l.filter(u => !same(mat.uniforms, u.id)); P.ownOf_ = own; info.sent = [own.length, l.length]; P.allOf_ = [...own, ...l.filter(u => same(mat.uniforms, u.id))]; } P.uniformsList = first ? P.allOf_ : P.ownOf_; sentIn = passNo; }; };
  function drop(t) { if (t.z === 14 && t.mesh) for (const q of [...tiles.values()]) if (q.z > 14 && q.x >> (q.z - 14) === t.x && q.y >> (q.z - 14) === t.y) drop(q); if (t.mesh) { scene.remove(t.mesh); placed.delete(t.mesh); t.mesh.geometry.dispose(); scrap(t.mesh.material); t.nightKey?.users.delete(t.uniforms); } t.tex?.dispose(); tiles.delete(t.key); }
  function flatten(m) {                                       // apply one sea mask, then rebuild the ground that used the old heights
    const key = `${m.x}/${m.y}`; if (seas.has(key)) return; seas.set(key, m); if (seas.size > 400) seas.delete(seas.keys().next().value); let changed = false; for (let z = 13; z >= 7; z--) { const k = 14 - z, h = heights.get(`${z}/${m.x >> k}/${m.y >> k}`); if (h?.data && calm(h, z, m.x >> k, m.y >> k, m)) changed = true; } if (!changed) return;
    for (const t of tiles.values()) { if (t.state !== 2 || t.z < 11) continue; const k = t.z - 14; if (k >= 0 ? t.x >> k !== m.x || t.y >> k !== m.y : m.x >> -k !== t.x || m.y >> -k !== t.y) continue; t.stale = true; }
  }
  const frustum = new THREE.Frustum(), sphere = new THREE.Sphere(), shown = []; let settled = false, budget = 0;
  function chooseTiles(everyWay) {
    frame++; wanted = []; shown.length = 0; budget = 0; let whole = true; frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const reach = Math.sqrt(Math.max(1, eye.lengthSq() - R * R)) + 260000, detail = small ? .5 : .4;
    const visible = t => { const d = eye.distanceTo(t.mid) - t.r; if (d > reach) return false; if (d < everyWay) return true; sphere.center.copy(t.mid).sub(origin); sphere.radius = t.r; return frustum.intersectsSphere(sphere); };
    const visit = (z, x, y) => {
      const t = tileInfo(z, x, y); if (!visible(t)) return true; t.used = frame; const gap = eye.distanceTo(t.mid) - Math.min(t.r, t.width) * .7, close = Math.max(20, gap), split = z < FINE && budget < 460 && (t.width / close > detail || (z < 14 && t.fields.length && close < 24000));
      const own = !split || z < 4 || z % 2 === 0; if ((t.state === 0 && !(t.wait > performance.now())) || (own && needs(t))) wanted.push([z + (z > 5 ? close / 400000 : 0) + (own ? 0 : 1.5), t, own]);
      if (split) { budget++; const mark = shown.length, done = [0, 0, 0, 0]; for (let k = 0; k < 4; k++) { const from = shown.length; done[k] = visit(z + 1, x * 2 + (k & 1), y * 2 + (k >> 1)) ? 1 : 0; if (!done[k]) shown.length = from; } if (done.every(Boolean)) return true; whole = false; if (t.state !== 2) { shown.length = mark; return false; } t.uniforms.gone.value.set(...done); shown.push(t); return true; }
      else if (t.state !== 2) { if (t.state !== 3) whole = false; return false; }
      if (t.z <= 14 && !t.tex && !t.none) whole = false; t.uniforms.gone.value.set(0, 0, 0, 0); shown.push(t); if (!t.nightKey && S.sun.value.dot(t.c) < .3 * R) nightFor(t); return true;
    };
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) visit(2, x, y);
    for (const t of shown) if (t.stale && running < 10) { t.stale = false; build(t); }
    tiles.forEach(t => { if (t.mesh) t.mesh.visible = false; }); shown.forEach(t => { t.mesh.visible = true; });
    wanted.sort((a, b) => a[0] - b[0]); for (const [, t, own] of wanted) { if (running >= 10) break; load(t, own); }
    if (tiles.size > 1000) [...tiles.values()].filter(t => t.z > 3 && t.state !== 1 && !t.asking && frame - t.used > 30).sort((a, b) => a.used - b.used).slice(0, 300).forEach(t => { if (tiles.has(t.key)) drop(t); });
    settled = whole;
  }

  /* ── Streets and buildings, prepared by the worker ── */
  const cityMat = new THREE.ShaderMaterial({ uniforms: S, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 lay, tint, plan; attribute vec4 wall; varying vec3 n, up, view, colour, spot, pl; varying vec4 w; uniform vec3 cam; void main() { spot = position; pl = plan; n = lay; up = normalize(cam); colour = tint; w = wall; vec4 p = modelViewMatrix * vec4(position, 1.); view = p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: LIGHT + PHOTO + /* glsl */`
      uniform vec4 landA, landB; uniform vec3 clayA, clayB;      // landA: share of brick, shutters, air conditioners, grime; landB.x: share of clay tiles
      varying vec3 n, up, view, colour, spot, pl; varying vec4 w;                       // w: metres along the wall, metres up, seed, height of the building
      float box(vec2 p, vec2 a, vec2 b, float e) { vec2 q = smoothstep(a - e, a + e, p) * smoothstep(b + e, b - e, p); return q.x * q.y; }
      void main() {
        if (scanOn > .5 && scanned(view).r > .5) discard;
        float m = length(view), s = dot(up, sun), day = smoothstep(-.10, .12, s); vec3 dir = toWorld * (view / m), c = colour, glowing = vec3(0.), nn = normalize(n); float seed = w.z, s2 = fract(seed * 57.31), s3 = fract(seed * 913.7), gloss = 0., px = max(.004, m * .0011), fine = 1. - smoothstep(90., 420., m), near_ = 1. - smoothstep(10., 45., m);
        if (w.x >= 0.) {
          /* pl: length of this wall, kind of building (0 house, 1 town block, 2 shed, 3 glass, 4 hall), 1 if there is a shop behind it. Bays and storeys are fitted to the wall, so no window is ever cut */
          float kind = floor(pl.y + .5), L = pl.x, shop = step(.5, pl.z), H = w.w, glass = step(2.5, kind) * step(kind, 3.5), hall = step(3.5, kind), shed = step(1.5, kind) * step(kind, 2.5), house = step(kind, .5), lip = kind > .5 && H > 4.5 ? 1. : .12, x = w.x;
          float ground = H < 4.6 ? H - lip * .3 : shop > .5 ? min(4.1, H * .6) : house > .5 ? min(2.9, H * .52) : 3.7, target = house > .5 ? 2.7 : mix(3., 3.5, s3), floors = max(1., floor((H - ground - lip) / target + .45)), storey = max(1.8, (H - ground - lip) / floors), aim = glass > .5 ? 1.6 : house > .5 ? mix(2.7, 3.6, s2) : mix(2.2, 3.1, s2), bays = max(1., floor(L / aim + .35)), bay = L / bays, low_ = step(w.y, ground), above = step(H - lip, w.y);
          vec2 cell = vec2(floor(x / bay), low_ > .5 ? -1. : floor((w.y - ground) / storey)), f = vec2(x - cell.x * bay, low_ > .5 ? w.y : w.y - ground - cell.y * storey); float tallHere = low_ > .5 ? ground : storey, room = hash2(cell + floor(seed * 91.)), pane = 0., frame = 0., lintel = 0.;
          bool bricky = seed < landA.x && glass < .5 && hall < .5; vec3 brick = s2 < .3 ? vec3(.47, .25, .19) : s2 < .55 ? vec3(.56, .33, .24) : s2 < .8 ? vec3(.60, .49, .36) : vec3(.40, .28, .24), stone = vec3(.74, .71, .65), wallc = bricky ? mix(brick, c, .18) : c, joinery = s3 < .62 ? vec3(.80, .79, .76) : s3 < .8 ? vec3(.10, .11, .12) : vec3(.16, .22, .19); float grain = noise(vec2(x + seed * 40., w.y) * 1.3) * .12 + noise(vec2(x + seed * 40., w.y) * .13) * .14; wallc *= .88 + grain;
          if (bricky) { vec2 b = vec2(x / .23, w.y / .077); b.x += step(1., mod(b.y, 2.)) * .5; vec2 j = abs(fract(b) - .5); wallc *= mix(1., (1. - .3 * smoothstep(.36, .47, max(j.x * .92, j.y))) * (.88 + .24 * hash2(floor(b))), near_ * (1. - photo)); }
          float skinNear = photo * (1. - smoothstep(80., 360., m)) * (1. - glass); vec3 along = normalize(cross(up, nn)); { vec3 a = toWorld * dFdx(view), b = toWorld * dFdy(view); along *= dot(a, along) * dFdx(w.x) + dot(b, along) * dFdy(w.x) < 0. ? -1. : 1.; }
          if (skinNear > .01) { float layer = bricky ? 5. : hall > .5 || shed > .5 ? 7. : fract(seed * 19.7) < landB.y ? 8. : s2 < .72 ? 6. : 7., size = layer < 5.5 ? 1. : layer < 7.5 ? 3.1 : 2.6; vec3 tint, shape; laid(vec2(x + seed * 9., w.y), layer, size, tint, shape); wallc = mix(wallc, (bricky ? mix(brick, c, .18) * 1.04 : c * (.92 + grain * .5)) * mix(vec3(1.), tint, bricky ? 1. : layer > 7.5 ? .55 : .8), skinNear); nn = normalize(nn + (along * shape.x + up * shape.y) * skinNear * (1. - smoothstep(12., 80., m)) * .7); }
          if (hall > .5) { float rib = abs(fract(x / .3) - .5); wallc *= mix(1., .86 + .28 * smoothstep(.1, .4, rib), fine * (1. - smoothstep(20., 90., m))); wallc = mix(wallc, vec3(.45, .44, .43), step(w.y, .9)); }
          /* the opening in this bay: from A to B */
          vec2 A = vec2(0.), Z = vec2(0.); float deep = .16, door = 0., pick = hash2(vec2(cell.x + 3., seed * 9.)), wideW = 0.; bool has = L > 1.7 && above < .5 && w.y > 0.;
          if (glass > .5) { A = vec2(.04, .04); Z = vec2(bay - .04, tallHere - .04); deep = .05; }
          else if (hall > .5) { if (low_ > .5 && pick > .72 && bay > 2.4) { A = vec2(.3, 0.); Z = vec2(bay - .3, min(3.2, H - 1.)); door = 2.; } else { has = has && H > 4.6 && low_ < .5 && cell.y == floors - 1.; A = vec2(.25, storey * .45); Z = vec2(bay - .25, storey * .8); } }
          else if (shed > .5) { has = has && L > 2. && cell.x == floor(bays * .5) && low_ > .5; A = vec2(bay * .5 - .45, 0.); Z = vec2(bay * .5 + .45, min(2.05, H - .3)); door = 1.; deep = .06; }
          else if (low_ > .5 && shop > .5) { bool way = mod(cell.x + floor(seed * 7.), 3.) == 1. || bays < 2.; A = vec2(.16, way ? 0. : .5); Z = vec2(bay - .16, ground - 1.05); deep = .22; door = way ? 3. : 0.; }
          else if (low_ > .5 && (cell.x == floor(bays * (.25 + .5 * s3)) || pick > .9) && ground > 2.4 && bay > 1.5) { A = vec2(bay * .5 - .5, .0); Z = vec2(bay * .5 + .5, min(2.35, ground - .3)); door = 1.; deep = .22; }
          else { float ww = min(bay * .62, house > .5 ? mix(1.1, 1.7, s3) : mix(1., 1.35, s3)), sill = house > .5 ? .9 : .72, wh = min(tallHere - sill - .38, house > .5 ? 1.35 : mix(1.65, 2.1, s2)); if (low_ > .5 && house < .5) wh = min(ground - sill - .6, 2.1); A = vec2((bay - ww) * .5, sill); Z = vec2((bay + ww) * .5, sill + wh); has = has && wh > .5; if (pick < .06) has = false; }
          float open = has ? box(f, A, Z, px) : 0.; wideW = Z.x - A.x; vec3 r = vec3(dot(dir, along), dot(dir, up), max(.06, -dot(dir, normalize(n)))); vec3 behind = vec3(0.); float shiny = 0., lampOn = 0.;
          if (has && glass < .5 && fine > .01) {                       // stone around the opening: lintel, sill with its shadow, frame of the door
            float sill = box(f, vec2(A.x - .09, A.y - .10), vec2(Z.x + .09, A.y), px) * step(.3, A.y), under = box(f, vec2(A.x - .05, A.y - .34), vec2(Z.x + .05, A.y - .10), .12) * step(.3, A.y), head = box(f, vec2(A.x - .10, Z.y), vec2(Z.x + .10, Z.y + .20), px) * step(hall + shed, .5) * (1. - shop * low_), jamb = house < .5 && !bricky ? box(f, A - vec2(.13, 0.), Z + vec2(.13, .13), px) : door == 1. && shed < .5 ? box(f, A - vec2(.12, 0.), Z + vec2(.12, .12), px) : 0.; vec3 trim = bricky ? mix(stone, brick * 1.12, step(.6, s3)) : wallc * 1.14 + .03;
            wallc = mix(wallc, wallc * .74, under * (1. - sill) * fine * .8); wallc = mix(wallc, trim, max(max(sill, head), jamb) * fine); }
          if (low_ > .5 && shop > .5) { float board = box(vec2(1., w.y), vec2(0., ground - .92), vec2(2., ground - .22), px), unitN = floor(cell.x / 3. + seed * 5.); float which = hash2(vec2(unitN, seed * 41.)); vec3 paint = which < .26 ? vec3(.115, .12, .13) : which < .42 ? vec3(.72, .70, .65) : which < .54 ? vec3(.11, .15, .22) : which < .66 ? vec3(.13, .19, .16) : which < .76 ? vec3(.30, .13, .12) : which < .88 ? vec3(.38, .27, .19) : vec3(.42, .45, .46); wallc = mix(wallc, paint * (.96 + .06 * noise(vec2(x, w.y) * 5.)), max(board, step(w.y, ground - .92)) * fine); lintel = board; }
          if (above > .5 && house < .5) wallc = mix(wallc, wallc * 1.1 + .02, .6);
          if (house < .5 && shed < .5 && glass < .5 && hall < .5) { float course = smoothstep(.02 + px, .02, abs(w.y - ground - .08) - .07); wallc = mix(wallc, bricky ? stone * .95 : wallc * 1.12, course * fine * (1. - shop)); }
          if (glass < .5 && hall + shed < .5 && door < .5 && shop * low_ < .5 && has) {
            if (fract(seed * 331.7) < landA.y) { float sw = min(min(wideW * .5, .62), min(A.x, bay - Z.x) - .02), hue = fract(seed * 71.3); if (sw > .16) { bool shut_ = hash2(cell + 40.) > .86; float sl = shut_ ? box(f, A, Z, px) : max(box(f, vec2(A.x - sw, A.y), vec2(A.x - .02, Z.y), px), box(f, vec2(Z.x + .02, A.y), vec2(Z.x + sw, Z.y), px)); vec3 dyeS = hue < .28 ? vec3(.10, .24, .17) : hue < .48 ? vec3(.36, .45, .50) : hue < .64 ? vec3(.30, .19, .12) : hue < .84 ? vec3(.74, .73, .69) : vec3(.34, .10, .09); float slat = fract(f.y / .06), edgeS = shut_ ? smoothstep(.02 + px, .01, abs(f.x - (A.x + Z.x) * .5)) : 0.; wallc = mix(wallc, dyeS * mix(1., .72 + .40 * slat, fine * (1. - smoothstep(12., 40., m))) * (1. - .6 * edgeS), sl); if (shut_) open *= 1. - sl; float under_ = shut_ ? 0. : max(box(f, vec2(A.x - sw + .04, A.y - .08), vec2(A.x + .02, A.y), .04), 0.); wallc *= 1. - .25 * under_; } }
            if (hash2(cell + floor(seed * 777.)) < landA.z && A.y > .55 && low_ < .5) { float ax = hash2(cell + 51.) < .5 ? A.x - .05 : Z.x - .78; vec2 a0 = vec2(ax, .06), a1 = vec2(ax + .82, .60), ac = (a0 + a1) * .5; float unitA = box(f, a0, a1, px), shadeA = box(f, a0 + vec2(.06, -.16), a1 + vec2(.14, -.08), .07); wallc *= 1. - .42 * shadeA * fine; vec2 fan = f - ac + vec2(.12, 0.); float rf = length(fan); vec3 metal = vec3(.76, .76, .74) * (.86 + .14 * smoothstep(.06, .5, f.y)) * (1. - landA.w * .22 * noise(vec2(x, w.y) * 4.)); metal = mix(metal, vec3(.16, .165, .17) * (.8 + .5 * step(.5, fract(rf * 16.))), smoothstep(.22 + px, .21, rf)); wallc = mix(wallc, metal, unitA * fine); }
          }
          { float drips = noise(vec2(x * 3.1 + seed * 50., w.y * .22)) * .6 + noise(vec2(x * .7, w.y * .5) + seed * 13.) * .6; wallc *= 1. - landA.w * (1. - glass) * (.08 * smoothstep(.45, .95, drips) * (1. - .8 * low_) + .12 * smoothstep(3., 0., w.y)); }
          { float pipe = smoothstep(.055 + px, .045, abs(x - .32)) * step(4., L) * step(.35, s2) * (1. - glass) * (1. - shop * low_) * fine; wallc = mix(wallc, vec3(.13, .13, .14) * (1. + .8 * smoothstep(.05, -.02, abs(x - .30))), pipe); open *= 1. - pipe; }
          wallc *= mix(1., .80 + .20 * smoothstep(.0, 1.1, w.y + noise(vec2(x * 1.7, 3.)) * .5), 1. - glass); wallc *= 1. - .10 * smoothstep(.55, .75, noise(vec2(x * 2.1, w.y * .16) + seed * 30.)) * (1. - glass);
          c = wallc; vec3 mirror = reflect(dir, normalize(n + (vec3(noise(cell * 3.1), noise(cell * 5.3), noise(cell * 7.7)) - .5) * .02)); float skyward = dot(mirror, up), facing = abs(dot(dir, normalize(n))), fres = .09 + .85 * pow(1. - facing, 4.); if (glass > .5) fres = .28 + .62 * pow(1. - facing, 3.);
          vec3 across = mix(vec3(.36, .35, .335), vec3(.54, .52, .49), noise(vec2(x * .22 + mirror.x * 3., w.y * .3))) * (.35 + .65 * day), seen = mix(across, mix(horizonLight(s, .5), mix(vec3(.03, .05, .12), mix(vec3(.34, .54, .84), vec3(.60, .65, .71), shade), day), smoothstep(.1, .7, skyward)), smoothstep(glass > .5 ? -.1 : .02, glass > .5 ? .12 : .22, skyward));
          if (open > 0.) {
            vec2 q = f + r.xy / r.z * deep, e = min(q - A, Z - q); float in_ = smoothstep(-px, px, min(e.x, e.y)); vec3 reveal = (door == 3. || shop * low_ > .5 ? vec3(.12) : wallc * 1.05) * (q.y < A.y ? 1.1 : q.y > Z.y ? .42 : .66); vec3 hole;
            if (door == 1. || door == 2.) {                            // a wooden or steel door
              vec2 d = (q - A) / (Z - A); vec3 paint = shed > .5 || door == 2. ? vec3(.36, .38, .40) : s2 < .25 ? vec3(.05, .07, .15) : s2 < .5 ? vec3(.24, .05, .05) : s2 < .75 ? vec3(.05, .13, .09) : vec3(.07, .07, .08); hole = paint; if (door == 2.) hole *= .85 + .3 * smoothstep(.1, .4, abs(fract(q.y / .5) - .5)); else { vec2 g2 = abs(fract(vec2(d.x * 2., d.y * 2.6)) - .5); hole *= 1. - .45 * smoothstep(.03, .0, abs(max(g2.x, g2.y) - .34)) * fine; hole = mix(hole, vec3(.75, .62, .32), smoothstep(.035, .02, length(vec2(q.x - Z.x + .12, q.y - 1.05))) * fine); if (shed < .5 && d.y > .86) { hole = vec3(.10, .11, .12); lampOn = step(.5, room) * .8; } } shiny = .10;
            } else {
              vec2 o = Z - A, k = q - A; float edge = glass > .5 ? .035 : door == 3. ? .07 : .065, bar = 1. - box(k, vec2(edge), o - edge, px); if (shop * low_ > .5) { bar = max(bar, smoothstep(.03 + px, .02, abs(k.y - o.y + .55))); if (door == 3.) bar = max(bar, smoothstep(.035 + px, .025, abs(k.x - o.x * .5)) * step(k.y, o.y - .55)); } else if (glass < .5) { float t = fract(seed * 77.7); if (t < .5) bar = max(bar, smoothstep(.035 + px, .025, abs(k.y - o.y * .5))); if (t > .3) bar = max(bar, smoothstep(.03 + px, .02, abs(k.x - o.x * .5))); }
              /* the room behind the glass: walls, floor, ceiling and a back wall, seen in true perspective */
              float wideR = bay, tallR = tallHere, farR = shop * low_ > .5 ? 7. : 4.2; vec3 p0 = vec3(q, 0.); float tx = ((r.x > 0. ? wideR : 0.) - p0.x) / (abs(r.x) < .001 ? r.x > 0. ? .001 : -.001 : r.x), ty = ((r.y > 0. ? tallR : 0.) - p0.y) / (abs(r.y) < .001 ? r.y > 0. ? .001 : -.001 : r.y), tz = farR / r.z, t = min(max(tx, 0.), min(max(ty, 0.), tz)); vec3 h = p0 + r * t; float dye = hash2(cell + 5.); vec3 paper = mix(vec3(.66, .61, .53), vec3(.50, .55, .57), dye) * (.75 + .4 * hash2(cell + 8.));
              vec3 roomc = t == max(ty, 0.) ? r.y > 0. ? vec3(.74) : mix(vec3(.30, .20, .13), vec3(.34, .33, .32), step(.5, dye)) : paper; if (t == tz) { if (shop * low_ > .5) { vec2 z = vec2(h.x / .34, h.y / .42), g3 = floor(z); roomc = mix(vec3(.20), .18 + .6 * vec3(hash2(g3 + seed), hash2(g3 + 11.), hash2(g3 + 23.)), step(.14, fract(z.y)) * step(.08, fract(z.x)) * step(h.y, 2.3)); } else { vec2 a = abs(vec2(h.x - wideR * (.3 + .4 * dye), h.y - 1.55)); roomc = mix(roomc, vec3(.20, .22, .26) + .3 * vec3(dye, room, .4), step(a.x, .38) * step(a.y, .28)); roomc = mix(roomc, vec3(.22, .16, .12), step(h.y, .85) * step(.35, fract(dye * 7.)) * step(abs(h.x - wideR * .5), wideR * .32)); } }
              float gone_ = exp(-t * .28); lampOn = shop * low_ > .5 ? step(.22, room) : step(house > .5 ? .60 : .68, room); vec3 lampc = mix(vec3(1., .74, .44), vec3(.98, .92, .82), hash2(cell + 3.)); behind = roomc * gone_ * (.18 + .20 * day);
              vec3 lit_ = roomc * lampc * (.40 + .60 * gone_) * (t == max(ty, 0.) && r.y > 0. ? 1.35 : 1.); 
              if (shop * low_ < .5) { float side = min(k.x, o.x - k.x), hang = step(.35, hash2(cell + 12.)) * smoothstep(.02, 0., side - o.x * (.12 + .16 * hash2(cell + 13.))), blind = step(.72, hash2(cell + 14.)) * step(o.y * (1. - .75 * hash2(cell + 15.)), k.y); vec3 cloth = mix(vec3(.72, .69, .62), .25 + .5 * vec3(hash2(cell + 16.), hash2(cell + 17.), hash2(cell + 18.)), .35) * (.72 + .28 * sin(k.x * 75.)); if (blind > .5) cloth = vec3(.72, .70, .65) * (.8 + .2 * step(.18, fract(k.y / .06))); float cover_ = max(hang, blind) * (1. - glass * .6); behind = mix(behind, cloth * (.30 + .28 * day), cover_); lit_ = mix(lit_, cloth * lampc * .62, cover_); }
              behind += lit_ * lampOn * shop * low_ * day * .52; behind *= .55 + .45 * smoothstep(0., .4, o.y - k.y); hole = mix(behind, seen, fres); glowing = lit_ * lampOn * (1. - fres) * (1. - bar) * in_ * open * (.95 + .5 * shop * low_); vec3 wood = glass > .5 ? vec3(.24, .26, .28) : shop * low_ > .5 ? vec3(.14, .14, .15) : joinery; hole = mix(hole, wood * (.7 + .3 * smoothstep(0., .02, k.x)), bar); shiny = 1. - bar;
            }
            hole = mix(reveal, hole, in_); vec3 flat_ = door == 1. || door == 2. ? wallc * .6 : mix(vec3(.13, .145, .16), seen, fres); c = mix(wallc, mix(flat_, hole, fine), open); if (fine < .99) glowing = mix(vec3(1., .76, .46) * .45 * step(.62, room) * open, glowing, fine); gloss = shiny * in_ * open * fine; }
          if (lintel > .5) glowing += vec3(.9, .85, .75) * c * .8 * step(.3, hash2(vec2(floor(cell.x / 3. + seed * 5.), 4.)));
          c *= mix(1., .80 + .20 * smoothstep(0., 5., w.y), 1. - glass);
        } else if (w.x < -1.9) {                                       // tiles or slates on a slope: u along the ridge, v down the slope
          vec2 q = vec2(-w.x - 2., w.y); bool clay = s2 < landB.x; vec3 tile = clay ? mix(clayA, clayB, s3) : mix(vec3(.25, .26, .29), vec3(.33, .31, .30), s3), tint, shape; float skinNear = photo * (1. - smoothstep(120., 500., m)); c = tile * (.85 + .3 * noise(q * .7)); if (skinNear > .01) { laid(q, clay ? 9. : 10., 2.2, tint, shape); c = mix(c, tile * tint * 1.05, skinNear); vec3 east = normalize(cross(up, nn) + 1e-5); nn = normalize(nn + (east * shape.x + cross(nn, east) * shape.y) * skinNear * (1. - smoothstep(15., 90., m)) * .6); } c *= 1. - .25 * smoothstep(.12, .0, q.y); c = mix(c, vec3(.28, .30, .20), .25 * smoothstep(.55, .8, noise(q * 1.1 + seed * 20.)));
        } else if (w.x < -1.45) {                                      // the rail of a balcony: bars, a low wall, or glass
          float rail = floor(pl.z + .5), top_ = smoothstep(.93, .94, pl.y), foot_ = smoothstep(.07, .06, pl.y), post = smoothstep(.02, .012, abs(fract(pl.x / 1.4 + .5) - .5) * 1.4); if (rail < .5) { float bars = smoothstep(.016 + px, .010, abs(fract(pl.x / .12) - .5) * .12), solidR = max(max(top_, foot_), max(post, bars)); if (m < 70. && solidR < .5) discard; c = mix(vec3(.10, .105, .11), c * .8, step(70., m) * .6); } else if (rail < 1.5) { c *= .96 + .06 * noise(pl.xy * 6.); c *= 1. - landA.w * .25 * smoothstep(.4, .9, noise(vec2(pl.x * 4., pl.y))); c = mix(c, c * 1.12, top_); } else { c = mix(mix(c, vec3(.42, .50, .53), .75) * (.7 + .3 * day), vec3(.55, .56, .57), max(top_, post)); gloss = .4; }
        } else if (w.x < -1.1) { c *= .92 + .16 * noise(spot.xy * 3.); if (w.x < -1.25) c = mix(c, vec3(.45, .26, .20), .7);     // ledges, gutters, boxes on the roof, chimneys
        } else { c = mix(c, vec3(.42, .41, .40), .62); 
          float skinNear = photo * (1. - smoothstep(120., 500., m)); if (skinNear > .01) { vec3 e = normalize(cross(vec3(0., 1., 0.), up)), tint, shape; vec2 q = vec2(dot(spot, e), dot(spot, cross(up, e))); laid(q, 7., 2.6, tint, shape); c = mix(c, c * tint, skinNear); } }
        if (w.x < 0.) c = mix(c * (1. - .3 * wetness), vec3(.86, .89, .94), min(1., snowy * 1.5) * smoothstep(.3, .75, dot(nn, up))); else c *= 1. - .14 * wetness;
        float lightly = shadowed(view) * (1. - shade * .85), direct = max(dot(nn, sun), 0.) * lightly; vec3 warm = mix(vec3(1., .72, .5), vec3(1.), smoothstep(0., .3, s)); vec3 lit = c * (vec3(.50, .545, .61) * (1. + shade * .25) + warm * sqrt(direct) * .62 * smoothstep(-.05, .12, s)); lit += gloss * warm * pow(max(dot(reflect(dir, nn), sun), 0.), 220.) * 1.6 * lightly * day;
        vec3 black = c * (vec3(.09, .12, .22) + moonOn(up) * vec3(.10, .13, .20) + vec3(.34, .24, .13) * smoothstep(9., 0., w.y) * step(0., w.x)) + glowing; gl_FragColor = vec4(air(mix(black, lit, day) + c * beams(dir * m, nn), up, dir, m / 1000.), 1.); if (probing > .5) gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.), vec3(2.2));
      }` });
  const signMat = map => new THREE.ShaderMaterial({ uniforms: { ...S, map: { value: map } },
    vertexShader: `varying vec3 n, up, view; varying vec2 u; uniform vec3 cam; void main() { n = normal; u = uv; up = normalize(cam); vec4 p = modelViewMatrix * vec4(position, 1.); view = p.xyz; gl_Position = projectionMatrix * p; }`, side: THREE.DoubleSide,
    fragmentShader: LIGHT + `varying vec3 n, up, view; varying vec2 u; uniform sampler2D map; void main() { if (scanOn > .5 && scanned(view).r > .5) discard; vec3 c = texture2D(map, vec2(u.x, 1. - u.y)).rgb; float m = length(view), s = dot(up, sun), day = smoothstep(-.10, .12, s), lightly = shadowed(view) * (1. - shade * .85); vec3 dir = toWorld * (view / m), nn = normalize(n); if (dot(nn, dir) > 0.) nn = -nn; vec3 warm = mix(vec3(1., .72, .5), vec3(1.), smoothstep(0., .3, s)), lit = c * (vec3(.52, .56, .62) + warm * sqrt(max(dot(nn, sun), 0.)) * .55 * lightly * smoothstep(-.05, .12, s)); gl_FragColor = vec4(air(mix(c * (.95 + .25 * c), lit, day) + c * beams(dir * m, nn), up, dir, m / 1000.), 1.); if (probing > .5) gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.), vec3(2.2)); }` });
  const markMat = new THREE.ShaderMaterial({ uniforms: S, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 way; varying vec3 q, view, up; uniform vec3 cam; void main() { q = way; up = normalize(cam); vec4 p = modelViewMatrix * vec4(position, 1.); view = p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: LIGHT + `varying vec3 q, view, up; void main() { float m = length(view), s = dot(up, sun), day = smoothstep(-.10, .12, s), a = q.z < .5 || q.z > 3.5 ? smoothstep(.0, .02, fract(q.x / 9.)) * step(fract(q.x / 9.), .4) : 1.; vec3 c = q.z > 1.5 ? vec3(.86, .66, .16) : vec3(.82); c *= .8 + .2 * noise(q.xy * vec2(9., 3.)); float wear = .55 + .45 * noise(q.xy * vec2(3., 2.)); vec3 dir = toWorld * (view / m); gl_FragColor = vec4(air(c * mix(.22, .62 + .4 * shadowed(view) * max(s, 0.) * (1. - shade * .8), day) * (1. - .25 * wetness) + c * beams(dir * m, up), up, dir, m / 1000.), a * wear * (1. - .85 * min(1., snowy * 1.4)) * (1. - smoothstep(q.z > 1.5 && q.z < 2.5 ? 900. : 260., q.z > 1.5 && q.z < 2.5 ? 2200. : 520., m))); if (probing > .5) gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.), vec3(2.2)); }` });
  const worker = new Worker(new URL('./city.js', import.meta.url), { type: 'module' }), jobs = new Map(); let jobId = 0, workerDead = null;
  worker.onmessage = ({ data: d }) => { const j = jobs.get(d.id); if (!j) return; jobs.delete(d.id); d.error ? j[1](new Error(d.error)) : j[0](d.out); };
  worker.onerror = e => { workerDead = e.message || 'The street worker did not start'; console.warn(workerDead); jobs.forEach(j => j[1](new Error(workerDead))); jobs.clear(); };
  const ask = (msg, move = []) => new Promise((ok, no) => { if (workerDead) return no(new Error(workerDead)); jobs.set(++jobId, [ok, no]); worker.postMessage({ id: jobId, ...msg }, move); });
  const cities = new Map(); let cityJobs = 0, citySettled = false, version = 0;
  async function city(x, y) {
    const key = `${x}/${y}`, old = cities.get(key), c = { used: frame, x, y, group: old?.group, data: old?.data }; cities.set(key, c); cityJobs++;      // the old one stays in view until the new one is ready
    try {
      const ht = heightTile(13, x >> 1, y >> 1); const style = styleOf(await landAt(TILE_LAT(y + .5, 14), TILE_LON(x + .5, 14))).build; await ht.ready; const d = await ask({ city: { x, y, style, data: ht.data, fields: fieldsIn(TILE_LAT(y, 14), TILE_LAT(y + 1, 14), TILE_LON(x, 14), TILE_LON(x + 1, 14)).map(({ lat, lon, elev, strips, grid, n, cell, tops }) => ({ lat, lon, elev, strips, grid, n, cell, tops })) } });
      if (cities.get(key) !== c) { worker.postMessage({ drop: key }); return; }
      if (d.sea) flatten({ x, y, sea: d.sea }); const g = new THREE.Group(); if (c.group) clear(c); c.data = d; for (const b of d.blocks) { if (!b) continue; const q = new THREE.BufferGeometry(); for (const [k, n] of [['pos', 3], ['lay', 3], ['tint', 3], ['wall', 4], ['plan', 3]]) q.setAttribute(k === 'pos' ? 'position' : k, new THREE.BufferAttribute(b[k], n)); q.setIndex(new THREE.BufferAttribute(b.index, 1)); q.computeBoundingSphere(); const m = new THREE.Mesh(q, cityMat); m.castShadow = true; g.add(m); }
      if (d.marks) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(d.marks.pos, 3)); q.setAttribute('way', new THREE.BufferAttribute(d.marks.way, 3)); q.setIndex(new THREE.BufferAttribute(d.marks.index, 1)); q.computeBoundingSphere(); const m = new THREE.Mesh(q, markMat); m.renderOrder = 2; g.add(m); }
      put(g, V(...d.centre)); scene.add(g); c.group = g; d.blocks = null; d.marks = null; version++;
    } catch (err) { console.warn('Streets', key, err.message); if (!c.group) c.failed = true; c.again = performance.now() + 15000; } finally { cityJobs--; }
  }
  /* the shop signs around the player, in one picture; made again after a walk of 50 metres */
  let signs = null, signsAt = null, signJob = false; function hangSigns(lat, lon, agl) {
    if (signJob || agl > 400 || (signsAt && signsAt[2] === version && Math.hypot((signsAt[0] - lat) * 111195, (signsAt[1] - lon) * 111195 * Math.cos(lat * rad)) < 50)) return; signJob = true; signsAt = [lat, lon, version];
    ask({ signs: { x: tileX(lon, 14), y: tileY(lat, 14) } }).then(s => { const old = signs; signs = null; if (s) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); q.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3)); q.setAttribute('uv', new THREE.BufferAttribute(s.uv, 2)); q.setIndex(new THREE.BufferAttribute(s.index, 1)); const t = new THREE.Texture(s.picture); t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; const m = new THREE.Mesh(q, signMat(t)); m.castShadow = true; m.frustumCulled = false; m.userData.free = () => { q.dispose(); t.dispose(); scrap(m.material); s.picture.close?.(); }; put(m, V(...s.centre)); scene.add(m); signs = m; } if (old) { scene.remove(old); placed.delete(old); old.userData.free(); } }).catch(e => console.warn('Signs', e.message)).finally(() => { signJob = false; });
  }
  const clear = c => { scene.remove(c.group); placed.delete(c.group); c.group.children.forEach(m => { m.geometry.dispose(); }); c.group = null; };
  function setSurvey(f) {                                     // f: { lat, lon, cell, n, grid } or null; ground, houses and streets are built again on the new heights
    const was = survey; if (f) { const h = f.cell * (f.n - 1) / 2 / 111195, w = h / Math.cos(f.lat * rad); Object.assign(f, { strips: [], elev: 0, s: f.lat - h, n_: f.lat + h, w: f.lon - w, e: f.lon + w }); } if (!was && !f) return; survey = f; const hit = (n, s, w, e) => [was, f].some(q => q && n > q.s && s < q.n_ && e > q.w && w < q.e);
    for (const t of tiles.values()) if (t.z > 10 && hit(t.n, t.s, t.w, t.e)) { t.fields = fieldsIn(t.n, t.s, t.w, t.e); t.stale = true; } for (const c of cities.values()) if (hit(TILE_LAT(c.y, 14), TILE_LAT(c.y + 1, 14), TILE_LON(c.x, 14), TILE_LON(c.x + 1, 14))) c.stale = true;
  }
  const dropCity = key => { const c = cities.get(key); if (c?.group) clear(c); worker.postMessage({ drop: key }); cities.delete(key); };
  let reachCity = small ? 1900 : 3000;
  function chooseCities(lat, lon, agl) {
    cities.forEach(c => { if (c.group) c.group.visible = agl < 9000; }); if (agl > 4500) { citySettled = true; if (agl > 30000) [...cities.keys()].forEach(dropCity); return; }
    const X = tileX(lon, 14), Y = tileY(lat, 14), x = Math.floor(X), y = Math.floor(Y), size = metres(lat), reach = reachCity, need = [], k = Math.ceil(reach / size);
    for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) { const d = Math.hypot((clamp(X, x + i, x + i + 1) - X) * size, (clamp(Y, y + j, y + j + 1) - Y) * size); if (d < reach) need.push([d, x + i, y + j]); }
    need.sort((a, b) => a[0] - b[0]); citySettled = true;
    for (const [, i, j] of need) { let c = cities.get(`${i}/${j}`); if (c?.failed && performance.now() > c.again) { cities.delete(`${i}/${j}`); c = null; } if (c) c.used = frame; if ((!c || (c.stale && c.group)) && cityJobs < 3) city(i, j); if (!c || c.stale || !(c.group || c.failed)) citySettled = false; }
    if (cities.size > need.length + 10) [...cities].filter(([, c]) => frame - c.used > 60).sort((a, b) => a[1].used - b[1].used).slice(0, 6).forEach(([key]) => dropCity(key));
  }
  /* repaint the squares of ground when the player nears their edge or new streets arrive */
  let painting = false; const kinds = [null, null];
  const layers = [{ to: near, span: spans[0], size: small ? 1024 : 2048, grid: 384, glow: true }, { to: wide, span: spans[1], size: small ? 1024 : 2048, grid: 512, glow: false }];
  async function paint(lat, lon, agl) {
    if (painting || agl > 4500) { if (agl > 4500) near.on.value = wide.on.value = 0; return; }
    const X = tileX(lon, 14), Y = tileY(lat, 14), size = metres(lat);
    for (const l of layers) {
      const a = l.to.at, span = l.span / size; if (a && a.version === version && Math.hypot(X - a.cx, Y - a.cy) < span * .16) { l.to.on.value = 1; continue; } if (!cities.size) return;
      painting = true; const at = { cx: X, cy: Y, span, version };
      try {
        const d = await ask({ patch: { cx: X, cy: Y, span, size: l.size, grid: l.grid, glow: l.glow } }), tex = (bmp, mips) => { const t = new THREE.Texture(bmp); t.flipY = false; t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; };
        if (l.to.tex.value !== dark) l.to.tex.value.dispose(); l.to.tex.value = tex(d.map, true); if (d.glow) { if (near.glow.value !== dark) near.glow.value.dispose(); near.glow.value = tex(d.glow, false); }
        l.to.at = at; l.to.on.value = 1; const name = l.to === near ? 'nearBox' : 'wideBox'; tiles.forEach(t => { if (t.uniforms) aim(t.uniforms[name].value, t, at); }); kinds[l.to === near ? 0 : 1] = { ...at, grid: l.grid, data: d.kinds };
      } catch (err) { console.warn('Ground paint', err.message); l.to.at = at; } finally { painting = false; } return;
    }
  }
  const kindAt = (lat, lon) => { for (const k of kinds) { if (!k) continue; const i = Math.floor(((tileX(lon, 14) - k.cx) / k.span + .5) * k.grid), j = Math.floor(((tileY(lat, 14) - k.cy) / k.span + .5) * k.grid); if (i >= 0 && j >= 0 && i < k.grid && j < k.grid) return k.data[j * k.grid + i]; } return PLAIN; };

  /* height of the ground in metres; exact near the player, coarser where detail has not loaded */
  function groundAt(lat, lon) {
    const X = tileX(lon, 14), Y = tileY(lat, 14), hx = Math.floor(X / 2), hy = Math.floor(Y / 2), t = heights.get(`13/${hx}/${hy}`), f = fieldsIn(lat, lat, lon, lon); if (t?.data) return facet(t.data, hx, hy, f, X, Y);
    for (let z = 12; z >= 0; z--) { const x = tileX(lon, z), y = tileY(lat, z), q = heights.get(`${z}/${x | 0}/${y | 0}`); if (q?.data) return level(f, lat, lon, Math.max(0, sample(q.data, x % 1, y % 1))); } return level(f, lat, lon, 0);
  }
  const groundReady = (lat, lon) => heightTile(13, Math.floor(tileX(lon, 13)), Math.floor(tileY(lat, 13))).ready;
  /* buildings around a point: calls back with the outline (in tile units), the tile and one metre in those units */
  function solidsNear(lat, lon, reach, fn) {
    const X = tileX(lon, 14), Y = tileY(lat, 14), pad = reach / metres(lat);
    for (let y = Math.floor(Y - pad - .02); y <= Math.floor(Y + pad + .02); y++) for (let x = Math.floor(X - pad - .02); x <= Math.floor(X + pad + .02); x++) { const d = cities.get(`${x}/${y}`)?.data; if (!d) continue; const px = (X - x) * 4096, py = (Y - y) * 4096, r = reach / d.unit; for (const s of d.solid) if (px > s.box[0] - r && px < s.box[2] + r && py > s.box[1] - r && py < s.box[3] + r) fn(s, px, py, d); }
  }
  const inside = (ring, x, y) => { let q = false; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) if (ring[i + 1] > y !== ring[j + 1] > y && x < (ring[j] - ring[i]) * (y - ring[i + 1]) / (ring[j + 1] - ring[i + 1]) + ring[i]) q = !q; return q; };
  const roofAt = (lat, lon) => { let top = -1e9; solidsNear(lat, lon, 1, (s, x, y) => { if (s.top > top && inside(s.ring, x, y)) top = s.top; }); return top; };

  /* ── Runways ── */
  const strips = new Map();
  const runwayMat = (length, width) => new THREE.ShaderMaterial({ uniforms: fresh({ size: { value: new THREE.Vector2(length, width) } }), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -20, side: THREE.DoubleSide,
    vertexShader: `attribute vec2 way; varying vec2 q; varying vec3 view, up; uniform vec3 cam; void main() { q = way; up = normalize(cam); vec4 p = modelViewMatrix * vec4(position, 1.); view = p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: LIGHT + /* glsl */`
      varying vec2 q; varying vec3 view, up; uniform vec2 size; float bar(float x, float a, float b) { return step(a, x) * step(x, b); }
      void main() {
        float m = length(view), s = dot(up, sun), day = smoothstep(-.10, .12, s), e = min(q.x, size.x - q.x), y = abs(q.y), half_ = size.y / 2.; vec3 dir = toWorld * (view / m); vec3 c = vec3(.30, .305, .315) * (.9 + .2 * noise(q * vec2(.06, .7))) * mix(1., .85 + .3 * noise(q * 11.), 1. - smoothstep(10., 80., m));
        c = mix(c, vec3(.16), .55 * smoothstep(150., 320., e) * smoothstep(900., 500., e) * smoothstep(9., 3., y) * (.6 + .4 * noise(q * vec2(.02, 1.6)))); float paint = bar(y, half_ - 2.2, half_ - 1.2) + bar(y, 0., .45) * step(90., e) * step(fract(q.x / 50.), .6) + bar(e, 8., 38.) * step(3., y) * step(y, half_ - 4.) * step(fract(y / 3.6), .5);
        paint += bar(e, 400., 450.) * bar(y, 9., 16.) + bar(e, 160., 182.) * bar(y, 9., 15.) * step(fract(y / 3.), .6) + bar(e, 560., 582.) * bar(y, 9., 13.) * step(fract(y / 3.), .6); c = mix(c, vec3(.88), min(1., paint) * .88);
        vec3 lit = c * (.62 + .62 * max(s, 0.) * shadowed(view) * (1. - shade * .8)), black = c * vec3(.16, .19, .30); float w = max(1., m / 500.), lamp = smoothstep(.10, .03, abs(fract(q.x / 30.) - .5) / w) * smoothstep(1.6, .4, y / w), side = smoothstep(.06, .02, abs(fract(q.x / 60.) - .5) / w) * smoothstep(1.6, .4, abs(y - half_ + .8) / w);
        vec3 lights = vec3(1., .96, .86) * (lamp * .8 + side * 1.2) + vec3(.2, 1., .5) * bar(e, 0., 4.) * step(fract(q.y / 3.), .35); vec3 seen = mix(black, lit, day) * (1. - .3 * wetness); seen = mix(seen, vec3(.85, .88, .93) * mix(.2, 1., day), min(.6, snowy) * .6 * noise(q * vec2(.1, .8))); seen = mix(seen, horizonLight(s, .4), wetness * (.03 + .5 * pow(1. - max(dot(-dir, up), 0.), 4.))); gl_FragColor = vec4(air(seen + c * beams(dir * m, up) + lights * (1. - day * .85) * (1. + wetness * .5), up, dir, m / 1000.), 1.); if (probing > .5) gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.), vec3(2.2));
      }` });
  let lastField = V();
  function layRunways() {
    if (eye.distanceTo(lastField) < 5000) return; lastField.copy(eye); const n = eye.clone().normalize();
    for (const f of allFields) {
      const d = f.at.distanceTo(n) * R; if (d < 60000 && !strips.has(f)) { const list = []; for (const [la, lo, lb, lob, width] of f.strips) {
        const a = onGlobe(la, lo), b = onGlobe(lb, lob), length = a.distanceTo(b) * R, mid = a.clone().add(b).normalize(), centre = mid.clone().multiplyScalar(R), pos = [], way = [], index = [], steps = Math.ceil(length / 60), side = b.clone().sub(a).cross(mid).normalize();
        for (let i = 0; i <= steps; i++) for (const e of [-1, 1]) { const p = a.clone().lerp(b, i / steps).normalize().multiplyScalar(R + f.elev + .06).addScaledVector(side, e * width / 2).sub(centre); pos.push(p.x, p.y, p.z); way.push(length * i / steps, e * width / 2); if (i < steps && e < 0) { const v = i * 2; index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('way', new THREE.Float32BufferAttribute(way, 2)); g.setIndex(index); g.computeBoundingSphere(); const m = new THREE.Mesh(g, runwayMat(length, width)); m.renderOrder = 1; put(m, centre); scene.add(m); list.push(m);
      } strips.set(f, list); }
      else if (d > 90000 && strips.has(f)) { strips.get(f).forEach(m => { scene.remove(m); placed.delete(m); m.geometry.dispose(); m.material.dispose(); }); strips.delete(f); }
    }
  }

  /* ── Clouds: soft puffs in a layer that wraps around the player ── */
  const puff = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = seeded(7); for (let i = 0; i < 90; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 44, w = 7 + r() * 13, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d * .8, q = g.createRadialGradient(x, y, 0, x, y, w); q.addColorStop(0, 'rgba(255,255,255,.22)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } return new THREE.CanvasTexture(c); })();
  const CLOUDS = small ? 1300 : 3200, BOX = 44000, cloudData = [], quad = new THREE.InstancedBufferGeometry(); { const r = seeded(11), p = new THREE.PlaneGeometry(1, 1); quad.index = p.index; quad.attributes.position = p.attributes.position; quad.attributes.uv = p.attributes.uv; let k = 0; while (cloudData.length < CLOUDS) { const x = r() * BOX, y = r() * BOX, big = .5 + r() * r() * 1.6, n = 16 + Math.floor(r() * 18), rank = r(); k++; for (let i = 0; i < n && cloudData.length < CLOUDS; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 1100 * big; cloudData.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * .7, z: r() * r() * 620 * big * (1.15 - d / 1100 / big), s: (420 + r() * 620) * (.6 + big * .5) * (1.15 - .5 * d / 1100 / big), t: r() * 6.28, rank, low: 1 - Math.min(1, d / 1100 / big) }); } } }
  quad.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(CLOUDS * 4), 4)); quad.setAttribute('turn', new THREE.InstancedBufferAttribute(new Float32Array(CLOUDS * 2), 2)); quad.instanceCount = 0;
  const cloudMat = new THREE.ShaderMaterial({ uniforms: fresh({ map: { value: puff }, east: { value: V() }, north: { value: V() }, base: { value: 0 } }), transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 spot; attribute vec2 turn; varying vec2 u; varying vec3 view, side; varying float thick, a; uniform vec3 cam; void main() { u = uv; vec4 p = modelViewMatrix * vec4(spot.xyz, 1.); float c = cos(turn.x), s = sin(turn.x); vec2 q = mat2(c, s, -s, c) * position.xy; p.xy += q * spot.w * vec2(1., .72); view = p.xyz; side = vec3(q, .35); thick = turn.y; float m = length(p.xyz); a = smoothstep(120., 900., m) * smoothstep(21500., 15000., m); gl_Position = projectionMatrix * p; }`,
    fragmentShader: LIGHT + `varying vec2 u; varying vec3 view, side; varying float thick, a; uniform sampler2D map; void main() { float t = texture2D(map, u).a, m = length(view); if (t * a < .004) discard; vec3 up = normalize(cam), dir = toWorld * (view / m), n = normalize(toWorld * side); float s = dot(up, sun), day = smoothstep(-.10, .12, s), l = dot(n, sun) * .5 + .5, top = dot(n, up) * .5 + .5; vec3 warm = mix(vec3(1., .62, .42), vec3(1.), smoothstep(0., .28, s)); vec3 lit = mix(vec3(.60, .66, .76), vec3(1.), top * .55 + .2) * .62 + warm * l * .52 * (1. - shade * .5); lit += warm * pow(max(dot(dir, sun), 0.), 8.) * .35 * (1. - t) * (1. - shade); vec3 dim = vec3(.055, .07, .13) + moonOn(up) * vec3(.14, .17, .24) * top; gl_FragColor = vec4(air(mix(dim, min(lit, vec3(1.08)), day), up, dir, m / 1000. * .7), min(1., t * 1.15) * a); if (probing > .5) gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.), vec3(2.2)); }` });
  const clouds = new THREE.Mesh(quad, cloudMat); clouds.frustumCulled = false; clouds.renderOrder = 20; clouds.layers.set(1); scene.add(clouds); let cloudAt = 0; const sky_ = { cover: .35, base: 1400, wind: 6, from: 250 };
  function moveClouds(now, up, lat, lon) {
    const some = Math.round(clamp(sky_.cover * 1.1) * 100) / 100; clouds.visible = some > .04; if (!clouds.visible || now - cloudAt < 350) { return; } cloudAt = now; const [e, n] = frameAt(up), drift = now / 1000 * sky_.wind, dx = -Math.sin(sky_.from * rad) * drift, dy = -Math.cos(sky_.from * rad) * drift, kx = 111195 * Math.cos(Math.round(lat) * rad), ex = lon * kx, ey = lat * 111195, wrap = q => ((q % BOX) + BOX * 1.5) % BOX - BOX / 2, a = quad.attributes.spot.array, b = quad.attributes.turn.array, foot = up.clone().multiplyScalar(R + sky_.base), look = V(0, 0, -1).applyQuaternion(camera.quaternion), p = V(), list = [];
    for (const c of cloudData) { if (c.rank > some) continue; const x = wrap(c.x + dx - ex), y = wrap(c.y + dy - ey), far = Math.hypot(x, y); if (far > 21500) continue; p.copy(foot).addScaledVector(e, x).addScaledVector(n, y).addScaledVector(up, c.z - far * far / 2 / R); const d = p.clone().sub(eye).dot(look); if (d < -c.s) continue; list.push([d, p.x - foot.x, p.y - foot.y, p.z - foot.z, c.s, c.t, c.low]); }
    list.sort((q, w) => w[0] - q[0]); list.forEach((q, i) => { a.set([q[1], q[2], q[3], q[4]], i * 4); b[i * 2] = q[5]; b[i * 2 + 1] = q[6]; }); quad.instanceCount = list.length; quad.attributes.spot.needsUpdate = quad.attributes.turn.needsUpdate = true; put(clouds, foot);
  }

  /* ── Lights for the models (people, planes, cars) and one shadow map shared by everything ── */
  const lamp = new THREE.DirectionalLight(0xffffff, 3), fill = new THREE.HemisphereLight(0xffffff, 0x8090b0, .8), pmrem = new THREE.PMREMGenerator(renderer); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.bias = -.0006; lamp.shadow.normalBias = .04; scene.add(lamp, lamp.target, fill); const torch = new THREE.SpotLight(0xffeed2, 0, 90, .62, .7, 1.4); scene.add(torch, torch.target);
  const LAMP = new THREE.Color(1, .74, .46); camera.layers.enable(1); scene.matrixWorldAutoUpdate = false; /* once a frame, in draw */ let W = 0, H = 0, envSun = null, envMap = null, lastChoice = 0, lastEye = V(), info = {};
  /* what paint, glass and skin reflect: the real surroundings, taken from where the player is. One side of the cube a frame, always from the same spot, then all six are swapped in together; things that move are left out */
  { const draw_ = renderer.render.bind(renderer); renderer.render = (a, c) => { passNo++; draw_(a, c); }; }
  const PROBE = { lit: 1 }, cube = new THREE.WebGLCubeRenderTarget(small ? 64 : 128, { type: THREE.HalfFloatType, generateMipmaps: false }), sides = new THREE.CubeCamera(.4, 4000, cube), mirror = { at: null }; let side = 7, seenAt = null, rested = 0;
  function probe(now, heaven, up, at) {
    if (side > 6) { const moved = seenAt ? seenAt.at.distanceTo(at) : 1e9, high = Math.max(3, S.over.value * 60); if (seenAt && seenAt.cities === cities.size && now - seenAt.now < (moved < high * 40 ? 1600 : 700)) return; if (moved < high && seenAt.sun.angleTo(heaven.sun) < .01 && Math.abs(seenAt.shade - S.shade.value) < .03 && seenAt.cities === cities.size && now - seenAt.now < 5000) return; side = 0; sides.userData.next = { at: at.clone(), sun: heaven.sun.clone(), shade: S.shade.value, cities: cities.size, now }; if (sides.coordinateSystem !== renderer.coordinateSystem) { sides.coordinateSystem = renderer.coordinateSystem; sides.updateCoordinateSystem(); } }
    /* the finished picture always goes into the same place: another one would make every material be checked again */
    const next = sides.userData.next; if (side === 6) { side = 7; mirror.at = pmrem.fromCubemap(cube.texture, mirror.at); if (scene.environment !== mirror.at.texture) scene.environment = mirror.at.texture; seenAt = next; return; } if (seenAt && (rested ^= 1)) return; sides.position.copy(next.at).sub(origin); sides.updateMatrixWorld(true); const cam = sides.children[side], hidden = []; for (const o of scene.children) if (o.visible && o.userData.live) { o.visible = false; hidden.push(o); }
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); S.toWorld.value.setFromMatrix4(cam.matrixWorld); S.shadowMat.value.multiplyMatrices(lamp.shadow.matrix, cam.matrixWorld); S.scanMat.value.multiplyMatrices(S.scanFrom.value, cam.matrixWorld); S.probing.value = 1; renderer.setRenderTarget(cube, side); renderer.clear(); renderer.render(skyScene, cam); renderer.render(scene, cam); renderer.setRenderTarget(null); S.probing.value = 0; hidden.forEach(o => { o.visible = true; }); S.toWorld.value.setFromMatrix4(camera.matrixWorld);
    side++;
  }
  /* v: { eye, quat, fov, ms, focus: point the shadows and streets gather around, split: where the near pass ends, shadow: half width of the shadow square } */
  /* the look of the country the player is in */
  const finish = createFinish(renderer), lens = new THREE.Vector2(), sunSpot = new THREE.Vector2(); const best = small ? 2 : 3; let grade = best, drawnAt = 0;   /* grade 3: everything; 2: fewer samples; 1: no contact shade; 0: smaller picture */
  /* The picture is drawn at one of these sizes and enlarged at the end. Late frames make it smaller, a long calm stretch larger again; if smaller does not help, the size was not the reason and it goes back */
  const SIZES = [1, .86, .74, .64, .55, .48], least = () => { const d = canvas.width / Math.max(1, W); let k = 0; while (k < SIZES.length - 1 && SIZES[k + 1] * d >= .85) k++; return k; }; let res = -1, seen_ = 0, late = 0, calm_ = 0, hold = 0, risen = 0, patience = 6000; const keepUp = now => {
    const d = now - drawnAt; drawnAt = now; if (d <= 0 || d > 250 || now < hold) { seen_ = late = 0; return; } seen_++; if (d > 21) late++; if (seen_ < 60 && late < 8) return; const part = late / seen_; seen_ = late = 0;
    if (part > .1) { if (now - risen < 5000) patience = Math.min(120000, patience * 2); calm_ = 0; if (res < least()) { res = Math.min(least(), res + (part > .5 ? 2 : 1)); hold = now + 250; } else if (part > .3 && grade > 1) { grade--; hold = now + 1500; } } else if (part < .02) { calm_ ||= now; if (now - calm_ > patience && (res > 0 || grade < best)) { if (grade < best) grade++; else res--; risen = now; calm_ = 0; hold = now + 250; } } else calm_ = 0; };
  /* the panels of the game that lie on the picture; the last pass paints their blur, which costs the browser far more */
  let panels = [], panelsAt = -1e9, panes = []; const findPanes = now => { if (now - panelsAt > 500) { panelsAt = now; panels = [...document.querySelectorAll('.lens')]; } panes = []; for (const el of panels) { const b = el.getBoundingClientRect(); if (b.width > 1 && (!el.checkVisibility || el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) && b.right > 0 && b.left < W && b.bottom > 0 && b.top < H) panes.push({ x: b.left, y: b.top, w: b.width, h: b.height, r: Math.min(24, b.height / 2) }); } };
  let landWas = '', landNext = 0, style = styleOf(''); const useLand = cc => { if (cc === landWas) return; landWas = cc; style = styleOf(cc); S.landA.value.set(style.brick, style.shutters, style.aircon, style.grime); S.landB.value.set(1 - style.slate, { uk: .3, west: .75, med: .35, mid: .2, usa: .3, east: .12, north: .1, arab: .35, low: .1 }[style.region] ?? 0, 0, 0); S.clayA.value.set(...style.clay[0]); S.clayB.value.set(...style.clay[1]); };
  const lookUp = (now, lat, lon) => { if (now < landNext) return; landNext = now + 2500; landAt(lat, lon).then(useLand); };
  function draw(now, v) {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w) return info; if (w !== W || h !== H) { W = w; H = h; renderer.setPixelRatio(Math.min(2, devicePixelRatio, Math.max(1, Math.sqrt(3.2e6 / (W * H))))); renderer.setSize(W, H, false); if (res < 0) { const n = canvas.width * canvas.height; res = SIZES.findIndex(k => n * k * k < 2.4e6); if (res < 0) res = SIZES.length - 1; res = Math.min(res, least()); } camera.aspect = W / H; }
    eye.copy(v.eye); if (origin.distanceTo(eye) > 1500) { origin.set(Math.round(eye.x), Math.round(eye.y), Math.round(eye.z)); placed.forEach(o => { o.position.copy(o.userData.at).sub(origin); o.updateMatrixWorld(true); }); }
    const heaven = skyAt(v.ms), up = eye.clone().normalize(), [lat, lon] = latLon(eye), focus = v.focus ?? eye, [fLat, fLon] = latLon(focus); S.sun.value.copy(heaven.sun); S.moon.value.copy(heaven.moon); S.moonlit.value = heaven.moonlit; keepUp(now); S.time.value = now / 1000 % 3600; lookUp(now, fLat, fLon); findPanes(now);
    const alt = eye.length() - R, agl = Math.max(.1, alt - groundAt(lat, lon)); S.cam.value.copy(eye).divideScalar(R); S.high.value = alt / 1000; S.over.value = agl / 1000; weatherNow(now, up);
    camera.position.copy(eye).sub(origin); camera.quaternion.copy(v.quat); camera.fov = v.fov ?? 60; const far = Math.sqrt(Math.max(1, eye.lengthSq() - R * R)) + 420000, split = v.split ?? 45; camera.near = .1; camera.far = far; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); S.toWorld.value.setFromMatrix4(camera.matrixWorld); skyMat.uniforms.moonDir.value.copy(heaven.moon).multiplyScalar(60.3).sub(S.cam.value).normalize();
    if (now - lastChoice > 140 || eye.distanceTo(lastEye) > 400) { lastChoice = now; lastEye.copy(eye); chooseTiles(v.around ?? 500); chooseCities(fLat, fLon, agl); paint(fLat, fLon, agl); hangSigns(fLat, fLon, agl); layRunways(); }
    moveClouds(now, up, lat, lon); fall(now, up, lat, lon, v.speed); { const b = beam_; S.beam.value = b ? b.power : 0; torch.intensity = b ? b.power * 260 : 0; if (b) { S.beamAt.value.copy(b.at).sub(eye); S.beamTo.value.copy(b.to); torch.position.copy(b.at).sub(origin); torch.target.position.copy(torch.position).add(b.to); torch.updateMatrixWorld(); torch.target.updateMatrixWorld(); } }

    const s = up.dot(heaven.sun), day = smooth(-.12, .10, s), moonUp = heaven.moonlit * smooth(0, .3, up.dot(heaven.moon)), key = s > -.06 ? heaven.sun : moonUp > .1 ? heaven.moon : up, clear = (1 - S.shade.value * .85) * Math.exp(-S.fog.value * .12), size = v.shadow ?? 150, tone = smooth(0, .3, s);
    const texel = size * 2 / 2048, F = frameAt(key), f = focus.clone(), snap = d => { const q = f.dot(d); f.addScaledVector(d, Math.round(q / texel) * texel - q); }; snap(F[0]); snap(F[1]); lamp.target.position.copy(f).sub(origin); lamp.position.copy(lamp.target.position).addScaledVector(key, 900); if (key.dot(up) < .04) lamp.position.addScaledVector(up, 40); lamp.target.updateMatrixWorld(); lamp.updateMatrixWorld();
    const sc = lamp.shadow.camera; sc.up.copy(F[1]); if (sc.right !== size) { Object.assign(sc, { left: -size, right: size, top: size, bottom: -size, near: 100, far: 1900 }); sc.updateProjectionMatrix(); }
    lamp.color.setRGB(key === heaven.sun ? 1 : .66, key === heaven.sun ? .70 + .30 * tone : .76, key === heaven.sun ? .46 + .5 * tone : 1); lamp.intensity = (key === heaven.sun ? .4 + 2.3 * smooth(-.06, .22, s) : .25 + .9 * moonUp) * clear; fill.position.copy(up); fill.color.setRGB(.60 + .4 * day, .70 + .3 * day, 1); fill.groundColor.setRGB(.10 + .34 * day, .11 + .34 * day, .20 + .22 * day); fill.intensity = .8 + .75 * day; { const town = cities.size && agl < 60 ? (1 - day) : 0; fill.color.lerp(LAMP, town * .62); fill.groundColor.lerp(LAMP, town * .30); fill.intensity += town * .95; }
    if (!envMap) { S.probing.value = 1; envMap = pmrem.fromScene(skyScene, .02, .1, 10); S.probing.value = 0; scene.environment = envMap.texture; }
    for (const o of scene.children) if (o.visible) o.updateMatrixWorld(); probe(now, heaven, up, focus.distanceTo(eye) < 60 ? focus.clone().addScaledVector(up, 1.3) : eye); scene.environmentIntensity = PROBE.lit * (1.55 + 1.3 * (1 - day)); fill.intensity *= seenAt ? .26 : 1;
    finish.size(Math.round(canvas.width * SIZES[res]), Math.round(canvas.height * SIZES[res]), grade > 2 ? 4 : grade ? 2 : 0); renderer.setRenderTarget(finish.target); renderer.shadowMap.needsUpdate = true; renderer.clear(); finish.partly(() => renderer.render(skyScene, camera));
    camera.near = split; camera.updateProjectionMatrix(); S.shadowMat.value.multiplyMatrices(lamp.shadow.matrix, camera.matrixWorld); S.scanMat.value.multiplyMatrices(S.scanFrom.value, camera.matrixWorld); camera.layers.enable(1); const calls0 = renderer.info.render; finish.partly(() => renderer.render(scene, camera)); if (lamp.shadow.map) S.shadowMap.value = lamp.shadow.map.texture; const tris = calls0.triangles, calls = calls0.calls;
    renderer.clearDepth(); camera.near = v.near ?? .12; camera.far = split * 1.02; camera.updateProjectionMatrix(); camera.layers.disable(1); renderer.render(scene, camera); camera.layers.enable(1); const nearWas = camera.near, farWas = camera.far; camera.near = v.near ?? .12; camera.far = far; camera.updateProjectionMatrix();
    { const t = Math.tan(camera.fov * rad / 2), p = heaven.sun.clone().applyQuaternion(camera.quaternion.clone().invert()), ahead = -p.z; lens.set(t * camera.aspect, t); let low = 0; if (ahead > .05) { sunSpot.set(p.x / ahead / lens.x * .5 + .5, p.y / ahead / lens.y * .5 + .5); const out = Math.max(Math.abs(sunSpot.x - .5), Math.abs(sunSpot.y - .5)); low = .55 * smooth(1.1, .5, out) * smooth(-.04, .03, s) * (1 - .6 * smooth(.25, .8, s)) * (1 - S.shade.value); } finish.show({ near: nearWas, far: farWas, lens, sun: low > .001 ? sunSpot : null, low, day, shade: grade > 1, now, panes, screen: [W, H] }); }
    return info = { alt, agl, lat, lon, day, sunHeight: Math.asin(clamp(s, -1, 1)) / rad, settled, citySettled, painted: !!near.at && near.at.version === version, tiles: shown.length, waiting: wanted.length + running, refused, cities: cities.size, triangles: tris, calls, workerDead };
  }
  /* real weather at a place, from Open-Meteo; keeps calm air if it does not answer */
  async function weather(lat, lon) {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,precipitation,snowfall,snow_depth,weather_code,visibility&wind_speed_unit=ms&timezone=auto`, { signal: AbortSignal.timeout(12000) }); if (!res.ok) throw new Error('Weather answered ' + res.status);
    const j = await res.json(), c = j.current, code = c.weather_code ?? 0, perHour = 3600 / (c.interval || 900), snowing = /^(7[1-7]|8[56])$/.test(code) || c.snowfall > 0, mm = c.precipitation * perHour;      // the service gives the sum of the last quarter of an hour
    const least = { 51: .3, 53: .6, 55: 1.2, 56: .4, 57: 1, 61: 1, 63: 3.5, 65: 9, 66: 1, 67: 5, 80: 2, 81: 5, 82: 14, 95: 6, 96: 9, 99: 14, 71: .6, 73: 1.6, 75: 4, 77: .5, 85: 1, 86: 4 }[code] ?? 0, fall_ = Math.max(least, mm);
    return { real: true, code, zone: j.timezone, offset: j.utc_offset_seconds, temp: c.temperature_2m, feels: c.apparent_temperature, damp: c.relative_humidity_2m, wind: c.wind_speed_10m, gust: c.wind_gusts_10m, from: c.wind_direction_10m, cover: c.cloud_cover / 100, rain: snowing ? 0 : fall_, snow: snowing ? fall_ : 0, depth: c.snow_depth ?? 0, storm: code >= 95, visibility: Math.min(c.visibility ?? 24000, code === 45 || code === 48 ? 900 : 1e6) };
  }
  /* cover 0 to 1, wind m/s and where it comes from, visibility m, rain and snow mm an hour, depth of lying snow m, storm. Changes come in over a few seconds unless now is set */
  function setWeather(w, now = false) {
    Object.assign(sky_, { cover: w.cover, wind: Math.max(1, w.wind), from: w.from }); const km = (w.visibility >= 24000 ? 40000 : Math.max(40, w.visibility)) / 1000, rain = w.rain ?? 0, snow = w.snow ?? 0, all = 3 / km;      // at the distance called visibility 5% of the contrast is left
    Object.assign(sought, { shade: smooth(.5, 1, w.cover) * .9, murk: clamp(all * 9.75, .7, 3), fog: Math.max(0, all - 3 / 9.75), wetness: rain > 0 ? clamp(.55 + rain * .12, 0, 1) : 0, raining: clamp(rain / 6, 0, 1), snowy: clamp(Math.max((w.depth ?? 0) * 12, snow > 0 ? .35 + snow * .12 : 0), 0, 1), rain, snow, storm: !!w.storm }); if (now) for (const k of ['shade', 'murk', 'fog', 'wetness', 'raining', 'snowy']) S[k].value = sought[k]; cloudAt = 0;
  }
  const sought = { shade: 0, murk: 1, fog: 0, wetness: 0, raining: 0, snowy: 0, rain: 0, snow: 0, storm: false }; let tick = 0, nextFlash = 0, bolt = null, onThunder = null, beam_ = null;
  function weatherNow(now, up) {
    const dt = clamp((now - tick) / 1000, 0, .1); tick = now; for (const [k, t] of [['shade', 2], ['murk', 2], ['fog', 2], ['wetness', sought.wetness > S.wetness.value ? 6 : 60], ['raining', 1.5], ['snowy', 5]]) S[k].value += (sought[k] - S[k].value) * (1 - Math.exp(-dt / t));
    if (sought.storm && now > nextFlash) { if (nextFlash) { const km = .4 + Math.random() ** 1.5 * 9; bolt = { t: now, k: clamp(1.5 / (1 + km * .5), .15, 1), beats: [0, 70 + Math.random() * 60, 190 + Math.random() * 160] }; onThunder?.(km * 1000 / 343, bolt.k); } nextFlash = now + 5000 + Math.random() * 16000; } if (!sought.storm) nextFlash = 0;
    let f = 0; if (bolt) { for (const b of bolt.beats) { const t = now - bolt.t - b; if (t > 0) f = Math.max(f, Math.exp(-t / 60)); } if (now - bolt.t > 1500) bolt = null; else f *= bolt.k; } S.flash.value = f;
  }
  /* rain and snow around the eye: every drop falls at its real speed and is as long as an eye sees it move */
  const DROPS = small ? 2600 : 7000, BOXR = 26, fallGeo = new THREE.InstancedBufferGeometry(); { const p = new THREE.PlaneGeometry(1, 1); fallGeo.index = p.index; fallGeo.attributes.position = p.attributes.position; fallGeo.attributes.uv = p.attributes.uv; const r = seeded(5); fallGeo.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: DROPS * 4 }, () => r()), 4)); }
  const fallMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: fresh({ shift: { value: V() }, rush: { value: V() }, east: { value: V() }, north: { value: V() }, flake: { value: 0 } }),
    vertexShader: `attribute vec4 seed; uniform vec3 shift, rush, east, north, cam; uniform float flake, time; varying vec2 u; varying float a; void main() { u = uv; vec3 up = normalize(cam), p = mod(seed.xyz * ${BOXR}. + shift * vec3(1., 1., .85 + .3 * seed.w), ${BOXR}.) - 13.; if (flake > .5) p.xy += vec2(sin(time * (.8 + seed.w) + seed.x * 40.), cos(time * (.7 + seed.w) + seed.y * 40.)) * .35;
      vec3 at = east * p.x + north * p.y + up * p.z, way = east * rush.x + north * rush.y + up * rush.z; float v = length(way), m = length(at); way /= max(v, .01); vec3 side = normalize(cross(way, at)); vec2 q = position.xy; if (flake > .5) { float k = .012 + .012 * seed.w; at += side * q.x * k + way * q.y * max(k, v * .008); } else at += side * q.x * (.0024 + m * .0011) + way * q.y * min(2.5, v * .022); a = smoothstep(13., 9., m) * smoothstep(.3, 1.2, m); gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.); }`,
    fragmentShader: LIGHT + `uniform float flake; varying vec2 u; varying float a; void main() { vec3 up = normalize(cam); float s = dot(up, sun), day = smoothstep(-.10, .12, s); vec2 q = abs(u - .5) * 2.; float k = flake > .5 ? smoothstep(1., .2, length(q)) * .9 : (1. - q.x * q.x) * smoothstep(1., .3, q.y) * .62; vec3 c = mix(vec3(.20, .23, .30), flake > .5 ? vec3(.95) : horizonLight(s, .4) * 1.05, day) * (1. + flash * 4.); gl_FragColor = vec4(c, k * a); if (probing > .5) gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.), vec3(2.2)); }` });
  const falling = new THREE.Mesh(fallGeo, fallMat); falling.frustumCulled = false; falling.renderOrder = 20; falling.visible = false; scene.add(falling); const drift = V(), eyeWas = V(); let fallAt = 0;
  function fall(now, up, lat, lon) {
    const dt = clamp((now - fallAt) / 1000, .001, .1); fallAt = now; const snow = sought.snow > sought.rain, much = snow ? sought.snow / 4 : Math.sqrt(sought.rain / 12), count = Math.round(DROPS * clamp(much, 0, 1)), agl = S.over.value * 1000; falling.visible = count > 0 && agl < sky_.base - 100; const move = eye.clone().sub(eyeWas); eyeWas.copy(eye); if (!falling.visible) return; if (move.length() > 60) move.set(0, 0, 0);
    const [e, n] = frameAt(up), w = Math.max(0, sky_.wind) * .7, vel = V(-Math.sin(sky_.from * rad) * w, -Math.cos(sky_.from * rad) * w, snow ? -1.1 : -(4.5 + 3.2 * clamp(much, 0, 1))), mine = V(move.dot(e), move.dot(n), move.dot(up)); drift.addScaledVector(vel, dt).sub(mine); for (const k of ['x', 'y']) drift[k] = ((drift[k] % BOXR) + BOXR) % BOXR; drift.z %= BOXR * 2000; const U = fallMat.uniforms; U.shift.value.copy(drift); U.rush.value.copy(vel).addScaledVector(mine, -1 / dt); U.east.value.copy(e); U.north.value.copy(n); U.flake.value = snow ? 1 : 0; fallGeo.instanceCount = count; put(falling, eye.clone());
  }
  const project = at => { const p = at.clone().sub(origin).project(camera); return p.z < 1 && p.z > -1 ? [(p.x * .5 + .5) * W, (.5 - p.y * .5) * H] : null; };
  return { THREE, scene, camera, renderer, warm, uniforms: S, PROBE, fresh, white, put, remove: o => { scene.remove(o); placed.delete(o); }, origin, eye, draw, groundAt, setSurvey, groundReady, kindAt, solidsNear, inside, roofAt, cities, allFields, fieldsIn, weather, setWeather, air: sought, set onThunder(f) { onThunder = f; }, set beam(b) { beam_ = b; }, clouds: sky_, project, info: () => info, finish, get panes() { return panes; }, get grade() { return grade; }, set grade(g) { grade = g; }, get size() { return SIZES[Math.max(0, res)]; }, set size(k) { res = Math.max(0, SIZES.indexOf(k)); hold = performance.now() + 6e4; }, get style() { return style; }, get land() { return landWas; }, get version() { return version; }, get painted() { return kinds.map(k => k && k.version).join(); }, nearRunway: (lat, lon) => level(fieldsIn(lat, lat, lon, lon).map(f => ({ ...f, elev: 1 })), lat, lon, 0) > .97, set reach(m) { reachCity = m; }, small };
}
