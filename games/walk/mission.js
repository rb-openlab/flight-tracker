/* Missions: the parts of a special career that you play yourself, in the real street with the people who walk there. Find somebody, follow somebody, get somewhere unseen,
   get somewhere in time, or win a race. One runs at a time; it ends exactly once with true (done), false (failed) or null (not possible here, nothing lost). */
import { ball, clamp, R, rad, tileX, tileY, TILE_LAT, TILE_LON } from '../geo.js';
const M_ = 111195, S = 4096, pick = a => a[Math.floor(Math.random() * a.length)], DRIVE = /^(primary|secondary|tertiary|trunk|minor)$/, FAST = /^(motorway|trunk|taxiway)$/;
/* what each body in ../people.js really wears: hair, its colour, top, its colour, trousers, their colour. A dyed look brings its own colours */
const WEAR = { female_adult_01: ['tied hair', 'fair', 'blouse', 'pink', 'jeans', 'blue'], female_adult_08: ['long hair', 'dark', 'T-shirt', 'grey', 'jeans', 'blue'], female_party_02: ['big curly hair', 'dark', 'short-sleeved top', 'dark', 'short skirt', 'black'], female_adult_05: ['short hair', 'dark', 'blazer', 'pink', 'jeans', 'blue'], female_adult_17: ['hair in a bun', 'fair', 'T-shirt', 'green', 'jeans', 'light blue'], female_adult_03: ['chin-length hair', 'dark', 'sleeveless top', 'purple', 'trousers', 'black'], female_adult_06: ['a headscarf', '', 'long coat', 'olive', 'trousers', 'olive'], female_adult_12: ['tied hair', 'dark', 'hoodie', 'black', 'shorts', 'dark blue'], female_adult_14: ['chin-length hair', 'brown', 'cardigan', 'sand-coloured', 'trousers', 'dark'], female_adult_02: ['tied hair', 'dark', 'jumper', 'light grey', 'skirt', 'dark blue'],
  female_adult_04: ['tied hair', 'fair', 'leather jacket', 'brown', 'trousers', 'olive'], female_adult_07: ['tied hair', 'dark', 'jacket', 'brown', 'jeans', 'grey'], female_adult_09: ['tied hair', 'brown', 'long cardigan', 'brown', 'trousers', 'black'], female_adult_15: ['long hair', 'brown', 'blouse', 'blue', 'skirt', 'black'], business_female_01: ['short hair', 'dark', 'suit jacket', 'black', 'trousers', 'black'], medical_female_02: ['tied hair', 'dark', 'doctor\'s coat', 'white', 'trousers', 'black'], pilot_female_02: ['a pilot\'s cap', '', 'pilot\'s shirt', 'white', 'trousers', 'black'], chef_female_01: ['a cook\'s hat', '', 'cook\'s jacket', 'white', 'trousers', 'black'], construction_female_01: ['a hard hat', '', 'safety vest', 'yellow', 'work trousers', 'blue'],
  male_adult_07: ['short hair', 'dark', 'jacket', 'grey', 'jeans', 'dark blue'], male_adult_12: ['short hair', 'dark', 'denim jacket', 'blue', 'jeans', 'light blue'], male_adult_08: ['short hair', 'dark', 'shirt', 'light blue', 'trousers', 'dark'], male_adult_17: ['a dark cap', '', 'sports jacket', 'blue', 'jeans', 'dark blue'], male_adult_10: ['short hair', 'dark', 'track top', 'red', 'trousers', 'black'], male_adult_04: ['big curly hair', 'dark', 'hooded jacket', 'black', 'trousers', 'brown'], male_adult_16: ['short hair', 'fair', 'T-shirt', 'blue', 'jeans', 'light blue'], male_adult_15: ['a small round cap', '', 'long shirt', 'white', 'loose trousers', 'white'], male_adult_01: ['short hair', 'dark', 'polo shirt', 'white', 'shorts', 'sand-coloured'], male_adult_09: ['long tied hair', 'dark', 'T-shirt', 'black', 'jeans', 'light blue'], male_adult_20: ['short hair', 'dark', 'hoodie', 'brown', 'trousers', 'dark'],
  male_adult_06: ['short hair', 'dark', 'jumper', 'red', 'trousers', 'dark'], male_adult_05: ['short hair', 'dark', 'outdoor vest', 'sand-coloured', 'trousers', 'brown'], male_adult_13: ['very short hair', 'brown', 'patterned jumper', 'grey', 'jeans', 'blue'], male_adult_03: ['thin hair', 'grey', 'blazer', 'grey', 'trousers', 'black'], male_adult_19: ['a headscarf', '', 'long robe', 'white', '', ''], business_male_02: ['short hair', 'dark', 'suit jacket', 'dark blue', 'trousers', 'dark blue'], business_male_05: ['very short hair', 'dark', 'suit jacket', 'black', 'trousers', 'black'], business_male_06: ['short hair', 'dark', 'shirt', 'white', 'trousers', 'black'], delivery_male_01: ['a dark cap', '', 'checked shirt', 'red', 'jeans', 'light blue'], medical_male_01: ['short hair', 'dark', 'doctor\'s coat', 'white', 'trousers', 'white'], pilot_male_01: ['a pilot\'s cap', '', 'uniform jacket', 'black', 'trousers', 'black'] };
