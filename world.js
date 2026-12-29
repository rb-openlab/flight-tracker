/* The 3D world, at true scale. Units are kilometres; the Earth is centred on 0,0,0.
   Ground: Sentinel-2 imagery draped over real terrain. Low down: buildings, roads and runways.
   Sky, light and Moon follow the real positions of the Sun and Moon at the moment shown. */
import * as THREE from 'three';
import { createClouds, createGlare } from './games/clouds-from-space.js';
const R = 6371, rad = Math.PI / 180, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const onGlobe = (lat, lon) => V(Math.cos(lat * rad) * Math.cos(lon * rad), Math.sin(lat * rad), -Math.cos(lat * rad) * Math.sin(lon * rad));
const latLon = n => [Math.asin(clamp(n.y, -1, 1)) / rad, Math.atan2(-n.z, n.x) / rad];
const slerp = (a, b, t) => { const w = a.angleTo(b); return w < 1e-9 ? a.clone() : a.clone().multiplyScalar(Math.sin((1 - t) * w)).addScaledVector(b, Math.sin(t * w)).normalize(); };

/* Where the Sun and Moon stand over the Earth (right ascension and declination, then turned by the Earth's rotation) */
export function skyAt(ms) {
  const n = ms / 86400000 + 2440587.5 - 2451545, T = n / 36525, e = (23.439 - .0130 * T) * rad, S = d => Math.sin(d * rad);
  const over = (lon, lat) => {
    const l = lon * rad, b = lat * rad, ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l)) / rad;
    const dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l)) / rad;
    return { ra: (ra + 360) % 360, dec, at: onGlobe(dec, ra - (280.46062 + 360.98564737 * n) % 360) };
  };
  const g = 357.528 + .9856003 * n;
  const sun = over(280.46 + .9856474 * n + 1.915 * S(g) + .02 * S(2 * g), 0);
  const moon = over(218.32 + 481267.881 * T + 6.29 * S(135 + 477198.87 * T) - 1.27 * S(259.3 - 413335.36 * T) + .66 * S(235.7 + 890534.22 * T) + .21 * S(269.9 + 954397.74 * T) - .19 * S(357.5 + 35999.05 * T) - .11 * S(186.5 + 966404.03 * T),
    5.13 * S(93.3 + 483202.02 * T) + .28 * S(228.2 + 960400.89 * T) - .28 * S(318.3 + 6003.15 * T) - .17 * S(217.6 - 407332.21 * T));
  return { sun, moon, moonlit: (1 - sun.at.dot(moon.at)) / 2 };
}

/* ───────── Shared light ───────── */
const LIGHT = /* glsl */`
  uniform vec3 sun, moon, cam; uniform float moonlit, high;      // cam: camera from the Earth's centre in Earth radii; high: camera height, km
  float dayAt(float s) { return smoothstep(-.13, .09, s); }
  vec3 horizonLight(float s, float toward) {
    vec3 c = mix(vec3(.07,.10,.27), vec3(.78,.875,.955), dayAt(s));
    float dusk = exp(-pow((s - .005) / .11, 2.)) * toward;
    return mix(c, vec3(1., .64, .40), min(1., dusk * 1.05));
  }
  float towardSun(vec3 up, vec3 dir) {
    vec3 a = normalize(dir - up * dot(dir, up) + 1e-5), b = normalize(sun - up * dot(sun, up) + 1e-5);
    return .22 + .78 * pow(dot(a, b) * .5 + .5, 2.);
  }
  float moonOn(vec3 n) { return moonlit * smoothstep(-.02, .35, dot(n, moon)); }
  /* air between the camera and a point on the ground, thinner with height */
  vec3 air(vec3 c, vec3 up, vec3 dir, float dist) {
    float h = max(high, .02), tau = dist * 8. * (1. - exp(-h / 8.)) / h / 78.;
    return mix(c, horizonLight(dot(up, sun), towardSun(normalize(cam), dir)), 1. - exp(-tau));
  }
  float hash2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1,0)), f.x), mix(hash2(i + vec2(0,1)), hash2(i + 1.), f.x), f.y); }`;

const image = (url, opts) => fetch(url, { signal: AbortSignal.timeout(25000) }).then(r => { if (!r.ok) throw new Error(`${r.status} for ${url}`); return r.blob(); }).then(b => createImageBitmap(b, opts));
const flat = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
const TILE_LON = (x, z) => x / 2 ** z * 360 - 180, TILE_LAT = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) / rad;
const tileX = (lon, z) => (lon + 180) / 360 * 2 ** z, tileY = (lat, z) => (1 - Math.asinh(Math.tan(clamp(lat, -85, 85) * rad)) / Math.PI) / 2 * 2 ** z;

