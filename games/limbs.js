/* Turning bones so that a hand or a foot arrives at a place in the world. Works for any skeleton: it only looks at where the joints are. */
import * as THREE from 'three';
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), T = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3(), K = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), G = new THREE.Quaternion(), I = new THREE.Quaternion();
/* turns a bone by q, a turn given in world space */
export function twist(bone, q) { /* the turns of a recorded movement are not exactly of length 1; without evening that out, a pedalling leg grows with every frame */ bone.parent.getWorldQuaternion(G).normalize(); I.copy(G).invert(); bone.quaternion.premultiply(G).premultiply(q).premultiply(I).normalize(); bone.updateMatrixWorld(true); }
const place = (o, v) => v.setFromMatrixPosition(o.matrixWorld);
/* upper, lower, end: hip, knee, foot or shoulder, elbow, hand. pole: the way the middle joint points. All in world space; the matrices must be up to date */
export function reach(upper, lower, end, target, pole, much = 1) {
  place(upper, A); place(lower, B); place(end, C); const l1 = A.distanceTo(B), l2 = B.distanceTo(C); T.copy(C).lerp(target, much); D.subVectors(T, A); const far = Math.min(l1 + l2 - .002, Math.max(Math.abs(l1 - l2) + .01, D.length())); D.normalize(); T.copy(A).addScaledVector(D, far);
  P.copy(pole).addScaledVector(D, -pole.dot(D)); if (P.lengthSq() < 1e-6) P.subVectors(B, A).addScaledVector(D, -U.subVectors(B, A).dot(D)); P.normalize(); const c = Math.min(1, Math.max(-1, (l1 * l1 + far * far - l2 * l2) / (2 * l1 * far))); K.copy(A).addScaledVector(D, l1 * c).addScaledVector(P, l1 * Math.sqrt(1 - c * c));
  twist(upper, Q.setFromUnitVectors(U.subVectors(B, A).normalize(), W.subVectors(K, A).normalize())); place(lower, B); place(end, C); twist(lower, Q.setFromUnitVectors(U.subVectors(C, B).normalize(), W.subVectors(T, B).normalize()));
}
