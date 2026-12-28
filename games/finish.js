/* The last stage of every picture: shade where things meet, glow around lights, rays from a low sun, an eye that gets used to the light, film colour, dither.
   The scene's shaders already write colours made for the screen, so everything here works on those. */
import * as THREE from 'three';
const VERT = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragmentShader, uniforms, more) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...more });
const val = (value = null) => ({ value });

export function createFinish(renderer) {
  const gl = renderer.getContext(), float = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')), type = float ? THREE.HalfFloatType : THREE.UnsignedByteType;
  /* three.js copies the smoothed picture out after every pass. Only the copy after the last pass is ever looked at, and each one costs milliseconds, so the others are left out */
  let more = false; const copy = gl.blitFramebuffer?.bind(gl); if (copy) gl.blitFramebuffer = (...a) => { if (!more) copy(...a); }; const partly = draw => { more = true; try { draw(); } finally { more = false; } };
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), room = new THREE.Scene(); quad.frustumCulled = false; room.add(quad);
  const run = (mat, to) => { quad.material = mat; renderer.setRenderTarget(to); renderer.render(room, cam); };
  const target = (w, h, kind = type) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: kind, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  let W = 0, H = 0, main = null, half = null, soft = null, steps = [], frosts = [], eye = null, eyeWas = null, first = true, last = 0;

  const DEPTH = `uniform sampler2D depth; uniform vec2 px, lens; uniform float near, far; float away(vec2 p) { float d = texture2D(depth, p).r; return near * far / (far - d * (far - near)); } vec3 at(vec2 p) { float z = away(p); return vec3((p * 2. - 1.) * lens * z, -z); }`;
  /* shade where surfaces meet, after McGuire's scalable ambient obscurance. It never takes more than two thirds of the light: on things a pixel or two wide, like grass, it guesses badly */
  const shadeMat = pass(`varying vec2 u; ${DEPTH} uniform float reach, limit;
    void main() { vec3 c = at(u); float z = -c.z; if (z > limit) { gl_FragColor = vec4(1., z / 64., 0., 1.); return; }
      vec3 r = at(u + vec2(px.x, 0.)) - c, l = c - at(u - vec2(px.x, 0.)), t = at(u + vec2(0., px.y)) - c, b = c - at(u - vec2(0., px.y)); vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, size = min(.22, reach / (z * lens.y * 2.)), sum = 0.;
      for (int i = 0; i < 11; i++) { float a = (float(i) + .5) / 11., g = a * 6.2832 * 3. + spin; vec3 v = at(u + vec2(cos(g) * lens.y / lens.x, sin(g)) * a * size) - c; float vv = dot(v, v), vn = dot(v, n), f = max(reach * reach - vv, 0.); sum += f * f * f * max((vn - .012 - z * .0016) / (.02 + vv), 0.); }
      float k = reach * reach; gl_FragColor = vec4(mix(pow(max(.42, 1. - sum * 5. * .62 / (k * k * k * 11.) * reach), 1.35), 1., smoothstep(limit * .6, limit, z)), z / 64., 0., 1.); }`,
    { depth: val(), px: val(new THREE.Vector2()), lens: val(new THREE.Vector2()), near: val(.1), far: val(50), reach: val(.9), limit: val(44) });
  const softMat = pass(`varying vec2 u; uniform sampler2D map; uniform vec2 dir; void main() { vec2 c = texture2D(map, u).rg; float s = c.r * .2, w = .2; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 q = texture2D(map, u + dir * float(i)).rg; float k = exp(-float(i * i) / 7.) * .2 * max(0., 1. - abs(q.g - c.g) * 64. / (.05 + c.g * 64. * .03)); s += q.r * k; w += k; } gl_FragColor = vec4(s / w, c.g, 0., 1.); }`, { map: val(), dir: val(new THREE.Vector2()) });
  /* glow: smaller and smaller copies, then added back together */
  const downMat = pass(`varying vec2 u; uniform sampler2D map; uniform vec2 px; uniform float knee; vec3 g(float x, float y) { return min(texture2D(map, u + vec2(x, y) * px).rgb, vec3(6.)); }
    void main() { vec3 a = g(-1., -1.) + g(1., -1.) + g(-1., 1.) + g(1., 1.), b = g(-2., 0.) + g(2., 0.) + g(0., -2.) + g(0., 2.), c = a * .125 * 1.2 + b * .0625 + g(0., 0.) * .15; if (knee > 0.) { float m = max(c.r, max(c.g, c.b)); c *= smoothstep(knee, knee + .35, m); } gl_FragColor = vec4(c, 1.); }`, { map: val(), px: val(new THREE.Vector2()), knee: val(0) });
  const upMat = pass(`varying vec2 u; uniform sampler2D map; uniform vec2 px; uniform float power; vec3 g(float x, float y) { return texture2D(map, u + vec2(x, y) * px).rgb; }
    void main() { gl_FragColor = vec4((g(0., 0.) * 4. + (g(1., 0.) + g(-1., 0.) + g(0., 1.) + g(0., -1.)) * 2. + g(1., 1.) + g(-1., 1.) + g(1., -1.) + g(-1., -1.)) / 16. * power, 1.); }`, { map: val(), px: val(new THREE.Vector2()), power: val(1) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
  /* how bright the picture is; follows slowly, as an eye does */
  const eyeMat = pass(`uniform sampler2D map, was; uniform float rate; void main() { float s = 0., w = 0.; for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) { vec2 p = (vec2(x, y) + .5) / 8.; float k = 1.3 - length(p - .5); s += log(.02 + dot(texture2D(map, p).rgb, vec3(.2126, .7152, .0722))) * k; w += k; } gl_FragColor = vec4(mix(texture2D(was, vec2(.5)).r, exp(s / w), rate), 0., 0., 1.); }`, { map: val(), was: val(), rate: val(1) });
  const LAST = `varying vec2 u; uniform sampler2D map, shade, glow, eye, frost; uniform vec4 pane; uniform vec3 screen; uniform vec2 px, sunAt; uniform float shadeOn, glowOn, rays, day, time, wide;
    void main() {
      #ifdef PANE
      vec2 at_ = u * screen.xy, q0 = abs(at_ - pane.xy) - pane.zw + screen.z; float edge = length(max(q0, 0.)) + min(max(q0.x, q0.y), 0.) - screen.z; if (edge > 0.) discard; vec2 f1 = 1. / vec2(textureSize(frost, 0)); vec3 c = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture2D(frost, u + vec2(x, y) * f1).rgb * float((2 - abs(x)) * (2 - abs(y))) / 16.; c = max(mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, 1.5), 0.); float bright = 1.;
      #else
      vec3 c = texture2D(map, u).rgb, n = texture2D(map, u + vec2(0., px.y)).rgb, s = texture2D(map, u - vec2(0., px.y)).rgb, e = texture2D(map, u + vec2(px.x, 0.)).rgb, w = texture2D(map, u - vec2(px.x, 0.)).rgb;
      vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w))); c = clamp(c + (c * 4. - n - s - e - w) * .11, lo, hi);
      float bright = dot(c, vec3(.2126, .7152, .0722)); if (shadeOn > .5) { float a = texture2D(shade, u).r; c *= mix(vec3(1.), mix(vec3(a * .92, a * .95, a), vec3(1.), a), 1. - .55 * smoothstep(.55, 1., bright)); }
      #endif
      vec3 g = texture2D(glow, u).rgb; c += g * glowOn;
      if (rays > .001) { vec2 d = (sunAt - u) / 20.; vec3 r = vec3(0.); float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), k = 1.; for (int i = 0; i < 20; i++) { r += texture2D(glow, u + d * (float(i) + j)).rgb * k; k *= .93; } c += r / 20. * rays * vec3(1., .86, .66); }
      float seen = texture2D(eye, vec2(.5)).r, open_ = clamp(pow(mix(.16, .42, day) / max(seen, .02), .5), .90, mix(1.10, 1.32, day)); c *= open_; c = mix(c, .72 + .28 * (1. - exp(-(c - .72) / .28)), step(.72, c));
      c = mix(c, pow(max(c, 0.), vec3(.80)), .55 * day); float y = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(y) * mix(vec3(1.06, 1., .92), vec3(1.), day), c, mix(mix(.62, 1.04, smoothstep(.05, .40, y)), 1.07, day)); vec3 q = clamp(c, 0., 1.); c = mix(c, q * q * (3. - 2. * q), .16); c += mix(vec3(-.004, .001, .010), vec3(.010, .004, -.006), smoothstep(.15, .75, y)) * (1. - y);
      vec2 v = (u - .5) * vec2(min(wide, 1.5), 1.); c *= 1. - .20 * smoothstep(.30, 1.05, dot(v, v) * 1.6); c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 170.; gl_FragColor = vec4(c, 1.); }`, lastU = { frost: val(), pane: val(new THREE.Vector4()), screen: val(new THREE.Vector3()), map: val(), shade: val(), glow: val(), eye: val(), px: val(new THREE.Vector2()), sunAt: val(new THREE.Vector2()), shadeOn: val(1), glowOn: val(.1), rays: val(0), day: val(1), time: val(0), wide: val(1.6) };
  const lastMat = pass(LAST, lastU), paneMat = pass(LAST, lastU, { defines: { PANE: 1 } });   /* the glass panels: the same picture, blurred and only where a panel is */

  function free() { main?.depthTexture?.dispose(); for (const t of [main, half, soft, ...steps, ...frosts]) t?.dispose(); steps = []; frosts = []; }
  function size(w, h, samples) {
    if (w === W && h === H && main?.samples === samples) return; free(); W = w; H = h;
    main = new THREE.WebGLRenderTarget(w, h, { type, samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, colorSpace: THREE.SRGBColorSpace }); main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    main.isXRRenderTarget = true;   /* three.js then writes screen colours into it, tone mapping included, as it does on the canvas */
    half = target(w >> 1, h >> 1, THREE.HalfFloatType); soft = target(w >> 1, h >> 1, THREE.HalfFloatType); if (!float) { half.texture.type = soft.texture.type = THREE.UnsignedByteType; }
    for (let k = 1; k <= 6; k++) steps.push(target(w >> k, h >> k)); for (let k = 2; k <= 5; k++) frosts.push(target(w >> k, h >> k)); if (!eye) first = true; eye ??= target(1, 1); eyeWas ??= target(1, 1);
  }
  /* o: near, far (of the pass that filled the depth), lens (half widths at one metre), sun (screen place, or null), low (how low and clear the sun is), day, shade (contact shade wanted), now, dt */
  function show(o) {
    const auto = renderer.shadowMap.needsUpdate, clear = renderer.autoClear; renderer.shadowMap.needsUpdate = false; renderer.autoClear = false;
    if (o.shade) { const u = shadeMat.uniforms; u.depth.value = main.depthTexture; u.px.value.set(2 / W, 2 / H); u.lens.value.copy(o.lens); u.near.value = o.near; u.far.value = o.far; u.limit.value = Math.min(44, o.far * .95); run(shadeMat, half); softMat.uniforms.map.value = half.texture; softMat.uniforms.dir.value.set(2 / W, 0); run(softMat, soft); softMat.uniforms.map.value = soft.texture; softMat.uniforms.dir.value.set(0, 2 / H); run(softMat, half); }
    let from = main; steps.forEach((t, k) => { downMat.uniforms.map.value = from.texture; downMat.uniforms.px.value.set(1 / from.width, 1 / from.height); downMat.uniforms.knee.value = k === 1 ? .62 + .36 * o.day : 0; run(downMat, t); from = t; if (!k) { const e = eyeMat.uniforms; e.map.value = t.texture; e.was.value = eyeWas.texture; e.rate.value = first ? 1 : 1 - Math.exp(-(o.now - last) / 900); run(eyeMat, eye); [eye, eyeWas] = [eyeWas, eye]; first = false; last = o.now; } });
    for (let k = steps.length - 1; k > 1; k--) { upMat.uniforms.map.value = steps[k].texture; upMat.uniforms.px.value.set(1 / steps[k].width, 1 / steps[k].height); upMat.uniforms.power.value = .85; run(upMat, steps[k - 1]); }
    const u = lastMat.uniforms; u.map.value = main.texture; u.shade.value = half.texture; u.glow.value = steps[1].texture; u.eye.value = eyeWas.texture; u.px.value.set(1 / W, 1 / H); u.shadeOn.value = o.shade ? 1 : 0; u.glowOn.value = .10 + .16 * (1 - o.day); u.rays.value = o.sun ? o.low : 0; if (o.sun) u.sunAt.value.copy(o.sun); u.day.value = o.day; u.time.value = o.now % 1000; u.wide.value = W / H; run(lastMat, null);
    if (o.panes?.length) { let f = steps[0]; for (const t of frosts) { downMat.uniforms.map.value = f.texture; downMat.uniforms.px.value.set(1 / f.width, 1 / f.height); downMat.uniforms.knee.value = 0; run(downMat, t); f = t; } u.frost.value = f.texture; renderer.setRenderTarget(null); renderer.setScissorTest(true); const [cw, ch] = o.screen; for (const p of o.panes) { renderer.setScissor(p.x, ch - p.y - p.h, p.w, p.h); u.pane.value.set(p.x + p.w / 2, ch - p.y - p.h / 2, p.w / 2, p.h / 2); u.screen.value.set(cw, ch, Math.min(p.r, p.w / 2, p.h / 2)); run(paneMat, null); } renderer.setScissorTest(false); }
    renderer.shadowMap.needsUpdate = auto; renderer.autoClear = clear;
  }
  return { size, show, partly, get target() { return main; }, view(t) { return { half, soft, steps, eye: eyeWas }[t]; } };
}
