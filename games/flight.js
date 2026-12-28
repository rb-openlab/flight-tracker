/* How an aircraft moves. Real forces: lift, drag, thrust and weight in air that thins with height.
   Position is in metres from the centre of the Earth. The nose points along -Z, the right wing along +X, up is +Y.
   No drawing here, so the whole file can be tested without a browser. */
import { Vector3, Quaternion, Matrix4 } from 'three';
import { R, rad, clamp, smooth } from './geo.js';
const KT = .514444, FT = .3048, G = 9.80665;
export const density = h => h < 11000 ? 1.225 * (1 - 2.25577e-5 * h) ** 4.2559 : h < 20000 ? .36391 * Math.exp(-(h - 11000) / 6341.6) : .08803 * (1 + (h - 20000) / 216650) ** -35.163;
export const soundSpeed = h => 340.29 * Math.sqrt(h < 11000 ? 1 - 2.25577e-5 * h : .75187);

export function specOf(row) {                                 // turns a row of planes.json into numbers the physics can use
  const [name, group, L, span, area, tonnes, power, cruise, vapp, ceil, range, seats, lay, est, tags] = row, has = t => lay.split(' ').includes(t), heli = /heli/.test(lay), tilt = has('tilt'), glider = group === 'glider', prop = /(^| )[pnx]\d/.test(lay), jet = !prop && !heli && !glider, full = tonnes * 1000;
  /* fighters fly without outside loads and with half their fuel; their speeds in the lists are for that weight too */
  const agile = group === 'military' && jet && tonnes < 60 && seats <= 2;
  const mass = full * (agile ? .58 : tonnes > 20 ? .82 : tonnes > 5 ? .88 : .96), W = mass * G, s = { name, group, L, span, area, mass, cruise: cruise * KT, vapp: vapp * KT, ceil: ceil * FT, range: range * 1000, seats, lay, heli, tilt, glider, prop, jet, est, tags, fixed: has('R') || glider || (heli && tonnes < 5), agile, tail: has('C'), water: has('F'), fighter: group === 'military' && tonnes < 60, power: power * 1000 };
  s.engines = Math.max(1, (lay.match(/(^| )[pnxwfb](\d)( |$)/) ?? [0, 0, 1])[2] | 0);
  /* fuel on board, from the range the type is known for (Breguet), and the propeller, from the power of one engine */
  s.tank = Math.min(mass * .5, full * (glider ? 0 : 1 - Math.exp(-range / (heli ? 6000 : jet ? 25000 : 9500)))); s.turbine = prop && s.power / s.engines > 450000; s.disc = prop ? s.engines * Math.PI / 4 * (.56 * (s.power / s.engines / 1000) ** .25) ** 2 : 0;
  s.lag = clamp(.10 + .16 * Math.log10(Math.max(1, tonnes)), .1, .6); s.fast = cruise > 560 || /fast/.test(tags);
  if (heli) { s.lift = W * 1.55; s.bodyDrag = W * Math.tan(12 * rad) / (.5 * 1.1 * s.cruise ** 2); return s; }
  const AR = span * span / area; s.k = 1 / (Math.PI * .8 * Math.max(1.2, AR)); s.slope = 2 * Math.PI * AR / (AR + 2.6) * (s.agile ? 1.1 : /s[3-6]\d/.test(lay) ? .88 : 1); /* the body and the wing roots of a fighter lift too */ s.a0 = s.fighter || has('D') ? 0 : -2.6 * rad;
  const vs = s.vapp / 1.3; s.clFull = clamp(2 * W / (1.225 * vs * vs * area), 1.05, 3.8); s.clClean = s.clFull * (s.fighter || has('D') ? .9 : jet ? .62 : .76); s.vs0 = Math.sqrt(2 * W / (1.225 * s.clFull * area)); s.vs1 = Math.sqrt(2 * W / (1.225 * s.clClean * area)); s.vr = 1.08 * Math.sqrt(2 * W / (1.225 * (s.clClean * .55 + s.clFull * .45) * area)); s.vapp = 1.3 * s.vs0;
  s.high = cruise > 560 ? s.ceil * .93 : Math.min(s.ceil * .9, jet ? 10700 : tonnes > 5 ? 6700 : 2400); s.thrust = 1; const T = pull(s, s.high, s.cruise, .86), q = .5 * density(s.high) * s.cruise ** 2, cl = W / (q * area), ind = s.k * cl * cl; s.crit = s.fast ? 1.02 : Math.max(.55, s.cruise / soundSpeed(s.high) + .035);
  if (glider) { s.cd0 = .0125; s.k = 1 / (Math.PI * .95 * AR); } else { let cd = T / (q * area) - ind - wave(s, s.cruise / soundSpeed(s.high)); if (cd < .015) { s.thrust = (.0165 + ind + wave(s, s.cruise / soundSpeed(s.high))) * q * area / T; cd = .0165; } s.cd0 = Math.min(cd, s.fighter && !est && jet ? .024 : .2); }
  s.vmo = Math.max(s.cruise * (s.fighter ? 1.5 : 1.02), s.vapp * 1.9); s.mmo = s.fast ? Math.max(1.6, s.cruise / 290) : s.crit + .05; return s;
}
const wave = (s, M) => { const d = M - s.crit; return d <= 0 ? 0 : s.fast ? .016 * smooth(0, .12, d) / Math.sqrt(1 + d * .8) : Math.min(.18, 14 * d * d); };
export function pull(s, h, V, lever) {                         // thrust in newtons
  const r = density(h) / 1.225, extra = 1 + (s.thrust - 1) * smooth(.3, .9, h / s.high) * smooth(.3, .85, V / s.cruise); if (s.glider) return 0; if (s.jet) return s.power * lever * r ** .8 * Math.max(.28, 1 - (s.fast ? .12 : .48) * V / soundSpeed(h)) * extra;
  /* a propeller pushes air back: the power goes into the thrust times the speed of the air through the disc */
  const rho = r * 1.225, P = s.power * lever * (s.turbine ? Math.min(1, r * 1.45) : Math.max(0, (r - .117) / .883)) * (.60 + .23 * smooth(0, s.cruise * .85, V)); let T = P / Math.max(20, V); for (let i = 0; i < 12; i++) T = (T + P / (V / 2 + Math.sqrt(V * V / 4 + T / (2 * rho * s.disc)))) / 2;
  const mill = .5 * rho * V * V * s.disc * (s.turbine ? .03 : .17) * smooth(.22, .03, lever); return T * extra - mill;      // a propeller without power is turned by the air and slows the plane
}
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

