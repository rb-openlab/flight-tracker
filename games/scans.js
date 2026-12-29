/* Photographed 3D cities. Where a city publishes a scan of itself as open data (3D Tiles), it takes the place of the drawn streets or buildings.
   With a person's own Google Maps key or Cesium ion token the same code shows Google's photographed world. The key stays in their browser. */
import * as THREE from 'three';
import { LIGHT, V, R, rad, clamp, onGlobe, frameAt } from './earth.js';
import { tileX, tileY } from './geo.js';

const LIB = 'https://cdn.jsdelivr.net/npm/3d-tiles-renderer@0.5.5/build/', PLATEAU = 'https://assets.cms.plateau.reearth.io/assets/';
/* kind 'mesh': one skin over ground, houses and trees. kind 'bldg': houses only, on our own ground. Box: west, south, east, north */
const CITIES = [
  { name: 'Strasbourg', kind: 'mesh', url: 'https://s3.eu-west-2.wasabisys.com/ems-sgct-photomaillage/ODACIT/EMS_PM2022/tileset.json', box: [7.5222, 48.4297, 7.8996, 48.7102], credit: 'Ville et Eurométropole de Strasbourg, 2022, Licence Ouverte 2.0. Données produites avec le soutien du FEDER et de DataGrandEst' },
  { name: 'Lille', kind: 'mesh', url: 'https://webimaging.lillemetropole.fr/externe/maillage/2020_mel_5cm/tileset.json', box: [2.78, 50.50, 3.28, 50.80], credit: 'Métropole Européenne de Lille, Maquette 3D 2020, Licence Ouverte 2.0' },
  { name: 'Clermont-Ferrand', kind: 'mesh', url: 'https://3d.craig.fr/datasets/Clermont/3dtiles/tileset.json', box: [3.0411, 45.7038, 3.294, 45.885], credit: 'CRAIG, photomaillage 3D, Licence Ouverte 2.0' },
  { name: 'Saint-Étienne', kind: 'mesh', url: 'https://3d.craig.fr/datasets/St-Etienne/3dtiles/tileset.json', box: [4.3627, 45.3977, 4.4127, 45.469], credit: 'CRAIG, photomaillage 3D, Licence Ouverte 2.0' },
];
export const SCANNED = CITIES.map(c => c.name);
export const keyKind = k => /^AIza[\w-]{20,}$/.test(k) ? 'google' : /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(k) ? 'cesium' : null;

const A = 6378137, E2 = .00669437999014, within = (b, lat, lon) => lon > b[0] && lon < b[2] && lat > b[1] && lat < b[3];
function globeFrame(lat, lon) {                               // east, north, up at a point of the real (slightly flat) Earth
  const sa = Math.sin(lat * rad), ca = Math.cos(lat * rad), so = Math.sin(lon * rad), co = Math.cos(lon * rad), N = A / Math.sqrt(1 - E2 * sa * sa), M = A * (1 - E2) / (1 - E2 * sa * sa) ** 1.5;
  return { N, M, matrix: new THREE.Matrix4().makeBasis(V(-so, co, 0), V(-sa * co, -sa * so, ca), V(ca * co, ca * so, sa)).setPosition(N * ca * co, N * ca * so, N * (1 - E2) * sa) };
}
const SPAN = 1024, STEP = 10, HALF = 48;                       // the square around the player where our streets and the scanned houses are joined; heights are read every 10 metres

