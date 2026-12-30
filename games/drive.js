/* How a car moves. Real units: metres, seconds, kilograms, newtons, radians. Nothing here draws; it can be tested on its own.
   Four tyres (magic formula with combined slip and relaxation length), four springs and dampers, engine torque curve through gears, brakes with ABS, drag, rolling resistance, slopes and jumps.
   x is east, y is north, z is up; heading runs clockwise from north; left and right are the driver's. */
const G = 9.81, AIR = 1.225, TURN = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/* mass kg, power kW at rpm, torque Nm, cda m2, grip of the tyre on dry asphalt, drive: f r a, gears, final, sprint and top: what this model does in the test (s to 100 km/h, km/h), h: height of the centre of mass, front: share of the weight on the front axle */
export const CARS = {
  sedan: { name: 'Saloon', sprint: 8.9, top: 220, mass: 1480, kw: 118, at: 5800, nm: 230, red: 6400, cda: .62, grip: 1.0, drive: 'f', h: .54, front: .60 },
  hatchback: { name: 'Hatchback', sprint: 9.8, top: 196, mass: 1260, kw: 85, at: 5500, nm: 190, red: 6300, cda: .64, grip: .98, drive: 'f', h: .54, front: .61 },
  compact: { name: 'Small city car', sprint: 13.3, top: 162, mass: 940, kw: 51, at: 6000, nm: 93, red: 6300, cda: .66, grip: .93, drive: 'f', h: .54, front: .61, final: 4.5 },
  coupe: { name: 'Coupé', sprint: 6.6, top: 257, mass: 1420, kw: 170, at: 6500, nm: 280, red: 7000, cda: .60, grip: 1.04, drive: 'r', h: .49, front: .52 },
  sport: { name: 'Supercar', sprint: 3.6, top: 344, mass: 1440, kw: 420, at: 8000, nm: 560, red: 8500, cda: .66, lift: -.55, grip: 1.22, drive: 'r', h: .43, front: .42, gears: [3.13, 2.19, 1.63, 1.29, 1.03, .84, .69], final: 4.2 },
  mid: { name: 'Mid-engined supercar', sprint: 3.2, top: 343, mass: 1440, kw: 530, at: 8000, nm: 770, red: 8500, cda: .84, lift: -.7, grip: 1.32, drive: 'r', h: .42, front: .41, gears: [3.08, 2.19, 1.63, 1.29, 1.03, .84, .69], final: 4.2, inside: 1 },
  wedge: { name: 'V12 supercar', sprint: 3.2, top: 347, mass: 1690, kw: 574, at: 8500, nm: 720, red: 8700, cda: .82, lift: -.8, grip: 1.30, drive: 'a', h: .43, front: .43, gears: [3.1, 2.2, 1.65, 1.3, 1.05, .85, .70], final: 4.1, cyl: 12, inside: 1 },
  hyper: { name: 'Hypercar', sprint: 2.6, top: 410, mass: 1995, kw: 1103, at: 6700, nm: 1600, red: 7100, cda: .89, lift: -.7, grip: 1.34, drive: 'a', h: .45, front: .44, gears: [3.0, 2.0, 1.45, 1.12, .90, .74, .62], final: 3.0, cyl: 16, inside: 1 },
  track: { name: 'Track hypercar', sprint: 3.0, top: 356, mass: 1390, kw: 780, at: 9000, nm: 900, red: 10500, cda: .96, lift: -2.6, grip: 1.45, drive: 'r', h: .39, front: .42, gears: [2.9, 2.1, 1.6, 1.28, 1.05, .88, .76], final: 4.4, inside: 1 },
  volt: { name: 'Electric hypercar', sprint: 2.3, top: 412, mass: 2150, kw: 1400, at: 8000, nm: 2300, red: 19000, cda: .60, lift: -.6, grip: 1.42, drive: 'a', h: .38, front: .48, gears: [1], final: 6.2, electric: 1, inside: 1 },
  wagon: { name: 'Estate', sprint: 8.6, top: 217, mass: 1560, kw: 118, at: 5000, nm: 320, red: 5600, cda: .66, grip: .99, drive: 'f', h: .56, front: .58 },
  suv: { name: 'SUV', sprint: 6.6, top: 238, mass: 2150, kw: 210, at: 5500, nm: 480, red: 6000, cda: .90, grip: .96, drive: 'a', h: .68, front: .53 },
  offroad: { name: 'Off-roader', sprint: 9.0, top: 193, mass: 1920, kw: 147, at: 3600, nm: 400, red: 5200, cda: 1.18, grip: .86, drive: 'a', h: .74, front: .52, soft: 1 },
  minivan: { name: 'People carrier', sprint: 10.7, top: 193, mass: 1780, kw: 110, at: 4000, nm: 330, red: 5200, cda: .82, grip: .94, drive: 'f', h: .64, front: .57 },
  pickup: { name: 'Pickup', sprint: 7.7, top: 230, mass: 2250, kw: 220, at: 5600, nm: 500, red: 6000, cda: 1.05, grip: .91, drive: 'r', h: .70, front: .57, soft: 1 },
  estate: { name: 'Classic estate', sprint: 10.9, top: 186, mass: 1650, kw: 104, at: 4000, nm: 340, red: 4600, cda: .92, grip: .84, drive: 'r', h: .56, front: .55, old: 1, gears: [2.74, 1.57, 1, .67], final: 3.08, inside: 1 },
  taxi: { name: 'Yellow cab', sprint: 8.9, top: 220, mass: 1870, kw: 167, at: 4750, nm: 373, red: 5400, cda: .78, grip: .90, drive: 'r', h: .56, front: .56, gears: [2.84, 1.55, 1, .7], final: 3.27 },
  bus: { name: 'Town bus', sprint: 0, top: 98, mass: 11800, kw: 184, at: 2200, nm: 950, red: 2500, cda: 5.2, grip: .70, drive: 'r', h: 1.05, front: .36, gears: [6.4, 3.6, 2.1, 1.35, 1], final: 5.13 },
  truck: { name: 'Classic pickup', sprint: 12.7, top: 176, mass: 1520, kw: 88, at: 4600, nm: 220, red: 5200, cda: .95, grip: .85, drive: 'r', h: .62, front: .56, old: 1, gears: [3.6, 2.1, 1.4, 1, .8], final: 3.7, inside: 1 },
  van: { name: 'Classic van', sprint: 11.2, top: 164, mass: 1980, kw: 123, at: 4000, nm: 370, red: 4600, cda: 1.40, grip: .83, drive: 'r', h: .80, front: .52, old: 1, gears: [2.74, 1.57, 1, .67], final: 3.42, inside: 1 },
};
const GEARS = [3.8, 2.2, 1.52, 1.16, .93, .76], FINAL = 3.9;
/* grip compared with dry asphalt, and how hard it is to roll on */
export const SURFACE = { road: [1, .012], wet: [.72, .014], snow: [.28, .04], ice: [.12, .015], grass: [.52, .06], gravel: [.6, .035], sand: [.45, .12] };
/* the curve of a tyre: rises, tops out at 1, and gives a little when it slides */
const C_ = 1.42, B_ = Math.tan(Math.PI / 2 / C_), curve = r => Math.sin(C_ * Math.atan(B_ * r)), SLOPE = C_ * B_;

