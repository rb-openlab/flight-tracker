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

// Accounts and what they save: games, and the flights of the tracker. Everybody has a name and a password, and only they can open what is theirs. The browser turns the password into a key; only the key's fingerprint is stored.
// A device that is signed in sends its token in the x-save header.
//   POST /save/new     <-  { name, key }   ->  { token, name }, or 409 when the name is taken
//   POST /save/in      <-  { name, key }   ->  { token, name }, or 401, or 429 after too many tries
//   POST /save/out     ->  this device is signed out
//   POST /save/key     <-  { key, next }   ->  { token }: a new password, and every other device is signed out
//   GET /save          ->  { slots: { fly: { rev, at, note }, … } }
//   GET /save/<slot>   ->  { rev, at, note, data }, rev 0 when there is nothing
//   PUT /save/<slot>   <-  { base: the rev this continues from, note, data }  ->  { rev, at }, or 409 with the newer one's { rev, at, note }
//   DELETE /save       <-  { key }         ->  everything of this player is gone
const SLOTS = ['fly', 'walk', 'life', 'universe', 'tracker'], DOORS = ['new', 'in', 'out', 'key'], MOST = 400000, NEW_A_DAY = 20, YEAR = 365 * 86400000, KEY = /^[0-9a-f]{64}$/;
const hex = b => [...new Uint8Array(b)].map(b => b.toString(16).padStart(2, '0')).join(''), mark = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('real-earth-games:' + s))), fresh = n => hex(crypto.getRandomValues(new Uint8Array(n)));
async function saves(request, env, ctx, reply, slot) {
  const db = env.SAVES, now = Date.now(), wrong = () => reply({ error: 'Wrong name or password' }, 401); if (!db) return reply({ error: 'Saving is not set up' }, 503);
  const text = request.method === 'GET' ? '' : await request.text(); if (text.length > MOST) return reply({ error: 'That save is too large' }, 413); let b = {}; if (text) try { b = JSON.parse(text) ?? {}; } catch { return reply({ error: 'That is not a save' }, 400); }
  /* counts first and looks afterwards, so that many tries at once do not slip through */
  const many = async (who, most, span) => (await db.prepare('INSERT INTO tries (who, n, since) VALUES (?1, 1, ?2) ON CONFLICT (who) DO UPDATE SET n = CASE WHEN since < ?3 THEN 1 ELSE n + 1 END, since = CASE WHEN since < ?3 THEN ?2 ELSE since END RETURNING n').bind(who, now, now - span).first()).n > most;
  const enter = async (id, name) => { const token = fresh(32); await db.prepare('INSERT INTO sessions (token, id, at) VALUES (?, ?, ?)').bind(await mark('token:' + token), id, now).run(); return reply({ token, name }); };
  const from = await mark('from:' + (request.headers.get('cf-connecting-ip') ?? '')), post = request.method === 'POST';
  if (post && (slot === 'new' || slot === 'in')) {
    const name = String(b.name ?? '').normalize('NFKC').trim().replace(/\s+/g, ' '), login = name.toLowerCase(); if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{2,23}$/u.test(name) || !KEY.test(b.key)) return reply({ error: 'That is not a name and a password' }, 400);
    if (slot === 'new') {
      if (await many('new|' + from, NEW_A_DAY, 86400000)) return reply({ error: 'Too many new accounts from here today' }, 429); const id = fresh(16);
      const made = await db.prepare('INSERT INTO players (id, login, name, mark, made) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(id, login, name, await mark(id + ':' + b.key), now).run(); return made.meta.changes ? enter(id, name) : reply({ error: 'This name is taken' }, 409);
    }
    const here = 'in|' + await mark(from + '|' + login), stop = [await many(here, 10, 900000), await many('at|' + from, 60, 3600000), await many('to|' + await mark('login:' + login), 100, 3600000)]; ctx.waitUntil(db.prepare('DELETE FROM tries WHERE since < ?').bind(now - 86400000).run());
    if (stop.some(Boolean)) return reply({ error: 'Too many tries' }, 429); const p = await db.prepare('SELECT id, name, mark FROM players WHERE login = ?').bind(login).first(); if (!p || p.mark !== await mark(p.id + ':' + b.key)) return wrong();
    await db.prepare('DELETE FROM tries WHERE who = ?').bind(here).run(); return enter(p.id, p.name);
  }
  /* from here on only with a token */
  const token = request.headers.get('x-save') ?? '', sign = KEY.test(token) ? await mark('token:' + token) : null, me = sign && await db.prepare('SELECT p.id, p.name, p.mark FROM sessions s JOIN players p ON p.id = s.id WHERE s.token = ? AND s.at > ?').bind(sign, now - YEAR).first(); if (!me) return reply({ error: 'Not signed in' }, 401);
  const id = me.id, proof = async () => { if (await many('proof|' + id, 10, 900000)) return reply({ error: 'Too many tries' }, 429); return KEY.test(b.key) && me.mark === await mark(id + ':' + b.key) ? null : reply({ error: 'Wrong password' }, 403); };
  if (post && slot === 'out') { await db.prepare('DELETE FROM sessions WHERE token = ?').bind(sign).run(); return reply({ out: true }); }
  if (post && slot === 'key') { const no = await proof(); if (no) return no; if (!KEY.test(b.next)) return reply({ error: 'That is not a password' }, 400); await db.batch([db.prepare('UPDATE players SET mark = ? WHERE id = ?').bind(await mark(id + ':' + b.next), id), db.prepare('DELETE FROM sessions WHERE id = ?').bind(id)]); return enter(id, me.name); }
  if (request.method === 'DELETE' && !slot) { const no = await proof(); if (no) return no; await db.batch(['saves', 'sessions', 'players'].map(t => db.prepare(`DELETE FROM ${t} WHERE id = ?`).bind(id))); return reply({ gone: true }); }
  const row = () => db.prepare('SELECT rev, at, note, data FROM saves WHERE id = ? AND slot = ?').bind(id, slot).first();
  if (request.method === 'GET' && !slot) { const { results } = await db.prepare('SELECT slot, rev, at, note FROM saves WHERE id = ?').bind(id).all(); return reply({ slots: Object.fromEntries(results.map(({ slot, ...o }) => [slot, o])) }); }
  if (!SLOTS.includes(slot)) return reply({ error: 'Use GET, PUT, POST or DELETE' }, 405); if (request.method === 'GET') return reply(await row() ?? { rev: 0 }); if (request.method !== 'PUT') return reply({ error: 'Use GET or PUT' }, 405);
  if (typeof b.data !== 'string' || !Number.isInteger(b.base) || b.base < 0) return reply({ error: 'That is not a save' }, 400); const note = String(b.note ?? '').slice(0, 120), at = now;
  /* one statement decides, so that two devices can never both win */
  const done = b.base ? await db.prepare('UPDATE saves SET rev = rev + 1, at = ?, note = ?, data = ? WHERE id = ? AND slot = ? AND rev = ?').bind(at, note, b.data, id, slot, b.base).run() : await db.prepare('INSERT INTO saves (id, slot, rev, at, note, data) VALUES (?, ?, 1, ?, ?, ?) ON CONFLICT DO NOTHING').bind(id, slot, at, note, b.data).run();
  if (done.meta.changes) return reply({ rev: b.base + 1, at }); const newer = await row(); return reply({ rev: newer?.rev ?? 0, at: newer?.at, note: newer?.note }, 409);
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('origin'), base = { 'content-type': 'application/json', 'access-control-allow-origin': ALLOWED.includes(origin) ? origin : ALLOWED[0], vary: 'origin', 'cache-control': 'no-store' };
    const reply = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: base });
    const [, saving, , slot] = new URL(request.url).pathname.match(/^\/(save)(\/([a-z]+))?$/) ?? [];
    if (saving && (!slot || SLOTS.includes(slot) || DOORS.includes(slot))) { if (!ALLOWED.includes(origin)) return reply({ error: 'Not from here' }, 403); if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...base, 'access-control-allow-methods': 'GET, PUT, POST, DELETE', 'access-control-allow-headers': 'x-save, content-type', 'access-control-max-age': '86400' } }); try { return await saves(request, env, ctx, reply, slot); } catch (e) { console.error(e); return reply({ error: 'The save did not work' }, 500); } }
    const { pathname } = new URL(request.url), plane = pathname.match(/^\/flight\/([0-9a-f]{6})$/)?.[1];
    if (request.method === 'GET' && pathname === '/status') return reply({ live: !!env.ADSB_KEY });
    if (request.method !== 'GET' || !plane) return reply({ error: 'Use /status or /flight/<hex>' }, 404);
    if (!env.ADSB_KEY) return reply({ error: 'No key is set yet' }, 503);
    const key = new Request(new URL(`/shared/${plane}`, request.url)), kept = await caches.default.match(key);
    if (kept) return reply(await kept.text());
    let res; try { res = await fetch(`https://api.adsb.lol/v2/hex/${plane}`, { headers: { 'user-agent': 'flight-tracker', 'x-api-key': env.ADSB_KEY.trim() }, signal: AbortSignal.timeout(8000) }); }
    catch { return reply({ error: 'The position source did not answer', next: 60 }, 502); }
    const number = name => { const v = res.headers.get(name); return v === null ? NaN : Number(v); };
    if (!res.ok) return reply({ error: `The position source answered ${res.status}`, reason: (await res.text()).replaceAll(env.ADSB_KEY.trim(), '…').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300), next: res.status === 429 ? Math.min(900, Math.max(60, number('retry-after') || 300)) : 300 }, 502);
    const d = await res.json(), next = pace(number('x-ratelimit-remaining'), number('x-ratelimit-reset')), body = JSON.stringify({ ...shape(d.ac?.[0], Math.round(Date.now() / 1000)), next });
    ctx.waitUntil(caches.default.put(key, new Response(body, { headers: { 'cache-control': `max-age=${Math.max(10, next - 2)}` } })));
    return reply(body);
  }
};