export function createScans(E, { small = false, onLand = () => {} } = {}) {
  const SIZE = small ? 1024 : 2048; let lib = null, japan = null, now = null, job = 0; const U = E.uniforms, canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true }); canvas.width = canvas.height = SIZE; const mask = new THREE.CanvasTexture(canvas); mask.flipY = false; mask.generateMipmaps = false; mask.minFilter = THREE.LinearFilter;
  const load = () => lib ??= Promise.all([import(LIB + 'index.three.js'), import(LIB + 'index.three-plugins.js'), import('three/addons/loaders/DRACOLoader.js'), import('https://cdn.jsdelivr.net/npm/three-mesh-bvh@0.9.0/build/index.module.js')]).then(([a, b, c, d]) => ({ ...a, ...b, ...c, MeshBVH: d.MeshBVH })).catch(e => { lib = null; throw e; });

  const paint = map => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: E.fresh({ map: { value: map }, tone: { value: new THREE.Color(1, 1, 1) }, plain: { value: 0 } }),
    vertexShader: `varying vec2 q; varying vec3 view, up; uniform vec3 cam; void main() { q = uv; up = normalize(cam); vec4 p = modelViewMatrix * vec4(position, 1.); view = p.xyz; gl_Position = projectionMatrix * p; }`,
    /* the photographs already hold the light of the day they were taken, so by day they are only shaded a little */
    fragmentShader: LIGHT + `varying vec2 q; varying vec3 view, up; uniform sampler2D map; uniform vec3 tone; uniform float plain; void main() { if (plain < .5 && scanned(view).g < .5) discard; vec3 n = normalize(toWorld * cross(dFdx(view), dFdy(view))); float m = length(view), s = dot(up, sun), day = smoothstep(-.10, .12, s); vec3 dir = toWorld * (view / m), c = texture2D(map, q).rgb * tone; if (plain > .5) c = pow(c, vec3(.82)) * 1.06; if (dot(n, dir) > 0.) n = -n;
      c = mix(c * (1. - .2 * wetness), vec3(.86, .89, .94), min(.9, snowy * 1.4) * smoothstep(.45, .85, dot(n, up)));
      float sh = shadowed(view) * (1. - shade * .8), direct = max(dot(n, sun), 0.) * sh; vec3 warm = mix(vec3(1.08, .80, .58), vec3(1.), smoothstep(0., .3, s)); vec3 lit = mix(c * (vec3(.82, .85, .90) * (.72 + .28 * sh) + warm * .30 * direct * smoothstep(-.05, .15, s)), c * (vec3(.50, .545, .61) * (1. + shade * .25) + warm * sqrt(direct) * .62), plain) * (.45 + .55 * smoothstep(-.02, .25, s)); vec3 black = c * (vec3(.30, .30, .34) + moonOn(up) * vec3(.10, .13, .20) + lampAt(view, n * toWorld).rgb);
      gl_FragColor = vec4(air(mix(black, lit, day) + c * beams(dir * m, n), up, dir, m / 1000.), 1.); if (probing > .5) gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.), vec3(2.2)); }` });

  /* some cities use the 'unlit' setting without declaring it, which stops the loader. We paint everything ourselves, so it can go */
  const bare = parser => ({ name: 'BARE', beforeRoot() { for (const m of parser.json.materials ?? []) delete m.extensions?.KHR_materials_unlit; } });

  /* ── one scan at a time ── */
  async function choose(lat, lon, key) {
    const kind = keyKind(key ?? ''); if (kind) return [{ name: kind === 'google' ? 'Google' : 'Cesium', kind: 'mesh', key, own: kind, box: [-180, -85, 180, 85], credit: '' }];
    const own = CITIES.filter(c => within(c.box, lat, lon)); if (own.length) return own.slice(0, 1); if (!(lat > 24 && lat < 46 && lon > 122 && lon < 146)) return [];
    japan ??= fetch(new URL('./scans.json', import.meta.url)).then(r => r.json()).catch(e => { japan = null; throw e; }); const pad = .006;
    return (await japan).filter(d => lon > d[2] - pad && lon < d[4] + pad && lat > d[3] - pad && lat < d[5] + pad).sort((a, b) => (a[4] - a[2]) * (a[5] - a[3]) - (b[4] - b[2]) * (b[5] - b[3])).slice(0, 4).map(d => ({ name: d[0], kind: 'bldg', url: PLATEAU + d[1], box: d.slice(2), credit: 'PLATEAU, Ministry of Land, Infrastructure, Transport and Tourism, Japan' }));
  }
  function stop() { job++; U.scanOn.value = 0; if (!now) return; if (!now.moving) E.setSurvey(null); now.sets.forEach(t => { E.scene.remove(t.group); t.dispose(); }); now = null; }
  async function start(lat, lon, key) {
    stop(); const mine = job, list = await choose(lat, lon, key).catch(e => { console.warn('Scans', e.message); return []; }); if (!list.length || mine !== job) return false; const L = await load(); if (mine !== job) return false;
    const f = globeFrame(lat, lon), up = onGlobe(lat, lon), [e, n] = frameAt(up); now = { L, terrain: E.groundAt, lat, lon, f, up, e, n, kind: list[0].kind, credit: [...new Set(list.map(s => s.credit).filter(Boolean))].join('. '), inv: f.matrix.clone().invert(), models: [], lift: null, ready: false, sets: [], cells: new Map(), tops: new Map(), views: new Map(), age: 0, bases: new Map(), base: V(), error: null, asked: performance.now(), own: list[0].own };
    const draco = new L.DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    for (const s of list) {
      const t = s.own === 'cesium' ? new L.TilesRenderer() : s.own ? new L.TilesRenderer() : new L.TilesRenderer(s.url); if (s.own === 'google') t.registerPlugin(new L.GoogleCloudAuthPlugin({ apiToken: s.key, autoRefreshToken: true })); if (s.own === 'cesium') t.registerPlugin(new L.CesiumIonAuthPlugin({ apiToken: s.key, assetId: '2275207', autoRefreshToken: true })); t.registerPlugin(new L.GLTFExtensionsPlugin({ dracoLoader: draco, plugins: [bare] }));
      t.registerPlugin(limits(now)); t.errorTarget = s.kind === 'bldg' ? (small ? 60 : 30) : small ? 30 : 18; t.downloadQueue.maxJobsPerOrigin = 24; t.errorFalloff = 14; t.errorFalloffDensity = .0022; t.lruCache.maxBytesSize = (small ? 200 : 900) * 1048576; t.lruCache.minBytesSize = t.lruCache.maxBytesSize * .7; t.setCamera(E.camera); t.setResolutionFromRenderer(E.camera, E.renderer); const here = now;
      t.addEventListener('load-model', ev => arrived(here, ev)); t.addEventListener('dispose-model', ev => { here.models = here.models.filter(m => { if (m.scene !== ev.scene) return true; m.bvh = null; return false; }); }); t.addEventListener('load-error', ev => { if (!ev.tile) { here.error = ev.error; console.warn('Scan', s.name, ev.error?.message); } });
      t.group.matrixAutoUpdate = false; E.scene.add(t.group); now.sets.push(t);
    }
    place(); return true;
  }
  /* true size: the game's Earth is a ball and the real one is slightly flat, so east and north are each stretched to fit */
  function place() { const h = now, at = h.up.clone().multiplyScalar(R).sub(E.origin); h.base.copy(E.origin); h.toGame = new THREE.Matrix4().makeBasis(h.e, h.n, h.up).setPosition(at).multiply(new THREE.Matrix4().makeScale(R / h.f.N, R / h.f.M, 1)).multiply(new THREE.Matrix4().makeTranslation(0, 0, h.lift ?? 0)); const m = h.toGame.clone().multiply(h.inv); h.sets.forEach(t => { t.group.matrix.copy(m); t.group.matrixWorldNeedsUpdate = true; t.group.updateMatrixWorld(true); }); }
  const flat = (lat, lon) => [(lon - now.lon) * rad * now.f.N * Math.cos(lat * rad), (lat - now.lat) * rad * now.f.M], bend = (x, y) => (x * x + y * y) / (2 * R);

  /* Only what is near is worth its memory, and photographs larger than the screen can show are made smaller before they reach the graphics card */
  const limits = h => ({ name: 'LIMITS', calculateTileViewError(tile, target) { if (target.distanceFromCamera > 1300) { target.inView = target.inView && target.distanceFromCamera < 6000; target.error = target.inView && h.kind === 'mesh' ? target.error : 0; } return false; },
    async processTileModel(scene) { const most = small ? 512 : h.kind === 'bldg' ? 2048 : 1024, jobs = []; scene.traverse(o => { for (const m of [o.material].flat()) if (m?.map?.image) { const t = m.map, i = t.image, k = most / Math.max(i.width, i.height); if (k < 1) jobs.push(createImageBitmap(i, { resizeWidth: Math.max(1, Math.round(i.width * k)), resizeHeight: Math.max(1, Math.round(i.height * k)), resizeQuality: 'high' }).then(b => { t.image = b; i.close?.(); })); } }); await Promise.all(jobs); } });

  function arrived(h, { scene, tile }) {
    const mats = new Map(); scene.updateMatrix(); scene.traverse(o => {
      if (!o.isMesh) return; o.updateMatrix(); const m = o.matrix.clone(); for (let p = o; p !== scene && (p = p.parent);) { p.updateMatrix(); m.premultiply(p.matrix); } m.premultiply(h.inv);
      const old = o.material, map = old.map ?? null; let mat = mats.get(old); if (!mat) { mat = paint(map ?? E.white); if (map) { map.colorSpace = THREE.NoColorSpace; map.anisotropy = small ? 2 : 8; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.needsUpdate = true; } else mat.uniforms.tone.value.copy(old.color ?? new THREE.Color(.8, .8, .8)).convertLinearToSRGB(); mat.uniforms.plain.value = h.kind === 'bldg' ? 1 : 0; mats.set(old, mat); } o.material = mat; o.castShadow = h.kind === 'bldg'; const a = o.geometry.attributes.position; if (!o.geometry.attributes.uv) o.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(a.count * 2), 2));
      const box = new THREE.Box3(), q = V(), id = h.kind === 'bldg' ? o.geometry.attributes._batchid ?? o.geometry.attributes._feature_id_0 : null, feet = new Map(); for (let i = 0; i < a.count; i++) { q.fromBufferAttribute(a, i).applyMatrix4(m); box.expandByPoint(q); if (h.kind === 'bldg') { const k = id ? id.getX(i) : 0, f = feet.get(k); if (!f || q.z < f[2]) feet.set(k, [q.x, q.y, q.z + bend(q.x, q.y)]); } }
      if (id) for (const f of feet.values()) h.bases.set(`${Math.round(f[0])},${Math.round(f[1])}`, f); h.models.push({ scene, geo: o.geometry, m, inv: m.clone().invert(), box, err: tile.geometricError ?? 0, bvh: null, path: null });
    }); h.age++; h.last = performance.now();
  }

  /* ── the lie of the land ── */
  const ray = new THREE.Ray(), tip = V();
  function down(x, y, roof) {                                   // the street under a point, or the roof over it: straight down through the finest pieces loaded
    let best = null, err = 1e9; for (const m of now.models) { if (x < m.box.min.x || x > m.box.max.x || y < m.box.min.y || y > m.box.max.y || m.err > err * 1.01) continue; m.bvh ??= new now.L.MeshBVH(m.geo, { maxLeafTris: 12, indirect: true });
      ray.origin.set(x, y, 900).applyMatrix4(m.inv); tip.set(x, y, -900).applyMatrix4(m.inv); ray.direction.copy(tip).sub(ray.origin).normalize(); let low = null; for (const k of m.bvh.raycast(ray, THREE.DoubleSide)) { if (k.face.normal.dot(ray.direction) > -.3) continue; const z = tip.copy(k.point).applyMatrix4(m.m).z; if (low === null || (roof ? z > low : z < low)) low = z; } if (low !== null && (m.err < err * .99 || best === null || (roof ? low > best : low < best))) { best = low; err = m.err; } }
    return best === null ? null : { z: best + bend(x, y), err };
  }
  /* is something of the model over this spot, above head height? */
  const over = (lat, lon) => { if (!now?.ready) return false; const [x, y] = flat(lat, lon), hit = down(x, y, true); return !!hit && hit.z + (now.lift ?? 0) > E.groundAt(lat, lon) + 2.2; };
  const W = HALF * 2 + 1, key = (i, j) => i * 100003 + j;
  function* measure(ci, cj, px, x0, y0) {                      // ci, cj: the middle cell. px: footprints, so roofs are never taken for ground
    const h = now, k = SIZE / SPAN, free = (x, y) => { const a = Math.round((x - x0) * k + SIZE / 2), b = Math.round((y - y0) * k + SIZE / 2); return a >= 0 && b >= 0 && a < SIZE && b < SIZE && px[(b * SIZE + a) * 4 + 1] < 128; }, spot = (x, y) => { const lat = h.lat + y / h.f.M / rad; return [lat, h.lon + x / (h.f.N * Math.cos(h.lat * rad)) / rad]; };
    if (h.kind === 'mesh') { for (let j = cj - HALF; j <= cj + HALF; j++) for (let i = ci - HALF; i <= ci + HALF; i++) { const old = h.cells.get(key(i, j)); if (old && old.err < 1.2) continue; for (const [a, b] of [[0, 0], [3.5, 2], [-2, 3.5], [-3.5, -2], [2, -3.5]]) { const x = i * STEP + a, y = j * STEP + b; if (!free(x, y)) continue; const hit = down(x, y); if (hit) h.cells.set(key(i, j), { z: hit.z, err: hit.err }); break; } yield; } }
    else for (const [x, y, z] of h.bases.values()) { const q = key(Math.round(x / STEP), Math.round(y / STEP)), old = h.cells.get(q); if (!old || z < old.z) h.cells.set(q, { z, err: 0 }); }
    const rough = new Float32Array(W * W).fill(NaN), plain = new Float32Array(W * W), all = []; for (let j = 0; j < W; j++) { for (let i = 0; i < W; i++) { const c = h.cells.get(key(ci + i - HALF, cj + j - HALF)), at = j * W + i; plain[at] = h.terrain(...spot((ci + i - HALF) * STEP, (cj + j - HALF) * STEP)); if (c) { rough[at] = c.z; all.push(plain[at] - c.z); } } yield; }
    if (all.length < 60) return null; all.sort((a, b) => a - b); if (h.lift === null) h.lift = all[all.length >> 1];
    /* cars, tents and tree tops stand above the street, so each place takes a low value of its surroundings; gaps under houses are filled from outside in */
    let grid = new Float32Array(W * W).fill(NaN); const reach = h.kind === 'mesh' ? 2 : 3, share = h.kind === 'mesh' ? .3 : .5; for (let j = 0; j < W; j++) { for (let i = 0; i < W; i++) { const near = []; for (let b = Math.max(0, j - reach); b <= Math.min(W - 1, j + reach); b++) for (let a = Math.max(0, i - reach); a <= Math.min(W - 1, i + reach); a++) if (rough[b * W + a] === rough[b * W + a]) near.push(rough[b * W + a]); if (near.length > 2) { near.sort((a, b) => a - b); grid[j * W + i] = near[Math.floor(near.length * share)]; } } yield; }
    for (let turn = 0; turn < 70; turn++) { let holes = 0; const next = grid.slice(); for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const at = j * W + i, own = grid[at] === grid[at]; let sum = 0, n = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (i + a >= 0 && i + a < W && j + b >= 0 && j + b < W) { const v = grid[at + b * W + a]; if (v === v) { sum += v; n++; } } if (own ? turn < 2 && n : n) next[at] = own ? grid[at] * .5 + sum / n * .5 : sum / n; else if (!own) holes++; } grid = next; yield; if (!holes && turn > 1) break; }
    for (let i = 0; i < grid.length; i++) grid[i] = grid[i] === grid[i] ? Math.max(.1, grid[i] + h.lift) : plain[i]; 
    /* true heights for the houses we draw ourselves, read from their roofs */
    if (h.kind === 'mesh') for (const o of h.houses) { const p = o.line, n = p.length / 2; let cx = 0, cy = 0; for (let i = 0; i < p.length; i += 2) { cx += p[i] / n; cy += p[i + 1] / n; } if (Math.hypot(cx - x0, cy - y0) > 340) continue; const a = Math.round(cx / STEP) - ci + HALF, b = Math.round(cy / STEP) - cj + HALF; if (a < 0 || b < 0 || a >= W || b >= W) continue;
      const old = h.tops.get(o.key); if (old && old.err < 1.3) continue; const seen = []; let worst = 0; for (let q = 0; q < 5; q++) { const v = Math.floor(q * n / 5) * 2, x = cx + (p[v] - cx) * .5, y = cy + (p[v + 1] - cy) * .5; if (free(x, y)) continue; const hit = down(x, y, true); if (hit) { seen.push(hit.z); worst = Math.max(worst, hit.err); } } yield; if (seen.length < 2 || worst > 5 || (old && old.err <= worst)) continue; seen.sort((a, b) => a - b); const high = seen[seen.length >> 1] + h.lift - grid[b * W + a]; if (high > 2.5 && high < 350) h.tops.set(o.key, { high, err: worst }); }
    const tops = {}; for (const [q, v] of h.tops) tops[q] = Math.round(v.high * 10) / 10; const [lat, lon] = spot(ci * STEP, cj * STEP); return { tops, lat, lon, cell: STEP * 111195 * rad * h.f.M / (111195 * rad * h.f.M), n: W, grid };
  }

  /* ── where houses stand: red, the scan has them; green, their outline a little widened ── */
  function footprints(x, y, lat, lon) {
    const k = SIZE / SPAN; g.globalCompositeOperation = 'source-over'; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, SIZE, SIZE); g.globalCompositeOperation = 'lighter'; g.setTransform(k, 0, 0, k, SIZE / 2 - x * k, SIZE / 2 - y * k); g.fillStyle = g.strokeStyle = '#0f0'; g.lineWidth = 1.6; g.lineJoin = 'round'; now.houses = [];
    if (now.kind === 'mesh') { g.strokeStyle = '#f00'; g.lineWidth = 1.2; const far = SPAN * .72; for (const { data: d } of E.cities.values()) { if (!d) continue; const px = (tileX(lon, 14) - d.x) * 4096, py = (tileY(lat, 14) - d.y) * 4096, r = far / d.unit; if (px < -r || py < -r || px > 4096 + r || py > 4096 + r) continue; g.beginPath(); for (const { line } of [...d.roads, ...d.streets]) for (let i = 0; i < line.length; i += 2) g[i ? 'lineTo' : 'moveTo'](x + (line[i] - px) * d.unit, y - (line[i + 1] - py) * d.unit); g.stroke(); } }
    E.solidsNear(lat, lon, SPAN * .72, (s, px, py, d) => { const line = []; for (let i = 0; i < s.ring.length; i += 2) line.push(x + (s.ring[i] - px) * d.unit, y - (s.ring[i + 1] - py) * d.unit); const key_ = `${d.x}/${d.y}/${s.ring[0]}/${s.ring[1]}`; g.fillStyle = g.strokeStyle = (now.tops.get(key_)?.high ?? s.top - s.base - 8) < 6.5 && now.tops.has(key_) ? '#0f0' : '#0ff'; now.houses.push({ line, low: g.fillStyle === '#00ff00', tall: s.top - s.base > 36, key: key_ }); g.beginPath(); for (let i = 0; i < line.length; i += 2) g.lineTo(line[i], line[i + 1]); g.closePath(); g.fill(); g.stroke(); });
  }
  /* Photographs taken from the air cannot see into narrow streets: walls there come out melted. A house keeps its scan only when
     it looks over a square or a wide street, when no street touches it, or when it is tall. The others are drawn by us */
  const OPEN = 18, SQUARE = 28; function shut(x, y) {
    if (now.kind !== 'mesh' || !now.houses) return; const k = SIZE / SPAN, px = now.houses.some(o => !now.views.has(o.key)) ? g.getImageData(0, 0, SIZE, SIZE).data : null, built = (a, b) => { const i = Math.round((a - x) * k + SIZE / 2), j = Math.round((b - y) * k + SIZE / 2); return i >= 0 && j >= 0 && i < SIZE && j < SIZE && px[(j * SIZE + i) * 4 + 1] > 128; }, blocked = (a, b) => { const i = Math.round((a - x) * k + SIZE / 2), j = Math.round((b - y) * k + SIZE / 2), q = (j * SIZE + i) * 4; return i >= 0 && j >= 0 && i < SIZE && j < SIZE ? (px[q + 2] > 128 ? 2 : 0) + (px[q] > 90 ? 1 : 0) : 0; };
    g.globalCompositeOperation = 'multiply'; g.fillStyle = '#0ff'; g.fillRect(x - SPAN, y - SPAN, SPAN * 2, SPAN * 2); g.globalCompositeOperation = 'lighter';      // the street lines were only a note
    const open = o => { if (o.tall) return true; const p = o.line, n = p.length / 2; let clear = 0, tight = 0; for (let i = 0; i < n; i++) { const ax = p[i * 2], ay = p[i * 2 + 1], j = (i + 1) % n, dx = p[j * 2] - ax, dy = p[j * 2 + 1] - ay, len = Math.hypot(dx, dy); if (len < 2) continue; const nx = dy / len, ny = -dx / len, steps = Math.ceil(len / 2.5);
      for (let q = 0; q < steps; q++) { const t = (q + .5) / steps, cx = ax + dx * t, cy = ay + dy * t; for (const side of [1, -1]) { if (!built(cx - nx * side * 1.8, cy - ny * side * 1.8)) continue; let street = false, wall = 0; for (let m = 1.8; !wall && m <= SQUARE; m += .5) { const b = blocked(cx + nx * side * m, cy + ny * side * m); if (b & 2) wall = m; else if (b & 1) street = true; } if (!wall || (street && wall > OPEN)) clear += len / steps; else if (street) tight += len / steps; if (clear >= 5) return true; } } } return tight < 3 && !o.low; };
    const yes = [], no = []; for (const o of now.houses) { let v = now.views.get(o.key); if (v === undefined) now.views.set(o.key, v = open(o)); (v ? yes : no).push(o); } const trace = o => { g.beginPath(); for (let i = 0; i < o.line.length; i += 2) g.lineTo(o.line[i], o.line[i + 1]); g.closePath(); g.fill(); };
    now.split = [yes.length, no.length]; return () => { g.globalCompositeOperation = 'source-over'; g.fillStyle = g.strokeStyle = '#000'; g.lineWidth = 1.6; for (const o of no) { trace(o); g.stroke(); } g.globalCompositeOperation = 'lighter'; g.fillStyle = '#ff0'; yes.forEach(trace); };
  }
  function covered(x, y) {
    const wipe = shut(x, y);
    g.fillStyle = g.strokeStyle = '#f00'; g.lineWidth = 2; for (const m of now.models) { const b = m.box, w = b.max.x - b.min.x, h = b.max.y - b.min.y; if (b.min.x > x + SPAN / 2 || b.max.x < x - SPAN / 2 || b.min.y > y + SPAN / 2 || b.max.y < y - SPAN / 2) continue; if (now.kind === 'mesh') { if (Math.max(w, h) < 1500) g.fillRect(b.min.x, b.min.y, w, h); continue; }
      if (!m.path) { const p = m.path = new Path2D(), a = m.geo.attributes.position, ix = m.geo.index, n = ix ? ix.count : a.count, q = V(), at = i => { q.fromBufferAttribute(a, ix ? ix.getX(i) : i).applyMatrix4(m.m); return [q.x, q.y]; }; for (let i = 0; i + 2 < n; i += 3) { const A_ = at(i), B = at(i + 1), C = at(i + 2); if (Math.abs((B[0] - A_[0]) * (C[1] - A_[1]) - (B[1] - A_[1]) * (C[0] - A_[0])) < .6) continue; p.moveTo(...A_); p.lineTo(...B); p.lineTo(...C); p.closePath(); } } g.fill(m.path, 'nonzero'); g.stroke(m.path); }
    wipe?.(); mask.needsUpdate = true; U.scanMap.value = mask; now.mx = x; now.my = y;
  }

  const toMask = new THREE.Matrix4();
  function update(t, lat, lon) {
    if (!now) return; const h = now; if (h.base.distanceToSquared(E.origin) > .01) place(); h.sets.forEach(s => { s.setResolutionFromRenderer(E.camera, E.renderer); s.update(); s.group.visible = !!h.ready; });
    const [x, y] = flat(lat, lon), quiet = h.models.length && (h.sets.every(s => s.stats.downloading + s.stats.parsing + s.stats.queued === 0) || t - h.asked > 9000) && (h.kind === 'bldg' || h.ready || h.models.some(m => m.err < 2.5 && x > m.box.min.x && x < m.box.max.x && y > m.box.min.y && y < m.box.max.y)), streets = E.info().citySettled;
    /* read the heights again after a walk, or once when finer pieces have come in */
    if (!h.work && quiet && streets && (h.sx === undefined || Math.hypot(x - h.sx, y - h.sy) > 190 || (h.age !== h.sage && t - h.stime > 7000 && h.rounds < 3))) { const moved = h.sx === undefined || Math.hypot(x - h.sx, y - h.sy) > 190; h.rounds = moved ? 0 : h.rounds + 1; h.sx = x; h.sy = y; h.sage = h.age; h.stime = t; footprints(x, y, lat, lon); h.work = { run: measure(Math.round(x / STEP), Math.round(y / STEP), g.getImageData(0, 0, SIZE, SIZE).data, x, y), x, y }; covered(x, y); h.cage = h.age; h.ctime = t; }
    if (h.work) { const end = performance.now() + (h.ready ? 4 : 28); let step; do step = h.work.run.next(); while (!step.done && performance.now() < end); if (step.done) { h.work = null; if (step.value) { const was = E.groundAt(lat, lon), first = !h.ready; E.setSurvey(step.value); place(); h.ready = true; h.cage = null; h.views.clear(); onLand(E.groundAt(lat, lon) - was, first); } else if (t - h.asked > 9000) h.error ??= new Error('Not enough of the city has loaded'); else h.sx = undefined; } }
    if (h.ready && !h.work && h.cage !== h.age && t - h.ctime > 900) { h.cage = h.age; h.ctime = t; footprints(h.mx + 0, h.my + 0, h.lat + h.my / h.f.M / rad, h.lon + h.mx / (h.f.N * Math.cos(h.lat * rad)) / rad); covered(h.mx, h.my); }
    U.scanOn.value = h.ready ? h.kind === 'mesh' ? 2 : 1 : 0; if (h.mx !== undefined) { toMask.copy(h.toGame).invert(); const k = 1 / SPAN; U.scanFrom.value.set(k, 0, 0, .5 - h.mx * k, 0, k, 0, .5 - h.my * k, 0, 0, 1, 0, 0, 0, 0, 1).multiply(toMask); }
    if (Math.hypot(x, y) > 2600 && !h.moving) { h.moving = true; api.go(lat, lon); }
  }
  /* the sources ask to be named; Google's change with the view */
  const credit = () => { if (!now) return ''; const live = now.sets.flatMap(s => s.getAttributions?.() ?? []).filter(a => a.type === 'string').map(a => a.value); return [now.credit.split(', 2')[0].split(', Maq')[0].split(', photo')[0].split(', Min')[0], now.own === 'google' || now.own === 'cesium' ? 'Google' : '', ...live].filter(Boolean).join(', '); };
  const api = { key: '', on: true, async go(lat, lon) { if (!api.on) { stop(); return false; } try { return await start(lat, lon, api.key); } catch (e) { console.warn('Scans', e.message); stop(); return false; } }, stop, update, credit, over, get kind() { return now?.kind ?? null; }, get ready() { return !!now?.ready; }, get error() { return now?.error; }, get info() { return now; },
    /* everything asked for has come in */ get busy() { return !!now && (!now.ready || now.sets.some(s => s.stats.downloading + s.stats.parsing > 0)); } };
  return api;
}
