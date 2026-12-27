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

/* Shop signs with the shops' own names, painted into one picture for the whole square. boards: { q: corner of the wall, e: along it, n: out of it (tile units a metre), top, mid: metres along, wide, name, blade, look } */
function signboards(list) {
  if (!list.length) return null; const CH = 56, W = 2048; let px_ = 0, row = 0; const fit_ = o => Math.min(560, Math.round(o.wide / (o.blade ? .72 : .60) * CH)), placed = []; for (const o of list) { const w = fit_(o); if (px_ + w > W) { px_ = 0; row++; } if ((row + 1) * CH > 2048) break; placed.push([px_, row * CH, w]); px_ += w + 2; } list = list.slice(0, placed.length); const H = (row + 1) * CH > 1024 ? 2048 : 1024, k = new OffscreenCanvas(W, H), c = k.getContext('2d'), P = [], N = [], U = [], I = [];
  const SKIN = [['#f4f1e8', '#1b1c20'], ['#15171c', '#f2efe6'], ['#a3181c', '#ffffff'], ['#0f3d2c', '#f3e6bf'], ['#14306a', '#ffffff'], ['#e9b81e', '#1a1a1a'], ['#ffffff', '#b3161b'], ['#2c2a28', '#e8c98a'], ['#6b1f33', '#f5e6e0'], ['#e7e3da', '#17457a']];
  list.forEach((o, i) => {
    const spot = o.spot, [cx, cy, w] = placed[i], [bg, ink] = SKIN[Math.floor(o.look * 97) % SKIN.length], fat = o.blade ? .72 : .60, long = o.wide; c.save(); c.beginPath(); c.rect(cx, cy, w, CH); c.clip(); c.fillStyle = bg; c.fillRect(cx, cy, w, CH); c.fillStyle = ink; c.textBaseline = 'middle'; c.textAlign = 'center';
    const face = ['600 SIZEpx "Helvetica Neue", Arial, sans-serif', '700 SIZEpx Georgia, "Times New Roman", serif', '800 SIZEpx "Avenir Next", "Trebuchet MS", sans-serif'][Math.floor(o.look * 31) % 3], cjk = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(o.name);
    if (o.blade && cjk) { const t = [...o.name.replace(/\s+/g, '')].slice(0, 9), step = Math.min(50, (w - 20) / t.length); c.font = face.replace('SIZE', Math.min(44, step * .92)); t.forEach((ch, j) => { c.save(); c.translate(cx + w / 2 + (j - (t.length - 1) / 2) * step, cy + CH / 2); c.rotate(-Math.PI / 2); c.fillText(ch, 0, 2); c.restore(); }); }
    else { let s = 40; do { c.font = face.replace('SIZE', s); if (c.measureText(o.name).width < w - 24) break; s -= 2; } while (s > 13); c.fillText(o.name, cx + w / 2, cy + CH / 2 + 2, w - 16); }
    c.restore(); const u0 = (cx + 1) / W, u1 = (cx + w - 1) / W, v0 = 1 - (cy + 1) / H, v1 = 1 - (cy + CH - 1) / H, vm = 1 - (cy + 2.5) / H;
    const at = (a, f, m) => spot(o.q[0] + o.e[0] * a + o.n[0] * f, o.q[1] + o.e[1] * a + o.n[1] * f, m), face4 = (pts, uv) => { const b = P.length / 3, A = pts[0], e1 = pts[1].map((v, j) => v - A[j]), e2 = pts[3].map((v, j) => v - A[j]); let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l); pts.forEach((p, j) => { P.push(...p); N.push(...n); U.push(...uv[j]); }); I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    const plain = [[u0, vm], [u0, vm], [u0, vm], [u0, vm]];
    if (o.blade) { const y1 = o.top, y0 = y1 - long, a = o.mid, d = .09, f0 = .16, f1 = f0 + fat, up = [[u1, v1], [u1, v0], [u0, v0], [u0, v1]], back = [[u1, v1], [u1, v0], [u0, v0], [u0, v1]]; face4([at(a + d, f1, y0), at(a + d, f0, y0), at(a + d, f0, y1), at(a + d, f1, y1)], up); face4([at(a - d, f0, y0), at(a - d, f1, y0), at(a - d, f1, y1), at(a - d, f0, y1)], back); face4([at(a - d, f1, y0), at(a + d, f1, y0), at(a + d, f1, y1), at(a - d, f1, y1)], plain); }
    else { const a0 = o.mid - long / 2, a1 = o.mid + long / 2, y0 = o.top - fat, f = .30; face4([at(a0, f, y0), at(a1, f, y0), at(a1, f, o.top), at(a0, f, o.top)], [[u0, v1], [u1, v1], [u1, v0], [u0, v0]]); face4([at(a0, .02, o.top), at(a0, f, o.top), at(a1, f, o.top), at(a1, .02, o.top)], plain); face4([at(a0, .02, y0), at(a1, .02, y0), at(a1, f, y0), at(a0, f, y0)], plain); face4([at(a0, .02, y0), at(a0, f, y0), at(a0, f, o.top), at(a0, .02, o.top)], plain); face4([at(a1, f, y0), at(a1, .02, y0), at(a1, .02, o.top), at(a1, f, o.top)], plain); }
  });
  return { pos: new Float32Array(P), nor: new Float32Array(N), uv: new Float32Array(U), index: new Uint32Array(I), picture: k.transferToImageBitmap() };
}

