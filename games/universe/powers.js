/* Playing with the Solar System. The first change hands every heavy body from the tables over to real gravity; "Put everything back" returns it. */
import * as THREE from 'three';
import { createGravity } from './gravity.js';
import { AU, SUN_GM, EARTH_GM, JUP_GM, C } from './facts.js';
const V3 = (...a) => new THREE.Vector3(...a), DAY = 86400, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const suns = gm => gm / SUN_GM, holeR = gm => 2 * gm / (C * C);
/* what a normal star of this weight is like */
export const starOf = m => ({ r: 695700 * (m < 1 ? m ** .8 : m ** .57), temp: clamp(5772 * m ** (m < 1 ? .62 : .54), 2600, 42000), light: m < .43 ? .23 * m ** 2.3 : m < 2 ? m ** 4 : 1.4 * m ** 3.5 });
export const GIFTS = {
  rocky: { name: 'Rocky planet', kind: 'planet', gm: EARTH_GM, r: 6371, look: 'desert', word: 'As heavy as the Earth' }, living: { name: 'Second Earth', kind: 'planet', gm: EARTH_GM, r: 6371, look: 'living', air: [.013, [.40, .62, 1], [.4, .7, 1], .42], word: 'With seas and air' }, giant: { name: 'Gas giant', kind: 'planet', gm: JUP_GM * 1.4, r: 71000, look: 'bluegiant', air: [.008, [.5, .65, .95], [.6, .8, 1], .5], word: '450 Earths' },
  rock: { name: 'Asteroid', kind: 'rock', gm: 4.5, r: 150, look: 'rubble', shape: [1.25, .8, .95], tint: [.42, .36, .31], word: '300 km wide' }, red: { name: 'Red dwarf star', kind: 'star', gm: SUN_GM * .3, word: 'A third of the Sun' }, blue: { name: 'Blue star', kind: 'star', gm: SUN_GM * 9, word: 'Nine Suns' }, hole: { name: 'Black hole', kind: 'hole', gm: SUN_GM * 10, word: 'Ten Suns, 59 km wide' },
};
export function createPowers({ bodies, make, relAt, days, onImpact, onGone, onSwallow, say, slow }) {
  const g = createGravity(hit), v = V3(), w = V3(); let on = false, count = 0, checked = 0, lagging = 0; const novas = [];
  const speedOf = b => { const h = .002, t = days(), a = relAt(b.id, t + h, V3()).sub(relAt(b.id, t - h, w)).divideScalar(2 * h * DAY); return a; };
  const heavy = b => b.r > 300 || b.kind === 'star' || b.kind === 'hole' ? b.gm : 0;
  const free = b => !b.up || b.up === 'sun' || b.id === 'moon' || b.loose || b.custom;
  function begin() { if (on) return; on = true; g.clear(); for (const b of bodies.values()) if (free(b)) { b.vel = b.id === 'sun' ? V3() : speedOf(b); if (b.up && b.up !== 'sun') b.vel.add(speedOf(bodies.get(b.up))); b.gm0 = b.gm; g.add(b, b.pos, b.vel, heavy(b), b.kind === 'hole' ? b.r * 3 : b.r); } let M = 0; const p = [0, 0, 0]; for (let i = 0; i < g.n; i++) { M += g.m[i]; for (let k = 0; k < 3; k++) p[k] += g.m[i] * g.v[i * 3 + k]; } for (let i = 0; i < g.n; i++) { for (let k = 0; k < 3; k++) g.v[i * 3 + k] -= p[k] / M; g.tag[i].vel.set(g.v[i * 3], g.v[i * 3 + 1], g.v[i * 3 + 2]); } }
  function loosen(b) { if (!on || b.loose || b.dead || g.find(b) >= 0) return; const up = bodies.get(b.up); b.vel = speedOf(b); if (up?.vel) b.vel.add(up.vel); b.loose = true; b.gm0 = b.gm; if (g.add(b, b.pos, b.vel, heavy(b), b.r) < 0) { b.dead = true; onGone(b); } }
  const moonsOf = b => [...bodies.values()].filter(m => m.up === b.id && m.id !== 'moon' && !m.dead && !m.loose && b.id !== 'sun');
  function sizeOf(b) { if (b.kind === 'hole') b.r = holeR(b.gm); else if (b.kind === 'star') { const s = starOf(suns(b.gm)); if (!b.ember) { b.r = s.r; b.temp = b.id === 'sun' && Math.abs(suns(b.gm) - 1) < .001 ? 5772 : s.temp; b.light = s.light; } } const i = g.find(b); if (i >= 0) g.r[i] = b.kind === 'hole' ? b.r * 3 : b.r; }
  function hit(o) {
    let a = o.big, b = o.small; const away = V3(...o.away), rel = V3(...o.rel); if (b.kind === 'hole' && a.kind !== 'hole') { /* the hole wins, whatever the scales say */ const k = g.find(a); [a, b] = [b, a]; g.tag[k] = a; away.negate(); rel.negate(); }
    for (const m of moonsOf(b)) loosen(m); b.dead = true; const before = a.r, ratio = o.mSmall / Math.max(o.mBig, 1e-9); a.gm = o.mBig + o.mSmall || a.gm;
    if (a.kind === 'star' || a.kind === 'hole') { sizeOf(a); onSwallow(a, b, away, rel, ratio); return a.kind === 'hole' ? a.r * 3 : a.r; }
    if (ratio > 1e-4) a.r = Math.cbrt(a.r ** 3 + b.r ** 3 * .92); onImpact(a, b, away, rel, ratio, before); return a.r;
  }
  return {
    g, novas, get on() { return on; }, begin, get lagging() { return lagging; },
    /* where: from the Sun in km. how: 'orbit' | 'still' | 'throw' (at `target`) */
    give(kind, where, how, target, scale = 1) {
      begin(); if (g.n >= 70) { say('That is as many as fit. Put everything back to start again.'); return null; } const f = GIFTS[kind], b = make({ ...f, id: `made${++count}`, name: f.name, custom: true, up: null, gm: f.gm * scale, r: f.r ? f.r * Math.cbrt(scale) : 1, seed: 40 + count * 7.3, says: 'You put this here.' }); sizeOf(b); b.pos.copy(where); b.vel = V3();
      if (how === 'throw' && target) { const d = v.copy(target.pos).sub(where), far = d.length(), fast = Math.max(Math.sqrt(2 * (target.gm + b.gm) / (target.r + b.r)) * 1.05, target.kind === 'star' ? 60 : 18), T = far / fast; b.vel.copy(d).divideScalar(far).multiplyScalar(fast * .8).add(target.vel ?? V3()); void T; }
      else if (how === 'orbit') { let best = null, pull = 0; for (const o of bodies.values()) { if (o.dead || o === b || !(o.gm > b.gm * .5)) continue; const q = o.gm / Math.max(1, w.copy(o.pos).sub(where).lengthSq()), hill = o.kind === 'star' || o.kind === 'hole' ? Infinity : o.pos.distanceTo(bodies.get('sun').pos) * Math.cbrt(o.gm / SUN_GM / 3) * .5; if (w.length() < hill && (q > pull || hill < Infinity)) { best = o; pull = hill < Infinity ? Infinity : q; } } if (best) { const d = v.copy(where).sub(best.pos), s = Math.sqrt((best.gm + b.gm) / d.length()); w.set(0, 1, 0).cross(d); if (w.lengthSq() < 1e-6 * d.lengthSq()) w.set(1, 0, 0); b.vel.copy(w.normalize().multiplyScalar(s)).add(best.vel ?? V3()); b.around = best; } }
      const i = g.add(b, b.pos, b.vel, heavy(b), b.kind === 'hole' ? b.r * 3 : b.r); if (i < 0) return null; return b;
    },
    weigh(b, gm) { begin(); b.gm = gm; const i = g.find(b); if (i >= 0) g.m[i] = gm; sizeOf(b); if (b.id !== 'sun') for (const m of moonsOf(b)) loosen(m); },
    remove(b) { begin(); for (const m of moonsOf(b)) loosen(m); g.remove(b); b.dead = true; onGone(b); },
    nova(b, own) { if (own) { begin(); g.remove(b); } const n = { b, at: b.pos.clone(), age: 0, wait: 1.7, gone: false, own, gm: b.gm, r0: b.r, hot: new Set() }; novas.push(n); b.going = n; return n; },
    /* moves everything on. Returns the seconds that were really managed */
    step(seconds, dt) {
      for (const n of novas) { if (n.wait > 0) { n.wait -= dt; n.b.r = n.r0 * (1 - .35 * clamp(1 - n.wait / 1.7, 0, 1)); if (n.wait <= 0) { n.gone = true; const b = n.b; b.going = null; b.r0 ??= n.r0; if (n.gm > SUN_GM * 18) { b.was ??= { kind: b.kind, name: b.name }; b.kind = 'hole'; b.gm = n.gm * .3; b.r = holeR(b.gm); b.made = 'a black hole'; } else { b.ember = true; b.r = 12; b.temp = 42000; b.light = .02; b.gm = n.gm * .55; b.made = 'a neutron star'; } if (n.own) g.add(b, b.pos, b.vel ?? V3(), b.gm, b.kind === 'hole' ? b.r * 3 : 800); n.flash = 1; } } else n.age += Math.abs(seconds); n.R = n.r0 + n.age * 12000; }
      if (!on || !seconds) return seconds; const start = performance.now(); let left = seconds, done = 0; do { const d = g.advance(left, 60); done += d; left -= d; } while (Math.abs(left) > 1e-6 && performance.now() - start < 5); lagging = Math.abs(left) > Math.abs(seconds) * .1 ? lagging + dt : Math.max(0, lagging - dt * 2); if (lagging > .7) { lagging = 0; slow(); }
      for (let i = 0; i < g.n; i++) { const b = g.tag[i], k = i * 3; b.pos.set(g.x[k], g.x[k + 1], g.x[k + 2]); b.vel.set(g.v[k], g.v[k + 1], g.v[k + 2]); }
      if ((checked += dt) > .2) { checked = 0; const big = [...bodies.values()].filter(b => !b.dead && (b.custom || b.loose) && b.gm > 1e4); for (const x of big) for (const p of bodies.values()) if (!p.dead && p !== x && p.up === 'sun') { const d = x.pos.distanceTo(p.pos); if (d > 4e8) continue; for (const m of moonsOf(p)) { const a = m.rel.length(); if (2 * x.gm * a / d ** 3 > .12 * p.gm / (a * a) || d < a * 1.5) loosen(m); } }
        /* what comes too close to a black hole or a small dead star is pulled to pieces */
        for (const h of bodies.values()) if (!h.dead && (h.kind === 'hole' || h.ember) && g.find(h) >= 0) for (const b of [...bodies.values()]) { if (b.dead || b === h || b.kind === 'star' || b.kind === 'hole' || g.find(b) < 0) continue; const d = b.pos.distanceTo(h.pos); if (d < b.r * Math.cbrt(2 * h.gm / Math.max(b.gm, 1e-9)) * 1.1) { v.copy(b.pos).sub(h.pos); w.copy(b.vel).sub(h.vel); for (const m of moonsOf(b)) loosen(m); g.remove(b); b.dead = true; h.gm += b.gm; const i = g.find(h); g.m[i] = h.gm; if (h.kind === 'hole') sizeOf(h); onSwallow(h, b, v.clone(), w.clone(), 0, true); } } }
      return done;
    },
    undo() { on = false; g.clear(); novas.length = 0; for (const b of [...bodies.values()]) { if (b.custom) { bodies.delete(b.id); onGone(b, true); continue; } b.dead = b.loose = b.ember = false; b.going = null; b.made = null; if (b.gm0 !== undefined) b.gm = b.gm0; b.reset?.(); } },
  };
}
