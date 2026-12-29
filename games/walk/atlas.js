/* The big map: shows where you are and puts your person on the exact spot you choose. The map library is only fetched when the map is first opened. */
import { addressAt, direct } from '../places.js';

const LIB = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl', STREETS = 'https://tiles.openfreemap.org/styles/liberty';
const PHOTO = { type: 'raster', tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'], tileSize: 256, maxzoom: 14, attribution: '<a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless</a> by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0' };
let library = null;
const load = () => library ??= new Promise((ok, no) => {
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = LIB + '.css'; css.integrity = 'sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK'; css.crossOrigin = 'anonymous'; document.head.append(css);
  const js = document.createElement('script'); js.src = LIB + '.js'; js.integrity = 'sha384-nXMl9YiLoSG5KBPTFgvxVuIqQQcqIvo0bFrvoEaGJC6r7IibIzF1S36Zbf/sKBtL'; js.crossOrigin = 'anonymous'; js.onload = () => ok(window.maplibregl); js.onerror = () => { library = null; js.remove(); css.remove(); no(new Error('The map did not load')); }; document.head.append(js);
});

/* where() gives { lat, lon, face }, target() a place or null, go(place, exact) moves the person, list(text, el, pick, full) fills a result list */
export function createAtlas({ where, target, go, list, onClose, toast }) {
  const $ = id => document.getElementById(id), box = $('atlas'); let map = null, me = null, goal = null, pin = null, spot = null, asked = 0, photo = false, open = false;
  const dot = (cls, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; return e; };

  /* chosen: the place under the pin. exact: true for a point on the map, false for a search result, where you arrive on the pavement in front */
  function choose(place, exact) {
    spot = { ...place, exact }; const at = [place.lon, place.lat]; if (!pin) pin = new window.maplibregl.Marker({ element: dot('pin', '<svg viewBox="0 0 24 32"><path d="M12 31C8 24 1 19 1 12a11 11 0 0 1 22 0c0 7-7 12-11 19z"/><circle cx="12" cy="12" r="4"/></svg>'), anchor: 'bottom' }).setLngLat(at).addTo(map); else pin.setLngLat(at);
    $('spot').hidden = false; $('spotA').textContent = place.name; $('spotB').textContent = [place.note, place.area].filter(Boolean).join('. ');
  }
  async function drop(lat, lon) {
    const mine = ++asked, digits = `${lat.toFixed(5)}, ${lon.toFixed(5)}`; choose({ name: 'This spot', area: digits, lat, lon, cc: '' }, true);
    try { const a = await addressAt(lat, lon); if (mine === asked && a) choose({ name: a.name, area: [a.area, digits].filter(Boolean).join('. '), lat, lon, cc: a.cc }, true); } catch (e) { console.warn(e.message); }
  }
  const forget = () => { asked++; spot = null; pin?.remove(); pin = null; $('spot').hidden = true; };
  function mark() {
    if (!map) return; const w = where(); me ??= new window.maplibregl.Marker({ element: dot('me', '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="19"/><path d="M20 8l8 21-8-5-8 5z"/></svg>'), rotationAlignment: 'map' }).setLngLat([w.lon, w.lat]).addTo(map); me.setLngLat([w.lon, w.lat]).setRotation(w.face); me.getElement().setAttribute('aria-label', 'You are here');
    const t = target(); goal?.remove(); goal = t ? new window.maplibregl.Marker({ element: dot('goal') }).setLngLat([t.lon, t.lat]).addTo(map) : null;
  }
  const home = (fly = true) => { const w = where(), to = { center: [w.lon, w.lat], zoom: Math.max(16.5, map.getZoom()) }; fly ? map.flyTo({ ...to, duration: 900 }) : map.jumpTo(to); };
  function pictures() { if (!map.getSource('photo')) { map.addSource('photo', PHOTO); const first = map.getStyle().layers.find(l => /^tunnel_|^road_/.test(l.id))?.id; map.addLayer({ id: 'photo', type: 'raster', source: 'photo', layout: { visibility: 'none' } }, first); } map.setLayoutProperty('photo', 'visibility', photo ? 'visible' : 'none'); $('atlasPhoto').setAttribute('aria-pressed', photo); }
  const pick = o => { $('atlasFind').blur(); box.classList.remove('seeking'); choose(o, !!o.exact); map.flyTo({ center: [o.lon, o.lat], zoom: /^(country)$/.test(o.type) ? 5 : /^(state|region)$/.test(o.type) ? 7 : /^(city|town)$/.test(o.type) ? 13 : 17, duration: 1400 }); };

  async function show(seek = false) {
    if (open) return; open = true; box.hidden = false; forget(); $('atlasFind').value = ''; box.classList.remove('seeking'); $('atlasWait').hidden = !!map; $('atlasClose').focus({ preventScroll: true });
    try {
      const lib = await load(); if (!map) {
        const w = where(); map = new lib.Map({ container: 'atlasMap', style: STREETS, center: [w.lon, w.lat], zoom: 16.5, maxZoom: 20, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false }); map.touchZoomRotate.disableRotation(); map.touchPitch.disable();
        map.on('click', e => { const { lat, lng } = e.lngLat.wrap(); if (Math.abs(lat) < 84) { box.classList.remove('seeking'); drop(lat, lng); } }); map.on('styleimagemissing', e => { if (!map.hasImage(e.id)) map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) }); }); map.on('error', e => console.warn('Map', e.error?.message)); map.once('style.load', () => { map.setProjection({ type: 'globe' }); pictures(); $('atlasWait').hidden = true; });
      } else { map.resize(); home(false); }
      mark(); if (seek) $('atlasFind').focus();
    } catch (e) { console.warn(e.message); close(); toast('The map did not load. Check your connection and try again.'); }
  }
  function close() { if (!open) return; open = false; box.hidden = true; box.classList.remove('seeking'); onClose(); }
  const seek = full => { const t = $('atlasFind').value; box.classList.toggle('seeking', !!t.trim()); if (t.trim()) list(t, $('atlasList'), pick, full); };
  $('atlasFind').oninput = () => seek(false); $('atlasFind').onfocus = () => { if ($('atlasFind').value.trim()) box.classList.add('seeking'); }; $('atlasFind').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const d = direct(e.target.value); d ? pick(d) : seek(true); } };
  $('atlasClose').onclick = close; $('atlasHome').onclick = () => { if (map) home(); }; $('atlasPhoto').onclick = () => { if (!map?.isStyleLoaded()) return; photo = !photo; pictures(); }; $('spotNo').onclick = forget;
  $('spotGo').onclick = () => { if (!spot) return; const s = spot; close(); go(s, s.exact); };
  return { show, close, mark, drop, get open() { return open; }, get map() { return map; }, get spot() { return spot; } };
}