const PLAINSTYLE = { walls: [[.10, .18, .80], [.09, .26, .70]], pitch: [.75, .3], tanks: 0, poles: 0, yellow: false, blades: 0, balcony: 0 };
function build({ x, y, data, fields, bytes, style = PLAINSTYLE }) {
  const tile = new VectorTile(new Pbf(bytes)), hx = x >> 1, hy = y >> 1, L = tile.layers, unit = metres(TILE_LAT(y + .5, 14)) / E;
  const nw = ball(TILE_LAT(y, 14), TILE_LON(x, 14)), ne = ball(TILE_LAT(y, 14), TILE_LON(x + 1, 14)), mid = ball(TILE_LAT(y + .5, 14), TILE_LON(x + .5, 14)), centre = mid.map(v => v * R);
  const high = (px, py) => facet(data, hx, hy, fields, x + Math.min(1, Math.max(0, px / E)), y + Math.min(1, Math.max(0, py / E)));
  const spot = (px, py, m) => { const b = ball(TILE_LAT(y + py / E, 14), TILE_LON(x + px / E, 14)), k = R + m; return [b[0] * k - centre[0], b[1] * k - centre[1], b[2] * k - centre[2]]; };
  let slabs = 0; const boards = [], poles = []; const each = (name, fn) => { const l = L[name]; for (let i = 0; l && i < l.length; i++) fn(l.feature(i), i); };

  const tops = fields.find(f => f.tops)?.tops;
  /* buildings, in 16 blocks so that only those in view are drawn */
  const blocks = Array.from({ length: 16 }, () => ({ pos: [], lay: [], tint: [], wall: [], plan: [], index: [] })), solid = [], lat0 = TILE_LAT(y + .5, 14), cold = Math.abs(lat0) > 34;
  /* where shops are, and where streets run: only a wall that looks at a street gets a shop window */
  const shops = [], ways = []; each('poi', f => { if (/shop|restaurant|fast_food|cafe|bakery|bar|beer|pub|grocery|clothing|bank|pharmacy|hairdresser|alcohol|ice_cream|laundry|post|art_gallery|cinema/.test(f.properties.class + ' ' + f.properties.subclass) && f.type === 1) { const q = f.loadGeometry()[0][0], p = f.properties; shops.push([q.x, q.y, String(p.name ?? p['name:latin'] ?? '').trim(), /restaurant|fast_food|cafe|bakery|bar|beer|pub|ice_cream/.test(p.class + p.subclass) ? 1 : 0]); } });
  each('transportation', f => { const p = f.properties; if (f.type !== 2 || p.brunnel === 'tunnel' || !/^(primary|secondary|tertiary|trunk|minor|service|path|busway)$/.test(p.class)) return; for (const l of f.loadGeometry()) for (let k = 1; k < l.length; k++) ways.push([l[k - 1].x, l[k - 1].y, l[k].x, l[k].y]); });
  const toStreet = (px, py, most) => { most /= unit; for (const [ax, ay, bx, by] of ways) { if (Math.min(ax, bx) - most > px || Math.max(ax, bx) + most < px || Math.min(ay, by) - most > py || Math.max(ay, by) + most < py) continue; const ux = bx - ax, uy = by - ay, t = Math.min(1, Math.max(0, ((px - ax) * ux + (py - ay) * uy) / (ux * ux + uy * uy || 1))); if (Math.hypot(px - ax - ux * t, py - ay - uy * t) < most) return true; } return false; };
  each('building', (f, i) => {
    if (f.type !== 3 || f.properties.hide_3d) return;
    const told = Math.max(2.6, f.properties.render_height ?? 6), low = f.properties.render_min_height ?? 0;
    const shapes = []; for (const r of f.loadGeometry().map(round).filter(r => r.length > 2)) { const s = Math.sign(ShapeUtils.area(r)); if (!shapes.length || s === shapes[0].sign) shapes.push({ sign: s, rings: [r] }); else shapes.at(-1).rings.push(r); }
    for (const { rings, sign } of shapes) {
      let cx = 0, cy = 0; const R0 = rings[0]; for (const p of R0) { cx += p.x / R0.length; cy += p.y / R0.length; } if (cx < 0 || cy < 0 || cx >= E || cy >= E) continue;     // drawn by the neighbouring tile
      const seed = (Math.imul((R0[0].x + 1 + x * 7919) ^ Math.imul(R0[0].y + y * 104729, 73856093), 2654435761) >>> 0) / 4294967296, dice = seeded(Math.floor(seed * 1e6) + 3);
      const c = new Color(), named = f.properties.colour?.toLowerCase();
      if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(named) || named in Color.NAMES) { c.set(named).convertLinearToSRGB(); const g = (c.r + c.g + c.b) / 3; c.lerp(new Color(g, g, g), .45).lerp(PALE, .38); } else { const [h, a, l] = style.walls[Math.floor(dice() * style.walls.length)]; c.setHSL(h + dice() * .02, a * (.7 + dice() * .6), l + .03 + (dice() - .5) * .08); }
      const shot = low <= 0 && tops?.[`${x}/${y}/${R0[0].x}/${R0[0].y}`], B = blocks[(cy >> 10) * 4 + (cx >> 10)], g = high(cx, cy), area_ = Math.abs(ShapeUtils.area(R0)) * unit * unit;
      const put = (p, m, n, t, w, pl = [0, 0, 0]) => { B.pos.push(...spot(p.x, p.y, m)); B.lay.push(...n); B.tint.push(c.r * t, c.g * t, c.b * t); B.wall.push(...w); B.plan.push(...pl); return B.pos.length / 3 - 1; };
      /* the box around the footprint along its longest side: a house that fills it gets a pitched roof */
      let ux = 1, uy = 0, longest = 0; for (let k = 0; k < R0.length; k++) { const a = R0[k], b = R0[(k + 1) % R0.length], l = a.distanceTo(b); if (l > longest) { longest = l; ux = (b.x - a.x) / l; uy = (b.y - a.y) / l; } } let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const p of R0) { const u = p.x * ux + p.y * uy, v = -p.x * uy + p.y * ux; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } if (v1 - v0 > u1 - u0) { [ux, uy] = [-uy, ux]; [u0, u1, v0, v1] = [v0, v1, -u1, -u0]; }
      const long = (u1 - u0) * unit, wide = (v1 - v0) * unit, full = area_ / Math.max(1, long * wide), one = shapes.length === 1 && rings.length === 1, shop = shops.length > 0 && told > 3.4 && low < 2.4 && shops.some(([px, py]) => Math.abs(px - cx) < 40 / unit && Math.abs(py - cy) < 40 / unit && R0.some((a, k) => { const b = R0[(k + 1) % R0.length], ex = b.x - a.x, ey = b.y - a.y, t = Math.min(1, Math.max(0, ((px - a.x) * ex + (py - a.y) * ey) / (ex * ex + ey * ey || 1))); return Math.hypot(px - a.x - ex * t, py - a.y - ey * t) * unit < 9; }));
      /* 0 house, 1 town block, 2 shed, 3 glass tower, 4 big hall */
      const kind = area_ < 34 && told < 7 ? 2 : told >= 48 ? dice() < .55 ? 3 : 1 : area_ > 1500 && told < 13 && !shop ? 4 : told < 12.5 && area_ < 420 ? 0 : told > 14 && dice() < .1 ? 3 : 1, pitched = !shot && low < 1 && one && full > .84 && wide > 3 && wide < 17 && (kind === 0 || kind === 2 && told > 2.9 || kind === 1 && told < 17 && area_ < 700) && dice() < style.pitch[kind === 1 ? 1 : 0];
      const rise = pitched ? Math.min(wide / 2 * (.55 + dice() * .3), told * .42, 5) : 0, top = shot || Math.max(2.3, told - rise * .75), lip = !pitched && !shot && top > 4.5 ? .45 : 0, start = B.pos.length / 3, face = !shot && !pitched && kind === 1 && top > 7 && top < 45 && low < 1;
      if (!pitched) { for (const r of rings) for (const q of r) put(q, g + top - lip, mid, .82, [-1, 0, seed, top]); for (const t of ShapeUtils.triangulateShape(R0, rings.slice(1))) B.index.push(start + t[0], start + t[1], start + t[2]); }
      /* the same bays and storeys as the painter in earth.js uses, so that balconies meet the windows */
      const fs = Math.fround(seed), f2_ = fs * 57.31 % 1, f3_ = fs * 913.7 % 1, fit = (sh, L_) => { const lp = kind > .5 && top > 4.5 ? 1 : .12, ground = top < 4.6 ? top - lp * .3 : sh ? Math.min(4.1, top * .6) : kind === 0 ? Math.min(2.9, top * .52) : 3.7, target = kind === 0 ? 2.7 : 3 + .5 * f3_, floors = Math.max(1, Math.floor((top - ground - lp) / target + .45)), storey = Math.max(1.8, (top - ground - lp) / floors), aim = kind === 0 ? 2.7 + .9 * f2_ : 2.2 + .9 * f2_, bays = Math.max(1, Math.floor(L_ / aim + .35)); return { ground, floors, storey, bays, bay: L_ / bays }; };
      const balk = !shot && kind < 2 && top > 5.6 && low < 1 && dice() < style.balcony * Math.min(1, 2400 / (L.building?.length || 1)), balkWide = dice() < (style.wide ?? .5), balkRail = Math.floor(dice() * 3);
      for (const r of rings) for (let k = 0; k < r.length; k++) {
        const a = r[k], b = r[(k + 1) % r.length], len = a.distanceTo(b) * unit; if (len < .2) continue;
        const o = spot(a.x, a.y, g), p = spot(b.x, b.y, g), d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], n = [d[1] * mid[2] - d[2] * mid[1], d[2] * mid[0] - d[0] * mid[2], d[0] * mid[1] - d[1] * mid[0]], s = -sign / Math.hypot(...n), out = n.map(q => q * s), foot = low > 0 ? low : -8, plan = [len, kind, shop && len > 3 && toStreet((a.x + b.x) / 2, (a.y + b.y) / 2, 17) ? 1 : 0];
        const v = put(a, g + foot, out, 1, [0, foot, seed, top], plan); put(b, g + foot, out, 1, [len, foot, seed, top], plan); put(b, g + top, out, 1, [len, top, seed, top], plan); put(a, g + top, out, 1, [0, top, seed, top], plan); B.index.push(v, v + 1, v + 2, v, v + 2, v + 3);
        if (plan[2]) for (const q of shops) { if (!q[2]) continue; const ex = b.x - a.x, ey = b.y - a.y, t = ((q[0] - a.x) * ex + (q[1] - a.y) * ey) / (ex * ex + ey * ey), off = Math.hypot(q[0] - a.x - ex * Math.min(1, Math.max(0, t)), q[1] - a.y - ey * Math.min(1, Math.max(0, t))) * unit; if (off < 14 && !(q.off < off)) { q.off = off; q.wall = wallOf(); q.t = t; } }
        if (balk && len > 3.4 && slabs < 7000 && toStreet((a.x + b.x) / 2, (a.y + b.y) / 2, 16)) { const F = fit(plan[2], len), whole = balkWide, nx = b.y - a.y, ny = a.x - b.x, nl = Math.hypot(nx, ny), side = sign > 0 ? 1 : -1, far = whole ? 1.05 : .62, hx = nx / nl / unit * side, hy = ny / nl / unit * side, tx = (b.x - a.x) / len, ty = (b.y - a.y) / len, runs = []; if (whole) runs.push([.25, len - .25]); else for (let c2 = 0; c2 < F.bays; c2++) if ((c2 + Math.floor(seed * 9)) % (F.bays > 3 ? 2 : 1) === 0) runs.push([(c2 + .12) * F.bay, (c2 + .88) * F.bay]);
          for (let fl = 0; fl < Math.min(whole ? 14 : 7, F.floors); fl++) for (const [s0, s1] of runs) { slabs++; const y0 = g + F.ground + fl * F.storey - .06, y1 = y0 + .14, yr = y1 + 1.0, q = (s, f) => ({ x: a.x + tx * s + hx * f, y: a.y + ty * s + hy * f }), W = [-1.2, 0, seed, top], RW = [-1.5, 0, seed, top], down = mid.map(v2 => -v2), sheet = (pts, nn, t, w, pls) => { let first; pts.forEach(([p2, m], j) => { const v2 = put(p2, m, nn, t, w, pls?.[j]); if (!j) first = v2; }); B.index.push(first, first + 1, first + 2, first, first + 2, first + 3); };
            const e0 = q(s0, far), e1 = q(s1, far), w0 = q(s0, 0), w1 = q(s1, 0); sheet([[e0, y0], [e1, y0], [e1, y1], [e0, y1]], out, 1, W); sheet([[e0, y1], [e1, y1], [w1, y1], [w0, y1]], mid, .85, W); sheet([[e0, y0], [e1, y0], [w1, y0], [w0, y0]], down, .6, W); const L2 = s1 - s0; sheet([[e0, y1], [e1, y1], [e1, yr], [e0, yr]], out, 1, RW, [[0, 0, balkRail], [L2, 0, balkRail], [L2, 1, balkRail], [0, 1, balkRail]]); const al = [tx, ty]; for (const [c0, c1, dir] of [[w0, e0, -1], [e1, w1, 1]]) { const p0 = spot(q(0, 0).x, q(0, 0).y, g), p1 = spot(q(1, 0).x, q(1, 0).y, g), sn = p1.map((v2, j) => (v2 - p0[j]) * dir); sheet([[c0, y1], [c1, y1], [c1, yr], [c0, yr]], sn, .92, RW, [[0, 0, balkRail], [far, 0, balkRail], [far, 1, balkRail], [0, 1, balkRail]]); } } }
        function wallOf() { const nx = b.y - a.y, ny = a.x - b.x, nl = Math.hypot(nx, ny), side = sign > 0 ? 1 : -1, fwd = sign < 0; const s0 = fwd ? a : b, s1 = fwd ? b : a; return { id: `${i}/${k}/${a.x}/${a.y}`, q: [s0.x, s0.y], e: [(s1.x - s0.x) / len, (s1.y - s0.y) / len], n: [nx / nl / unit * side, ny / nl / unit * side], len, g, top, flip: !fwd, sign: g + (top < 4.6 ? top * .96 : Math.min(4.1, top * .6) - .24), look: seed }; }
        /* a ledge that throws a shadow: under the parapet, and over the shops */
        if (face && len > 2.5) for (const [y0, y1, far] of plan[2] ? [[top - .95, top - .6, .32], [3.75, 3.95, .22]] : [[top - .95, top - .6, .32]]) {
          const nx = (b.y - a.y), ny = -(b.x - a.x), nl = Math.hypot(nx, ny), side = sign > 0 ? 1 : -1, ox = nx / nl * far / unit * side, oy = ny / nl * far / unit * side, a2 = { x: a.x + ox, y: a.y + oy }, b2 = { x: b.x + ox, y: b.y + oy }, down = mid.map(q => -q), W = [-1.2, 0, seed, top];
          const e1 = put(a2, g + y0, out, 1.02, W); put(b2, g + y0, out, 1.02, W); put(b2, g + y1, out, 1.02, W); put(a2, g + y1, out, 1.02, W); B.index.push(e1, e1 + 1, e1 + 2, e1, e1 + 2, e1 + 3); const e2 = put(a2, g + y1, mid, 1.05, W); put(b2, g + y1, mid, 1.05, W); put(b, g + y1, mid, 1.05, W); put(a, g + y1, mid, 1.05, W); B.index.push(e2, e2 + 1, e2 + 2, e2, e2 + 2, e2 + 3); const e3 = put(a2, g + y0, down, .55, W); put(b2, g + y0, down, .55, W); put(b, g + y0, down, .55, W); put(a, g + y0, down, .55, W); B.index.push(e3, e3 + 1, e3 + 2, e3, e3 + 2, e3 + 3);
        }
      }
      const at = (u, v) => ({ x: u * ux - v * uy, y: u * uy + v * ux }), world_ = (p, m) => spot(p.x, p.y, m), quad = (P, t, W, pl) => { const q = P.map(([p, m]) => world_(p, m)), e = q[1].map((v, k) => v - q[0][k]), f2 = q[2].map((v, k) => v - q[0][k]); let n = [e[1] * f2[2] - e[2] * f2[1], e[2] * f2[0] - e[0] * f2[2], e[0] * f2[1] - e[1] * f2[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l); return { n, add(flip) { const m2 = flip ? n.map(v => -v) : n, v = P.map(([p, m], k) => put(p, m, m2, t, W[k], pl))[0]; for (let k = 2; k < P.length; k++) B.index.push(v, v + k - 1, v + k); } }; }, upward = q => q.add(q.n[0] * mid[0] + q.n[1] * mid[1] + q.n[2] * mid[2] < 0);
      const vm0 = (v0 + v1) / 2; if (pitched) {
        const vm = (v0 + v1) / 2, eave = .32 / unit, drop = rise * .32 / (wide / 2), hip = dice() < .28 ? Math.min(wide / 2, long * .4) / unit : 0, slope = Math.hypot(rise, wide / 2), E0 = g + top - drop, T = g + top + rise, tile = (u, v) => [-2 - u, v, seed, top], over = hip ? eave : .22 / unit;
        for (const [v, k] of [[v0 - eave, 1], [v1 + eave, -1]]) { upward(quad([[at(u0 - over, v), E0], [at(u1 + over, v), E0], [at(u1 + over * (hip ? 0 : 1) - hip, vm), T], [at(u0 - over * (hip ? 0 : 1) + hip, vm), T]], .86, [tile(0, slope + .3), tile(long + .5, slope + .3), tile(long + .5 - hip * unit, 0), tile(hip * unit, 0)])); const lat = quad([[at(u0 - over, v), E0 - .14], [at(u1 + over, v), E0 - .14], [at(u1 + over, v), E0 + .02], [at(u0 - over, v), E0 + .02]], 1.1, [[-1.2, 0, seed, top], [-1.2, 0, seed, top], [-1.2, 0, seed, top], [-1.2, 0, seed, top]]); lat.add(false); }
        for (const [u, k] of [[u0, 1], [u1, -1]]) if (hip) upward(quad([[at(u - over * k, v0 - eave), E0], [at(u - over * k, v1 + eave), E0], [at(u + hip * k, vm), T]], .82, [tile(0, slope + .3), tile(wide + .6, slope + .3), tile(wide / 2, 0)])); else { const q = quad([[at(u, v0), g + top], [at(u, v1), g + top], [at(u, vm), T - .05]], 1, [[0, top, seed, top], [wide, top, seed, top], [wide / 2, top + rise, seed, top]], [wide, kind, 0]), o = world_(at((u0 + u1) / 2, vm), g + top), e = world_(at(u, vm), g + top); q.add(q.n[0] * (e[0] - o[0]) + q.n[1] * (e[1] - o[1]) + q.n[2] * (e[2] - o[2]) < 0); }
        if (kind === 0 && cold && dice() < .75) crate(at(dice() < .5 ? u0 + .9 / unit : u1 - .9 / unit, vm + (dice() - .5) * .8 / unit), .32, .42, T - .7, T + .75, [-1.3, 0, seed, top], .72);
      } else if (!shot && low < 1 && top > 9 && area_ > 160 && ShapeUtils.area(R0) && kind !== 4) { const roofed = (px, py) => { let is = false; for (let k = 0, q = R0.length - 1; k < R0.length; q = k++) if ((R0[k].y > py) !== (R0[q].y > py) && px < (R0[q].x - R0[k].x) * (py - R0[k].y) / (R0[q].y - R0[k].y) + R0[k].x) is = !is; return is; }; for (let k = 0; k < 1 + Math.min(4, area_ / 260); k++) { const p = at(u0 + (.2 + dice() * .6) * (u1 - u0), v0 + (.25 + dice() * .5) * (v1 - v0)), hw = k ? .5 + dice() * .7 : 1.5 + dice(); if ([[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, b]) => roofed(p.x + a * (hw + .6) / unit, p.y + b * (hw + .6) / unit))) crate(p, hw, k ? hw * .7 : 1.5, g + top - .5, g + top + (k ? .7 + dice() * .5 : 2.2), [-1.2, 0, seed, top], k ? .8 : .95); } }
      if (!pitched && !shot && low < 1 && top > 2.8 && top < 60 && kind < 2 && area_ > 26 && dice() < style.tanks) { const n = 1 + Math.floor(dice() * Math.min(4, area_ / 90 + 1)), was = c.clone(), t0 = dice(); c.setRGB(...(t0 < .45 ? [.05, .05, .055] : t0 < .7 ? [.62, .64, .65] : [.10, .22, .42])); const s0 = dice() < .5 ? .28 : .72; for (let k = 0; k < n; k++) { const p = at(u0 + (u1 - u0) * s0 + (k - n / 2) * 1.7 / unit, vm0 + (v1 - v0) * .16); if (inside(p)) drum(p, .62 + dice() * .2, g + top - lip + .5, 1.15 + dice() * .5); } c.copy(was); }
      function inside(p) { let is = false; for (let k = 0, q = R0.length - 1; k < R0.length; q = k++) if ((R0[k].y > p.y) !== (R0[q].y > p.y) && p.x < (R0[q].x - R0[k].x) * (p.y - R0[k].y) / (R0[q].y - R0[k].y) + R0[k].x) is = !is; return is; }
      function drum(p, r, y0, h) { const o = world_(p, y0 + h / 2), N = 9, ring = Array.from({ length: N }, (_, k) => ({ x: p.x + Math.cos(k / N * 6.2832) * r / unit, y: p.y + Math.sin(k / N * 6.2832) * r / unit })), W = [-1.2, 0, seed, top]; for (let k = 0; k < N; k++) { const a = ring[k], b = ring[(k + 1) % N], f2 = quad([[a, y0], [b, y0], [b, y0 + h], [a, y0 + h]], 1, [W, W, W, W]), e = world_({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, y0 + h / 2); f2.add(f2.n[0] * (e[0] - o[0]) + f2.n[1] * (e[1] - o[1]) + f2.n[2] * (e[2] - o[2]) < 0); const f3 = quad([[a, y0 + h], [b, y0 + h], [p, y0 + h + .16]], 1.1, [W, W, W]); upward(f3); } for (const k of [0, 3, 6]) { const q = ring[k]; crate({ x: p.x + (q.x - p.x) * .8, y: p.y + (q.y - p.y) * .8 }, .04, .04, y0 - .55, y0, W, .8); } }
      function crate(p, hu, hv, y0, y1, W, t) { const q = [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]].map(([a, b]) => ({ x: p.x + (a * ux - b * uy) / unit, y: p.y + (a * uy + b * ux) / unit })), o = world_(p, (y0 + y1) / 2); for (let k = 0; k < 4; k++) { const a = q[k], b = q[(k + 1) % 4], f2 = quad([[a, y0], [b, y0], [b, y1], [a, y1]], t, [W, W, W, W]), e = world_({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, (y0 + y1) / 2); f2.add(f2.n[0] * (e[0] - o[0]) + f2.n[1] * (e[1] - o[1]) + f2.n[2] * (e[2] - o[2]) < 0); } upward(quad(q.map(p2 => [p2, y1]), t, [W, W, W, W])); }
      if (low < 2.4) { const ring = flat(R0); let l = 1e9, t = 1e9, rr = -1e9, bb = -1e9; for (let k = 0; k < ring.length; k += 2) { l = Math.min(l, ring[k]); rr = Math.max(rr, ring[k]); t = Math.min(t, ring[k + 1]); bb = Math.max(bb, ring[k + 1]); } solid.push({ ring, box: [l, t, rr, bb], base: low > 0 ? g + low : g - 8, top: g + top + rise * .5 - lip }); }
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
    if (r.kind === 'motorway' || r.kind === 'trunk') for (const s of [-.17, .17]) stripe(r.line, s * r.width, .16, 0); else if (!r.oneway && WALKS[r.kind]) { if (style.yellow && r.kind !== 'minor') for (const s of [-.12, .12]) stripe(r.line, s, .11, 3); else stripe(r.line, 0, .13, style.yellow ? 4 : r.kind === 'primary' ? 1 : 0); }
    if (r.kind === 'motorway' || r.kind === 'trunk') for (const s of [-.46, .46]) stripe(r.line, s * r.width, .16, 1);
    if (/^(minor|tertiary|secondary|service)$/.test(r.kind) && r.width > 3.5 && rand() < ((L.building?.length ?? 0) > 700 ? style.polesTown ?? style.poles : style.poles)) { let next = 6, run = 0, last = null; const side = rand() < .5 ? 1 : -1, gap = 27 + rand() * 8; for (let k = 0; k + 3 < r.line.length; k += 2) { const ax = r.line[k], ay = r.line[k + 1], dx = r.line[k + 2] - ax, dy = r.line[k + 3] - ay, len = Math.hypot(dx, dy) * unit; if (len < .5) continue;
      while (next < run + len) { const t = (next - run) / len, o = side * (r.width / 2 + .45) / unit, px = ax + dx * t - dy / len * unit * o, py = ay + dy * t + dx / len * unit * o; if (px >= 0 && py >= 0 && px < E && py < E) { const q = [px, py, dx / len * unit, dy / len * unit, high(px, py)]; poles.push(...q, last ? 1 : 0); last = q; } else last = null; next += gap; } run += len; } }
    if (r.pave) { let next = 14, run = 0, side = 1; for (let k = 0; k + 3 < r.line.length; k += 2) { const ax = r.line[k], ay = r.line[k + 1], dx = r.line[k + 2] - ax, dy = r.line[k + 3] - ay, len = Math.hypot(dx, dy) * unit; if (len < .5) continue;
      while (next < run + len) { const t = (next - run) / len, o = side * (r.width / 2 + .7) / unit, px = ax + dx * t - dy / len * unit * o, py = ay + dy * t + dx / len * unit * o; if (px >= 0 && py >= 0 && px < E && py < E) lamps.push(px, py, -(-dy) * side, -dx * side); next += r.kind === 'minor' ? 38 : 30; side = -side; } run += len; } }
  }

  const pois = [], names = [], places = [];
  each('poi', f => { const p = f.properties, name = p['name:en'] ?? p.name_en ?? p['name:latin'] ?? p.name, g = f.loadGeometry()[0]?.[0]; if (g && name && g.x >= 0 && g.y >= 0 && g.x < E && g.y < E) pois.push({ x: g.x, y: g.y, name, kind: p.class, sub: p.subclass ?? '', rank: p.rank ?? 99 }); });
  each('transportation_name', f => { const p = f.properties, name = p['name:en'] ?? p['name:latin'] ?? p.name; if (name && f.type === 2) for (const l of f.loadGeometry()) names.push({ name, line: flat(l) }); });
  each('place', f => { const p = f.properties, g = f.loadGeometry()[0]?.[0]; if (g) places.push({ name: p['name:en'] ?? p['name:latin'] ?? p.name, kind: p.class, x: g.x, y: g.y }); });

  tiles.set(`${x}/${y}`, { paint, lamps, unit, solid, x, y, boards, centre, spot }); const pack = (B, sizes) => { const o = {}; for (const [k, n] of sizes) o[k] = new Float32Array(B[k]); o.index = new Uint32Array(B.index); return o; }, wall = [['pos', 3], ['lay', 3], ['tint', 3], ['wall', 4], ['plan', 3]];
  const spread = []; for (let i = 0; i < lamps.length; i += 4) { const g = high(lamps[i], lamps[i + 1]); spread.push(lamps[i], lamps[i + 1], lamps[i + 2], lamps[i + 3], g); }
  { const walls = new Map(); for (const q of shops) if (q.wall) { const w = walls.get(q.wall.id) ?? walls.set(q.wall.id, { ...q.wall, list: [] }).get(q.wall.id); w.list.push(q); } const r = seeded(x * 31 ^ y * 17);
    for (const w of walls.values()) { const list = w.list.map(q => [(w.flip ? 1 - q.t : q.t) * w.len, q]).sort((a, b) => a[0] - b[0]).slice(0, Math.max(1, Math.floor(w.len / 2.4))), room = w.len / list.length; list.forEach(([m, q], k) => { const look = r(), wide = Math.min(room - .4, 1.4 + Math.min(18, q[2].length) * (/[\u3040-\u9fff\uac00-\ud7af]/.test(q[2]) ? .42 : .24)); if (wide < .8) return; const mid_ = (k + .5) * room; boards.push({ q: w.q, e: w.e, n: w.n, top: w.sign, mid: mid_, wide, name: q[2], look }); if (w.top > 7.5 && r() < style.blades) { const h = Math.min(w.top - 5.2, 1.6 + r() * 2.6); if (h > 1.2) boards.push({ q: w.q, e: w.e, n: w.n, top: w.sign + 1 + h, mid: Math.min(w.len - .3, (k + 1) * room - .25), wide: h, name: q[2], look: r(), blade: true }); } }); } }
  return { x, y, unit, centre, poles: new Float32Array(poles), blocks: blocks.map(B => B.index.length ? pack(B, wall) : null), marks: M.index.length ? pack(M, [['pos', 3], ['way', 3]]) : null, solid, sea, roads, streets, pois, names, places, lamps: new Float32Array(spread) };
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
  if (l) { l.lineJoin = 'round'; for (const [x, y, t] of here) { const q = 512 / span; l.setTransform(q / E, 0, 0, q / E, (x - cx + span / 2) * q, (y - cy + span / 2) * q); for (const [wide, dark, town] of [[2, 62, 0], [5, 46, 0], [10, 32, 0], [18, 20, 60], [30, 0, 60], [44, 0, 60]]) { l.strokeStyle = `rgb(0,${dark},${town})`; l.lineWidth = wide / t.unit; l.beginPath(); for (const s of t.solid ?? []) { for (let i = 0; i < s.ring.length; i += 2) i ? l.lineTo(s.ring[i], s.ring[i + 1]) : l.moveTo(s.ring[i], s.ring[i + 1]); l.closePath(); } l.stroke(); } } l.setTransform(1, 0, 0, 1, 0, 0); }
  for (const [x, y, t] of here) { const g = grid / span; trees.setTransform(g / E, 0, 0, g / E, (x - cx + span / 2) * g, (y - cy + span / 2) * g); for (const p of t.paint) if (p.wood) { trees.beginPath(); for (const r of p.rings) { for (let i = 0; i < r.length; i += 2) i ? trees.lineTo(r[i], r[i + 1]) : trees.moveTo(r[i], r[i + 1]); trees.closePath(); } trees.fill('evenodd'); } }
  const woods = trees.getImageData(0, 0, grid, grid).data; s.imageSmoothingEnabled = false; s.drawImage(canvas, 0, 0, grid, grid); const px = s.getImageData(0, 0, grid, grid).data, kinds = new Uint8Array(grid * grid);
  for (let i = 0; i < kinds.length; i++) { const r = px[i * 4] > 127, g = px[i * 4 + 1] > 127, b = px[i * 4 + 2] > 127; kinds[i] = r && g && b ? WATER : r && g ? SAND : r ? ROAD : g ? PATH : b ? woods[i * 4 + 3] > 127 ? WOOD : GRASS : PLAIN; }
  /* a soft edge, so that the shader can find the kerb between two dots of the picture and draw it straight */
  const even = new OffscreenCanvas(size, size), ev = even.getContext('2d'); ev.filter = `blur(${size > 1500 ? 1.6 : 1}px)`; ev.drawImage(canvas, 0, 0);
  return { map: even.transferToImageBitmap(), glow: light?.transferToImageBitmap() ?? null, kinds, whole, deep };
}

