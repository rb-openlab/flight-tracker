/* Your car in the Walk game: calling it, getting in and out, driving on the real ground, hitting real walls. The way it moves is in ../drive.js */
import * as THREE from 'three';
import { createCar, CARS } from '../cars.js';
import { createDrive, SURFACE } from '../drive.js';
import { V, R, rad, clamp, onGlobe, latLon, frameAt } from '../earth.js';
import { TILE_LAT, TILE_LON, tileX, tileY, WATER, ROAD, PATH, GRASS, WOOD, SAND } from '../geo.js';

const north = m => m / 111195, east = (m, lat) => m / (111195 * Math.cos(lat * rad)), M = new THREE.Matrix4(), LANES = /^(primary|secondary|tertiary|trunk|minor|motorway|service)$/;
export function createGarage(E, { p, cam, keys, stick, sound, toast, left, others, people, walls }) {
  let car = null, inside = false, view = 0, turn = 0, crash = 0, horn = false, making = 0, yawCam = 0, shake = 0, stuck = 0; const at3 = (lat, lon, h) => onGlobe(lat, lon).multiplyScalar(R + h);
  const kindOf = (lat, lon) => { const k = E.kindAt(lat, lon), A = E.uniforms; if (k === WATER) return 'water'; if (A.snowy.value > .45) return 'snow'; if (k === ROAD || k === PATH || k === 0 && E.nearRunway?.(lat, lon)) return A.wetness.value > .35 ? 'wet' : 'road'; return k === GRASS || k === WOOD ? 'grass' : k === SAND ? 'sand' : 'gravel'; };

  /* the nearest lane: { lat, lon, dir } on the side people drive on here. edge: metres in from the kerb, or null for the middle of the lane */
  function lane(lat, lon, { least = 0, reach = 260, edge = null } = {}) {
    let best = reach, out = null; for (const { data: d } of E.cities.values()) { if (!d) continue; const X = (tileX(lon, 14) - d.x) * 4096, Y = (tileY(lat, 14) - d.y) * 4096; for (const r of d.roads) { if (!LANES.test(r.kind) || r.width < 3) continue; for (let i = 2; i < r.line.length; i += 2) { const ax = r.line[i - 2], ay = r.line[i - 1], ux = r.line[i] - ax, uy = r.line[i + 1] - ay, l = Math.hypot(ux, uy) || 1, t = clamp(((X - ax) * ux + (Y - ay) * uy) / (l * l)), k = Math.hypot(X - ax - ux * t, Y - ay - uy * t) * d.unit; if (k < best && k >= least && l * d.unit > 6) { best = k; out = { d, r, ax, ay, ux, uy, l, t: clamp(t, .12, .88) }; } } } } if (!out) return null;
    const { d, r, ax, ay, ux, uy, l, t } = out, side = left() ? -1 : 1, off = r.oneway && edge == null ? 0 : side * (edge == null ? r.width / 4 : r.width / 2 - edge); return { lat: TILE_LAT(d.y + (ay + uy * t + ux / l * off / d.unit) / 4096, 14), lon: TILE_LON(d.x + (ax + ux * t - uy / l * off / d.unit) / 4096, 14), dir: (Math.atan2(ux, -uy) / rad + 360) % 360 };
  }
  function place(lat, lon, dir) { const D = car.D; car.lat = lat; car.lon = lon; D.reset(dir * rad); D.z = E.groundAt(lat, lon) + D.spec.h; show(); }
  async function bring(id, paint, spot = null) {
    const job = ++making, body = await createCar(id, paint, { lite: E.small, land: p.land?.() }); if (job !== making) { body.dispose(); return null; } if (inside) leave(true); if (car) { E.remove(car.body.root); car.body.dispose(); }
    const o = spot ?? lane(p.lat, p.lon, { least: 3, edge: 1.35 }) ?? { lat: p.lat + north(5), lon: p.lon, dir: p.face }; car = { id, paint, body, D: createDrive(id, { radius: body.radius, wheels: body.places, size: body.size }) }; E.scene.add(body.root); place(o.lat, o.lon, o.dir); return car;
  }
  /* where the car's own point (x to its left, y up, z ahead) is on Earth */
  const pointOf = (x, y, z) => car.body.root.localToWorld(V(x, y, z)).add(E.origin);
  function show() {
    const D = car.D, rest = D.spec.h, up = onGlobe(car.lat, car.lon), [e, n] = frameAt(up), f = n.clone().multiplyScalar(Math.cos(D.yaw)).addScaledVector(e, Math.sin(D.yaw)), base = D.z - rest, droop = .09, h = D.wheels.map(w => Math.max(w.ground ?? base, base + w.fy * D.roll - w.fx * D.pitch - droop)), mean = (h[0] + h[1] + h[2] + h[3]) / 4, pitch = Math.atan2((h[2] + h[3] - h[0] - h[1]) / 2, D.base), roll = Math.atan2((h[0] + h[2] - h[1] - h[3]) / 2, D.track), mid = (D.a - D.b) / 2;
    const at = at3(car.lat, car.lon, mean - mid * pitch).addScaledVector(f, mid), root = car.body.root; root.quaternion.setFromRotationMatrix(M.makeBasis(up.clone().cross(f), up, f)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, 0, roll))); E.put(root, at); car.body.lean(D.pitch - pitch, D.roll - roll, clamp(base - mean, -.16, .5)); car.body.pose(D);
  }
  const gap = () => { if (!car) return 1e9; const n = (p.lat - car.lat) * 111195, e = (p.lon - car.lon) * 111195 * Math.cos(car.lat * rad), y = car.D.yaw, al = n * Math.cos(y) + e * Math.sin(y), sd = e * Math.cos(y) - n * Math.sin(y); return Math.hypot(Math.max(0, Math.abs(al) - car.body.size[2] / 2), Math.max(0, Math.abs(sd) - car.body.size[0] / 2)); };
  function enter() { inside = true; keys.clear(); p.speed = 0; yawCam = 0; turn = 0; cam.pitch = 8; toast(E.coarse ? 'The left pad drives and steers' : 'W and S to drive, A and D to steer, Space for the handbrake, F to get out', 5000); }
  function leave(force) {
    const D = car.D; if (!force && D.speed > 2) { toast('Stop first'); return; } const side = left() ? -1 : 1, x = side * (car.body.size[0] / 2 + .55), n = Math.cos(D.yaw), e = Math.sin(D.yaw); p.lat = car.lat + north(e * x); p.lon = car.lon + east(-n * x, car.lat); walls(p, .4); p.face = cam.yaw = (D.yaw / rad + 360) % 360; p.h = p.ground = E.groundAt(p.lat, p.lon); p.vy = 0; p.floor = true; inside = false; Object.assign(D, { ve: 0, vn: 0, r: 0 }); E.beam = null; sound.beep(false); keys.clear();
  }

  /* pushes the car out of the buildings and out of other cars, and passes on the blow */
  function collide(dt) {
    const D = car.D, [W, H, L] = car.body.size, c = Math.cos(D.yaw), s = Math.sin(D.yaw), hx = W / 2, hz = L / 2, low = D.z - D.spec.h, pts = []; for (const z of [-hz, -hz / 2, 0, hz / 2, hz]) for (const x of Math.abs(z) === hz ? [-hx, 0, hx] : [-hx, hx]) pts.push([s * z - c * x, c * z + s * x]);      // east, north from the middle
    let worst = 0; const push = (ne, nn, depth, re, rn, o) => { car.lat += north(nn * depth); car.lon += east(ne * depth, car.lat); worst = Math.max(worst, D.hit(ne, nn, re, rn, o)); };
    E.solidsNear(car.lat, car.lon, hz + 1, (b, _x, _y, d) => { if (low > b.top - .5 || low + H < b.base - 2) return; const ring = b.ring, k = 4096, X0 = (tileX(car.lon, 14) - d.x) * k, Y0 = (tileY(car.lat, 14) - d.y) * k; let deep = 0, hit = null;
      for (const [e, n] of pts) { const X = X0 + e / d.unit, Y = Y0 - n / d.unit; if (!E.inside(ring, X, Y)) continue; let best = 1e9, bx = 0, by = 0; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) { const ax = ring[j], ay = ring[j + 1], ux = ring[i] - ax, uy = ring[i + 1] - ay, t = clamp(((X - ax) * ux + (Y - ay) * uy) / (ux * ux + uy * uy || 1)), q = Math.hypot(X - ax - ux * t, Y - ay - uy * t); if (q < best) { best = q; bx = ax + ux * t - X; by = ay + uy * t - Y; } } if (best * d.unit > deep) { deep = best * d.unit; hit = [bx, -by, e, n]; } }
      if (!hit) for (let i = 0; i < ring.length; i += 2) { const e = (ring[i] - X0) * d.unit, n = -(ring[i + 1] - Y0) * d.unit, z = e * s + n * c, x = -e * c + n * s; if (Math.abs(z) < hz && Math.abs(x) < hx) { const dz = hz - Math.abs(z), dx = hx - Math.abs(x); if (dz < dx) { deep = dz; const g = -Math.sign(z); hit = [s * g, c * g, e, n]; } else { deep = dx; const g = -Math.sign(x); hit = [-c * g, s * g, e, n]; } break; } }
      if (hit && deep > .001) { const l = Math.hypot(hit[0], hit[1]) || 1; push(hit[0] / l, hit[1] / l, Math.min(deep + .01, 1.2), hit[2], hit[3], {}); } });
    for (const o of others()) { if (!o.lat || o.car === car.body) continue; const n = (o.lat - car.lat) * 111195, e = (o.lon - car.lon) * 111195 * Math.cos(car.lat * rad); if (Math.hypot(n, e) > hz + 4) continue; const oy = o.face * rad, ow = o.car.size[0] / 2, ol = o.car.size[2] / 2 - ow, ml = hz - hx, ov = [Math.sin(oy) * o.speed, Math.cos(oy) * o.speed]; for (const a of [-ml, 0, ml]) for (const b of [-ol, 0, ol]) { const de = s * a - e - Math.sin(oy) * b, dn = c * a - n - Math.cos(oy) * b, q = Math.hypot(de, dn), min = hx + ow; if (q < min && q > .01) { const ne = de / q, nn = dn / q; push(ne, nn, min - q, s * a - ne * hx, c * a - nn * hx, { other: ov, weight: o.car.mass ?? 1400 }); o.speed *= .2; o.shock = 3; } } }
    if (worst > 1.2) { sound.thump(clamp(worst / 9, .15, 1.2), 70 + worst * 6); shake = clamp(worst / 14, 0, .5); crash = Math.max(crash, worst); if (worst > 7) toast(`A crash at ${Math.round(worst * 3.6)} km/h`); }
  }
  const input = { go: 0, stop: 0, turn: 0, hand: false };
  function read(dt) {
    const K = (...k) => k.some(x => keys.has(x)); let x = (K('KeyD', 'ArrowRight') ? 1 : 0) - (K('KeyA', 'ArrowLeft') ? 1 : 0), go = K('KeyW', 'ArrowUp') ? 1 : 0, stop = K('KeyS', 'ArrowDown') ? 1 : 0, exact = false; if (stick.on) { x = Math.sign(stick.x) * Math.abs(stick.x) ** 1.5; go = clamp(-stick.y * 1.25); stop = clamp(stick.y * 1.25); exact = true; }
    const g = [...(navigator.getGamepads?.() ?? [])].find(Boolean); if (g) { const a = g.axes[0] ?? 0; if (Math.abs(a) > .08) { x = Math.sign(a) * ((Math.abs(a) - .08) / .92) ** 1.6; exact = true; } go = Math.max(go, g.buttons[7]?.value ?? 0); stop = Math.max(stop, g.buttons[6]?.value ?? 0); if (g.buttons[0]?.pressed) input.hand = true; cam.yaw = 0; }
    const pace = exact ? 9 : x === 0 ? 5 : 2.8; turn += clamp(x - turn, -pace * dt, pace * dt); const soft = (v, to, up, down) => v + clamp(to - v, -down * dt, up * dt); input.go = soft(input.go, go, 5, 9); input.stop = soft(input.stop, stop, 6, 10); input.turn = turn; input.hand = K('Space') || horn === 'hand' || !!g?.buttons[0]?.pressed;
  }
  function drive(dt) {
    const D = car.D; read(dt); D.surface = SURFACE[kindOf(car.lat, car.lon)]?.[0] ?? .5;
    /* the ground under each wheel, as a small plane, taken once a frame */
    const c = Math.cos(D.yaw), s = Math.sin(D.yaw), H = (e, n) => E.groundAt(car.lat + north(n), car.lon + east(e, car.lat)), span = .5, planes = new Map(); let water = 0; for (const w of D.wheels) { const e = s * w.fx - c * w.fy, n = c * w.fx + s * w.fy, h = H(e, n), kind = kindOf(car.lat + north(n), car.lon + east(e, car.lat)); if (kind === 'water') water++; const [grip, roll] = SURFACE[kind] ?? [.35, .25], ge = clamp((H(e + span, n) - H(e - span, n)) / span / 2, -1.2, 1.2), gn = clamp((H(e, n + span) - H(e, n - span)) / span / 2, -1.2, 1.2), k = Math.hypot(1, ge, gn); planes.set(w, [e, n, h, ge, gn, grip, roll, k]); }
    const out = [0, 0, 0, 0, 0]; D.step(dt, input, (e, n, w) => { const q = planes.get(w); out[0] = q[2] + (e - q[0]) * q[3] + (n - q[1]) * q[4]; out[1] = q[5]; out[2] = q[6]; out[3] = q[3] / q[7]; out[4] = q[4] / q[7]; return [...out]; });
    car.lat += north(D.n); car.lon += east(D.e, car.lat); D.e = D.n = 0; collide(dt); show(); const u = D.spec; car.body.lights(E.info().day < .5 || E.uniforms.fog.value > 2 || E.air.rain > .5 ? 1 : 0, D.gear > 0 ? D.brake : 0, D.gear < 0 ? 1 : 0);
    if (E.info().day < .5) { const f = pointOf(0, .62, car.body.front - .1), to = pointOf(0, .62, car.body.front + 1).sub(f).normalize(); E.beam = { at: f, to, power: 1 }; } else E.beam = null;
    if (water >= 3) { stuck += dt; D.ve *= 1 - dt * 1.6; D.vn *= 1 - dt * 1.6; if (stuck > 2.5) { stuck = 0; const o = lane(car.lat, car.lon, { reach: 900 }); if (o) { place(o.lat, o.lon, o.dir); toast('The car was in the water. It is back on the road'); } } } else stuck = 0;
    p.lat = car.lat; p.lon = car.lon; p.h = p.ground = D.z - u.h; p.face = (D.yaw / rad + 360) % 360; p.speed = D.speed; p.floor = true; p.swim = false; sound.car({ rpm: D.rpm, throttle: D.throttle, speed: D.speed, slide: D.air ? 0 : D.slide, cylinders: u.kw > 200 ? 8 : u.kw > 160 ? 6 : 4, inside: view === 1, wet: E.uniforms.wetness.value });
  }
  /* the camera: behind the car, or where the driver's eyes are */
  const back = V(); let dist = 6;
  function look(dt, eye, quat) {
    const D = car.D, up = onGlobe(car.lat, car.lon), [e, n] = frameAt(up), dirOf = a => n.clone().multiplyScalar(Math.cos(a)).addScaledVector(e, Math.sin(a)), free = performance.now() - cam.last < 2500, jolt = shake > .01 ? V((Math.random() - .5), (Math.random() - .5), (Math.random() - .5)).multiplyScalar(shake * .25) : V(); shake *= Math.exp(-dt * 6);
    if (view === 1) { const s = car.body.at, x = s ? s[0] : (left() ? -1 : 1) * .36, at = pointOf(x, s ? s[1] + .30 : car.body.size[1] * .80, s ? s[2] - .46 : .12), root = car.body.root.quaternion, off = free ? (((cam.yaw - p.face + 540) % 360) - 180) * rad : 0; if (!free) cam.yaw = p.face; eye.copy(at).add(jolt.multiplyScalar(.3)); quat.copy(root).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(D.pitch * .25 + (free ? cam.pitch - 8 : 2) * rad, Math.PI - off, 0, 'YXZ'))); return 72; }
    const moving = D.speed > 2.5 ? Math.atan2(D.ve, D.vn) : D.yaw + (D.gear < 0 && D.speed > .5 ? Math.PI : 0), want = D.gear < 0 && D.speed > 2.5 ? moving : D.yaw + clamp((((moving - D.yaw) / rad + 540) % 360 - 180) * rad, -.7, .7) * .5; if (!free) { const off = ((want / rad - cam.yaw + 540) % 360) - 180; cam.yaw = (cam.yaw + off * (1 - Math.exp(-dt * 4)) + 360) % 360; cam.pitch += (9 - cam.pitch) * (1 - Math.exp(-dt * 2)); }
    const size = car.body.size, f = dirOf(cam.yaw * rad), pit = cam.pitch * rad, far = (size[2] * .95 + 1.6) * clamp(cam.dist / 4.4, .6, 3) * (1 + D.speed * .0025), head = at3(car.lat, car.lon, D.z - D.spec.h + size[1] * .92); back.copy(f).multiplyScalar(-Math.cos(pit)).addScaledVector(up, Math.sin(pit)); let ok = far; for (let d = 2; d <= far; d += .45) { const q = head.clone().addScaledVector(back, d), [la, lo] = latLon(q), h = q.length() - R; let hit = h < E.groundAt(la, lo) + .3; if (!hit) E.solidsNear(la, lo, .3, (b, x, y) => { if (!hit && h < b.top && E.inside(b.ring, x, y)) hit = true; }); if (hit) { ok = Math.max(1.8, d - .5); break; } } dist += (ok - dist) * Math.min(1, dt * (ok < dist ? 16 : 3)); eye.copy(head).addScaledVector(back, dist).add(jolt); quat.setFromRotationMatrix(M.lookAt(eye, head.addScaledVector(f, 1.5), up)); return 60 + Math.min(14, D.speed * .22);
  }
  return {
    bring, lane, enter, leave, drive, look, show, gap, get car() { return car; }, get inside() { return inside; }, get view() { return view; }, turnView() { view = 1 - view; cam.last = 0; }, horn(v) { sound.beep(v); }, hand(v) { horn = v ? 'hand' : false; }, paint(c) { car?.body.paint(c); if (car) car.paint = c; },
    /* a car left standing still keeps its place and its weight on the springs */
    rest() { if (car && !inside) { car.body.lights(0); E.beam = null; } },
    drop() { if (!car) return; if (inside) { inside = false; E.beam = null; } E.remove(car.body.root); car.body.dispose(); car = null; }, place,
    /* where the driver sits, for a car you can see into */
    seat() { if (!car?.body.at) return null; const [x, y, z] = car.body.at; return pointOf(x, y - 1.0, z - .46); }
  };
}
