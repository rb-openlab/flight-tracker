# Flight tracker

Explore the Earth in 3D with every aircraft that can be heard right now: airline, cargo, private, helicopter and military, and follow any of them from right behind the plane.

**Open it: https://rb-openlab.github.io/flight-tracker/**

![The Earth with the planes in the air](preview.png)

## What you can do

- **Explore the Earth.** Drag to turn it, scroll or pinch to zoom from space down to streets and 3D buildings, right-drag or twist to rotate and tilt. Click a plane to follow it, or an airport to see what is flying around it.
- **Find a flight** by number, airline, aircraft registration, route (city, airport or country) or place ("what is flying near Paris"). Matches light up on the globe.
- **Follow your own trip** by scanning a boarding pass. The barcode is read on your device. Sign in, and the flight follows you to your other devices; the booking reference (PNR) never leaves the one you scanned it on.
- **One account** with a name and a password for the tracker and every game. Without it, everything is saved in your browser only.
- **Watch the takeoff and landing** on the real runway that best fits the route. These are simulated with typical speeds.
- **See when something is unusual**: emergency codes, a likely diversion, holding, a landing somewhere else, or lost signal.

It works on phones, tablets and computers. The search, the headline and the trip details each have a button to minimise them. Press `/` to search.

## Games on the same Earth

On a computer, the view behind a cruising plane is drawn by the same engine as Fly the Earth. Cities, take-off and landing in the tracker keep the lighter drawing, because the full one did not hold 60 frames a second there.