/* ───────── Terrain heights (AWS open terrain tiles) ───────── */
const heights = new Map(), decoder = new OffscreenCanvas(256, 256).getContext('2d', { willReadFrequently: true });
function heightTile(z, x, y) {
  const key = `${z}/${x}/${y}`; let h = heights.get(key);
  if (!h) {
    h = { data: null }; heights.set(key, h);
    h.ready = image(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${key}.png`, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).then(bmp => {
      decoder.drawImage(bmp, 0, 0); const px = decoder.getImageData(0, 0, 256, 256).data, out = new Int16Array(65536);
      for (let i = 0; i < 65536; i++) out[i] = px[i * 4] * 256 + px[i * 4 + 1] - 32768;       // below zero is sea depth
      h.data = out;
    }).catch(() => { h.data = new Int16Array(65536); });      // no data: sea level
    if (heights.size > 260) heights.delete(heights.keys().next().value);
  }
  return h;
}
function sample(data, u, v) {                                 // bilinear, u and v from 0 to 1
  const x = clamp(u * 256 - .5, 0, 255), y = clamp(v * 256 - .5, 0, 255), i = Math.min(254, x | 0), j = Math.min(254, y | 0), a = x - i, b = y - j, k = j * 256 + i;
  return (data[k] * (1 - a) + data[k + 1] * a) * (1 - b) + (data[k + 256] * (1 - a) + data[k + 257] * a) * b;
}

/* ───────── Aircraft: Flightradar24's open models (GPL-2.0) in glTF 1.0, which three.js no longer reads ───────── */
const FLEET = 'https://cdn.jsdelivr.net/gh/Flightradar24/fr24-3d-models@dd53267690c6a4ecbb290a3acf0284333a5d68a9/models/';
const MODEL = Object.fromEntries(`a318 A318|a319 A319 A19N|a320 A320 A20N|a321 A321 A21N|a332 A332 A338 A310 A306|a333 A333 A339|a343 A342 A343|a346 A345 A346|a359 A359 A35K|a380 A388|b736 B736 B735|b737 B737 B37M B733 B712|b738 B738 B38M B734|b739 B739 B39M B3XM|b744 B744|b748 B748|b752 B752|b753 B753|b762 B762|b763 B763|b764 B764|b772 B772 B77L|b773 B773 B77W B779|b788 B788|b789 B789 B78X|cs100 BCS1|cs300 BCS3|crj700 CRJ7|crj900 CRJ9 CRJX|e170 E170 E75L E75S|e190 E190 E195 E290 E295|q400 DH8D|atr42 AT72 AT75 AT76`.split('|').flatMap(s => { const [m, ...t] = s.split(' '); return t.map(x => [x, m]); }));

/* the nearest shape for types without a model of their own, from their class: L2J is a landplane with 2 jets, then its weight L, M or H */
function similar(kind = '') {
  const [body, n, engine] = kind, heavy = kind.endsWith('H');
  if (body === 'H' || body === 'G' || body === 'T') return 'heli';
  if (engine === 'J') return heavy ? (n === '4' ? 'a343' : 'b763') : n === '4' ? 'bae146' : 'citation';
  if (engine === 'T') return n === '1' || kind.endsWith('L') ? 'pa28' : 'atr42';
  return engine === 'P' || engine === 'E' ? 'pa28' : kind ? 'ask21' : 'a320';
}

/* the nearest shape for types the aircraft list does not know, from their class: L2J is a landplane with 2 jets, then its weight L, M or H */
function nearestType(kind = '') {
  const [body, n, engine] = kind, heavy = kind.endsWith('H');
  if (body === 'H' || body === 'G' || body === 'T') return 'EC35';
  if (engine === 'J') return heavy ? (n === '4' ? 'A343' : 'B763') : n === '4' ? 'B462' : 'C56X';
  if (engine === 'T') return n === '1' || kind.endsWith('L') ? 'P28A' : 'AT72';
  return engine === 'P' || engine === 'E' ? 'P28A' : kind ? 'GLID' : 'A320';
}

/* a page opened straight from disk may not start a worker that lives on another site, unless a small local one brings it in */
function engine(createEarth, options) {
  if (new URL(import.meta.url).origin === location.origin) return createEarth(options);
  const Real = window.Worker; window.Worker = class extends Real { constructor(url, o) { super(URL.createObjectURL(new Blob([`import ${JSON.stringify(String(url))};`], { type: 'text/javascript' })), o); } };
  try { return createEarth(options); } finally { window.Worker = Real; }
}

/* ───────── Right behind a plane: the engine of the games, games/earth.js, in metres. It draws on its own canvas above the main one, with the same camera, so the change cannot be seen.
   It starts when the first flight is followed, waits until everything is in place, and steps aside for good where it cannot keep up; the main drawing then simply goes on ───────── */
async function createClose({ canvas, app, calm, airports, renderOver }) {
  const { createEarth } = await import('./games/earth.js');
  const E = engine(createEarth, { canvas, airports, spans: [1600, 9000], onProblem: err => console.warn(err) }), basis = new THREE.Matrix4(); let state = {}, W = 0, H = 0;
  { const finish = E.finish.show; E.finish.show = o => { const v = E.camera.view; if (o.sun && v?.enabled) { o.sun.x -= v.offsetX / W; o.sun.y += v.offsetY / H; } o.shade = false; finish(o); renderOver(E.renderer); }; }      // contact shade reaches 44 metres; the plane is always farther away

  let span = 60, length = 64, rig = null, rigReady = false, rigJob = 0, rigCode = '', fleet = null;
  const aircraft = () => fleet ??= Promise.all([import('./games/planes.js'), fetch(new URL('./games/planes.json', import.meta.url)).then(r => { if (!r.ok) throw new Error('The aircraft list answered ' + r.status); return r.json(); })]).catch(err => { fleet = null; throw err; });
  const skyward = { value: V(0, 1, 0) };
  /* fields and woods below would tint the belly green. The light from below keeps its strength but loses its colour */
  const neutral = shader => { shader.uniforms.skyward = skyward; shader.fragmentShader = 'uniform vec3 skyward;\n' + shader.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
    #if defined(RE_IndirectDiffuse) && defined(RE_IndirectSpecular)
      { float below = .9 * smoothstep(.45, -.25, dot(normal, (viewMatrix * vec4(skyward, 0.)).xyz)); vec3 grey = vec3(.30, .59, .11); irradiance = mix(irradiance, vec3(dot(irradiance, grey)), below); iblIrradiance = mix(iblIrradiance, vec3(dot(iblIrradiance, grey)), below); radiance = mix(radiance, vec3(dot(radiance, grey)), below); }
    #endif`); };
  const trailMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { tint: { value: new THREE.Color() }, power: { value: .5 } },
    vertexShader: `varying vec2 u; void main() { u = uv; vec3 p = position; p.x *= .5 + 2.4 * uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `varying vec2 u; uniform vec3 tint; uniform float power; void main() { float edge = smoothstep(0., .5, .5 - abs(u.x - .5)); gl_FragColor = vec4(tint, edge * smoothstep(0., .05, u.y) * pow(1. - u.y, 1.5) * power); }` });
  const trails = [-1, 1].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 420, 1, 40).translate(0, -210, 0).scale(1, -1, 1).rotateX(Math.PI / 2), trailMat); m.renderOrder = 6; return m; });
  const park = old => { if (!old) return; E.remove(old.root); old.root.remove(...trails); old.root.traverse(m => { if (m.isMesh) m.geometry.dispose(); }); };
  async function choosePlane(type, kind) {
    const job = ++rigJob; pace.was = -1e9; let planes, rows; try { [planes, rows] = await aircraft(); } catch (err) { console.warn(err); if (job === rigJob) setTimeout(() => { if (job === rigJob) choosePlane(type, kind); }, 4000); return; }
    if (job !== rigJob) return; const code = rows[type] ? type : nearestType(kind); if (code === rigCode && rig) return;
    const row = rows[code], next = planes.createRig(E, code, row), old = rig; next.root.visible = rigReady = false; E.scene.add(next.root); rig = next; rigCode = code; park(old); [, , length, span] = row;
    const jets = next.engines.map(p => p.x).filter(x => x > .5), side = jets.length ? jets.reduce((a, b) => a + b, 0) / jets.length : span * .17, y = next.engines.length ? next.engines[0].y : 0;
    trails.forEach((m, i) => { m.position.set((i ? 1 : -1) * side, y, length * .06); m.scale.x = clamp(span / 50, .3, 1.3); });
    const slow = setTimeout(() => { if (rig === next) rigReady = true; }, 5000);                    // the true model is late: show the simpler shape until it is here
    await next.ready; next.root.traverse(m => { for (const t of [m.material].flat()) if (t?.isMeshStandardMaterial) t.onBeforeCompile = neutral; }); if (rig === next) { next.root.add(...trails); await E.warm(next.root); rigReady = true; } clearTimeout(slow);
  }

  /* real weather where the plane is, once it is low enough to matter. Above the clouds the Sun shines whatever they hide */
  const CALM = { cover: .2, wind: 3, from: 250, visibility: 40000 }, air = { at: null, since: -1e9, now: null, set: null, want: null, busy: false };
  function weatherNow(now, up, alt) {
    const low = alt < 16000;
    if (low && !air.busy && (!air.at || air.at.angleTo(up) * R > 40 || now - air.since > 600000) && now - air.since > 2500) {
      const at = up.clone(); if (air.at && air.at.angleTo(up) * R > 150) air.now = null; air.busy = true; air.since = now; air.at = at; E.weather(...latLon(up)).then(w => { air.now = w; }).catch(err => console.warn('Weather', err.message)).finally(() => { air.busy = false; });
    }
    const w = air.now ?? CALM; if (air.set !== w) { E.setWeather(w, !self.on || !air.set); air.set = w; air.want = { ...E.air }; }
    const over = smooth(E.clouds.base + 200, E.clouds.base + 2600, alt), far = smooth(3000, 14000, alt), q = air.want; E.air.shade = q.shade * (1 - over); E.air.murk = q.murk + (1 - q.murk) * far; E.air.fog = q.fog * (1 - far); E.clouds.cover = w.cover * (1 - smooth(16000, 26000, alt));
  }

  /* on: its picture is the one to show. tired: this computer cannot keep up with it, even with the smallest picture */
  const pace = { was: 0, seen: 0, late: 0, bad: 0, turn: 0, since: 0 };
  const self = { on: false, tired: false, choosePlane, pause: () => { pace.was = -1e9; }, settled: () => rigReady && !!state.settled && !!state.nearby, info: () => ({ triangles: state.triangles, tiles: state.tiles, waiting: state.waiting, grade: E.grade, size: E.size }),
    /* o: camera (kilometres), pose, right, at (the plane), ms, day. Until its picture is wanted it draws only every third time, and after a minute without getting ready it leaves the view to the main drawing */
    draw(now, o) {
      if (!self.on) { if (now - pace.was > 1000) { pace.since = now; E.size = devicePixelRatio > 1.4 ? .74 : 1; } if (now - pace.since > 60000) { self.tired = true; return; } if (pace.turn++ % 3) return; }
      W = app.clientWidth; H = app.clientHeight; const { camera, pose, right } = o, { up, ahead } = pose, c = camera.view, t = calm ? 0 : now / 1000, dt = clamp((now - pace.was) / 1000, 0, .1); if (c?.enabled) E.camera.setViewOffset(W, H, c.offsetX, c.offsetY, W, H); else if (E.camera.view) E.camera.clearViewOffset();
      const at = o.at.clone().multiplyScalar(1000);
      if (rig) {
        const m = rig.root; m.visible = rigReady; m.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, ahead.clone().negate())); m.rotateX(pose.pitch * rad + Math.sin(t * .37) * .006); m.rotateZ(Math.sin(t * .5) * .022); skyward.value.copy(up); E.put(m, at);
        rig.update(calm ? 0 : dt, calm ? 700 : now, { gear: 0, engine: .8, flaps: 0, rolling: 0, night: 1 - o.day, land: 0 });
        const cold = pose.alt > 7500; trails.forEach(m => { m.visible = cold; }); trailMat.uniforms.tint.value.setRGB(1, .88 + .12 * o.day, .82 + .18 * o.day); trailMat.uniforms.power.value = .10 + .45 * o.day;
      }
      weatherNow(now, up, pose.alt); state = E.draw(now, { eye: camera.position.clone().multiplyScalar(1000), quat: camera.quaternion, fov: camera.fov, ms: o.ms, focus: at, shadow: Math.max(110, span * 1.6), split: 45, near: .3, around: 700 });
      const d = now - pace.was; pace.was = now; if (!self.on || d <= 0 || d > 250) { pace.seen = pace.late = 0; return; } pace.seen++; if (d > 21) pace.late++;
      if (pace.seen >= 120) { pace.bad = pace.late / pace.seen > .15 && E.size < .7 ? pace.bad + 1 : 0; pace.seen = pace.late = 0; if (pace.bad >= 3) self.tired = true; }
    } };
  return self;
}

/* ───────── World ───────── */
export function createWorld({ canvas, closeCanvas, airports, app, calm, onReveal, onProblem, onPick, onPlace }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.autoClear = false;
  const small = Math.min(innerWidth, innerHeight) < 600;
  const world = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, 1, 1000);
  const S = { sun: { value: V(1, 0, 0) }, moon: { value: V(0, 1, 0) }, moonlit: { value: 0 }, cam: { value: V(2, 0, 0) }, high: { value: 1000 } };
  const eye = V(2 * R, 0, 0);                                 // camera, km from the Earth's centre

  /* Sky, Sun, Moon and stars */
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { ...S, moonDir: { value: V(0, 1, 0) } },
    vertexShader: `varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position.z = 0.; }`,
    fragmentShader: LIGHT + /* glsl */`
      varying vec3 dir; uniform vec3 moonDir;
      float hash(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main() {
        vec3 d = normalize(dir), up = normalize(cam); float r = length(cam), dip = acos(min(1., 1. / r));
        float above = max(0., asin(clamp(dot(d, up), -1., 1.)) + dip), space = smoothstep(60., 1200., high);
        above *= 1. + space * 3.;
        vec3 az = normalize(d - up * dot(d, up) + 1e-5), ground = up * cos(dip) + az * sin(dip);
        float s = dot(ground, sun), day = smoothstep(-.12, .10, dot(up, sun)) * (1. - space), toward = towardSun(up, az);
        vec3 zenith = mix(vec3(.022, .038, .145) + moonOn(up) * vec3(.02, .03, .06), vec3(.40, .62, .90), day);
        vec3 c = mix(zenith, horizonLight(s, toward), exp(-above * mix(mix(26., 5., day), 30., space)));
        float dusk = exp(-pow((s + .02) / .13, 2.)) * toward * (1. - day * .75);
        c += (vec3(.34, .20, .50) * exp(-above * 15.) * .8 + vec3(1., .74, .46) * exp(-above * 60.) * .28) * dusk;
        vec3 cell = floor(d * 210.), f = fract(d * 210.) - .5;
        c += step(.993, hash(cell)) * smoothstep(.34, 0., length(f)) * (1. - day) * smoothstep(.04, .3, above) * .75;
        if (above > 0.) {
          float a = acos(clamp(dot(d, sun), -1., 1.));                       // the Sun
          vec3 tone = mix(vec3(1., .62, .32), vec3(1., .97, .90), smoothstep(-.02, .3, dot(up, sun)));
          c += tone * (smoothstep(.0125, .0105, a) * 1.4 + exp(-a * 26.) * .42 + exp(-a * 5.) * .13);
          float m = acos(clamp(dot(d, moonDir), -1., 1.)), size = .013;       // the Moon, a little enlarged, lit from where the Sun is
          if (m < size) {
            vec3 x = normalize(cross(moonDir, vec3(0., 1., .01))), y = cross(x, moonDir); vec2 q = vec2(dot(d, x), dot(d, y)) / sin(size);
            float z = sqrt(max(0., 1. - dot(q, q))); vec3 n = x * q.x + y * q.y - moonDir * z;
            float lit = smoothstep(-.04, .22, dot(n, sun)), sea = .74 + .26 * smoothstep(.35, .62, noise(q * 2.4 + 7.));
            c = mix(c, max(c, mix(c, vec3(.98, .96, .90) * sea, .06 + .94 * lit)), smoothstep(size, size * .94, m));
          }
          c += vec3(.55, .62, .80) * exp(-m * 26.) * .22 * moonlit * (1. - day);
        }
        gl_FragColor = vec4(c, 1.);
      }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), skyMat); sky.frustumCulled = false; sky.renderOrder = -10;
  const skyScene = new THREE.Scene(); skyScene.add(sky);

  /* ── Ground tiles ── */
  const N = 32, dark = flat(0, 0, 0), ocean = flat(16, 38, 62);
  const groundVertex = `attribute float h; attribute vec3 lay; varying vec2 u; varying vec3 up, n, view; varying float height; uniform vec3 centre;
    void main() { u = uv; height = h; up = normalize(centre + position); n = lay; vec4 p = modelViewMatrix * vec4(position, 1.); view = p.xyz; gl_Position = projectionMatrix * p; }`;
  const groundFragment = LIGHT + /* glsl */`
    varying vec2 u; varying vec3 up, n, view; varying float height; uniform sampler2D map, night, cloudMap; uniform vec4 nightBox; uniform float width, cloudOn; uniform mat3 toWorld;
    float cloudAt(vec3 q) { q = normalize(q); return texture2D(cloudMap, vec2(atan(-q.z, q.x) / 6.2831853 + .5, asin(clamp(q.y, -1., 1.)) / 3.1415927 + .5)).r; }
    /* light thrown back by a sea full of small waves: every wave is a little mirror, and the wind decides how far they lean */
    float glitter(vec3 eye, vec3 lamp, vec3 up, float wind) { vec3 h = normalize(lamp - eye); float c = max(dot(h, up), .05), lean = (1. - c * c) / (c * c), rough = .003 + .00512 * wind; return exp(-lean / rough) / (c * c * c * c) * (.02 + .98 * pow(1. - max(dot(h, lamp), 0.), 5.)) * .04 / (rough * max(dot(up, -eye), .12)); }
    void main() {
      float dist = length(view); vec3 dir = toWorld * (view / dist), land = texture2D(map, u).rgb;
      float close = 1. - smoothstep(.4, 5., dist);
      if (close > 0.) { vec2 m = u * width * 1000.; land *= 1. + close * ((noise(m / 2.5) - .5) * .20 + (noise(m / 9.) - .5) * .22 + (noise(m / 31.) - .5) * .16); }
      float s = dot(up, sun), day = smoothstep(-.10, .12, s), water = smoothstep(.02, .10, land.b - land.r) * smoothstep(.40, .22, land.g) * step(height, 30.);
      float deep = (1. - smoothstep(-45., -6., height)) * smoothstep(-.12, -.04, land.b - land.r); water = max(water, deep);
      vec3 face = normalize(mix(n, up, water)); float sunny = max(dot(face, sun), 0.);
      vec3 base = mix(pow(land, vec3(.80)) * 1.12, mix(vec3(.055, .16, .27) + land * .35, vec3(.07, .205, .34), deep), water);
      vec3 lit = base * (vec3(.42, .47, .55) + vec3(1., .95, .86) * mix(vec3(1., .72, .5), vec3(1.), smoothstep(0., .3, s)) * (.25 + .85 * sqrt(sunny)) * smoothstep(-.05, .15, s));
      lit = 1.32 * lit / (1. + .42 * lit); lit = mix(lit, lit / (1. + .30 * dot(lit, vec3(.3, .5, .2))) * vec3(.97, .99, 1.02), smoothstep(200., 3000., high));
      vec3 mirror = reflect(dir, up);
      float wind = 3. + 7. * noise(up.xy * 9. + up.z * 7.); lit += water * (mix(vec3(1., .62, .34), vec3(1., .94, .82), smoothstep(0., .35, s)) * min(1.6, glitter(dir, sun, up, wind) * 9.) * smoothstep(-.02, .06, s) + horizonLight(s, .4) * pow(1. - max(dot(-dir, up), 0.), 5.) * .4);
      float glow = smoothstep(.20, .92, dot(texture2D(night, nightBox.xy + u * nightBox.zw).rgb, vec3(.4, .4, .2))), m = moonOn(up);
      vec3 black = base * (vec3(.10, .135, .25) + vec3(.26, .32, .46) * m * (.4 + .6 * max(dot(face, moon), 0.))) + vec3(.012, .019, .055);
      black += water * vec3(.55, .62, .75) * min(.5, glitter(dir, moon, up, wind) * 1.6) * m;
      float low = 1. - smoothstep(1., 9., high); glow *= mix(1., .16 + .3 * smoothstep(4., 40., dist), low);     // near the ground, lamps and windows take over
      float middle = smoothstep(1., 5., high) * (1. - smoothstep(250., 1800., high));                          // the light map is coarse up close: let streets and fields in the photo shape it
      glow *= mix(1., .10 + .62 * smoothstep(.16, .58, dot(land, vec3(.34, .33, .33))), middle); glow *= 1. - .8 * water * middle;
      float street = mix(1., .35 + 1.1 * smoothstep(.55, .9, noise(u * width * 14.)), close * .8);
      black += (vec3(1., .66, .32) * glow * 1.15 + vec3(1., .9, .7) * glow * glow * .6) * mix(1., .62, smoothstep(300., 2500., high)) * street * mix(1., .4, close);
      if (cloudOn > 0.) {
        vec3 side = sun - up * s; float c0 = cloudAt(up), c1 = cloudAt(up + side * .0045), c2 = cloudAt(up + side * .0016), full = c0 * cloudOn;
        lit *= 1. - .42 * c1 * cloudOn * (1. - c0);                                                            // the shadow they throw
        vec3 tone = mix(vec3(1., .60, .40), vec3(1., .985, .96), smoothstep(-.02, .30, s)); float relief = clamp(.86 + (c0 - c2) * 1.5, .55, 1.12);
        lit = mix(lit, (vec3(.30, .36, .46) + tone * .72 * smoothstep(-.06, .5, s) + tone * .12) * relief, full * .92);
        black = mix(black, black * .30 + vec3(.030, .040, .085) + vec3(.16, .19, .27) * m * relief, full * .85);   // lamps shine through them only faintly
      }
      gl_FragColor = vec4(air(mix(black, lit, day), up, dir, dist), 1.);
    }`;
  const toWorld = { value: new THREE.Matrix3() }, clouds = createClouds(renderer, S.sun), glare = createGlare(renderer), common = { ...S, toWorld, cloudMap: clouds.map, cloudOn: clouds.on };
  const under = new THREE.Mesh(new THREE.SphereGeometry(R - 14, 128, 64), new THREE.ShaderMaterial({ uniforms: { ...common, map: { value: ocean }, night: { value: dark }, nightBox: { value: new THREE.Vector4(0, 0, 0, 0) }, width: { value: 1 }, centre: { value: V(0, 0, 0) } },
    vertexShader: groundVertex.replace('attribute float h; attribute vec3 lay;', 'const float h = 0.;').replace('n = lay;', 'n = up;'), fragmentShader: groundFragment }));
  world.add(under);
  const gridUv = new Float32Array((N + 1) ** 2 * 2 + (N + 1) * 8), gridIndex = [], rim = [];
  for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++) { gridUv[k++] = i / N; gridUv[k++] = 1 - j / N; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; gridIndex.push(a, b, a + 1, b, b + 1, a + 1); }
  for (let i = 0; i <= N; i++) rim.push(i); for (let j = 0; j <= N; j++) rim.push(j * (N + 1) + N); for (let i = N; i >= 0; i--) rim.push(N * (N + 1) + i); for (let j = N; j >= 0; j--) rim.push(j * (N + 1));
  rim.forEach((v, i) => { const k = (N + 1) ** 2 + i; gridUv[k * 2] = gridUv[v * 2]; gridUv[k * 2 + 1] = gridUv[v * 2 + 1]; if (i + 1 < rim.length) gridIndex.push(v, k, rim[i + 1], k, k + 1, rim[i + 1]); });
  const uvAttr = new THREE.BufferAttribute(gridUv, 2), indexAttr = new THREE.BufferAttribute(new Uint16Array(gridIndex), 1);

  let fields = [];                                            // airports: level ground around the runways
  const level = (n, h) => { for (const f of fields) { const d = n.angleTo(f.at) * R; if (d < f.near + 3) h += (f.elev - h) * (1 - smooth(f.near, f.near + 3, d)); } return h; };
  const heightZoom = z => clamp(z - 2, 0, 12);
  /* height of the ground in metres, from whatever detail has loaded */
  function groundAt(n) {
    const [lat, lon] = latLon(n);
    for (let z = 12; z >= 0; z -= 1) { const x = tileX(lon, z), y = tileY(lat, z), t = heights.get(`${z}/${x | 0}/${y | 0}`); if (t?.data) return level(n, Math.max(0, sample(t.data, x % 1, y % 1))); }
    return level(n, 0);
  }

  const tiles = new Map(), nights = new Map(); let running = 0, frame = 0, wanted = [], epoch = 0, refused = 0, streak = 0, pause = 0, loads = 0;
  function nightFor(t) {
    const z = Math.min(8, t.z), k = t.z - z, x = t.x >> k, y = t.y >> k, key = `${z}/${y}/${x}`; let n = nights.get(key);
    if (!n) {
      n = { tex: dark, users: new Set() }; nights.set(key, n);
      image(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/${key}.png`, { imageOrientation: 'flipY' }).then(bmp => {
        n.tex = new THREE.Texture(bmp); n.tex.flipY = false; n.tex.needsUpdate = true; n.users.forEach(u => { u.night.value = n.tex; });
      }).catch(() => {});
    }
    const s = 1 / 2 ** k; n.users.add(t.uniforms); t.uniforms.night.value = n.tex; t.uniforms.nightBox.value.set((t.x - (x << k)) * s, 1 - (t.y - (y << k) + 1) * s, s, s); t.nightKey = n;
  }
  function tileInfo(z, x, y) {
    const key = `${z}/${x}/${y}`; let t = tiles.get(key);
    if (!t) {
      const n = TILE_LAT(y, z), s = TILE_LAT(y + 1, z), w = TILE_LON(x, z), e = TILE_LON(x + 1, z), c = onGlobe((n + s) / 2, (w + e) / 2).multiplyScalar(R);
      t = { z, x, y, key, n, s, w, e, c, r: Math.max(...[[n, w], [s, w], [n, e], [s, e], [(n + s) / 2, w]].map(p => onGlobe(...p).multiplyScalar(R).distanceTo(c))) + Math.min(6, 9 / Math.max(1, z - 4)), width: 40030 / 2 ** z * Math.cos((n + s) / 2 * rad), state: 0, used: 0, tries: 0 };
      tiles.set(key, t);
    }
    return t;
  }
  function load(t) {
    t.state = 1; running++; const mine = epoch, hz = heightZoom(t.z), k = t.z - hz, ht = heightTile(hz, t.x >> k, t.y >> k);
    Promise.all([image(`https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${t.z}/${t.y}/${t.x}.jpg`, { imageOrientation: 'flipY' }), ht.ready]).then(([bmp]) => {
      if (mine !== epoch) { t.state = 0; return; }
      const count = (N + 1) ** 2 + rim.length, pos = new Float32Array(count * 3), up = new Float32Array(count * 3), h = new Float32Array(count), inv = 1 / 2 ** k, ox = (t.x - ((t.x >> k) << k)) * inv, oy = (t.y - ((t.y >> k) << k)) * inv, p = V();
      for (let j = 0, i3 = 0; j <= N; j++) for (let i = 0; i <= N; i++, i3++) {
        const at = onGlobe(TILE_LAT(t.y + j / N, t.z), t.w + (t.e - t.w) * i / N), raw = sample(ht.data, ox + i / N * inv, oy + j / N * inv), m = level(at, Math.max(0, raw));
        h[i3] = m > 0 ? m : Math.min(0, raw); p.copy(at).multiplyScalar(R + m / 1000).sub(t.c); pos.set([p.x, p.y, p.z], i3 * 3);
      }
      const a = V(), b = V(), at = i => p.fromArray(pos, i * 3), W = N + 1;
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {      // slope of the ground, for light and shade
        const q = j * W + i; a.copy(at(j * W + Math.min(N, i + 1))).sub(at(j * W + Math.max(0, i - 1))); b.copy(at(Math.max(0, j - 1) * W + i)).sub(at(Math.min(N, j + 1) * W + i)); a.cross(b).normalize(); up.set([a.x, a.y, a.z], q * 3);
      }
      const drop = Math.min(20, t.width * .03);
      rim.forEach((v, i) => { const q = W * W + i; p.fromArray(pos, v * 3).add(t.c); p.multiplyScalar(1 - drop / R).sub(t.c); pos.set([p.x, p.y, p.z], q * 3); up.set(up.slice(v * 3, v * 3 + 3), q * 3); h[q] = h[v]; });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('lay', new THREE.BufferAttribute(up, 3)); g.setAttribute('h', new THREE.BufferAttribute(h, 1)); g.setAttribute('uv', uvAttr); g.setIndex(indexAttr);
      const map = new THREE.Texture(bmp); map.flipY = false; map.anisotropy = 8; map.needsUpdate = true;
      t.uniforms = { ...common, map: { value: map }, night: { value: dark }, nightBox: { value: new THREE.Vector4() }, width: { value: t.width }, centre: { value: t.c } };
      t.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: t.uniforms, vertexShader: groundVertex, fragmentShader: groundFragment }));
      t.mesh.position.copy(t.c); t.mesh.frustumCulled = false; t.mesh.visible = false; t.mesh.updateMatrixWorld(); t.mesh.matrixAutoUpdate = false; world.add(t.mesh); t.state = 2; loads++; streak = 0;
    }).catch(err => {                                       // a busy server: show the coarser tile and try again a little later
      if (/^404/.test(err.message)) { t.state = 3; return; }
      t.tries++; t.again = performance.now() + Math.min(20000, 600 * 2 ** t.tries) * (.7 + Math.random() * .6); t.state = 0; refused++; pause = performance.now() + Math.min(10000, 500 * 2 ** streak++);
      if (refused === 1 || refused % 50 === 0) console.warn(`Ground tile ${t.key} (${refused} refused so far):`, err.message); if (!loads && refused > 12) onProblem(err);
    }).finally(() => { running--; });
  }
  function drop(t) { if (t.mesh) { world.remove(t.mesh); t.mesh.geometry.dispose(); t.uniforms.map.value.dispose(); t.mesh.material.dispose(); t.nightKey?.users.delete(t.uniforms); } tiles.delete(t.key); }

  const frustum = new THREE.Frustum(), ball = new THREE.Sphere(), shown = []; let settled = false, budget = 0;
  function chooseTiles() {
    frame++; wanted = []; shown.length = 0; budget = 0; let whole = true;
    camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const reach = Math.sqrt(Math.max(1, eye.lengthSq() - R * R)) + 260, detail = small ? .46 : .38, night = eye.clone().normalize().dot(S.sun.value) < .25 || S.high.value > 300;
    const visible = t => { ball.center.copy(t.c); ball.radius = t.r; return eye.distanceTo(t.c) - t.r < reach && frustum.intersectsSphere(ball); };
    const visit = (z, x, y) => {
      const t = tileInfo(z, x, y); if (!visible(t)) return true;
      t.used = frame; const near = Math.max(.02, eye.distanceTo(t.c) - t.r * .75);
      const split = z < 14 && t.width / near > detail && budget < 420;
      if (t.state === 0 && (!split || z < 4 || z % 2 === 0) && !(t.again > performance.now())) wanted.push([z + (z > 5 ? near / 400 : 0), t]);
      if (split) {
        budget++; const mark = shown.length; let all = true;
        for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) all = visit(z + 1, x * 2 + i, y * 2 + j) && all;
        if (all) return true;
        if (t.state !== 2) { if (t.state !== 3) whole = false; return false; }
        shown.length = mark;
      } else if (t.state !== 2) { if (t.state !== 3) whole = false; return false; }          // a tile that does not exist leaves its parent showing
      shown.push(t); if (night && !t.nightKey) nightFor(t); return true;
    };
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) visit(2, x, y);
    tiles.forEach(t => { if (t.mesh) t.mesh.visible = false; }); shown.forEach(t => { t.mesh.visible = true; });
    wanted.sort((a, b) => a[0] - b[0]); for (const [, t] of wanted) { if (running >= 6 || performance.now() < pause) break; load(t); }
    if (tiles.size > 900) [...tiles.values()].filter(t => t.z > 3 && t.state !== 1 && frame - t.used > 30).sort((a, b) => a.used - b.used).slice(0, 300).forEach(drop);
    settled = whole;
  }

  /* ── Buildings, roads and airport surfaces (OpenStreetMap through OpenFreeMap) ── */
  const cityMat = new THREE.ShaderMaterial({ uniforms: common, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 lay, tint; attribute vec3 wall; varying vec3 n, up, view, colour, w; uniform mat3 toWorld; void main() { n = lay; up = normalize(cam); colour = tint; w = wall; vec4 p = modelViewMatrix * vec4(position, 1.); view = p.xyz; gl_Position = projectionMatrix * p; }`.replace('void main', 'uniform vec3 cam; void main'),
    fragmentShader: LIGHT + /* glsl */`
      varying vec3 n, up, view, colour, w; uniform mat3 toWorld;
      void main() {
        float dist = length(view), s = dot(up, sun), day = smoothstep(-.10, .12, s), side = step(0., w.x); vec3 dir = toWorld * (view / dist), c = colour, glowing = vec3(0.);
        if (side > .5) {                                       // windows: glass by day, some lit by night
          vec2 cell = vec2(w.x / 3.2, w.y / 3.3), f = fract(cell); float fine = 1. - smoothstep(.8, 3.5, dist);
          float pane = smoothstep(.14, .2, f.x) * smoothstep(.86, .8, f.x) * smoothstep(.24, .3, f.y) * smoothstep(.84, .78, f.y) * step(1., cell.y);
          pane = mix(.38, pane, fine); c = mix(c, vec3(.24, .31, .38), pane * .62);
          float on = mix(.30, step(.66, hash2(floor(cell) + floor(w.z * 91.))), fine);
          glowing = mix(vec3(1., .72, .38), vec3(.95, .92, .84), hash2(floor(cell) + 3.)) * pane * on * .95;
          c *= .72 + .28 * smoothstep(0., 14., w.y);
        }
        float direct = max(dot(n, sun), 0.); vec3 warm = mix(vec3(1., .72, .5), vec3(1.), smoothstep(0., .3, s));
        vec3 lit = c * (vec3(.54, .57, .62) + warm * sqrt(direct) * .52 * smoothstep(-.05, .12, s));
        vec3 black = c * (vec3(.09, .12, .22) + moonOn(up) * vec3(.10, .13, .20)) + glowing;
        gl_FragColor = vec4(air(mix(black, lit, day), up, dir, dist), 1.);
      }` });
  const roadMat = new THREE.ShaderMaterial({ uniforms: common, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 way; varying vec4 q; varying vec3 view, up; uniform vec3 cam; void main() { q = way; up = normalize(cam); vec4 p = modelViewMatrix * vec4(position, 1.); view = p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: LIGHT + /* glsl */`
      varying vec4 q; varying vec3 view, up; uniform mat3 toWorld;                    // q: metres along, -1..1 across, kind, lamps
      void main() {
        float dist = length(view), s = dot(up, sun), day = smoothstep(-.10, .12, s), edge = smoothstep(1., .82, abs(q.y)); vec3 dir = toWorld * (view / dist);
        vec3 c = q.z > 1.5 ? vec3(.50, .51, .52) : q.z > .5 ? vec3(.42, .43, .44) : vec3(.40, .40, .41);
        if (q.z > .5 && q.z < 1.5) c = mix(c, vec3(.82, .68, .22), smoothstep(.05, .02, abs(q.y)) * .8);
        vec3 lit = c * (.55 + .6 * max(s, 0.)), black = c * vec3(.10, .13, .22);
        float pool = exp(-pow((fract(q.x / 42.) - .5) * 4.6, 2.)) * (1. - smoothstep(1.5, 5., dist)) + .42 * smoothstep(1.5, 5., dist);
        black += vec3(1., .66, .33) * q.w * pool;
        if (q.z > .5 && q.z < 1.5) black += vec3(.12, .95, .45) * smoothstep(.10, .03, abs(q.y)) * smoothstep(.12, .05, abs(fract(q.x / 22.) - .5)) * .9;
        gl_FragColor = vec4(air(mix(black, lit, day), up, dir, dist), edge * mix(q.z > .5 ? .92 : .55, .85, 1. - day));
      }` });
  const ROADS = { motorway: [22, .95], trunk: [17, .85], primary: [13, .75], secondary: [10, .6], tertiary: [8, .48], minor: [6, .3] };
  const PALE = new THREE.Color(.76, .74, .71), cities = new Map(); let decode = null, planet = null, cityJobs = 0;
  const vector = () => decode ??= Promise.all([import('https://cdn.jsdelivr.net/npm/@mapbox/vector-tile@2.0.3/+esm'), import('https://cdn.jsdelivr.net/npm/pbf@4.0.1/+esm')]).then(([v, p]) => buf => new v.VectorTile(new p.default(buf)));
  async function city(x, y) {
    const key = `${x}/${y}`, mine = epoch, c = { used: frame, group: null }; cities.set(key, c); cityJobs++;
    try {
      planet ??= fetch('https://tiles.openfreemap.org/planet').then(r => r.json()).then(j => j.tiles[0]);
      const [open, url, { raised, stem }] = await Promise.all([vector(), planet, import('./games/raised.js')]), res = await fetch(url.replace('{z}', 14).replace('{x}', x).replace('{y}', y), { signal: AbortSignal.timeout(25000) });
      if (!res.ok) throw new Error('Map tile answered ' + res.status);
      const tile = open(await res.arrayBuffer()), hx = x >> 2, hy = y >> 2, ht = heightTile(12, hx, hy); await ht.ready;
      if (mine !== epoch) return;
      const E = 4096, corner = (i, j) => onGlobe(TILE_LAT(y + j, 14), TILE_LON(x + i, 14)), nw = corner(0, 0), ne = corner(1, 0), sw = corner(0, 1), se = corner(1, 1), mid = corner(.5, .5), centre = mid.clone().multiplyScalar(R), perUnit = nw.distanceTo(ne) * R * 1000 / E;
      const spot = (px, py, m, o) => { const a = px / E, b = py / E, k = R + m / 1000; for (const q of ['x', 'y', 'z']) o[q] = ((nw[q] * (1 - a) + ne[q] * a) * (1 - b) + (sw[q] * (1 - a) + se[q] * a) * b) * k - centre[q]; return o; };
      const high = (px, py) => level(corner(px / E, py / E), Math.max(0, sample(ht.data, (x - hx * 4 + px / E) / 4, (y - hy * 4 + py / E) / 4))), group = new THREE.Group(), o = V(), p2 = V(), nn = V();
      const mesh = (parts, mat, order) => { if (!parts.pos.length) return; const g = new THREE.BufferGeometry(); for (const [name, size, data] of parts.list()) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size)); if (parts.index) g.setIndex(parts.index); const m = new THREE.Mesh(g, mat); m.renderOrder = order; group.add(m); };

      const B = { pos: [], lay: [], tint: [], wall: [], index: [], list() { return [['position', 3, this.pos], ['lay', 3, this.lay], ['tint', 3, this.tint], ['wall', 3, this.wall]]; } }, bl = tile.layers.building, lift = bl ? raised(bl, perUnit) : null;
      for (let i = 0; bl && i < bl.length && B.pos.length < 1.8e6; i++) {
        const f = bl.feature(i); if (f.type !== 3 || f.properties.hide_3d) continue;
        const top_ = Math.max(3, f.properties.render_height ?? 6), how = lift.get(i), low_ = how === 'fill' ? 0 : f.properties.render_min_height ?? 0, seed = (Math.imul(i + 1, 2654435761) >>> 0) / 4294967296;
        const colour = new THREE.Color(); const named = f.properties.colour?.toLowerCase(); if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(named) || named in THREE.Color.NAMES) colour.set(named).convertLinearToSRGB().lerp(PALE, .45); else colour.setHSL(.07 + seed * .05, .05 + seed * .14, .66 + seed * .2).convertLinearToSRGB();
        const rings = f.loadGeometry().map(r => { const q = r.map(a => new THREE.Vector2(a.x, a.y)); if (q.length > 1 && q[0].equals(q.at(-1))) q.pop(); return q; }).filter(r => r.length > 2), shapes = [];
        for (const r of rings) { const area = THREE.ShapeUtils.area(r); if (!shapes.length || Math.sign(area) === shapes[0].sign) shapes.push({ sign: Math.sign(area), rings: [r] }); else shapes.at(-1).rings.push(r); }
        if (how === 'shaft' && shapes[0]) shapes.push({ sign: shapes[0].sign, rings: [stem(shapes[0].rings[0])], top: low_, low: 0 });
        for (const { rings: rs, sign, top = top_, low = low_ } of shapes) {
          const c0 = rs[0].reduce((a, b) => a.add(b), new THREE.Vector2()).divideScalar(rs[0].length); if (c0.x < 0 || c0.y < 0 || c0.x >= E || c0.y >= E) continue;     // drawn by the neighbouring tile
          const g = high(c0.x, c0.y), start = B.pos.length / 3; spot(0, 0, 0, o);
          for (const r of rs) for (const q of r) { spot(q.x, q.y, g + top, o); B.pos.push(o.x, o.y, o.z); B.lay.push(mid.x, mid.y, mid.z); B.tint.push(colour.r * .86, colour.g * .87, colour.b * .9); B.wall.push(-1, 0, 0); }
          for (const t of THREE.ShapeUtils.triangulateShape(rs[0], rs.slice(1))) B.index.push(start + t[0], start + t[1], start + t[2]);
          for (const r of rs) { let run = 0; for (let k = 0; k < r.length; k++) {
            const a = r[k], b = r[(k + 1) % r.length], len = a.distanceTo(b) * perUnit, v = B.pos.length / 3; if (len < .2) continue;
            spot(a.x, a.y, g, o); spot(b.x, b.y, g, p2); nn.copy(p2).sub(o).cross(mid).normalize().multiplyScalar(-sign);
            for (const [q, m, w] of [[a, low - 2, run], [b, low - 2, run + len], [b, top, run + len], [a, top, run]]) { spot(q.x, q.y, g + m, o); B.pos.push(o.x, o.y, o.z); B.lay.push(nn.x, nn.y, nn.z); B.tint.push(colour.r, colour.g, colour.b); B.wall.push(w, Math.max(0, m), seed); }
            B.index.push(v, v + 1, v + 2, v, v + 2, v + 3); run += len;
          } }
        }
      }
      const Q = { pos: [], way: [], index: [], list() { return [['position', 3, this.pos], ['way', 4, this.way]]; } };
      const ribbon = (line, width, kind, lamps) => { let run = 0; for (let k = 0; k + 1 < line.length; k++) {
        const a = line[k], b = line[k + 1], len = Math.hypot(b.x - a.x, b.y - a.y); if (len < 1) continue;
        const sx = -(b.y - a.y) / len * width / 2 / perUnit, sy = (b.x - a.x) / len * width / 2 / perUnit, steps = Math.max(1, Math.ceil(len * perUnit / 90)); let prev = -1;
        for (let i = 0; i <= steps; i++) { const t = i / steps, x0 = a.x + (b.x - a.x) * t, y0 = a.y + (b.y - a.y) * t, h = high(x0, y0) + (kind ? .25 : .8), v = Q.pos.length / 3;
          for (const e of [-1, 1]) { spot(x0 + sx * e, y0 + sy * e, h, o); Q.pos.push(o.x, o.y, o.z); Q.way.push(run + len * perUnit * t, e, kind, lamps); }
          if (prev >= 0) Q.index.push(prev, prev + 1, v, prev + 1, v + 1, v); prev = v; }
        run += len * perUnit;
      } };
      const al = tile.layers.aeroway, tl = tile.layers.transportation;
      for (let i = 0; al && i < al.length; i++) { const f = al.feature(i), k = f.properties.class;
        if (f.type === 3 && (k === 'apron' || k === 'taxiway')) for (const r of f.loadGeometry().slice(0, 1)) { const q = r.map(a => new THREE.Vector2(a.x, a.y)); if (q[0].equals(q.at(-1))) q.pop(); if (q.length < 3) continue; const v = Q.pos.length / 3; for (const a of q) { spot(a.x, a.y, high(a.x, a.y) + .1, o); Q.pos.push(o.x, o.y, o.z); Q.way.push(0, 0, 2, .16); } for (const t of THREE.ShapeUtils.triangulateShape(q, [])) Q.index.push(v + t[0], v + t[1], v + t[2]); } }
      for (let i = 0; al && i < al.length; i++) { const f = al.feature(i); if (f.type === 2 && f.properties.class === 'taxiway') for (const l of f.loadGeometry()) ribbon(l, 23, 1, 0); }
      for (let i = 0; tl && i < tl.length && Q.pos.length < 9e5; i++) { const f = tl.feature(i), r = ROADS[f.properties.class]; if (r && f.type === 2 && f.properties.brunnel !== 'tunnel') for (const l of f.loadGeometry()) ribbon(l, r[0], 0, r[1]); }
      mesh(Q, roadMat, 1); mesh(B, cityMat, 0);
      group.position.copy(centre); group.children.forEach(m => { m.geometry.computeBoundingSphere(); }); group.updateMatrixWorld(true); world.add(group); c.group = group; c.buildings = B.index.length / 3;
    } catch (err) { console.warn(err); c.failed = true; } finally { cityJobs--; }
  }
  const dropCity = key => { const c = cities.get(key); if (c?.group) { world.remove(c.group); c.group.children.forEach(m => m.geometry.dispose()); } cities.delete(key); };
  let citySettled = true;
  function chooseCities(focus, agl) {
    cities.forEach(c => { if (c.group) c.group.visible = agl < 9; });
    if (agl > 5) { citySettled = true; if (agl > 40) [...cities.keys()].forEach(dropCity); return; }
    const [lat, lon] = latLon(focus), x = Math.floor(tileX(lon, 14)), y = Math.floor(tileY(lat, 14)), size = 40030 / 16384 * Math.cos(lat * rad), reach = small ? 3.4 : 4.4, need = [], k = Math.ceil(reach / size);
    for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) { const d = Math.hypot((x + i + .5 - tileX(lon, 14)) * size, (y + j + .5 - tileY(lat, 14)) * size); if (d < reach) need.push([d, x + i, y + j]); }
    need.sort((a, b) => a[0] - b[0]); citySettled = true;
    for (const [, i, j] of need) { const c = cities.get(`${i}/${j}`); if (c) c.used = frame; else if (cityJobs < 4) city(i, j); if (!c || !(c.group || c.failed)) citySettled = false; }
    if (cities.size > need.length + 14) [...cities].filter(([, c]) => frame - c.used > 60).sort((a, b) => a[1].used - b[1].used).slice(0, 8).forEach(([key]) => dropCity(key));
  }

  /* ── Runways, from OurAirports coordinates ── */
  const runwayMat = (length, width) => new THREE.ShaderMaterial({ uniforms: { ...common, size: { value: new THREE.Vector2(length, width) } }, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -30, side: THREE.DoubleSide,
    vertexShader: `attribute vec2 way; varying vec2 q; varying vec3 view, up; uniform vec3 cam; void main() { q = way; up = normalize(cam); vec4 p = modelViewMatrix * vec4(position, 1.); view = p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: LIGHT + /* glsl */`
      varying vec2 q; varying vec3 view, up; uniform mat3 toWorld; uniform vec2 size;             // q: metres along and across
      float bar(float x, float a, float b) { return step(a, x) * step(x, b); }
      void main() {
        float dist = length(view), s = dot(up, sun), day = smoothstep(-.10, .12, s), e = min(q.x, size.x - q.x), y = abs(q.y), half_ = size.y / 2.; vec3 dir = toWorld * (view / dist);
        vec3 c = vec3(.36, .365, .375) * (.9 + .2 * noise(q * vec2(.06, .7)));
        c = mix(c, vec3(.2), .55 * smoothstep(150., 320., e) * smoothstep(900., 500., e) * smoothstep(9., 3., y) * (.6 + .4 * noise(q * vec2(.02, 1.6))));   // rubber from landings
        float paint = bar(y, half_ - 2.2, half_ - 1.2) + bar(y, 0., .45) * step(90., e) * step(fract(q.x / 50.), .6);
        paint += bar(e, 8., 38.) * step(3., y) * step(y, half_ - 4.) * step(fract(y / 3.6), .5);
        paint += bar(e, 400., 450.) * bar(y, 9., 16.) + bar(e, 160., 182.) * bar(y, 9., 15.) * step(fract(y / 3.), .6) + bar(e, 560., 582.) * bar(y, 9., 13.) * step(fract(y / 3.), .6);
        c = mix(c, vec3(.88), min(1., paint) * .9);
        vec3 lit = c * (.5 + .72 * max(s, 0.) + .1), black = c * vec3(.16, .19, .30);
        float lamp = smoothstep(.10, .03, abs(fract(q.x / 30.) - .5)) * smoothstep(1.6, .4, y);
        float side = smoothstep(.06, .02, abs(fract(q.x / 60.) - .5)) * smoothstep(1.6, .4, abs(y - half_ + .8));
        vec3 lights = vec3(1., .96, .86) * (lamp * .9 + side * 1.3) + vec3(.2, 1., .5) * bar(e, 0., 4.) * step(fract(q.y / 3.), .35);
        gl_FragColor = vec4(air(mix(black, lit, day) + lights * (1. - day * .8), up, dir, dist), 1.);
      }` });
  let strips = [];
  function layRunways(place) {
    const list = place.runways.length ? place.runways : [], c = onGlobe(place.lat, place.lon);
    for (const [la, lo, lb, lob, width] of list) {
      const a = onGlobe(la, lo), b = onGlobe(lb, lob), length = a.angleTo(b) * R * 1000, mid = slerp(a, b, .5), centre = mid.clone().multiplyScalar(R), pos = [], way = [], index = [], steps = 24, side = b.clone().sub(a).cross(mid).normalize();
      for (let i = 0; i <= steps; i++) for (const e of [-1, 1]) { const p = slerp(a, b, i / steps).multiplyScalar(R + (place.elev + .5) / 1000).addScaledVector(side, e * width / 2000).sub(centre); pos.push(p.x, p.y, p.z); way.push(length * i / steps, e * width / 2); if (i < steps && e < 0) { const v = i * 2; index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('way', new THREE.Float32BufferAttribute(way, 2)); g.setIndex(index);
      const m = new THREE.Mesh(g, runwayMat(length, width)); m.position.copy(centre); m.renderOrder = 2; world.add(m); strips.push(m);
    }
    return { at: c, elev: place.elev, near: Math.max(2, ...list.flatMap(([a, b, d, e]) => [onGlobe(a, b).angleTo(c) * R, onGlobe(d, e).angleTo(c) * R])) + 1 };
  }

  /* ── The plane has its own scene in metres, with itself at the centre, so close-up detail stays steady ── */
  const hangar = new THREE.Scene(), planeCam = new THREE.PerspectiveCamera(45, 1, 1, 4000), plane = new THREE.Group(), airframe = new THREE.Group(), gear = new THREE.Group(); hangar.add(plane); plane.add(airframe, gear);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const sunLamp = new THREE.DirectionalLight(0xffffff, 3), fill = new THREE.HemisphereLight(0xffffff, 0x8090b0, .6); sunLamp.castShadow = true; sunLamp.shadow.mapSize.set(1024, 1024); sunLamp.shadow.bias = -.002; sunLamp.shadow.normalBias = .25;
  Object.assign(sunLamp.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 900 }); hangar.add(sunLamp, sunLamp.target, fill);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.ShadowMaterial({ opacity: .45 })); shade.receiveShadow = true; hangar.add(shade);
  const pmrem = new THREE.PMREMGenerator(renderer); let envSun = null, envMap = null;
  let span = 60, length = 64, bottom = -5, modelJob = 0, modelName = '';
  const softDot = stops => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); stops.forEach(([at, alpha]) => r.addColorStop(at, `rgba(255,255,255,${alpha})`)); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
  const glowDot = softDot([[0, 1], [.15, .75], [.4, .2], [1, 0]]), crispDot = softDot([[0, 1], [.8, 1], [1, 0]]);
  const lamp = (color, size) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowDot, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })); m.scale.setScalar(size); plane.add(m); return m; };
  const lamps = { red: lamp(0xff3b3b, 3), green: lamp(0x46ff8a, 3), strobes: [lamp(0xffffff, 5), lamp(0xffffff, 5)], beacon: lamp(0xff2a2a, 3.5), land: [lamp(0xfff4dd, 3), lamp(0xfff4dd, 3)] };
  const trailMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { tint: { value: new THREE.Color() }, power: { value: .5 } },
    vertexShader: `varying vec2 u; void main() { u = uv; vec3 p = position; p.x *= .5 + 2.4 * uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `varying vec2 u; uniform vec3 tint; uniform float power; void main() { float edge = smoothstep(0., .5, .5 - abs(u.x - .5)); gl_FragColor = vec4(tint, edge * smoothstep(0., .05, u.y) * pow(1. - u.y, 1.5) * power); }` });
  const trails = [-1, 1].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 420, 1, 40).translate(0, -210, 0).scale(1, -1, 1).rotateX(Math.PI / 2), trailMat); plane.add(m); return m; });
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9bec6, roughness: .4, metalness: .6 }), rubber = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: .9 });

  async function airliner(name) {
    const res = await fetch(`${FLEET}${name}.glb`, { signal: AbortSignal.timeout(40000) }); if (!res.ok) throw new Error(`Aircraft model ${name} answered ${res.status}`);
    const data = await res.arrayBuffer(), size = new DataView(data).getUint32(12, true), body = 20 + size;
    const g = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, size)).replace(/\0+$/, ''));
    const COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, KIND = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
    const read = id => {
      const a = g.accessors[id], v = g.bufferViews[a.bufferView], n = COUNT[a.type], T = KIND[a.componentType], step = a.byteStride || n * T.BYTES_PER_ELEMENT, out = new T(a.count * n);
      for (let i = 0, at = body + v.byteOffset + a.byteOffset; i < a.count; i++, at += step) out.set(new T(data.slice(at, at + n * T.BYTES_PER_ELEMENT)), i * n);
      return out;
    };
    const picture = async id => {
      const i = g.images[g.textures[id].source], bin = i.extensions?.KHR_binary_glTF, v = bin && g.bufferViews[bin.bufferView];
      const blob = bin ? new Blob([new Uint8Array(data, body + v.byteOffset, v.byteLength)], { type: bin.mimeType }) : await (await fetch(i.uri)).blob();
      const t = new THREE.Texture(await createImageBitmap(blob)); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t;
    };
    /* join every piece that shares a material, so a 500-part A380 draws in a few calls */
    const groups = {}, normal = new THREE.Matrix3();
    (function walk(ids, parent) {
      for (const id of ids) {
        const n = g.nodes[id], m = new THREE.Matrix4();
        if (n.matrix) m.fromArray(n.matrix); else if (n.translation || n.rotation || n.scale) m.compose(new THREE.Vector3(...(n.translation ?? [0, 0, 0])), new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(n.scale ?? [1, 1, 1])));
        m.premultiply(parent);
        for (const id2 of n.meshes ?? []) for (const p of g.meshes[id2].primitives) {
          if ((p.mode ?? 4) !== 4) continue;
          const pos = read(p.attributes.POSITION), nor = p.attributes.NORMAL && read(p.attributes.NORMAL), uv = p.attributes.TEXCOORD_0 && read(p.attributes.TEXCOORD_0);
          const index = p.indices ? read(p.indices) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i), q = groups[p.material] ??= { pos: [], nor: [], uv: [], index: [] }, base = q.pos.length / 3, v = new THREE.Vector3();
          normal.getNormalMatrix(m); const flip = m.determinant() < 0;
          for (let i = 0; i < pos.length; i += 3) {
            v.fromArray(pos, i).applyMatrix4(m); q.pos.push(v.x, v.y, v.z);
            if (nor) v.fromArray(nor, i).applyMatrix3(normal).normalize(); else v.set(0, 1, 0); q.nor.push(v.x, v.y, v.z);
            q.uv.push(uv ? uv[i / 3 * 2] : 0, uv ? uv[i / 3 * 2 + 1] : 0);
          }
          for (let i = 0; i < index.length; i += 3) q.index.push(base + index[i], base + index[i + (flip ? 2 : 1)], base + index[i + (flip ? 1 : 2)]);
        }
        walk(n.children ?? [], m);
      }
    })(g.scenes[g.scene ?? 'defaultScene']?.nodes ?? Object.values(g.scenes)[0].nodes, new THREE.Matrix4());
    const model = new THREE.Group();
    await Promise.all(Object.entries(groups).map(async ([id, q]) => {
      const values = g.materials[id]?.values ?? {}, d = values.diffuse, see = values.transparency ?? (Array.isArray(d) ? d[3] : 1);
      const mat = new THREE.MeshStandardMaterial({ roughness: .34, metalness: .12, side: THREE.DoubleSide, transparent: see < .99, opacity: see });
      if (typeof d === 'string') mat.map = await picture(d); else if (d) mat.color.setRGB(d[0], d[1], d[2], THREE.SRGBColorSpace);
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(q.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(q.nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(q.uv, 2)); geo.setIndex(q.index);
      const mesh = new THREE.Mesh(geo, mat); mesh.name = g.materials[id]?.name ?? id; model.add(mesh);
    }));
    return model;
  }
  function fitPlane(model, name) {
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(V()), mid = box.getCenter(V());
    model.position.set(-mid.x, -mid.y, -mid.z); span = size.x; length = size.z;
    airframe.clear(); airframe.add(model); model.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    /* wheels: two main legs just behind the middle and one under the nose */
    const low = -size.y / 2, leg = Math.max(1.1, length * .024), wheel = Math.max(.45, length * .0092); bottom = low - leg; gear.clear();
    for (const [x, z, n] of [[-length * .052, length * .05, 2], [length * .052, length * .05, 2], [0, -length * .36, 1]]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(wheel * .3, wheel * .3, leg + size.y * .22, 12), metal); strut.position.set(x, bottom + wheel + (leg + size.y * .22) / 2, z); gear.add(strut);
      for (let k = 0; k < n; k++) for (const e of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(wheel, wheel, wheel * .75, 20).rotateZ(Math.PI / 2), rubber); w.position.set(x + e * wheel * .85, bottom + wheel, z + (k - (n - 1) / 2) * wheel * 2.3); gear.add(w); }
    }
    if (/^(pa28|heli|ask21)$/.test(name)) { gear.clear(); bottom = low; }      // these models come with their own wheels or skids
    gear.traverse(m => { m.castShadow = true; });
    /* lamps go where the wing tips and tail really are */
    const tip = { l: V(0, 0, 0), r: V(0, 0, 0), tail: V(0, -1e9, 0) }, p = V(); model.updateMatrixWorld(true); const back = new THREE.Matrix4().copy(airframe.matrixWorld).invert();
    model.traverse(m => { const a = m.geometry?.attributes.position; if (a) for (let i = 0; i < a.count; i += 3) { p.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).applyMatrix4(back); if (p.x < tip.l.x) tip.l.copy(p); if (p.x > tip.r.x) tip.r.copy(p); if (p.y > tip.tail.y) tip.tail.copy(p); } });
    lamps.red.position.copy(tip.l); lamps.green.position.copy(tip.r); lamps.strobes[0].position.copy(tip.l).add(V(0, 0, .8)); lamps.strobes[1].position.copy(tip.r).add(V(0, 0, .8)); lamps.beacon.position.copy(tip.tail); lamps.land.forEach((l, i) => l.position.set((i ? 1 : -1) * length * .07, low + size.y * .3, -length * .12));
    const heli = name === 'heli', k = heli ? .22 : clamp(span / 32, .25, 1); if (heli) for (const [m, x] of [[lamps.red, -1.1], [lamps.green, 1.1], [lamps.strobes[0], -1.1], [lamps.strobes[1], 1.1]]) m.position.set(x, 0, 0);
    for (const [m, size] of [[lamps.red, 3], [lamps.green, 3], [lamps.beacon, 3.5], ...lamps.strobes.map(m => [m, 5]), ...lamps.land.map(m => [m, 3])]) m.scale.setScalar(size * k);
    trails.forEach((m, i) => m.position.set((i ? 1 : -1) * span * .17, low + size.y * .2, length * .06));
    Object.assign(sunLamp.shadow.camera, { left: -span * .8, right: span * .8, top: span * .8, bottom: -span * .8 }); sunLamp.shadow.camera.updateProjectionMatrix();
  }
  function plain() {                                          // simple shape shown only if the real model does not load
    const g = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: 0xf1f3f8, roughness: .4 }), body = [[0, -.5], [.03, -.48], [.05, -.42], [.05, .25], [.03, .42], [0, .5]];
    g.add(new THREE.Mesh(new THREE.LatheGeometry(body.map(([r, z]) => new THREE.Vector2(r * 38, z * 38)), 32).rotateX(Math.PI / 2), white));
    const slab = pts => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0] * 38, p[1] * 38))), { depth: .4, bevelEnabled: false });
    for (const s of [-1, 1]) { g.add(new THREE.Mesh(slab([[0, -.12], [s * .46, .14], [s * .46, .18], [0, .08]]).rotateX(Math.PI / 2), white)); g.add(new THREE.Mesh(slab([[0, .36], [s * .16, .45], [s * .16, .49], [0, .46]]).rotateX(Math.PI / 2), white)); }
    g.add(new THREE.Mesh(slab([[.34, .03], [.46, .19], [.5, .19], [.48, .02]]).rotateY(-Math.PI / 2), white)); white.side = THREE.DoubleSide; return g;
  }
  const garage = new Map(); fitPlane(plain());
  async function choosePlane(type, kind) {
    const name = MODEL[type] ?? similar(kind), job = ++modelJob; if (name === modelName) return;
    if (!garage.has(name)) garage.set(name, airliner(name));
    try { const m = await garage.get(name); if (job === modelJob) { fitPlane(m, name); modelName = name; app.dataset.plane = name; } } catch (err) { garage.delete(name); console.warn(err); if (job === modelJob) { fitPlane(plain()); modelName = ''; } }
  }

  /* the weather at a place in a few words and degrees, from Open-Meteo; the same for a quarter of an hour */
  const skies = new Map(), words = (code, cover, fog) => code >= 95 ? 'Thunderstorm' : (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'Snow' : code === 65 || code === 67 || code === 82 ? 'Heavy rain' : code === 63 || code === 66 || code === 81 ? 'Rain' : (code >= 51 && code <= 61) || code === 80 ? 'Light rain' : code === 45 || code === 48 || fog < 1000 ? 'Fog' : cover > 85 ? 'Overcast' : cover > 50 ? 'Cloudy' : cover > 20 ? 'Some clouds' : 'Clear';
  function weather(lat, lon) {
    const k = `${lat.toFixed(1)}/${lon.toFixed(1)}`, had = skies.get(k); if (had && Date.now() - had.at < 900000) return had.job;
    const job = fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=temperature_2m,cloud_cover,weather_code,visibility`, { signal: AbortSignal.timeout(12000) }).then(res => { if (!res.ok) throw new Error('Weather answered ' + res.status); return res.json(); }).then(({ current: c }) => ({ temp: c.temperature_2m, words: words(c.weather_code, c.cloud_cover, c.visibility ?? 1e5) }));
    if (skies.size > 60) skies.clear(); skies.set(k, { at: Date.now(), job }); return job;
  }
  let here = null; function weatherHere(n, dist) { if (dist > 40) return here = null; const [lat, lon] = latLon(n), k = `${lat.toFixed(1)}/${lon.toFixed(1)}`; if (here?.k !== k && (!here || performance.now() - here.at > 1500)) { const mine = here = { k, at: performance.now(), w: null }; weather(lat, lon).then(w => { mine.w = w; }, () => {}); } return here?.w ?? null; }

  /* ── Hand the view right behind a plane to the engine of the games, when it is ready and able. Phones keep the lighter drawing: two 3D pictures at once is a lot of memory for them ── */
  let close = null, closeJob = null, shownAt = 0; const covered = now => !!close?.on && now - shownAt > 700;
  const wantClose = () => { if (closeJob || small || !closeCanvas) return; closeJob = createClose({ canvas: closeCanvas, app, calm, airports: airports?.() ?? {}, renderOver: by => { const old = dots.material.size; dots.material.size = 4 * by.getPixelRatio(); by.render(guide, guideCam); dots.material.size = old; } }).then(c => { close = c; if (flight) c.choosePlane(flight.type, flight.kind); }).catch(err => { console.warn('The close view did not start', err); }); };
  const stepIn = (now, on) => { if (!close || close.on === on) return; close.on = on; shownAt = now; if (!on) close.pause(); closeCanvas.classList.toggle('on', on); };

  /* ── Route ── */
  let flight = null, FROM, HERE, TO, ARC = 1, SPLIT = .5, mid = V(1, 0, 0), north = V(0, 1, 0), farAt = 3.5 * R, shift = [0, 0], fitted = '', cruise = 10000;
  const along = f => f < SPLIT ? slerp(FROM, HERE, SPLIT ? f / SPLIT : 1) : slerp(HERE, TO, SPLIT < 1 ? (f - SPLIT) / (1 - SPLIT) : 1);
  /* height in metres at any point of the trip: climb, cruise, 3 degree descent, passing through the height really reported */
  function altitudeAt(f) {
    const D = flight.total, d = f * D, model = x => Math.min(cruise, flight.from.elev + x * 78, flight.to.elev + Math.max(0, D - x) * 52), d0 = SPLIT * D;
    const known = (flight.alt - model(d0)) * Math.exp(-Math.abs(d - d0) / 70) * clamp(d / 12) * clamp((D - d) / 12);
    return Math.max(0, model(d) + (Math.abs(known) < 1 ? 0 : known));
  }
  function setFlight(next) {
    const same = flight && flight.hex === next.hex && flight.callsign === next.callsign; flight = next;
    FROM = onGlobe(next.from.lat, next.from.lon); HERE = onGlobe(next.lat, next.lon); TO = onGlobe(next.to.lat, next.to.lon); ARC = next.total / R; SPLIT = next.flownKm / next.total; fitted = '';
    cruise = next.loose ? next.alt : Math.max(next.alt, next.climb > 300 || next.alt < 6000 ? Math.min(11000, 3000 + next.total * 14) : next.alt); mid = slerp(FROM, TO, .5); north = V(0, 1, 0).addScaledVector(mid, -mid.y).normalize();
    if (same) return;
    strips.forEach(m => { world.remove(m); m.geometry.dispose(); m.material.dispose(); }); strips = []; [...cities.keys()].forEach(dropCity);
    const before = fields; fields = [layRunways(next.from), layRunways(next.to)];
    [...tiles.values()].filter(t => t.z > 6 && [...before, ...fields].some(f => f.at.clone().multiplyScalar(R).distanceTo(t.c) < t.r + f.near + 6)).forEach(t => { if (t.state !== 1) drop(t); else epoch++; });   // reshape the ground around the airports
    orbit.yaw = orbit.tilt = 0; orbit.zoom = 1; revealed = 0; stepIn(0, false); choosePlane(next.type, next.kind); close?.choosePlane(next.type, next.kind);
  }

  /* ── Takeoff and landing, flown on the real runway that best fits the route ── */
  function runwayFor(place, heading) {
    let best = null;
    for (const [la, lo, lb, lob, , na, nb] of place.runways) for (const [a, b, name] of [[onGlobe(la, lo), onGlobe(lb, lob), na], [onGlobe(lb, lob), onGlobe(la, lo), nb]]) {
      const dir = b.clone().sub(a).normalize(), score = dir.dot(heading) + Math.min(1, a.angleTo(b) * R / 3.5) * 1.2; if (!best || score > best.score) best = { a, dir: dir.addScaledVector(a, -dir.dot(a)).normalize(), length: a.angleTo(b) * R * 1000, name, score };
    }
    if (best) return best;
    const c = onGlobe(place.lat, place.lon), dir = heading.clone().addScaledVector(c, -heading.dot(c)).normalize(); return { a: slerp(c, c.clone().addScaledVector(dir, -.01).normalize(), .02), dir, length: 3000, name: '' };
  }
  const onward = (r, m) => { const w = m / 1000 / R; return r.a.clone().multiplyScalar(Math.cos(w)).addScaledVector(r.dir, Math.sin(w)).normalize(); };
  function fly(kind) {                                        // one row per tenth of a second: metres along, metres up, pitch, speed
    const place = kind === 'takeoff' ? flight.from : flight.to, at = onGlobe(place.lat, place.lon), other = kind === 'takeoff' ? TO : FROM, heading = other.clone().sub(at).multiplyScalar(kind === 'takeoff' ? 1 : -1).normalize();
    const run = runwayFor(place, heading), rows = [], dt = .1, heavy = span > 45, short = clamp(run.length / 2800, .55, 1);
    let x, h, v, slope, pitch = 0;
    if (kind === 'takeoff') {
      x = 60; h = 0; v = 18; slope = 0; const vr = (heavy ? 80 : 72) * Math.sqrt(short), push = heavy ? 2.5 : 2.7; let since = -1;
      for (let t = 0; t < 62; t += dt) {
        if (v >= vr && since < 0) since = t; const air = since < 0 ? 0 : t - since;
        v += (since < 0 ? push : v < vr + 14 ? .9 : 0) * dt; pitch = since < 0 ? 0 : 12.5 * smooth(0, 5.5, air); slope = since < 0 ? 0 : 7.6 * smooth(2.2, 9, air);
        x += v * Math.cos(slope * rad) * dt; h += v * Math.sin(slope * rad) * dt; rows.push([x, h, pitch, v]);
      }
    } else {
      v = (heavy ? 72 : 67) * Math.sqrt(short); const aim = 340 * short, start = 3600; x = aim - start; h = start * Math.tan(3 * rad); let down = -1;
      for (let t = 0; t < 95; t += dt) {
        if (h > 0) { const flare = 1 - smooth(2, 16, h); slope = -3 + 2.35 * flare; pitch = 2.6 + 2.8 * flare; v -= flare * .9 * dt; h = Math.max(0, h + v * Math.sin(slope * rad) * dt); if (h === 0) down = t; }
        else { const on = t - down; pitch = 5.4 * (1 - smooth(.6, 4.5, on)); v = Math.max(9, v - 2.5 / short * smooth(.5, 3, on) * dt); if (on > 32) break; }
        x += v * dt; rows.push([x, h, pitch, v]);
      }
    }
    return { kind, run, rows, elev: place.elev, place, seconds: rows.length * dt };
  }
  function flyAt(show, seconds) {
    const k = clamp(seconds * 10, 0, show.rows.length - 1.001), i = k | 0, m = k - i, a = show.rows[i], b = show.rows[i + 1], [x, h, pitch, v] = a.map((q, j) => q + (b[j] - q) * m), up = onward(show.run, x);
    const ahead = show.run.dir.clone().addScaledVector(up, -show.run.dir.dot(up)).normalize();
    return { up, ahead, alt: show.elev + h, agl: h, pitch, speed: v * 3.6, ground: h <= 0 };
  }

  /* ── Whole-route view and dots ── */
  const probe = new THREE.PerspectiveCamera(), qa = new THREE.Quaternion(), basis = new THREE.Matrix4(); let W = 0, H = 0;
  function fitRoute(top, bottomEdge, left, right) {
    const pts = Array.from({ length: 13 }, (_, i) => along(i / 12).multiplyScalar(R)); let b;
    probe.fov = 45; probe.aspect = W / H; probe.near = 10; probe.far = 1e5; probe.updateProjectionMatrix(); probe.up.copy(north);
    for (farAt = R * 1.12; farAt < R * 5.4; farAt *= 1.03) {
      probe.position.copy(mid).multiplyScalar(farAt); probe.lookAt(0, 0, 0); probe.updateMatrixWorld();
      const xy = pts.map(p => p.clone().project(probe)).map(q => [(q.x * .5 + .5) * W, (-q.y * .5 + .5) * H]);
      b = [Math.min(...xy.map(p => p[0])), Math.max(...xy.map(p => p[0])), Math.min(...xy.map(p => p[1])), Math.max(...xy.map(p => p[1]))];
      if (pts.every(p => p.dot(probe.position) > R * R * 1.02) && b[1] - b[0] < right - left - 96 && b[3] - b[2] < bottomEdge - top) break;
    }
    shift = [(b[0] + b[1]) / 2 - (left + right) / 2, (b[2] + b[3]) / 2 - (top + bottomEdge) / 2];
  }
  const guide = new THREE.Scene(), guideCam = new THREE.PerspectiveCamera();
  const line = (n, size) => { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)), m = new THREE.Points(g, new THREE.PointsMaterial({ map: crispDot, size, sizeAttenuation: false, transparent: true, depthWrite: false, toneMapped: false })); m.material.depthTest = false; m.frustumCulled = false; guide.add(m); return m; };
  const dots = line(110, 4), path = line(300, 4), amber = new THREE.Color(0xffc878), noon = new THREE.Color(0xffffff);

  /* ── Every plane in the air, drawn on the globe where it should be by now ── */
  const icon = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.scale(64 / 24, 64 / 24); const p = new Path2D('M22 12c0-.9-1.1-1.5-2.3-1.5h-4.9L10 3H8l2.3 7.500H6L4.200 8H2.700l1 4-1 4h1.500L6 13.500h4.300L8 21h2l4.800-7.500h4.900c1.200 0 2.300-.6 2.300-1.500z'); g.lineJoin = 'round'; g.lineWidth = 2; g.strokeStyle = 'rgba(5,9,28,.95)'; g.stroke(p); g.fillStyle = '#fff'; g.fill(p); const t = new THREE.CanvasTexture(c); t.flipY = false; return t; })();
  const planesMat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { map: { value: icon }, eyeAt: { value: V(2, 0, 0) }, size: { value: 8 }, aspect: { value: 1 } },
    vertexShader: `attribute vec3 way; attribute float seen; varying vec2 d; varying float a, tiny; uniform vec3 eyeAt; uniform float size, aspect;
      void main() {
        vec3 to = (modelMatrix * vec4(position, 1.)).xyz / 6371. - eyeAt; float t = clamp(-dot(eyeAt, to) / dot(to, to), 0., 1.);
        vec4 v = modelViewMatrix * vec4(position, 1.), p = projectionMatrix * v, q = projectionMatrix * modelViewMatrix * vec4(position + way * length(v.xyz) * .01, 1.);
        vec2 s = (q.xy / q.w - p.xy / p.w) * vec2(aspect, 1.); d = length(s) > 1e-7 ? normalize(s) : vec2(1., 0.); a = min(seen, 1.); gl_PointSize = size * max(seen, 1.); tiny = 1. - smoothstep(12., 26., size);
        gl_Position = t < 1. && length(eyeAt + to * t) < .9995 ? vec4(2., 2., 2., 1.) : p;               // behind the Earth
      }`,
    fragmentShader: `uniform sampler2D map; varying vec2 d; varying float a, tiny; void main() { vec2 s = vec2(gl_PointCoord.x - .5, .5 - gl_PointCoord.y) * 1.42; vec2 u = vec2(dot(s, d) + .5, .5 - dot(s, vec2(-d.y, d.x))); if (max(abs(u.x - .5), abs(u.y - .5)) > .5) discard; vec4 c = texture2D(map, u); gl_FragColor = vec4(mix(c.rgb, vec3(1.), tiny * .25) * vec3(.42, .95, 1.), c.a * a); }` });
  const traffic = { list: null, n: 0, at: 0, mesh: new THREE.Points(new THREE.BufferGeometry(), planesMat) }, trafficScene = new THREE.Scene(); traffic.mesh.frustumCulled = false; trafficScene.add(traffic.mesh);
  function setTraffic(list) {
    const n = list.length; Object.assign(traffic, { list, n, at: 0, up: new Float64Array(n * 3), lit: undefined, dir: new Float64Array(n * 3), rate: new Float64Array(n), most: new Float64Array(n), pos: new Float64Array(n * 3) });
    const old = traffic.fresh = new Float32Array(n), now = Date.now() / 1000;
    list.forEach((p, i) => {
      const up = onGlobe(p.lat, p.lon), to = p.leg && onGlobe(p.leg.to.lat, p.leg.to.lon); let dir;
      if (to && up.angleTo(to) > .001) { dir = to.clone().addScaledVector(up, -to.dot(up)).normalize(); traffic.most[i] = up.angleTo(to); }
      else { const [e, m] = frameAt(up), h = (p.track || 0) * rad; dir = m.multiplyScalar(Math.cos(h)).addScaledVector(e, Math.sin(h)); traffic.most[i] = to ? 0 : p.kmh / 3600 * 1800 / R; }
      up.toArray(traffic.up, i * 3); dir.toArray(traffic.dir, i * 3); traffic.rate[i] = p.kmh / 3600 / R; old[i] = now - p.seen > 1200 ? .6 : 1;
    });
    const g = traffic.mesh.geometry; g.dispose(); const next = traffic.mesh.geometry = new THREE.BufferGeometry();
    next.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); next.setAttribute('way', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); next.setAttribute('seen', new THREE.BufferAttribute(old.slice(), 1));
  }
  function lightUp(lit) {                                      // planes that match the search stand out, the rest fade
    traffic.lit = lit; const a = traffic.mesh.geometry.attributes.seen; traffic.list.forEach((p, i) => { a.array[i] = !lit ? traffic.fresh[i] : lit.has(p.callsign) ? 1.35 : .13; }); a.needsUpdate = true;
  }
  function moveTraffic(base) {
    const { list, n, up, dir, rate, most, pos } = traffic, a = traffic.mesh.geometry.attributes, p = a.position.array, w = a.way.array, b = base.toArray(), now = Date.now() / 1000;
    for (let i = 0; i < n; i++) {
      const t = Math.min(most[i], Math.max(0, now - list[i].seen) * rate[i]), c = Math.cos(t), s = Math.sin(t), r = R + list[i].alt / 1000;
      for (let k = i * 3, e = k + 3, q = 0; k < e; k++, q++) { pos[k] = (up[k] * c + dir[k] * s) * r; p[k] = pos[k] - b[q]; w[k] = dir[k] * c - up[k] * s; }
    }
    traffic.mesh.position.copy(base); a.position.needsUpdate = a.way.needsUpdate = true;
  }
  const onScreen = i => screenOf(traffic.pos[i * 3], traffic.pos[i * 3 + 1], traffic.pos[i * 3 + 2]);
  const screenOf = (x, y, z) => {                              // where a point is in the window, or null when it is out of sight
    const m = viewProj.elements, w = m[3] * x + m[7] * y + m[11] * z + m[15]; if (w <= 0) return null;
    const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, t = -(eye.x * dx + eye.y * dy + eye.z * dz) / (dx * dx + dy * dy + dz * dz); if (t > 0 && t < 1 && Math.hypot(eye.x + dx * t, eye.y + dy * t, eye.z + dz * t) < R * .9995) return null;
    return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5) * W, (.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5) * H];
  };
  function planeNear(x, y, reach) { let best = -1; for (let i = 0; i < traffic.n; i++) { if (traffic.lit && !traffic.lit.has(traffic.list[i].callsign)) continue; const s = onScreen(i); if (!s) continue; const d = Math.hypot(s[0] - x, s[1] - y); if (d < reach) { reach = d; best = i; } } return best; }

  /* the route of the plane under the pointer: bright ahead, faint behind */
  const trace = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { eyeAt: planesMat.uniforms.eyeAt, size: { value: 4 } },
    vertexShader: `attribute float seen; varying float a; uniform vec3 eyeAt; uniform float size; void main() { vec3 to = position / 6371. - eyeAt; float t = clamp(-dot(eyeAt, to) / dot(to, to), 0., 1.); a = seen; gl_PointSize = size; gl_Position = t < 1. && length(eyeAt + to * t) < .9995 ? vec4(2., 2., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying float a; void main() { gl_FragColor = vec4(.55, .95, 1., a * (1. - smoothstep(.3, .5, length(gl_PointCoord - .5)))); }` })); trace.frustumCulled = false; trace.visible = false; trace.renderOrder = -1; trafficScene.add(trace);
  function drawTrace(i) {
    const p = traffic.list[i]; trace.visible = !!p?.leg; if (!trace.visible) return;
    const here = V(...traffic.pos.slice(i * 3, i * 3 + 3)).normalize(), pos = [], seen = [];
    for (const [end, alpha] of [[p.leg.to, 1], [p.leg.from, .45]]) { const to = onGlobe(end.lat, end.lon), n = 160; for (let k = 1; k <= n; k++) { slerp(here, to, k / n).multiplyScalar(R + p.alt / 1000 * (1 - k / n)).toArray(pos, pos.length); seen.push(alpha); } }
    trace.geometry.dispose(); trace.geometry = new THREE.BufferGeometry(); trace.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); trace.geometry.setAttribute('seen', new THREE.Float32BufferAttribute(seen, 1)); trace.material.uniforms.size.value = 4 * renderer.getPixelRatio();
  }

  /* airports to name: the busiest first, as many as fit without touching */
  let named = [], placesFrom = null;
  function choosePlaces(list, left, avoid) {
    if (placesFrom !== list) { placesFrom = list; for (const p of list) p.at ??= onGlobe(p.lat, p.lon).multiplyScalar(R + p.elev / 1000); }
    const taken = [], most = W < 600 ? 9 : 18, code = globe.dist < 2500, next = [];
    for (const p of list) {
      if (next.length >= most || (p.count < 12 && globe.dist > 2500) || (p.count < 4 && globe.dist > 700)) break;
      const s = screenOf(p.at.x, p.at.y, p.at.z); if (!s || s[0] < left + 12 || s[1] < 24 || s[1] > H - 24) continue;
      const text = code ? `${p.city} ${p.code}` : p.city, w = text.length * 7.6 + 24; if (s[0] + w > W - 12 || avoid.some(b => s[0] + w > b.left - 8 && s[0] - 8 < b.right && s[1] + 14 > b.top && s[1] - 14 < b.bottom)) continue;
      if (globe.dist > globe.fit * .5 && p.at.dot(eye) / eye.length() / R < R / eye.length() + .12) continue;          // not on the very edge of the globe
      if (taken.some(([x, y, v]) => s[0] - 8 < x + v + 8 && s[0] + w + 8 > x - 8 && Math.abs(s[1] - y) < 28)) continue;
      taken.push([s[0], s[1], w]); next.push({ place: p, text, w, spot: s });
    }
    named = next;
  }
  const placeNear = (x, y) => named.find(n => n.spot && x > n.spot[0] - 12 && x < n.spot[0] + n.w && Math.abs(y - n.spot[1]) < 14)?.place;

  const nameUnder = (x, y) => globe.dist < 700 && planeNear(x, y, 14) >= 0 ? undefined : placeNear(x, y);      // close in there is room to aim at a plane beside an airport

  /* ── Moving around: turn the globe while exploring, or look around the plane being followed ── */
  const frameAt = n => { const e = V(0, 1, 0).cross(n).normalize(); return [e, n.clone().cross(e)]; };            // east and north
  const orbit = { yaw: 0, tilt: 0, zoom: 1 }, viewProj = new THREE.Matrix4(), CLOSEST = .7;
  const globe = { on: false, lat: 24, lon: -new Date().getTimezoneOffset() / 4, dist: 0, goal: 0, fit: 0, head: 0, tilt: 0, lean: 0, elev: 0, idle: true, glide: null, aim: null, fly: null, hover: null, hot: -1, named: 0, last: 0 };
  const focal = () => H / 2 / Math.tan(22.5 * rad), fingers = new Map(); let travelled = 0, touch = false, pace = [0, 0, 0];
  function pan(dx, dy) {
    const km = globe.dist / focal(), ahead = dy * km / Math.max(.35, Math.cos(globe.lean)), side = -dx * km, c = Math.cos(globe.head), s = Math.sin(globe.head);
    globe.lat = clamp(globe.lat + (ahead * c - side * s) / 111.2, -84, 84); globe.lon += (ahead * s + side * c) / 111.2 / Math.max(.15, Math.cos(globe.lat * rad)); globe.lon -= 360 * Math.round(globe.lon / 360); globe.aim = null;
  }
  function zoomBy(factor, x, y) {                              // zooming in heads for the place under the pointer
    globe.idle = false; globe.glide = globe.fly = null; globe.goal = clamp(globe.goal * factor, CLOSEST, globe.fit * 1.25); globe.aim = null;
    if (factor < 1 && x !== undefined) {
      const d = V(x / W * 2 - 1, 1 - y / H * 2, .5).unproject(camera).sub(eye).normalize(), b = eye.dot(d), r = R + globe.elev, q = b * b - eye.lengthSq() + r * r;
      if (q > 0) globe.aim = latLon(eye.clone().addScaledVector(d, -b - Math.sqrt(q)).normalize());
    }
  }
  const at = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  canvas.style.touchAction = 'none';
  canvas.addEventListener('contextmenu', e => { if (globe.on) e.preventDefault(); });
  canvas.addEventListener('pointerdown', e => { touch = e.pointerType !== 'mouse'; if (!fingers.size) travelled = 0; else travelled = 99; fingers.set(e.pointerId, at(e)); canvas.setPointerCapture(e.pointerId); globe.idle = false; globe.glide = globe.fly = null; globe.goal = globe.on && globe.dist ? globe.dist : globe.goal; pace = [0, 0, 0]; });
  canvas.addEventListener('pointermove', e => {
    const now = at(e), was = fingers.get(e.pointerId); globe.hover = e.pointerType === 'mouse' && !was ? now : null; if (!was) return;
    const dx = now[0] - was[0], dy = now[1] - was[1]; travelled += Math.hypot(dx, dy);
    if (fingers.size === 2) {                                  // pinch to zoom, twist to turn
      const other = [...fingers].find(([id]) => id !== e.pointerId)[1], a = [was[0] - other[0], was[1] - other[1]], b = [now[0] - other[0], now[1] - other[1]], k = Math.max(1, Math.hypot(...a)) / Math.max(1, Math.hypot(...b));
      if (globe.on) { let turn = Math.atan2(b[1], b[0]) - Math.atan2(a[1], a[0]); turn -= Math.PI * 2 * Math.round(turn / Math.PI / 2); globe.head -= turn; pan(dx / 2, dy / 2); globe.dist = globe.goal = clamp(globe.dist * k, CLOSEST, globe.fit * 1.25); } else orbit.zoom = clamp(orbit.zoom * k, .7, 3);
    } else if (fingers.size === 1) {
      if (!globe.on) { orbit.yaw += dx * .006; orbit.tilt = clamp(orbit.tilt + dy * .004, -.2, 1.05); }
      else if (e.buttons & 2 || e.shiftKey || e.ctrlKey) { globe.head += dx * .006; globe.tilt = clamp(globe.tilt - dy * .005, -1.3, 1.3); }
      else if (travelled > 5) { pan(dx, dy); const t = performance.now(), dt = Math.max(8, t - pace[2]) / 1000; pace = [pace[0] * .6 + dx / dt * .4, pace[1] * .6 + dy / dt * .4, t]; }
    }
    fingers.set(e.pointerId, now);
  });
  canvas.addEventListener('pointerleave', () => { globe.hover = null; });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => {
    const p = fingers.get(e.pointerId); fingers.delete(e.pointerId); if (!p || !globe.on || fingers.size || n === 'pointercancel') return;
    if (travelled > 5 && !calm && performance.now() - pace[2] < 60 && travelled < 1e5) globe.glide = [pace[0], pace[1]];
  });
  canvas.addEventListener('click', e => {
    if (!globe.on || travelled > 5) return; const p = at(e), over = nameUnder(...p), i = over ? -1 : planeNear(...p, touch ? 26 : 16);
    if (over) onPlace(over, globe.dist); else if (i >= 0) onPick(traffic.list[i]);
  });
  canvas.addEventListener('dblclick', e => { const p = at(e); if (globe.on && !globe.fly && planeNear(...p, 16) < 0) zoomBy(.4, ...p); });
  canvas.addEventListener('wheel', e => {
    e.preventDefault(); const step = clamp(e.deltaY * (e.deltaMode ? 30 : 1) * (e.ctrlKey ? 5 : 1), -100, 100);
    if (globe.on) zoomBy(Math.exp(step * .0032), ...at(e)); else orbit.zoom = clamp(orbit.zoom * Math.exp(clamp(step, -80, 80) * .002), .7, 3);
  }, { passive: false });
  canvas.addEventListener('keydown', e => {
    const go = { ArrowLeft: [90, 0], ArrowRight: [-90, 0], ArrowUp: [0, 90], ArrowDown: [0, -90] }[e.key], z = { '+': .6, '=': .6, '-': 1.6, _: 1.6 }[e.key]; if (!globe.on || e.metaKey || e.ctrlKey || !(go || z)) return;
    e.preventDefault(); globe.idle = false; globe.fly = null; if (z) zoomBy(z); else if (calm) pan(...go); else globe.glide = go.map(v => v * 5);
  });

  let room = null, roomAt = 0;
  function free(now, view) {
    const want = view.box(), k = Math.min(1, (now - roomAt) / 1000 * 9); roomAt = now;
    room = !room || calm ? want : room.map((v, i) => Math.abs(want[i] - v) < 1 ? want[i] : v + (want[i] - v) * k); return room;
  }
  function drawEarth(now, view) {
    const g = globe, dt = Math.min(.1, (now - g.last) / 1000); g.last = now;
    if (!g.on) { g.on = true; room = null; flight = null; revealed = 0; opened = now; fingers.clear(); g.glide = g.aim = g.hover = null; trace.visible = false; named = []; g.hot = -1; [...cities.keys()].forEach(dropCity); }
    const [top, bottomEdge, left, right] = free(now, view), px = .46 * Math.min(right - left, bottomEdge - top), fit = R * (Math.sqrt(1 + (focal() / px) ** 2) - 1);
    if (!g.dist || (fit !== g.fit && g.goal > g.fit * .97 && !g.fly)) g.dist = g.goal = fit; g.fit = fit;
    if (g.fly) {                                               // travel to a place, rising on the way when it is far
      const f = g.fly; f.start ??= now; const t = clamp((now - f.start) / f.time), s = t * t * t * (t * (6 * t - 15) + 10), end = Math.log(f.dist ?? fit), base = Math.log(f.from) + (end - Math.log(f.from)) * s;
      f.a ??= onGlobe(g.lat, g.lon); const b = onGlobe(f.lat, f.lon), top = Math.log(f.a.angleTo(b) * R * .8 + 1); [g.lat, g.lon] = latLon(slerp(f.a, b, s)); g.dist = g.goal = Math.exp(base + Math.max(0, top - base) * 4 * s * (1 - s)); if (t === 1) g.fly = null;
    }

    if (g.idle && !calm && g.hot < 0) g.lon -= dt * 1.5;
    if (g.glide) { const aim = g.aim; pan(g.glide[0] * dt, g.glide[1] * dt); g.aim = aim; const k = Math.exp(-dt * 4.5); g.glide[0] *= k; g.glide[1] *= k; if (Math.hypot(...g.glide) < 4) g.glide = null; }
    if (g.dist !== g.goal) {
      const was = g.dist; g.dist = calm || Math.abs(Math.log(g.goal / g.dist)) < .002 ? g.goal : g.dist * Math.pow(g.goal / g.dist, 1 - Math.exp(-dt * 8));
      if (g.aim && g.dist < was) { const k = 1 - g.dist / was; let d = g.aim[1] - g.lon; d -= 360 * Math.round(d / 360); g.lat = clamp(g.lat + (g.aim[0] - g.lat) * k, -84, 84); g.lon += d * k; }
    }
    const far = smooth(Math.log(2500), Math.log(9000), Math.log(g.dist)); if (far && !fingers.size) { g.head -= Math.PI * 2 * Math.round(g.head / Math.PI / 2); g.head *= 1 - far * Math.min(1, dt * 5); }
    g.lean = clamp(1.08 * smooth(Math.log(500), Math.log(5), Math.log(g.dist)) + g.tilt * (1 - far), 0, 1.36);

    const heaven = skyAt(view.ms); S.sun.value.copy(heaven.sun.at); S.moon.value.copy(heaven.moon.at); S.moonlit.value = heaven.moonlit;
    const n = onGlobe(g.lat, g.lon), [e, m] = frameAt(n), ahead = m.multiplyScalar(Math.cos(g.head)).addScaledVector(e, Math.sin(g.head)), high0 = groundAt(n) / 1000; g.elev += (high0 - g.elev) * (g.dist > 400 ? 1 : Math.min(1, dt * 4));
    const focus = n.clone().multiplyScalar(R + g.elev); eye.copy(focus).addScaledVector(ahead, -Math.sin(g.lean) * g.dist).addScaledVector(n, Math.cos(g.lean) * g.dist);
    const floor = R + groundAt(eye.clone().normalize()) / 1000 + .06; if (eye.length() < floor) eye.setLength(floor);
    probe.position.copy(eye); probe.up.copy(n).multiplyScalar(Math.sin(g.lean)).addScaledVector(ahead, Math.cos(g.lean)); probe.lookAt(focus); camera.quaternion.copy(probe.quaternion); camera.position.copy(eye);
    camera.setViewOffset(W, H, W / 2 - (left + right) / 2, H / 2 - (top + bottomEdge) / 2, W, H);
    const high = Math.max(.001, eye.length() - R), clear = Math.max(.02, high - groundAt(eye.clone().normalize()) / 1000);
    camera.near = clamp(clear * .18, .004, 2500); camera.far = Math.sqrt(eye.lengthSq() - R * R) + 700; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    S.cam.value.copy(eye).divideScalar(R); S.high.value = high; toWorld.value.setFromMatrix4(camera.matrixWorld); skyMat.uniforms.moonDir.value.copy(heaven.moon.at).multiplyScalar(60.3).sub(S.cam.value).normalize();
    if (now - lastChoice > 120 || eye.distanceTo(lastEye) > clear * .3) { lastChoice = now; lastEye.copy(eye); chooseTiles(); chooseCities(n, clear); }
    clouds.tick(now, high, !!revealed); if (!revealed && (settled || (shown.length > 3 && now - opened > 6000))) { revealed = now; onReveal(); }

    if (view.sky !== traffic.list) { setTraffic(view.sky); g.hot = -1; } if (view.lit !== traffic.lit) lightUp(view.lit);
    if (traffic.n && (g.dist < 3000 || now - traffic.at > 1000 || !traffic.at)) { traffic.at = now; moveTraffic(focus); }
    const was = g.hot; const over = g.hover && nameUnder(...g.hover); g.hot = !g.hover || over ? -1 : planeNear(...g.hover, 16); if (g.hot !== was) drawTrace(g.hot);
    const spot = g.hot >= 0 ? onScreen(g.hot) : null; canvas.style.cursor = spot || over ? 'pointer' : '';
    if (view.places.length && now - g.named > 250) { g.named = now; choosePlaces(view.places, left, view.avoid()); } for (const p of named) p.spot = screenOf(p.place.at.x, p.place.at.y, p.place.at.z);
    planesMat.uniforms.size.value = (8 + 16 * smooth(Math.log(fit * .8), Math.log(500), Math.log(g.dist))) * 1.42 * renderer.getPixelRatio(); planesMat.uniforms.aspect.value = W / H; planesMat.uniforms.eyeAt.value.copy(S.cam.value);
    guideCam.copy(camera, false); guideCam.near = .03; guideCam.updateProjectionMatrix(); guideCam.updateMatrixWorld();
    renderer.toneMapping = THREE.NoToneMapping; renderer.clear(); renderer.render(skyScene, camera); renderer.render(world, camera); glare.lay(now, W, H); if (traffic.n) renderer.render(trafficScene, guideCam);
    return info = { earth: true, light: false, wide: true, near: g.dist < fit * .75, dest: null, tip: spot && { at: spot, plane: traffic.list[g.hot] }, named, weather: weatherHere(n, g.dist), lat: g.lat, lon: g.lon, dist: g.dist, lean: g.lean, head: g.head, alt: high * 1000, agl: clear * 1000, revealed, settled, citySettled, tiles: shown.length, waiting: wanted.length + running, refused, buildings: [...cities.values()].reduce((q, c) => q + (c.buildings ?? 0), 0), planes: traffic.n };
  }

  let blend = 1, blendFrom = 1, blendTo = 1, blendStart = 0, revealed = 0, lastChoice = 0, lastEye = V(0, 0, 0), info = {}, opened = 0, arrive = null;
  function draw(now, view) {
    const w = app.clientWidth, h = app.clientHeight; if (w !== W || h !== H) { W = w; H = h; renderer.setPixelRatio(Math.min(2, devicePixelRatio, Math.max(1, Math.sqrt(6e6 / (W * H))))); renderer.setSize(W, H, false); camera.aspect = planeCam.aspect = W / H; fitted = ''; }
    if (view.hold || !W) return info;
    if (!view.flight) { stepIn(now, false); return drawEarth(now, view); }
    const dive = globe.on && revealed && !calm && !view.show ? { dir: eye.clone().normalize(), high: eye.length() - R, turn: camera.quaternion.clone(), shift: camera.view ? [camera.view.offsetX, camera.view.offsetY] : [0, 0] } : null;
    if (globe.on) { globe.on = false; room = null; canvas.style.cursor = ''; fingers.clear(); }
    if (flight !== view.flight) setFlight(view.flight);
    if (dive) { arrive = dive; blend = blendFrom = 1; blendTo = 0; blendStart = now; revealed = now; onReveal(); }
    const box = free(now, view); if (fitted !== `${W} ${H} ${box}`) { fitRoute(...box); fitted = `${W} ${H} ${box}`; }

    const heaven = skyAt(view.ms); S.sun.value.copy(heaven.sun.at); S.moon.value.copy(heaven.moon.at); S.moonlit.value = heaven.moonlit;

    /* where the plane is and which way it points */
    let pose;
    if (view.show) pose = flyAt(view.show, view.seconds);
    else {
      const f = view.f, up = along(f), reach = Math.min(.5, 2 / flight.total), a = along(Math.max(0, Math.min(f, 1 - reach))), b = along(Math.min(1, Math.max(f, 0) + reach)), ahead = b.sub(a); ahead.addScaledVector(up, -ahead.dot(up)).normalize();
      const ground = groundAt(up), ends = Math.min(f, 1 - f) * flight.total, alt = Math.max(altitudeAt(f), ground + 6 + 120 * clamp(ends / 12)), next = altitudeAt(Math.min(1, f + 4 / flight.total));
      pose = { up, ahead, alt, agl: alt - ground, pitch: clamp(Math.atan2(next - altitudeAt(f), 4000) / rad + 2, -4, 12), speed: null, ground: false };
    }
    const { up, ahead } = pose, right = ahead.clone().cross(up).normalize(), rest = -bottom / 1000, pos = up.clone().multiplyScalar(R + pose.alt / 1000 + (pose.ground || view.show ? rest : 0) + (view.show ? .0005 : 0));

    if (!revealed) { blend = blendFrom = 1; blendTo = 1; blendStart = now; }
    const want = view.overview ? 1 : 0; if (revealed && blendTo !== want) { blendFrom = blend; blendTo = want; blendStart = now; }
    const bt = calm ? 1 : clamp((now - blendStart) / (arrive ? 3600 : 2400)); blend = blendFrom + (blendTo - blendFrom) * smooth(0, 1, bt); if (view.show) blend = 0; if (arrive && (blend === 0 || blendTo || !revealed)) arrive = null;

    /* camera: behind the plane, blended with a view of the whole route */
    const back = (Math.max(span, length * .85) * 3.5 * orbit.zoom) / 1000, camHigh = pose.alt / 1000, dip = Math.acos(R / (R + Math.max(0, camHigh))), near = smooth(3, .15, pose.agl / 1000);
    const tilt = clamp(.24 - .10 * near + orbit.tilt, .03, 1.4), pitch = dip + (.145 - .035 * near) + (tilt - (.24 - .10 * near)) * .95, yaw = -.16 + orbit.yaw;
    const look = ahead.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(right, Math.sin(yaw)), chase = pos.clone().addScaledVector(look, -back * Math.cos(tilt)).addScaledVector(up, back * Math.sin(tilt));
    const floor = R + groundAt(chase.clone().normalize()) / 1000 + .004; if (chase.length() < floor) chase.setLength(floor);
    probe.position.copy(chase); probe.up.copy(up); probe.lookAt(chase.clone().addScaledVector(look, Math.cos(pitch)).addScaledVector(up, -Math.sin(pitch))); camera.quaternion.copy(probe.quaternion);
    /* keep the whole plane between the text and the card, whatever the screen size */
    const slide = W / 2 - (box[2] + box[3]) / 2; let lift = 0; { const floorY = box[1] + 20, focal = H / 2 / Math.tan(camera.fov * rad / 2), reach = chase.distanceTo(pos); probe.position.copy(chase);
      const v = pos.clone().sub(chase).applyQuaternion(qa.copy(camera.quaternion).invert()), y = H / 2 - v.y / -v.z * focal, half = Math.max(span * .16, length * .24) / 1000 / reach * focal; lift = Math.max(0, y + half - floorY); }
    if (blend && arrive) {
      const near0 = chase.clone().normalize(), q = smooth(.4, 1, blend), dir = slerp(near0, arrive.dir, q), low = Math.log(chase.length() - R), base = low + (Math.log(arrive.high) - low) * blend, top = Math.log(near0.angleTo(arrive.dir) * R * .8 + 1);
      camera.position.copy(dir).multiplyScalar(R + Math.exp(base + Math.max(0, top - base) * 4 * q * (1 - q)));
      camera.quaternion.slerp(qa.setFromUnitVectors(arrive.dir, dir).multiply(arrive.turn), smooth(.05, .8, blend)); const s = smooth(.1, 1, blend);
      camera.setViewOffset(W, H, arrive.shift[0] * s + slide * (1 - s), arrive.shift[1] * s + lift * (1 - s), W, H);
    } else if (blend) {
      const far = mid.clone().multiplyScalar(farAt); probe.position.copy(far); probe.up.copy(north); probe.lookAt(0, 0, 0); camera.quaternion.slerp(qa.copy(probe.quaternion), smooth(.25, 1, blend));
      const rise = Math.exp(Math.log(chase.length() - R) * (1 - blend) + Math.log(far.length() - R) * blend); camera.position.copy(slerp(chase.clone().normalize(), mid, smooth(.45, 1, blend))).multiplyScalar(R + rise);
      const s = smooth(.4, 1, blend); camera.setViewOffset(W, H, shift[0] * s + slide * (1 - s), shift[1] * s + lift * (1 - s), W, H);
    } else { camera.position.copy(chase); if (lift > .5 || slide) camera.setViewOffset(W, H, slide, lift, W, H); else if (camera.view) camera.clearViewOffset(); }
    eye.copy(camera.position); const high = Math.max(.001, eye.length() - R), clear = Math.max(.002, high - groundAt(eye.clone().normalize()) / 1000);
    camera.near = clamp(clear * .18, .004, 2500); camera.far = Math.sqrt(eye.lengthSq() - R * R) + 700; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    S.cam.value.copy(eye).divideScalar(R); S.high.value = high; toWorld.value.setFromMatrix4(camera.matrixWorld); skyMat.uniforms.moonDir.value.copy(heaven.moon.at).multiplyScalar(60.3).sub(S.cam.value).normalize();

    if (!close?.on && (now - lastChoice > 120 || eye.distanceTo(lastEye) > clear * .3)) { lastChoice = now; lastEye.copy(eye); chooseTiles(); chooseCities(slerp(up, up.clone().addScaledVector(ahead, .0003).normalize(), 1), blend < .5 ? pose.agl / 1000 : 99); }
    clouds.tick(now, high, !!revealed); if (!revealed && (settled || (shown.length > 3 && now - (view.since ?? now) > 9000))) { revealed = now; onReveal(); }

    /* plane */
    const t = calm ? 0 : now / 1000, steady = pose.ground ? 0 : 1;
    plane.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, ahead.clone().negate())); plane.rotateX(pose.pitch * rad + Math.sin(t * .37) * .006 * steady); plane.rotateZ(Math.sin(t * .5) * .022 * steady);
    const big = blend ? 1 + (Math.max(1, eye.distanceTo(pos) * 1000 * .085 / span) - 1) * smooth(.1, .6, blend) : 1; plane.scale.setScalar(big * (arrive ? Math.max(.001, smooth(.97, .7, blend) * (.35 + .65 * smooth(.6, .1, blend))) : 1));
    planeCam.position.copy(eye).sub(pos).multiplyScalar(1000); planeCam.quaternion.copy(camera.quaternion); const gap = planeCam.position.length(); planeCam.near = Math.max(1, gap * .04); planeCam.far = gap * 6 + 800;
    if (camera.view?.enabled) planeCam.setViewOffset(W, H, camera.view.offsetX, camera.view.offsetY, W, H); else if (planeCam.view) planeCam.clearViewOffset(); planeCam.updateProjectionMatrix(); planeCam.updateMatrixWorld();
    const wheels = view.show ? (view.show.kind === 'takeoff' ? 1 - smooth(25, 90, pose.agl) : 1) : smooth(700, 450, pose.agl); gear.visible = wheels > .01 && blend < .5; gear.position.y = (1 - wheels) * -bottom * .45; gear.scale.y = Math.max(.05, wheels);
    const cold = pose.alt > 7500 && !view.show && blend < .3; trails.forEach(m => { m.visible = cold; });

    /* right behind the plane the other engine draws; until it is ready this one goes on. Low over a city, on takeoffs and on landings it could not hold 60 pictures a second, so there this one stays */
    const behind = blend === 0 && revealed && !view.show && pose.agl > (close?.on ? 4600 : 5000); if (behind) wantClose(); if (close && (!behind || close.tired)) stepIn(now, false);
    if (close && behind && !close.tired) { const lit = smooth(-.12, .10, up.dot(S.sun.value) + Math.min(.06, camHigh * .005)); close.later = { camera, pose, right, at: pos, ms: view.ms, day: lit }; } else if (close) close.later = null;
    const hidden = covered(now) && behind;

    /* light on the plane follows the real Sun, then the Moon */
    const s = up.dot(S.sun.value) + Math.min(.06, camHigh * .005), day = smooth(-.12, .10, s), moonUp = heaven.moonlit * smooth(0, .3, up.dot(S.moon.value)), key = s > -.10 ? S.sun.value : moonUp > .1 ? S.moon.value : up;
    sunLamp.position.copy(key).multiplyScalar(400); if (key.dot(up) < .05) sunLamp.position.addScaledVector(up, 60); sunLamp.color.setRGB(1, .70 + .30 * smooth(0, .3, s), .46 + .5 * smooth(0, .3, s)); if (key !== S.sun.value) sunLamp.color.setRGB(.66, .76, 1);
    sunLamp.intensity = key === S.sun.value ? .5 + 2.1 * smooth(-.10, .22, s) : .25 + .9 * moonUp; fill.position.copy(up); fill.color.setRGB(.60 + .4 * day, .70 + .3 * day, 1); fill.groundColor.setRGB(.10 + .32 * day, .11 + .33 * day, .20 + .22 * day); fill.intensity = .75 + .55 * day;
    if (!hidden && (!envSun || envSun.angleTo(S.sun.value) > .03 || Math.abs(envSun.high - high) > Math.max(1, high * .6))) { const keep = envMap; envMap = pmrem.fromScene(skyScene, .02, .1, 10); hangar.environment = envMap.texture; keep?.dispose(); envSun = S.sun.value.clone(); envSun.high = high; }
    hangar.environmentIntensity = .35 + .35 * day; renderer.toneMappingExposure = .95;
    const night = 1 - day; lamps.red.material.opacity = lamps.green.material.opacity = .3 + .7 * night; const beat = calm ? .5 : t % 1.3; lamps.strobes.forEach(l => { l.material.opacity = calm ? .4 : beat < .05 || (beat > .14 && beat < .19) ? 1 : 0; }); lamps.beacon.material.opacity = pose.agl < 3000 && t % 1.1 < .12 ? 1 : 0; lamps.land.forEach(l => { l.material.opacity = pose.agl < 3000 ? .7 * night : 0; });
    trailMat.uniforms.tint.value.setRGB(1, .88 + .12 * day, .82 + .18 * day); trailMat.uniforms.power.value = .10 + .45 * day + .12 * moonUp;
    shade.visible = pose.agl < 160 && blend === 0 && s > .02; if (shade.visible) { shade.quaternion.setFromUnitVectors(V(0, 0, 1), up); shade.position.copy(up).multiplyScalar(bottom - pose.agl + .05); shade.material.opacity = .5 * smooth(.02, .2, s); }

    /* route: dots ahead at the height the plane will fly; a solid line behind it in the whole-route view */
    guideCam.copy(camera, false); guideCam.near = .03; guideCam.updateProjectionMatrix(); guideCam.updateMatrixWorld();
    const reachKm = (1 - view.f) * flight.total < 90 ? 90 : 45;
    const a = dots.geometry.attributes.position, end = blend > .5 ? 1 : Math.min(1, view.f + reachKm / flight.total), p = V(), e = V(); let count = 0, sx = 1e9, sy = 1e9; dots.position.copy(pos); dots.updateMatrixWorld();
    if (!view.show && view.f < 1) for (let step = back * .55 + blend * .02 * flight.total, i = 0; i < 900 && count < 110; i++) {
      const g = view.f + step / flight.total; if (g > end) break; const n = along(g); p.copy(n).multiplyScalar(R + altitudeAt(g) / 1000 * (1 - blend) + blend * farAt * .004); e.copy(p).project(guideCam);
      const px = e.x * W / 2, py = e.y * H / 2; if (e.z < 1 && Math.hypot(px - sx, py - sy) >= 8 && (blend < .5 || p.dot(eye) > R * R)) { sx = px; sy = py; p.sub(pos); a.setXYZ(count++, p.x, p.y, p.z); }
      step *= blend > .5 ? 1 : 1.035; if (blend > .5) step += flight.total / 700;
    }
    a.needsUpdate = true; dots.geometry.setDrawRange(0, count); dots.material.size = path.material.size = 4 * renderer.getPixelRatio();
    path.visible = blend > .02; if (path.visible) { const q = path.geometry.attributes.position; for (let i = 0; i < 300; i++) { p.copy(along(view.f * i / 299)).multiplyScalar(R + farAt * .004).sub(pos); q.setXYZ(i, p.x, p.y, p.z); } q.needsUpdate = true; path.position.copy(pos); path.updateMatrixWorld(); path.material.opacity = blend; path.material.color.copy(amber); }
    const light = smooth(-.12, .10, eye.clone().normalize().dot(S.sun.value)) > .8 && high < 60; dots.material.color.copy(light ? noon : amber);

    if (!hidden) {
      renderer.toneMapping = THREE.NoToneMapping; renderer.clear(); renderer.render(skyScene, camera); renderer.render(world, camera); renderer.render(guide, guideCam);
      renderer.clearDepth(); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.render(hangar, planeCam); renderer.toneMapping = THREE.NoToneMapping; glare.lay(now, W, H);
    }
    if (close?.later) { close.draw(now, close.later); if (!close.on && close.settled()) stepIn(now, true); }

    /* destination label */
    const spot = TO.clone().multiplyScalar(R + flight.to.elev / 1000), seen = !view.show && eye.dot(TO) > R && (1 - view.f) * flight.total > 6, q = spot.project(camera);
    info = { light, wide: blend > .5, show: !!view.show, dest: seen && q.z < 1 && !(blend > 0 && blend < 1) ? [(q.x * .5 + .5) * W, (-q.y * .5 + .5) * H] : null, alt: pose.alt, agl: pose.agl, speed: pose.speed, revealed, settled, citySettled, tiles: shown.length, waiting: wanted.length + running, refused, buildings: [...cities.values()].reduce((n, c) => n + (c.buildings ?? 0), 0), sunHeight: Math.asin(clamp(up.dot(S.sun.value), -1, 1)) / rad, moonHeight: Math.asin(clamp(up.dot(S.moon.value), -1, 1)) / rad, moonlit: heaven.moonlit, triangles: renderer.info.render.triangles, blend, close: close && { on: close.on, tired: close.tired, ...close.info() } };
    return info;
  }
  /* back to the whole Earth, turned to a given place */
  const explore = (lat, lon) => { Object.assign(globe, { lat, lon, dist: calm ? 0 : 60, head: 0, tilt: 0, idle: false, glide: null, aim: null, fly: calm ? null : { lat, lon, from: 60, time: 2600 } }); };
  const flyTo = (lat, lon, dist) => { if (calm) Object.assign(globe, { lat, lon, dist, goal: dist, idle: false }); else Object.assign(globe, { idle: false, glide: null, aim: null, fly: { lat, lon, dist, from: globe.dist || 12000, time: 2600 } }); };
  return { draw, explore, flyTo, zoom: zoomBy, placed: i => onScreen(i), fly: kind => fly(kind), weather, ready: () => settled && citySettled, info: () => info, orbit };
}
