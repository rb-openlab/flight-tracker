/* Where the light of the street lamps falls. A map seen from above, 192 m wide with the player in the middle: how much light reaches every metre, and from which side it comes.
   Houses stop the light, so a wall is lit on the side of the lamp and the back yard stays dark. Everything that is drawn reads this one map: streets, walls, trees, people, cars. */
import * as THREE from 'three';
import { R, tileX, tileY, metres } from './geo.js';
import { onGlobe, frameAt } from './earth.js';
const N = 192, HIGH = 6.2, REACH = 34, POWER = 66;
export const GLOW = /* glsl */`
  uniform sampler2D lampMap; uniform mat4 lampMat; uniform mat3 lampTurn; uniform float lampLit;
  /* light of the lamps on a surface. view: from the eye, nv: its normal, both along the axes of the eye. a: how far the map can be trusted here */
  vec4 lampAt(vec3 view, vec3 nv) { if (lampLit <= 0.) return vec4(0.); vec3 q = (lampMat * vec4(view, 1.)).xyz; vec2 e = min(q.xy, 1. - q.xy); float edge = smoothstep(0., .09, min(e.x, e.y)); if (edge <= 0.) return vec4(0.); vec4 t = texture2D(lampMap, q.xy); float above = q.z - t.a, all = length(t.xyz); return vec4(vec3(1., .80, .55) * (max(dot(lampTurn * t.xyz, nv), 0.) * .86 + all * .20) * smoothstep(11., 4., above) * lampLit * edge, edge); }`;
