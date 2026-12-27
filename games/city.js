/* Worker: turns OpenStreetMap vector tiles into buildings, road markings, street lamps, places and a painted map of what the ground is made of. */
import { R, rad, TILE_LAT, TILE_LON, ball, metres, facet, CELLS, seeded, PLAIN, ROAD, PATH, GRASS, SAND, WATER, WOOD } from './geo.js';
import { ShapeUtils, Vector2, Color } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { VectorTile } from 'https://cdn.jsdelivr.net/npm/@mapbox/vector-tile@2.0.3/+esm';
import Pbf from 'https://cdn.jsdelivr.net/npm/pbf@4.0.1/+esm';

const E = 4096, ROADS = { motorway: 22, trunk: 17, primary: 13, secondary: 10.5, tertiary: 8.5, minor: 6.5, service: 4, track: 3, raceway: 12, busway: 7 };
const WALKS = { primary: 3.4, secondary: 3, tertiary: 2.6, minor: 2.2 }, PALE = new Color(.76, .74, .71);
const COLOUR = { [PLAIN]: '#000', [ROAD]: '#f00', [PATH]: '#0f0', [GRASS]: '#00f', [SAND]: '#ff0', [WATER]: '#fff' };
const LAND = { grass: GRASS, wood: GRASS, farmland: GRASS, wetland: GRASS, sand: SAND, ice: PLAIN, rock: PLAIN }, USE = { cemetery: GRASS, pitch: GRASS, playground: SAND, zoo: GRASS, garden: GRASS };
const tiles = new Map();
const round = r => { const q = r.map(a => new Vector2(a.x, a.y)); if (q.length > 1 && q[0].equals(q.at(-1))) q.pop(); return q; };
const flat = r => { const a = new Float32Array(r.length * 2); r.forEach((p, i) => { a[i * 2] = p.x; a[i * 2 + 1] = p.y; }); return a; };

