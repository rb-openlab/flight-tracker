/* Childhood, lived in the street from the first day: the pram and whoever pushes it, crawling, the first steps, first words,
   a parent who keeps up with you, and the friends, brothers, sisters and children of your own that you can play with.
   The rules of a life are in ../lives; this file is what your hands and feet do before you are grown. */
import * as THREE from 'three';
import { V, rad, clamp, distance, bearing } from '../earth.js';
import { createPerson, atAge, kinLook, tallAt } from '../people.js';
import { createBike } from '../bikes.js'; import { giveBody } from '../body.js';
import { hash, dice } from '../lives/life.js';
import { ROAD } from '../geo.js';

const SOOTHE = ['There, there.', 'I am here.', 'Shh. All good.', 'What is it, little one?'], MILK = ['You were hungry.', 'There. Better?', 'All of it? All of it.'], GLAD = ['Look at that smile!', 'Again? Again!', 'You like that.', 'Who is so funny?'], UP = ['Up you get.', 'So close!', 'Again? Come on.', 'That was three whole steps.'], BACK = ['Come back here!', 'Wait for me!', 'Not so far!'], HAND = ['Give me your hand.', 'Stop at the road.', 'Look left. Look right.'];
const CHAT = ['Did you do the maths?', 'My brother says there is a ghost in that house.', 'I am never getting married.', 'Do you want half of this?', 'We should have a band.', 'I saw you yesterday. You did not see me.', 'What do you want to be?', 'I am not going home yet.'];
/* what a small child sees, and the word for it */
const WORD = { tree: 'tree', lamp: 'light', car: 'car', bus: 'bus', bike: 'bike', person: 'hello', parent: '', house: 'house', shop: 'shop', sky: 'sky', moon: 'moon', ball: 'ball', water: 'water' };
const pick = a => a[Math.floor(Math.random() * a.length)], north = m => m / 111195, east = (m, lat) => m / (111195 * Math.cos(lat * rad)), step = (o, dir, d) => ({ lat: o.lat + north(Math.cos(dir * rad) * d), lon: o.lon + east(Math.sin(dir * rad) * d, o.lat) }), off = (a, b) => ((a - b + 540) % 360) - 180;