const DYES = { '#ecebe6': 'white', '#1c1e24': 'black', '#6b7078': 'grey', '#23365f': 'dark blue', '#2f5fb0': 'blue', '#6fa7c4': 'light blue', '#1f6a45': 'green', '#7d8a4a': 'olive', '#d6ab3a': 'yellow', '#cc6a2c': 'orange', '#a92f28': 'red', '#6f1f31': 'dark red', '#b04f7e': 'pink', '#5c4090': 'purple', '#bfa17a': 'sand-coloured', '#5b4030': 'brown' }, HAIR = { '#17130f': 'dark', '#35221a': 'dark', '#5a3825': 'brown', '#8a5a34': 'brown', '#c89b57': 'fair', '#e8cf93': 'fair', '#a63c1e': 'red', '#8e8f93': 'grey', '#c2c2c5': 'white', '#dcdcde': 'white', '#2f5fb0': 'blue', '#a8447c': 'pink' };
const WINDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

export function createMission(c) {
  const { E, p } = c, crowd = () => c.crowd(), esc = c.esc ?? (s => s), ping = (f, v = .2) => c.sound?.ping(f, v), bark = (o, t, ms) => c.folk?.bark(o, t, ms), small = !!E.small;
  let M = null, html = null, htmlAt = -1;
  /* ───── Measuring: metres north and east, near enough for a few hundred metres ───── */
  const dN = (a, b) => (b.lat - a.lat) * M_, dE = (a, b) => (b.lon - a.lon) * M_ * Math.cos(a.lat * rad), far = (a, b) => Math.hypot(dN(a, b), dE(a, b)), way = (a, b) => (Math.atan2(dE(a, b), dN(a, b)) / rad + 360) % 360, off = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
  /* no wall between two people */
  function clear(a, b) {
    const ax = tileX(a.lon, 14), ay = tileY(a.lat, 14), bx = tileX(b.lon, 14), by = tileY(b.lat, 14), h = p.h + 1.5; let hit = false;
    E.solidsNear((a.lat + b.lat) / 2, (a.lon + b.lon) / 2, far(a, b) / 2, (s, _x, _y, d) => {
      if (hit || s.base > h || s.top < h) return; const x0 = (ax - d.x) * S, y0 = (ay - d.y) * S, x1 = (bx - d.x) * S, y1 = (by - d.y) * S, B = s.box; if (Math.max(x0, x1) < B[0] || Math.min(x0, x1) > B[2] || Math.max(y0, y1) < B[1] || Math.min(y0, y1) > B[3]) return;
      const r = s.ring, ux = x1 - x0, uy = y1 - y0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const s0 = ux * (r[j + 1] - y0) - uy * (r[j] - x0), s1 = ux * (r[i + 1] - y0) - uy * (r[i] - x0); if (s0 > 0 === s1 > 0) continue; const vx = r[i] - r[j], vy = r[i + 1] - r[j + 1], q0 = vx * (y0 - r[j + 1]) - vy * (x0 - r[j]), q1 = vx * (y1 - r[j + 1]) - vy * (x1 - r[j]); if (q0 > 0 !== q1 > 0) { hit = true; return; } }
    }); return !hit;
  }
  const dark = () => clamp(1 - (E.info?.()?.day ?? 1)), rain = () => clamp((E.air?.rain ?? 0) / 3), weak = () => { const N = c.set?.needs; return c.set?.mode === 'life' && N && (N.food < 1 || N.water < 1 || N.energy < 1); };
  /* how much you stand out by the way you move */
  const loud = () => p.speed < .25 ? .3 : p.speed < 1 ? .5 : p.speed < 2.3 ? 1 : 1.8;
  const there = o => o.body && o.lat && !o.off, plain = o => there(o) && o.who?.look && !o.with && !o.talk && !o.need && !o.body.limp && !(o.risen > 0) && !(o.flee > 0);
  /* a street that is too empty for a mission gets a few more people, one at a time */
  function fill(n) { if (!c.more || M.t < (M.nextOne ?? 0) || crowd().length >= Math.min(n, small ? 8 : 14)) return; M.nextOne = M.t + .4; c.more(); }

  /* ───── The streets as a graph. Built a little at a time. foot: also paths; otherwise only what cars may use, in the right direction ───── */
  function* streets(foot, reach) {
    const x0 = Math.floor(tileX(p.lon, 14)), y0 = Math.floor(tileY(p.lat, 14)), X = (tileX(p.lon, 14) - x0) * S, Y = (tileY(p.lat, 14) - y0) * S, G = { x: [], y: [], next: [], unit: 0, x0, y0 }, at = new Map(), cells = new Map(), segs = []; let n = 0;
    const node = (x, y) => { const k = x * 1e6 + y; let i = at.get(k); if (i === undefined) { at.set(k, i = G.x.length); G.x.push(x); G.y.push(y); G.next.push([]); } return i; }, link = (a, b, kind, one) => { const l = Math.hypot(G.x[a] - G.x[b], G.y[a] - G.y[b]) * G.unit; if (one >= 0) G.next[a].push([b, l, kind]); if (one <= 0) G.next[b].push([a, l, kind]); };
    for (const { data: d } of [...E.cities.values()]) {
      if (!d) continue; G.unit ||= d.unit; const ox = (d.x - x0) * S, oy = (d.y - y0) * S, r = reach / d.unit; if (Math.max(ox - X, X - ox - S, oy - Y, Y - oy - S) > r) continue;
      const ways = foot ? [...d.roads.filter(w => !FAST.test(w.kind)), ...d.streets] : d.roads.filter(w => DRIVE.test(w.kind) && w.width > 3);
      for (const w of ways) { const L = w.line; let a = -1; for (let i = 0; i < L.length; i += 2) { const x = Math.round(L[i] + ox), y = Math.round(L[i + 1] + oy); if (Math.abs(x - X) > r || Math.abs(y - Y) > r) { a = -1; continue; } const b = node(x, y); if (a >= 0 && a !== b) { link(a, b, w.kind ?? 'path', foot ? 0 : w.oneway || 0); segs.push(a, b, w.kind ?? 'path', foot ? 0 : w.oneway || 0); } a = b; } if (++n % 60 === 0) yield; }
    }
    if (!segs.length) return G; const C = 128, put = (i, x, y) => { const k = x * 4096 + y; let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(i); };
    for (let i = 0; i < segs.length; i += 4) { const a = segs[i], b = segs[i + 1]; for (let u = Math.floor((Math.min(G.x[a], G.x[b]) - 8) / C); u <= Math.floor((Math.max(G.x[a], G.x[b]) + 8) / C); u++) for (let v = Math.floor((Math.min(G.y[a], G.y[b]) - 8) / C); v <= Math.floor((Math.max(G.y[a], G.y[b]) + 8) / C); v++) put(i, u, v); if (i % 1600 === 0) yield; }
    /* a street that ends on the middle of another one, or at the edge of a map square, is joined to it */
    const ends = new Uint8Array(G.x.length); for (let i = 0; i < segs.length; i += 4) { ends[segs[i]]++; ends[segs[i + 1]]++; }
    for (let e = 0, m = G.x.length; e < m; e++) { if (ends[e] !== 1) continue; const x = G.x[e], y = G.y[e], most = 3.2 / G.unit; for (const i of cells.get(Math.floor(x / C) * 4096 + Math.floor(y / C)) ?? []) { const a = segs[i], b = segs[i + 1]; if (a === e || b === e) continue; const ux = G.x[b] - G.x[a], uy = G.y[b] - G.y[a], t = clamp(((x - G.x[a]) * ux + (y - G.y[a]) * uy) / (ux * ux + uy * uy || 1)); if (Math.hypot(x - G.x[a] - ux * t, y - G.y[a] - uy * t) > most) continue; const one = segs[i + 3]; link(a, e, segs[i + 2], one); link(e, b, segs[i + 2], one); } if (e % 200 === 0) yield; }
    return G;
  }
  const spot = (G, i) => ({ lat: TILE_LAT(G.y0 + G.y[i] / S, 14), lon: TILE_LON(G.x0 + G.x[i] / S, 14) }), xy = (G, o) => [(tileX(o.lon, 14) - G.x0) * S, (tileY(o.lat, 14) - G.y0) * S];
  const nearest = (G, o, most = 1e9, ok = null) => { const [x, y] = xy(G, o); let best = most / G.unit, out = -1; for (let i = 0; i < G.x.length; i++) { const k = Math.hypot(G.x[i] - x, G.y[i] - y); if (k < best && (!ok || ok(i))) { best = k; out = i; } } return out; };
  /* how far every corner is from one corner, along the streets */
  function* reachOf(G, from, most) {
    const D = new Float64Array(G.x.length).fill(1e9), by = new Int32Array(G.x.length).fill(-1), heap = [[0, from]]; D[from] = 0; let n = 0;
    while (heap.length) { const [d, i] = heap[0], last = heap.pop(); if (heap.length) { let k = 0; for (;;) { let j = 2 * k + 1; if (j >= heap.length) break; if (j + 1 < heap.length && heap[j + 1][0] < heap[j][0]) j++; if (heap[j][0] >= last[0]) break; heap[k] = heap[j]; k = j; } heap[k] = last; } if (++n % 400 === 0) yield; if (d > D[i] || d > most) continue; for (const [j, l] of G.next[i]) { const e = d + l; if (e < D[j]) { D[j] = e; by[j] = i; let k = heap.length; while (k) { const q = (k - 1) >> 1; if (heap[q][0] <= e) break; heap[k] = heap[q]; k = q; } heap[k] = [e, j]; } } }
    return { D, by };
  }

  /* ───── The mark on the ground: one soft ring with a column of light, made once and used again ───── */
  let mark = null, marked = '';
  function show(o, r = 5, high = 26) {
    if (!o) { if (mark && marked) E.remove(mark); marked = ''; return; } const key = `${o.lat}/${o.lon}/${r}`; if (key === marked) return; const T = E.THREE; if (!T) return;
    if (!mark) { const N = 48, pos = [], a = [], idx = []; [[.82, 0, 0], [.97, 0, .9], [1, 0, .5], [1, 1, 0]].forEach(([q, y, v], k) => { for (let i = 0; i <= N; i++) { const t = i / N * 6.2832; pos.push(Math.cos(t) * q, y, Math.sin(t) * q); a.push(v); if (k && i) { const j = k * (N + 1) + i; idx.push(j, j - 1, j - N - 1, j - 1, j - N - 2, j - N - 1); } } }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('a', new T.Float32BufferAttribute(a, 1)); g.setIndex(idx);
      mark = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, vertexShader: 'attribute float a; varying float k; void main() { k = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float k; void main() { gl_FragColor = vec4(1., .66, .16, k * k * .85); }' })); mark.frustumCulled = false; mark.renderOrder = 5; mark.userData.live = true; }
    if (!marked) E.scene.add(mark); marked = key; const u = new T.Vector3(...ball(o.lat, o.lon)); mark.scale.set(r, high, r); mark.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), u); E.put(mark, u.multiplyScalar(R + E.groundAt(o.lat, o.lon) + .12));
  }

  /* ───── What somebody looks like, in words ───── */
  function looks(o) {
    const l = o.who.look, w = WEAR[l.person] ?? ['', '', 'top', '', 'trousers', ''], sex = l.person.includes('female') ? 'woman' : 'man', hair = w[1] ? w[0].replace('hair', `${HAIR[l.hair] ?? w[1]} hair`) : w[0], top = DYES[l.top] ?? w[3], low = w[4] && `${DYES[l.bottom] ?? w[5]} ${w[4]}`;
    return { sex, hair, cap: !w[1], top, coat: w[2], low, tall: (o.body.height ?? 1.75) * (o.body.body?.scale?.y ?? 1) };
  }
  const same = (a, b) => a.sex === b.sex && a.hair === b.hair && a.top === b.top && a.coat === b.coat && a.low === b.low, an = s => (/^[aeiou]/.test(s) ? 'an ' : 'a ') + s, short = L => `${an(L.sex)} in ${an(`${L.top} ${L.coat}`.trim())}`, Up = s => s[0].toUpperCase() + s.slice(1);

  /* ───── Leading a walker: at the end of a street they go on, and turn round only when there is no other way ───── */
  function lead(o) {
    if (!o.r) return; const k = o.back ? -1 : 1, L = o.r.line, d0 = o.r.d; if (o.i + 2 * k >= 0 && o.i + 2 * k < L.length) return; const x = L[o.i] + d0.x * S, y = L[o.i + 1] + d0.y * S, side = Math.sign(o.r.off * k) || 1, list = [];
    for (const { data: d } of E.cities.values()) { if (!d) continue; const px = x - d.x * S, py = y - d.y * S; if (px < -80 || py < -80 || px > S + 80 || py > S + 80) continue; const r = 5 / d.unit, look = (l, road, w) => { if (l === L) return; for (let i = 0; i < l.length; i += 2) { if (Math.abs(l[i] - px) > r || Math.abs(l[i + 1] - py) > r) continue; for (const q of [1, -1]) { const j = i + 2 * q; if (j < 0 || j >= l.length) continue; const turn = off(Math.atan2(l[j] - l[i], l[i + 1] - l[j + 1]) / rad, o.face); if (turn < 125) list.push([turn, { r: { d, line: l, road, off: side * q * w, i }, i, back: q < 0, t: 0 }]); } } }; for (const w of d.roads) if (w.pave) look(w.line, w, w.width / 2 + w.pave / 2); for (const w of d.streets) look(w.line, null, 0); }
    if (list.length) { list.sort((a, b) => a[0] - b[0]); Object.assign(o, list[Math.random() < .6 ? 0 : Math.floor(Math.random() * list.length)][1]); }
  }
  const about = o => { const j = o.i + (o.back ? -2 : 2); if (!o.r || j < 0 || j >= o.r.line.length) return; o.i = j; o.back = !o.back; o.t = 1 - Math.min(1, o.t); };

  const KINDS = {
    /* ───── 1. One face in the crowd ───── */
    find: {
      wait: 'Asking around for a description', tick(dt) {
        if (M.phase === 'plan') { fill(11); const l = crowd().filter(o => plain(o)), n = l.length; if (n < 5 && M.t < 9 || n < 2 && M.t < 16) return; const far_ = l.filter(o => { const d = far(o, p); return d > 30 && d < 140; }); if (n < 2 || !far_.length) { if (M.t > 18) end(null, 'There are not enough people about to lose anybody in.'); return; }
          const L = l.map(looks), score = o => { const a = looks(o); return L.filter(b => same(a, b)).length * 100 + Math.abs(far(o, p) - 80); }; far_.sort((a, b) => score(a) - score(b)); const o = M.o = far_[Math.floor(Math.random() * Math.min(3, far_.filter(x => score(x) < 200).length || 1))], a = M.look = looks(o), tall = l.filter(x => x !== o && looks(x).sex === a.sex).map(x => looks(x).tall).sort((x, y) => x - y), mid = tall[tall.length >> 1]; o.keep = true;
          M.clues = [`${Up(an(a.sex))}`, a.low && `${Up(a.low)}`, a.cap ? `Wears ${a.hair}` : Up(a.hair), mid && Math.abs(a.tall - mid) > .055 && (a.tall > mid ? `Taller than most ${a.sex === 'man' ? 'men' : 'women'}` : `Shorter than most ${a.sex === 'man' ? 'men' : 'women'}`), `Something ${a.top} on top`, `It is ${an(a.coat)}`].filter(Boolean); M.shown = 1; M.next = 9; M.left = 165; M.wrong = 0; M.asked = new Set(); go(); ping(740); return; }
        const o = M.o; M.left -= dt; if (o.off || !o.body) { end(M.phase === 'chase' ? false : null, M.phase === 'chase' ? 'They were faster, and then they were gone.' : 'They left the street before you could look. Nothing lost.'); return; } const d = far(o, p);
        if (M.phase === 'chase') { if (o.body.limp || d < 1.6) { o.flee = Math.min(o.flee ?? 0, .01); o.rest = 7; o.still = 'idle2'; bark(o, 'All right, all right. Enough running.', 4000); end(true, 'You caught them. They were quick, but you were quicker.'); return; } if (d > 80 || M.left <= 0) { o.flee = Math.min(o.flee ?? 0, .01); end(false, 'They ran round one corner too many. You lost them.'); } return; }
        if (o.body.limp && !M.fell) { M.fell = true; } lead(o); if (d > 150 && !(M.t < M.turned)) { M.turned = M.t + 25; about(o); }
        if (M.t > M.next) { M.next = M.t + 9; if (M.shown < M.clues.length) { M.shown++; ping(660, .14); } else { M.next = M.t + 13; M.last = { name: 'Last seen here', lat: o.lat, lon: o.lon, seen: false, d, way: WINDS[Math.round(way(p, o) / 45) % 8] }; ping(560, .14); } }
        if (M.left <= 0) end(false, 'The crowd changed, and the one you wanted was no longer in it.');
      },
      hud() { if (M.phase === 'chase') return text('They are running. Catch them') + bar('Distance', far(M.o, p) / 80, true) + time(M.left); return text(`${M.clues.slice(0, M.shown).map(esc).join('. ')}.`) + (M.last ? text(`Last seen ${Math.max(10, Math.round(M.last.d / 10) * 10)} m to the ${M.last.way}`) : '') + text(`Walk up to them and accuse them. ${M.wrong ? 'One more mistake ends it' : 'You may be wrong once'}`) + time(M.left); },
      aim: () => M.phase === 'chase' ? { name: 'Catch them', lat: M.o.lat, lon: M.o.lon, seen: true } : M.last ?? null,
      near() {
        if (M.phase !== 'on') return null; let best = 3, o = null; for (const x of crowd()) { if (!there(x) || !x.who?.look || M.asked.has(x)) continue; const d = far(p, x); if (d < best && (d < 1 || off(way(p, x), p.face) < 80)) { best = d; o = x; } } if (!o) return null;
        return { label: `Accuse ${short(looks(o))}`, use: () => accuse(o) };
      }
    },
    /* ───── 2. Behind somebody, all the way ───── */
    follow: {
      wait: 'Looking for the right person', tick(dt) {
        if (M.phase === 'plan') { fill(7); const l = crowd().filter(o => plain(o) && o.r && (o.v ?? 0) > .5).map(o => ({ o, d: far(o, p), a: off(way(p, o), o.face) })).filter(x => x.d > 9 && x.d < (M.t > 7 ? 90 : 45)); const ok = l.filter(x => x.a < (M.t > 5 ? 100 : 70) && clear(p, x.o)); if (!ok.length) { if (M.t > 20) end(null, 'Nobody worth following is walking here. Try a busier street.'); return; } const o = M.o = ok.sort((a, b) => a.d + a.a * .3 - b.d - b.a * .3)[0].o; o.keep = true; o.pace = clamp(o.pace, 1.15, 1.5); o.restAt = 1e15; M.look = looks(o); Object.assign(M, { good: 0, need: M.m.far ? 80 : 75, max: M.m.far ? 60 : 45, note: 0, lost: 0, left: 180, d: ok[0].d, turn: 'walk', next: M.t + 10 + Math.random() * 6, sees: false, clear: true }); go(); bark(o, '…', 1600); ping(520); return; }
        const o = M.o; M.left -= dt; if (o.off || !o.body) { end(null, 'They were gone before you could blink. Nothing lost.'); return; } if (o.body.limp) { end(o.byMe ? false : null, o.byMe ? 'You are meant to follow them, not to flatten them.' : 'An accident. They are not going anywhere now, and neither is this.'); return; } if (o.talk) { end(false, 'You said hello to the person you were following. They will remember your face.'); return; }
        if ((M.n = (M.n ?? 0) + 1) % 5 === 0) M.clear = clear(p, o); const d = far(p, o), a = off(way(o, p), o.face), back = M.turn === 'look'; lead(o);
        /* now and then they stop and look round. The warning comes well before the look */
        if (M.turn === 'walk' && M.t > M.next) { M.turn = 'warn'; M.next = M.t + 1.7; M.face = o.face; ping(330, .22); } else if (M.turn === 'warn' && M.t > M.next) { M.turn = 'look'; M.next = M.t + 2.8; M.to = M.face + 180 + (Math.random() - .5) * 70; } else if (back && M.t > M.next) { M.turn = 'walk'; M.next = M.t + 11 + Math.random() * 9; } if (M.turn !== 'walk') { o.rest = .3; o.still = 'idle'; if (back && !(o.speed > .05)) { const q = ((M.to - o.face) % 360 + 540) % 360 - 180; o.face = (o.face + clamp(q, -210 * dt, 210 * dt) + 360) % 360; } }
        /* what they notice: you in front of their eyes, quick feet close behind, somebody right at their back */
        const near = clamp(1 - (d - 3) / (M.max + 8)) * (1 - .4 * dark()) * (1 - .2 * rain()), eyes = a < 62 ? 1 : a < 100 ? .25 : 0, how = M.clear && d < M.max + 11 ? eyes * near * loud() * (back ? .34 : .2) : 0, steps = d < 5 ? .10 : d < 22 && p.speed > 2.3 ? .09 : 0; M.sees = how > .02; M.note = clamp(M.note + (how + steps ? how + steps : -.03) * dt);
        M.lost = M.clear && d < M.max * 1.9 ? Math.max(0, M.lost - dt * 2) : M.lost + dt; M.ok = M.clear && d >= 5.5 && d <= M.max; if (M.ok) M.good += dt; M.d = d;
        if (M.note >= 1) { bark(o, pick(['Are you following me?', 'Can I help you?', 'You again?']), 4000); o.hurry = 14; end(false, 'They turned round and looked straight at you. That was that.'); } else if (M.lost > 14) end(false, 'You looked away for a moment, and the street was empty of them.'); else if (M.good >= M.need) end(true, 'You stayed behind them all the way, and they never knew.'); else if (M.left <= 0) end(false, 'You were never close enough for long enough. They are home by now.');
      },
      hud: () => text(M.turn === 'warn' ? 'They slow down. Stand still or get out of sight' : M.turn === 'look' ? 'They look round. Do not move' : !M.clear ? 'You cannot see them. Catch up' : M.d > M.max ? 'Too far. Get closer' : M.d < 6 ? 'Too close. Drop back' : M.sees ? 'They can see you' : `Good distance: ${Math.round(M.d)} m`) + bar('Followed', M.good / M.need) + bar('Noticed', M.note, true) + (M.lost > 2 ? bar('Losing them', M.lost / 14, true) : time(M.left)),
      aim: () => { if (M.phase !== 'on') return null; if (M.clear || !M.last) M.last = { lat: M.o.lat, lon: M.o.lon }; return { name: M.clear ? Up(short(M.look)) : 'Last seen here', ...M.last, seen: M.clear }; }, near: () => null
    },
    /* ───── 3. From here to there, and nobody saw you ───── */
    sneak: {
      wait: 'Choosing a quiet way', *plan() {
        if (M.m.dark && dark() < .5 && c.fade && c.hour) { const h = (23 - c.hour() + 24) % 24; c.fade('You wait for the dark', 1600, h || 1); const t = M.t + 2.2; while (M.t < t) yield 'rest'; }
        const G = yield* streets(true, 420), from = G.x.length ? nearest(G, p, 90) : -1; if (from < 0) return 'There is no street here to cross unseen.'; const { D } = yield* reachOf(G, from, 330), fits = (i, a, b) => D[i] > a && D[i] < b && far(p, spot(G, i)) > 100, seen = new Set(), list = [];
        for (const o of c.pois()) { if (!o.name || seen.has(o.name) || o.far > 330 || o.far < 90) continue; seen.add(o.name); const i = nearest(G, o, 16); if (i >= 0 && fits(i, 150, 265)) list.push({ name: o.name, i }); if (list.length > 24) break; yield; }
        let to = pick(list); if (!to) { const any = []; for (let i = 0; i < D.length; i++) if (fits(i, 150, 290)) any.push(i); if (!any.length) return 'The streets here end too soon for this.'; to = { name: 'The meeting point', i: pick(any) }; }
        Object.assign(M, { to: { name: to.name, ...spot(G, to.i) }, all: D[to.i], note: 0, eyes: 0, left: Math.min(230, D[to.i] / 1.3 + 45), rate: new Map(), at: 0 }); show(M.to, 4); ping(520);
      },
      tick(dt) {
        fill(9); M.left -= dt; const l = crowd(), range = 14 * (1 - .4 * dark()) * (1 - .15 * rain()); let sum = 0, eyes = 0; for (let n = 0; n < Math.min(4, l.length); n++) { const o = l[M.at++ % l.length]; let r = 0; if (there(o) && !o.body.limp && !o.with) { const d = far(o, p); if (d < range) { const a = off(way(o, p), o.face); if (a < 100 && clear(o, p)) r = (a < 60 ? 1 : .3) * (1 - (d / range) ** 2); } } M.rate.set(o, r); }
        for (const [o, r] of M.rate) { if (o.off || !l.includes(o)) { M.rate.delete(o); continue; } if (r > 0) { sum += r; eyes++; } } const how = Math.min(1.3, sum) * loud() * .2; M.eyes = eyes; M.note = clamp(M.note + (how > 0 ? how : -.035) * dt);
        if (eyes && !M.warned) { M.warned = true; ping(330, .16); const o = [...M.rate].sort((a, b) => b[1] - a[1])[0][0]; if (o && Math.random() < .5) bark(o, '?', 900); } if (!eyes && M.note < .5) M.warned = false; const d = far(p, M.to); M.d = d;
        if (M.note >= 1) end(false, 'Somebody looked at you a second too long. They will know you again.'); else if (d < 8) end(true, 'You are there, and nobody could say when you came.'); else if (M.left <= 0) end(false, 'You were careful for so long that it was too late.');
      },
      hud: () => text(`${esc(M.to.name)}, ${Math.round(M.d ?? M.all)} m`) + text(M.eyes ? M.eyes > 1 ? `${M.eyes} people can see you` : 'Somebody can see you' : 'Nobody sees you. Keep away from faces, use corners and the other side of the street') + bar('Seen', M.note, true) + time(M.left),
      aim: () => M.phase === 'on' ? { ...M.to, seen: true } : null, near: () => null
    },
    /* ───── 4. Be there in time ───── */
    reach: {
      wait: 'Reading the address', *plan() {
        const car = !!c.garage?.inside, quick = !!M.m.quick, lo = car ? 260 : quick ? 130 : 160, hi = car ? 690 : quick ? 330 : 430, G = yield* streets(true, hi * 1.5), from = G.x.length ? nearest(G, p, 120) : -1; if (from < 0) return 'There is no street here, and nobody waits in an open field.'; const { D } = yield* reachOf(G, from, hi * 1.9), list = [], seen = new Set();
        for (const o of c.pois()) { if (!o.name || seen.has(o.name) || o.far < lo || o.far > hi || /bus|tram|subway|railway/.test((o.sub ?? '') + o.kind)) continue; seen.add(o.name); const i = nearest(G, o, 17); if (i >= 0 && D[i] < hi * 1.8) list.push({ o, i, all: Math.max(D[i], o.far) }); if (list.length > 40) break; yield; }
        if (!list.length) { const any = []; for (let i = 0; i < D.length; i++) if (D[i] > lo && D[i] < hi && far(p, spot(G, i)) > lo * .7) any.push(i); if (!any.length) return 'There is no place near enough for this.'; const i = pick(any), s = spot(G, i); list.push({ o: { name: 'the end of the road', ...s }, i, all: D[i] }); }
        const t = pick(list), pace = car ? 6.5 : weak() ? .95 : quick ? 3.3 : 2.3; Object.assign(M, { to: { name: t.o.name, lat: t.o.lat, lon: t.o.lon }, gate: spot(G, t.i), all: t.all, left: Math.min(200, t.all / pace + (quick ? 14 : 24)) }); M.full = M.left; show(M.gate, 5); ping(740);
      },
      tick(dt) { M.left -= dt; const d = Math.min(far(p, M.gate), far(p, M.to)); M.d = d; if (d < 13) end(true, `You are at ${M.to.name}, with ${Math.max(1, Math.round(M.left))} seconds in hand.`); else if (M.left <= 0) end(false, `Too late. Whatever was at ${M.to.name} has gone.`); },
      hud: () => text(`${esc(M.m.say ?? 'Go to')} ${esc(M.to.name)}, ${Math.round(M.d ?? M.all)} m`) + bar('Time', M.left / M.full) + time(M.left), aim: () => M.phase === 'on' ? { name: M.to.name, ...M.gate, seen: true } : null, near: () => null
    },
    /* ───── 5. Five marks, one rival ───── */
    race: {
      wait: 'Marking the course', *plan() {
        /* first the car, then the course, which starts where the car stands and the way it points */
        M.left = 100; while (!c.garage?.inside) { M.car = true; if (M.left <= 0) return 'No car, no race.'; yield 'rest'; } M.car = false; const here = c.garage.car ?? p, face = p.face, G = yield* streets(false, 1500), from = [], [x, y] = G.x.length ? xy(G, here) : [];
        for (let i = 0; i < G.x.length; i++) { const d = Math.hypot(G.x[i] - x, G.y[i] - y) * G.unit; if (d < 160 && G.next[i].length) from.push([d + (d > 12 ? off(way(here, spot(G, i)), face) * .6 : 0), i]); } if (!from.length) return 'There is no street here to race on.'; from.sort((a, b) => a[0] - b[0]);
        let best = null; for (const [, s] of from.slice(0, 5)) { const { D, by } = yield* reachOf(G, s, 1500), ends = []; let most = 0; for (const d of D) if (d < 1e8 && d > most) most = d; const L = Math.min(1150, most * .92); if (L < 450) continue; for (let i = 0; i < D.length; i++) if (D[i] > L * .85 && D[i] < L * 1.1) ends.push(i); yield;
          for (let n = 0; n < 14 && ends.length; n++) { const path = []; for (let i = pick(ends); i >= 0; i = by[i]) path.push(i); path.reverse(); const q = path.map(i => spot(G, i)); let turns = 0, run = 0, run0 = 0; for (let i = 1; i < q.length; i++) { const a = far(q[i - 1], q[i]); run += a; if (i > 1 && off(way(q[i - 2], q[i - 1]), way(q[i - 1], q[i])) > 38) turns++; } run0 = far(q[0], q.at(-1)); const score = Math.abs(turns - 5) + (q.length > 1 && off(way(q[0], q[1]), face) > 100 ? 6 : 0) + (run0 < run * .35 ? 2 : 0) - run / 400; if (!best || score < best.score) best = { score, q, run, turns, next: path }; } if (best && best.score < 1) break; yield; }
        if (!best) return 'The streets here are too short for a race.'; const { q, run } = best, marks = []; let at = 0, k = 1; for (let i = 1; i < q.length && k <= 5; i++) { const l = far(q[i - 1], q[i]); while (k <= 5 && at + l >= run * k / 5 - .5) { const t = clamp((run * k / 5 - at) / (l || 1)); marks.push({ lat: q[i - 1].lat + (q[i].lat - q[i - 1].lat) * t, lon: q[i - 1].lon + (q[i].lon - q[i - 1].lon) * t }); k++; } at += l; }
        /* the rival: a decent driver who brakes for corners */
        const m = q.length, l = q.map((o, i) => i ? Math.max(.1, far(q[i - 1], o)) : 0), v = q.map((o, i) => { const n = i && i + 1 < m ? off(way(q[i - 1], o), way(o, q[i + 1])) : 0; return !i ? 0 : n > 60 ? 5 : n > 30 ? 8.5 : 14.5; }); for (let i = 1; i < m; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 4.8 * l[i])); for (let i = m - 1; i--;) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 9 * l[i + 1]));
        let t = 0; for (let i = 1; i < m; i++) { const a = v[i - 1], b = v[i], top = Math.max(a, b, Math.min(14.5, Math.sqrt((21.6 * l[i] + 4.5 * a * a + 2.4 * b * b) / 6.9))), up = (top - a) / 2.4, down = (top - b) / 4.5; t += up + down + Math.max(0, l[i] - (top + a) / 2 * up - (top + b) / 2 * down) / top; }
        Object.assign(M, { marks, n: 0, run, left: t * 1.1 + far(here, q[0]) / 8 + 5, wait3: 3.5 }); M.full = M.left; show(marks[0], 9, 40);
      },
      tick(dt) {
        const o = c.garage.car; if (!o) { end(null, 'The car is gone, and so is the race. Nothing lost.'); return; } if (M.wait3 > 0) { const n = Math.ceil(M.wait3); M.wait3 -= dt; if (n !== Math.ceil(M.wait3)) ping(M.wait3 > 0 ? 520 : 1040, .3); if (o.D?.speed > 1.5) M.wait3 = 0; return; }
        M.left -= dt; const a = M.marks[M.n]; M.d = far(o, a); if (M.d < 12) { M.n++; ping(880 + M.n * 90, .3); if (M.n >= M.marks.length) { end(true, `You win by ${Math.max(.1, M.left).toFixed(1)} seconds. Your rival says the sun was in their eyes.`); return; } show(M.marks[M.n], 9, 40); } if (M.left <= 0) end(false, `Your rival is at the finish. You are at mark ${M.n + 1} of ${M.marks.length}.`);
      },
      hud() { const rival = Math.min(5, Math.floor((1 - M.left / M.full) * 5)); return M.wait3 > 0 ? text(`Five marks, ${Math.round(M.run / 50) * 50} m. Your rival needs ${clock(M.full)}`) + text(`Start in ${Math.ceil(M.wait3)}`) : text(`Mark ${M.n + 1} of 5, ${Math.round(M.d ?? 0)} m`) + text(rival > M.n ? 'Your rival is ahead' : rival < M.n ? 'You are ahead' : 'Side by side') + bar('Rival', 1 - M.left / M.full, true) + time(M.left); },
      waitHud: () => M.car ? text(c.garage?.car ? 'You need to be in your car. Walk to it and get in' : 'You need a car. Call yours, or borrow one at the kerb') + time(M.left) : null,
      aim: () => M.phase === 'on' ? { name: `Mark ${M.n + 1}`, ...M.marks[M.n], seen: true } : M.car && c.garage?.car ? { name: 'Your car', lat: c.garage.car.lat, lon: c.garage.car.lon, seen: true } : null,
      near: () => M.car && c.garage && !c.garage.car && c.wheels && !(M.called > M.t) ? { label: 'Call your car', use: () => { if (!M) return; M.called = M.t + 8; c.wheels(); } } : null
    }
  };
  function accuse(o) {
    if (!M || M.phase !== 'on' || M.asked.has(o)) return; M.asked.add(o);
    if (o === M.o) { if (o.body.limp || weak() || Math.random() < .5) { o.rest = 7; o.still = 'idle2'; bark(o, pick(['Fine. You have got me.', 'How did you know?', 'All right. No scene, please.']), 4200); end(true, `It was them: ${short(M.look)}. They come quietly.`); } else { M.phase = 'chase'; M.left = 40; o.rest = 0; o.flee = 60; bark(o, pick(['You will have to catch me!', 'Not today!']), 2200); ping(980, .3); html = null; } return; }
    /* somebody who fits every word of the description is an honest mistake */
    if (M.shown >= M.clues.length && same(looks(o), M.look)) { bark(o, 'Me? Half the town wears this!', 3600); c.toast?.('They fit the description, but it is not them. That one does not count'); return; }
    M.wrong++; html = null; o.rest = 2; o.still = 'idle2'; bark(o, pick(['Me? I was buying bread!', 'I beg your pardon?', 'Wrong person. Very wrong person.']), 3600); ping(240, .3); if (M.wrong > 1) end(false, 'Two wrong people, and the right one was watching. They are gone.'); else c.toast?.('Not them. One more mistake and it is over');
  }

  /* ───── What the box says ───── */
  const text = s => `<span class="label" style="display:block">${s}</span>`, clock = s => { const t = Math.max(0, Math.ceil(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }, time = s => text(`${clock(s)} left`), bar = (name, v, bad) => { const k = Math.round(clamp(v) * 100); return `<span class="label" style="display:grid;grid-template-columns:88px 1fr;align-items:center">${name}<i role="meter" aria-label="${name}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${k}" style="height:8px;border-radius:4px;background:linear-gradient(90deg,${bad && k > 65 ? 'var(--bad)' : 'var(--ink)'} ${k}%,var(--track) ${k}%)"></i></span>`; };

  /* ───── Beginning and end ───── */
  const go = () => { M.phase = 'on'; html = null; };
  function end(ok, sentence) { if (!M) return; const m = M; M = null; html = null; show(null); if (m.o) delete m.o.keep; if (m.o && m.k === 'follow') { m.o.rest = 0; m.o.restAt = performance.now() + 30000; } if (ok != null) ping(ok ? 1180 : 220, .45); m.done?.(ok, sentence); }
  const stop = (why = 'Called off.', ok = null) => end(ok, why);
  function start(m, say, done) { if (M) stop('Something else came up.'); const K = KINDS[m?.k]; M = { m: m ?? {}, k: m?.k, K, say: say ?? '', done, t: 0, phase: 'plan', lat: p.lat, lon: p.lon }; html = null; htmlAt = -1; if (!K) M.no = 'Nothing to do here.'; else if (K.plan) M.job = K.plan(); return !!K; }
  function tick(dt) {
    if (!M) return; try {
      M.t += dt; if (M.no) { end(null, M.no); return; } if (far(M, p) > 400) { end(null, 'You left the neighbourhood, so that is off. Nothing lost.'); return; } M.lat = p.lat; M.lon = p.lon;
      if (M.job) { if (M.k === 'race') M.left -= dt; const s = performance.now(); let r; do r = M.job.next(); while (!r.done && r.value !== 'rest' && performance.now() - s < 1.5); if (!M || !r.done) return; M.job = null; if (r.value) { end(null, r.value); return; } go(); return; }
      M.K.tick(dt);
    } catch (e) { console.error('Mission', e); end(null, 'Something went wrong, so nothing is lost.'); }
  }
  const hud = () => { if (!M || !M.K) return null; if (html && M.t - htmlAt < .22 && M.t >= htmlAt) return html; htmlAt = M.t; return html = `<b>${esc(M.say)}</b>` + (M.phase === 'plan' ? M.K.waitHud?.() ?? text(M.K.wait) : M.K.hud()); };
  return { start, tick, stop, hud, aim: () => M?.K && (M.phase !== 'plan' || M.k === 'race') ? M.K.aim() : null, near: () => M?.K && (M.phase !== 'plan' || M.k === 'race') ? M.K.near() : null, get on() { return !!M; }, get kind() { return M?.k ?? null; }, /* for tests */ get state() { return M; }, clear, streets, looks };
}
