/* The plan of a building one can go into: which rooms there are, where their walls, windows and doorways lie.
   Everything is measured in metres from the front door: u to the right as one walks in, v inwards. Nothing here draws */
import { bays } from './relief.js';

const fract = v => v - Math.floor(v), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
export const area = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a.u * b.v - b.u * a.v; } return s / 2; };
export const inside = (P, u, v) => { let q = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i].v > v !== P[j].v > v && u < (P[j].u - P[i].u) * (v - P[i].v) / (P[j].v - P[i].v) + P[i].u) q = !q; return q; };
export const bounds = P => { const b = { u0: 1e9, u1: -1e9, v0: 1e9, v1: -1e9 }; for (const q of P) { b.u0 = Math.min(b.u0, q.u); b.u1 = Math.max(b.u1, q.u); b.v0 = Math.min(b.v0, q.v); b.v1 = Math.max(b.v1, q.v); } return b; };

/* How the painter in earth.js divides a wall: storeys, and every window and door as [from, to] along the wall and [from, to] above the foot of the house. way: 1 a door of wood, 3 a glass shop door */
export function openings({ L, kind: k_, shop, seed, H }) {
  const kind = Math.floor(k_ + .5), glass = kind === 3, B = glass ? (() => { const s3 = fract(seed * 913.7), ground = 3.7, floors = Math.max(1, Math.floor((H - ground - 1) / mix(3, 3.5, s3) + .45)), n = Math.max(1, Math.floor(L / 1.6 + .35)); return { s2: fract(seed * 57.31), s3, lip: 1, ground, floors, storey: Math.max(1.8, (H - ground - 1) / floors), bays: n, bay: L / n }; })() : bays(kind, H, seed, shop, L), { s2, s3, ground, floors, storey, bay, lip } = B, list = [];
  if (L > 1.7 && kind !== 2 && kind !== 4) for (let f = -1; f < Math.min(floors, 90); f++) for (let i = 0; i < B.bays; i++) {
    const low = f < 0, x = i * bay, base = low ? 0 : ground + f * storey, tall = low ? ground : storey; let a, z, lo, hi, way = 0;
    if (glass) { [a, z, lo, hi] = [.04, bay - .04, .04, tall - .04]; if (low && i === Math.floor(B.bays / 2) && L > 6) { way = 4; lo = 0; hi = 2.5; } }
    else if (kind === 5) { const nave = shop % 4 > 1.5, ww = nave ? Math.min(bay * .42, 2.3) : Math.min(bay * .5, 1.5), go = low && shop % 2 > .5 && i === Math.floor(B.bays * .5); if (L < 2) continue; a = (bay - ww) / 2; z = a + ww; lo = go ? 0 : nave ? Math.min(3.2, tall * .22) : 1.06; hi = Math.min(lo + (nave && !go ? Math.min(tall * .66, 11) : 3.1 + (nave ? .7 : 0)), tall - .42); way = go ? 1 : 0; if (hi - lo < 1.2) continue; }
    else if (low && shop > .5) { way = (i + Math.floor(seed * 7)) % 3 === 1 || B.bays < 2 ? 3 : 0; a = .16; z = bay - .16; lo = way ? 0 : .5; hi = ground - 1.05; }
    else if (low && i === Math.floor(B.bays * (.25 + .5 * s3)) && ground > 2.4 && bay > 1.5) { a = bay / 2 - .5; z = a + 1; lo = 0; hi = Math.min(2.35, ground - .3); way = 1; }
    else { const house = kind === 0, ww = Math.min(bay * .62, house ? mix(1.1, 1.7, s3) : mix(1, 1.35, s3)); lo = house ? .9 : .72; let wh = Math.min(tall - lo - .38, house ? 1.35 : mix(1.65, 2.1, s2)); if (low && !house) wh = Math.min(ground - lo - .6, 2.1); if (wh <= .95) continue; a = (bay - ww) / 2; z = a + ww; hi = lo + wh; }
    if (base + lo > H - lip) continue; list.push({ level: f + 1, a: x + a, z: x + z, lo, hi, way });
  }
  return { ...B, list, kind };
}

