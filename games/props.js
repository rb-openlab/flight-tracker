/* Trees, street lamps and grass, planted where the map says they belong. The same place always grows the same trees. */
import * as THREE from 'three';
import { LIGHT, V, R, rad, clamp, onGlobe, latLon, frameAt } from './earth.js';
import { GRASS, WOOD, ROAD, WATER, TILE_LAT, TILE_LON, seeded, metres, tileX, tileY } from './geo.js';

const mix = (...n) => { let h = 2166136261; for (const v of n) h = Math.imul(h ^ v, 16777619); return h >>> 0; };
/* one drawing for leaves (upper part, see-through) and plain surfaces (bottom strip) */
function leaves(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = seeded(kind.length * 977 + 3); g.clearRect(0, 0, 256, 256);
  if (kind === 'needle') for (let i = 0; i < 900; i++) { const x = 128 + (r() - .5) * 225, y = 20 + r() * 195, l = 9 + r() * 13, a = 1.57 + (x - 128) / 190 + (r() - .5); const v = 150 + r() * 105; if (Math.abs(x - 128) > 118 - Math.abs(y - 110) * .55) continue; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  else if (kind === 'palm') { g.strokeStyle = '#ddd'; g.lineWidth = 5; g.beginPath(); g.moveTo(6, 120); g.quadraticCurveTo(128, 92, 250, 124); g.stroke(); for (let i = 0; i < 62; i++) { const t = i / 62, x = 10 + t * 238, y = 120 - Math.sin(t * Math.PI) * 14, l = 78 * Math.sin(Math.min(1, t * 1.5 + .22) * 2.3); for (const s of [-1, 1]) { const v = 165 + r() * 90; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 24, y + s * l); g.stroke(); } } }
  else for (let i = 0; i < 520; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 104, x = 128 + Math.cos(a) * d, y = 116 + Math.sin(a) * d, v = 140 + r() * 115; g.fillStyle = `rgb(${v},${v},${v})`; g.save(); g.translate(x, y); g.rotate(r() * 6.28); g.beginPath(); g.ellipse(0, 0, 10 + r() * 5, 4.5 + r() * 3, 0, 0, 6.3); g.fill(); g.restore(); }
  g.fillStyle = '#fff'; g.fillRect(0, 232, 256, 24); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
class Shape {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.tint = []; this.glow = []; this.index = []; }
  add(geo, colour, glow = 0, solid = true) { const base = this.pos.length / 3, p = geo.attributes.position, n = geo.attributes.normal, u = geo.attributes.uv; for (let i = 0; i < p.count; i++) { this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); solid ? this.uv.push(.5, .04) : this.uv.push(u.getX(i), u.getY(i)); this.tint.push(...colour); this.glow.push(glow); } const ix = geo.index ? geo.index.array : Array.from({ length: p.count }, (_, i) => i); for (const i of ix) this.index.push(base + i); geo.dispose(); return this; }
  card(at, face, size, wide, colour, soft, spin = 0) { const q = new THREE.PlaneGeometry(size * wide, size); const uv = q.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, uv.getY(i) * .89 + .105); q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), face).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), spin))); q.translate(at.x, at.y, at.z); const n = q.attributes.normal; for (let i = 0; i < 4; i++) { const m = soft(V().fromBufferAttribute(q.attributes.position, i)); n.setXYZ(i, m.x, m.y, m.z); } return this.add(q, colour, 0, false); }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('tint', new THREE.Float32BufferAttribute(this.tint, 3)); g.setAttribute('glow', new THREE.Float32BufferAttribute(this.glow, 1)); g.setIndex(this.index); return g; }
}
const trunk = (h, a, b) => new THREE.CylinderGeometry(a, b, h, 7, 1, true).translate(0, h / 2, 0);
/* trees are one unit tall and stretched when planted */
const TREES = {
  broad(cards) { const s = new Shape().add(trunk(.46, .012, .028), [.30, .24, .19]), r = seeded(5), c = V(0, .64, 0); for (let i = 0; i < cards; i++) { const y = 1 - 2 * (i + .5) / cards, a = i * 2.39996, q = Math.sqrt(1 - y * y), d = V(Math.cos(a) * q, y, Math.sin(a) * q), k = .62 + r() * .38, at = c.clone().add(V(d.x * .27 * k, d.y * .29 * k, d.z * .27 * k)); const v = .82 + r() * .3; s.card(at, d.clone().add(V(r() - .5, r() * .5, r() - .5)).normalize(), cards > 20 ? .30 : .52, 1, [.25 * v, .37 * v, .13 * v], p => p.sub(c).multiply(V(1, 1.1, 1)).normalize().add(V(0, .35, 0)).normalize(), r() * 6); } return s.geometry(); },
  conifer(cards) { const s = new Shape().add(trunk(.5, .010, .022), [.27, .20, .15]), r = seeded(9), rows = cards > 20 ? 9 : 4, per = cards > 20 ? 6 : 3; for (let j = 0; j < rows; j++) { const t = j / (rows - 1), y = .16 + t * .74, w = .23 * (1 - t) + .035; for (let i = 0; i < per; i++) { const a = i / per * 6.283 + j * .7 + r() * .3, o = V(Math.cos(a), 0, Math.sin(a)), v = .8 + r() * .3; s.card(o.clone().multiplyScalar(w * .55).add(V(0, y, 0)), o.clone().multiplyScalar(.55).add(V(0, .83, 0)).normalize(), w * 1.5, cards > 20 ? 1 : 1.6, [.14 * v, .25 * v, .13 * v], p => V(p.x, .12, p.z).normalize(), Math.atan2(o.x, o.z)); } } s.card(V(0, .9, 0), V(0, 0, 1), .22, .4, [.14, .25, .13], () => V(0, 1, 0)); s.card(V(0, .9, 0), V(1, 0, 0), .22, .4, [.14, .25, .13], () => V(0, 1, 0)); return s.geometry(); },
  palm(cards) { const s = new Shape().add(trunk(.86, .013, .021), [.42, .35, .26]), r = seeded(3), n = cards > 20 ? 13 : 7; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r() * .3, q = new THREE.PlaneGeometry(.46, .20, 4, 1), p = q.attributes.position, uv = q.attributes.uv, droop = .5 + r() * 1.3; for (let k = 0; k < p.count; k++) { const x = p.getX(k) + .23, z = p.getY(k), y = .86 + x * .35 - x * x * 2.1 * droop; p.setXYZ(k, Math.cos(a) * x - Math.sin(a) * z, y, Math.sin(a) * x + Math.cos(a) * z); uv.setY(k, uv.getY(k) * .89 + .105); q.attributes.normal.setXYZ(k, Math.cos(a) * .3, .9, Math.sin(a) * .3); } s.add(q, [.27, .39, .14], 0, false); } return s.geometry(); },
};
const lampShape = () => new Shape().add(new THREE.CylinderGeometry(.045, .085, 6.4, 8, 1, true).translate(0, 3.2, 0), [.20, .21, .23]).add(new THREE.CylinderGeometry(.12, .15, .9, 8).translate(0, .45, 0), [.17, .18, .20]).add(new THREE.BoxGeometry(.06, .06, 1.5).translate(0, 6.38, .7), [.20, .21, .23]).add(new THREE.BoxGeometry(.24, .10, .62).translate(0, 6.38, 1.45), [.24, .25, .27]).add(new THREE.BoxGeometry(.18, .03, .5).translate(0, 6.31, 1.45), [.95, .93, .88], 1).geometry();
const grassShape = () => { const s = new Shape(), r = seeded(21); for (let i = 0; i < 5; i++) { const a = r() * 6.28, w = .010 + r() * .006, h = .09 + r() * .10, lean = r() * .07, ox = (r() - .5) * .16, oz = (r() - .5) * .16, c = Math.cos(a), d = Math.sin(a), q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([ox - c * w, 0, oz - d * w, ox + c * w, 0, oz + d * w, ox + d * lean, h, oz - c * lean], 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); s.add(q, [.29 + r() * .08, .41 + r() * .08, .15]); } return s.geometry(); };

