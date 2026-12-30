// Live backend for the flight tracker: a Cloudflare Pages worker, free plan.
//   GET /flight/<hex>  ->  { flight: [same fields as data.json, without the route] | null, landed: [lat, lon, seen] | null, next: seconds until the next update }
//                          needs the visitor's own adsb.lol key in the x-adsb-key header. adsb.lol does not answer web pages directly, so this passes the question on.
//   /save              ->  saved games, see below
// There is no key in here and none is kept: a visitor's key is used for the one question it came with, and is never stored, logged, cached or sent anywhere but to adsb.lol (ODbL 1.0).
// Without a key the page uses the published data.json. A key's daily allowance is spread out: updates come every 15 seconds while there is plenty left, and slow down as it runs low.
const ALLOWED = ['https://rb-openlab.github.io'], NEAR = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;      // pages on one's own computer may only ask a worker that runs there too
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

// Accounts and what they save: games, and the flights of the tracker. Everybody has a name and a password, and only they can open what is theirs. The browser turns the password into a key; only the key's fingerprint is stored. Saves and their notes arrive locked with a key that the server never sees: "lock" is that key, itself locked with the password.
// A device that is signed in sends its token in the x-save header.
//   POST /save/new     <-  { name, key, lock }   ->  { token, name }, or 409 when the name is taken
//   POST /save/in      <-  { name, key }   ->  { token, name, lock }, or 401, or 429 after too many tries
//   POST /save/out     ->  this device is signed out
//   POST /save/key     <-  { key, next }   ->  { token }: a new password, and every other device is signed out
//   GET /save          ->  { slots: { fly: { rev, at, note }, … } }
//   GET /save/<slot>   ->  { rev, at, note, data }, rev 0 when there is nothing
//   PUT /save/<slot>   <-  { base: the rev this continues from, note, data }  ->  { rev, at }, or 409 with the newer one's { rev, at, note }
//   DELETE /save       <-  { key }         ->  everything of this player is gone
const SLOTS = ['fly', 'walk', 'life', 'universe', 'tracker'], DOORS = ['new', 'in', 'out', 'key'], MOST = 540000, NEW_A_DAY = 20, SAVES_AN_HOUR = 200, DAY = 86400000, STAYS = 30 * DAY, KEY = /^[0-9a-f]{64}$/, LOCK = /^[A-Za-z0-9+/=]{100,200}$/;
const hex = b => [...new Uint8Array(b)].map(b => b.toString(16).padStart(2, '0')).join(''), mark = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('real-earth-games:' + s))), fresh = n => hex(crypto.getRandomValues(new Uint8Array(n)));
/* one home has a whole range of the new long addresses (IPv6), so the first half of one stands for the place */
export const placeOf = ip => { if (!ip.includes(':')) return ip; const [a, b = ''] = ip.split('::'), l = a.split(':').filter(Boolean), r = b.split(':').filter(Boolean); return [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r].slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':'); };
async function saves(request, env, ctx, reply, slot) {
  const db = env.SAVES, now = Date.now(); if (!db) return reply({ error: 'Saving is not set up' }, 503);
  /* the security log: how often something happened on a day, without saying to whom or from where */
  const jot = what => ctx.waitUntil(db.prepare('INSERT INTO log (day, what, n) VALUES (?, ?, 1) ON CONFLICT (day, what) DO UPDATE SET n = n + 1').bind(new Date(now).toISOString().slice(0, 10), what).run().catch(e => console.error(e)));
  if (+request.headers.get('content-length') > MOST * 4) return reply({ error: 'That save is too large' }, 413); const text = request.method === 'GET' ? '' : await request.text(); if (text.length > MOST) return reply({ error: 'That save is too large' }, 413); let b = {}; if (text) try { b = JSON.parse(text) ?? {}; } catch { return reply({ error: 'That is not a save' }, 400); }
  /* counts first and looks afterwards, so that many tries at once do not slip through. Once over the limit nothing more is written, so that refused tries cost nothing */
  const many = async (who, most, span) => { const n = (await db.prepare('INSERT INTO tries (who, n, since) VALUES (?1, 1, ?2) ON CONFLICT (who) DO UPDATE SET n = CASE WHEN since < ?3 THEN 1 ELSE n + 1 END, since = CASE WHEN since < ?3 THEN ?2 ELSE since END WHERE n <= ?4 OR since < ?3 RETURNING n').bind(who, now, now - span, most).first())?.n ?? Infinity; if (n === most + 1) jot('limit reached: ' + who.split('|')[0]); return n > most; };
  const enter = async (id, name, lock) => { const token = fresh(32); await db.prepare('INSERT INTO sessions (token, id, at) VALUES (?, ?, ?)').bind(await mark('token:' + token), id, now).run(); return reply({ token, name, lock }); };
  const from = await mark('from:' + placeOf(request.headers.get('cf-connecting-ip') ?? '')), post = request.method === 'POST';
  if (post && (slot === 'new' || slot === 'in')) {
    ctx.waitUntil(db.batch([db.prepare('DELETE FROM tries WHERE since < ?').bind(now - 86400000), db.prepare('DELETE FROM sessions WHERE at < ?').bind(now - STAYS), db.prepare('DELETE FROM log WHERE day < ?').bind(new Date(now - 90 * DAY).toISOString().slice(0, 10))]));      // what has run out is not kept
    const name = String(b.name ?? '').normalize('NFKC').trim().replace(/\s+/g, ' '), login = name.toLowerCase(); if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{2,23}$/u.test(name) || !KEY.test(b.key)) return reply({ error: 'That is not a name and a password' }, 400);
    if (slot === 'new') {
      if (await many('new|' + from, NEW_A_DAY, 86400000)) return reply({ error: 'Too many new accounts from here today' }, 429); if (!LOCK.test(b.lock)) return reply({ error: 'That is not a name and a password' }, 400); const id = fresh(16);
      const made = await db.prepare('INSERT INTO players (id, login, name, mark, lock, made) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(id, login, name, await mark(id + ':' + b.key), b.lock, now).run(); if (made.meta.changes) jot('new account'); return made.meta.changes ? enter(id, name, b.lock) : reply({ error: 'This name is taken' }, 409);
    }
    const here = 'in|' + await mark(from + '|' + login), /* a place that is stopped does not count against the name, so that one person cannot lock another one out */
      stop = await many('at|' + from, 60, 3600000) || await many(here, 10, 900000) || await many('to|' + await mark('login:' + login), 1000, 3600000);
    if (stop) return reply({ error: 'Too many tries' }, 429); const p = await db.prepare('SELECT id, name, mark, lock FROM players WHERE login = ?').bind(login).first(); if (!p || p.mark !== await mark(p.id + ':' + b.key)) { jot('sign-in failed'); return reply({ error: 'Wrong name or password' }, 401); }
    await db.prepare('DELETE FROM tries WHERE who = ?').bind(here).run(); return enter(p.id, p.name, p.lock);
  }
  /* from here on only with a token */
  const token = request.headers.get('x-save') ?? '', sign = KEY.test(token) ? await mark('token:' + token) : null, me = sign && await db.prepare('SELECT p.id, p.name, p.mark, s.at FROM sessions s JOIN players p ON p.id = s.id WHERE s.token = ? AND s.at > ?').bind(sign, now - STAYS).first(); if (!me) return reply({ error: 'Not signed in' }, 401);
  /* a device stays signed in for 30 days after it was last used */ if (now - me.at > DAY) ctx.waitUntil(db.prepare('UPDATE sessions SET at = ? WHERE token = ?').bind(now, sign).run());
  const id = me.id, proof = async () => { if (await many('proof|' + id, 10, 900000)) return reply({ error: 'Too many tries' }, 429); if (KEY.test(b.key) && me.mark === await mark(id + ':' + b.key)) return null; jot('wrong password for a change'); return reply({ error: 'Wrong password' }, 403); };
  if (post && slot === 'out') { await db.prepare('DELETE FROM sessions WHERE token = ?').bind(sign).run(); return reply({ out: true }); }
  if (post && slot === 'key') { const no = await proof(); if (no) return no; if (!KEY.test(b.next) || !LOCK.test(b.lock)) return reply({ error: 'That is not a password' }, 400); await db.batch([db.prepare('UPDATE players SET mark = ?, lock = ? WHERE id = ?').bind(await mark(id + ':' + b.next), b.lock, id), db.prepare('DELETE FROM sessions WHERE id = ?').bind(id)]); jot('password changed'); return enter(id, me.name, b.lock); }
  if (request.method === 'DELETE' && !slot) { const no = await proof(); if (no) return no; await db.batch(['saves', 'sessions', 'players'].map(t => db.prepare(`DELETE FROM ${t} WHERE id = ?`).bind(id))); jot('account deleted'); return reply({ gone: true }); }
  const row = () => db.prepare('SELECT rev, at, note, data FROM saves WHERE id = ? AND slot = ?').bind(id, slot).first();
  if (request.method === 'GET' && !slot) { const { results } = await db.prepare('SELECT slot, rev, at, note FROM saves WHERE id = ?').bind(id).all(); return reply({ slots: Object.fromEntries(results.map(({ slot, ...o }) => [slot, o])) }); }
  if (!SLOTS.includes(slot)) return reply({ error: 'Use GET, PUT, POST or DELETE' }, 405); if (request.method === 'GET') return reply(await row() ?? { rev: 0 }); if (request.method !== 'PUT') return reply({ error: 'Use GET or PUT' }, 405);
  if (await many('put|' + id, SAVES_AN_HOUR, 3600000)) return reply({ error: 'Too many saves' }, 429);
  if (typeof b.data !== 'string' || !Number.isInteger(b.base) || b.base < 0) return reply({ error: 'That is not a save' }, 400); const note = String(b.note ?? '').slice(0, 600), at = now;
  /* one statement decides, so that two devices can never both win */
  const done = b.base ? await db.prepare('UPDATE saves SET rev = rev + 1, at = ?, note = ?, data = ? WHERE id = ? AND slot = ? AND rev = ?').bind(at, note, b.data, id, slot, b.base).run() : await db.prepare('INSERT INTO saves (id, slot, rev, at, note, data) VALUES (?, ?, 1, ?, ?, ?) ON CONFLICT DO NOTHING').bind(id, slot, at, note, b.data).run();
  if (done.meta.changes) return reply({ rev: b.base + 1, at }); const newer = await row(); return reply({ rev: newer?.rev ?? 0, at: newer?.at, note: newer?.note }, 409);
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('origin'), url = new URL(request.url), known = ALLOWED.includes(origin) || NEAR.test(url.origin) && NEAR.test(origin ?? ''), base = { 'content-type': 'application/json', 'access-control-allow-origin': known ? origin : ALLOWED[0], vary: 'origin', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'strict-transport-security': 'max-age=31536000', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'" };
    const reply = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: base });
    const [, saving, , slot] = url.pathname.match(/^\/(save)(\/([a-z]+))?$/) ?? [];
    if (saving && (!slot || SLOTS.includes(slot) || DOORS.includes(slot))) { if (!known) return reply({ error: 'Not from here' }, 403); if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...base, 'access-control-allow-methods': 'GET, PUT, POST, DELETE', 'access-control-allow-headers': 'x-save, content-type', 'access-control-max-age': '86400' } }); try { return await saves(request, env, ctx, reply, slot); } catch (e) { console.error(e); return reply({ error: 'The save did not work' }, 500); } }
    const { pathname } = url, plane = pathname.match(/^\/flight\/([0-9a-f]{6})$/)?.[1];
    if (!plane || !['GET', 'OPTIONS'].includes(request.method)) return reply({ error: 'Use /flight/<hex>' }, 404);
    if (!known) return reply({ error: 'Not from here' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...base, 'access-control-allow-methods': 'GET', 'access-control-allow-headers': 'x-adsb-key', 'access-control-max-age': '86400' } });
    const key = request.headers.get('x-adsb-key') ?? ''; if (!/^[\x21-\x7e]{8,200}$/.test(key)) return reply({ error: 'This needs your own adsb.lol key', refused: true }, 401);
    let res; try { res = await fetch(`https://api.adsb.lol/v2/hex/${plane}`, { headers: { 'user-agent': 'flight-tracker', 'x-api-key': key }, signal: AbortSignal.timeout(8000) }); }
    catch { return reply({ error: 'adsb.lol did not answer', next: 60 }, 502); }
    const number = name => { const v = res.headers.get(name); return v === null ? NaN : Number(v); };
    if (res.status === 401 || res.status === 403) return reply({ error: 'adsb.lol does not accept this key', refused: true }, 401);
    if (res.status === 429) return reply({ error: 'This key has used up its requests for now', next: Math.min(900, Math.max(60, number('retry-after') || 300)) }, 429);
    if (!res.ok) return reply({ error: `adsb.lol answered ${res.status}`, next: 300 }, 502);
    let d; try { d = await res.json(); } catch { return reply({ error: 'adsb.lol sent something unreadable', next: 60 }, 502); }
    return reply({ ...shape(d.ac?.[0], Math.round(Date.now() / 1000)), next: pace(number('x-ratelimit-remaining'), number('x-ratelimit-reset')) });
  }
};