/* wheels: { FL: [x right to left?, y, z] ... } as in the car files: +x is the driver's left, +z forward. ground(e, n) gives [height, grip, roll] */
export function createDrive(id, body) {
  const S = CARS[id], m = S.mass, gears = S.gears ?? GEARS, final = S.final ?? FINAL, Rw = body.radius, base = Math.abs(body.wheels.FL[2] - body.wheels.RL[2]), a = base * (1 - S.front), b = base - a, mid = (body.wheels.FL[2] + body.wheels.RL[2]) / 2, track = Math.abs(body.wheels.FL[0] - body.wheels.FR[0]);
  const [W, H, L] = body.size, Iz = m * (base * base + W * W) / 12 * 1.55, Iy = m * (L * L * .85 + H * H) / 12, Ix = m * (W * W + H * H) / 12 * .95, wheelI = .5 * (14 + m * .006) * Rw * Rw * 1.3;
  /* whoever makes much downforce has springs that carry it: at most 6 cm lower at top speed */ const air = Math.sqrt(Math.max(0, -(S.lift ?? 0)) * .95 * AIR * ((S.top ?? 0) / 3.6) ** 2 / m / .06) / 2 / Math.PI, hz = Math.max(air, S.soft ? 1.35 : /^(sport|mid|wedge|hyper|track|volt)$/.test(id) ? 2.0 : S.old ? 1.15 : 1.45), zeta = S.old ? .24 : .34, TY = S.old ? .15 : .125, TX = .11, LEN = .32;      // ride frequency, damping, slip at the best grip
  const wheels = ['FL', 'FR', 'RL', 'RR'].map(k => { const F = k[0] === 'F', left = k[1] === 'L', share = (F ? b : a) / base * m / 2, ks = share * (2 * Math.PI * hz * (F ? 1 : 1.12)) ** 2; return { k, F, left, fx: F ? a : -b, fy: (left ? 1 : -1) * track / 2, share, ks, cs: 2 * zeta * Math.sqrt(ks * share), roll: ks * (F ? .55 : .3), w: 0, sx: 0, sy: 0, fz: share * G, x: 0, z0: 0, comp: share * G / ks, travel: S.soft ? .2 : .14, spin: 0, turn: 0, kappa: 0, alpha: 0, force: [0, 0], drive: S.drive === 'a' || S.drive === (F ? 'f' : 'r') }; });
  const st = { id, spec: S, e: 0, n: 0, z: 0, yaw: 0, u: 0, v: 0, ve: 0, vn: 0, vz: 0, r: 0, pitch: 0, roll: 0, wp: 0, wr: 0, steer: 0, rpm: 850, gear: 1, throttle: 0, brake: 0, hand: false, wheels, base, track, a, b, slide: 0, air: false, ax: 0, ay: 0, speed: 0, load: 0, shift: 0, last: 0 };
  const D = { ...st }; const torqueAt = rpm => { const peak = S.kw * 1000 / (S.at * Math.PI / 30), top = S.nm, r = rpm / S.at; if (rpm > S.red) return 0; /* a motor pulls fully from standstill, then holds its power */ if (S.electric) return Math.min(S.nm, S.kw * 1000 / Math.max(rpm * Math.PI / 30, 1)); const lowEnd = S.nm * (.62 + .38 * clamp((rpm - 800) / (S.at * .42 - 800), 0, 1)); return r < .42 ? lowEnd : top + (peak - top) * clamp((r - .42) / .58, 0, 1) ** 1.6 - (r > 1 ? (r - 1) * peak * 1.4 : 0); };
  /* rest height of the centre of mass over the ground */
  const rest = S.h; D.reset = (yaw = 0) => { Object.assign(D, { e: 0, n: 0, yaw, ve: 0, vn: 0, vz: 0, r: 0, pitch: 0, roll: 0, wp: 0, wr: 0, steer: 0, gear: 1, rpm: 850, fresh: true }); wheels.forEach(w => { w.w = w.sx = w.sy = 0; }); };
  function sub(dt, inp, at) {
    const c = Math.cos(D.yaw), s = Math.sin(D.yaw); D.u = D.ve * s + D.vn * c; D.v = -(D.ve * c - D.vn * s); // v: to the driver's left
    const u = D.u, V2 = D.ve * D.ve + D.vn * D.vn, V = Math.sqrt(V2);
    /* engine and gearbox */
    const driven = wheels.filter(w => w.drive), wd = driven.reduce((q, w) => q + w.w, 0) / driven.length, back = D.gear < 0, ratio = (back ? -3.4 : gears[D.gear - 1]) * final, spin = Math.abs(wd * ratio) * 30 / Math.PI, launch = Math.min(S.at * .42, 1000 + 2200 * inp.throttle), slip = spin < launch; D.shift = Math.max(0, D.shift - dt);
    const aim = clamp(slip ? 850 + (launch - 850) * inp.throttle : spin, 800, S.red + 200); D.rpm += (aim - D.rpm) * Math.min(1, dt * 14); let Te = inp.throttle * torqueAt(Math.max(D.rpm, spin)) * (D.shift > 0 ? .15 : 1); const drag = (1 - inp.throttle) * (S.nm * .10 + S.nm * .10 * spin / S.at) * (slip ? spin / Math.max(launch, 1) : 1); if (spin > S.red) Te = 0;
    if (!back && D.shift <= 0) { const now = spin, up = S.at * (.36 + .66 * inp.throttle), down = S.at * (.19 + .34 * inp.throttle ** 2); if (D.gear < gears.length && now > Math.min(up, S.red * .985)) { D.gear++; D.shift = .18; D.last = 0; } else if (D.gear > 1 && now * gears[D.gear - 2] / gears[D.gear - 1] < Math.min(S.red * .9, up * .93) && now < down && D.last > .5) { D.gear--; D.shift = .12; D.last = 0; } } D.last += dt;
    const shaft = (Te * .9 - drag * Math.sign(wd * ratio || 0)) * ratio, each = shaft / driven.length;
    /* tyres */
    let Fe = 0, Fn = 0, Fz = 0, Lz = 0, Mz = 0, My = 0, Mx = 0, down = 0, off = 0, slide = 0; const need = m * G * 1.12 * Rw;
    const aero = .5 * AIR * V2, press = -(S.lift ?? .05) * 1.9 * aero;
    for (const w of wheels) { const lean = w.fy * D.roll + -w.fx * D.pitch, pe = D.e + s * w.fx - c * w.fy, pn = D.n + c * w.fx + s * w.fy, g = at(pe, pn, w); w.ground = g[0]; const len = D.z + lean - rest - g[0], sag = w.share * G / w.ks, comp = sag - len, prev = D.fresh ? comp : w.comp; let rate = (comp - prev) / dt; w.comp = comp; if (rate > 6) rate = 6; if (rate < -6) rate = -6; w.rate = rate; w.g = g; w.pe = pe; w.pn = pn; }
    for (let i = 0; i < 4; i++) { const w = wheels[i], pair = wheels[i ^ 1], g = w.g, sag = w.share * G / w.ks; let f = 0; if (w.comp > 0) { f = w.ks * w.comp + w.cs * w.rate + w.roll * (w.comp - Math.max(0, pair.comp)); if (w.comp > sag + w.travel) f += w.ks * 9 * (w.comp - sag - w.travel); } w.fz = Math.max(0, Math.min(f, w.share * G * 7)); /* the air presses on the body, and the springs hand that on to the tyres */ const up = w.fz - press * (w.F ? .42 : .58) / 2; w.down = w.fz > 0; if (!w.down) off++;
      const dl = w.F ? D.steer * (1 + (w.left ? 1 : -1) * -D.steer * track / base * .5) : 0; w.turn = dl;      // steering is positive to the right; the inner wheel turns a little more
      const vu = u + D.r * w.fy, vv = D.v - D.r * w.fx, cd = Math.cos(dl), sd = Math.sin(dl), vx = vu * cd - vv * sd, vy = vu * sd + vv * cd;      // along the wheel, and to its left
      const mu = S.grip * g[1] * (1 - .07 * (w.fz / (w.share * G) - 1)), D0 = Math.max(1, mu * w.fz); const wv = Math.abs(vx);
      w.sx += ((w.w * Rw - vx) - Math.max(wv, Math.abs(w.w * Rw) * .5) * w.sx / LEN) * dt; w.sy += (-vy - wv * w.sy / LEN) * dt; let kx = w.sx / LEN / TX, ky = w.sy / LEN / TY, rho = Math.hypot(kx, ky); if (rho > 6) { const q = 6 / rho; w.sx *= q; w.sy *= q; kx *= q; ky *= q; rho = 6; } w.kappa = kx * TX; w.alpha = ky * TY; w.rho = rho;
      const F = w.fz > 0 ? D0 * (rho > 1e-6 ? curve(rho) / rho : SLOPE) : 0, damp = w.fz > 0 ? Math.max(0, 1 - wv / 4) * w.share * 9 : 0; let fx = F * kx + damp * (w.w * Rw - vx), fy = F * ky - damp * vy; const most = D0, tot = Math.hypot(fx, fy); if (tot > most) { fx *= most / tot; fy *= most / tot; } if (w.fz <= 0) { fx = fy = 0; w.sx = w.sy = 0; } w.force = [fx, fy]; if (rho > 1.25 && w.down && V > 2) slide = Math.max(slide, Math.min(1, (rho - 1.25) / 2) * w.fz / (w.share * G));
      /* the wheel itself turns: engine, brake and road pull on it */
      let brake = inp.brake * need * (w.F ? .66 : .34) / 2; if (!S.old && inp.brake > 0 && w.kappa < -TX * 1.05 && V > 1.4) brake *= .12; if (inp.hand && !w.F) brake += need * .5; let eng = w.drive ? each : 0; if (!S.old && eng * Math.sign(ratio) > 0 && Math.abs(w.kappa) > TX * .95) eng *= .1; const roll = g[2] * w.fz * Rw;
      const I = wheelI + (w.drive ? .10 * ratio * ratio / driven.length * .5 : 0); w.w += (eng - fx * Rw) / I * dt; const stop = (brake + roll) / I * dt; w.w = Math.abs(w.w) <= stop ? 0 : w.w - Math.sign(w.w) * stop; w.spin += w.w * dt;
      const bx = fx * cd + fy * sd, by = -fx * sd + fy * cd; // forward, left, on the body
      let fe = bx * s - by * c, fn = bx * c + by * s; fe -= w.fz * (g[3] ?? 0); fn -= w.fz * (g[4] ?? 0); Fe += fe; Fn += fn; Fz += w.fz; Lz += up; Mz += -by * w.fx + bx * w.fy; Mx += up * w.fy; My += -up * w.fx; down += bx; w.side = by; }
    const sideF = wheels.reduce((q, w) => q + w.side, 0), arm = Math.max(.1, Math.min(rest * 1.4, D.z - wheels.reduce((q, w) => q + w.ground, 0) / 4)); if (off < 4) { My += -down * arm; Mx += sideF * arm; }
    /* stability control, as every modern car has it: when the tail swings out further than the driver steers, single wheels are braked until it follows again. The handbrake switches it off; old cars get half of it */
    D.saved = 0; if (!inp.hand && off < 2 && u > 6) { const mu = S.grip * (wheels[0].g[1] + wheels[1].g[1] + wheels[2].g[1] + wheels[3].g[1]) / 4, hold = mu * Math.max(Fz, m * G * .5), most = hold * track * .42 * (S.old ? .6 : 1), wish = clamp(u * inp.goal / base, -.9 * hold / m / u, .9 * hold / m / u), over = D.r - wish, slip = Math.atan2(D.v, u), much = Math.max(0, Math.abs(slip) - .05) * Math.sign(slip), swing = over * D.r > 0 ? over : 0, M = clamp(-(swing * 2.6 + much * 9) * Iz, -most, most); if (M) { const pull = Math.abs(M) / (track / 2) * .8 / V; Mz += M; Fe -= pull * D.ve; Fn -= pull * D.vn; D.saved = Math.abs(M) / most; } }
    if (V > .01) { const f = aero * S.cda / V; Fe -= f * D.ve; Fn -= f * D.vn; }
    /* body: pitch is positive nose down, roll is positive left side up */
    D.ve += Fe / m * dt; D.vn += Fn / m * dt; D.vz += (Lz / m - G) * dt; D.r += Mz / Iz * dt; D.wp += My / Iy * dt; D.wr += Mx / Ix * dt; D.e += D.ve * dt; D.n += D.vn * dt; D.z += D.vz * dt; D.yaw += D.r * dt; D.pitch += D.wp * dt; D.roll += D.wr * dt; D.pitch = clamp(D.pitch, -.9, .9); D.roll = clamp(D.roll, -.9, .9);
    D.ax += ((down / m) - D.ax) * Math.min(1, dt * 12); D.ay += ((-sideF / m) - D.ay) * Math.min(1, dt * 12); D.slide = slide; D.air = off === 4; D.speed = V; D.load = Fz / m / G; D.fresh = false;
  }
  /* input: { go: 0 to 1, stop: 0 to 1, turn: -1 to 1 (right is positive), hand } */
  D.step = (dt, input, at) => {
    const speed = Math.hypot(D.ve, D.vn), sgn = D.ve * Math.sin(D.yaw) + D.vn * Math.cos(D.yaw); let throttle = input.go, brake = input.stop; if (D.gear > 0 && input.stop > .05 && input.go < .05 && Math.abs(sgn) < .6) { D.gear = -1; } else if (D.gear < 0 && input.go > .05 && sgn > -.6) { D.gear = 1; } if (D.gear < 0) { throttle = input.stop * clamp(1 - (-sgn - 9) / 3, 0, 1); brake = input.go; } if (throttle < .05 && brake < .05 && speed < .7) brake = .7;      // an automatic is held at a stop
    const mu = S.grip * (D.surface ?? 1), limit = Math.min(.62, base * mu * G * .95 / Math.max(1, sgn * sgn) + TY * .62), goal = clamp(input.turn, -1, 1) * limit, catch_ = speed > 4 ? clamp(-Math.atan2(D.v, Math.abs(sgn)) * .55, -.3, .3) : 0; const want = clamp(goal + (S.old ? catch_ * .5 : catch_), -.66, .66);
    const n = Math.max(1, Math.ceil(dt * 960)), h = dt / n, inp = { throttle, brake, hand: !!input.hand, goal }; for (let i = 0; i < n; i++) { D.steer += clamp(want - D.steer, -2.6 * h, 2.6 * h); sub(h, inp, at); } /* the heading stays within one turn, or whoever follows it loses count after a few corners */ D.yaw = (D.yaw % TURN + TURN) % TURN; D.throttle = throttle; D.brake = brake; D.hand = inp.hand; return D;
  };
  /* a blow at a point (e, n from the centre) along a normal; pushes the car out and spends the energy. Returns the strength of the blow in m/s */
  D.hit = (ne, nn, re, rn, { bounce = .18, rub = .35, other = [0, 0], weight = Infinity } = {}) => {
    const vel = () => [D.ve - other[0] + D.r * rn, D.vn - other[1] - D.r * re], [ve, vn] = vel(), into = ve * ne + vn * nn; if (into >= 0) return 0; const im = 1 / m + 1 / weight, cr = re * nn - rn * ne, j = -(1 + bounce) * into / (im + cr * cr / Iz), te = -nn, tn = ne, slip = ve * te + vn * tn, ct = re * tn - rn * te, jt = clamp(-slip / (im + ct * ct / Iz), -rub * j, rub * j); const pe = ne * j + te * jt, pn = nn * j + tn * jt; D.ve += pe / m; D.vn += pn / m; D.r -= (re * pn - rn * pe) / Iz; D.blow = [pe, pn]; return -into;
  };
  D.reset(); D.z = rest; return D;
}
