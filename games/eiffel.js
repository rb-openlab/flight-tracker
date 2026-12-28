/* The Eiffel Tower. Maps only know it as seven solid boxes, so it is built here as what it is: four curved legs of iron lattice, three platforms, arches and a mast.
   Everything is a flat four-cornered sheet in metres: along the tower's own two sides, and up. */
const OUT = [[0, 62.4], [20, 51], [57.6, 34.2], [85, 25.6], [115.7, 19], [150, 13], [196, 8.7], [240, 6.5], [276, 5.2]], LEG = [[0, 25], [57.6, 15.6], [115.7, 10.4], [150, 9], [196, 8.7]];
const along = (T, h) => { let k = 1; while (k < T.length - 1 && T[k][0] < h) k++; const [a, p] = T[k - 1], [b, q] = T[k]; return p + (q - p) * Math.min(1, Math.max(0, (h - a) / (b - a))); };
export const isEiffel = (lat, lon) => Math.abs(lat - 48.85826) < .0012 && Math.abs(lon - 2.2945) < .0018;
/* sheet(corners, shade) takes one side of a beam or a box */
export function eiffel(sheet) {
  const beam = (a, b, w, shade = 1) => {
    const d = b.map((v, k) => v - a[k]), l = Math.hypot(...d); if (l < .1) return; const u = d.map(v => v / l), up = Math.abs(u[2]) > .9 ? [1, 0, 0] : [0, 0, 1]; let s = [u[1] * up[2] - u[2] * up[1], u[2] * up[0] - u[0] * up[2], u[0] * up[1] - u[1] * up[0]]; const m = Math.hypot(...s); s = s.map(v => v / m * w / 2);
    const t = [u[1] * s[2] - u[2] * s[1], u[2] * s[0] - u[0] * s[2], u[0] * s[1] - u[1] * s[0]], at = (p, i, j) => p.map((v, k) => v + s[k] * i + t[k] * j), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let k = 0; k < 4; k++) { const [i, j] = C[k], [m2, n] = C[(k + 1) % 4]; sheet([at(a, i, j), at(a, m2, n), at(b, m2, n), at(b, i, j)], shade, a.map((v, q) => (v + b[q]) / 2)); }
  };
  const box = (x0, x1, y0, y1, h0, h1, shade = 1) => { const mid = [(x0 + x1) / 2, (y0 + y1) / 2, (h0 + h1) / 2], P = (x, y, h) => [x, y, h]; for (const f of [[P(x0, y0, h0), P(x1, y0, h0), P(x1, y0, h1), P(x0, y0, h1)], [P(x0, y1, h0), P(x1, y1, h0), P(x1, y1, h1), P(x0, y1, h1)], [P(x0, y0, h0), P(x0, y1, h0), P(x0, y1, h1), P(x0, y0, h1)], [P(x1, y0, h0), P(x1, y1, h0), P(x1, y1, h1), P(x1, y0, h1)], [P(x0, y0, h1), P(x1, y0, h1), P(x1, y1, h1), P(x0, y1, h1)], [P(x0, y0, h0), P(x1, y0, h0), P(x1, y1, h0), P(x0, y1, h0)]]) sheet(f, shade, mid); };
  /* a deck with a hole in its middle */
  const deck = (r, hole, h0, h1, shade) => { box(-r, r, -r, -hole, h0, h1, shade); box(-r, r, hole, r, h0, h1, shade); box(-r, -hole, -hole, hole, h0, h1, shade); box(hole, r, -hole, hole, h0, h1, shade); };
  const lerp = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
  /* one bay of a square lattice column: chords at the corners, crosses and a rail on every side */
  const bay = (lo, hi, thick, twice) => { for (let k = 0; k < 4; k++) { const a = lo[k], b = lo[(k + 1) % 4], c = hi[(k + 1) % 4], d = hi[k]; beam(a, d, thick); beam(d, c, thick * .62); const n = twice ? 2 : 1; for (let q = 0; q < n; q++) { const a1 = lerp(a, b, q / n), b1 = lerp(a, b, (q + 1) / n), c1 = lerp(d, c, (q + 1) / n), d1 = lerp(d, c, q / n); beam(a1, c1, thick * .5, .94); beam(b1, d1, thick * .5, .94); } if (twice) beam(lerp(a, b, .5), lerp(d, c, .5), thick * .5); } };
  const square = (sx, sy, h) => { const o = along(OUT, h), i = Math.max(0, o - along(LEG, h)); return [[sx * i, sy * i, h], [sx * o, sy * i, h], [sx * o, sy * o, h], [sx * i, sy * o, h]]; };
  const heights = (a, b, n, ease = 1) => Array.from({ length: n + 1 }, (_, k) => a + (b - a) * (1 - (1 - k / n) ** ease));
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    for (const [H, thick, twice] of [[heights(3.5, 57.6, 7), 1.15, true], [heights(61, 115.7, 7, 1.2), .85, true], [heights(119, 196, 11, 1.25), .62, false]]) for (let k = 1; k < H.length; k++) bay(square(sx, sy, H[k - 1]), square(sx, sy, H[k]), thick, twice);
    const [a, , c] = square(sx, sy, 0); box(Math.min(a[0], c[0]) - 1.5, Math.max(a[0], c[0]) + 1.5, Math.min(a[1], c[1]) - 1.5, Math.max(a[1], c[1]) + 1.5, -6, 3.6, 1.35);     /* the stone feet */
  }
  { const H = heights(196, 276, 13, 1.1), ring = h => { const o = along(OUT, h); return [[-o, -o, h], [o, -o, h], [o, o, h], [-o, o, h]]; }; for (let k = 1; k < H.length; k++) bay(ring(H[k - 1]), ring(H[k]), .55, true); }
  /* the arches between the legs, on all four sides */
  for (let side = 0; side < 4; side++) { const turn = (x, h, deep) => { const y = -(along(OUT, h) - deep), c = [[x, y], [-y, x], [-x, -y], [y, -x]][side]; return [c[0], c[1], h]; }, N = 22; for (const deep of [.4, 4]) { let p, q; for (let k = 0; k <= N; k++) { const t = Math.PI * k / N, a = turn(Math.cos(t) * 37, 9 + Math.sin(t) * 39.5, deep), b = turn(Math.cos(t) * 40.6, 9 + Math.sin(t) * 43.4, deep); if (p) { beam(p, a, .7); beam(q, b, .7); beam(p, b, .34); } beam(a, b, .34); p = a; q = b; } }
    /* the girder under the first floor, and under the second */
    for (const [h0, h1, n] of [[52.8, 57.4, 12], [111.6, 115.5, 8]]) { const w = along(OUT, h1); for (let k = 0; k < n; k++) { const x0 = -w + 2 * w * k / n, x1 = -w + 2 * w * (k + 1) / n; beam(turn(x0, h0, .2), turn(x1, h1, .2), .32); beam(turn(x1, h0, .2), turn(x0, h1, .2), .32); beam(turn(x0, h0, .2), turn(x1, h0, .2), .5); } }
    /* railings */
    for (const [r, h, n] of [[35.6, 61.6, 26], [20.7, 119.6, 16], [8.6, 279.8, 8]]) { const c = (x, y, z) => { const e = [[x, -y], [y, x], [-x, y], [-y, -x]][side]; return [e[0], e[1], z]; }; beam(c(-r, r, h + 1.2), c(r, r, h + 1.2), .16); for (let k = 0; k < n; k++) beam(c(-r + 2 * r * k / n, r, h), c(-r + 2 * r * k / n, r, h + 1.2), .12); } }
  deck(35.8, 14, 57.5, 58.6, .8); deck(35.4, 14, 58.6, 61.4, 1.08); deck(20.9, 5, 115.6, 116.6, .8); deck(20.5, 5, 116.6, 119.4, 1.08);
  for (const s of [-1, 1]) { box(s * 24 - 6, s * 24 + 6, -11, 11, 61.4, 66.4, .72); box(-11, 11, s * 24 - 6, s * 24 + 6, 61.4, 66.4, .72); box(s * 13 - 3, s * 13 + 3, -6, 6, 119.4, 123, .72); }
  box(-8.8, 8.8, -8.8, 8.8, 275.8, 279.6, 1.05); box(-6.2, 6.2, -6.2, 6.2, 279.6, 284, .78); box(-4.6, 4.6, -4.6, 4.6, 284, 288.5, 1); box(-2.8, 2.8, -2.8, 2.8, 288.5, 293, .9);
  { const ring = (o, h) => [[-o, -o, h], [o, -o, h], [o, o, h], [-o, o, h]]; let o = 2, h = 293; for (let k = 0; k < 6; k++) { bay(ring(o, h), ring(o * .86, h + 3.6), .3, false); o *= .86; h += 3.6; } beam([0, 0, h - 1], [0, 0, 330], .7); }
}
/* what stops a walker: the four feet, as [x0, x1, y0, y1, bottom, top] */
export const FEET = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => [Math.min(x * 37.4, x * 62.4) - 1.5, Math.max(x * 37.4, x * 62.4) + 1.5, Math.min(y * 37.4, y * 62.4) - 1.5, Math.max(y * 37.4, y * 62.4) + 1.5, -8, 3.6]);