/* models with an ordinary three.js material get the same light */
export function lightModels(S) {
  THREE.ShaderChunk.lights_fragment_end += `\n#ifdef LAMPMAP\n { vec4 l_ = lampAt(-vViewPosition, normalize(normal)); /* the eye gets used to the brightest spot, so a face right under a lamp does not burn out */ l_.rgb /= 1. + .75 * l_.r; reflectedLight.directDiffuse += l_.rgb * material.diffuseColor * .9; }\n#endif\n`;
  const own = new WeakMap(), wraps = new WeakMap(), plain = () => {}, wrap = f => { let w = wraps.get(f); if (!w) { w = function (s, r) { f.call(this, s, r); if (this.isMeshStandardMaterial) { Object.assign(s.uniforms, { lampMap: S.lampMap, lampMat: S.lampMat, lampTurn: S.lampTurn, lampLit: S.lampLit }); s.fragmentShader = '#define LAMPMAP\n' + s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLOW); } }; w.toString = () => f.toString(); wraps.set(f, w); } return w; };
  Object.defineProperty(THREE.Material.prototype, 'onBeforeCompile', { configurable: true, get() { return wrap(own.get(this) ?? plain); }, set(f) { own.set(this, f); } });
}
export function createGlow(S, cities) {
  const make = () => { const t = new THREE.DataTexture(new Uint16Array(N * N * 4), N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }; let front = make(), back = make(), at = null, next = null, job = null, stamp = '', pen = null; const from = new THREE.Matrix4(), half = THREE.DataUtils.toHalfFloat;
  S.lampMap.value = front;
  function* work(lat, lon) {
    const X = tileX(lon, 14) * 4096, Y = tileY(lat, 14) * 4096, unit = metres(lat) / 4096, x0 = X - N / 2 / unit, y0 = Y - N / 2 / unit, lamps = [], sum = new Float32Array(N * N * 3), ground = new Float32Array(N * N), near = new Float32Array(N * N).fill(1e9);
    pen ??= new OffscreenCanvas(N, N).getContext('2d', { willReadFrequently: true }); pen.clearRect(0, 0, N, N); pen.fillStyle = '#fff'; pen.beginPath();
    for (const { data: d } of cities.values()) { if (!d) continue; const ox = d.x * 4096 - x0, oy = d.y * 4096 - y0, far = N / unit; if (-ox > 4200 || -oy > 4200 || ox > far || oy > far) continue;
      for (const s of d.solid) { if (s.base > 0 && s.top - s.base < .6 || s.box[2] + ox < 0 || s.box[0] + ox > far || s.box[3] + oy < 0 || s.box[1] + oy > far) continue; for (let i = 0; i < s.ring.length; i += 2) { const px = (s.ring[i] + ox) * unit, py = (s.ring[i + 1] + oy) * unit; if (i) pen.lineTo(px, py); else pen.moveTo(px, py); } pen.closePath(); }
      const L = d.lamps, pad = REACH / unit; for (let i = 0; i < L.length; i += 5) { const px = L[i] + ox, py = L[i + 1] + oy; if (px > -pad && py > -pad && px < far + pad && py < far + pad) lamps.push([px * unit + L[i + 2] * 1.4, py * unit + L[i + 3] * 1.4, L[i + 4], POWER, HIGH]); }
      const D = d.porches ?? []; for (let i = 0; i < D.length; i += 3) { const px = D[i] + ox, py = D[i + 1] + oy; if (px > -pad && py > -pad && px < far + pad && py < far + pad) lamps.push([px * unit, py * unit, D[i + 2], 14, 3]); } yield; }
    pen.fill(); const shut = pen.getImageData(0, 0, N, N).data; yield;
    for (const [lx, ly, h, power, high] of lamps) { const i0 = Math.max(0, Math.floor(lx - REACH)), i1 = Math.min(N - 1, Math.ceil(lx + REACH)), j0 = Math.max(0, Math.floor(ly - REACH)), j1 = Math.min(N - 1, Math.ceil(ly + REACH));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = lx - i - .5, dy = ly - j - .5, d2 = dx * dx + dy * dy; if (d2 > REACH * REACH) continue; const d = Math.sqrt(d2), k = j * N + i; if (d < near[k]) { near[k] = d; ground[k] = h; } let clear = true; for (let q = 1.6; q < d - .8 && clear; q += .9) { const a = Math.floor(i + .5 + dx * q / d), b = Math.floor(j + .5 + dy * q / d); if (a >= 0 && b >= 0 && a < N && b < N && shut[(b * N + a) * 4 + 3] > 140) clear = false; } if (!clear) continue;
        /* a street lamp throws its light along the street more than straight down */ const l2 = d2 + high * high, e = power / l2 / Math.sqrt(l2) * (1 - (d / REACH) ** 4) * Math.min(2.4, .62 + d / 8); sum[k * 3] += dx * e; sum[k * 3 + 1] -= dy * e; sum[k * 3 + 2] += high * e; } yield; }
    /* the picture has north at the top, a texture has its first row at the bottom */
    const out = back.image.data, mid = lamps.length ? lamps.reduce((s, l) => s + l[2], 0) / lamps.length : 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, o = ((N - 1 - j) * N + i) * 4; const l = Math.hypot(sum[k * 3], sum[k * 3 + 1], sum[k * 3 + 2]), soft = l > 0 ? 1.4 * (1 - Math.exp(-l / 1.4)) / l : 0; for (let c = 0; c < 3; c++) out[o + c] = half(sum[k * 3 + c] * soft);      /* many lamps in one place do not blind anybody */
       out[o + 3] = half((near[k] < 1e8 ? ground[k] : mid) - mid); }
    next = { lat, lon, h: mid }; [front, back] = [back, front]; front.needsUpdate = true; S.lampMap.value = front; at = next;
  }
  return {
    update(lat, lon, origin, on) {
      S.lampLit.value = at ? on : 0; if (on <= 0) return; let have = 0; for (const c of cities.values()) have += c.data ? c.data.lamps.length : 0; const mark = `${cities.size}/${have}/${cities.decked ?? 0}`, /* bridges lift their lamps */ off = at ? Math.hypot((lat - at.lat) * 111195, (lon - at.lon) * 111195 * Math.cos(lat * Math.PI / 180)) : 1e9;
      if (!job && (off > 22 || mark !== stamp)) { job = work(lat, lon); stamp = mark; } if (job) { const t = performance.now(); while (performance.now() - t < 1.6) if (job.next().done) { job = null; break; } }
      if (at) { const up = onGlobe(at.lat, at.lon), [e, n] = frameAt(up), c = up.clone().multiplyScalar(R + at.h).sub(origin), k = 1 / N; from.set(e.x * k, e.y * k, e.z * k, .5 - e.dot(c) * k, n.x * k, n.y * k, n.z * k, .5 - n.dot(c) * k, up.x, up.y, up.z, -up.dot(c), 0, 0, 0, 1); this.axes = [e, n, up]; }
    },
    look(cam) { if (!this.axes) return; S.lampMat.value.multiplyMatrices(from, cam.matrixWorld); const m = this.m ??= new THREE.Matrix3(); m.setFromMatrix4(cam.matrixWorld).transpose(); const [e, n, u] = this.axes; S.lampTurn.value.set(e.x, n.x, u.x, e.y, n.y, u.y, e.z, n.z, u.z).premultiply(m); },
  };
}
