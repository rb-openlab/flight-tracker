/* Some maps hold only the upper part of a building: the top of a control tower, or floors above an open ground floor. Drawn as they are, they hang in the air.
   This finds the parts that nothing touches. 'fill' brings the walls down to the ground, 'shaft' puts a narrow stem under it. Thin roofs and bridges are left alone. */
export function raised(layer, unit) {
  const out = new Map(), all = []; let any = false;
  for (let i = 0; i < layer.length; i++) { const f = layer.feature(i), p = f.properties; if (f.type !== 3 || p.hide_3d) continue; const low = p.render_min_height ?? 0; if (low > 3) any = true; all.push({ i, f, low, top: p.render_height ?? 6 }); }
  if (!any) return out;
  for (const a of all) a.box = a.f.bbox();
  for (const u of all) {
    if (u.low <= 3 || u.top - u.low < 4) continue; const [l, t, r, b] = u.box, wide = (r - l) * unit, deep = (b - t) * unit, long = Math.max(wide, deep), thin = Math.min(wide, deep); if (thin < 3 || long > thin * 2.6 && u.top - u.low < 12) continue;
    if (all.some(a => a !== u && a.low < u.low && a.top >= u.low - 1.5 && a.box[0] <= r && a.box[2] >= l && a.box[1] <= b && a.box[3] >= t)) continue;
    out.set(u.i, u.low > 15 && long < 32 && u.low > long ? 'shaft' : 'fill');
  }
  return out;
}
/* the stem: the same outline drawn in towards its middle */
export function stem(ring, k = .5) { let x = 0, y = 0; for (const p of ring) { x += p.x / ring.length; y += p.y / ring.length; } return ring.map(p => { const q = p.clone(); q.x = x + (p.x - x) * k; q.y = y + (p.y - y) * k; return q; }); }