Four separate games on [their own pages](https://rb-openlab.github.io/flight-tracker/games/). The tracker's Games button opens them, and passes on what you are looking at: fly the flight you are following, walk in the city it is going to, or start from the place on screen. The flight simulator shows the published flight positions as traffic.

- **[Fly the Earth](https://rb-openlab.github.io/flight-tracker/games/fly/)**: a flight simulator with 2,813 aircraft types, sorted by what they are and what they can do, and 8,193 airports. Take off, land, or let the autopilot do it. The weather is today's real weather along the way, or one you choose: clear, cloudy, rain, storm, snow or fog. Wind pushes the plane, gusts shake it, wet and snowy runways brake worse, and hot air carries less. Easy or realistic handling.
- **[Live a life](https://rb-openlab.github.io/flight-tracker/games/life/)**: be born on a real street, to a family the street could have, and play every year of it. You begin in the pram and look out through your own eyes while a parent pushes you along. Cry, laugh, reach and sleep; then crawl, and take your first steps yourself, which takes balance. From two you see yourself, somebody stays close, and there are games of tag, friends of your own age and school. Decisions come at every age, not only from 18. Under 18 a life has no romance beyond a crush told in words, no violence, driving, drinking or gambling.

  Then school and degrees, some fifty ordinary jobs, money, homes to rent, buy and let, health, habits, love, marriage, children, pets, crime, court and prison, old age, a will, and you go on as one of your children, with every earlier life kept as a ribbon. The heart button (L) opens it, and a year passes when you say so. On top of that there are special lives: detective, secret agent, ninja, soldier, mafia, street hustler, dealer, actor, musician, model, athlete, fighter, racing driver, astronaut, politician, business founder, restaurant owner, cult leader, royal, magician, vampire and more. Some of their work can be done out in the real street: find somebody from a description, follow somebody without being noticed, get somewhere unseen, deliver in time, or win a race. The idea of a life told in choices comes from games like BitLife; every text, name and rule here is our own.

- **[Walk the Earth](https://rb-openlab.github.io/flight-tracker/games/walk/)**: choose a person and what they wear, then walk any street or drive any of 15 vehicles along it, in the real local time and weather. Search any address or open the big map and choose the exact spot to stand on. Eat, sleep, take deliveries, and collect places in a passport. Bodies, vehicles and loose objects follow real physics: people stumble, fall and get up again, cars crumple, riders come off their bikes, and bins, cones, chairs and footballs can be knocked over, carried and thrown (G). Everybody you pass has a life of their own, worked out from one number so it is the same every time: name, age, family, work, money, worries, and what happened to them this week. They are strangers. Walk up and talk (Q), and what grows out of it depends on what you do: acquaintances, friends, grudges, a relationship, a marriage. You can call the people you know, walk and eat with them, and live as any of them (O). All of them are made up, the strangers are all adults, and it all stays on your device.

  **A life here too.** Choose "Live a life" and the person you made gets one, from birth or from any adult age with a past. It is the same life as in the game above.

  **Or no rules.** In "Just explore" there is no money and no hunger. Open the clock at the top left to choose the hour and the weather, let a day pass in a minute, freeze everybody in the street, or turn gravity down to the Moon's or off.

- **[Explore the universe](https://rb-openlab.github.io/flight-tracker/games/universe/)**: one journey without loading screens, from above your street to the Moon, the planets, 42,123 real stars, the Milky Way, 10,235 real galaxies and the edge of what can be seen. Stop time, or let a century pass in a second, forwards or backwards. With the powers you can add a planet, a star or a black hole, throw it at something, change the weight of the Sun, blow up a star, and put everything back. Gravity then moves the planets for real. The page says what is measured, what is drawn and what is made up. In Walk, "Leave the Earth" starts here from where you stand.

Fly, Live a life and Walk work with a keyboard, a touch screen or a gamepad. Distances, terrain, streets and building outlines are real and at full size. Photographed buildings replace the drawn ones in Strasbourg, Lille, Clermont-Ferrand and 446 places in Japan, from open city scans (in the French cities, houses on narrow streets are drawn at their scanned height, because aerial photographs cannot see into those streets); with your own Google Maps key or Cesium token the game can ask for Google's photographed world too. The eye button (R) shows real street photographs from Panoramax where someone has shared them. What is not real: elsewhere building fronts are made up from photographed materials, and trees, people and cars are made up everywhere, landmarks are only as detailed as OpenStreetMap has them, and most aircraft are built from their type's published size and layout, not modelled one by one. 302 types have their own figures; the rest use typical figures for their class. `node scripts/build-games.mjs` rebuilds the aircraft and airport lists, `node scripts/build-scans.mjs` the list of Japanese cities.

## How it works

- `scripts/fetch-positions.mjs` collects every aircraft adsb.lol can hear, in one request for the types in `scripts/types.txt`, with its route when one is on file. Planes without a route can still be followed. A GitHub Action publishes the result with the site and books its own next run about 3 minutes later. To stop refreshing, disable the workflow in the Actions tab. The page always shows when the plane was last heard.
- Between updates the page moves each plane forward from its last real position. Planes go silent over oceans; their last position is kept for up to 6 hours. The globe leaves out planes that should have landed since they were last heard.
- `world.js` draws the Earth at true scale: satellite imagery on real terrain, buildings, roads and runways near the ground, and the Sun and Moon where they really are.
- Arrival times are estimates from distance and speed, not airline schedules. This is not for navigation.

## Live updates and keys

Nobody needs a key: positions come from the published `data.json`, about every 4 minutes, and there is no key in this repository, in the Action or on the server.

Whoever has a key of their own from adsb.lol ([ask for one](https://www.adsb.lol/request)) can turn on **Faster updates with my key** in the tracker's settings. The flight on screen is then refreshed up to every 15 seconds, slowing down as the key's daily allowance runs low. The key stays in that browser. It is sent in a header to `backend/`, a small Cloudflare Pages worker that asks adsb.lol, because adsb.lol does not answer web pages directly. The worker does not store or log it.

    cd backend
    npx wrangler@4.177.0 d1 execute flight-saves --remote --file schema.sql   # only when schema.sql has changed
    npx wrangler@4.177.0 pages deploy --branch main

To host your own, make a database with `npx wrangler@4.177.0 d1 create flight-saves` and put its id into `backend/wrangler.toml`. Put the server's address into `const LIVE` in `index.html`, `const HOME` in `games/save.js` and `SERVERS` in `scripts/lock-pages.mjs`, and your site's address into `ALLOWED` in `backend/public/_worker.js`. Then run `node scripts/lock-pages.mjs`. The server of this project answers only its own site.

## Run it locally

    node scripts/fetch-positions.mjs .
    python3 -m http.server

## Contribute

Everybody can use, copy and improve this. [CONTRIBUTING.md](CONTRIBUTING.md) says how to try a change and propose it.

## Privacy and security

There are no visitor statistics, no advertisements and no cookies. [privacy.html](privacy.html) says what is kept, where, and which services a visitor's browser talks to. If you change what is stored or which services are asked, change that page too.

Found a security problem? Please report it with **Report a vulnerability** under the repository's Security tab if it is there. If not, open an issue that says only that you found something, without the details.

- Accounts are a name and a password, without an email address, so a forgotten password cannot be reset.
- The password is stretched in the browser (Argon2id, 32 MiB, 3 rounds), and passwords that are easy to guess are refused there. The server sees only the result and stores only a fingerprint of that. The same goes for sign-in tokens, which run out 30 days after a device was last used.
- Saves are locked in the browser (XChaCha20-Poly1305) with a random key for each account. The server stores that key only locked with a second key from the password, which it never receives. So the database holds no readable saves. It does show names, times, sizes and which game was saved.
- Every page has a Content-Security-Policy that names its own scripts, its libraries and the servers it may contact. Code that somebody plants in a page does not run, and requests to other servers are blocked. After changing a page, a library or a service, run `node scripts/lock-pages.mjs`. The publishing workflow runs it too.
- Tries to sign in, new accounts and saves are limited for each account and each place. The table `log` counts failed sign-ins, reached limits, new passwords and deleted accounts for each day, without names or addresses.
- Other websites cannot show these pages inside their own.
- Each page allows scripts only from this site and from the libraries it uses, at fixed versions.
- Every step of the publishing workflow is fixed to one exact commit.

## Services with limits of their own

This is a free, non-commercial project, and some of its sources depend on that. Before you run a busy or a paid copy, look at these: Open-Meteo is free for non-commercial use only. The public Overpass and Nominatim servers are for light use. GitHub Pages is not meant for running a business, and allows about 100 GB of traffic a month. adsb.lol asks for its data to be shared under the ODbL.

## Licence

The code is under the [MIT licence](LICENSE): use it, change it and share it, as long as the copyright notice stays with it.

That covers the code only. These parts belong to others and keep their own licences:

- `games/people/`: Microsoft Rocketbox, MIT, and MakeHuman, CC0 (see `games/people/LICENSE`)
- `games/cars/`: several makers, CC BY 4.0 (see `games/cars/CREDITS.md`)
- `games/universe/data/`: HYG and OpenNGC, CC BY-SA 4.0
- `data.json`, which the workflow publishes: adsb.lol, ODbL 1.0
- everything that is loaded while the pages run, such as maps, pictures, aircraft models and libraries: see Credits

## Credits

- Positions: [adsb.lol](https://www.adsb.lol/), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The published `data.json` is a filtered copy under the same licence.
- Aircraft type names, routes and airports: [Virtual Radar Server standing data](https://github.com/vradarserver/standing-data), CC0. Missing routes are looked up one at a time at [adsbdb](https://www.adsbdb.com/).
- Runways: [OurAirports](https://ourairports.com/data/), public domain.
- Satellite imagery: [EOxCloudless](https://cloudless.eox.at) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0.
- Buildings and roads: [OpenFreeMap](https://openfreemap.org), © [OpenMapTiles](https://www.openmaptiles.org/), data from [OpenStreetMap](https://www.openstreetmap.org/copyright).
- Terrain: [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) on AWS. City lights: NASA Black Marble.
- Aircraft models: [Flightradar24](https://github.com/Flightradar24/fr24-3d-models) and FlightGear, GPL-2.0, loaded from their repository.
- In the tracker and the games: weather from [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), place search by [Photon](https://photon.komoot.io/) from komoot, people and their movements from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT, see `games/people/LICENSE`), how faces and bodies grow up and age from [MakeHuman](http://www.makehumancommunity.org/) (CC0), cars from several makers on Sketchfab (CC BY 4.0, listed in `games/cars/CREDITS.md`).
- In the universe: planet positions from [JPL](https://ssd.jpl.nasa.gov/planets/approx_pos.html), stars from the [HYG database](https://codeberg.org/astronexus/hyg) 4.4 by David Nash and galaxies from [OpenNGC](https://github.com/mattiaverga/OpenNGC) by Mattia Verga. The files in `games/universe/data/` are shortened copies of these two, under the same licence, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Libraries, loaded from jsDelivr: [three.js](https://threejs.org/), [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh), [zxing-wasm](https://github.com/Sec-ant/zxing-wasm), [noble-ciphers](https://github.com/paulmillr/noble-ciphers) and [hash-wasm](https://github.com/Daninet/hash-wasm) (MIT), [3DTilesRendererJS](https://github.com/NASA-AMMOS/3DTilesRendererJS) and [Rapier](https://rapier.rs/) (Apache-2.0), [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js), [pbf](https://github.com/mapbox/pbf) and [vector-tile](https://github.com/mapbox/vector-tile-js) (BSD-3-Clause). Typeface: [Geist](https://github.com/vercel/geist-font) (SIL Open Font License 1.1).
- City scans, 41 runways, street photographs and surfaces are credited under **Credits** in each game.
