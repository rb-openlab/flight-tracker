// Live backend for the flight tracker: a Cloudflare Pages worker, free plan.
//   GET /status        ->  { live: true once a key is set }
//   GET /flight/<hex>  ->  { flight: [same fields as data.json, without the route] | null, landed: [lat, lon, seen] | null, next: seconds until the next update }
//   /save              ->  saved games, see below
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

// Saved games. A player is a private code of 16 letters and digits, sent in the x-save header. Only its fingerprint is stored, so the database does not know the codes.
//   GET /save          ->  { slots: { fly: { rev, at, note }, … } }
//   GET /save/<slot>   ->  { rev, at, note, data }, rev 0 when there is nothing
//   PUT /save/<slot>   <-  { base: the rev this continues from, note, data }  ->  { rev, at }, or 409 with the newer one's { rev, at, note }
//   DELETE /save       ->  everything of this player is gone
const SLOTS = ['me', 'fly', 'walk', 'life', 'universe'], MOST = 400000, NEW_A_DAY = 40;
async function saves(request, env, ctx, reply, slot) {
  const code = request.headers.get('x-save') ?? ''; if (!/^[0-9A-HJKMNP-TV-Z]{16}$/.test(code)) return reply({ error: 'That is not a save code' }, 401);
  if (!env.SAVES) return reply({ error: 'Saving is not set up' }, 503);
  const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('real-earth-games:' + code)))].map(b => b.toString(16).padStart(2, '0')).join(''), db = env.SAVES, row = () => db.prepare('SELECT rev, at, note, data FROM saves WHERE id = ? AND slot = ?').bind(id, slot).first();
  if (request.method === 'DELETE' && !slot) { await db.prepare('DELETE FROM saves WHERE id = ?').bind(id).run(); return reply({ gone: true }); }
  if (request.method === 'GET' && !slot) { const { results } = await db.prepare('SELECT slot, rev, at, note FROM saves WHERE id = ?').bind(id).all(); return reply({ slots: Object.fromEntries(results.map(({ slot, ...o }) => [slot, o])) }); }
  if (request.method === 'GET') return reply(await row() ?? { rev: 0 });
  if (request.method !== 'PUT' || !slot) return reply({ error: 'Use GET, PUT or DELETE' }, 405);
  const text = await request.text(); if (text.length > MOST) return reply({ error: 'That save is too large' }, 413); let b; try { b = JSON.parse(text); } catch { return reply({ error: 'That is not a save' }, 400); }
  if (typeof b?.data !== 'string' || !Number.isInteger(b.base) || b.base < 0) return reply({ error: 'That is not a save' }, 400); const note = String(b.note ?? '').slice(0, 120), at = Date.now();
  if (slot !== 'me' || !b.base) { const known = await db.prepare("SELECT 1 AS y FROM saves WHERE id = ? AND slot = 'me'").bind(id).first(); if (!known) { if (slot !== 'me') return reply({ error: 'Nobody has this code' }, 404); const who = new Request(new URL(`/new/${encodeURIComponent(request.headers.get('cf-connecting-ip') ?? '')}`, request.url)), n = +(await (await caches.default.match(who))?.text() ?? 0); if (n >= NEW_A_DAY) return reply({ error: 'Too many new players from here today' }, 429); ctx.waitUntil(caches.default.put(who, new Response(String(n + 1), { headers: { 'cache-control': 'max-age=86400' } }))); } }
  /* one statement decides, so that two devices can never both win */
  const done = b.base ? await db.prepare('UPDATE saves SET rev = rev + 1, at = ?, note = ?, data = ? WHERE id = ? AND slot = ? AND rev = ?').bind(at, note, b.data, id, slot, b.base).run() : await db.prepare('INSERT INTO saves (id, slot, rev, at, note, data) VALUES (?, ?, 1, ?, ?, ?) ON CONFLICT DO NOTHING').bind(id, slot, at, note, b.data).run();
  if (done.meta.changes) return reply({ rev: b.base + 1, at }); const now = await row(); return reply({ rev: now?.rev ?? 0, at: now?.at, note: now?.note }, 409);
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('origin'), base = { 'content-type': 'application/json', 'access-control-allow-origin': ALLOWED.includes(origin) ? origin : ALLOWED[0], vary: 'origin', 'cache-control': 'no-store' };
    const reply = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: base });
    const [, saving, , slot] = new URL(request.url).pathname.match(/^\/(save)(\/([a-z]+))?$/) ?? [];
    if (saving && (!slot || SLOTS.includes(slot))) { if (!ALLOWED.includes(origin)) return reply({ error: 'Not from here' }, 403); if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...base, 'access-control-allow-methods': 'GET, PUT, DELETE', 'access-control-allow-headers': 'x-save, content-type', 'access-control-max-age': '86400' } }); try { return await saves(request, env, ctx, reply, slot); } catch (e) { console.error(e); return reply({ error: 'The save did not work' }, 500); } }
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
