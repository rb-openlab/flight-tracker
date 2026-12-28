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
/* the exact tables: planets after the theory VSOP87 (Bretagnon and Francou, 1988), the changing ellipses of small worlds and the slowly turning ellipses of moons, both fitted to JPL Horizons. Without them the simple ellipses in facts.js are used */
let book = null; try { const r = await fetch(new URL('data/orbits.bin', import.meta.url)); if (!r.ok) throw r.status; const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), rows = Object.values(head.small).reduce((s, x) => Math.max(s, x[0] + x[1]), 0), k = head.terms; let o = 4 + n; const f64 = l => { const a = new Float64Array(buf, o, l); o += l * 8; return a; }, f32 = l => { const a = new Float32Array(buf, o, l); o += l * 4; return a; }; book = { ...head, fast: f64(k), when: f64(rows), size: f32(k), start: f32(k), rows: f32(rows * 6) }; } catch (e) { console.warn('Simple orbits only:', e); }
function fromTable(p, T, out) {
  const t = clamp(T, -50, 10), M = p[6 + 3] * T;   /* far outside the years the table is made for, only the planet itself keeps moving */
  let mean = p[3] + M; if (p.length > 12) mean += p[12] * t * t + p[13] * Math.cos(p[15] * T * D) + p[14] * Math.sin(p[15] * T * D);
  return place((p[0] + p[6] * t) * AU, p[1] + p[7] * t, p[2] + p[8] * t, p[5] + p[11] * t, p[4] + p[10] * t, mean, out);
}
/* a planet as a sum of a few hundred waves. T in thousands of years. Within .03 degrees of JPL from 3000 BC to 6000 AD */
function waves(id, T, out) { const [at, n] = book.planets[id], { fast, size, start } = book, s = [0, 0, 0]; let k = at; for (let v = 0; v < 3; v++) for (let p = 0, f = AU; p < 6; p++, f *= T) { let sum = 0; for (const end = k + n[v * 6 + p]; k < end; k++) sum += size[k] * Math.cos(start[k] + fast[k] * T); s[v] += sum * f; } return out.set(s[0], s[2], -s[1]); }
function planet(id, t, out) {
  const T = t / 36525; if (book) { const near = clamp((T + 63) / 5, 0, 1) * clamp((65 - T) / 5, 0, 1); if (near > 0) { waves(id, T / 10, one); if (near >= 1) return out.copy(one); fromTable(PLANETS[id], T, two); const r = lerp(two.length(), one.length(), near); return out.copy(two).lerp(one, near).setLength(r); } return fromTable(PLANETS[id], T, out); }
  const near = clamp((T + 2) / .15, 0, 1) * clamp((.5 - T) / .15 + 1, 0, 1); if (near <= 0) return fromTable(PLANETS[id], T, out);
  fromTable(PLANETS_NOW[id], T, one); if (near >= 1) return out.copy(one); fromTable(PLANETS[id], T, two); return out.copy(two).lerp(one, near);
}
/* a small world: its ellipse is known every few years, as the planets keep bending it. Between two dates both ellipses are followed and mixed */
function ellipse(i, t, own, out) { const r = book.rows, k = i * 6, a = r[k], n = own ?? .9856076686 / a ** 1.5; return place(a * AU, r[k + 1], r[k + 2], r[k + 3], r[k + 3] + r[k + 4], r[k + 3] + r[k + 4] + r[k + 5] + n * (t - book.when[i]), out); }
function small(id, t, out, mix = t) { const [at, n, before, after] = book.small[id], w = book.when; if (t <= w[at]) return ellipse(at, t, before, out); if (t >= w[at + n - 1]) return ellipse(at + n - 1, t, after, out); let a = at, b = at + n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (w[m] <= mix) a = m; else b = m; } const x = (mix - w[a]) / (w[b] - w[a]), k = x * x * (3 - 2 * x); ellipse(a, t, null, one); ellipse(b, t, null, two); const r = lerp(one.length(), two.length(), k); return out.copy(one).lerp(two, k).setLength(r); }
/* a moon: an ellipse in a tilted plane that turns around a fixed pole, the way a flattened planet, the Sun and the other moons make it turn, plus the slow swings of moons that pull on each other in step */
const wx = V(), wy = V(), wp = V(), zero = V(0, 0, 1);
function moonOf(q, t, out) {
  const [sz, px, py, u, v, nodeRate, k, h, periRate, L0, n, more, a] = q; wp.set(px, py, sz * Math.sqrt(Math.max(0, 1 - px * px - py * py))); wx.crossVectors(zero, wp).normalize(); wy.crossVectors(wp, wx); const s = clamp(t, -1e5, 1e5), inc = Math.hypot(u, v), O = Math.atan2(v, u) + nodeRate * t, e = Math.hypot(k, h), w = Math.atan2(h, k) + periRate * t; let L = L0 + n * t + more * 1e-9 * s * (2 * t - s); for (let i = 13; i < q.length; i += 3) L += q[i] * Math.sin(q[i + 2] * t) + q[i + 1] * Math.cos(q[i + 2] * t);
  const E = kepler(L - w, e), x = Math.cos(E) - e, y = Math.sqrt(1 - e * e) * Math.sin(E), th = Math.atan2(y, x) + w - O, r = a * (1 - e * Math.cos(E)), c = r * Math.cos(th), d = r * Math.sin(th), up = d * Math.sin(inc), f = d * Math.cos(inc), l = c * Math.cos(O) - f * Math.sin(O), m = c * Math.sin(O) + f * Math.cos(O), X = wx.x * l + wy.x * m + wp.x * up, Y = wx.y * l + wy.y * m + wp.y * up, Z = wx.z * l + wy.z * m + wp.z * up; return out.set(X, Z, -Y);
}
/* How the Earth's axis and the plane of its path turn over 200,000 years either way: Vondrak, Capitaine and Wallace, Astronomy and Astrophysics 534, A22 (2011), as in the IAU library ERFA. T in centuries, angles in arc seconds */
const PATH = [[5851.607687, -.1189, -.00028913, 1.01e-7], [-1600.8863, 1.1689818, -2e-7, -4.37e-7], [[708.15, -5486.751211, -684.66156, 667.66673, -5523.863691], [2309, -17.127623, 2446.28388, -2354.886252, -549.74745], [1620, -617.517403, 399.671049, -428.152441, -310.998056], [492.2, 413.44294, -356.652376, 376.202861, 421.535876], [1183, 78.614193, -186.387003, 184.778874, -36.776172], [622, -180.732815, -316.80007, 335.321713, -145.278396], [882, -87.676083, 198.296701, -185.138669, -34.74445], [547, 46.140315, 101.135679, -120.97283, 22.885731]]];
const AXIS = [[5453.282155, .4252841, -.00037173, -1.52e-7], [-73750.93035, -.7675452, -.00018725, 2.31e-7], [[256.75, -819.940624, 75004.344875, 81491.287984, 1558.515853], [708.15, -8444.676815, 624.033993, 787.163481, 7774.939698], [274.2, 2600.009459, 1251.136893, 1251.296102, -2219.534038], [241.45, 2755.17563, -1102.212834, -1257.950837, -2523.969396], [2309, -167.659835, -2660.66498, -2966.79973, 247.850422], [492.2, 871.855056, 699.291817, 639.744522, -846.485643], [396.1, 44.769698, 153.16722, 131.600209, -1393.124055], [288.9, -512.313065, -950.865637, -445.040117, 368.526116], [231.1, -819.415595, 499.754645, 584.522874, 749.045012], [1610, -538.071099, -145.18821, -89.756563, 444.704518], [620, -189.793622, 558.116553, 524.42963, 235.934465], [157.87, -402.922932, -23.923029, -13.549067, 374.049623], [220.3, 179.516345, -165.405086, -210.157124, -171.33018], [1200, -9.814756, 9.344131, -44.919798, -22.899655]]];
const pair = ([p, q, w], T) => { let x = p[0] + T * (p[1] + T * (p[2] + T * p[3])), y = q[0] + T * (q[1] + T * (q[2] + T * q[3])); for (const [P, a, b, c, d] of w) { const A = 2 * Math.PI * T / P, C = Math.cos(A), S = Math.sin(A); x += a * C + c * S; y += b * C + d * S; } return [x * D / 3600, y * D / 3600]; };
const fromEq = (x, y, z, out) => out.set(x, -y * Math.sin(TILT) + z * Math.cos(TILT), -(y * Math.cos(TILT) + z * Math.sin(TILT)));
/* axis: where the Earth's north points. pole: straight up from the plane of its path. spring: where the two planes cross, the starting point of all longitudes. slid: how far that point has run along the equator since 2000 */
const slides = [new Float64Array(2001), new Float64Array(2001)]; let slid = [0, 0];
function frameAt(T, f = { axis: V(), pole: V(), spring: V(), side: V() }) { T = clamp(T, -2000, 2000); const [x, y] = pair(AXIS, T), [p, q] = pair(PATH, T), w = Math.sqrt(1 - p * p - q * q), c = Math.cos(84381.406 * D / 3600), s = Math.sin(84381.406 * D / 3600); fromEq(x, y, Math.sqrt(1 - x * x - y * y), f.axis); fromEq(p, -q * c - w * s, -q * s + w * c, f.pole); f.spring.crossVectors(f.axis, f.pole).normalize(); f.side.crossVectors(f.pole, f.spring); return f; }
const fa = frameAt(0), fb = frameAt(0), step_ = V(); function slide(T) { T = clamp(T, -2000, 2000); const k = T < 0 ? 0 : 1, sign = k ? 1 : -1, a = Math.abs(T), whole = Math.floor(a), piece = (u, v) => { frameAt(sign * u, fa); frameAt(sign * v, fb); step_.crossVectors(fa.axis.add(fb.axis).normalize(), fa.spring); return Math.atan2(fb.spring.dot(step_), fb.spring.dot(fa.spring)); }; while (slid[k] < whole) { slides[k][slid[k] + 1] = slides[k][slid[k]] + piece(slid[k], slid[k] + 1); slid[k]++; } return slides[k][whole] + (a > whole ? piece(whole, a) : 0); }
const now_ = { T: NaN, f: frameAt(0), slide: 0 }, dated = T => { if (T !== now_.T) { now_.T = T; frameAt(T, now_.f); now_.slide = slide(T); } return now_; };
/* the Earth turns ever more slowly, so clocks and the turning Earth drift apart: by 4 hours in 337 BC. Seconds to take off the even time of the planets to get the time of day. Espenak and Meeus, NASA; since 2005 as measured */
export function clockLag(t) {
  const y = 2000 + t / 365.25, p = (x, ...c) => c.reduceRight((s, k) => s * x + k, 0), long = -20 + 32 * ((y - 1820) / 100) ** 2; if (y < -500 || y > 2150) return long; if (y < 500) return p(y / 100, 10583.6, -1014.41, 33.78311, -5.952053, -.1798452, .022174192, .0090316521); if (y < 1600) return p((y - 1000) / 100, 1574.2, -556.01, 71.23472, .319781, -.8503463, -.005050998, .0083572073); if (y < 1700) return p(y - 1600, 120, -.9808, -.01532, 1 / 7129); if (y < 1800) return p(y - 1700, 8.83, .1603, -.0059285, .00013336, -1 / 1174000);
  if (y < 1860) return p(y - 1800, 13.72, -.332447, .0068612, .0041116, -.00037436, .0000121272, -.0000001699, 8.75e-10); if (y < 1900) return p(y - 1860, 7.62, .5737, -.251754, .01680668, -.0004473624, 1 / 233174); if (y < 1920) return p(y - 1900, -2.79, 1.494119, -.0598939, .0061966, -.000197); if (y < 1941) return p(y - 1920, 21.2, .84493, -.0761, .0020936); if (y < 1961) return p(y - 1950, 29.07, .407, -1 / 233, 1 / 2547); if (y < 1986) return p(y - 1975, 45.45, 1.067, -1 / 260, -1 / 718); if (y < 2005) return p(y - 2000, 63.86, .3345, -.060374, .0017275, .000651814, .00002373599);
  if (y < 2028) return lerp(64.7, 69.2, clamp((y - 2005) / 12, 0, 1)); return lerp(69.2, long, clamp((y - 2028) / 122, 0, 1) ** 2);
}
/* the Moon: the largest terms of the theory in Meeus, Astronomical Algorithms. [D, M, M', F, longitude, distance], latitude separately */
const ML = [[0, 0, 1, 0, 6.288774, -20905.355], [2, 0, -1, 0, 1.274027, -3699.111], [2, 0, 0, 0, .658314, -2955.968], [0, 0, 2, 0, .213618, -569.925], [0, 1, 0, 0, -.185116, 48.888], [0, 0, 0, 2, -.114332, -3.149], [2, 0, -2, 0, .058793, 246.158], [2, -1, -1, 0, .057066, -152.138], [2, 0, 1, 0, .053322, -170.733], [2, -1, 0, 0, .045758, -204.586], [0, 1, -1, 0, -.040923, -129.62], [1, 0, 0, 0, -.03472, 108.743], [0, 1, 1, 0, -.030383, 104.755], [2, 0, 0, -2, .015327, 10.321], [0, 0, 1, 2, -.012528, 0], [0, 0, 1, -2, .01098, 79.661], [4, 0, -1, 0, .010675, -34.782], [0, 0, 3, 0, .010034, -23.21], [4, 0, -2, 0, .008548, -21.636], [2, 1, -1, 0, -.007888, 24.208], [2, 1, 0, 0, -.006766, 30.824], [1, 0, -1, 0, -.005163, -8.379], [1, 1, 0, 0, .004987, -16.675], [2, -1, 1, 0, .004036, -12.831], [2, 0, 2, 0, .003994, -10.445], [4, 0, 0, 0, .003861, -11.65], [2, 0, -3, 0, .003665, 14.403]];
const MB = [[0, 0, 0, 1, 5.128122], [0, 0, 1, 1, .280602], [0, 0, 1, -1, .277693], [2, 0, 0, -1, .173237], [2, 0, -1, 1, .055413], [2, 0, -1, -1, .046271], [2, 0, 0, 1, .032573], [0, 0, 2, 1, .017198], [2, 0, 1, -1, .009266], [0, 0, 2, -1, .008822], [2, -1, 0, -1, .008216], [2, 0, -2, -1, .004324], [2, 0, 1, 1, .0042]];
const angles = T => { const c = clamp(T, -60, 60), q = c * c, k = q * c, f = q * q; return [218.3164477 + 481267.88123421 * T - .0015786 * q + k / 538841 - f / 65194000, 297.8501921 + 445267.1114034 * T - .0018819 * q + k / 545868 - f / 113065000, 357.5291092 + 35999.0502909 * T - .0001536 * q + k / 24490000, 134.9633964 + 477198.8675055 * T + .0087414 * q + k / 69699 - f / 14712000, 93.272095 + 483202.0175233 * T - .0036539 * q - k / 3526000 + f / 863310000, 1 - .002516 * c - .0000074 * q]; };
export function moonAt(t, out) {
  const T = t / 36525, [L, Dd, M, N, F, E] = angles(T); let l = 0, r = 385000.56, b = 0;
  for (const m of ML) { const a = (m[0] * Dd + m[1] * M + m[2] * N + m[3] * F) * D, w = m[1] ? E ** Math.abs(m[1]) : 1; l += w * m[4] * Math.sin(a); r += w * m[5] * Math.cos(a); } for (const m of MB) b += (m[1] ? E : 1) * m[4] * Math.sin((m[0] * Dd + m[1] * M + m[2] * N + m[3] * F) * D);
  const lon = (L + l) * D, lat = b * D, { f } = dated(T); return out.copy(f.spring).multiplyScalar(r * Math.cos(lat) * Math.cos(lon)).addScaledVector(f.side, r * Math.cos(lat) * Math.sin(lon)).addScaledVector(f.pole, r * Math.sin(lat));   /* the theory counts from the spring point of the date */
}
const MOON_PART = 1 / 82.30057, CHARON_PART = 105.88 / 975.5, side = V();
/* the place of one body measured from its parent */
export function relAt(id, t, out) {
  if (id === 'sun') return out.set(0, 0, 0); if (id === 'moon') return moonAt(t, out); if (id === 'earth') { planet('earth', t, out); return out.addScaledVector(moonAt(t, side), -MOON_PART); }
  if (PLANETS[id]) return planet(id, t, out); const d = t - EPOCH; if (book?.moons[id]) return moonOf(book.moons[id], d, out); if (book?.small[id]) { small(id, t, out); return id === 'pluto' && book.moons.charon ? out.addScaledVector(moonOf(book.moons.charon, d, side), -CHARON_PART) : out; }
  const m = MOONS[id] ?? SMALL[id]; return place(m[0] * (MOONS[id] ? 1 : AU), m[1], m[2], m[3], m[4], m[5] + m[6] * d, out);
}
/* the middle of a planet and its moons, which is what goes smoothly around the Sun */
export const middleOf = (id, t, out) => id === 'pluto' && book?.moons.charon ? relAt(id, t, out).addScaledVector(moonOf(book.moons.charon, t - EPOCH, side), CHARON_PART) : relAt(id, t, out);
/* the speed of a body in km a second. For small worlds without the mixing, which is not a movement */
const va = V(); export function speedAt(id, t, h, out) { if (book?.small[id] && id !== 'pluto') { small(id, t + h, out, t); small(id, t - h, va, t); } else { middleOf(id, t + h, out); middleOf(id, t - h, va); } return out.sub(va).divideScalar(2 * h * 86400); }
export const periodOf = id => { const k = PLANETS[id]; if (k) return 360 / (k[9] / 36525); if (id === 'moon') return 27.321661; const m = MOONS[id] ?? SMALL[id]; return m ? 360 / m[6] : 0; };
/* the axes of a body: columns x (zero meridian), y (north), z. Moons without their own numbers keep one face to their parent, as nearly all of them really do */
const up = V(), node = V(), third = V(), north = V(0, 1, 0), turned = V();
/* the longitude of a direction along the Earth's path, counted from the spring point of the date, in degrees. 0 is the March equinox */
export const season = (v, t) => { const { f } = dated(t / 36525); return Math.atan2(v.dot(f.side), v.dot(f.spring)) / D; };
/* how far the Earth leans at a date, in degrees */
export const leanAt = t => { const { f } = dated(t / 36525); return f.axis.angleTo(f.pole) / D; };
/* the angle between the spring point and Greenwich: the turning itself (IAU 2000), plus the way the spring point has slid */
const greenwich = t => { const u = t - clockLag(t) / 86400; return 2 * Math.PI * ((u % 1) + .779057273264 + .00273781191135448 * u) - now_.slide; };
export function axesOf(id, b, t, rel, out, spun) {
  const f = BODIES[id] ?? b;
  if (id === 'moon' && !b.loose) {   /* Cassini's laws: its axis leans 1.54 degrees, always opposite to its orbit. Together with the uneven orbit this gives the slow nodding seen from the Earth */
    const T = t / 36525, F_ = angles(T)[4] * D, O = (angles(T)[0] - angles(T)[4] + 180) * D, F = F_ % (2 * Math.PI), i = 1.5424 * D, { f: e } = dated(T); node.copy(e.spring).multiplyScalar(Math.cos(O)).addScaledVector(e.side, Math.sin(O)); third.crossVectors(e.pole, node); up.copy(e.pole).multiplyScalar(Math.cos(i)).addScaledVector(third, -Math.sin(i)); third.crossVectors(node, up); turned.copy(node).multiplyScalar(Math.cos(F)).addScaledVector(third, -Math.sin(F)); third.crossVectors(turned, up); return out.makeBasis(turned, up, third);
  }
  if (id === 'earth' && !b?.loose) { const { f: e } = dated(t / 36525), w = spun ?? greenwich(t); node.crossVectors(e.axis, e.spring); turned.copy(e.spring).multiplyScalar(Math.cos(w)).addScaledVector(node, Math.sin(w)); third.crossVectors(turned, e.axis); return out.makeBasis(turned, e.axis, third); }
  if (!f.spin) { if (f.pole) fromSky(f.pole[0] * D, f.pole[1] * D, up); else if (rel && b.orbitN) up.copy(b.orbitN); else up.copy(north); node.copy(rel ?? north).negate(); if (node.lengthSq() < 1e-9) node.set(1, 0, 0); node.addScaledVector(up, -node.dot(up)).normalize(); third.crossVectors(node, up); return out.makeBasis(node, up, third); }
  const [ra, dec] = f.pole ?? [270, 66.56]; fromSky(ra * D, dec * D, up); fromSky((ra + 90) * D, 0, node); third.crossVectors(node, up);   /* node = where its equator rises through ours; east of it lies minus third */
  const s = f.spin, w = spun ?? ((s[0] + s[1] * t) % 360) * D; turned.copy(node).multiplyScalar(Math.cos(w)).addScaledVector(third, -Math.sin(w)); third.crossVectors(turned, up); return out.makeBasis(turned, up, third);
}
/* latitude and longitude in degrees to a direction in a body's own axes, and back */
export const dirOf = (lat, lon, out = V()) => out.set(Math.cos(lat * D) * Math.cos(lon * D), Math.sin(lat * D), -Math.cos(lat * D) * Math.sin(lon * D));
export const latLon = d => { const n = d.length(); return [Math.asin(d.y / n) / D, Math.atan2(-d.z, d.x) / D]; };
export const daysNow = () => Date.now() / 86400000 + 2440587.5 - 2451545 + 69.2 / 86400;
/* where a body's turning stands at a moment, in radians: the start for a slowed-down spin */
export const spinAt = (id, f, t) => id === 'earth' ? (dated(t / 36525), greenwich(t)) : (f[0] + f[1] * t) * D;