/* keeps the side of a line where axis × sign >= c × sign. Every corner carries what the edge that starts there is */
function clip(P, axis, c, sign, tag = null) {
  const out = [], d = q => (q[axis] - c) * sign; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = d(a), db = d(b), cut = () => { const t = da / (da - db), q = { u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t }; q[axis] = c; return q; }; if (da >= 0) { out.push(a); if (db < 0) out.push({ ...cut(), wall: tag }); } else if (db > 0) out.push({ ...cut(), wall: a.wall }); }
  return tidy(out);
}
const tidy = P => { const out = P.filter((a, i) => { const b = P[(i + 1) % P.length]; return Math.hypot(a.u - b.u, a.v - b.v) > .012; }); return out.length > 2 ? out : []; };
/* moves every edge inwards: outer walls are thick, cuts through a big building are not */
function shrink(P, thick) {
  const s = Math.sign(area(P)), n = P.length, E_ = P.map((a, i) => { const b = P[(i + 1) % n], l = Math.hypot(b.u - a.u, b.v - a.v), t = a.wall ? thick : .06, nu = -(b.v - a.v) / l * s, nv = (b.u - a.u) / l * s; return { u: a.u + nu * t, v: a.v + nv * t, du: (b.u - a.u) / l, dv: (b.v - a.v) / l, wall: a.wall }; });
  const out = E_.map((e, i) => { const p = E_[(i + n - 1) % n], x = p.du * e.dv - p.dv * e.du; if (Math.abs(x) < .02) return { u: e.u, v: e.v, wall: e.wall }; const t = ((e.u - p.u) * e.dv - (e.v - p.v) * e.du) / x; return { u: p.u + p.du * t, v: p.v + p.dv * t, wall: e.wall }; });
  for (let i = 0; i < n; i++) { const a = out[i], b = out[(i + 1) % n], e = E_[i]; if ((b.u - a.u) * e.du + (b.v - a.v) * e.dv < .02) return null; } return Math.sign(area(out)) === s ? out : null;
}
/* the windows and doors of the wall behind an edge, measured along that edge; edge: from a to b, both on a line beside the wall */
const onEdge = (a, b, level) => { if (!a.wall?.open) return []; const w = a.wall, l = Math.hypot(b.u - a.u, b.v - a.v), du = (b.u - a.u) / l, dv = (b.v - a.v) / l, at = s => { const u = w.a.u + (w.b.u - w.a.u) * s / w.L, v = w.a.v + (w.b.v - w.a.v) * s / w.L; return (u - a.u) * du + (v - a.v) * dv; }; return w.open.list.filter(o => o.level === level).map(o => { const p = at(o.a), q = at(o.z); return { ...o, a: Math.min(p, q), z: Math.max(p, q), wall: w, src: o }; }).filter(o => o.a > .02 && o.z < l - .02); };
export const edges = P => P.map((a, i) => { const b = P[(i + 1) % P.length], l = Math.hypot(b.u - a.u, b.v - a.v) || 1e-6, s = Math.sign(area(P)); return { a, b, l, du: (b.u - a.u) / l, dv: (b.v - a.v) / l, nu: -(b.v - a.v) / l * s, nv: (b.u - a.u) / l * s, wall: a.wall }; });

/* would a line through the building cut a window in two? */
const cutsWindow = (P, level, axis, c, by = .16) => edges(P).some(e => onEdge(e.a, e.b, level).some(o => { const p = e.a[axis] + (axis === 'u' ? e.du : e.dv) * o.a, q = e.a[axis] + (axis === 'u' ? e.du : e.dv) * o.z; return c > Math.min(p, q) - by && c < Math.max(p, q) + by && Math.abs(p - q) > .05; }));
const shift = (P, levels, axis, c, way) => { for (let k = 0; k <= 24; k++) for (const s of k ? [way, -way] : [1]) { const x = c + s * k * .1; if (!levels.some(l => cutsWindow(P, l, axis, x))) return x; } return c; };

