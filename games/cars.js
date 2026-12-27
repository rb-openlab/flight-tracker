/* Cars. Bodies come from two free sets of models (CC BY 4.0, see cars/CREDITS.md), packed small: one file for each car, wheels apart from the body.
   The paint can be any colour; lamps, glass, chrome and rubber keep their own. How a car moves is in drive.js. */
import * as THREE from 'three';
import { CARS } from './drive.js';
export { CARS };
const BASE = new URL('./cars/', import.meta.url).href;
export const MODELS = Object.keys(CARS), PAINTS = ['#e9eaec', '#a9adb3', '#5a5f66', '#15171a', '#7d1416', '#c2261f', '#d9742b', '#e3b62c', '#2f5a3a', '#1d3f7a', '#3f86c4', '#8fb5bd', '#6b4a32', '#cbb893'];
/* what drives past: mostly ordinary cars, in the colours people buy */
export const TRAFFIC = ['hatchback', 'sedan', 'compact', 'suv', 'wagon', 'hatchback', 'minivan', 'sedan', 'pickup', 'compact', 'suv', 'coupe', 'offroad'], USUAL = ['#e9eaec', '#e9eaec', '#a9adb3', '#a9adb3', '#5a5f66', '#15171a', '#15171a', '#1d3f7a', '#7d1416', '#3f86c4', '#cbb893', '#2f5a3a'];

const files = new Map(), once = (id, make) => { if (!files.has(id)) files.set(id, make().catch(e => { files.delete(id); throw e; })); return files.get(id); };
const load = (id, lite) => once(id + (lite ? '-lite' : ''), async () => {
  const r = await fetch(`${BASE}${id}.bin`); if (!r.ok) throw new Error(`Car ${id} answered ${r.status}`); const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), at = 4 + n, part = (i, T) => { const [o, l] = h.at[i]; return new T(buf.slice(at + o, at + o + l)); };
  const seen = new Map(), tex = (i, colour) => { if (i == null) return null; if (!seen.has(i)) seen.set(i, createImageBitmap(new Blob([part(i, Uint8Array)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(lite && { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'high' }) }).then(b => { const t = new THREE.Texture(b); t.flipY = false; if (colour) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = lite ? 2 : 8; t.needsUpdate = true; return t; })); return seen.get(i); };
  const maps = await Promise.all(h.mats.map(async m => ({ map: await tex(m.map, true), mr: await tex(m.mr), nm: await tex(m.nm) })));
  const geo = h.parts.map(p => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(part(p.pos, Float32Array), 3)); g.setAttribute('normal', new THREE.BufferAttribute(part(p.nor, Int8Array), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(part(p.uv, Float32Array), 2)); g.setIndex(new THREE.BufferAttribute(part(p.idx, p.big ? Uint32Array : Uint16Array), 1)); return g; });
  return { h, maps, geo };
});

