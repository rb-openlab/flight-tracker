/* Playing with the Solar System. The first change hands every heavy body from the tables over to real gravity; "Put everything back" returns it. */
import * as THREE from 'three';
import { createGravity } from './gravity.js';
import { middleOf, speedAt, periodOf, axesOf } from './orbits.js';
import { AU, SUN_GM, EARTH_GM, JUP_GM, C, G, BULGE } from './facts.js';
const V3 = (...a) => new THREE.Vector3(...a), DAY = 86400, YEAR = 365.25 * DAY, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = x => x * x * (3 - 2 * x);
export const suns = gm => gm / SUN_GM, holeR = gm => 2 * gm / (C * C);
/* what a normal star of this weight is like, measured on 509 stars: Eker and others, Monthly Notices of the RAS 479, 5491 (2018). Above 31 Suns light grows more slowly */
const BRIGHT = [[.45, 2.028, -.976], [.72, 4.572, -.102], [1.05, 5.743, -.007], [2.4, 4.329, .010], [7, 3.967, .093], [31, 2.865, 1.105], [Infinity, 1.44, 3.230]];
export const starOf = m => { const l = Math.log10(m), [, a, b] = BRIGHT.find(x => m <= x[0]), light = 10 ** (a * l + b); let r, temp; if (m <= 1.5) { r = Math.max(.1, .438 * m * m + .479 * m + .075); temp = 5772 * (light / (r * r)) ** .25; } else { temp = Math.min(54000, 10 ** (-.17 * l * l + .888 * l + 3.671)); r = Math.sqrt(light) / (temp / 5772) ** 2; } return { r: 695700 * r, temp: clamp(temp, 2400, 54000), light }; };
/* the other way round: the weight of a normal star with this light */
export const weightOf = light => { let a = .08, b = 150; for (let i = 0; i < 40; i++) { const m = Math.sqrt(a * b); if (starOf(m).light < light) a = m; else b = m; } return a; };
/* billions of years a star has fuel for: ten for the Sun, and heavier stars burn far faster */
export const lifeOf = m => Math.max(.003, 10 * m / starOf(m).light);
/* how a star ends depends on its weight. White dwarfs: Cummings and others 2018. The rest are common values; the border between the last two is not sharp */
export const endOf = m => m < 8 ? { kind: 'dwarf', left: m < .83 ? Math.min(m * .9, .52 + .03 * m) : m < 2.85 ? .08 * m + .489 : m < 3.6 ? .187 * m + .184 : Math.min(1.35, .107 * m + .471) } : m < 20 ? { kind: 'neutron', left: 1.4 } : { kind: 'hole', left: Math.max(3, m * .3) };
const dwarfR = m => 7750 * Math.sqrt(Math.max(.02, (1.44 / m) ** (2 / 3) - (m / 1.44) ** (2 / 3)));   /* Nauenberg 1972: the heavier, the smaller, and nothing at 1.44 Suns */
const GAS = new Set(['jupiter', 'saturn', 'uranus', 'neptune', 'bluegiant']), ME = EARTH_GM;
/* how wide a planet of this weight is. Rock and gas behave differently: a gas giant hardly grows when it gets heavier (Zeng 2016; Chen and Kipping 2017) */
const wide = (gm, gas) => { const m = gm / ME; if (gas) return m < 131.6 ? m ** .589 : 131.6 ** .589 * (m / 131.6) ** -.044; return m < .01 ? .01 ** .27 * (m / .01) ** (1 / 3) : m ** .27; };
export const GIFTS = {
  rocky: { name: 'Rocky planet', kind: 'planet', gm: EARTH_GM, r: 6371, look: 'desert', word: 'As heavy as the Earth' }, living: { name: 'Second Earth', kind: 'planet', gm: EARTH_GM, r: 6371, look: 'living', air: [.013, [.40, .62, 1], [.4, .7, 1], .42], word: 'With seas and air' }, giant: { name: 'Gas giant', kind: 'planet', gm: JUP_GM * 1.4, r: 68900, look: 'bluegiant', air: [.008, [.5, .65, .95], [.6, .8, 1], .5], word: '450 Earths' },
  rock: { name: 'Asteroid', kind: 'rock', gm: 2.4, r: 150, look: 'rubble', shape: [1.25, .8, .95], tint: [.42, .36, .31], word: '300 km wide' }, red: { name: 'Red dwarf star', kind: 'star', gm: SUN_GM * .3, word: 'A third of the Sun' }, blue: { name: 'Blue star', kind: 'star', gm: SUN_GM * 9, word: 'Nine Suns' }, hole: { name: 'Black hole', kind: 'hole', gm: SUN_GM * 10, word: 'Ten Suns, 59 km wide' },
};
export const sizeFor = (f, scale) => f.r * wide(f.gm * scale, GAS.has(f.look)) / wide(f.gm, GAS.has(f.look));

