/* Nobody and nothing steps out of thin air: people and cars dissolve into sight, and out of it again. A pattern of dots does it, so nothing has to be sorted or drawn twice.
   Only what is prepared here can fade; everything else keeps its own shaders. */
const DOTS = 'uniform float seen_;\nfloat dots_(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }\n';
/* call it before the shaders are made. Every material below root listens to one number from 0, not there, to 1 */
export function fades(root) {
  if (root.userData.seen) return root; const seen = root.userData.seen = { value: 1 }; root.traverse(o => { for (const m of [o.material].flat()) { if (!m || m.userData.shared || m.userData.seen) continue; m.userData.seen = seen; const f = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = function (s, r) { f.call(this, s, r); s.uniforms.seen_ = seen; s.fragmentShader = DOTS + s.fragmentShader.replace(/void main\(\)\s*\{/, 'void main() {\n  if (seen_ < 1. && dots_(gl_FragCoord.xy) >= seen_) discard;'); }; m.customProgramCacheKey = () => key + '|fades'; } }); return root;
}
const moving = new Map();
export const appear = (root, time = .7) => { const s = root.userData.seen; if (!s) return; s.value = 0; moving.set(root, { s, way: 1 / time }); };
/* done is called when nothing is left to see */
export const vanish = (root, done, time = .5) => { const s = root.userData.seen; if (!s) { done(); return; } moving.set(root, { s, way: -1 / time, done }); };
export function fadeAll(dt) { for (const [root, m] of moving) { m.s.value = Math.min(1, Math.max(0, m.s.value + m.way * dt)); if (m.way > 0 ? m.s.value === 1 : m.s.value === 0) { moving.delete(root); m.done?.(); } } }