export function createFlight(row, bottom = 2) {
  const s = specOf(row), f = { s, p: new Vector3(R + 100, 0, 0), v: new Vector3(), q: new Quaternion(), w: new Vector3(), bottom, throttle: 0, engine: 0, flaps: 0, flapsNow: 0, gear: 1, gearNow: 1, spoiler: 0, brake: 0, reverse: 0, trim: 0, fuel: 1, easy: true, ground: true, wrecked: null, events: [], holdPath: 0, load: 1, stall: 0, time: 0, steer: 0, mass: s.mass, h: 0, ias: 0, V: 0, M: 0, agl: 0, alpha: 0, beta: 0, rho: 1.225 };
  const bx = new Vector3(), by = new Vector3(), bz = new Vector3(), up = new Vector3(), va = new Vector3(), dir = new Vector3(), lift = new Vector3(), F = new Vector3(), t = new Vector3(), side = new Vector3(), dq = new Quaternion(), m = new Matrix4(); let lowTime = 0, wobble = 0;
  const axes = () => { bx.copy(X).applyQuaternion(f.q); by.copy(Y).applyQuaternion(f.q); bz.copy(Z).applyQuaternion(f.q); up.copy(f.p).normalize(); };
  f.point = (heading, pitch, bank) => { up.copy(f.p).normalize(); const e = t.set(0, 1, 0).cross(up).normalize().clone(), n = up.clone().cross(e), h = heading * rad, ahead = n.clone().multiplyScalar(Math.cos(h)).addScaledVector(e, Math.sin(h)), nose = ahead.clone().multiplyScalar(Math.cos(pitch * rad)).addScaledVector(up, Math.sin(pitch * rad)), right = ahead.clone().cross(up).normalize(), top = right.clone().cross(nose); f.q.setFromRotationMatrix(m.makeBasis(right, top, nose.clone().negate())); f.q.multiply(dq.setFromAxisAngle(Z, -bank * rad)); f.w.set(0, 0, 0); };
  f.attitude = () => { axes(); const e = t.set(0, 1, 0).cross(up).normalize(), n = side.copy(up).cross(e), nose = -bz.dot(up), heading = (Math.atan2(-bz.dot(e), -bz.dot(n)) / rad + 360) % 360; let track = heading; const ve = f.v.dot(e), vn = f.v.dot(n); if (Math.hypot(ve, vn) > 1.5) track = (Math.atan2(ve, vn) / rad + 360) % 360; return { pitch: Math.asin(clamp(nose, -1, 1)) / rad, bank: Math.atan2(-bx.dot(up), by.dot(up)) / rad, heading, track, vs: f.v.dot(up), speed: Math.hypot(ve, vn), path: Math.atan2(f.v.dot(up), Math.hypot(ve, vn)) / rad }; };

  /* input: { pitch, roll, yaw } from -1 to 1 (pull, right, right). env: { ground(p) → metres above sea, paved, water, wind: Vector3, lift: m/s of rising air } */
  f.step = (dt, input, env) => {
    if (f.wrecked) return; axes(); f.time += dt; const h = f.p.length() - R, rho = density(h) * (env.thin ?? 1), a = soundSpeed(h), land = env.ground, over = h - land - f.bottom;
    va.copy(f.v).sub(env.wind); if (env.lift) va.addScaledVector(up, -env.lift); const V = Math.max(.01, va.length()), fw = -va.dot(bz), sd = va.dot(bx), vt = va.dot(by), alpha = Math.atan2(-vt, Math.max(.5, fw)), beta = Math.atan2(sd, Math.max(.5, Math.abs(fw))), q = .5 * rho * V * V, M = V / a;
    const spool = s.jet ? .32 : 1.2; f.engine += clamp((f.fuel > 0 ? f.throttle : 0) - f.engine, -spool * dt, spool * dt); f.flapsNow += clamp(f.flaps - f.flapsNow, -.12 * dt, .12 * dt); if (!s.fixed) f.gearNow += clamp(f.gear - f.gearNow, -.16 * dt, .16 * dt); else f.gearNow = 1;
    Object.assign(f, { alpha, beta, V, M, h, agl: over, ias: V * Math.sqrt(rho / 1.225), rho }); f.mass = s.mass - s.tank * (1 - f.fuel); const g0 = G * (R / (R + h)) ** 2, W = f.mass * g0; F.copy(up).multiplyScalar(-W); const sinB = clamp(-bx.dot(up), -1, 1), bank = Math.atan2(-bx.dot(up), by.dot(up)), nose = Math.asin(clamp(-bz.dot(up), -1, 1)), path = Math.asin(clamp(f.v.dot(up) / Math.max(1, f.v.length()), -1, 1)); let wx = 0, wy = 0, wz = 0, Lup = 0;

    if (s.heli) {
      const thin = Math.min(1, rho / 1.225 * 1.12), near = 1 + .12 * smooth(s.span, 0, over), vs = f.v.dot(up); let col = f.engine * 2; if (f.easy) { const want = (f.throttle - .5) * (f.throttle > .5 ? 22 : 16); col = clamp(1 / Math.max(.35, by.dot(up)) + (want - vs) * .16, f.ground && f.throttle < .5 ? 0 : .2, 1.55); if (f.fuel <= 0) col = .85; }
      col = Math.min(col, 1.55 * thin); f.load = col; F.addScaledVector(by, W * col * near); Lup = W * col * near * by.dot(up); F.addScaledVector(va, -.5 * rho * V * s.bodyDrag); F.addScaledVector(up, -vs * W * .035); F.addScaledVector(bx, -sd * W * .02);
      const lean = 24 * rad, fwd = -va.dot(bz); let tp = -input.pitch * -1, tr = input.roll; if (f.easy) { const hoverP = Math.abs(input.pitch) < .04 ? clamp(fwd * .010, -.12, .12) * (V < 14 ? 1 : 0) : 0, hoverR = Math.abs(input.roll) < .04 ? clamp(-sd * .02, -.15, .15) * (V < 14 ? 1 : 0) : 0; const wantP = tp * lean + hoverP + (Math.abs(input.pitch) < .04 && V >= 14 ? f.cruiseLean ?? -Math.atan(.5 * rho * V * V * s.bodyDrag / W) : 0), wantR = tr * 35 * rad + hoverR; wx = (wantP - nose) * 2.4; wz = -(wantR - bank) * 2.6; } else { wx = tp * .7; wz = -tr * .9; }
      wy = -input.yaw * 1.1 * (1 - .55 * smooth(10, 50, V)) + (V > 12 ? -beta * 1.4 * smooth(12, 35, V) - G * Math.tan(clamp(bank, -1, 1)) / Math.max(20, V) * smooth(12, 30, V) : 0);
    } else {
      const flap = f.flapsNow, edge = env.nearGround ?? smooth(s.span * .9, 0, over), max = s.clClean + (s.clFull - s.clClean) * flap, a0 = s.a0 - (s.agile ? .09 : .075 * (s.clFull - s.clClean)) * flap, crit = a0 + max / s.slope, over_ = alpha - crit; let CL = s.slope * (alpha - a0); if (over_ > -.03) CL = max * (1 - .42 * smooth(-.03, .16, over_)); if (alpha < -.2) CL = Math.max(CL, -max * .7); f.stall = over_ > 0 ? 1 : over_ > -.05 ? .5 : 0; f.reserve = crit - alpha;
      CL *= 1 - .55 * f.spoiler * (f.ground ? 1 : .35); const CD = s.cd0 + s.k * CL * CL * (1 - .45 * edge) + (s.fixed ? 0 : (s.jet ? .017 : .022) * f.gearNow) + (.012 + .055 * flap) * flap + .055 * f.spoiler + wave(s, M) + (over_ > 0 ? .10 + .5 * over_ : 0) + .5 * beta * beta;
      dir.copy(va).divideScalar(V); lift.copy(bx).cross(dir).normalize(); const Lf = q * s.area * CL; Lup = Lf * lift.dot(up); f.load = Lf / W; F.addScaledVector(lift, Lf).addScaledVector(dir, -q * s.area * CD).addScaledVector(bx, -q * s.area * .75 * beta);
      const idle = s.glider ? 0 : s.jet ? .045 : .03, lever = f.fuel > 0 ? idle + (1 - idle) * f.engine : 0; let T = pull(s, h, V, lever) * (env.thin ?? 1) ** .8; if (f.reverse && f.ground) T *= -.42; f.pull = T; F.addScaledVector(bz, -T);
      /* turning: the controls bite harder as the air gets faster */
      const eff = clamp(q / (.5 * 1.225 * s.vs0 ** 2) * .8, 0, 1.25), speedy = Math.max(V, s.vs0 * .7), cb = Math.cos(bank), turn = G * Math.tan(clamp(bank, -1.25, 1.25)) / speedy, up_ = Math.abs(bank) < 1.4 ? turn * Math.sin(bank) : 0; const maxRoll = (s.fighter ? 3 : /aero/.test(s.tags) ? 3.2 : s.mass < 6000 ? 1.05 : s.mass < 60000 ? .52 : .34), maxPitch = (s.fighter ? .55 : /aero/.test(s.tags) ? .9 : s.mass < 6000 ? .34 : .12);
      if (f.easy) {
        const cap = s.fighter || /aero/.test(s.tags) ? 1.15 : s.mass < 6000 ? .96 : .58, busy = Math.abs(input.pitch) > .02; if (busy || f.ground) f.holdPath = path; /* hold the path: ask for a change of path, and take off the change that is already under way, or a heavy plane swings up and down */ const err = f.holdPath - path, hold_ = clamp(err * .7, -.05, .05), rise = (f.load * cb - Math.cos(path)) * G / speedy; wx = up_ * Math.min(1, eff * 1.3) + (busy ? input.pitch * Math.min(maxPitch, (s.fighter ? 6 : 1.4) * G / speedy) : clamp(hold_ * 2 - rise, -.08, .08) * Math.sign(cb || 1)); if (busy) f.holdPath = path;
        const room = crit - .055 - alpha; if (room < .05) wx = Math.min(wx, room * 1.6); if (!f.ground && f.ias > s.vmo * 1.04 && wx < .02) wx = Math.max(wx, .015); if (alpha < -.10) wx = Math.max(wx, .1); const gmax = s.fighter ? 7 : /aero/.test(s.tags) ? 6 : 2.4; if (f.load > gmax) wx = Math.min(wx, up_ - (f.load - gmax) * .1);
        const wantRoll = Math.abs(input.roll) > .02 ? input.roll * maxRoll * .8 : Math.abs(bank) < .045 ? -bank * 1.2 : 0; wz = -clamp(Math.sign(wantRoll) === Math.sign(bank) ? wantRoll * smooth(cap + .02, cap - .16, Math.abs(bank)) : wantRoll, -maxRoll, maxRoll); if (Math.abs(bank) > cap + .03) wz = Math.sign(bank) * maxRoll * .4; wz *= Math.min(1, eff * 1.4);
      } else {
        const aim = s.a0 + (s.clClean * .36) / s.slope + f.trim * .10 + input.pitch * (input.pitch > 0 ? crit - s.a0 + .06 : .20); wx = up_ * .85 + clamp((aim - alpha) * 1.7, -.4, .4) * eff; wz = -(input.roll * maxRoll * eff - bank * .015);
        if (over_ > 0) { wobble += (Math.sin(f.time * 2.1) * .6 + Math.sin(f.time * 5.3) * .3 - wobble) * dt * 3; wx = wx * .3 - clamp(over_ * 3, .06, .5); wz += wobble * .9; }
      }
      wy = -(G / speedy) * sinB * Math.min(1, eff) * .98 - beta * 1.5 * eff - input.yaw * (f.easy ? .10 : .22) * eff;
    }
    /* wheels on the ground */
    if (over <= .02 && f.v.dot(up) <= .4 && !(f.ground && Lup > W * 1.005)) {
      const sink = -f.v.dot(up) + (env.climb ?? 0); if (!f.ground) { f.ground = true; const hit = { type: 'touch', sink, bank: bank / rad, pitch: nose / rad, speed: V, water: env.water, paved: env.paved, gear: f.gearNow > .9 }; f.events.push(hit); lowTime = 0; const hard = s.mass > 6000 ? 5.2 : 4.4; if (env.water && !s.water) f.wrecked = 'You came down in the water'; else if (sink > hard) f.wrecked = `You hit the ground at ${Math.round(sink / FT * 60).toLocaleString("en-GB")} feet a minute`; else if (Math.abs(bank) > 24 * rad) f.wrecked = 'A wing tip hit the ground'; else if (nose < -9 * rad && !s.heli) f.wrecked = 'The nose hit the ground first'; else if (sink > 1.6 && !s.heli) { f.v.addScaledVector(up, sink * 1.32); f.ground = sink < 1.9; } }
      if (f.ground) {
        f.v.addScaledVector(up, -f.v.dot(up) + (env.climb ?? 0)); f.p.setLength(R + land + f.bottom); const N = Math.max(0, W - Math.max(0, Lup)), g = N / f.mass, belly = !s.fixed && f.gearNow < .5 && !s.heli, roll = (s.heli ? (Math.abs(input.pitch) > .05 && f.throttle > .45 ? .05 : .5) : belly ? .38 : env.water ? .05 : env.paved ? .018 : .045) + f.brake * (env.paved ? s.mass > 6000 ? .34 : .42 : .25), sp = f.v.length();
        t.copy(bz).addScaledVector(up, -bz.dot(up)).normalize(); const along = -f.v.dot(t), slip = f.v.dot(side.copy(bx).addScaledVector(up, -bx.dot(up)).normalize()); const stop = Math.min(Math.abs(along) / dt, roll * g); F.addScaledVector(t, Math.sign(along) * stop * f.mass); F.addScaledVector(side, -Math.sign(slip) * Math.min(Math.abs(slip) / dt, .75 * g) * f.mass);
        f.steer += clamp(input.yaw - f.steer, -2.5 * dt, 2.5 * dt); if (!s.heli) { const most = .95 * smooth(45, 3, sp) + .035; wy = -clamp(along * Math.tan(f.steer * most) / (s.L * .4), -.5, .5) - (N / W) * beta * .0; const rest = s.tail ? 11 * rad * (1 - smooth(s.vs0 * .45, s.vs0 * .75, V)) : 0, bite = smooth(s.vr * .72, s.vr * .95, f.ias); wx = input.pitch > .02 ? input.pitch * bite * (s.fighter ? .22 : s.mass > 6000 ? .075 : .16) + (rest - nose) * (1 - bite) : f.easy && f.throttle > .6 && bite > .9 && input.pitch > -.02 ? 0 : (rest - nose) * 1.2; if (nose > (s.fighter ? 16 : 13) * rad && wx > 0) { wx = 0; if (s.mass > 20000 && !f.scraped) { f.scraped = true; f.events.push({ type: 'tail' }); } } wz = bank * 6; } else { wx = -nose * 5 * (1 - smooth(.7, 1, Lup / W)) + wx * smooth(.7, 1, Lup / W); wz = bank * 5; wy = -input.yaw * .6 * smooth(.3, .8, Lup / W); }
      }
    } else if (f.ground && over > .25) { f.ground = false; f.scraped = false; f.events.push({ type: 'lift', speed: V }); }
    if (over < -1.5) { f.p.setLength(R + land + f.bottom); }
    const lag = f.ground ? .08 : s.lag; f.w.x += (wx - f.w.x) * Math.min(1, dt / lag); f.w.y += (wy - f.w.y) * Math.min(1, dt / lag); f.w.z += (wz - f.w.z) * Math.min(1, dt / lag);
    const spin = f.w.length(); if (spin > 1e-6) f.q.multiply(dq.setFromAxisAngle(t.copy(f.w).divideScalar(spin), spin * dt)).normalize();
    f.v.addScaledVector(F, dt / f.mass); f.p.addScaledVector(f.v, dt); if (f.ground && Lup <= W * 1.005) f.p.setLength(R + land + f.bottom); if (!s.glider) f.fuel = Math.max(0, f.fuel - dt * (.12 + .88 * f.engine) * s.cruise / s.range * (s.heli ? .8 : 1));
  };
  /* steer by numbers: used by the autopilot. want: { heading, height or climb, speed } in degrees, metres, metres a second. Returns the stick. */
  let sum = 0;
  f.auto = (want, dt, now) => { const s1 = f.s, turn = ((want.heading - now.track + 540) % 360) - 180, cap = s1.heli ? 18 : s1.fighter ? 40 : s1.mass < 6000 ? 24 : 26, bank = clamp(turn * (want.gain ?? 1.3), -cap, cap), out = { pitch: 0, roll: clamp((bank - now.bank) * (s1.heli ? .028 : .06), -1, 1), yaw: 0 }; if (s1.heli) out.roll = bank / 35;
    const v = Math.max(20, f.v.length()); let climb = want.climb; f.h = f.p.length() - R; if (want.height !== undefined) { const most = s1.heli ? f.agl > 180 ? 10 : 4.5 : s1.jet ? 12 : s1.mass > 6000 ? 7 : 3.5; climb = clamp((want.height - f.h) * .12, -most * .8, most); if (climb > 0 && !s1.glider && f.ias < Math.max(want.speed * .9, s1.vs1 * 1.2)) climb *= clamp((f.ias / s1.vs1 - 1.08) * 5, 0, 1); }
    if (s1.heli) { f.throttle = clamp(.5 + climb / (climb > 0 ? 22 : 16) * .5 * 2, .02, 1); const vf = now.speed; sum = clamp(sum + (want.speed - vf) * dt * .004, -.6, .6); out.pitch = clamp(-(want.speed - vf) * .03 - sum, -.9, .9); return out; }
    f.holdPath += clamp(Math.asin(clamp(climb / v, -.35, .35)) - f.holdPath, -.03 * dt * 2, .03 * dt * 2); if (!f.easy) out.pitch = clamp((f.holdPath - now.path * rad) * 3, -.6, .6);
    if (!s1.glider && want.speed) { const e = want.speed - f.ias, acc = (f.ias - (f.lastIas ?? f.ias)) / dt; f.lastIas = f.ias; f.slope_ = (f.slope_ ?? 0) * .97 + acc * .03; f.throttle = clamp(f.throttle + (e * .018 - f.slope_ * .22) * dt, 0, 1); } return out; };
  return f;
}
