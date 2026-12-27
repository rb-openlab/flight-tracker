// Live backend for the flight tracker: a Cloudflare Pages worker, free plan.
//   GET /status        ->  { live: true once a key is set }
//   GET /flight/<hex>  ->  { flight: [same fields as data.json, without the route] | null, landed: [lat, lon, seen] | null, next: seconds until the next update }
// It asks adsb.lol (ODbL 1.0) with a free key kept in the ADSB_KEY secret, and shares each answer between visitors.
// The daily allowance is spread out: updates come every 15 seconds while there is plenty left, and slow down as it runs low.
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

// Seconds to wait so the allowance lasts: 15 while more than half of an even day's share is left, longer as it runs down
export function pace(remaining, reset) {
  if (!Number.isFinite(remaining) || !Number.isFinite(reset)) return 30;
  if (remaining <= 5) return Math.min(900, Math.max(60, reset));
  return Math.round(Math.min(600, Math.max(15, reset / remaining / 4)));
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('origin'), base = { 'content-type': 'application/json', 'access-control-allow-origin': ALLOWED.includes(origin) ? origin : ALLOWED[0], vary: 'origin', 'cache-control': 'no-store' };
    const reply = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: base });
    const { pathname } = new URL(request.url), hex = pathname.match(/^\/flight\/([0-9a-f]{6})$/)?.[1];
    if (request.method === 'GET' && pathname === '/status') return reply({ live: !!env.ADSB_KEY });
    if (request.method !== 'GET' || !hex) return reply({ error: 'Use /status or /flight/<hex>' }, 404);
    if (!env.ADSB_KEY) return reply({ error: 'No key is set yet' }, 503);
    const key = new Request(new URL(`/shared/${hex}`, request.url)), kept = await caches.default.match(key);
    if (kept) return reply(await kept.text());
    let res; try { res = await fetch(`https://api.adsb.lol/v2/hex/${hex}`, { headers: { 'user-agent': 'flight-tracker', 'x-api-key': env.ADSB_KEY.trim() }, signal: AbortSignal.timeout(8000) }); }
    catch { return reply({ error: 'The position source did not answer', next: 60 }, 502); }
    const number = name => { const v = res.headers.get(name); return v === null ? NaN : Number(v); };
    if (!res.ok) return reply({ error: `The position source answered ${res.status}`, reason: (await res.text()).replaceAll(env.ADSB_KEY.trim(), '…').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300), next: res.status === 429 ? Math.min(900, Math.max(60, number('retry-after') || 300)) : 300 }, 502);
    const d = await res.json(), next = pace(number('x-ratelimit-remaining'), number('x-ratelimit-reset')), body = JSON.stringify({ ...shape(d.ac?.[0], Math.round(Date.now() / 1000)), next });
    ctx.waitUntil(caches.default.put(key, new Response(body, { headers: { 'cache-control': `max-age=${Math.max(10, next - 2)}` } })));
    return reply(body);
  }
};
