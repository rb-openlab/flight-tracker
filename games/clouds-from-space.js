/* Real clouds over the globe, and the soft glare around bright things.
   Clouds: a photograph by day and a cloud measurement by night, both from satellites one to two days ago. The photograph shows nothing where the Sun hardly rises, so the measurement takes over there. */
import * as THREE from 'three';
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const VERT = 'varying vec2 u; void main() { u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
function stage(renderer) {
  const room = new THREE.Scene(), cam = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; room.add(quad);
  return { run(m, to) { quad.material = m; renderer.setRenderTarget(to); renderer.render(room, cam); }, pass: (frag, uniforms, more) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...more }) };
}
const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best';
/* One picture of the whole Earth, put together from square pieces. At step z a piece is 288 / 2^z degrees wide. A piece that stays away twice is left empty; too many empty ones and there is no picture */
async function whole(layer, grid, day, z, type) {
  const wide = 288 / 2 ** z, nx = Math.ceil(360 / wide), ny = Math.ceil(180 / wide), px = 512 / wide, pen = new OffscreenCanvas(Math.round(360 * px), Math.round(180 * px)).getContext('2d'), jobs = []; let lost = 0;
  const piece = async (x, y) => { for (let go = 0; go < 3; go++) { try { const r = await fetch(`${GIBS}/${layer}/default/${day}/${grid}/${z}/${y}/${x}.${type}`, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`${r.status}`); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }); pen.drawImage(b, x * 512, y * 512); b.close(); return; } catch { await new Promise(ok => setTimeout(ok, 900 * (go + 1))); } } lost++; };
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) jobs.push([x, y]); const hand = async () => { while (jobs.length) await piece(...jobs.pop()); }; await Promise.all(Array.from({ length: 8 }, hand)); if (lost > nx * ny * .2) throw new Error(`clouds: ${lost} of ${nx * ny} pieces of ${layer} are missing`); return pen.canvas;
}

export function createClouds(renderer, sun) {
  const none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); none.needsUpdate = true;
  const map = { value: none }, on = { value: 0 }; let asked = false, born = 0;
  async function fetchAll() {
    const day = new Date(Date.now() - 30 * 3600000).toISOString().slice(0, 10), fine = innerWidth * devicePixelRatio > 1100 && renderer.capabilities.maxTextureSize >= 8192;
    const texture = c => { const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; return t; };
    const [photo, share, warmth] = (await Promise.all([whole('VIIRS_NOAA20_CorrectedReflectance_TrueColor', '250m', day, fine ? 3 : 2, 'jpg'), whole('MODIS_Aqua_Cloud_Fraction_Night', '2km', day, 1, 'png'), whole('VIIRS_NOAA20_Brightness_Temp_BandI5_Night', '250m', day, 1, 'png')])).map(texture), w = photo.image.width;
    const out = new THREE.WebGLRenderTarget(w, w / 2, { format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, anisotropy: 4 }), { run, pass } = stage(renderer);
    const bake = pass(/* glsl */`varying vec2 u; uniform sampler2D photo, share, warmth; uniform float tilt;
      float cloudy(vec2 p) { vec4 t = texture2D(share, p); return t.a < .5 ? .35 : clamp(t.r + t.g * .7 - t.b, 0., 1.); }
      float cold(vec2 p) { vec4 t = texture2D(warmth, p); return t.a < .5 ? .5 : 1. - dot(t.rgb, vec3(.3333)); }
      void main() {
        vec3 c = texture2D(photo, u).rgb; float lo = min(c.r, min(c.g, c.b)), hi = max(c.r, max(c.g, c.b)), lat = (u.y - .5) * 3.1415927;
        float day = smoothstep(.34, .86, lo - .9 * max(0., hi - lo - .05));                  /* clouds are bright and have no colour; deserts and glare on the sea are not both */
        day *= 1. - .7 * smoothstep(1.13, 1.24, -lat);                                       /* Antarctica is as white as any cloud */
        float seen = smoothstep(.20, .33, 1.5708 - abs(lat - tilt)) * smoothstep(.004, .016, hi);  /* how high the Sun stood at noon */
        float f = 0., k = 0.; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 p = u + vec2(float(x), float(y)) * vec2(1. / 640., 1. / 320.); float g = 1. / (1. + float(x * x + y * y) * .5); f += cloudy(p) * g; k += cold(p) * g; } float all = 0.; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) all += 1. / (1. + float(x * x + y * y) * .5);
        f /= all; k /= all; float night = smoothstep(.3, .95, f) * clamp(.50 + (cold(u) - k) * 5., .12, .95);
        gl_FragColor = vec4(mix(night, day, seen), 0., 0., 1.);
      }`, { photo: { value: photo }, share: { value: share }, warmth: { value: warmth }, tilt: { value: Math.asin(sun.value.y) } });
    const was = renderer.getRenderTarget(); run(bake, out); renderer.setRenderTarget(was); for (const t of [photo, share, warmth]) { t.image.width = 1; t.dispose(); } bake.dispose(); map.value = out.texture; born = performance.now();
  }
  /* only seen from far away: closer in, one dot of the picture would be as big as a town */
  return { map, on, tick(now, high, ready) { if (ready && !asked && high > 900) { asked = true; fetchAll().catch(e => { console.warn(e.message); setTimeout(() => { asked = false; }, 120000); }); } on.value = born ? smooth(0, 1400, performance.now() - born) * smooth(1400, 4200, high) * .94 : 0; } };
}

