/* Gravity between everything. Lengths in km, time in seconds, weights as GM.
   The method is the one the research simulator REBOUND uses (IAS15: Everhart 1985; Rein and Spiegel 2015): each step follows the pull at eight chosen moments, which makes it exact to the fifteenth power of the step. The length of a step follows from how fast the pull itself changes (Pham, Rein and Spiegel 2024). Written anew for this page.
   On top of Newton: the first correction of general relativity (it turns Mercury's path by 43 arc seconds a century), the loss of energy to gravitational waves for things as heavy as stars close together, and the pull of flattened planets. */
import { G, C } from './facts.js';
export const MOST = 72;
const C2 = C * C, C5 = C ** 5, HEAVY = 1e8, LIGHT = 20;
/* the eight moments (Gauss-Radau) and what follows from them: sums that turn eight pulls into speeds and places */
const H = [0, .0562625605369221464656521910318, .180240691736892364987579942780, .352624717113169637373907769648, .547153626330555383001448554766, .734210177215410531523210605558, .885320946839095768090359771030, .977520613561287501891174488626];
const L = H.map((hj, j) => { let p = [1]; H.forEach((h, k) => { if (k === j) return; const q = new Array(p.length + 1).fill(0); p.forEach((c, i) => { q[i + 1] += c / (hj - h); q[i] -= c * h / (hj - h); }); p = q; }); return p; });   /* L[j][i]: the part of s^i in the curve that is 1 at moment j and 0 at the others */
const at0 = (c, s) => { let y = 0; for (let i = 7; i >= 0; i--) y = y * s + c[i]; return y; }, at1 = (c, s) => { let y = 0; for (let i = 7; i >= 0; i--) y = y * s + c[i] / (i + 1); return y * s; }, at2 = (c, s) => { let y = 0; for (let i = 7; i >= 0; i--) y = y * s + c[i] / ((i + 1) * (i + 2)); return y * s * s; };
const flat = (f, S) => { const o = new Float64Array(S.length * 8); S.forEach((s, i) => L.forEach((c, j) => { o[i * 8 + j] = f(c, s); })); return o; }, B1 = flat(at1, H), B2 = flat(at2, H), E1 = flat(at1, [1]), E2 = flat(at2, [1]);
const D0 = flat(at0, [1]), D1 = flat((c, s) => c.reduce((y, k, i) => y + (i ? i * k * s ** (i - 1) : 0), 0), [1]), D2 = flat((c, s) => c.reduce((y, k, i) => y + (i > 1 ? i * (i - 1) * k * s ** (i - 2) : 0), 0), [1]);