/* the part of a big building that belongs to this door: at most so wide and so deep */
export function region(ring, wide, deep, levels) {
  let P = ring; const b = bounds(P); let u0 = Math.max(b.u0, -wide / 2), u1 = Math.min(b.u1, u0 + wide); u0 = Math.max(b.u0, u1 - wide); if (u0 - b.u0 > 2.2) P = clip(P, 'u', Math.min(-1.2, shift(ring, levels, 'u', u0, -1)), 1); if (b.u1 - u1 > 2.2) P = clip(P, 'u', Math.max(1.2, shift(ring, levels, 'u', u1, 1)), -1); if (b.v1 > deep + 2.2) P = clip(P, 'v', shift(ring, levels, 'v', deep, 1), -1); if (b.v0 < -1) P = clip(P, 'v', shift(ring, levels, 'v', -.6, -1), 1);
  if (P.length < 3) return null; for (const t of [.28, .16, .06]) { const q = shrink(P, t); if (q) return { outer: P, inner: q, thick: t }; } return null;
}

/* one storey: the rooms, cut again and again across their longer side. keep: places no wall may run through [{u0,u1,v0,v1}]. bath: also a small room */
export function storey(P, level, count, { keep = [], bath = false, from = { u: 0, v: .3 } } = {}) {
  let rooms = [{ P }]; const lines = [];
  const cut = (room, part, least = 2.2, slim = false) => {
    const b = bounds(room.P), W = b.u1 - b.u0, D = b.v1 - b.v0; let best = null; for (const axis of ['u', 'v']) { const lo = axis === 'u' ? b.u0 : b.v0, len = axis === 'u' ? W : D, long = len >= (axis === 'u' ? D : W); for (const part_ of slim ? [part, 1 - part] : [part]) for (let k = -14; k <= 14; k++) { const c = lo + len * part_ + k * .12; if (c - lo < least || lo + len - c < least || cutsWindow(room.P, level, axis, c) || keep.some(q => c > q[axis + '0'] - .1 && c < q[axis + '1'] + .1 && inside(room.P, (q.u0 + q.u1) / 2, (q.v0 + q.v1) / 2))) continue; const A = clip(room.P, axis, c, -1, { cut: 1 }), B = clip(room.P, axis, c, 1, { cut: 1 }); if (A.length < 3 || B.length < 3) continue; const sa = Math.abs(area(A)), sb = Math.abs(area(B)); if (Math.min(sa, sb) < (slim ? 3.2 : 5)) continue; const off = Math.abs(k) * .12 + (long ? 0 : slim ? .6 : 1.8 * Math.max(W, D) / Math.min(W, D)) + (slim ? Math.abs(Math.min(sa, sb) - 5) * .6 : 0); if (!best || off < best.off) best = { off, axis, c, A, B, sa, sb }; } } if (!best) return null;
    const small = { P: best.sa < best.sb ? best.A : best.B }, big = { P: best.sa < best.sb ? best.B : best.A }; lines.push({ axis: best.axis, c: best.c, room }); room.kids = [small, big]; return [small, big]; };
  const divide = (room, n) => { if (n < 2) return [room]; const k = Math.floor(n / 2), two = cut(room, k / n); return two ? [...divide(two[0], k), ...divide(two[1], n - k)] : [room]; };
  rooms = divide(rooms[0], count); if (bath) { const host = rooms.filter(r => Math.abs(area(r.P)) > 13 && !inside(r.P, from.u, from.v)).sort((a, b) => Math.abs(area(b.P)) - Math.abs(area(a.P))).at(-1) ?? rooms.filter(r => Math.abs(area(r.P)) > 17)[0]; if (host) { const two = cut(host, .28, 1.5, true); if (two) { two[0].small = true; rooms = rooms.filter(r => r !== host).concat(two); } } }
  rooms.forEach((r, i) => { r.id = i; r.area = Math.abs(area(r.P)); r.box = bounds(r.P); r.edges = edges(r.P); r.gaps = []; r.entry = inside(r.P, from.u, from.v); });
  if (!rooms.some(r => r.entry)) rooms.reduce((a, b) => { const far = r => Math.hypot((r.box.u0 + r.box.u1) / 2 - from.u, (r.box.v0 + r.box.v1) / 2 - from.v); return far(a) < far(b) ? a : b; }).entry = true;
  /* one doorway for every cut, so that every room can be reached; never through the bathroom */
  const leaves = r => r.kids ? r.kids.flatMap(leaves) : [r]; for (const { axis, c, room } of lines) { const o_ = axis === 'u' ? 'v' : 'u', on = r => r.edges.filter(e => Math.abs(e.a[axis] - c) < .002 && Math.abs(e.b[axis] - c) < .002).map(e => ({ r, e, lo: Math.min(e.a[o_], e.b[o_]), hi: Math.max(e.a[o_], e.b[o_]) })), A = leaves(room.kids[0]).flatMap(on), B = leaves(room.kids[1]).flatMap(on); let best = null; for (const a of A) for (const b of B) { const lo = Math.max(a.lo, b.lo), hi = Math.min(a.hi, b.hi), w = hi - lo; if (w < 1.2) continue; const inWay = keep.some(q => c > q[axis + '0'] - .8 && c < q[axis + '1'] + .8 && lo + .6 > q[o_ + '0'] && lo + .6 < q[o_ + '1']), s = Math.min(w, 2.5) - (a.r.small && leaves(room.kids[0]).length > 1 ? 5 : 0) - (b.r.small && leaves(room.kids[1]).length > 1 ? 5 : 0) + (a.r.entry || b.r.entry ? 2 : 0) - (inWay ? 3 : 0); if (!best || s > best.s) best = { s, a, b, lo, hi, end: inWay }; } if (!best) continue;
    const mid = best.end ? best.hi - .62 : best.hi - best.lo > 2.6 ? best.lo + .75 : (best.lo + best.hi) / 2; for (const { r, e } of [best.a, best.b]) { const s = Math.abs(mid - e.a[o_]); (e.holes ??= []).push({ a: s - .45, z: s + .45, lo: 0, hi: 2.05, way: 5 }); r.gaps.push({ [axis]: c, [o_]: mid }); } best.a.r.next = best.b.r; }
  for (const r of rooms) for (const e of r.edges) { e.inner = !!e.wall?.cut; e.holes = [...(e.holes ?? []), ...(e.wall && !e.inner ? onEdge(e.a, e.b, level) : [])].sort((a, b) => a.a - b.a); } return rooms;
}

