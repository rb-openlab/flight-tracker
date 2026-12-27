// Writes data.json (the latest position of every airliner that adsb.lol can hear, with its route)
// and airports.json (every airport on those routes, with its runways).
//   node scripts/fetch-positions.mjs <folder> [address of the published data.json]
// Positions: adsb.lol, ODbL 1.0, one request per run (the keyless limit is 500 a day).
// Routes and airports: Virtual Radar Server standing data, CC0. Runways: OurAirports, public domain.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

const [out = '.', previousUrl] = process.argv.slice(2), CACHE = '.cache/';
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
const flights = new Map(), landed = {};
const alarm = a => a.squawk === '7500' ? 'hijack' : a.squawk === '7600' ? 'radio' : a.squawk === '7700' || (a.emergency && a.emergency !== 'none') ? 'emergency' : '';
for (const a of live.ac ?? []) {
  const callsign = a.flight?.trim();
  if (!/^[A-Z]{3}\d[A-Z0-9]{0,4}$/.test(callsign ?? '')) continue;                    // airline flights only
  if (a.alt_baro === 'ground' && typeof a.lat === 'number') landed[callsign] = [+a.lat.toFixed(3), +a.lon.toFixed(3), now - Math.round(a.seen_pos ?? 0)];
  if (typeof a.alt_baro !== 'number' || typeof a.lat !== 'number' || typeof a.gs !== 'number' || a.gs < 80) continue;
  flights.set(a.hex, [a.hex, callsign, a.t, +a.lat.toFixed(3), +a.lon.toFixed(3), Math.round(a.alt_baro), Math.round(a.gs),
    Math.round(a.track ?? a.true_heading ?? 0), typeof a.oat === 'number' ? Math.round(a.oat) : null, now - Math.round(a.seen_pos ?? 0), a.r ?? '', Math.round(a.baro_rate ?? a.geom_rate ?? 0), alarm(a)]);
}
if (flights.size < 200) throw new Error(`Only ${flights.size} flights came back; keeping the site as it is`);
const heard = flights.size;

if (previousUrl) {
  try {
    const flying = new Set([...flights.values()].map(f => f[1]));
    for (const f of (await get(`${previousUrl}?t=${now}`)).flights)
      if (!flights.has(f[0]) && !flying.has(f[1]) && !landed[f[1]] && f[5] > 25000 && now - f[9] < KEEP_LOST) flights.set(f[0], [...f.slice(0, 10), f[10] ?? '', f[11] ?? 0, '']);
  } catch (err) { console.warn('No earlier positions to carry over:', err.message); }
}

/* Reference lists change slowly, so the workflow keeps them for a day */
async function csv(name, url) {
  let text;
  try { text = await readFile(CACHE + name, 'utf8'); } catch {
    const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw new Error(`${url} answered ${res.status}`);
    const raw = Buffer.from(await res.arrayBuffer());
    text = (raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw).toString('utf8').replace(/^\uFEFF/, '');
    await mkdir(CACHE, { recursive: true }); await writeFile(CACHE + name, text);
  }
  const cells = line => { const list = []; for (const m of line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)) list.push(m[1] !== undefined ? m[1].replaceAll('""', '"') : m[2]); return list; };
  const [head, ...lines] = text.split(/\r?\n/), names = cells(head);
  return { lines, row: line => Object.fromEntries(cells(line).map((v, i) => [names[i], v])) };
}
const DUMP = 'https://vrs-standing-data.adsb.lol/';
const [routeList, airportList, runwayList] = await Promise.all([csv('routes.csv', DUMP + 'routes.csv.gz'), csv('airports.csv', DUMP + 'airports.csv.gz'), csv('runways.csv', 'https://davidmegginson.github.io/ourairports-data/runways.csv')]);

const flying = new Set([...flights.values()].map(f => f[1])), routes = new Map(), needed = new Set();
for (const line of routeList.lines) {
  const callsign = line.slice(0, line.indexOf(','));
  if (flying.has(callsign)) { const stops = routeList.row(line).AirportCodes; routes.set(callsign, stops); stops.split('-').forEach(a => needed.add(a)); }
}
const airports = {}, round = (x, n) => +(+x).toFixed(n);
for (const line of airportList.lines) {
  if (!line) continue; const a = airportList.row(line);
  if (needed.has(a.ICAO)) airports[a.ICAO] = [a.IATA, a.Location || a.Name, a.CountryISO2, round(a.Latitude, 4), round(a.Longitude, 4), Math.round(a.AltitudeFeet * .3048), []];
}
for (const line of runwayList.lines) {
  if (!line) continue; const r = runwayList.row(line), a = airports[r.airport_ident];
  if (!a || r.closed === '1' || !r.le_latitude_deg || !r.he_latitude_deg || r.length_ft < 3000) continue;
  a[6].push([round(r.le_latitude_deg, 5), round(r.le_longitude_deg, 5), round(r.he_latitude_deg, 5), round(r.he_longitude_deg, 5), Math.round((r.width_ft || 150) * .3048), r.le_ident, r.he_ident]);
}
if (routes.size < flights.size / 2) throw new Error(`Only ${routes.size} routes matched ${flights.size} flights; keeping the site as it is`);

const rows = [...flights.values()].map(f => [...f, routes.get(f[1]) ?? '']);
await writeFile(`${out}/data.json`, JSON.stringify({ time: now, source: 'positions adsb.lol, ODbL 1.0; routes Virtual Radar Server standing data, CC0', fields: 'hex,callsign,type,lat,lon,altitude_ft,speed_kt,track,outside_c,seen,registration,climb_ft_min,alarm,route', flights: rows, landed }));
await writeFile(`${out}/airports.json`, JSON.stringify(airports));
console.log(`${heard} flights heard, ${flights.size - heard} carried over, ${routes.size} with a route, ${Object.keys(airports).length} airports, ${Object.values(airports).filter(a => a[6].length).length} with runways`);