export function createGravity(onHit = () => {}, more = {}) {
  const N3 = MOST * 3, arr = () => new Float64Array(N3), x = arr(), v = arr(), m = new Float64Array(MOST), r = new Float64Array(MOST), tag = new Array(MOST).fill(null), x0 = arr(), v0 = arr(), cx = arr(), cv = arr(), X = arr(), W = arr(), F = Array.from({ length: 8 }, arr), P = Array.from({ length: 8 }, arr), size = new Float64Array(MOST), rules = { relativity: true, flat: true, ...more };
  let n = 0, work = 0, dt = 0, old = 0, tight = Infinity, passing = [];
  /* the pull on everybody at places p and speeds u */
  function pull(p, u, a) {
    a.fill(0, 0, n * 3); size.fill(0, 0, n); work++; tight = Infinity;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const mi = m[i], mj = m[j]; if (mi < LIGHT && mj < LIGHT) continue; const I = i * 3, J = j * 3, dx = p[J] - p[I], dy = p[J + 1] - p[I + 1], dz = p[J + 2] - p[I + 2], d2 = dx * dx + dy * dy + dz * dz, M = mi + mj, touch = r[i] + r[j], d = Math.sqrt(d2), D = d < touch * .98 ? touch * .98 : d, k = 1 / (D * D * D), t2 = D * D * D / M; if (t2 < tight) tight = t2;
      let ax = dx * k, ay = dy * k, az = dz * k;   /* the pull of each on the other, still without weights */
      if (M > HEAVY && rules.relativity) { const pot = M / (C2 * D), ux = u[J] - u[I], uy = u[J + 1] - u[I + 1], uz = u[J + 2] - u[I + 2], v2 = ux * ux + uy * uy + uz * uz, rv = (dx * ux + dy * uy + dz * uz) / D, eta = mi * mj / (M * M); let along = -(-2 * (2 + eta) * pot + ((1 + 3 * eta) * v2 - 1.5 * eta * rv * rv) / C2) * k, by = 2 * (2 - eta) * rv / C2 / (D * D); if (pot > 1e-5 && eta > 1e-6) { const q = 1.6 * eta * M / (C5 * D * D * D); along += q * rv * (3 * v2 + 17 / 3 * M / D) / D; by -= q * (v2 + 3 * M / D); } ax -= along * dx + by * ux; ay -= along * dy + by * uy; az -= along * dz + by * uz; }
      a[I] += ax * mj; a[I + 1] += ay * mj; a[I + 2] += az * mj; a[J] -= ax * mi; a[J + 1] -= ay * mi; a[J + 2] -= az * mi; size[i] += mj * k * D; size[j] += mi * k * D;
      if (rules.flat) { bulge(i, j, dx, dy, dz, D, a); bulge(j, i, -dx, -dy, -dz, D, a); }
    }
  }
  /* a spinning planet is wider at its middle, which turns the paths of close moons */
  function bulge(i, j, dx, dy, dz, d, a) { const b = tag[i], J = b?.j2; if (!J || d > J[1] * 60) return; const P_ = J[2], z = dx * P_.x + dy * P_.y + dz * P_.z, k = 1.5 * J[0] * J[1] * J[1] / d ** 5, q = -k * (1 - 5 * z * z / (d * d)), w = -2 * k * z, ax = q * dx + w * P_.x, ay = q * dy + w * P_.y, az = q * dz + w * P_.z, I = i * 3, K = j * 3; a[K] += ax * m[i]; a[K + 1] += ay * m[i]; a[K + 2] += az * m[i]; a[I] -= ax * m[j]; a[I + 1] -= ay * m[j]; a[I + 2] -= az * m[j]; }
  /* one step of length h, from x0 v0 to x v. Goes round until the eight pulls agree with the path they make */
  function step(h) {
    const K = n * 3, q = old ? h / old : 0; if (q > 0 && q < 4) { for (let i = 1; i < 8; i++) for (let c = 0; c < K; c++) P[i][c] = F[i][c]; for (let c = 0; c < K; c++) P[0][c] = F[0][c]; pull(x0, v0, F[0]); for (let i = 1; i < 8; i++) { const f = F[i]; f.fill(0, 0, K); for (let j = 0; j < 8; j++) { const w = at0(L[j], 1 + q * H[i]), g = P[j]; for (let c = 0; c < K; c++) f[c] += w * g[c]; } } } else { pull(x0, v0, F[0]); for (let i = 1; i < 8; i++) F[i].set(F[0]); }
    let last = Infinity; for (let round = 0; round < 14; round++) { let worst = 0; for (let i = 1; i < 8; i++) { places(H[i], h, B1, B2, i * 8); if (i === 7) { X_.set(F[7]); } pull(X, W, F[i]); if (i === 7) for (let b = 0; b < n; b++) { const c = b * 3, e = Math.abs(F[7][c] - X_[c]) + Math.abs(F[7][c + 1] - X_[c + 1]) + Math.abs(F[7][c + 2] - X_[c + 2]); if (size[b] > 0 && e > worst * size[b]) worst = e / size[b]; } } if (worst < 1e-14 || worst < 1e-10 && worst >= last * .5) break; last = worst; }
    for (let c = 0; c < K; c++) { let s = 0, t = 0; for (let j = 0; j < 8; j++) { s += E1[j] * F[j][c]; t += E2[j] * F[j][c]; } const y = (v0[c] * h + t * h * h) - cx[c], X1 = x0[c] + y, z = s * h - cv[c], V1 = v0[c] + z; tx[c] = (X1 - x0[c]) - y; tv[c] = (V1 - v0[c]) - z; x[c] = X1; v[c] = V1; }
  }
  const X_ = arr(), tx = arr(), tv = arr(); function places(s, h, b1, b2, o) { const K = n * 3; for (let c = 0; c < K; c++) { let p = 0, u = 0; for (let j = 0; j < 8; j++) { const f = F[j][c]; u += b1[o + j] * f; p += b2[o + j] * f; } X[c] = x0[c] + s * h * v0[c] + p * h * h; W[c] = v0[c] + u * h; } }
  /* how long the next step may be: from the pull, its change and the change of that */
  function longest(h) { let best = Infinity; const near = .652; for (let b = 0; b < n; b++) { let y2 = 0, y3 = 0, y4 = 0; for (let c = b * 3; c < b * 3 + 3; c++) { let a = 0, j = 0, s = 0; for (let k = 0; k < 8; k++) { const f = F[k][c]; a += D0[k] * f; j += D1[k] * f; s += D2[k] * f; } y2 += a * a; y3 += j * j; y4 += s * s; } const floor = (size[b] * 1e-4) ** 2; if (y2 < floor) y2 = floor; if (!(y2 > 0) || !(y3 + y4 > 0)) continue; const t = Math.sqrt(2 * y2 / (y3 + Math.sqrt(y2 * y4))); if (t < best) best = t; } return Math.abs(h) * best * near; }
  /* do two of them touch on the way? Gives the first moment, as a part of the step */
  const root = new Float64Array(MOST), soft = new Float64Array(MOST);
  function contact(h) {
    for (let i = 0; i < n; i++) { root[i] = Math.cbrt(m[i]); soft[i] = rules.softness ? rules.softness(tag[i], root[i]) : 0; } let first = 2, who = null; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const I = i * 3, J = j * 3, touch = Math.max(r[i] + r[j], m[i] > m[j] * 5 ? soft[j] * root[i] : m[j] > m[i] * 5 ? soft[i] * root[j] : 0); let d0 = 0, u0 = 0, u1 = 0; for (let c = 0; c < 3; c++) { d0 += (x0[J + c] - x0[I + c]) ** 2; u0 += (v0[J + c] - v0[I + c]) ** 2; u1 += (v[J + c] - v[I + c]) ** 2; } if (Math.sqrt(d0) > touch + 1.6 * Math.sqrt(Math.max(u0, u1)) * Math.abs(h)) continue; if (passing.some(p => p[0] === tag[i] && p[1] === tag[j] || p[1] === tag[i] && p[0] === tag[j])) continue;
      const gap = s => { let q = 0; for (let c = 0; c < 3; c++) { let p = x0[J + c] - x0[I + c] + s * h * (v0[J + c] - v0[I + c]); for (let k = 0; k < 8; k++) p += at2(L[k], s) * h * h * (F[k][J + c] - F[k][I + c]); q += p * p; } return Math.sqrt(q) - touch; };
      let was = gap(0), s0 = 0; if (was <= 0) { let away = 0; for (let c = 0; c < 3; c++) away += (x0[J + c] - x0[I + c]) * (v0[J + c] - v0[I + c]) * Math.sign(h); if (away < 0) { if (0 < first) { first = 0; who = [i, j]; } } continue; }
      let g0 = was; const M = 48; for (let k = 1; k <= M; k++) { const s = k / M, g = gap(s); let lo = s0, hi = -1; if (g <= 0) hi = s; else if (k > 1 && was < g0 && was < g) { let a = (k - 2) / M, b = s; for (let e = 0; e < 40; e++) { const p = a + (b - a) * .382, q = a + (b - a) * .618; if (gap(p) < gap(q)) b = q; else a = p; } if (gap(a) <= 0) { hi = a; lo = (k - 2) / M; } } if (hi >= 0) { for (let e = 0; e < 44; e++) { const c = (lo + hi) / 2; if (gap(c) <= 0) hi = c; else lo = c; } if (hi < first) { first = hi; who = [i, j]; } break; } g0 = was; was = g; s0 = s; } }
    return who && first <= 1 ? [first, ...who] : null;
  }
  function meet(i, j) {
    if (m[i] < m[j] || m[i] === m[j] && r[i] < r[j]) [i, j] = [j, i]; const b = i * 3, s = j * 3, rel = [0, 1, 2].map(k => v[s + k] - v[b + k]), away = [0, 1, 2].map(k => x[s + k] - x[b + k]), M = m[i] + m[j], fast = Math.hypot(...rel), far = Math.hypot(...away) || 1, into = (rel[0] * away[0] + rel[1] * away[1] + rel[2] * away[2]) / far, share = M > 0 ? m[j] / M : 0;
    const o = onHit({ big: tag[i], small: tag[j], mBig: m[i], mSmall: m[j], speed: fast, away, rel, far, skew: fast ? Math.sqrt(Math.max(0, 1 - (into / fast) ** 2)) : 0 }) ?? {}, mid = [0, 1, 2].map(k => v[b + k] + rel[k] * share); old = 0; dt = 0;
    if (o.pass) { /* they graze and both carry on, slower */ for (let k = 0; k < 3; k++) { const u = (rel[k] - into * away[k] / far) * o.pass + away[k] / far * Math.abs(into) * .1; v[b + k] = mid[k] - u * share; v[s + k] = mid[k] + u * (1 - share); } passing.push([tag[i], tag[j]]); if (o.mBig) m[i] = o.mBig; if (o.mSmall) m[j] = o.mSmall; if (o.rBig) r[i] = o.rBig; if (o.rSmall) r[j] = o.rSmall; return; }
    for (let k = 0; k < 3; k++) { x[b + k] += away[k] * share; v[b + k] = mid[k]; cx[b + k] = cv[b + k] = 0; } m[i] = o.m ?? M; if (o.r) r[i] = o.r; if (o.gone) { const t = tag[i]; drop(j); drop(tag.indexOf(t)); } else drop(j);
  }
  function drop(i) { n--; old = 0; dt = 0; passing = passing.filter(p => !p.includes(tag[i])); if (i !== n) { for (const a of [x, v, cx, cv]) a.copyWithin(i * 3, n * 3, n * 3 + 3); m[i] = m[n]; r[i] = r[n]; tag[i] = tag[n]; } tag[n] = null; }
  return {
    x, v, m, r, tag, rules, get n() { return n; }, get work() { return work; }, get dt() { return dt; }, clear() { n = 0; old = dt = 0; passing = []; cx.fill(0); cv.fill(0); tag.fill(null); }, changed() { old = dt = 0; },
    add(t, X, Vel, gm, R) { if (n >= MOST) return -1; x.set([X.x, X.y, X.z], n * 3); v.set([Vel.x, Vel.y, Vel.z], n * 3); cx.fill(0, n * 3, n * 3 + 3); cv.fill(0, n * 3, n * 3 + 3); m[n] = gm; r[n] = R; tag[n] = t; old = dt = 0; return n++; }, remove(t) { const i = tag.indexOf(t); if (i >= 0) drop(i); }, find: t => { for (let i = 0; i < n; i++) if (tag[i] === t) return i; return -1; },
    /* moves everything on by `seconds`, but does no more than `most` steps. Returns the time it really managed */
    advance(seconds, most = 600) {
      if (n < 1 || !seconds) return seconds; const back = seconds < 0 ? -1 : 1; let left = Math.abs(seconds), done = 0, k = 0; while (left > 1e-9 && k++ < most && n) {
        x0.set(x); v0.set(v); if (!dt) { pull(x0, v0, F[0]); dt = Number.isFinite(tight) ? Math.sqrt(tight) * .3 : left; old = 0; } if (old * back < 0) old = 0; let h = Math.min(left, dt), next = dt; for (let tries = 0; ; tries++) { step(h * back); next = longest(h); if (next < h * .55 && tries < 12) { h = Math.max(next, h * .1); old = 0; continue; } break; }
        const hit = contact(h * back); if (hit) { h *= hit[0]; old = 0; if (h > 0) { step(h * back); cx.set(tx); cv.set(tv); } else { x.set(x0); v.set(v0); } left -= h; done += h; meet(hit[1], hit[2]); continue; }
        cx.set(tx); cv.set(tv); old = h * back; dt = h < dt * .999 && next > dt ? dt : Math.min(next, h * 6 + (h < dt ? dt : 0)); left -= h; done += h; if (passing.length) passing = passing.filter(([a, b]) => { const i = tag.indexOf(a) * 3, j = tag.indexOf(b) * 3; return i >= 0 && j >= 0 && Math.hypot(x[i] - x[j], x[i + 1] - x[j + 1], x[i + 2] - x[j + 2]) < (r[i / 3] + r[j / 3]) * 1.02; });
      } return done * back;
    },
    energy() { let e = 0; for (let i = 0; i < n; i++) { e += .5 * m[i] * (v[i * 3] ** 2 + v[i * 3 + 1] ** 2 + v[i * 3 + 2] ** 2); for (let j = i + 1; j < n; j++) e -= m[i] * m[j] / Math.hypot(x[i * 3] - x[j * 3], x[i * 3 + 1] - x[j * 3 + 1], x[i * 3 + 2] - x[j * 3 + 2]); } return e / G; },
    momentum() { const p = [0, 0, 0]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[k] += m[i] / G * v[i * 3 + k]; return p; },
  };
}