/* material used by everything planted here; also handy for benches, signs and cars */
export function propMaterial(E, { map = null, sway = 0, cut = 0, fade = 0 } = {}) {
  if (!map) { map = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); map.needsUpdate = true; }
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: E.fresh({ map: { value: map }, sway: { value: sway }, cut: { value: cut }, fade: { value: fade } }),
    vertexShader: `attribute vec3 tint; attribute float glow; varying vec3 n, up, view, colour; varying vec2 u; varying float lit_, low; uniform vec3 cam; uniform float sway, time; void main() { mat4 m = mat4(1.);
      #ifdef USE_INSTANCING
        m = instanceMatrix;
      #endif
      colour = tint;
      #ifdef USE_INSTANCING_COLOR
        colour *= instanceColor;
      #endif
      n = mat3(m) * normal; up = normalize(cam); u = uv; lit_ = glow; low = position.y; vec4 w = m * vec4(position, 1.); float k = position.y * position.y * sway * length(m[1].xyz); w.xyz += (normalize(m[0].xyz) * sin(time * 1.7 + dot(w.xyz, vec3(.31, .27, .23))) + normalize(m[2].xyz) * cos(time * 1.3 + dot(w.xyz, vec3(.21, .33, .17)))) * k; vec4 p = modelViewMatrix * w; view = p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: LIGHT + `varying vec3 n, up, view, colour; varying vec2 u; varying float lit_, low; uniform sampler2D map; uniform float cut, fade; void main() { vec4 t = texture2D(map, u); float m = length(view); if (t.a < cut * (1. - smoothstep(40., 260., m) * .55)) discard; if (fade > 0. && hash2(gl_FragCoord.xy) < smoothstep(fade * .7, fade, m)) discard;
      vec3 dir = toWorld * (view / m), nn = normalize(n), c = colour * (.35 + .65 * t.r) * (cut > 0. ? .62 + .5 * smoothstep(.2, .95, low) : 1.); float s = dot(up, sun), day = smoothstep(-.10, .12, s), lightly = shadowed(view) * (1. - shade * .85); vec3 warm = mix(vec3(1., .72, .5), vec3(1.), smoothstep(0., .3, s)); float direct = cut > 0. ? .25 + .75 * max(dot(nn, sun) * .6 + .4, 0.) : max(dot(nn, sun), 0.);
      c = mix(c * (1. - .15 * wetness), vec3(.86, .89, .94), min(.9, snowy * 1.3) * smoothstep(.25, .8, abs(dot(nn, up)) + (cut > 0. ? .25 * noise(u * 9.) : 0.))); vec3 lit = c * (vec3(.50, .545, .61) * (.75 + .35 * dot(nn, up)) * (1. + shade * .25) + warm * sqrt(direct) * .95 * lightly * smoothstep(-.05, .12, s)); if (cut > 0.) lit += c * warm * vec3(.9, 1.1, .3) * pow(max(dot(dir, sun), 0.), 6.) * .5 * lightly;
      vec3 black = c * (vec3(.09, .12, .22) + moonOn(up) * vec3(.10, .13, .20) + vec3(.16, .11, .06)) + vec3(1., .84, .58) * lit_ * 1.6; gl_FragColor = vec4(air(mix(black, lit, day) + c * beams(dir * m, nn), up, dir, m / 1000.), 1.); if (probing > .5) gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.), vec3(2.2)); }` });
}

export function createProps(E, { radius = 460, grass = true } = {}) {
  const few = E.small ? .55 : 1, reach = radius * (E.small ? .7 : 1), kinds = {}, group = new THREE.Group(), near = 150; E.scene.add(group);
  for (const [name, tex, cards] of [['broad', 'leaf', 64], ['conifer', 'needle', 64], ['palm', 'palm', 30]]) {
    const map = leaves(tex), mat = propMaterial(E, { map, sway: .012, cut: .45 }), depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .45, side: THREE.DoubleSide }), max = [Math.round(700 * few), Math.round(5200 * few)];
    kinds[name] = [cards, 10].map((n, i) => { const m = new THREE.InstancedMesh(TREES[name](n), mat, max[i]); m.count = 0; m.castShadow = i === 0; m.customDepthMaterial = depth; m.frustumCulled = false; group.add(m); return m; });
  }
  const lampMesh = new THREE.InstancedMesh(lampShape(), propMaterial(E), 700); lampMesh.count = 0; lampMesh.castShadow = true; lampMesh.frustumCulled = false; group.add(lampMesh);
  const grassGeo = grassShape(), grassMat = propMaterial(E, { sway: 1.4, fade: 34 }), lawns = new Map(), M = new THREE.Matrix4(), S = V(), P = V(), col = new THREE.Color(); let last = null, stamp = '', planted = [];
  const basis = (n, e, u, yaw) => { const x = e.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(n, Math.sin(yaw)), z = V().crossVectors(x, u); return new THREE.Matrix4().makeBasis(x, u, z); };
  const blocked = (lat, lon, pad) => { let hit = false; E.solidsNear(lat, lon, pad, (s, x, y, d) => { const q = pad / d.unit; hit ||= E.inside(s.ring, x, y) || E.inside(s.ring, x + q, y) || E.inside(s.ring, x - q, y) || E.inside(s.ring, x, y + q) || E.inside(s.ring, x, y - q); }); return hit; };
  function plant(lat, lon) {
    const at = onGlobe(lat, lon), centre = at.clone().multiplyScalar(R + E.groundAt(lat, lon)), [e, n] = frameAt(at), cell = 11, dLat = cell / 111195, dLon = cell / (111195 * Math.cos(Math.round(lat) * rad)), I = Math.floor(lon / dLon), J = Math.floor(lat / dLat), k = Math.ceil(reach / cell), count = {}; planted = []; for (const name in kinds) count[name] = [0, 0];
    const tree = (la, lo, seed, town, scale = 1) => {
      const r = seeded(seed ^ 0x5bd1e995), h = E.groundAt(la, lo), hot = Math.abs(la) < 27, cold = Math.abs(la) > 57 || h > 1000 + (45 - Math.abs(la)) * 60; if (h > 3900 - Math.abs(la) * 37) return; const name = hot && r() < (town ? .55 : .25) ? 'palm' : !hot && r() < (cold ? .85 : town ? .03 : .16) ? 'conifer' : 'broad', p = onGlobe(la, lo).multiplyScalar(R + h - .1).sub(centre), d = p.length(), i = d < near ? 0 : 1, m = kinds[name][i], q = count[name][i]; if (q >= m.instanceMatrix.count) return;
      const tall = (name === 'conifer' ? 11 + r() * 13 : name === 'palm' ? 8 + r() * 7 : 8 + r() * 9) * scale, wide = tall * (.8 + r() * .45) * (name === 'conifer' ? .85 : 1); M.copy(basis(n, e, at, r() * 6.28)).scale(S.set(wide, tall, wide)).setPosition(p); m.setMatrixAt(q, M); const v = .78 + r() * .42; m.setColorAt(q, col.setRGB(v * (.92 + r() * .24), v, v * (.8 + r() * .2))); count[name][i]++; if (d < 60) planted.push({ lat: la, lon: lo, r: Math.max(.22, tall * .024) });
    };
    for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) {
      const d = Math.hypot(i, j) * cell; if (d > reach) continue; const seed = mix(I + i, J + j), r = seeded(seed), roll = r(); if (roll > .8 || (d > 500 && roll > .8 * 500 / d)) continue; const la = (J + j + .15 + r() * .7) * dLat, lo = (I + i + .15 + r() * .7) * dLon, kind = E.kindAt(la, lo); if (kind !== WOOD && !(kind === GRASS && roll < .028 + .05 * (Math.sin(la * 9000) * Math.sin(lo * 7000) > .35))) continue;
      if (E.nearRunway(la, lo) || (d < 400 && blocked(la, lo, 2.5))) continue; tree(la, lo, seed, false);
    }
    const X = tileX(lon, 14), Y = tileY(lat, 14), size = metres(lat); let q = 0; const up = at;
    E.cities.forEach(({ data: D }) => { if (!D) return; const L = D.lamps, ox = (X - D.x) * 4096, oy = (Y - D.y) * 4096, far = Math.min(reach, 430) / D.unit; for (let i = 0; i < L.length; i += 5) {
      const dx = L[i] - ox, dy = L[i + 1] - oy; if (Math.hypot(dx, dy) > far) continue; const lo = TILE_LON(D.x + L[i] / 4096, 14), la = TILE_LAT(D.y + L[i + 1] / 4096, 14); if (E.kindAt(la, lo) === ROAD) continue; const toward = e.clone().multiplyScalar(L[i + 2]).addScaledVector(n, -L[i + 3]).normalize();      // tile y runs south
      if (q < 700) { P.copy(onGlobe(la, lo)).multiplyScalar(R + L[i + 4]).sub(centre); lampMesh.setMatrixAt(q++, M.makeBasis(V().crossVectors(up, toward), up, toward).setPosition(P)); }
      const seed = mix(Math.round(L[i]), Math.round(L[i + 1]), D.x), g = seeded(seed); if (g() < .42) { const m = 11 / D.unit, tx = L[i] - L[i + 3] * m, ty = L[i + 1] + L[i + 2] * m, tlo = TILE_LON(D.x + tx / 4096, 14), tla = TILE_LAT(D.y + ty / 4096, 14), kd = E.kindAt(tla, tlo); if (kd !== ROAD && kd !== WATER && !blocked(tla, tlo, 1.6)) tree(tla, tlo, seed, true, .72); }
    } });
    for (const name in kinds) kinds[name].forEach((m, i) => { m.count = count[name][i]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }); lampMesh.count = q; lampMesh.instanceMatrix.needsUpdate = true; E.put(group, centre);
  }
  function lawn(lat, lon) {                                    // grass in 10 metre squares close to the player, one new square at a time
    const cell = 10, dLat = cell / 111195, dLon = cell / (111195 * Math.cos(Math.round(lat) * rad)), I = Math.floor(lon / dLon), J = Math.floor(lat / dLat), k = 3, want = []; for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) want.push([Math.hypot(i, j), I + i, J + j]); want.sort((a, b) => a[0] - b[0]); const keep = new Set(want.map(w => w[1] + ',' + w[2]));
    lawns.forEach((m, key) => { if (!keep.has(key)) { if (m) { E.remove(m); m.dispose(); } lawns.delete(key); } }); const next = want.find(w => !lawns.has(w[1] + ',' + w[2])); if (!next) return; const [, i, j] = next, key = i + ',' + j, r = seeded(mix(i, j, 5)), la0 = (j + .5) * dLat, lo0 = (i + .5) * dLon, up = onGlobe(la0, lo0), c = up.clone().multiplyScalar(R + E.groundAt(la0, lo0)), [e, n] = frameAt(up), list = [];
    for (let q = 0; q < 620 * few; q++) { const la = (j + r()) * dLat, lo = (i + r()) * dLon, kd = E.kindAt(la, lo), yaw = r() * 6.28, s = .7 + r() * .9; if ((kd !== GRASS && kd !== WOOD) || E.kindAt(la + 3e-6, lo) === ROAD) continue; list.push(basis(n, e, up, yaw).scale(S.set(s, s, s)).setPosition(P.copy(onGlobe(la, lo)).multiplyScalar(R + E.groundAt(la, lo) - .01).sub(c))); }
    if (!list.length) { lawns.set(key, null); return; } const m = new THREE.InstancedMesh(grassGeo, grassMat, list.length); list.forEach((q, a) => { m.setMatrixAt(a, q); const v = .8 + r() * .4; m.setColorAt(a, col.setRGB(v, v, v)); }); m.frustumCulled = false; E.put(m, c); E.scene.add(m); lawns.set(key, m);
  }
  return { trees: () => planted, group, update(now, lat, lon, agl) {
    if (!E.info().painted) return; group.visible = agl < 2500; if (agl > 2500) return; const here = onGlobe(lat, lon), mark = E.version + '|' + E.painted;
    if (!last || here.distanceTo(last) * R > (reach > 700 ? 160 : 45) || (mark !== stamp && now > (plant.after ?? 0))) { if (mark !== stamp) { lawns.forEach(m => { if (m) { E.remove(m); m.dispose(); } }); lawns.clear(); } last = here; stamp = mark; plant.after = now + 1200; plant(lat, lon); }
    if (grass && agl < 30) lawn(lat, lon);
  } };
}
