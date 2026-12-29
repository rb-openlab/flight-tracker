// Writes the security rule (Content-Security-Policy) of every page: which scripts may run, and which servers the page may talk to.
// So even if somebody got code of their own into a page, it would not run, and could not send anything to a server of theirs.
//   node scripts/lock-pages.mjs           after changing a page, a library or a service. The publishing workflow does it too
//   node scripts/lock-pages.mjs --check   changes nothing, and fails when a page is out of date
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const CDN = 'https://cdn.jsdelivr.net/npm/', HOME = new URL('..', import.meta.url), text = f => readFileSync(new URL(f, HOME), 'utf8');
// Libraries at fixed versions. @mapbox is a folder because the CDN chooses the version of one small part
const PASSWORD = ['hash-wasm@4.13.0/', '@noble/ciphers@2.5.0/'], DRAW = ['three@0.170.0/'], CITY = ['@mapbox/', 'pbf@4.0.1/', '3d-tiles-renderer@0.5.5/', 'three-mesh-bvh@0.9.0/'], GAME = ['@dimforge/rapier3d-compat@0.21.0/', 'maplibre-gl@5.24.1/'];
const PAGES = {
  'index.html': [...PASSWORD, ...DRAW, ...CITY, 'zxing-wasm@3.1.9/'], 'games/index.html': PASSWORD, 'games/universe/index.html': [...PASSWORD, ...DRAW],
  ...Object.fromEntries(['fly', 'life', 'walk'].map(g => [`games/${g}/index.html`, [...PASSWORD, ...DRAW, ...CITY, ...GAME]])),
};
// Where data and pictures come from. Storage that anybody can rent is named with its folder
const SERVERS = `flight-tracker-live.pages.dev api.adsbdb.com api.open-meteo.com marine-api.open-meteo.com photon.komoot.io nominatim.openstreetmap.org overpass-api.de overpass.private.coffee
  gibs.earthdata.nasa.gov tiles.maps.eox.at tiles.openfreemap.org s3.amazonaws.com/elevation-tiles-prod/ cdn.jsdelivr.net www.gstatic.com/draco/ api.panoramax.xyz
  3d.craig.fr webimaging.lillemetropole.fr s3.eu-west-2.wasabisys.com/ems-sgct-photomaillage/ assets.cms.plateau.reearth.io tile.googleapis.com api.cesium.com assets.ion.cesium.com`.split(/\s+/);
// Street photographs lie on many independent servers. games/walk/street.js has the list, and shows none from anywhere else
const STREET = text('games/walk/street.js').match(/const SERVERS = '([^']+)'/)[1].split(' ');

const check = process.argv.includes('--check'); let old = 0;
for (const [file, libs] of Object.entries(PAGES)) {
  const was = text(file), from = libs.map(l => CDN + l).join(' '), servers = [...SERVERS, ...(/walk|life/.test(file) ? STREET : []), /* the boarding pass reader fetches one file from here */ ...(file === 'index.html' ? ['fastly.jsdelivr.net/npm/zxing-wasm@3.1.9/'] : [])].map(s => 'https://' + s).join(' ');
  const inline = [...was.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`).join(' ');
  if (/<[a-z][^>]* on[a-z]+=["']/.test(was.replace(/<script[\s\S]*?<\/script>/g, ''))) throw new Error(`${file}: an onclick or the like in the page would be blocked. Use addEventListener`);
  const rule = `default-src 'self'; script-src 'self' ${inline} 'wasm-unsafe-eval' blob: ${from}; worker-src 'self' blob: ${from}; style-src 'self' 'unsafe-inline' ${CDN}; font-src ${CDN}; img-src 'self' data: blob: ${servers}; media-src 'self' data: blob:; connect-src 'self' data: blob: ${servers} http://127.0.0.1:* http://localhost:*; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'`;
  const now = was.replace(/(<meta http-equiv="Content-Security-Policy" content=")[^"]*"/, (_, a) => a + rule + '"'); if (!now.includes(rule)) throw new Error(`${file} has no place for the rule`);
  if (now !== was) { old++; if (!check) writeFileSync(new URL(file, HOME), now); console.log(check ? 'out of date:' : 'updated:', file); }
}
if (check && old) process.exit(1);
if (!old) console.log('all pages are up to date');