/* a little of the light of bright things spills over their edges, as in an eye or a lens. The finished picture is copied, made small and soft, and laid on top */
export function createGlare(renderer) {
  const { run, pass } = stage(renderer), v = x => ({ value: x }), px = v(new THREE.Vector2()), map = v(null), first = v(0), k = v(0);
  const down = pass('varying vec2 u; uniform sampler2D map; uniform vec2 px; uniform float first; vec3 g(float x, float y) { vec3 c = texture2D(map, u + vec2(x, y) * px).rgb; return first > .5 ? c * smoothstep(.62, 1., max(c.r, max(c.g, c.b))) : c; } void main() { gl_FragColor = vec4((g(-1., -1.) + g(1., -1.) + g(-1., 1.) + g(1., 1.)) * .15 + (g(-2., 0.) + g(2., 0.) + g(0., -2.) + g(0., 2.)) * .0625 + g(0., 0.) * .15, 1.); }', { map, px, first });
  const up = pass('varying vec2 u; uniform sampler2D map; uniform vec2 px; uniform float k; vec3 g(float x, float y) { return texture2D(map, u + vec2(x, y) * px).rgb; } void main() { gl_FragColor = vec4(k * (g(0., 0.) * 4. + (g(1., 0.) + g(-1., 0.) + g(0., 1.) + g(0., -1.)) * 2. + g(1., 1.) + g(-1., 1.) + g(1., -1.) + g(-1., -1.)) / 16., 1.); }', { map, px, k }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, blendEquation: THREE.AddEquation });
  let copy = null, small = [], size = new THREE.Vector2(), last = 0, slow = 0, off = false;
  const use = t => { map.value = t; px.value.set(1 / t.image.width, 1 / t.image.height); };
  return { get off() { return off; }, lay(now) {
    if (off) return; const step = now - last; last = now; if (step > 24 && step < 200) slow += 1; else slow = Math.max(0, slow - .5); if (slow > 150) { off = true; copy?.dispose(); small.forEach(t => t.dispose()); return; }      /* gives way by itself on a device that cannot keep up */
    renderer.getDrawingBufferSize(size); const w = size.x, h = size.y; if (!w || !h) return;
    if (copy?.image.width !== w || copy.image.height !== h) { copy?.dispose(); small.forEach(t => t.dispose()); copy = new THREE.FramebufferTexture(w, h); copy.minFilter = copy.magFilter = THREE.LinearFilter; small = [2, 3, 4, 5, 6].map(n => new THREE.WebGLRenderTarget(Math.max(1, w >> n), Math.max(1, h >> n), { depthBuffer: false, generateMipmaps: false })); }
    const clear = renderer.autoClear; renderer.autoClear = false; renderer.copyFramebufferToTexture(copy); let t = copy; small.forEach((s, i) => { use(t); first.value = i ? 0 : 1; run(down, s); t = s.texture; });
    k.value = .8; for (let i = small.length - 1; i > 0; i--) { use(small[i].texture); run(up, small[i - 1]); } use(small[0].texture); k.value = .22; run(up, null); renderer.autoClear = clear;
  } };
}
