/* Real Newtonian gravity between everything heavy. Yoshida's fourth order steps: they do not slowly gain or lose energy the way simple ones do. Lengths in km, time in seconds, weights as GM. */
import { G } from './facts.js';
const W1 = 1 / (2 - Math.cbrt(2)), W0 = -Math.cbrt(2) * W1, CS = [W1 / 2, (W0 + W1) / 2, (W0 + W1) / 2, W1 / 2], DS = [W1, W0, W1];
export const MOST = 72;
export function createGravity(onHit = () => {}) {
  const x = new Float64Array(MOST * 3), v = new Float64Array(MOST * 3), a = new Float64Array(MOST * 3), m = new Float64Array(MOST), r = new Float64Array(MOST), tag = new Array(MOST).fill(null); let n = 0, tight = Infinity, work = 0, hitA = -1, hitB = -1;
  function pull() {
    a.fill(0, 0, n * 3); tight = Infinity; hitA = -1; work += n * n;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const i3 = i * 3, j3 = j * 3, dx = x[j3] - x[i3], dy = x[j3 + 1] - x[i3 + 1], dz = x[j3 + 2] - x[i3 + 2], d2 = dx * dx + dy * dy + dz * dz, mm = m[i] + m[j]; if (mm === 0) continue; const d = Math.sqrt(d2), touch = r[i] + r[j]; if (d < touch) { hitA = i; hitB = j; }
      const k = 1 / (d2 * d), t2 = Math.max(d2, touch * touch) * Math.max(d, touch) / mm; if (t2 < tight) tight = t2; const p = m[j] * k, q = m[i] * k; a[i3] += dx * p; a[i3 + 1] += dy * p; a[i3 + 2] += dz * p; a[j3] -= dx * q; a[j3 + 1] -= dy * q; a[j3 + 2] -= dz * q;
    }
  }
  /* the longest step that still follows the tightest pair well: 1/36 of a lap, rounded to a power of two so that it seldom changes */
  const step = () => 2 ** Math.floor(Math.log2(Math.sqrt(tight) * 2 * Math.PI / 36));
  function go(dt) { for (let s = 0; s < 4; s++) { const c = CS[s] * dt; for (let i = 0; i < n * 3; i++) x[i] += v[i] * c; if (s < 3) { pull(); const d = DS[s] * dt; for (let i = 0; i < n * 3; i++) v[i] += a[i] * d; } } }
  function meet() { pull(); let guard = 0; while (hitA >= 0 && guard++ < 8) { const i = hitA, j = hitB; merge(m[i] >= m[j] ? i : j, m[i] >= m[j] ? j : i); pull(); } }
  function merge(big, small) {
    const b = big * 3, s = small * 3, M = m[big] + m[small], rel = [0, 1, 2].map(k => v[s + k] - v[b + k]), away = [0, 1, 2].map(k => x[s + k] - x[b + k]), info = { big: tag[big], small: tag[small], mBig: m[big], mSmall: m[small], speed: Math.hypot(...rel), away, rel };
    for (let k = 0; k < 3; k++) { x[b + k] = (x[b + k] * m[big] + x[s + k] * m[small]) / M; v[b + k] = (v[b + k] * m[big] + v[s + k] * m[small]) / M; } m[big] = M; const R = onHit(info); if (R) r[big] = R; drop(small);
  }
  function drop(i) { n--; if (i !== n) { x.copyWithin(i * 3, n * 3, n * 3 + 3); v.copyWithin(i * 3, n * 3, n * 3 + 3); m[i] = m[n]; r[i] = r[n]; tag[i] = tag[n]; } tag[n] = null; }
  return {
    x, v, m, r, tag, get n() { return n; }, get work() { return work; }, clear() { n = 0; tag.fill(null); },
    add(t, X, Vel, gm, R) { if (n >= MOST) return -1; x.set([X.x, X.y, X.z], n * 3); v.set([Vel.x, Vel.y, Vel.z], n * 3); m[n] = gm; r[n] = R; tag[n] = t; return n++; }, remove(t) { const i = tag.indexOf(t); if (i >= 0) drop(i); }, find: t => tag.indexOf(t, 0),
    /* moves everything on by `seconds`, but does no more than `most` steps. Returns the time it really managed */
    advance(seconds, most = 600) { if (n < 1 || !seconds) return seconds; const back = seconds < 0 ? -1 : 1; let left = Math.abs(seconds), done = 0, k = 0; meet(); while (left > 1e-9 && k++ < most) { const dt = Math.min(left, step()); go(dt * back); left -= dt; done += dt; meet(); } return done * back; },
    energy() { let e = 0; for (let i = 0; i < n; i++) { e += .5 * m[i] * (v[i * 3] ** 2 + v[i * 3 + 1] ** 2 + v[i * 3 + 2] ** 2); for (let j = i + 1; j < n; j++) e -= m[i] * m[j] / Math.hypot(x[i * 3] - x[j * 3], x[i * 3 + 1] - x[j * 3 + 1], x[i * 3 + 2] - x[j * 3 + 2]); } return e / G; },
    momentum() { const p = [0, 0, 0]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[k] += m[i] / G * v[i * 3 + k]; return p; },
  };
}
