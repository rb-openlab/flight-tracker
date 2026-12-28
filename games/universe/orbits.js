/* Where everything in the Solar System is at a given moment. Axes: x towards the spring point, y up out of the plane of the Earth's orbit, km from the Sun. Time in days after 1 January 2000, noon. */
import * as THREE from 'three';
import { AU, PLANETS, PLANETS_NOW, MOONS, SMALL, EPOCH, BODIES } from './facts.js';
const D = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = x => x - 360 * Math.round(x / 360), TILT = 23.4392911 * D;
/* right ascension and declination in radians to our axes */
export const fromSky = (ra, dec, out = V()) => { const x = Math.cos(dec) * Math.cos(ra), y = Math.cos(dec) * Math.sin(ra), z = Math.sin(dec); return out.set(x, -y * Math.sin(TILT) + z * Math.cos(TILT), -(y * Math.cos(TILT) + z * Math.sin(TILT))); };
export function kepler(M, e) { M = wrap(M / D) * D; let E = e > .8 ? Math.PI * Math.sign(M || 1) : M + e * Math.sin(M); for (let i = 0; i < 30; i++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-13) break; } return E; }
/* a in km, angles in degrees */
function place(a, e, i, node, peri, mean, out) {
  const w = (peri - node) * D, O = node * D, I = i * D, E = kepler((mean - peri) * D, e), x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O), cI = Math.cos(I), sI = Math.sin(I);
  const X = (cw * cO - sw * sO * cI) * x + (-sw * cO - cw * sO * cI) * y, Y = (cw * sO + sw * cO * cI) * x + (-sw * sO + cw * cO * cI) * y, Z = sw * sI * x + cw * sI * y; return out.set(X, Z, -Y);
}
const lerp = (a, b, k) => a + (b - a) * k, one = V(), two = V();
function fromTable(p, T, out) {
  const t = clamp(T, -50, 10), M = p[6 + 3] * T;   /* far outside the years the table is made for, only the planet itself keeps moving */
  let mean = p[3] + M; if (p.length > 12) mean += p[12] * t * t + p[13] * Math.cos(p[15] * T * D) + p[14] * Math.sin(p[15] * T * D);
  return place((p[0] + p[6] * t) * AU, p[1] + p[7] * t, p[2] + p[8] * t, p[5] + p[11] * t, p[4] + p[10] * t, mean, out);
}
function planet(id, t, out) {
  const T = t / 36525, near = clamp((T + 2) / .15, 0, 1) * clamp((.5 - T) / .15 + 1, 0, 1); if (near <= 0) return fromTable(PLANETS[id], T, out);
  fromTable(PLANETS_NOW[id], T, one); if (near >= 1) return out.copy(one); fromTable(PLANETS[id], T, two); return out.copy(two).lerp(one, near);
}
/* the Moon: the largest terms of the theory in Meeus, Astronomical Algorithms. [D, M, M', F, longitude, distance], latitude separately */
const ML = [[0, 0, 1, 0, 6.288774, -20905.355], [2, 0, -1, 0, 1.274027, -3699.111], [2, 0, 0, 0, .658314, -2955.968], [0, 0, 2, 0, .213618, -569.925], [0, 1, 0, 0, -.185116, 48.888], [0, 0, 0, 2, -.114332, -3.149], [2, 0, -2, 0, .058793, 246.158], [2, -1, -1, 0, .057066, -152.138], [2, 0, 1, 0, .053322, -170.733], [2, -1, 0, 0, .045758, -204.586], [0, 1, -1, 0, -.040923, -129.62], [1, 0, 0, 0, -.03472, 108.743], [0, 1, 1, 0, -.030383, 104.755], [2, 0, 0, -2, .015327, 10.321], [0, 0, 1, 2, -.012528, 0], [0, 0, 1, -2, .01098, 79.661], [4, 0, -1, 0, .010675, -34.782], [0, 0, 3, 0, .010034, -23.21], [4, 0, -2, 0, .008548, -21.636], [2, 1, -1, 0, -.007888, 24.208], [2, 1, 0, 0, -.006766, 30.824], [1, 0, -1, 0, -.005163, -8.379], [1, 1, 0, 0, .004987, -16.675], [2, -1, 1, 0, .004036, -12.831], [2, 0, 2, 0, .003994, -10.445], [4, 0, 0, 0, .003861, -11.65], [2, 0, -3, 0, .003665, 14.403]];
const MB = [[0, 0, 0, 1, 5.128122], [0, 0, 1, 1, .280602], [0, 0, 1, -1, .277693], [2, 0, 0, -1, .173237], [2, 0, -1, 1, .055413], [2, 0, -1, -1, .046271], [2, 0, 0, 1, .032573], [0, 0, 2, 1, .017198], [2, 0, 1, -1, .009266], [0, 0, 2, -1, .008822], [2, -1, 0, -1, .008216], [2, 0, -2, -1, .004324], [2, 0, 1, 1, .0042]];
export function moonAt(t, out) {
  const T = t / 36525, c = clamp(T, -50, 50), q = c * c, L = 218.3164477 + 481267.88123421 * T - .0015786 * q, Dd = 297.8501921 + 445267.1114034 * T - .0018819 * q, M = 357.5291092 + 35999.0502909 * T, N = 134.9633964 + 477198.8675055 * T + .0087414 * q, F = 93.272095 + 483202.0175233 * T - .0036539 * q; let l = 0, r = 385000.56, b = 0;
  for (const m of ML) { const a = (m[0] * Dd + m[1] * M + m[2] * N + m[3] * F) * D; l += m[4] * Math.sin(a); r += m[5] * Math.cos(a); } for (const m of MB) b += m[4] * Math.sin((m[0] * Dd + m[1] * M + m[2] * N + m[3] * F) * D);
  const lon = (L + l - 1.396971 * T - .0003086 * q) * D, lat = b * D; return out.set(r * Math.cos(lat) * Math.cos(lon), r * Math.sin(lat), -r * Math.cos(lat) * Math.sin(lon));
}
const MOON_PART = 1 / 82.30057, side = V();
/* the place of one body measured from its parent */
export function relAt(id, t, out) {
  if (id === 'sun') return out.set(0, 0, 0); if (id === 'moon') return moonAt(t, out); if (id === 'earth') { planet('earth', t, out); return out.addScaledVector(moonAt(t, side), -MOON_PART); }
  if (PLANETS[id]) return planet(id, t, out); const m = MOONS[id] ?? SMALL[id], d = t - EPOCH; return place(m[0] * (MOONS[id] ? 1 : AU), m[1], m[2], m[3], m[4], m[5] + m[6] * d, out);
}
export const periodOf = id => { const k = PLANETS[id]; if (k) return 360 / (k[9] / 36525); if (id === 'moon') return 27.321661; const m = MOONS[id] ?? SMALL[id]; return m ? 360 / m[6] : 0; };
/* the axes of a body: columns x (zero meridian), y (north), z. Moons without their own numbers keep one face to their parent, as nearly all of them really do */
const up = V(), node = V(), third = V(), north = V(0, 1, 0), turned = V();
/* the Earth's axis draws a slow circle, once in 26,000 years: how far the spring point has moved since 2000, in degrees */
export const wobble = t => { const T = t / 36525; return 1.396971 * T + .000309 * T * Math.max(-60, Math.min(60, T)); };
const lean = new THREE.Matrix4(), EARTH_SPIN = [190.46062, 360.98564737];      /* measured from the spring point of the date */
export function axesOf(id, b, t, rel, out, spun) {
  const f = BODIES[id] ?? b;
  if (id === 'moon' && !b.loose) {   /* Cassini's laws: its axis leans 1.54 degrees, always opposite to its orbit. Together with the uneven orbit this gives the slow nodding seen from the Earth */
    const T = t / 36525, O = (125.044555 - 1934.1361849 * T + 180) * D, F = ((93.272095 + 483202.0175233 * T) % 360) * D, i = 1.5424 * D; up.set(Math.sin(i) * Math.sin(O), Math.cos(i), Math.sin(i) * Math.cos(O)); node.set(Math.cos(O), 0, -Math.sin(O)); third.crossVectors(node, up); turned.copy(node).multiplyScalar(Math.cos(F)).addScaledVector(third, -Math.sin(F)); third.crossVectors(turned, up); return out.makeBasis(turned, up, third);
  }
  if (!f.spin) { if (f.pole) fromSky(f.pole[0] * D, f.pole[1] * D, up); else if (rel && b.orbitN) up.copy(b.orbitN); else up.copy(north); node.copy(rel ?? north).negate(); if (node.lengthSq() < 1e-9) node.set(1, 0, 0); node.addScaledVector(up, -node.dot(up)).normalize(); third.crossVectors(node, up); return out.makeBasis(node, up, third); }
  const [ra, dec] = f.pole ?? [270, 66.56]; fromSky(ra * D, dec * D, up); fromSky((ra + 90) * D, 0, node); third.crossVectors(node, up);   /* node = where its equator rises through ours; east of it lies minus third */
  const s = id === 'earth' ? EARTH_SPIN : f.spin, w = spun ?? ((s[0] + s[1] * t) % 360) * D; turned.copy(node).multiplyScalar(Math.cos(w)).addScaledVector(third, -Math.sin(w)); third.crossVectors(turned, up); out.makeBasis(turned, up, third); return id === 'earth' ? out.premultiply(lean.makeRotationY(-wobble(t) * D)) : out;
}
/* latitude and longitude in degrees to a direction in a body's own axes, and back */
export const dirOf = (lat, lon, out = V()) => out.set(Math.cos(lat * D) * Math.cos(lon * D), Math.sin(lat * D), -Math.cos(lat * D) * Math.sin(lon * D));
export const latLon = d => { const n = d.length(); return [Math.asin(d.y / n) / D, Math.atan2(-d.z, d.x) / D]; };
export const daysNow = () => Date.now() / 86400000 + 2440587.5 - 2451545 + 69.2 / 86400;