function build({ x, y, data, fields, bytes }) {
  const tile = new VectorTile(new Pbf(bytes)), hx = x >> 1, hy = y >> 1, L = tile.layers, unit = metres(TILE_LAT(y + .5, 14)) / E;
  const nw = ball(TILE_LAT(y, 14), TILE_LON(x, 14)), ne = ball(TILE_LAT(y, 14), TILE_LON(x + 1, 14)), mid = ball(TILE_LAT(y + .5, 14), TILE_LON(x + .5, 14)), centre = mid.map(v => v * R);
  const high = (px, py) => facet(data, hx, hy, fields, x + Math.min(1, Math.max(0, px / E)), y + Math.min(1, Math.max(0, py / E)));
  const spot = (px, py, m) => { const b = ball(TILE_LAT(y + py / E, 14), TILE_LON(x + px / E, 14)), k = R + m; return [b[0] * k - centre[0], b[1] * k - centre[1], b[2] * k - centre[2]]; };
  const each = (name, fn) => { const l = L[name]; for (let i = 0; l && i < l.length; i++) fn(l.feature(i), i); };

  const tops = fields.find(f => f.tops)?.tops;
  /* buildings, in 16 blocks so that only those in view are drawn */
  const blocks = Array.from({ length: 16 }, () => ({ pos: [], lay: [], tint: [], wall: [], index: [] })), solid = [];
  each('building', (f, i) => {
    if (f.type !== 3 || f.properties.hide_3d) return;
    const told = Math.max(3, f.properties.render_height ?? 6), low = f.properties.render_min_height ?? 0, seed = (Math.imul(i + 1 + x * 7919 + y * 104729, 2654435761) >>> 0) / 4294967296;
    const c = new Color(), named = f.properties.colour?.toLowerCase();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(named) || named in Color.NAMES) c.set(named).convertLinearToSRGB().lerp(PALE, .45); else c.setHSL(.07 + seed * .05, .05 + seed * .14, .62 + seed * .22).convertLinearToSRGB();
    const shapes = []; for (const r of f.loadGeometry().map(round).filter(r => r.length > 2)) { const s = Math.sign(ShapeUtils.area(r)); if (!shapes.length || s === shapes[0].sign) shapes.push({ sign: s, rings: [r] }); else shapes.at(-1).rings.push(r); }
    for (const { rings, sign } of shapes) {
      let cx = 0, cy = 0; for (const p of rings[0]) { cx += p.x / rings[0].length; cy += p.y / rings[0].length; } if (cx < 0 || cy < 0 || cx >= E || cy >= E) continue;     // drawn by the neighbouring tile
      const top = (low <= 0 && tops?.[`${x}/${y}/${rings[0][0].x}/${rings[0][0].y}`]) || told, B = blocks[(cy >> 10) * 4 + (cx >> 10)], g = high(cx, cy), start = B.pos.length / 3;
      const put = (p, m, n, t, w) => { B.pos.push(...spot(p.x, p.y, m)); B.lay.push(...n); B.tint.push(c.r * t, c.g * t, c.b * t); B.wall.push(...w); };
      for (const r of rings) for (const q of r) put(q, g + top, mid, .82, [-1, 0, seed, top]);
      for (const t of ShapeUtils.triangulateShape(rings[0], rings.slice(1))) B.index.push(start + t[0], start + t[1], start + t[2]);
      for (const r of rings) { let run = 0; for (let k = 0; k < r.length; k++) {
        const a = r[k], b = r[(k + 1) % r.length], len = a.distanceTo(b) * unit, v = B.pos.length / 3; if (len < .2) continue;
        const o = spot(a.x, a.y, g), p = spot(b.x, b.y, g), d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], n = [d[1] * mid[2] - d[2] * mid[1], d[2] * mid[0] - d[0] * mid[2], d[0] * mid[1] - d[1] * mid[0]], s = -sign / Math.hypot(...n), out = n.map(q => q * s), foot = low > 0 ? low : -8;
        put(a, g + foot, out, 1, [run, foot, seed, top]); put(b, g + foot, out, 1, [run + len, foot, seed, top]); put(b, g + top, out, 1, [run + len, top, seed, top]); put(a, g + top, out, 1, [run, top, seed, top]);
        B.index.push(v, v + 1, v + 2, v, v + 2, v + 3); run += len;
      } }
      if (low < 2.4) { const ring = flat(rings[0]); let l = 1e9, t = 1e9, rr = -1e9, bb = -1e9; for (let k = 0; k < ring.length; k += 2) { l = Math.min(l, ring[k]); rr = Math.max(rr, ring[k]); t = Math.min(t, ring[k + 1]); bb = Math.max(bb, ring[k + 1]); } solid.push({ ring, box: [l, t, rr, bb], base: low > 0 ? g + low : g - 8, top: g + top }); }
    }
  });

  /* what the ground is made of, in the order it is painted */
  const paint = [], area = (f, kind, wood) => { paint.push({ kind, wood, rings: f.loadGeometry().map(flat) }); }, lines = [], roads = [], streets = [];
  each('park', f => { if (f.type === 3 && f.properties.class !== 'historic' && f.properties.class !== 'marine') area(f, GRASS); });
  each('landcover', f => { const k = LAND[f.properties.class]; if (k !== undefined && f.type === 3) area(f, k, f.properties.class === 'wood'); });
  each('landuse', f => { const k = USE[f.properties.class]; if (k !== undefined && f.type === 3) area(f, k); });
  each('water', f => { if (f.type === 3 && f.properties.brunnel !== 'tunnel') area(f, WATER); });
  let sea = null; { let g = null; each('water', f => { if (f.type !== 3 || f.properties.class !== 'ocean') return; g ??= new OffscreenCanvas(128, 128).getContext('2d', { willReadFrequently: true }); g.beginPath(); for (const r of f.loadGeometry().map(flat)) { for (let i = 0; i < r.length; i += 2) i ? g.lineTo(r[i] / E * 128, r[i + 1] / E * 128) : g.moveTo(r[i] / E * 128, r[i + 1] / E * 128); g.closePath(); } g.fill('evenodd'); }); if (g) { const px = g.getImageData(0, 0, 128, 128).data; sea = new Uint8Array(16384).map((_, i) => px[i * 4 + 3] > 127 ? 1 : 0); } }      // where the open sea is, so that it can be made flat
  each('aeroway', f => { const c = f.properties.class; if (f.type === 3 && (c === 'apron' || c === 'helipad' || c === 'taxiway')) area(f, PATH); });
  each('transportation', f => {
    const p = f.properties, c = p.class; if (p.brunnel === 'tunnel' || c === 'ferry' || c === 'transit' || p.indoor) return;
    if (f.type === 3) { if (c === 'path' || c === 'pier' || c === 'bridge') lines.push({ order: 1, kind: PATH, rings: f.loadGeometry().map(flat) }); return; }
    if (f.type !== 2) return; const wide = ROADS[c.replace('_construction', '')], link = p.ramp ? .6 : 1;
    for (const l of f.loadGeometry()) {
      const line = flat(l);
      if (wide) { const w = wide * link * (p.oneway && c !== 'minor' && c !== 'service' ? .75 : 1); if (WALKS[c]) lines.push({ order: 0, kind: PATH, line, width: w + 2 * WALKS[c] }); lines.push({ order: 2, kind: ROAD, line, width: w }); roads.push({ line, width: w, kind: c, oneway: p.oneway || 0, pave: WALKS[c] ?? 0 }); }
      else if (c === 'path' || c === 'pier') { const w = p.subclass === 'pedestrian' ? 6 : p.subclass === 'cycleway' ? 2.4 : 2; lines.push({ order: 1, kind: PATH, line, width: w }); streets.push({ line, width: w }); }
    }
  });
  each('aeroway', f => { if (f.type === 2 && f.properties.class === 'taxiway') for (const l of f.loadGeometry()) { const line = flat(l); lines.push({ order: 2, kind: ROAD, line, width: 24 }); roads.push({ line, width: 24, kind: 'taxiway', oneway: 0, pave: 0 }); } });
  lines.sort((a, b) => a.order - b.order); paint.push(...lines);

  /* painted lines, cut exactly where the terrain triangles change so they never sink into a slope */
  const M = { pos: [], way: [], index: [] }, grid = 4 * CELLS / E;
  const stripe = (line, shift, width, kind) => { let run = 0; for (let k = 0; k + 3 < line.length; k += 2) {
    const ax = line[k], ay = line[k + 1], dx = line[k + 2] - ax, dy = line[k + 3] - ay, len = Math.hypot(dx, dy); if (len < 1) continue; const nx = -dy / len / unit, ny = dx / len / unit, cuts = [0, 1];
    for (const [p, d] of [[ax * grid, dx * grid], [ay * grid, dy * grid], [(ax + ay) * grid, (dx + dy) * grid]]) if (Math.abs(d) > 1e-6) for (let q = Math.ceil(Math.min(p, p + d)); q < Math.max(p, p + d); q++) { const t = (q - p) / d; if (t > 0 && t < 1) cuts.push(t); }
    cuts.sort((a, b) => a - b); let prev = -1;
    for (const t of cuts) { const px = ax + dx * t, py = ay + dy * t; if (px < 0 || py < 0 || px > E || py > E) { prev = -1; continue; }
      const v = M.pos.length / 3; for (const e of [-1, 1]) { const o = shift + e * width / 2, X = px + nx * o, Y = py + ny * o; M.pos.push(...spot(X, Y, high(X, Y) + .035)); M.way.push(run + len * unit * t, e, kind); }
      if (prev >= 0) M.index.push(prev, prev + 1, v, prev + 1, v + 1, v); prev = v; }
    run += len * unit;
  } };
  const lamps = [], rand = seeded(x * 73856093 ^ y * 19349663);
  for (const r of roads) {
    if (r.kind === 'taxiway') { stripe(r.line, 0, .5, 2); continue; }
    if (r.kind === 'motorway' || r.kind === 'trunk') for (const s of [-.17, .17]) stripe(r.line, s * r.width, .16, 0); else if (!r.oneway && WALKS[r.kind]) stripe(r.line, 0, .13, r.kind === 'primary' ? 1 : 0);
    if (r.kind === 'motorway' || r.kind === 'trunk') for (const s of [-.46, .46]) stripe(r.line, s * r.width, .16, 1);
    if (r.pave) { let next = 14, run = 0, side = 1; for (let k = 0; k + 3 < r.line.length; k += 2) { const ax = r.line[k], ay = r.line[k + 1], dx = r.line[k + 2] - ax, dy = r.line[k + 3] - ay, len = Math.hypot(dx, dy) * unit; if (len < .5) continue;
      while (next < run + len) { const t = (next - run) / len, o = side * (r.width / 2 + .7) / unit, px = ax + dx * t - dy / len * unit * o, py = ay + dy * t + dx / len * unit * o; if (px >= 0 && py >= 0 && px < E && py < E) lamps.push(px, py, -(-dy) * side, -dx * side); next += r.kind === 'minor' ? 38 : 30; side = -side; } run += len; } }
  }

  const pois = [], names = [], places = [];
  each('poi', f => { const p = f.properties, name = p['name:en'] ?? p.name_en ?? p['name:latin'] ?? p.name, g = f.loadGeometry()[0]?.[0]; if (g && name && g.x >= 0 && g.y >= 0 && g.x < E && g.y < E) pois.push({ x: g.x, y: g.y, name, kind: p.class, sub: p.subclass ?? '', rank: p.rank ?? 99 }); });
  each('transportation_name', f => { const p = f.properties, name = p['name:en'] ?? p['name:latin'] ?? p.name; if (name && f.type === 2) for (const l of f.loadGeometry()) names.push({ name, line: flat(l) }); });
  each('place', f => { const p = f.properties, g = f.loadGeometry()[0]?.[0]; if (g) places.push({ name: p['name:en'] ?? p['name:latin'] ?? p.name, kind: p.class, x: g.x, y: g.y }); });
  tiles.set(`${x}/${y}`, { paint, lamps, unit, solid });
  const pack = (B, sizes) => { const o = {}; for (const [k, n] of sizes) o[k] = new Float32Array(B[k]); o.index = new Uint32Array(B.index); return o; }, wall = [['pos', 3], ['lay', 3], ['tint', 3], ['wall', 4]];
  const spread = []; for (let i = 0; i < lamps.length; i += 4) { const g = high(lamps[i], lamps[i + 1]); spread.push(lamps[i], lamps[i + 1], lamps[i + 2], lamps[i + 3], g); }
  return { x, y, unit, centre, blocks: blocks.map(B => B.index.length ? pack(B, wall) : null), marks: M.index.length ? pack(M, [['pos', 3], ['way', 3]]) : null, solid, sea, roads, streets, pois, names, places, lamps: new Float32Array(spread) };
}