const SQUARE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), under = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexShader: 'varying vec2 q; void main() { q = position.xz * 2.; vec4 v = modelViewMatrix * vec4(position, 1.); v.xyz *= 1. - min(.5, .14 / length(v.xyz)); gl_Position = projectionMatrix * v; }', fragmentShader: 'varying vec2 q; void main() { vec2 d = max(abs(q) - vec2(.52, .78), 0.) / vec2(.48, .22); gl_FragColor = vec4(0., 0., 0., .78 * pow(max(0., 1. - length(d)), 1.7)); }' });
/* the place for a plate: rays from outside find the flattest spot in the middle of the nose or the tail */
const spots = new Map(); function plateAt(id, h, geo, z) {
  const key = id + z; if (spots.has(key)) return spots.get(key); const solid = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), list = h.parts.map((p, i) => p.role === 'body' ? new THREE.Mesh(geo[i], solid) : null).filter(Boolean), ray = new THREE.Raycaster(), end = z > 0 ? h.size[3] : h.size[4], reach = (x, y) => { ray.set(new THREE.Vector3(x, y, end + z), new THREE.Vector3(0, 0, -z)); const q = ray.intersectObjects(list, false)[0]; return q ? q.point.z * z : -1e9; };
  let best = null; for (let y = z > 0 ? .30 : .42; y < (z > 0 ? .62 : 1.12); y += .03) { const row = d => [-.25, -.12, 0, .12, .25].map(x => reach(x, y + d)), a = row(-.05), b = row(.05), all = [...a, ...row(-.025), ...row(0), ...row(.025), ...b], top = Math.max(...all), low = Math.min(...all); if (Math.abs(end) - top > .55) continue; const tilt = Math.atan2(a[2] - b[2], .1), cost = top - low + Math.abs(tilt) * .06 + Math.abs(y - (z > 0 ? .44 : .72)) * .10; if (!best || cost < best.cost) best = { cost, y, z: z * (top + .012), tilt: Math.max(-.5, Math.min(.5, tilt)) }; }
  if (best?.cost > .16) best = null; spots.set(key, best); return best;
}
/* where the roof is highest over the seats */
const roofs = new Map(); function cabAt(id, h, geo) { if (roofs.has(id)) return roofs.get(id); let best = -9, z = 0; h.parts.forEach((p, i) => { if (p.role !== 'body') return; const a = geo[i].attributes.position; for (let k = 0; k < a.count; k += 3) if (Math.abs(a.getX(k)) < .3 && a.getY(k) > best - .004) { if (a.getY(k) > best + .02) { z = a.getZ(k); } best = Math.max(best, a.getY(k)); } }); roofs.set(id, z); return z; }
function plate(land, z, seed) {
  const c = document.createElement('canvas'), us = land === 'US'; c.width = 512; c.height = us ? 256 : 112; const g = c.getContext('2d'), L = 'ABCDEFGHJKLMNPRSTUVWXYZ'; let n = 7; for (const ch of seed) n = (n * 33 + ch.charCodeAt(0)) % 1000003; n = (n + Math.floor(Math.random() * 1e6)) % 1000003; const pick = s => { n = (n * 7919 + 13) % 1000003; return s[n % s.length]; }, l = () => pick(L), d = () => pick('0123456789');
  g.fillStyle = land === 'GB' && z < 0 ? '#f2c314' : '#eef0ef'; g.fillRect(0, 0, 512, c.height); g.fillStyle = '#14161a'; g.textAlign = 'center'; g.textBaseline = 'middle'; const EU = /^(AT|BE|BG|HR|CY|CZ|DK|EE|FI|FR|DE|GR|HU|IE|IT|LV|LT|LU|MT|NL|PL|PT|RO|SK|SI|ES|SE)$/.test(land); if (EU) { g.fillStyle = '#17399c'; g.fillRect(0, 0, 46, 112); g.fillStyle = '#fff'; g.font = '600 26px Arial'; g.fillText(land === 'DE' ? 'D' : land === 'FR' ? 'F' : land === 'IT' ? 'I' : land === 'ES' ? 'E' : land, 23, 88); g.fillStyle = '#14161a'; }
  g.font = `700 ${us ? 124 : 88}px "Arial Narrow", Arial, sans-serif`; g.fillText(land === 'GB' ? l() + l() + pick('0127') + d() + ' ' + l() + l() + l() : us ? l() + l() + l() + ' ' + d() + d() + d() + d() : l() + l() + ' ' + d() + d() + d() + ' ' + l() + l(), EU ? 280 : 256, c.height * (us ? .54 : .53), 440); g.strokeStyle = 'rgba(20,22,26,.55)'; g.lineWidth = 4; g.strokeRect(3, 3, 506, c.height - 6); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/* one car: root stands on the road between the axles with the nose along +Z; body leans on its springs, wheels turn and steer */
export async function createCar(id, colour = PAINTS[0], { lite = false, land = '', mirror = false, sign = null, cab = false } = {}) {
  const { h, maps, geo } = await load(id, lite), root = new THREE.Group(), blend = !/^#(e9eaec|c2261f|e3b62c|cbb893|15171a)$/.test(colour), body = new THREE.Group(), wheels = {}, own = [], paint = { value: new THREE.Color(colour) }, lamps = { value: new THREE.Vector4(0, 0, 0, 0) }, metal = { value: blend ? .5 : .04 }; const shell = mirror ? new THREE.Group() : body, clear = id === 'bus' || id === 'taxi', cabin = []; if (mirror) { shell.scale.x = -1; body.add(shell); } root.add(body);      // lamps: head, tail, brake, reverse
  const mats = h.mats.map((m, i) => {
    const t = maps[i], glass = m.o < 1 && !/light|optic/i.test(m.n), lamp = !!t.map && (/light|optic/i.test(m.n) || id === 'taxi' && m.n === 'glass'), K = m.paint && !lite ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial, mat = new K({ color: m.paint && !t.map ? 0xffffff : new THREE.Color(...m.c), map: glass ? null : t.map, metalnessMap: t.mr, roughnessMap: t.mr, normalMap: t.nm, metalness: t.mr ? 1 : m.m, roughness: t.mr ? 1 : m.r }); own.push(mat);
    if (m.paint && !lite) { mat.clearcoat = 1; mat.clearcoatRoughness = .035; }
    if (glass) { mat.color.set(h.steer ? 0x9fb0b0 : clear ? 0x141b1a : 0x0a0e0d); mat.transparent = true; mat.opacity = h.steer ? .24 : clear ? .42 : .80; mat.roughness = .03; mat.metalness = 0; mat.depthWrite = !h.steer && !clear; mat.side = h.steer ? THREE.DoubleSide : THREE.FrontSide;
      /* what glass reflects stays bright however clear the glass is; the windscreen is clearer than the side windows */
      mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float ahead;').replace('#include <begin_vertex>', '#include <begin_vertex>\nahead = normal.z;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float ahead;').replace('#include <opaque_fragment>', `{ float a = diffuseColor.a * mix(1., .62, smoothstep(.25, .5, ahead)); vec3 shine = reflectedLight.directSpecular + reflectedLight.indirectSpecular; float k = min(1., max(shine.r, max(shine.g, shine.b))), all = 1. - (1. - a) * (1. - k); outgoingLight = ((outgoingLight - shine) * a + shine) / max(all, .01); diffuseColor.a = all; }
        #include <opaque_fragment>`); }; mat.customProgramCacheKey = () => 'car-glass'; }
    if (id === 'bus' && /^material(_4)?$/.test(m.n)) { mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(.3, .5, .2)));'); }; mat.customProgramCacheKey = () => 'car-grey'; }
    if (m.n === 'light' && !t.map) { mat.emissive.set(0xfff0d8); mat.emissiveIntensity = .15; cabin.push(mat); }
    if (lamp) { mat.transparent = false; mat.roughness = .12; mat.metalness = 0; mat.side = THREE.DoubleSide; }
    if (m.paint || lamp) { mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, { paint, lamps, metal, was: { value: new THREE.Vector3(...(m.was ?? [1, 1, 1])) } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 spot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nspot = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 spot; uniform vec3 paint, was; uniform vec4 lamps; uniform float metal; float polish = 1., dirt = 0.; float grit(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec4 a = vec4(0., 1., 57., 58.) + dot(i, vec3(1., 57., 113.)), b = a + 113.; a = fract(sin(a) * 43758.5453); b = fract(sin(b) * 43758.5453); vec4 k = mix(a, b, f.z); vec2 q = mix(k.xz, k.yw, f.x); return mix(q.x, q.y, f.y); }');
      /* polished parts are paint: they take the new colour and keep the shade baked into the picture */
      if (m.paint) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', (t.map ? `#include <map_fragment>
        polish = ${t.mr ? '1. - smoothstep(.16, .30, texture2D(roughnessMap, vRoughnessMapUv).g)' : '1.'}; { vec3 w = was + .003; float lum = dot(diffuseColor.rgb, w) / dot(w, w); diffuseColor.rgb = mix(diffuseColor.rgb, paint * min(1.05, pow(max(lum, .002), .55)), polish); }` : '#include <map_fragment>\ndiffuseColor.rgb = paint;') + `
        dirt = smoothstep(.62, .16, spot.y) * (.35 + .65 * grit(spot * vec3(5., 9., 4.))) * .55; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17, .15, .125), dirt);`)
        /* paint: a coloured base, with metal flakes in most colours, under a coat of clear lacquer */
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, .44, polish), .85, dirt);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, metal, polish) * (1. - dirt);')
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        ${lite ? '' : 'material.clearcoat *= polish * (1. - dirt * 1.2);'}`);
      else s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 c = diffuse * texture2D(map, vMapUv, 2.5).rgb; float red = smoothstep(.03, .14, c.r - max(c.g, c.b)) * smoothstep(.62, .42, c.g / (c.r + .001)), clear = 1. - smoothstep(.10, .30, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))), ahead = step(0., spot.z), bright = .35 + dot(c, vec3(.5));
          totalEmissiveRadiance += vec3(1., .95, .84) * clear * ahead * bright * lamps.x * 3.2 + vec3(1., .03, .015) * red * (1. - ahead) * (lamps.y * .5 + lamps.z * 1.7) + vec3(1., .97, .92) * clear * (1. - ahead) * bright * lamps.w * 4.; }`);
    }; mat.customProgramCacheKey = () => `car-${m.paint ? 'paint' + (t.map ? 1 : 0) + (t.mr ? 1 : 0) : 'lamp'}`; }
    return mat;
  });
  for (const k in h.wheels) { const w = new THREE.Group(), turn = new THREE.Group(); w.position.fromArray(h.wheels[k]); w.add(turn); root.add(w); wheels[k] = { w, turn, y: h.wheels[k][1] }; } const steer = h.steer ? new THREE.Group() : null; if (steer) { steer.position.fromArray(h.steer); body.add(steer); }
  h.parts.forEach((p, i) => { const mesh = new THREE.Mesh(geo[i], mats[p.mat]), glass = mats[p.mat].transparent; mesh.castShadow = !glass || !h.steer; mesh.receiveShadow = !glass; if (glass) mesh.renderOrder = 3; (p.role === 'body' ? shell : p.role === 'steer' ? steer : wheels[p.role].turn).add(mesh); });
  root.userData.live = true; const [W, H, L] = h.size;
  /* the soft dark under the car, where no sky reaches the road */
  { const m = new THREE.Mesh(SQUARE, under); m.scale.set(W * 1.34, 1, L * 1.16); m.position.set(0, .025, (h.size[3] + h.size[4]) / 2); m.renderOrder = 1; root.add(m); }
  /* number plates, set where the body is flattest; the classic cars have their own */
  if (!h.steer && id !== 'taxi') for (const z of [1, -1]) { const q = plateAt(id, h, geo, z); if (!q) continue; const m = new THREE.Mesh(new THREE.PlaneGeometry(land === 'US' ? .305 : .52, land === 'US' ? .152 : .112), new THREE.MeshStandardMaterial({ map: plate(land, z, id + colour), roughness: .32 })); own.push(m.material, m.material.map, m.geometry); m.position.set(0, q.y, q.z); m.rotation.set(-z * q.tilt, z > 0 ? 0 : Math.PI, 0, 'YXZ'); body.add(m); }
  /* the lamps of the bus are plain shapes in the model, so its light is added here */
  const beams = []; if (id === 'bus') for (const [x, y, z, w, t, on] of [[.88, .9, h.size[3] - .02, .30, .13, 0], [.88, 1.21, h.size[4] + .05, .13, .26, 1]]) { const m = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), g = new THREE.PlaneGeometry(w, t); own.push(m, g); beams.push([m, on]); for (const s of [1, -1]) { const q = new THREE.Mesh(g, m); q.position.set(x * s, y, z); q.rotation.y = on ? Math.PI : 0; body.add(q); } }
  /* a bus says where it goes */
  if (sign) { const k = document.createElement('canvas'); k.width = 512; k.height = 120; const g = k.getContext('2d'); g.fillStyle = '#0b0b0a'; g.fillRect(0, 0, 512, 120); g.fillStyle = '#ffb52e'; g.textBaseline = 'middle'; g.font = '700 84px Arial'; g.fillText(sign[0], 18, 64); g.font = '600 56px Arial'; g.fillText(sign[1], 160, 64, 336); const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshBasicMaterial({ map: t }), q = new THREE.Mesh(new THREE.PlaneGeometry(1.02, .24), m); own.push(t, m, q.geometry); q.position.set(0, 2.76, h.size[3] - .02); body.add(q); }
  /* the lit box on the roof of a taxi */
  let roofLamp = null; if (cab) { const k = document.createElement('canvas'); k.width = 256; k.height = 72; const g = k.getContext('2d'); g.fillStyle = '#f7e9b8'; g.fillRect(0, 0, 256, 72); g.fillStyle = '#15130c'; g.font = '800 54px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TAXI', 128, 39); const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; const face = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .12, roughness: .3 }), edge = new THREE.MeshStandardMaterial({ color: 0xf0dfa6, roughness: .35 }), b = new THREE.BoxGeometry(.36, .115, .13); own.push(t, face, edge, b); roofLamp = face; const m = new THREE.Mesh(b, [edge, edge, edge, edge, face, face]); m.position.set(0, H + .045, cabAt(id, h, geo, H, m.position)); m.castShadow = true; body.add(m); }
  const tall = CARS[id].h; let spin = 0;
  return { id, root, body, wheels, steer, at: h.steer, size: h.size.slice(0, 3), front: h.size[3], back: h.size[4], radius: h.radius, places: h.wheels, inside: !!h.steer,
    paint(c) { paint.value.set(c); metal.value = /^#(e9eaec|c2261f|e3b62c|cbb893|15171a)$/.test(c) ? .04 : .5; },
    /* a car on rails, for traffic */
    roll(metres, turn = 0) { spin = (spin + metres / h.radius) % (Math.PI * 2); for (const k in wheels) { wheels[k].turn.rotation.x = spin; if (k[0] === 'F') wheels[k].w.rotation.y = -turn; } },
    lean(pitch, roll, lift = 0) { body.rotation.set(pitch, 0, roll); body.position.set(Math.sin(roll) * tall, lift + (1 - Math.cos(roll)) * tall, -Math.sin(pitch) * tall); },
    /* the state of a car from drive.js */
    pose(D) { for (const w of D.wheels) { const q = wheels[w.k]; q.turn.rotation.x = w.spin % (Math.PI * 2); q.w.rotation.y = w.F ? -w.turn : 0; } if (steer) steer.rotation.z = D.steer * 7; },
    lights(head, brake = 0, reverse = 0) { lamps.value.set(head, head > 0 ? 1 : 0, brake, reverse); for (const [m, tail] of beams) { m.opacity = tail ? Math.min(1, (head > 0 ? .45 : 0) + brake * .6) : head > 0 ? .95 : 0; if (tail) m.color.setRGB(1, .06, .03); else m.color.setRGB(1, .95, .84); } for (const m of cabin) m.emissiveIntensity = head > 0 ? 2.6 : .15; if (roofLamp) roofLamp.emissiveIntensity = head > 0 ? 1.1 : .12; },
    dispose() { own.forEach(m => m?.dispose()); } };
}
