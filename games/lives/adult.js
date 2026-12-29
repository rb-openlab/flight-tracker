/* What the adult stories (grown.js, close.js) are written with. E makes a question that only comes up with "Adult stories" on and from 18; N makes something to do, by the same rule. */
export const E = (id, a, w, t, c, o = {}) => ({ id, a: [Math.max(18, a[0]), a[1]], w, t, c, grown: true, ...o });
export const N = (tab, name, note, can, run, every = 1) => ({ tab, name, note, can: (G, x) => G.adult && !G.P.jail && can(G, x), run, every });
/* the person you are with, and only a grown one */
export const love = G => { const L = G.love(); return L && L.age >= 18 ? L : null; };
export const T = G => G.P.tale ??= {}, near = (k, v) => { if (k) k.bond = Math.min(100, Math.max(0, k.bond + v)); }, relax = (G, v) => { G.P.stress = Math.max(0, G.P.stress - v); };
export const risk = (G, q) => { if (G.chance(q)) G.sick('an infection you would rather not discuss'); };
/* somebody who belongs to one story and keeps their name in it. Who it is follows who you love */
export const who = (G, k) => { const t = T(G); if (!t['w_' + k]) { const l = G.P.loves ?? (G.P.sex === 'f' ? 'm' : 'f'), s = l.length > 1 ? G.one(['f', 'm']) : l; let n = G.name(s); for (let i = 0; i < 9 && (n === love(G)?.first || n === G.P.first); i++) n = G.name(s); t['w_' + k] = { n, s }; } return t['w_' + k]; };
const f = x => (x.s ?? x.sex) === 'f'; export const he = x => f(x) ? 'she' : 'he', him = x => f(x) ? 'her' : 'him', his = x => f(x) ? 'her' : 'his', He = x => f(x) ? 'She' : 'He', His = x => f(x) ? 'Her' : 'His';
