# Flight tracker

Follow any airline flight in the air right now, from right behind the plane.

**Open it: https://iirickyii.github.io/flight-tracker/**

![The app following a flight](preview.png)

## How it works

- `scripts/fetch-positions.mjs` asks adsb.lol for every airliner it can hear. A GitHub Action runs it about every 10 minutes and publishes the result with the site.
- The page moves each plane forward from its last real position using its real speed, so the countdown keeps running between updates. The line under the countdown says when the plane was last heard.
- Planes go silent over oceans. Their last position is kept for up to 6 hours and moved along the route.
- Routes are looked up one at a time when a flight is opened, then checked against where the plane really is. If they do not agree, the app says so instead of guessing.
- Day, dusk and night follow the real position of the sun.

Arrival times are estimates from distance and speed. This is not for navigation.

## Run it locally

    node scripts/fetch-positions.mjs data.json
    python3 -m http.server

## Credits

- Positions: [adsb.lol](https://www.adsb.lol/), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The published `data.json` is a filtered copy under the same licence.
- Routes: [adsbdb](https://www.adsbdb.com/), route data by David Taylor and Jim Mason. Looked up live, never stored here.
- Imagery: NASA GIBS, Blue Marble and Black Marble.
- 3D: [three.js](https://threejs.org/).
