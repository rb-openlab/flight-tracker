# Flight tracker

Explore the Earth in 3D with every aircraft that can be heard right now: airline, cargo, private, helicopter and military, and follow any of them from right behind the plane.

**Open it: https://iirickyii.github.io/flight-tracker/**

![The Earth with the planes in the air](preview.png)

## What you can do

- **Explore the Earth.** Drag to turn it, scroll or pinch to zoom from space down to streets and 3D buildings, right-drag or twist to rotate and tilt. Click a plane to follow it, or an airport to see what is flying around it.
- **Find a flight** by number, airline, aircraft registration, route (city, airport or country) or place ("what is flying near Paris"). Matches light up on the globe.
- **Follow your own trip** by scanning a boarding pass. The barcode is read on your device and saved only there.
- **Watch the takeoff and landing** on the real runway that best fits the route. These are simulated with typical speeds.
- **See when something is unusual**: emergency codes, a likely diversion, holding, a landing somewhere else, or lost signal.

It works on phones, tablets and computers. The search, the headline and the trip details each have a button to minimise them. Press `/` to search.

## Games on the same Earth

Two separate games on their own pages. The tracker's Games button opens them, and passes on what you are looking at: fly the flight you are following, walk in the city it is going to, or start from the place on screen. The flight simulator shows the published flight positions as traffic.

- **[Fly the Earth](https://iirickyii.github.io/flight-tracker/games/fly/)**: a flight simulator with 2,775 aircraft types, sorted by what they are and what they can do, and 8,193 airports. Take off, land, or let the autopilot do it, with today's weather. Easy or realistic handling.
- **[Walk the Earth](https://iirickyii.github.io/flight-tracker/games/walk/)**: choose a person and what they wear, then walk any street or drive any of 15 vehicles along it, in the real local time and weather. Search any address or open the big map and choose the exact spot to stand on. Eat, sleep, take deliveries, and collect places in a passport. Bodies, vehicles and loose objects follow real physics: people stumble, fall and get up again, cars crumple, riders come off their bikes, and bins, cones, chairs and footballs can be knocked over, carried and thrown (G). Everybody you pass has a life of their own, worked out from one number so it is the same every time: name, age, family, work, money, worries, and what happened to them this week. They are strangers. Walk up and talk (Q), and what grows out of it depends on what you do: acquaintances, friends, grudges, a relationship, a marriage. You can call the people you know, walk and eat with them, and live as any of them (O). All of them are made up, all are adults, and it all stays on your device.

Both work with a keyboard, a touch screen or a gamepad. Distances, terrain, streets and building outlines are real and at full size. Photographed buildings replace the drawn ones in Strasbourg, Lille, Clermont-Ferrand and 446 places in Japan, from open city scans (in the French cities, houses on narrow streets are drawn at their scanned height, because aerial photographs cannot see into those streets); with your own Google Maps key or Cesium token the game can ask for Google's photographed world too. The eye button (R) shows real street photographs from Panoramax where someone has shared them. What is not real: elsewhere building fronts are made up from photographed materials, and trees, people and cars are made up everywhere, landmarks are only as detailed as OpenStreetMap has them, and most aircraft are built from their type's published size and layout, not modelled one by one. 302 types have their own figures; the rest use typical figures for their class. `node scripts/build-games.mjs` rebuilds the aircraft and airport lists, `node scripts/build-scans.mjs` the list of Japanese cities.

## How it works

- `scripts/fetch-positions.mjs` collects every aircraft adsb.lol can hear, in one request for the types in `scripts/types.txt`, with its route when one is on file. Planes without a route can still be followed. A GitHub Action publishes the result with the site and books its own next run about 3 minutes later. To stop refreshing, disable the workflow in the Actions tab. The page always shows when the plane was last heard.
- Between updates the page moves each plane forward from its last real position. Planes go silent over oceans; their last position is kept for up to 6 hours. The globe leaves out planes that should have landed since they were last heard.
- `world.js` draws the Earth at true scale: satellite imagery on real terrain, buildings, roads and runways near the ground, and the Sun and Moon where they really are.
- Arrival times are estimates from distance and speed, not airline schedules. This is not for navigation.

## Live backend

`backend/` is a small Cloudflare Pages worker that refreshes the flight on screen as often as every 15 seconds, slowing down as its daily allowance runs low. It needs a free key from adsb.lol's [request form](https://www.adsb.lol/request), kept as a secret on Cloudflare. Their anonymous keys are refused through Cloudflare. Without one, the site uses the published file.

    cd backend
    npx wrangler pages secret put ADSB_KEY --project-name flight-tracker-live
    npx wrangler pages deploy --branch main

To host your own, put its address into `const LIVE` in `index.html` and your site's address into `ALLOWED` in `backend/public/_worker.js`.

## Run it locally

    node scripts/fetch-positions.mjs .
    python3 -m http.server

## Credits

- Positions: [adsb.lol](https://www.adsb.lol/), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The published `data.json` is a filtered copy under the same licence.
- Aircraft type names: [tar1090-db](https://github.com/wiedehopf/tar1090-db).
- Routes and airports: [Virtual Radar Server standing data](https://github.com/vradarserver/standing-data), CC0. Missing routes are looked up one at a time at [adsbdb](https://www.adsbdb.com/).
- Runways: [OurAirports](https://ourairports.com/data/), public domain.
- Satellite imagery: [Sentinel-2 cloudless](https://s2maps.eu) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0.
- Buildings and roads: [OpenFreeMap](https://openfreemap.org), © [OpenMapTiles](https://www.openmaptiles.org/), data from [OpenStreetMap](https://www.openstreetmap.org/copyright).
- Terrain: [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) on AWS. City lights: NASA Black Marble.
- Aircraft models: [Flightradar24](https://github.com/Flightradar24/fr24-3d-models) and FlightGear, GPL-2.0, loaded from their repository.
- In the games: weather from [Open-Meteo](https://open-meteo.com/) (CC BY 4.0), place search by [Photon](https://photon.komoot.io/) from komoot, people and their movements from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT, see `games/people/LICENSE`), cars from several makers on Sketchfab (CC BY 4.0, listed in `games/cars/CREDITS.md`).
- 3D: [three.js](https://threejs.org/).
