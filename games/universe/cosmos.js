/* How the universe grows, with the numbers of the Planck satellite. Distances are the ones of today: how far away a thing is now, not when its light left */
import { COSMOS, C } from './facts.js';
const { H0, matter, dark, light } = COSMOS, MPC_LY = 3.261563777e6, E = z => Math.sqrt(light * (1 + z) ** 4 + matter * (1 + z) ** 3 + dark), GYR = 977.792 / H0;   /* one over the speed of growth, in billions of years */
/* sums over ln(1 + z), once, up to the oldest light */
const N = 4000, TOP = Math.log(1091), far = new Float64Array(N + 1), ago = new Float64Array(N + 1); for (let i = 1; i <= N; i++) { const h = TOP / N, f = x => { const z = Math.exp(x) - 1; return [(1 + z) / E(z), 1 / E(z)]; }, a = f((i - 1) * h), m = f((i - .5) * h), b = f(i * h); far[i] = far[i - 1] + h / 6 * (a[0] + 4 * m[0] + b[0]); ago[i] = ago[i - 1] + h / 6 * (a[1] + 4 * m[1] + b[1]); }
/* ly: how far away it is now. Gives how much its light was stretched, how long that was on its way (billions of years), how fast it moves away now (km/s) and how far it was when the light left */
export function seen(ly) { const x = ly / MPC_LY * H0 / C; let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; if (far[m] <= x) a = m; else b = m; } const k = Math.min(1, (x - far[a]) / (far[b] - far[a])), z = Math.exp((a + k) * TOP / N) - 1; return { z, ago: (ago[a] + (ago[b] - ago[a]) * k) * GYR, away: ly / MPC_LY * H0, then: ly / (1 + z) }; }
export const oldest = far[N] * C / H0 * MPC_LY;   /* how far away the oldest light started, in light years of today */