export function createChild(c) {
  const { E, p, cam, keys, stick, set, $, esc, toast, sound, stand, at3 } = c, actors = new Map(); let pram = null, S = null, T = null, nextSync = 0, busy = false, shown = '', voiceAt = 0, handAt = 0, farAt = 0, hungryAt = 0, roll = 0, bob = 0, dir = 0;
  const vita = () => c.vita(), P = () => set.path, G = () => vita().life, m = () => P()?.m ?? 999, on = () => vita().on && !P().dead && m() < 216;
  const stage = () => { if (!on()) return ''; const M = m(), Q = P(); if (M >= 15) Q.walks = true; return M < 9 ? 'pram' : !Q.walks ? S ? 'steps' : 'crawl' : M < 24 ? 'toddle' : M < 72 ? 'small' : M < 144 ? 'kid' : 'teen'; }, eyes = () => /pram|crawl|steps|toddle/.test(stage()), size = () => tallAt(m() / 12, P().sex, set.look.height ?? 1.75);

  /* ───── Who is out here with you ───── */
  const carers = () => { const l = P().kin.filter(k => /^(mother|father)$/.test(k.role) && k.alive); return l.length ? l : [{ id: `${P().seed}|aunt`, first: 'Auntie', role: 'aunt', sex: 'f', d: 40 }]; }, carer = () => { const l = carers(); return l[Math.floor(m()) % l.length]; };
  /* one face for life: the brother of four, the friend of twelve and the mother of sixty are who they always were */
  const at_ = (k, age) => atAge({ ...(set.folk[k.id]?.look ?? kinLook(P().spec.kind, k.sex, dice(hash(k.id + '/face')))), height: k.sex === 'f' ? 1.66 : 1.78 }, k.sex, age, dice(hash(`${k.id}/look${Math.floor(age / 3)}`)));
  const grown = k => at_(k, m() / 12 + (k.d ?? 30)), young = k => at_(k, k.age);
  function pals() { const Q = P(), age = m() / 12; Q.pals ??= []; const most = age < 3 ? 0 : age < 6 ? 1 : age < 12 ? 2 : 3; while (Q.pals.length < most) { const i = Q.pals.length, r = dice(hash(`${Q.seed}/pal${i}`)), sex = r() < .5 ? 'f' : 'm'; Q.pals.push({ id: `${Q.seed}|pal${i}`, sex, first: G().name(sex), d: Math.round(r() * 2 - 1), bond: 42 }); } return Q.pals.map(q => ({ ...q, age: clamp(age + q.d, 3, 17), of: q, rel: 'Your friend' })); }
  /* children who may be around: brothers and sisters, friends, and later your own */
  function company() {
    if (!vita().on || P().dead || eyes()) return []; const Q = P(), age = m() / 12, h = c.hour(); if (h < 7 || h > 20.5) return []; const home = Q.home?.lat && distance(Q.home, p) < 220, l = [];
    if (home) for (const k of Q.kids) if (k.m >= 36 && k.m < 216) l.push({ id: k.id ?? `${Q.seed}|${k.first}`, sex: k.sex, first: k.first, age: k.m / 12, of: k, rel: k.sex === 'f' ? 'Your daughter' : 'Your son' });
    if (home) for (const k of Q.kin) if (/sister|brother/.test(k.role) && k.alive && age + k.d >= 3 && age + k.d < 18) l.push({ id: k.id, sex: k.sex, first: k.first, age: age + k.d, of: k, rel: 'Your ' + k.role }); if (age < 18) l.push(...pals()); return l.slice(0, E.small ? 2 : 3);
  }
  function actor(k, look, at, role) {
    const a = { id: k.id, who: null, k, role, lat: at.lat, lon: at.lon, face: at.face ?? p.face, v: 0, speed: 0, dodge: 0, body: null, still: 'idle', late: 0 }; actors.set(k.id, a);
    c.soon(createPerson(look, { lite: E.small, fine: true })).then(b => { if (actors.get(k.id) !== a) { b.dispose(); return; } a.body = b; a.sense = giveBody(E, b, E.groundAt); E.scene.add(b.root); }).catch(e => { console.warn('Family', e.message); if (actors.get(k.id) === a) actors.delete(k.id); }); return a;
  }
  /* grown-ups of your own you can talk to, once you can talk */
  const talkers = () => eyes() ? [] : [...actors.values()].filter(a => { if (a.role !== 'carer' || !a.body || !set.folk[a.id]) return false; a.who ??= { spec: set.folk[a.id].spec, look: set.folk[a.id].look }; a.far = distance(a, p); return true; });
  const drop = id => { const a = actors.get(id); if (!a) return; actors.delete(id); if (T?.a === a) T = null; if (a.body) { E.remove(a.body.root); a.body.dispose(); } }, park = () => { if (pram) { E.remove(pram.bike.root); pram.bike.dispose(); pram = null; } }, clear = () => { for (const id of [...actors.keys()]) drop(id); park(); S = T = null; };
  function cart() { if (pram) return; const r = dice(hash(P().seed + '/pram')), [a, b] = [['#23405a', '#1b2f43'], ['#5b2230', '#3f1822'], ['#2f4a3a', '#20362a'], ['#8d8a80', '#4b4a46']][Math.floor(r() * 4)], bike = createBike('pram', a, { top: b }); pram = { lat: p.lat, lon: p.lon, face: p.face, speed: 0, dodge: 0, stop: 1.2, bike, r: null }; E.scene.add(bike.root); }

  /* who should be there now; looked at twice a second */
  function sync() {
    const birth = c.mode() === 'birth', st = stage(), want = new Map(); if (!vita().on || P().dead || c.away()) { if (actors.size || pram) clear(); return; }
    if (st) { if (birth ? eyes() : m() < 72) for (const k of birth ? carers().slice(0, 2) : [carer()]) want.set(k.id, () => actor(k, grown(k), step(p, p.face + 180, st === 'pram' ? 1 : 2.4), 'carer')); if (st === 'pram' || (birth && eyes())) cart(); else park(); } else park();
    if (!birth && !c.driving()) for (const k of company()) want.set(k.id, () => { const at = step(p, Math.random() * 360, 13 + Math.random() * 9), n = c.nearLine(at), a = actor(k, young(k), at, 'young'); if (n) { Object.assign(a, n); a.lat = undefined; } return a; });
    for (const id of [...actors.keys()]) if (!want.has(id)) drop(id); for (const o of c.crowd()) if (want.has(o.who?.spec.id) && !o.talk) o.off = true; for (const [id, make] of want) if (!actors.has(id)) make();
  }
  const mum = () => [...actors.values()].find(a => a.role === 'carer'), say = (a, t, ms) => { if (a?.lat) c.folk().bark(a, t, ms ?? 1800 + t.length * 50); };

  /* ───── How they move ───── */
  function walk(a, to, speed, dt, stop = .1) {
    const d = distance(a, to), want = d < stop ? 0 : Math.min(speed, (d - stop) * 2.2); a.v += clamp(want - a.v, -5 * dt, 3 * dt); if (d > stop * .5 && want > .05) a.face = (a.face + clamp(off(bearing(a, to), a.face), -340 * dt, 340 * dt) + 360) % 360;
    if (a.v > .02) { const n = step(a, a.face, Math.min(a.v * dt, d)); a.lat = n.lat; a.lon = n.lon; a.h = E.groundAt(a.lat, a.lon); c.walls(a, .3); } return d;
  }
  const turnTo = (a, at, dt) => { a.face = (a.face + clamp(off(bearing(a, at), a.face), -200 * dt, 200 * dt) + 360) % 360; };
  function show(a, dt) {
    if (!a.body || !a.lat) return; const b = a.body, h = E.groundAt(a.lat, a.lon), s = a.sense, moves = a.v > .15, clip = moves ? a.v > 2.1 * b.body.scale.y ? 'run' : 'walk' : a.still; stand(b.root, a.lat, a.lon, h, a.face); b.play(clip, { fade: .3 }); b.rate(moves ? clamp(a.v / (b.stride[clip] * b.body.scale.y), .35, 2) : 1); s.h = h; s.speed = a.v; s.wide = a.still !== 'sit'; b.root.visible = true; b.update(dt, distance(a, p) < 16);
  }
  /* eyes of somebody who looks at you, wherever your head is */
  const face = () => at3(p.lat, p.lon, p.h + eye().h);

  /* ───── The pram ───── */
  function roam(dt) {
    const q = pram, f0 = q.face, a = mum(); if (!q.r) { const n = c.nearLine(q); if (n) { Object.assign(q, n); settle(q); } } q.stop = Math.max(0, q.stop - dt); const home = P().home; if (q.r && home?.lat && !(q.turned > 0) && distance(q, home) > 320) { q.back = !q.back; q.r = { ...q.r, off: -q.r.off }; q.t = 1 - q.t; q.turned = 60; } q.turned = Math.max(0, (q.turned ?? 0) - dt);
    q.speed += clamp((q.stop > 0 || !a?.body || !q.r ? 0 : 1.02) - q.speed, -1.6 * dt, .7 * dt); const was = { lat: q.lat, lon: q.lon }; if (q.speed > .03) c.follow(q, dt); const gone = Math.min(1, distance(was, q)); dir = off(q.face, f0); cam.yaw = (cam.yaw + dir + 360) % 360; Object.assign(p, { lat: q.lat, lon: q.lon, face: q.face, speed: q.speed, floor: true, vy: 0, swim: false, busy: 0 }); p.h = p.ground = E.groundAt(p.lat, p.lon); set.pass.walked += gone; q.bike.roll(gone, clamp(-dir * .2, -.3, .3));
    p.step += gone; if (p.step > .72) { p.step %= .72; sound.footstep('street', { run: false, wet: E.uniforms.wetness.value }); } push(a, dt);
  }
  /* whoever pushes needs room behind the pram: roll on along the pavement until there is some */
  function settle(q) { const v = q.speed; q.speed = 1; for (let k = 0; k < 90 && Math.min(c.free(q, q.face + 180), c.free(q, q.face)) < 1.6; k++) c.follow(q, .35); q.speed = v; cam.yaw = (q.face + 180) % 360; }
  /* the pram on its slope, and both hands of whoever pushes it on the bar */
  function push(a, dt) {
    const q = pram, front = step(q, q.face, .4), back = step(q, q.face + 180, .4), tilt = -Math.atan2(E.groundAt(front.lat, front.lon) - E.groundAt(back.lat, back.lon), .8); stand(q.bike.root, q.lat, q.lon, E.groundAt(q.lat, q.lon), q.face, clamp(tilt, -.3, .3)); q.bike.root.visible = true;
    if (!a) return; a.near = (a.near ?? 0) + ((q.lean > 0 ? 1 : 0) - (a.near ?? 0)) * Math.min(1, dt * 3); q.lean = Math.max(0, (q.lean ?? 0) - dt); Object.assign(a, step(q, q.face + 180, 1.02 - a.near * .1)); a.face = q.face; a.v = q.speed; if (!a.sense) return; const h = E.groundAt(q.lat, q.lon) + 1.05, bar = k => { const o = step(step(q, q.face + 180, .73), q.face + 90, k * .16); return at3(o.lat, o.lon, h); }; a.sense.grab = [bar(-1), bar(1)]; a.sense.look = q.lean > 0 || (performance.now() / 1000) % 9 < 4 ? face() : null;
  }

  /* ───── The first steps ───── */
  function begin() { const a = mum(); if (!a) return; const d = c.open(p.face); S = { t: 0, tries: P().falls ?? 0, b: 0, vb: 0, down: 0, goal: step(p, d, 3.4), from: { lat: p.lat, lon: p.lon } }; p.face = d; cam.yaw = d; cam.pitch = -6; p.speed = 0; say(a, `Come to ${a.k.role === 'mother' ? 'Mama' : a.k.role === 'father' ? 'Papa' : a.k.first}!`); toast(c.coarse ? 'Push the pad forward to walk. Lean left and right to keep your balance' : 'Hold W to walk. A and D keep your balance', 6000); }
  function totter(dt) {
    const a = mum(), K = (...k) => k.some(x => keys.has(x)); S.t += dt; if (a) p.face = (p.face + clamp(off(bearing(p, a), p.face), -90 * dt, 90 * dt) + 360) % 360;
    if (S.down > 0) { S.down -= dt; p.speed = 0; if (S.down <= 0) { S.b = S.vb = 0; } return; }
    const go = stick.on ? clamp(-stick.y) : K('KeyW', 'ArrowUp') ? 1 : 0, hold = stick.on ? stick.x : (K('KeyD', 'ArrowRight') ? 1 : 0) - (K('KeyA', 'ArrowLeft') ? 1 : 0), ease = Math.min(1, S.tries * .16); p.speed += clamp(go * .5 - p.speed, -2 * dt, .8 * dt);
    /* a body that has not learned to stand is a stick balanced on its end: the further it leans, the faster it goes. Every fall teaches it a little */
    S.vb += (S.b * (3.2 - ease * 1.6) + (Math.sin(S.t * 2.3) + Math.sin(S.t * 3.7 + 1)) * (.75 - ease * .35) * (p.speed > .1 ? 1 : .35) + hold * 5.4 - S.vb * 1.3) * dt; S.b += S.vb * dt; roll = S.b * .3;
    if (p.speed > .02) { const n = step(p, p.face, p.speed * dt); p.lat = n.lat; p.lon = n.lon; c.walls(p, .2); p.step += p.speed * dt; if (p.step > .24) { p.step = 0; sound.footstep('street', { run: false, wet: 0 }); } } p.h = p.ground = E.groundAt(p.lat, p.lon);
    if (Math.abs(S.b) > 1) { S.down = 1.5; S.tries++; P().falls = S.tries; sound.thump(.14, 110); set.needs.fun = clamp(set.needs.fun - 4, 0, 100); say(a, pick(UP)); return; }
    if (a && a.v < .1 && distance(a, S.goal) < .5 && distance(p, a) < .85) { const Q = P(), at = set.at.street ?? set.at.town; Q.walks = true; Q.seen.steps = Q.m; S = null; roll = 0; sound.voice('laugh'); sound.ping(990, .5); G().add('happy', 8); G().add('health', 3); bond(a, 6); vita().story(`Your first steps, to ${a.k.first}${at ? `, on ${at}` : ''}.`); say(a, 'You did it! You did it!'); toast('Your first steps. Nobody will carry you for much longer', 6000); shown = ''; c.keep(); }
  }
  const bond = (a, v) => { const k = a?.k?.of ?? a?.k; if (k?.bond !== undefined) k.bond = clamp(k.bond + v, 0, 100); const K = set.folk[a?.k?.id]; if (K) K.trust = clamp(K.trust + v, -100, 100); };

  /* ───── What a baby can do ───── */
  const DO = {
    cry() {
      const N = set.needs, a = mum(); sound.voice('cry'); if (!a) return; if (pram) { pram.stop = 4.5; pram.lean = 4; } else a.call = 7; setTimeout(() => { if (!on()) return; const least = Math.min(N.food, N.energy, N.fun); if (N.food < 62 && N.food <= least + 25) { N.food = N.water = 100; say(a, pick(MILK)); toast('Milk. The best thing there is'); } else if (N.energy < 30 && N.energy === least) { say(a, 'Somebody is tired.'); toast('You are tired. Sleep'); } else { N.fun = clamp(N.fun + 34, 0, 100); say(a, pick(SOOTHE)); } bond(a, .6); c.hud(); }, 1500);
    },
    laugh() { const a = mum(); sound.voice('laugh'); set.needs.fun = clamp(set.needs.fun + 16, 0, 100); G().add('happy', .5); bond(a, .8); if (pram) pram.lean = 2.4; if (Math.random() < .6) say(a, pick(GLAD)); c.hud(); },
    reach() {
      const o = seen(), a = mum(), Q = P(), W = Q.words ??= {}; if (!o) { toast('Nothing there. Look at something'); return; } const w = o.say, first = !W[w], speaks = m() >= 10; W[w] = (W[w] ?? 0) + 1; if (pram) { pram.stop = Math.max(pram.stop, 3); pram.lean = 2; } const n = Object.keys(W).length;
      if (first) { G().add('smart', 1); set.needs.fun = clamp(set.needs.fun + 14, 0, 100); }
      if (speaks && !Q.spoke) { Q.spoke = w; Q.seen.word = Q.m; G().add('smart', 3); bond(a, 5); vita().story(`Your first word was "${w}".`); sound.ping(1180, .5); say(a, `Did you hear that? "${w}"!`); toast(`Your first word: ${w}`, 5000); }
      else if (speaks) { say(a, first ? `Yes! ${w[0].toUpperCase() + w.slice(1)}!` : pick(['Yes, still there.', 'That is right.', 'You know that one.'])); toast(`"${w}". You can say ${n} ${n === 1 ? 'word' : 'words'}`); } else { say(a, o.kind === 'parent' ? `Yes, that is me. ${w}.` : `That is ${/^(sky|water|moon|sun)$/.test(w) ? 'the' : /^[aeiou]/.test(w) ? 'an' : 'a'} ${w === 'hello' ? 'person. Say hello' : w}.`); if (first) toast(`${w[0].toUpperCase() + w.slice(1)}. You know ${n} ${n === 1 ? 'thing' : 'things'} now`); } c.hud(); c.keep();
    },
    sleep() { if (busy) return; busy = true; S = null; c.fade('Sleeping', 1700); setTimeout(() => { busy = false; if (!on()) return; const old = stage(); vita().pass(1); Object.assign(set.needs, { food: 58, water: 58, energy: 100, fun: 72 }); reset(); if (P().ask) vita().show(); else if (stage() !== old) tell(); c.hud(); }, 900); },
  };
  /* the thing nearest to the middle of what you look at */
  function seen() {
    const list = [], from = face(), up = from.clone().normalize(), add = (kind, lat, lon, h, reach, word) => { const d = distance(p, { lat, lon }); if (d > reach) return; const v = at3(lat, lon, h).sub(from), a = view.angleTo(v) / rad, wide = Math.max(11, Math.atan2(1.4, d) / rad); if (a < wide) list.push({ kind, say: word ?? WORD[kind], a: a + d * .05 }); }, view = c.view(), a = mum();
    if (a?.lat) add('parent', a.lat, a.lon, E.groundAt(a.lat, a.lon) + 1.45, 12, a.k.role === 'mother' ? 'mama' : a.k.role === 'father' ? 'papa' : 'auntie'); for (const o of [...c.cars(), ...c.parked()]) if (o.lat && o.body) add(o.id === 'bus' ? 'bus' : o.two ? 'bike' : 'car', o.lat, o.lon, E.groundAt(o.lat, o.lon) + .8, 45); for (const o of c.crowd()) if (o.lat && o.body) add('person', o.lat, o.lon, E.groundAt(o.lat, o.lon) + 1.4, 22); for (const o of actors.values()) if (o.role === 'young' && o.lat) add('person', o.lat, o.lon, E.groundAt(o.lat, o.lon) + 1, 20, o.k.first);
    for (const o of c.posts()) if (o.kind !== 'pole') add(o.kind === 'tree' ? 'tree' : 'lamp', o.lat, o.lon, o.h + (o.kind === 'tree' ? 3.4 : 4), 34); for (const o of c.pois()) if (o.act && !/ride|home|work|drink|club|casino/.test(o.act)) add('shop', o.lat, o.lon, o.h + 2.4, 24); list.sort((x, y) => x.a - y.a); if (list[0]) return list[0];
    const tilt = 90 - view.angleTo(up) / rad; if (tilt > 24) return (E.info().day ?? 1) < .3 ? { kind: 'moon', say: 'moon' } : { kind: 'sky', say: 'sky' }; if (c.airTo(cam.yaw, 34) < 33.5) return { kind: 'house', say: 'house' }; return null;
  }

  /* ───── Playing ───── */
  function play(a) {
    if (a.k.age >= 12.5 || (m() >= 150 && m() < 216)) { a.with = performance.now() + 150000; set.needs.fun = clamp(set.needs.fun + 22, 0, 100); bond(a, 4); G().add('happy', 1.5); say(a, pick(CHAT)); toast(`${a.k.first} comes along`); return; }
    T = { a, you: true, left: 70, rest: 1.2, hits: 0, from: { lat: p.lat, lon: p.lon } }; say(a, 'You are it!'); toast(`Tag. Catch ${a.k.first}`); sound.ping(880, .2);
  }
  function tag(a, dt) {
    const d = distance(a, p), top = Math.min(3.6, 1.2 + a.k.age * .24); T.left -= dt; T.rest = Math.max(0, T.rest - dt); if (T.left <= 0 || d > 60) { stop(true); return; }
    if (T.you) { if (T.rest <= 0 && d < .95) { T.you = false; T.rest = 1.8; T.hits++; sound.voice('laugh', .06); sound.ping(990, .15); say(a, 'Now I get you!'); set.needs.fun = clamp(set.needs.fun + 8, 0, 100); return; } if (d < 7) { const away = bearing(p, a), home = distance(a, T.from) > 16 ? bearing(a, T.from) : away + Math.sin(performance.now() / 900) * 55; let to = away + clamp(off(home, away), -100, 100); if (c.free(a, to) < 2) to += 90; walk(a, step(a, to, 5), top, dt); } else { a.v = Math.max(0, a.v - 5 * dt); a.still = 'wave'; turnTo(a, p, dt); } }
    else { a.still = 'idle'; if (T.rest > 0) { a.v = Math.max(0, a.v - 5 * dt); turnTo(a, p, dt); } else { walk(a, p, top * .93, dt, .3); if (distance(a, p) < .85) { T.you = true; T.rest = 1.5; sound.ping(620, .15); say(a, 'Got you!'); } } }
  }
  function stop(done) { const a = T?.a; T = null; if (!a) return; a.still = 'idle'; const n = c.nearLine(a); if (n) Object.assign(a, n); if (!done) return; set.needs.fun = clamp(set.needs.fun + 30, 0, 100); set.needs.energy = clamp(set.needs.energy - 12, 0, 100); G()?.add('happy', 2.5); G()?.add('health', .6); bond(a, 7); say(a, pick(['Same time tomorrow?', 'That does not count.', 'I have to go in. See you!'])); toast(`You and ${a.k.first} are out of breath`); c.hud(); c.keep(); }

  /* ───── Every frame ───── */
  function tick(dt, now) {
    if (now > nextSync) { nextSync = now + 500; sync(); } const birth = c.mode() === 'birth', st = stage(); if (!eyes()) roll = 0; else if (st !== 'steps') roll += (0 - roll) * Math.min(1, dt * 4);
    if (birth) { const f = p.face, l = [...actors.values()]; if (pram) { Object.assign(pram, step(p, f + 90, 0)); pram.face = (f + 62) % 360; pram.speed = 0; push(null, dt); } l.forEach((a, i) => { Object.assign(a, step(step(p, f + 180, .3), f + (i ? 90 : -90), i ? .86 : .82)); a.h = p.h; c.walls(a, .35); a.face = (f + (i ? -16 : 16) + 360) % 360; a.v = 0; if (a.sense) { a.sense.grab = null; const down = (now / 1000 + i * 2.5) % 8 < 3.4; a.sense.look = down && pram ? at3(pram.lat, pram.lon, E.groundAt(pram.lat, pram.lon) + .85) : c.eye(); } show(a, dt); }); return; }
    if (c.mode() !== 'play') { for (const a of actors.values()) { a.v = 0; show(a, dt); } if (pram) push(mum(), dt); return; }
    for (const a of actors.values()) {
      if (a.role === 'carer') { if (pram) { show(a, dt); continue; } if (a.sense) { a.sense.grab = null; a.sense.look = distance(a, p) < 9 ? face() : null; } const d = distance(a, p); if (d > 45) Object.assign(a, step(p, cam.yaw + 180, 4));
        if (S) { walk(a, S.goal, 1.3, dt, .15); if (a.v < .05) { turnTo(a, p, dt); a.still = S.down > 0 ? 'idle' : 'wave'; } show(a, dt); continue; } a.still = 'idle'; a.call = Math.max(0, (a.call ?? 0) - dt); const road = st === 'small' && E.kindAt(p.lat, p.lon) === ROAD, gap = a.call > 0 || road ? .85 : st === 'small' ? 2.6 : 1.9; if (road && now > handAt) { handAt = now + 25000; say(a, pick(HAND)); } if (d > 11 && now > farAt) { farAt = now + 12000; say(a, pick(BACK)); }
        if (a.talk) { a.v = 0; turnTo(a, p, dt); } else { const beside = st === 'small' ? step(p, cam.yaw + (a.side ??= 1) * 82, gap) : p, far = st === 'small' ? distance(a, beside) : d; if (st === 'small' && !(a.v > .2) && far > 2) a.side = Math.abs(off(bearing(p, a), cam.yaw + 90)) < 90 ? 1 : -1; if (far > (st === 'small' ? .7 : gap + .4) || a.v > .2) walk(a, beside, d > 8 ? 4.6 : d > 4 ? 2 : Math.max(1.25, p.speed * 1.1), dt, st === 'small' ? .25 : gap); else { a.v = Math.max(0, a.v - 3 * dt); turnTo(a, p, dt); } } show(a, dt); continue; }
      if (T?.a === a) { tag(a, dt); if (a.sense) a.sense.look = face(); show(a, dt); continue; } const d = a.lat ? distance(a, p) : 0; if (d > 110) { drop(a.id); continue; }
      if (a.with > now) { if (a.sense) a.sense.look = d < 5 ? face() : null; a.still = 'idle'; if (d > 1.5 || a.v > .2) walk(a, step(p, p.face + 90, .9), d > 5 ? 4 : Math.max(1.3, p.speed * 1.05), dt, .3); if (Math.random() < dt / 16) say(a, pick(CHAT)); show(a, dt); continue; } if (a.with) { a.with = 0; say(a, 'I have to go. See you!'); const n = c.nearLine(a); if (n) Object.assign(a, n); }
      /* on their own they stroll along the pavement, and wave when you come near */
      const close = a.lat && d < 5; a.still = close ? 'wave' : 'idle'; const want = close || !a.r ? 0 : .95; a.speed += clamp(want - a.speed, -3 * dt, 1.4 * dt); if (a.speed > .04 || !a.lat) { if (a.r) c.follow(a, dt); } a.v = a.speed; if (close) turnTo(a, p, dt); if (a.sense) a.sense.look = close ? face() : null; if (close && !(a.said > now)) { a.said = now + 40000; say(a, a.k.age < 12.5 ? pick(['Want to play?', 'You are it!', 'Come on!']) : pick(['Hey.', 'There you are.', 'Where are you going?'])); } if (a.off) { drop(a.id); continue; } show(a, dt);
    }
    if (st) needs(dt, now, st); paint();
  }
  /* a baby is hungry every two minutes. Later a parent watches over it, and from six on you know where the kitchen is */
  function needs(dt, now, st) {
    const N = set.needs, k = dt / 60, fast = p.speed > 3 ? 1 : 0, less = (n, v) => { N[n] = clamp(N[n] - k * v, 0, 100); }; if (eyes()) { less('food', 30); N.water = N.food; less('energy', 20); less('fun', 24); if (N.food < 8 && now > hungryAt) { hungryAt = now + 20000; DO.cry(); } return; }
    less('food', 3.4); less('water', 4 + fast * 3); less('energy', 2 + fast * 4); less('fun', 2.4); if (st === 'small') { if (Math.min(N.food, N.water) < 34 && now > hungryAt) { hungryAt = now + 30000; N.food = N.water = 92; say(mum(), pick(['Eat something first.', 'Here. Drink.', 'One more bite.'])); toast('A sandwich, cut into triangles'); } if (N.energy < 12) { N.energy = 80; toast('You fall asleep on a shoulder, and wake up on the same street'); } } else if (Math.min(N.food, N.water) < 16 && now > hungryAt) { hungryAt = now + 60000; toast('You are hungry. Go home, or buy something', 5000); }
  }
  /* takes the place of walking while you lie in a pram or learn to stand */
  function move(dt) { const st = stage(); if (st === 'pram') { if (!pram) cart(); roam(dt); return true; } if (st === 'steps') { totter(dt); return true; } if (st === 'crawl') bob += p.speed * dt; return false; }
  /* how fast your legs are: walk, run, jump. null: grown */
  const pace = () => { const st = stage(); if (!st) return null; if (st === 'crawl') return [.42, .72, 0]; if (st === 'toddle') return [.72, 1.25, 0]; const s = clamp(size() / 1.7, .5, 1); return [1.42 * Math.sqrt(s), 5.4 * s ** 1.25, 2.97 * Math.sqrt(s)]; };
  function eye() { const st = stage(); if (st === 'pram') return { h: .98, f: .2, roll: 0, on: true }; if (st === 'crawl') return { h: .42 + Math.sin(bob * 15) * .014, roll: Math.sin(bob * 7.5) * .035, on: true }; if (st === 'steps') return { h: S.down > 0 ? .36 : .68, roll, on: true }; if (st === 'toddle') return { h: size() * .92, roll: 0, on: true }; return { h: (c.me()?.height ?? 1.75) * .93, roll: 0, on: false }; }

  /* the first minutes: whoever holds the pram bends over it, and you see nothing else */
  let M0 = 0; const meet = s => { if (!pram) return; M0 = performance.now() + s * 1000; pram.stop = s + 1.5; pram.lean = s; }, meeting = () => { const a = mum(), left = (M0 - performance.now()) / 1000; if (!(left > 0) || stage() !== 'pram' || !a?.body) { M0 = 0; return null; } const t = Math.min(1, left / 2.4); return { k: t * t * (3 - 2 * t), at: at3(a.lat, a.lon, E.groundAt(a.lat, a.lon) + (a.body.height ?? 1.7) * .915) }; };

  /* ───── What the screen says ───── */
  const near = () => { if (!vita().on || c.mode() !== 'play') return null; const st = stage(); if (st === 'crawl' && m() >= 11 && mum()?.body) return { label: 'Stand up', sub: `${mum().k.first} holds out both hands`, use: begin }; if (st === 'steps') return { label: 'Sit down again', sub: 'There is no hurry', use: () => { S = null; } }; if (T) return null; let best = 2.7, a = null; for (const o of actors.values()) if (o.role === 'young' && o.body && !(o.with > performance.now()) && distance(o, p) < best) { best = distance(o, p); a = o; } return a && !c.driving() ? { label: `${a.k.first}, ${Math.floor(a.k.age)}`, sub: `${a.k.rel}. ${a.k.age >= 12.5 || (m() >= 150 && m() < 216) ? 'Spend time together' : 'Play tag'}`, use: () => play(a) } : null; };
  const hud = () => T ? `<b>${T.you ? `Catch ${esc(T.a.k.first)}` : `Run from ${esc(T.a.k.first)}`}</b><span class="label">${Math.ceil(T.left)} seconds</span>` : '';
  const acts = () => eyes() && !S ? [['cry', 'Cry'], ['laugh', 'Laugh'], ['reach', m() >= 10 ? 'Say it' : 'Reach'], ['sleep', 'Sleep']] : [];
  function paint() { const l = acts(), key = `${l.map(a => a[1])}|${stage()}`; if (key === shown) return; shown = key; const box = $('baby'); box.hidden = !l.length; box.innerHTML = l.map(([k, n], i) => `<button data-k="${k}">${c.coarse ? '' : `<kbd>${i + 1}</kbd>`}${n}</button>`).join(''); const st = stage(), L = $('play').classList; L.toggle('pramming', st === 'pram'); L.toggle('tiny', !!st && m() < 72); L.toggle('nojump', /crawl|steps|toddle/.test(st)); L.toggle('norun', st === 'steps'); L.toggle('minor', !!st); }
  $('baby').onclick = e => { const b = e.target.closest('[data-k]'); if (b) act(b.dataset.k); };
  function act(k) { if (typeof k === 'number') k = acts()[k]?.[0]; if (!k || c.paused()) return false; const now = performance.now(); if (now - voiceAt < 700) return true; voiceAt = now; DO[k](); return true; }
  const tell = () => { const st = stage(), t = { pram: c.coarse ? 'Drag to look around. Cry, laugh, reach for things, sleep' : 'Move the mouse to look around', crawl: c.coarse ? 'You can crawl. Push the left pad' : 'You can crawl. W A S D', toddle: 'You can walk. Not far, and not straight', small: 'You see yourself now. Somebody stays close', kid: 'The street is yours until supper', teen: 'Older. Nobody walks behind you any more' }[st]; if (t) toast(t, 6000); };
  function reset() { nextSync = 0; shown = ''; S = null; if (T) stop(); if (stage() === 'pram') { cart(); if (c.mode() === 'play') { pram.stop = 5; pram.lean = 4.5; pram.r = null; } cam.yaw = (pram.face + 180) % 360; cam.pitch = -16; } sync(); paint(); }
  const bars = () => eyes() ? [['Milk', set.needs.food], ['Sleep', set.needs.energy], ['Comfort', set.needs.fun]] : null;
  /* what a place in the street will do for somebody of this age */
  const allowed = a => { if (!on()) return true; const y = m() / 12; return y < 2 ? false : y < 6 ? /^(fun|home)$/.test(a) : /^(fun|home|study|eat|grocery|shop|doctor)$/.test(a) || (y >= 12 && a === 'ride') || (y >= 15 && a === 'wear'); };
  return { tick, meet, meeting, move, pace, eye, near, hud, act, reset, clear, tell, stop, bars, allowed, paint, get eyes() { return eyes(); }, get stage() { return stage(); }, get on() { return on(); }, get age() { return on() ? m() / 12 : 99; }, get game() { return T; }, get steps() { return S; }, get actors() { return [...actors.values()]; }, get pram() { return pram; }, ids: () => [...actors.keys()], talkers, seen, DO };
}
