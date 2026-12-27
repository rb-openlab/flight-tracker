// Writes data.json: the latest position of every airliner that adsb.lol can hear.
// One request per run (the keyless limit is 500 a day). Data licence: ODbL 1.0.
import { writeFile } from 'node:fs/promises';

const [out = 'data.json', previousUrl] = process.argv.slice(2);
const TYPES = ('A388,A359,A35K,A332,A333,A338,A339,A342,A343,A345,A346,A306,A310,B77W,B77L,B772,B773,B779,B788,B789,B78X,B744,B748,B762,B763,B764,' +
  'A318,A319,A320,A321,A19N,A20N,A21N,B712,B733,B734,B735,B736,B737,B738,B739,B37M,B38M,B39M,B3XM,B752,B753,BCS1,BCS3,' +
  'E170,E75L,E75S,E190,E195,E290,E295,CRJ7,CRJ9,CRJX,AT72,AT75,AT76,DH8D').split(',');
const KEEP_LOST = 6 * 3600;                 // planes over an ocean go silent; keep the last fix this long (seconds)

const get = async url => {
  const res = await fetch(url, { headers: { 'user-agent': 'flight-tracker (static site build)' }, signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json();
};

const live = await get('https://api.adsb.lol/v2/type/' + TYPES.join(','));
const now = Math.round((live.now ?? Date.now()) / 1000);
const flights = new Map();
for (const a of live.ac ?? []) {
  const callsign = a.flight?.trim();
  if (!/^[A-Z]{3}\d[A-Z0-9]{0,4}$/.test(callsign ?? '')) continue;                    // airline flights only
  if (typeof a.alt_baro !== 'number' || typeof a.lat !== 'number' || typeof a.gs !== 'number' || a.gs < 80) continue;
  flights.set(a.hex, [a.hex, callsign, a.t, +a.lat.toFixed(3), +a.lon.toFixed(3), Math.round(a.alt_baro), Math.round(a.gs),
    Math.round(a.track ?? a.true_heading ?? 0), typeof a.oat === 'number' ? Math.round(a.oat) : null, now - Math.round(a.seen_pos ?? 0)]);
}
if (flights.size < 200) throw new Error(`Only ${flights.size} flights came back; keeping the site as it is`);
const heard = flights.size;

if (previousUrl) {
  try {
    const flying = new Set([...flights.values()].map(f => f[1]));
    for (const f of (await get(`${previousUrl}?t=${now}`)).flights)
      if (!flights.has(f[0]) && !flying.has(f[1]) && f[5] > 25000 && now - f[9] < KEEP_LOST) flights.set(f[0], f);
  } catch (err) { console.warn('No earlier positions to carry over:', err.message); }
}

await writeFile(out, JSON.stringify({ time: now, source: 'adsb.lol, ODbL 1.0', fields: 'hex,callsign,type,lat,lon,altitude_ft,speed_kt,track,outside_c,seen', flights: [...flights.values()] }));
console.log(`${heard} flights heard, ${flights.size - heard} carried over`);
