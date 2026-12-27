/* The real street, photographed. Panoramax holds street photographs taken by volunteers and towns, with the place and direction of each. A round photograph is shown from the inside, turned the way the player faces. */
import * as THREE from 'three';
const rad = Math.PI / 180, API = 'https://api.panoramax.xyz/api/search', gap = (a, b) => ((a - b + 540) % 360) - 180;

export function createStreet({ where, onMove, onClose, toast }) {
  const $ = id => document.getElementById(id), box = $('street'), canvas = $('streetView'), flat = $('streetFlat'); let gl = null, shot = null, yaw = 0, pitch = 0, zoom = 78, open = false, turn = 0;
  const away = (a, b) => Math.hypot((b.lat - a.lat) * 111195, (b.lon - a.lon) * 111195 * Math.cos(a.lat * rad)), toward = (a, b) => (Math.atan2((b.lon - a.lon) * Math.cos(a.lat * rad), b.lat - a.lat) / rad + 360) % 360;
  async function near(at, reach) {
    const h = reach / 111195, w = h / Math.cos(at.lat * rad), r = await fetch(`${API}?bbox=${[at.lon - w, at.lat - h, at.lon + w, at.lat + h].map(v => v.toFixed(6))}&limit=120`, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('Panoramax ' + r.status);
    return (await r.json()).features.filter(f => f.assets?.sd).map(f => ({ id: f.id, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], round: +f.properties['pers:interior_orientation']?.field_of_view === 360, face: +f.properties['view:azimuth'] || 0, when: f.properties.datetime, by: f.properties['geovisio:producer'] ?? 'a contributor', licence: f.properties.license ?? 'CC BY-SA 4.0', small: f.assets.sd.href, large: f.assets.hd?.href, set: f.collection })).map(f => ({ ...f, d: away(at, f) }));
  }
  function start() {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false }), scene = new THREE.Scene(), camera = new THREE.Camera(), u = { map: { value: null }, look: { value: new THREE.Vector4() }, face: { value: 0 } }; renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, depthTest: false, vertexShader: 'varying vec2 q; void main() { q = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 q; uniform sampler2D map; uniform vec4 look; uniform float face; void main() { vec3 d = normalize(vec3(q.x * look.z * look.w, q.y * look.z, 1.)); float c = cos(look.y), s = sin(look.y); d = vec3(d.x, d.y * c + d.z * s, d.z * c - d.y * s); float a = atan(d.x, d.z) + look.x - face; vec2 p = vec2(fract(.5 + a / 6.2831853), .5 + asin(clamp(d.y, -1., 1.)) / 3.1415927); gl_FragColor = vec4(textureLod(map, p, 0.).rgb, 1.); }` })));
    gl = { renderer, u, draw() { if (!open) return; const w = canvas.clientWidth, h = canvas.clientHeight; if (canvas.dataset.s !== w + 'x' + h) { renderer.setSize(w, h, false); canvas.dataset.s = w + 'x' + h; } u.look.value.set(yaw * rad, pitch * rad, Math.tan(zoom * rad / 2), w / h); if (u.map.value) renderer.render(scene, camera); requestAnimationFrame(gl.draw); } };
  }
  const picture = async url => { const r = await fetch(url, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error('Photograph ' + r.status); const most = gl.renderer.capabilities.maxTextureSize, b = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY' }), t = new THREE.Texture(b.width > most ? await createImageBitmap(b, { resizeWidth: most, resizeHeight: most / 2 }) : b); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
  async function show(f) {
    const mine = ++turn; $('streetWait').hidden = false; const put = t => { if (mine !== turn) { t.dispose(); return; } gl.u.map.value?.dispose(); gl.u.map.value = t; gl.u.face.value = f.face * rad; };
    try { if (f.round) { put(await picture(f.small)); if (mine !== turn) return; flat.hidden = true; canvas.hidden = false; } else { flat.src = f.small; await flat.decode(); if (mine !== turn) return; flat.hidden = false; canvas.hidden = true; yaw = f.face; } } catch (e) { console.warn(e.message); if (mine === turn) { $('streetWait').hidden = true; toast('That photograph did not load'); } return; }
    shot = f; $('streetWait').hidden = true; onMove(f); $('streetInfo').textContent = `Photographed ${new Date(f.when).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })} by ${f.by}, Panoramax, ${f.licence}`; if (f.round && f.large) picture(f.large).then(put).catch(() => {});
  }
  async function enter() {
    const at = where(); toast('Looking for a photograph of this street'); let list = []; try { for (const reach of [40, 160]) { list = await near(at, reach); if (list.some(f => f.round) || (reach > 40 && list.length)) break; } } catch (e) { console.warn(e.message); toast('The photograph service did not answer. Try again in a moment'); return; }
    if (!list.length) { toast('Nobody has shared a photograph of this street yet'); return; } list.sort((a, b) => a.d + (a.round ? 0 : 120) - b.d - (b.round ? 0 : 120)); if (!gl) start(); yaw = at.face; pitch = 0; open = true; box.hidden = false; requestAnimationFrame(gl.draw); $('streetClose').focus(); show(list[0]);
  }
  async function step(way) {
    if (!shot || !$('streetWait').hidden) return; const to = (yaw + way + 360) % 360, from = shot; $('streetWait').hidden = false; let list = []; try { list = await near(from, 45); } catch { /* the message below covers it */ }
    const next = list.filter(f => f.id !== from.id && f.d > 3 && Math.abs(gap(toward(from, f), to)) < 55 && (f.round || !from.round)).sort((a, b) => a.d + (a.set === from.set ? 0 : 14) - b.d - (b.set === from.set ? 0 : 14))[0]; if (next) show(next); else { $('streetWait').hidden = true; toast('No photograph further that way'); }
  }
  function close() { if (!open) return; open = false; turn++; box.hidden = true; onClose(shot, yaw); }
  let drag = null; canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener('pointermove', e => { if (!drag) return; const k = zoom / canvas.clientHeight; yaw = (yaw - (e.clientX - drag[0]) * k + 360) % 360; pitch = Math.max(-85, Math.min(85, pitch + (e.clientY - drag[1]) * k)); drag = [e.clientX, e.clientY]; }); canvas.addEventListener('pointerup', () => { drag = null; }); canvas.addEventListener('pointercancel', () => { drag = null; }); canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(30, Math.min(100, zoom + e.deltaY * .04)); }, { passive: false });
  $('streetClose').onclick = close; $('streetOn').onclick = () => step(0); $('streetBack').onclick = () => step(180);
  return { enter, close, step, get open() { return open; }, get shot() { return shot; }, turn: d => { yaw = (yaw + d + 360) % 360; } };
}