/* Paint a square of ground around a point. cx, cy and span are in zoom 14 tiles. */
function patch({ cx, cy, span, size, grid, glow }) {
  const canvas = new OffscreenCanvas(size, size), c = canvas.getContext('2d'), small = new OffscreenCanvas(grid, grid), s = small.getContext('2d', { willReadFrequently: true }), trees = new OffscreenCanvas(grid, grid).getContext('2d', { willReadFrequently: true }), light = glow ? new OffscreenCanvas(512, 512) : null, l = light?.getContext('2d');
  c.fillStyle = '#000'; c.fillRect(0, 0, size, size); c.lineCap = c.lineJoin = 'round'; if (l) { l.fillStyle = '#000'; l.fillRect(0, 0, 512, 512); l.globalCompositeOperation = 'lighter'; }
  const here = []; for (let y = Math.floor(cy - span / 2); y <= cy + span / 2; y++) for (let x = Math.floor(cx - span / 2); x <= cx + span / 2; x++) { const t = tiles.get(`${x}/${y}`); if (t) here.push([x, y, t]); }
  const k = size / span, deep = Math.max(0, ...here.map(h => h[2].paint.length)); let whole = here.length;
  const layer = p => p.width ? p.order + 1 : p.order === 1 ? 2 : 0;
  for (let pass = 0; pass <= 3; pass++) for (const [x, y, t] of here) {                              // pass by pass, so that tiles join without a seam
    c.save(); c.beginPath(); c.rect((x - cx + span / 2) * k - .5, (y - cy + span / 2) * k - .5, k + 1, k + 1); c.clip(); c.setTransform(k / E, 0, 0, k / E, (x - cx + span / 2) * k, (y - cy + span / 2) * k);
    for (const p of t.paint) { if (layer(p) !== pass) continue; c.beginPath();
      if (p.rings) { for (const r of p.rings) { for (let i = 0; i < r.length; i += 2) i ? c.lineTo(r[i], r[i + 1]) : c.moveTo(r[i], r[i + 1]); c.closePath(); } c.fillStyle = COLOUR[p.kind]; c.fill('evenodd'); }
      else { for (let i = 0; i < p.line.length; i += 2) i ? c.lineTo(p.line[i], p.line[i + 1]) : c.moveTo(p.line[i], p.line[i + 1]); c.strokeStyle = COLOUR[p.kind]; c.lineWidth = p.width / t.unit; c.stroke(); } }
    c.restore();
    if (l && pass === 0) { const q = 512 / span; for (let i = 0; i < t.lamps.length; i += 4) { const px = (x + t.lamps[i] / E - cx + span / 2) * q, py = (y + t.lamps[i + 1] / E - cy + span / 2) * q, w = 13 / t.unit / E * q; if (px < -w || py < -w || px > 512 + w || py > 512 + w) continue; const g = l.createRadialGradient(px, py, 0, px, py, w); g.addColorStop(0, 'rgb(190,0,0)'); g.addColorStop(.35, 'rgb(80,0,0)'); g.addColorStop(1, '#000'); l.fillStyle = g; l.fillRect(px - w, py - w, w * 2, w * 2); } }
  }
  /* red: lamp light. green: the soft dark along the foot of every building, where less sky reaches the ground */
  if (l) { l.lineJoin = 'round'; for (const [x, y, t] of here) { const q = 512 / span; l.setTransform(q / E, 0, 0, q / E, (x - cx + span / 2) * q, (y - cy + span / 2) * q); for (const [wide, dark] of [[2, 62], [5, 46], [10, 32], [18, 20]]) { l.strokeStyle = `rgb(0,${dark},0)`; l.lineWidth = wide / t.unit; l.beginPath(); for (const s of t.solid ?? []) { for (let i = 0; i < s.ring.length; i += 2) i ? l.lineTo(s.ring[i], s.ring[i + 1]) : l.moveTo(s.ring[i], s.ring[i + 1]); l.closePath(); } l.stroke(); } } l.setTransform(1, 0, 0, 1, 0, 0); }
  for (const [x, y, t] of here) { const g = grid / span; trees.setTransform(g / E, 0, 0, g / E, (x - cx + span / 2) * g, (y - cy + span / 2) * g); for (const p of t.paint) if (p.wood) { trees.beginPath(); for (const r of p.rings) { for (let i = 0; i < r.length; i += 2) i ? trees.lineTo(r[i], r[i + 1]) : trees.moveTo(r[i], r[i + 1]); trees.closePath(); } trees.fill('evenodd'); } }
  const woods = trees.getImageData(0, 0, grid, grid).data; s.imageSmoothingEnabled = false; s.drawImage(canvas, 0, 0, grid, grid); const px = s.getImageData(0, 0, grid, grid).data, kinds = new Uint8Array(grid * grid);
  for (let i = 0; i < kinds.length; i++) { const r = px[i * 4] > 127, g = px[i * 4 + 1] > 127, b = px[i * 4 + 2] > 127; kinds[i] = r && g && b ? WATER : r && g ? SAND : r ? ROAD : g ? PATH : b ? woods[i * 4 + 3] > 127 ? WOOD : GRASS : PLAIN; }
  return { map: canvas.transferToImageBitmap(), glow: light?.transferToImageBitmap() ?? null, kinds, whole, deep };
}

let planet = null;
onmessage = async ({ data: m }) => {
  if (m.drop) { tiles.delete(m.drop); return; }
  try {
    let out;
    if (m.patch) out = patch(m.patch);
    else {
      planet ??= fetch('https://tiles.openfreemap.org/planet').then(r => r.json()).then(j => j.tiles[0]).catch(e => { planet = null; throw e; });
      const res = await fetch((await planet).replace('{z}', 14).replace('{x}', m.city.x).replace('{y}', m.city.y), { signal: AbortSignal.timeout(25000) });
      if (!res.ok && res.status !== 404) throw new Error('Street map answered ' + res.status); out = build({ ...m.city, bytes: res.ok ? await res.arrayBuffer() : new ArrayBuffer(0) });
    }
    const move = []; (function find(o) { if (!o || typeof o !== 'object') return; if (o instanceof ImageBitmap) move.push(o); else if (ArrayBuffer.isView(o)) move.push(o.buffer); else Object.values(o).forEach(find); })(m.patch ? out : { b: out.blocks, m: out.marks, l: out.lamps });
    postMessage({ id: m.id, out }, [...new Set(move)]);
  } catch (err) { postMessage({ id: m.id, error: String(err?.message ?? err) }); }
};
postMessage({ ready: true });
