// Live backend for the flight tracker: a Cloudflare Pages worker, free plan.
//   GET /flight/<hex>  ->  { flight: [same fields as data.json, without the route], landed: [lat, lon, seen] | null }
// It asks adsb.fi for one aircraft and shares each answer between all visitors for 10 seconds.
// adsb.fi allows one public request a second and asks for personal, non-commercial use with a credit.
const ALLOWED = ['https://iirickyii.github.io', 'http://127.0.0.1:4824'];
const alarm = a => a.squawk === '7500' ? 'hijack' : a.squawk === '7600' ? 'radio' : a.squawk === '7700' || (a.emergency && a.emergency !== 'none') ? 'emergency' : '';

export function shape(a, now) {
  if (!a || typeof a.lat !== 'number') return { flight: null, landed: null };
  const seen = now - Math.round(a.seen_pos ?? 0), lat = +a.lat.toFixed(4), lon = +a.lon.toFixed(4);
  if (a.alt_baro === 'ground') return { flight: null, landed: [lat, lon, seen] };
  if (typeof a.alt_baro !== 'number' || typeof a.gs !== 'number') return { flight: null, landed: null };
  return { flight: [a.hex, a.flight?.trim() ?? '', a.t ?? '', lat, lon, Math.round(a.alt_baro), Math.round(a.gs), Math.round(a.track ?? a.true_heading ?? 0),
    typeof a.oat === 'number' ? Math.round(a.oat) : null, seen, a.r ?? '', Math.round(a.baro_rate ?? a.geom_rate ?? 0), alarm(a)], landed: null };
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('origin'), headers = { 'content-type': 'application/json', 'access-control-allow-origin': ALLOWED.includes(origin) ? origin : ALLOWED[0], vary: 'origin' };
    const hex = new URL(request.url).pathname.match(/^\/flight\/([0-9a-f]{6})$/)?.[1];
    if (request.method !== 'GET' || !hex) return new Response('{"error":"Use /flight/<hex>"}', { status: 404, headers });
    const key = new Request(`https://cache.local/${hex}`), kept = await caches.default.match(key);
    let body = kept && await kept.text();
    if (!body) {
      const res = await fetch(`https://opendata.adsb.fi/api/v2/hex/${hex}`, { headers: { 'user-agent': 'flight-tracker' }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) return new Response(`{"error":"The position source answered ${res.status}"}`, { status: 502, headers });
      const d = await res.json(); body = JSON.stringify(shape(d.ac?.[0] ?? d.aircraft?.[0], Math.round(Date.now() / 1000)));
      ctx.waitUntil(caches.default.put(key, new Response(body, { headers: { 'cache-control': 'max-age=10' } })));
    }
    return new Response(body, { headers: { ...headers, 'cache-control': 'no-store' } });
  }
};
