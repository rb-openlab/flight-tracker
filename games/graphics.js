/* How rich the picture is. Everything is on at its highest; there is nothing to switch. If a device cannot hold 60 pictures a second, earth.js eases off step by step on its own and comes back when it can.
   scale 0: the size of the picture follows the device. aa 5: TXAA, 4 and 2: MSAA. gi 2: path traced, 1: ray traced. soft 2: shadows that get softer with distance. */
const small = Math.min(innerWidth, innerHeight) < 600;
const BEST = { scale: 0, aa: 4, aniso: 16, far: 1.5, ao: 2, gi: 2, refl: 2, shafts: 2, shadow: 4096, soft: 2, contact: 1, reach: 1.5, crowd: 1.5, grass: 1.6, bits: 2, skin: 1, bloom: 1, flare: 1, dof: 1, blur: .5, hold: 0 };
/* a phone has a smaller picture and less room for heat */
const PHONE = { aa: 2, aniso: 8, far: 1, ao: 1, gi: 1, refl: 1, shafts: 1, shadow: 2048, reach: 1, crowd: 1, grass: 1, bits: 1, blur: 0 };
const value = { ...BEST, ...(small ? PHONE : {}) };
/* for tests: ?gfx=gi:0,refl:0. hold: 1 never eases off */
for (const s of new URLSearchParams(location.search).get('gfx')?.split(',') ?? []) { const [k, v] = s.split(':'); if (k in value && Number.isFinite(+v)) value[k] = +v; }
export const get = k => value[k];
export const set = (k, v) => { value[k] = v; };