let planet = null;
onmessage = async ({ data: m }) => {
  if (m.drop) { tiles.delete(m.drop); return; }
  try {
    let out;
    if (m.patch) out = patch(m.patch);
    else if (m.signs) { const q = m.signs, near = []; for (const t of tiles.values()) { const X = (q.x - t.x) * E, Y = (q.y - t.y) * E, far = 190 / t.unit; if (X < -far || Y < -far || X > E + far || Y > E + far) continue; for (const o of t.boards) { const d = Math.hypot(o.q[0] - X, o.q[1] - Y) * t.unit; if (d < 190) near.push([d, t, o]); } } near.sort((a, b) => a[0] - b[0]); const base = near[0]?.[1].centre, list = near.slice(0, 420).map(([, t, o]) => { const s = t.centre.map((v, i) => v - base[i]); return { ...o, spot: (a, b, h) => { const p = t.spot(a, b, h); return [p[0] + s[0], p[1] + s[1], p[2] + s[2]]; } }; }); out = signboards(list); if (out) out.centre = base; }
    else {
      planet ??= fetch('https://tiles.openfreemap.org/planet').then(r => r.json()).then(j => j.tiles[0]).catch(e => { planet = null; throw e; });
      const res = await fetch((await planet).replace('{z}', 14).replace('{x}', m.city.x).replace('{y}', m.city.y), { signal: AbortSignal.timeout(25000) });
      if (!res.ok && res.status !== 404) throw new Error('Street map answered ' + res.status); out = build({ ...m.city, bytes: res.ok ? await res.arrayBuffer() : new ArrayBuffer(0) });
    }
    const move = []; (function find(o) { if (!o || typeof o !== 'object') return; if (o instanceof ImageBitmap) move.push(o); else if (ArrayBuffer.isView(o)) move.push(o.buffer); else Object.values(o).forEach(find); })(m.patch || m.signs ? out : { b: out.blocks, m: out.marks, l: out.lamps, s: out.signs, p: out.poles });
    postMessage({ id: m.id, out }, [...new Set(move)]);
  } catch (err) { postMessage({ id: m.id, error: String(err?.message ?? err) }); }
};
postMessage({ ready: true });
