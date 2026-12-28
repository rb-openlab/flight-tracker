/* Shared maths for the games. The Earth is a sphere of radius R metres, centred on 0,0,0. No imports, so the worker can use it too. */
export const R = 6371000, rad = Math.PI / 180;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const TILE_LON = (x, z) => x / 2 ** z * 360 - 180, TILE_LAT = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) / rad;
export const tileX = (lon, z) => (lon + 180) / 360 * 2 ** z, tileY = (lat, z) => (1 - Math.asinh(Math.tan(clamp(lat, -85, 85) * rad)) / Math.PI) / 2 * 2 ** z;
export const ball = (lat, lon) => { const c = Math.cos(lat * rad); return [c * Math.cos(lon * rad), Math.sin(lat * rad), -c * Math.sin(lon * rad)]; };
export const metres = (lat, z = 14) => 2 * Math.PI * R / 2 ** z * Math.cos(lat * rad);            // width of one map tile

/* height tiles are 256 by 256 metres-above-sea values; u and v run from 0 to 1 */
export function sample(data, u, v) {
  const x = clamp(u * 256 - .5, 0, 255), y = clamp(v * 256 - .5, 0, 255), i = Math.min(254, x | 0), j = Math.min(254, y | 0), a = x - i, b = y - j, k = j * 256 + i;
  return (data[k] * (1 - a) + data[k + 1] * a) * (1 - b) + (data[k + 256] * (1 - a) + data[k + 257] * a) * b;
}
/* Airports: ground is levelled along the runways and eases back to the real terrain. A field is { lat, lon, elev, strips: [[lat, lon, lat, lon, width]] } */
const NEAR = 260, FAR = 1700;
export function level(fields, lat, lon, h) {
  for (const f of fields) {
    if (f.grid) {                                              // a survey: true heights every few metres around the player, easing into the wider terrain at its rim
      const x = (lon - f.lon) * 111195 * Math.cos(f.lat * rad) / f.cell + (f.n - 1) / 2, y = (lat - f.lat) * 111195 / f.cell + (f.n - 1) / 2, rim = Math.min(x, y, f.n - 1 - x, f.n - 1 - y); if (rim <= 0) continue;
      const i = Math.min(f.n - 2, x | 0), j = Math.min(f.n - 2, y | 0), a = x - i, b = y - j, k = j * f.n + i, g = f.grid; h += ((g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + f.n] * (1 - a) + g[k + f.n + 1] * a) * b - h) * smooth(0, 9, rim); continue;
    }
    const kx = 111195 * Math.cos(f.lat * rad), px = (lon - f.lon) * kx, py = (lat - f.lat) * 111195; if (Math.abs(px) > 9000 || Math.abs(py) > 9000) continue;
    let d = 1e9;
    for (const [la, lo, lb, lob] of f.strips) {
      const ax = (lo - f.lon) * kx, ay = (la - f.lat) * 111195, bx = (lob - f.lon) * kx - ax, by = (lb - f.lat) * 111195 - ay, t = clamp(((px - ax) * bx + (py - ay) * by) / (bx * bx + by * by || 1));
      d = Math.min(d, Math.hypot(px - ax - bx * t, py - ay - by * t));
    }
    if (d < FAR) h += (f.elev - h) * (1 - smooth(NEAR, FAR, d));
  }
  return h;
}
/* The ground people stand on: the finest terrain triangles (32 by 32 cells in each zoom 16 tile), read from one zoom 13 height tile */
export const CELLS = 32, FINE = 16, PAD = 16;
export function facet(data, hx, hy, fields, X, Y) {            // X, Y: position in zoom 14 tiles
  const g = 4 * CELLS, x = X * g, y = Y * g, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
  const at = (p, q) => level(fields, TILE_LAT(q / g, 14), TILE_LON(p / g, 14), Math.max(0, sample(data, p / g / 2 - hx, q / g / 2 - hy)));
  if (a + b < 1) { const h = at(i, j); return h + a * (at(i + 1, j) - h) + b * (at(i, j + 1) - h); }
  const h = at(i + 1, j + 1); return h + (1 - a) * (at(i, j + 1) - h) + (1 - b) * (at(i + 1, j) - h);
}
export const PLAIN = 0, ROAD = 1, PATH = 2, GRASS = 3, SAND = 4, WATER = 5, WOOD = 6;
export const seeded = n => { let s = n >>> 0 || 1; return () => { s = Math.imul(s ^ s >>> 15, 2246822519) + 1640531527 >>> 0; let t = Math.imul(s ^ s >>> 13, 3266489917); return ((t ^ t >>> 16) >>> 0) / 4294967296; }; };

/* The satellite heights hold false needles and pits, up to 2 km tall, mostly over water. h: 256 x 256 heights, put right in place. A dot is false when hardly any other dot
   around it has its height and the land there is flat for so big a step. Real peaks stand on steep land and real cliffs have many dots at the top, so both stay */
export function despike(h, z = 12) {
  const step = Math.max(60, 120000 / 2 ** z), W = 256, r = 3, was = Float32Array.from(h), near = new Float32Array(49); let count = 0;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const v = was[y * W + x], l = was[y * W + Math.max(0, x - 1)], e = was[y * W + Math.min(W - 1, x + 1)], u = was[Math.max(0, y - 1) * W + x], d = was[Math.min(W - 1, y + 1) * W + x];
    if (Math.max(Math.abs(v - l), Math.abs(v - e), Math.abs(v - u), Math.abs(v - d)) < step) continue;
    let n = 0; for (let b = Math.max(0, y - r); b <= Math.min(W - 1, y + r); b++) for (let a = Math.max(0, x - r); a <= Math.min(W - 1, x + r); a++) near[n++] = was[b * W + a];
    const s = near.subarray(0, n).sort(), mid = s[n >> 1], off = Math.abs(v - mid); if (off < step || off < 60 + 3 * (s[Math.floor(n * .75)] - s[Math.floor(n * .25)])) continue;
    let same = 0; for (let i = 0; i < n; i++) if (Math.abs(s[i] - v) < off * .4) same++; if (same > n * .2) continue; h[y * W + x] = mid; count++;
  } return count;
}