/* a straight flight of stairs along a wall that has no windows there, on both storeys. Gives its place, and the space at its foot and head that must stay free */
export function flight(P, rise, levels, door = { u: 0, v: 0 }) {
  const n = Math.max(8, Math.round(rise / .182)), run = n * .255, half = .48; let best = null;
  for (const e of edges(P)) { if (e.l < run + 1.1) continue; const holes = levels.flatMap(l => onEdge(e.a, e.b, l)); for (let s = .05; s + run <= e.l - .05; s += .2) for (const dir of [1, -1]) { const foot = dir > 0 ? s : s + run, head = dir > 0 ? s + run : s; if (holes.some(o => o.z > s - .1 && o.a < s + run + .1) || (dir > 0 ? e.l - head : head) < .95) continue; const at = (t, d) => ({ u: e.a.u + e.du * t + e.nu * d, v: e.a.v + e.dv * t + e.nv * d }), corners = [at(foot - dir * .95, .02), at(foot - dir * .95, half * 2 + .7), at(head + dir * .95, .02), at(head + dir * .95, half * 2 + .7)]; if (!corners.every((q, i) => inside(P, q.u, q.v) || i % 2 === 0 && inside(P, q.u + e.nu * .1, q.v + e.nv * .1))) continue; const f = at(foot, half), h = at(head, half), b = bounds([at(foot, 0), at(foot, half * 2), at(head, 0), at(head, half * 2)]); if (door.v !== undefined && b.u0 < door.u + 1 && b.u1 > door.u - 1 && b.v0 < door.v + 1.7) continue; const score = Math.hypot(f.u - door.u, f.v - door.v) + (e.wall ? 0 : -.3); if (!best || score < best.score) best = { score, n, run, half, foot: f, head: h, du: e.du * dir, dv: e.dv * dir, nu: e.nu, nv: e.nv, box: b, low: bounds([at(foot - dir * .95, 0), at(head, half * 2)]), high: bounds([at(foot, 0), at(head + dir * .95, half * 2)]) }; } }
  return best;
}
export { clamp, mix, fract };