/* what comes of two planets or rocks that meet: Leinhardt and Stewart, Astrophysical Journal 745, 79 (2012); the border between sticking and passing: Genda, Kokubo and Ida 2012. Weights in kg, km and seconds. skew: 0 head on, 1 a graze */
export function crash(M, m, R, r, v, skew) {
  const all = M + m, q = m / M, vesc = Math.sqrt(2 * G * all / (R + r)), mu = M * m / all, RC = Math.cbrt(3 * all / (4 * Math.PI * 1e12)), soft = Math.cbrt(M) * 1e-6 < 100 ? 5 : 1.9; if (q < 1e-6) return { kind: 'merge', kept: 1, vesc };
  const l = (R + r) * (1 - skew), part = l < 2 * r ? (3 * r * l * l - l ** 3) / (4 * r ** 3) : 1, mua = part * M * m / (M + part * m), Q = .5 * mu * v * v / all, need = soft * .8 * Math.PI * 1e12 * G * RC * RC * ((q + 1) ** 2 / (4 * q)) ** .852 * (mu / Math.max(mua, mu * .02)) ** 1.46;
  const g = (M - m) / all, th = (1 - skew) ** 2.5, stick = vesc * Math.max(1, 2.43 * g * g * th - .0408 * g * g + 1.86 * th + 1.08), x = Q / need, kept = x < 1.8 ? 1 - .5 * x : .1 / 1.8 ** -1.5 * x ** -1.5;
  if (v <= stick && skew > R / (R + r)) return { kind: 'merge', kept: Math.max(.95, kept), vesc, x }; if (skew > R / (R + r) && x < 1) return { kind: 'pass', kept: 1, vesc, x }; return { kind: kept < .1 ? 'dust' : kept < .5 ? 'break' : 'merge', kept, vesc, x };
}
export function createPowers({ bodies, make, relAt, days, onImpact, onGone, onSwallow, onPass = () => {}, onEnd = () => {}, say, slow }) {
  const softness = (b, root) => b.kind === 'hole' || b.ember || !(root > 0) ? 0 : b.kind === 'star' ? b.r / root : b.r < 100 ? 0 : 1.69 * b.r / root;   /* how near is too near: things held together by their own weight are pulled apart by tides (Sridhar and Tremaine 1992) */
  const KEPT = ['name', 'kind', 'gm', 'gm0', 'r', 'temp', 'light', 'dead', 'loose', 'ember', 'dwarf', 'giant', 'made', 'gas', 'air']; const g = createGravity(hit, { softness }), v = V3(), w = V3(), m1 = new THREE.Matrix4(); let on = false, count = 0, checked = 0, lagging = 0; const novas = [];
  const speedOf = b => { const h = b.up && b.up !== 'sun' && b.id !== 'moon' ? Math.min(.01, periodOf(b.id) / 3000) : b.id === 'moon' ? .002 : .01, t = days(); return speedAt(b.id, t, h, V3()); };
  const moonsOf = b => [...bodies.values()].filter(m => m.up === b.id && m.id !== 'moon' && !m.dead && !m.loose && b.id !== 'sun');
  const heavy = b => b.gm + (b.id === 'sun' || b.custom ? 0 : moonsOf(b).reduce((s, m) => s + m.gm, 0));   /* moons that still follow their tables pull together with their planet */
  const free = b => !b.up || b.up === 'sun' || b.id === 'moon' || b.loose || b.custom, edgeOf = b => b.kind === 'hole' ? b.r * 3 : b.r;   /* 3 radii: from there on no path around a black hole is safe */
  function weighed(b) { const i = g.find(b); if (i >= 0) { g.m[i] = heavy(b); g.r[i] = edgeOf(b); g.changed(); } }
  function put(b) { const k = BULGE[b.id]; if (k) { axesOf(b.id, b, days(), b.rel, m1); b.j2 = [k[0], k[1], V3().setFromMatrixColumn(m1, 1)]; } return g.add(b, b.pos, b.vel, heavy(b), edgeOf(b)); }
  /* the tables give places more exactly than speeds. A trial run of a year each way, with only the Sun, the Earth, the Moon and Jupiter, shows how much the Moon runs ahead, and its speed is set right */
  function tuneMoon() {
    const ids = ['sun', 'earth', 'moon', 'jupiter'].map(i => bodies.get(i)), [, E, M] = ids; if (ids.some(b => !b || b.dead)) return; const t0 = days(), rel = V3().subVectors(M.vel, E.vel), n = 2 * Math.PI / 27.321661, o = V3(), p = V3(), q = V3(), step = 27.321661 * 86400 * 3;
    for (let round = 0; round < 3; round++) { let top = 0, low = 0; for (const s of [1, -1]) { const trial = createGravity(); for (const b of ids) trial.add(b, b.pos, b.vel, b.gm, 1); for (let k = 1; k <= 5; k++) { trial.advance(step * s, 4000); const T = k * step * s / DAY, e = 3, m = 6; p.set(trial.x[m] - trial.x[e], trial.x[m + 1] - trial.x[e + 1], trial.x[m + 2] - trial.x[e + 2]); relAt('moon', t0 + T, q); o.crossVectors(q, p); const ahead = Math.asin(clamp(o.length() / p.length() / q.length(), -1, 1)) * Math.sign(o.y); top += ahead * T; low += T * T; } } const off = top / low / n / 3; if (!(Math.abs(off) < .01)) return; rel.multiplyScalar(1 + off); M.vel.copy(E.vel).add(rel); if (Math.abs(off) < 1e-8) break; }
  }
  function begin() { if (on) return; on = true; g.clear(); for (const b of bodies.values()) if (free(b)) { b.vel = b.id === 'sun' ? V3() : speedOf(b); if (b.up && b.up !== 'sun') b.vel.add(speedOf(bodies.get(b.up))); b.gm0 = b.gm; } tuneMoon(); for (const b of bodies.values()) if (free(b)) put(b); let M = 0; const p = [0, 0, 0]; for (let i = 0; i < g.n; i++) { M += g.m[i]; for (let k = 0; k < 3; k++) p[k] += g.m[i] * g.v[i * 3 + k]; } for (let i = 0; i < g.n; i++) { for (let k = 0; k < 3; k++) g.v[i * 3 + k] -= p[k] / M; g.tag[i].vel.set(g.v[i * 3], g.v[i * 3 + 1], g.v[i * 3 + 2]); } }
  function loosen(b) { if (!on || b.loose || b.dead || g.find(b) >= 0) return; const up = bodies.get(b.up); b.vel = speedOf(b); if (up?.vel) b.vel.add(up.vel); b.loose = true; b.gm0 = b.gm; if (put(b) < 0) { b.dead = true; onGone(b); } else if (up) weighed(up); }
  /* a change of weight changes what a thing is */
  function sizeOf(b, before) {
    if (b.kind === 'hole') b.r = holeR(b.gm);
    else if (b.kind === 'star') { const m = suns(b.gm); if (b.dwarf) { if (m > 1.43) return nova(b, true, 'burst'); b.r = dwarfR(m); } else if (b.ember) { if (m > 2.2) { b.kind = 'hole'; b.ember = false; b.name = 'Black hole'; b.r = holeR(b.gm); say(`Too heavy for a neutron star. It fell in and is now a black hole.`); } } else if (!b.giant) { if (b.id === 'sun' && Math.abs(m - 1) < .02) { b.r = 695700; b.temp = 5772; b.light = 1; } else { const s = starOf(m); b.r = s.r; b.temp = s.temp; b.light = s.light; } } }
    else { const gas = GAS.has(b.look); if (before > 0 && b.gm > 0) b.r *= wide(b.gm, gas) / wide(before, gas); if (gas && b.gm > SUN_GM * .075) { const s = starOf(suns(b.gm)); b.kind = 'star'; b.light = s.light; b.temp = s.temp; b.r = s.r; b.air = null; say(`${b.name} is heavy enough to burn. It is a star now.`); onEnd(b); } }
    const i = g.find(b); if (i >= 0) g.r[i] = edgeOf(b);
  }
  /* two things meet. Everything but the hole has already been told how */
  function hit(o) {
    let a = o.big, b = o.small, flip = false; const away = V3(...o.away), rel = V3(...o.rel); if (b.kind === 'hole' && a.kind !== 'hole' || b.ember && !a.ember && a.kind !== 'hole') { [a, b] = [b, a]; away.negate(); rel.negate(); flip = true; }
    const mA = flip ? o.mSmall : o.mBig, mB = flip ? o.mBig : o.mSmall, sum = mA + mB, torn = o.far > (g.r[g.find(a)] + g.r[g.find(b)]) * 1.01, own = heavy(a) - a.gm;   /* own: moons that ride along */
    for (const m of moonsOf(b)) loosen(m);
    const take = (part, R) => { if (flip) { const i = g.find(a), j = g.find(b); [g.tag[i], g.tag[j]] = [g.tag[j], g.tag[i]]; } b.dead = true; const was = a.gm; a.gm = mA + mB * part - own; sizeOf(a, was); return { m: mA + mB * part, r: edgeOf(a) }; };
    if (a.kind === 'hole' || a.kind === 'star') {
      if (a.kind === 'hole' && b.kind === 'hole') { const eta = mA * mB / (sum * sum), part = .2 * eta, out = take(1 - part * sum / mB); onSwallow(a, b, away, rel, 0, false, `${(part * 100).toFixed(1)}% of their weight left as gravitational waves.`); return out; }
      if (torn) { /* pulled to pieces: on a path from far away half of it falls in and half is flung out (Rees 1988) */ const bound = o.speed ** 2 < 1.9 * sum / o.far, out = take(bound ? 1 : .5); onSwallow(a, b, away, rel, 0, true); return out; }
      if (b.kind === 'star' && !b.ember && a.kind === 'star' && !a.ember) { const q = mB / mA, out = take(1 - .3 * q / (1 + q) ** 2 * sum / mB); onSwallow(a, b, away, rel, q, false); return out; }
      const out = take(1); onSwallow(a, b, away, rel, mB / Math.max(mA, 1e-9), false); return out;
    }
    if (torn) { const out = take(o.speed ** 2 < 1.9 * sum / o.far ? 1 : .5); onSwallow(a, b, away, rel, 0, true); return out; }
    const before = a.r, ratio = mB / Math.max(mA, 1e-9), c = crash(mA / G, mB / G, a.r, b.r, o.speed, o.skew);
    if (c.kind === 'pass') { onPass(a, b, away, rel, c); return { pass: .85 }; }
    if (c.kind === 'dust') { a.dead = b.dead = true; onImpact(a, b, away, rel, ratio, before, c); return { gone: true }; }
    b.dead = true; const was = a.gm; a.gm = Math.max(1e-12, sum * c.kept - own); if (ratio > 1e-5) sizeOf(a, was); onImpact(a, b, away, rel, ratio, before, c); return { m: sum * c.kept, r: edgeOf(a) };
  }
  /* a star comes to its end. kind: by its weight, or 'burst' for a white dwarf that got too heavy */
  function nova(b, own, kind) {
    if (b.going) return b.going; if (own) begin(); const m = suns(b.gm), e = kind === 'burst' ? { kind: 'burst', left: 0 } : endOf(m), n = { b, at: b.pos.clone(), age: 0, t: 0, gone: false, own, m, end: e, gm: b.gm, r0: b.r, temp0: b.temp, light0: b.light ?? b.lum ?? 1, hot: new Set(), soft: e.kind === 'dwarf', speed: e.kind === 'dwarf' ? 20 : 1e4, wait: e.kind === 'dwarf' ? 6 : 1.7 }; b.r00 ??= b.r; novas.push(n); b.going = n; return n;
  }
  function leave(n) { const b = n.b, e = n.end; b.going = null; b.giant = false; b.gm = SUN_GM * e.left; b.was ??= { kind: b.kind, name: b.name }; if (e.kind === 'burst') { b.dead = true; g.remove(b); onGone(b); b.made = null; return; } if (e.kind === 'hole') { b.kind = 'hole'; b.r = holeR(b.gm); b.made = 'a black hole'; } else if (e.kind === 'neutron') { b.ember = true; b.r = 12; b.temp = 1e6; b.light = .27; b.made = 'a neutron star'; } else { b.ember = b.dwarf = true; b.r = dwarfR(e.left); b.temp = 1e5; b.light = (b.r / 695700) ** 2 * (1e5 / 5772) ** 4; b.made = 'a white dwarf'; } if (n.own) weighed(b); }
  function ending(n, dt, seconds) {
    const b = n.b; n.t += dt; if (n.gone) n.age += Math.abs(seconds);
    if (!n.soft) { if (n.wait > 0 && (n.wait -= dt) <= 0) { n.gone = true; if (n.own) n.at = b.pos.clone(); n.flash = 1; leave(n); onEnd(b, n); } }
    else if (n.t < 6) { /* first it swells to a red giant: the Sun will grow to 256 times its width (Schroeder and Smith 2008) */ const k = ease(n.t / 6), R = 695700 * clamp(256 * n.m ** .3, 150, 900); n.wait = 6 - n.t; b.giant = true; b.r = n.r0 * (R / n.r0) ** k; b.temp = n.temp0 + (2650 - n.temp0) * Math.min(1, k * 1.6); b.light = (b.r / 695700) ** 2 * (b.temp / 5772) ** 4; if (n.own) { const i = g.find(b); if (i >= 0) g.r[i] = b.r; for (const o of [...bodies.values()]) if (!o.dead && o !== b && g.find(o) >= 0 && o.kind !== 'hole' && o.pos.distanceTo(b.pos) < b.r) { for (const m of moonsOf(o)) { m.dead = true; onGone(m); } g.remove(o); o.dead = true; onSwallow(b, o, o.pos.clone().sub(b.pos), o.vel.clone().sub(b.vel), 0, false); } } }
    else if (n.t < 22) { if (!n.gone && n.own) n.at = b.pos.clone(); /* then the wind carries its outer layers off. Slowly, so that the planets drift outwards instead of flying away */ n.gone = true; const k = ease((n.t - 6) / 16); b.gm = n.gm * (1 + (n.end.left / n.m - 1) * k); b.r *= Math.exp(-dt * .28 * k * 3); b.temp += (9000 - b.temp) * dt * .1 * k; b.light = (b.r / 695700) ** 2 * (b.temp / 5772) ** 4; if (n.own) weighed(b); }
    else if (b.going === n) { leave(n); n.flash = .2; onEnd(b, n); }
    n.R = n.r0 + n.age * n.speed;
  }
  return {
    g, novas, get on() { return on; }, begin, moonsOf, get lagging() { return lagging; },
    /* how many times over the blast of a star could tear a body apart: the energy that hits it against the energy that holds it together. An exploding star throws out 10^44 joules */
    blasted(n, b) { if (n.soft || !(b.gm > 0)) return 0; const d = Math.max(b.pos.distanceTo(n.at), b.r), got = .3 * 1e38 * (b.r / (2 * d)) ** 2, holds = .6 * b.gm * b.gm / G / b.r; return got / holds; },
    /* how bright an exploded star is, in Suns, some seconds after: a hundred bright days, then the slow glow of decaying cobalt */
    glow(n) { if (n.soft) return 0; const d = n.age / DAY; return 6e8 * Math.min(1, .2 + d) * (d < 100 ? 1 : .12 * Math.exp(-(d - 100) / 111)); },
    /* where: from the Sun in km. how: 'orbit' | 'still' | 'throw' (at `target`) */
    give(kind, where, how, target, scale = 1) {
      begin(); if (g.n >= 70) { say('That is as many as fit. Put everything back to start again.'); return null; } const f = GIFTS[kind], b = make({ ...f, id: `made${++count}`, name: f.name, custom: true, up: null, gm: f.gm * scale, r: f.r ? sizeFor(f, scale) : 1, seed: 40 + count * 7.3, says: 'You put this here.' }); sizeOf(b); b.pos.copy(where); b.vel = V3(); if (GAS.has(b.look) && b.gm > JUP_GM * 13) { b.name = 'Brown dwarf'; b.says = 'Too heavy for a planet, too light to burn like a star.'; }
      if (how === 'throw' && target) { const d = v.copy(target.pos).sub(where), far = d.length(), M = target.gm + b.gm, near = target.r + b.r, meet = Math.max(Math.sqrt(2 * M / near) * 1.05, target.kind === 'star' ? 60 : 18), fast = Math.sqrt(Math.max(meet * meet * .3, meet * meet - 2 * M * (1 / near - 1 / far))); b.vel.copy(d).divideScalar(far).multiplyScalar(fast).add(target.vel ?? V3()); }
      else if (how === 'orbit') { let best = null, pull = 0; for (const o of bodies.values()) { if (o.dead || o === b || !(o.gm > b.gm * .5 || o.kind === 'star' && o.gm > 0 && (b.kind === 'star' || b.kind === 'hole'))) continue; const q = o.gm / Math.max(1, w.copy(o.pos).sub(where).lengthSq()), hill = o.kind === 'star' || o.kind === 'hole' ? Infinity : o.pos.distanceTo(bodies.get('sun').pos) * Math.cbrt(o.gm / SUN_GM / 3) * .5; if (w.length() < hill && (q > pull || hill < Infinity)) { best = o; pull = hill < Infinity ? Infinity : q; } } if (best) { const d = v.copy(where).sub(best.pos), s = Math.sqrt((best.gm + b.gm) / d.length()); w.set(0, 1, 0).cross(d); if (w.lengthSq() < 1e-6 * d.lengthSq()) w.set(1, 0, 0); b.vel.copy(w.normalize().multiplyScalar(s)).add(best.vel ?? V3()); b.around = best; } }
      const i = put(b); if (i < 0) return null; b.gift = kind; return b;
    },
    weigh(b, gm) { begin(); const was = b.gm; b.gm = gm; sizeOf(b, was); weighed(b); if (b.id !== 'sun') for (const m of moonsOf(b)) loosen(m); },
    remove(b) { begin(); for (const m of moonsOf(b)) loosen(m); g.remove(b); b.dead = true; onGone(b); }, nova,
    /* moves everything on. Returns the seconds that were really managed */
    step(seconds, dt) {
      for (const n of novas) ending(n, dt, seconds);
      if (!on || !seconds) return seconds; const start = performance.now(); let left = seconds, done = 0; do { const d = g.advance(left, 4); done += d; left -= d; } while (Math.abs(left) > 1e-6 && performance.now() - start < 5 && g.n); lagging = Math.abs(left) > Math.abs(seconds) * .1 ? lagging + dt : Math.max(0, lagging - dt * 2); if (lagging > .7) { lagging = 0; slow(); }
      for (let i = 0; i < g.n; i++) { const b = g.tag[i], k = i * 3; b.pos.set(g.x[k], g.x[k + 1], g.x[k + 2]); b.vel.set(g.v[k], g.v[k + 1], g.v[k + 2]); }
      /* moons follow their tables until something else pulls at them with more than half a hundredth of their planet's pull. Then they are on their own */
      if ((checked += dt) > .15) { checked = 0; const sun = bodies.get('sun'); for (const p of bodies.values()) if (!p.dead && p.up === 'sun') { const own = moonsOf(p); if (!own.length) continue; let tide = 0; for (let i = 0; i < g.n; i++) { const x = g.tag[i]; if (x === p || x.id === 'moon') continue; const d = x.pos.distanceTo(p.pos), extra = x === sun ? Math.max(0, g.m[i] / d ** 3 - SUN_GM / (p.far0 ??= d) ** 3) : g.m[i] / d ** 3; tide = Math.max(tide, extra); } for (const m of own) { const a = m.rel.length(); if (2 * tide * a ** 3 > .005 * p.gm) loosen(m); } } }
      return done;
    },
    /* everything that is no longer as nature made it, as plain numbers. Nothing while a star is just ending: that takes only some seconds */
    keep() {
      if (!on) return null; if ([...bodies.values()].some(b => b.going)) return undefined; const out = [];
      for (const b of bodies.values()) { const i = g.find(b), o = { id: b.id }; if (b.custom) Object.assign(o, { gift: b.gift, seed: b.seed, says: b.says }); for (const k of KEPT) if (b[k] !== undefined && b[k] !== null && b[k] !== false) o[k] = b[k]; if (i >= 0) { o.p = Array.from(g.x.slice(i * 3, i * 3 + 3)); o.v = Array.from(g.v.slice(i * 3, i * 3 + 3)); } out.push(o); } return { count, list: out };
    },
    /* the same again. The bodies have to stand at their usual places for that day before */
    restore(d) {
      const all = d.list.filter(o => bodies.has(o.id) || GIFTS[o.gift]); begin(); g.clear(); count = Math.max(count, d.count | 0);
      for (const o of all) { const b = bodies.get(o.id) ?? make({ ...GIFTS[o.gift], id: o.id, custom: true, up: null, gm: o.gm, r: o.r, seed: o.seed, says: o.says, name: o.name, gift: o.gift }); for (const k of KEPT) if (o[k] !== undefined) b[k] = o[k]; if (o.p?.every(Number.isFinite) && o.v?.every(Number.isFinite)) { b.pos.fromArray(o.p); b.vel = V3().fromArray(o.v); } }
      for (const o of all) { const b = bodies.get(o.id); if (o.p && !b.dead) put(b); else if (b.dead) onGone(b); }
    },
    undo() { on = false; g.clear(); novas.length = 0; for (const b of [...bodies.values()]) { if (b.custom) { bodies.delete(b.id); onGone(b, true); continue; } b.dead = b.loose = b.ember = b.dwarf = b.giant = false; b.going = null; b.made = null; b.far0 = undefined; if (b.gm0 !== undefined) b.gm = b.gm0; b.reset?.(); } },
  };
}
