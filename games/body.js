/* What a body does on top of its movements: it leans into a start, a stop and a bend, gives way to a push and swings back, bends its knees when it lands,
   sets its feet on kerbs and slopes, breathes harder after a run and turns its head to what matters. One layer for the player and for everyone else. */
import * as THREE from 'three';
import { onGlobe, latLon, rad, clamp } from './earth.js';
import { reach, twist } from './limbs.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = new THREE.Quaternion(), ax = V(), fw = V(), up = V(), tmp = V(), T = V();

/* ground(lat, lon): the height people stand on. Returns the state that the game fills in every frame */
export function giveBody(E, me, ground) {
  const s = { h: 0, speed: 0, acc: 0, turn: 0, floor: true, swim: false, look: null, grab: null, tired: 0, pitch: 0, roll: 0, vp: 0, vr: 0, sink: 0, vs: 0, yaw: 0, nod: 0, t: Math.random() * 9, feet: [0, 0], hip: 0, wide: true };
  const B = n => me.bone(n), legs = ['L_', 'R_'].map(k => [B(k + 'Thigh'), B(k + 'Calf'), B(k + 'Foot')]), spine = ['Spine', 'Spine1', 'Spine2'].map(B).filter(Boolean), neck = B('Neck'), head = B('Head'), spring = (x, v, to, k, d, dt) => { v += (k * (to - x) - d * v) * dt; return [x + v * dt, v]; };
  /* a push in the direction the body feels it: x to its left, z ahead, in metres a second */
  s.push = (x, z) => { s.vp += clamp(z * 1.5, -5, 5); s.vr += clamp(-x * 1.5, -5, 5); }; s.land = v => { s.vs -= clamp(v * .42, 0, 3.4); };
  me.layer = dt => {
    dt = Math.min(dt, .05); s.t += dt * (1 + s.tired * 1.6); ax.set(1, 0, 0).applyQuaternion(me.root.quaternion); up.set(0, 1, 0).applyQuaternion(me.root.quaternion); fw.set(0, 0, 1).applyQuaternion(me.root.quaternion);
    const S = me.height / 1.76, lean = s.floor && !s.swim ? clamp(s.acc * .035, -.16, .15) : 0, bend = s.floor && !s.swim ? clamp(s.speed * s.turn * rad / 9.81 * .55, -.16, .16) : 0;
    for (let i = 0; i < 2; i++) { [s.pitch, s.vp] = spring(s.pitch, s.vp, lean, 80, 10.5, dt / 2); [s.roll, s.vr] = spring(s.roll, s.vr, bend, 80, 10.5, dt / 2); [s.sink, s.vs] = spring(s.sink, s.vs, 0, 110, 15, dt / 2); } s.pitch = clamp(s.pitch, -.5, .6); s.roll = clamp(s.roll, -.5, .5); s.sink = clamp(s.sink, -.42, .05);
    me.body.rotation.set(s.pitch * .5, 0, s.roll * .5); me.root.updateMatrixWorld(true);
    /* feet: the movement knows only flat ground, so each foot is lifted or lowered by what the ground does under it */
    const feet = legs.map(l => l[2].getWorldPosition(V())), dh = [0, 0], tilt = [null, null]; if (s.floor && !s.swim && s.wide) for (let i = 0; i < 2; i++) { const w = tmp.copy(feet[i]).add(E.origin), [la, lo] = latLon(w), g = ground(la, lo); dh[i] = clamp(g - s.h, -.32, .32); if (Math.abs(g - s.h) > .5) dh[i] = 0; tilt[i] = [la, lo, g]; }
    const k = Math.min(1, dt * 14); for (let i = 0; i < 2; i++) s.feet[i] += (dh[i] - s.feet[i]) * k; const low = Math.min(s.feet[0], s.feet[1], 0); s.hip += (low - s.hip) * k; const down = s.hip + s.sink;
    if (Math.abs(down) > .004 || Math.abs(s.feet[0]) > .004 || Math.abs(s.feet[1]) > .004) { const b0 = me.bones[0]; T.setFromMatrixPosition(b0.matrixWorld).addScaledVector(up, down); b0.position.copy(b0.parent.worldToLocal(T)); b0.updateMatrixWorld(true); legs.forEach((l, i) => { reach(l[0], l[1], l[2], feet[i].addScaledVector(up, s.feet[i]), tmp.copy(fw).addScaledVector(ax, i ? -.12 : .12)); }); }
    /* the sole follows the slope while the foot is down */
    if (tilt[0]) legs.forEach((l, i) => { const [la, lo, g] = tilt[i], d = .14 / 111195, gn = (ground(la + d, lo) - g) / .14, ge = (ground(la, lo + d / Math.cos(la * rad)) - g) / .14; if (Math.abs(gn) + Math.abs(ge) < .02 || Math.abs(gn) > 1 || Math.abs(ge) > 1) return; const u = onGlobe(la, lo), e = V(0, 1, 0).cross(u).normalize(), n = u.clone().cross(e), q = T.copy(u).addScaledVector(e, -ge).addScaledVector(n, -gn).normalize(), off = l[2].getWorldPosition(tmp).add(E.origin).length() - u.multiplyScalar(6371000 + g).length(), hold = clamp(1 - (off - .12 * S) / .1); if (hold > 0) twist(l[2], Q.setFromUnitVectors(up, q).slerp(new THREE.Quaternion(), 1 - hold)); });
    /* the upper body carries the rest of the lean, and breathes */
    const breath = Math.sin(s.t * 1.7) * (.006 + s.tired * .022); for (const b of spine) { twist(b, Q.setFromAxisAngle(ax, s.pitch * .28 - s.sink * .35 - breath)); twist(b, Q.setFromAxisAngle(fw, s.roll * .22)); }
    /* both hands on what is being carried */
    if (s.grab) ['L_', 'R_'].forEach((k, i) => reach(B(k + 'UpperArm'), B(k + 'Forearm'), B(k + 'Hand'), T.copy(s.grab[i]).sub(E.origin).clone(), tmp.copy(ax).multiplyScalar(i ? -.8 : .8).addScaledVector(up, -.8).clone()));
    /* the head */
    let yaw = 0, nod = -s.pitch * .5; if (s.look && head) { head.getWorldPosition(tmp); T.copy(s.look).sub(E.origin).sub(tmp); const z = T.dot(fw), x = T.dot(ax), y = T.dot(up), a = Math.atan2(x, z); if (Math.abs(a) < 1.9) { yaw = clamp(a, -1.15, 1.15); nod += clamp(-Math.atan2(y, Math.hypot(x, z)), -.5, .5); } } s.yaw += (yaw - s.yaw) * Math.min(1, dt * 5); s.nod += (nod - s.nod) * Math.min(1, dt * 6);
    if (neck && head && Math.abs(s.yaw) + Math.abs(s.nod) > .004) { twist(spine[spine.length - 1], Q.setFromAxisAngle(up, s.yaw * .16)); twist(neck, Q.setFromAxisAngle(up, s.yaw * .34)); twist(head, Q.setFromAxisAngle(up, s.yaw * .5)); twist(head, Q.setFromAxisAngle(tmp.set(1, 0, 0).applyQuaternion(me.root.quaternion).applyAxisAngle(up, s.yaw), s.nod)); }
  }; return s;
}
