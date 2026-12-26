// How a soft bag settles when it stands empty. A bag is built as it is cut and sewn: straight edges, square
// corners. Firm leather stands like that. Soft leather gives: the top edge of an open bag dips between its corners,
// its mouth parts a little, its gussets fold in towards the top, a bucket's rim sinks between the ends of its strap
// and narrows to an oval, and a free edge wanders. So the whole bag settles in one smooth move, which takes every
// point of it (leather, lining, edge paint, stitches, fittings) to where it comes to rest: nothing is torn from
// what it is sewn to, and the base, which stands on the table, stays where it is.
import * as THREE from 'three';

// How much a leather gives, and how far a bag made of it settles. A leather gives from softness `from`
// (pliable.js), all of it `over` softer than that (tumbled leather, at the usual thickness: 1), never more than
// `most`; thin leather more and thick less, as 1.6 mm is to its thickness, within `thin`. What gives 1 settles by:
//   sag      the top edge dips at its middle, this share of the bag's height (and no more than sagWide of its width)
//   mouth    the mouth's long edges part at their middle, this share of the width (no more than mouthDeep of the depth)
//   belly    the panels stand out low down, this share of the height (no more than bellyDeep of the depth)
//   tuck     the gusset folds in at the top, this share of the depth (no more than tuckWide of the width, tuckHigh
//            of the height)
//   wander   a free edge wanders this many cm (no more than wanderWide of the width, wanderDeep of the depth), in
//            waves `wave` cm long
//   rimSag   a bucket's rim sinks at the front and the back, this share of its height (no more than rimSagWide
//            of its width)
//   oval     and its mouth narrows front to back, and widens across, by this share of its radius (no more than
//            ovalHigh of its height)
export const GIVE = {
  from: 0.6, over: 0.401, most: 1.25, thin: [0.55, 1.45],
  sag: 0.028, sagWide: 0.05,
  mouth: 0.03, mouthDeep: 0.12,
  belly: 0.012, bellyDeep: 0.1,
  tuck: 0.1, tuckWide: 0.06, tuckHigh: 0.15,
  wander: 0.22, wanderWide: 0.02, wanderDeep: 0.04, wave: 11,
  rimSag: 0.035, rimSagWide: 0.04,
  oval: 0.06, ovalHigh: 0.12,
};
// How much a leather of this softness gives at this thickness (mm; none for yarn, whose thickness is not a leather's).
export function slackOf(soft, thick = 1.6) {
  const base = (soft - GIVE.from) / GIVE.over;
  if (!(base > 0)) return 0;
  return Math.min(GIVE.most, base * (thick ? Math.max(GIVE.thin[0], Math.min(GIVE.thin[1], 1.6 / thick)) : 1));
}

const step = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const TAU = 2 * Math.PI;
// The move is worked out four times for every point of a bag, at every rebuild, so its waves are made cheaply.
// The sine of t turns (one wave for every 1 of t), right to a few millionths: folded onto a quarter turn either
// side of nought, and summed from its own series there.
const sine = (t) => {
  let x = t - Math.floor(t + 0.5);
  if (x > 0.25) x = 0.5 - x; else if (x < -0.25) x = -0.5 - x;
  const y = TAU * x, yy = y * y;
  return y * (1 + yy * (-1 / 6 + yy * (1 / 120 + yy * (-1 / 5040 + yy / 362880))));
};
// how an edge wanders t waves along it: two waves of lengths that do not come round together across a bag
const rip = (t) => 0.6 * sine(t + 1.1 / TAU) + 0.4 * sine(1.73 * t + 4.2 / TAU);
// the same two waves round a rim, three and five to the round, as sums of their sine and cosine there
const C3 = 0.6 * Math.cos(1.1), S3 = 0.6 * Math.sin(1.1), C5 = 0.4 * Math.cos(4.2), S5 = 0.4 * Math.sin(4.2);

// The move for a bag W wide at its base and Wt at its top, H high and D deep (round: a bucket, W and Wt across),
// made of what gives `slack` (its gussets of what gives `sides`):
// { at(x, y, z, out) → where the point (x, y, z) of the bag as built comes to rest, mid: the middle of the bag }.
// Nothing for a bag that does not give. x runs across the bag, y up from the table, z from the back to the front.
export function slouch({ round = false, W, Wt = W, H, D = 0, slack, sides = slack }) {
  if (!(Math.max(slack, round ? 0 : sides) > 0.03) || !(H > 0)) return null;
  const halfAt = (y) => (W + ((Wt - W) * y) / H) / 2, long = GIVE.wave;
  if (round) {
    const S = slack * Math.min(GIVE.rimSag * H, GIVE.rimSagWide * Wt), O = slack * Math.min((GIVE.oval * Wt) / 2, GIVE.ovalHigh * H), A = slack * Math.min(GIVE.wander, GIVE.wanderWide * Wt);
    const at = (x, y, z, out = [0, 0, 0]) => {
      out[0] = x; out[1] = y; out[2] = z;
      if (!(y > 0)) return out;
      // (what is above the rim goes with the rim under it)
      const yc = y < H ? y : H, v = yc / H, R = halfAt(yc), X = x / R, Z = z / R, k = v * v * (3 - 2 * v), rr = X * X + Z * Z, k4 = step((v - 0.45) / 0.55);
      out[1] = y - S * Z * Z * k;
      let dx = O * X * k, dz = -O * Z * k;
      if (k4 > 0 && rr > 1e-12) {
        // the rim wanders in and out as it goes round: in whole waves, so it joins up. s, c: the sine and cosine
        // of how far round the point is, from the front; three and five times that angle by their own sums
        const ir = 1 / Math.sqrt(rr), s = X * ir, c = Z * ir, ss = s * s, cc = c * c;
        const round3 = s * (3 - 4 * ss) * C3 + c * (4 * cc - 3) * S3, round5 = s * (5 - 20 * ss + 16 * ss * ss) * C5 + c * (5 - 20 * cc + 16 * cc * cc) * S5;
        const dr = A * k4 * (rr < 1 ? rr : 1) * (round3 + round5) * ir;
        dx += dr * X; dz += dr * Z;
      }
      out[0] = x + dx; out[2] = z + dz;
      return out;
    };
    return { at, slack, mid: [0, H / 2, 0] };
  }
  const h = D / 2, wide = Math.min(W, Wt);
  const S = slack * Math.min(GIVE.sag * H, GIVE.sagWide * Wt), L = slack * Math.min(GIVE.mouth * Wt, GIVE.mouthDeep * D), B = slack * Math.min(GIVE.belly * H, GIVE.bellyDeep * D);
  const T = sides * Math.min(GIVE.tuck * D, GIVE.tuckWide * wide, GIVE.tuckHigh * H), A = slack * Math.min(GIVE.wander, GIVE.wanderWide * Wt, GIVE.wanderDeep * D);
  const at = (x, y, z, out = [0, 0, 0]) => {
    out[0] = x; out[1] = y; out[2] = z;
    if (!(y > 0) || !(h > 0)) return out;
    // (what is above the top edge goes with the edge under it)
    const yc = y < H ? y : H, v = yc / H, u = x / halfAt(yc), w = z / h, uu = u * u, ww = w * w;
    if (uu < 1) {
      // between the side seams: the edge dips, the mouth parts and the panels stand out low down, all most at the
      // middle and not at all at the seams, which they leave at a slope, as a line hung between two points does
      // (a seam is a fold, and holds no panel flat); what lies outside a panel (its bow, a handle on it) goes with it
      const b = 1 - uu, k = v * v * (3 - 2 * v), side = w > 1 ? 1 : w < -1 ? -1 : w, k4 = step((v - 0.45) / 0.55);
      let dz = (L * k + B * 6.75 * v * (1 - v) * (1 - v)) * side;
      // and towards the free top edge the front and the back wander, each its own way
      if (k4 > 0 && w !== 0) dz += A * k4 * (ww < 1 ? ww * (3 - 2 * Math.abs(w)) : 1) * (w > 0 ? rip(x / long) : -rip(x / long + 3.7));
      out[1] = y - S * b * k;
      out[2] = z + dz * b;
    }
    if (ww < 1 && T > 0) {
      // between the front and the back: the gusset folds in along the middle of its depth, more the higher up,
      // leaving the seams it is held by at a slope
      const k3 = step((v - 0.2) / 0.8);
      if (k3 > 0) out[0] = x - (x > 0 ? 1 : -1) * T * (1 - ww) * step(Math.abs(u) / 0.85) * k3;
    }
    return out;
  };
  return { at, slack, mid: [0, H / 2, 0] };
}

const asBuilt = (o) => o.position.x === 0 && o.position.y === 0 && o.position.z === 0 && o.quaternion.x === 0 && o.quaternion.y === 0 && o.quaternion.z === 0 && o.scale.x === 1 && o.scale.y === 1 && o.scale.z === 1;

// Make the move `warp` on a built bag: everything in `group`, once.
//   a piece of leather (a shape that lies as it was built, with no turn or shift of its own) goes point by point,
//     and the way it faces with it; its skins, which share the one shape, go once
//   stitches and bobbles (one piece drawn many times) go one by one, each carried whole
//   a fitting (anything set in its place by a shift or a turn of its own) is carried whole to where the spot it
//     stands on goes, and turned as the leather there turns: metal does not bend
//   a hinge (userData.hinge = { feet: the two points it is held at }) is set on the line between its feet as they
//     settle; what turns on it lies in the bag's own coordinates, and settles like everything else
export function slump(group, warp) {
  const at = warp.at, a = [0, 0, 0], bx = [0, 0, 0], by = [0, 0, 0], bz = [0, 0, 0], h = 1e-3;
  const J = new Float64Array(9), R = new Float64Array(9), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3();
  // how the move changes from (x, y, z) to its neighbours (J, row by row), found by trying; a is where the point goes.
  // The neighbours tried lie towards the middle of the bag: at a seam, the base or a top edge, where the move
  // changes its slope, that is the side the panel's own leather is on.
  const [cx, cy, cz] = warp.mid || [0, 0, 0];
  const around = (x, y, z) => {
    const hx = x > cx ? -h : h, hy = y > cy ? -h : h, hz = z > cz ? -h : h;
    at(x + hx, y, z, bx); at(x, y + hy, z, by); at(x, y, z + hz, bz);
    for (let r = 0; r < 3; r++) { J[r * 3] = (bx[r] - a[r]) / hx; J[r * 3 + 1] = (by[r] - a[r]) / hy; J[r * 3 + 2] = (bz[r] - a[r]) / hz; }
  };
  // the turn in J, without its stretch (R): each round takes the mean of R and the inverse of R laid on its side
  const turn = () => {
    R.set(J);
    for (let i = 0; i < 6; i++) {
      const r0 = R[0], r1 = R[1], r2 = R[2], r3 = R[3], r4 = R[4], r5 = R[5], r6 = R[6], r7 = R[7], r8 = R[8];
      const c0 = r4 * r8 - r5 * r7, c1 = r5 * r6 - r3 * r8, c2 = r3 * r7 - r4 * r6, d = 2 * (r0 * c0 + r1 * c1 + r2 * c2);
      R[0] = r0 / 2 + c0 / d; R[1] = r1 / 2 + c1 / d; R[2] = r2 / 2 + c2 / d;
      R[3] = r3 / 2 + (r2 * r7 - r1 * r8) / d; R[4] = r4 / 2 + (r0 * r8 - r2 * r6) / d; R[5] = r5 / 2 + (r1 * r6 - r0 * r7) / d;
      R[6] = r6 / 2 + (r1 * r5 - r2 * r4) / d; R[7] = r7 / 2 + (r2 * r3 - r0 * r5) / d; R[8] = r8 / 2 + (r0 * r4 - r1 * r3) / d;
    }
  };
  // A thin tube (the paint on an edge, a seam's welt: a row of small rings, each a hair across) goes point by
  // point, and each ring of it turns as one: the leather turns the same way all round so small a ring, and a bag's
  // beads hold more than half of its points.
  const BEAD = 0.35;
  const soften = (g) => {
    const p = g.attributes.position, n = g.attributes.normal;
    if (!p || !p.isBufferAttribute) return;
    const arr = p.array, na = n && n.isBufferAttribute ? n.array : null, ring = g.type === 'TubeGeometry' && g.parameters.radius <= BEAD ? 3 * (g.parameters.radialSegments + 1) : 3;
    let c0 = 1, c1 = 0, c2 = 0, c3 = 0, c4 = 1, c5 = 0, c6 = 0, c7 = 0, c8 = 1;
    for (let i = 0; i < arr.length; i += 3) {
      const x = arr[i], y = arr[i + 1], z = arr[i + 2];
      at(x, y, z, a);
      if (na) {
        // the way it faces: square to the leather as it now lies (a point on a seam stays, and still turns with
        // the panel it is the edge of)
        if (i % ring === 0) {
          around(x, y, z);
          c0 = J[4] * J[8] - J[5] * J[7]; c1 = J[5] * J[6] - J[3] * J[8]; c2 = J[3] * J[7] - J[4] * J[6];
          c3 = J[2] * J[7] - J[1] * J[8]; c4 = J[0] * J[8] - J[2] * J[6]; c5 = J[1] * J[6] - J[0] * J[7];
          c6 = J[1] * J[5] - J[2] * J[4]; c7 = J[2] * J[3] - J[0] * J[5]; c8 = J[0] * J[4] - J[1] * J[3];
        }
        const nx = na[i], ny = na[i + 1], nz = na[i + 2], mx = c0 * nx + c1 * ny + c2 * nz, my = c3 * nx + c4 * ny + c5 * nz, mz = c6 * nx + c7 * ny + c8 * nz;
        const l = Math.sqrt(mx * mx + my * my + mz * mz) || 1;
        na[i] = mx / l; na[i + 1] = my / l; na[i + 2] = mz / l;
      }
      arr[i] = a[0]; arr[i + 1] = a[1]; arr[i + 2] = a[2];
    }
    p.needsUpdate = true;
    if (na) n.needsUpdate = true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
  };
  const each = (o) => {
    const m = o.instanceMatrix.array, box = o.geometry.boundingBox, fresh = new THREE.Box3();
    // the margin its bounds had round its row
    let top = -Infinity;
    for (let j = 12; j < o.count * 16; j += 16) top = Math.max(top, m[j]);
    for (let j = 0; j < o.count * 16; j += 16) {
      const x = m[j + 12], y = m[j + 13], z = m[j + 14];
      at(x, y, z, a);
      if (!(a[0] === x && a[1] === y && a[2] === z)) {
        around(x, y, z);
        turn();
        for (let c = j; c < j + 12; c += 4) {
          const cx = m[c], cy = m[c + 1], cz = m[c + 2];
          m[c] = R[0] * cx + R[1] * cy + R[2] * cz; m[c + 1] = R[3] * cx + R[4] * cy + R[5] * cz; m[c + 2] = R[6] * cx + R[7] * cy + R[8] * cz;
        }
        m[j + 12] = a[0]; m[j + 13] = a[1]; m[j + 14] = a[2];
      }
      fresh.expandByPoint(v3.set(m[j + 12], m[j + 13], m[j + 14]));
    }
    o.instanceMatrix.needsUpdate = true;
    if (box && o.count) {
      fresh.expandByScalar(Math.max(0.05, box.max.x - top));
      o.geometry.boundingBox = fresh;
      o.geometry.boundingSphere = fresh.getBoundingSphere(new THREE.Sphere());
    }
  };
  const carry = (o) => {
    const p = o.position;
    at(p.x, p.y, p.z, a);
    if (a[0] === p.x && a[1] === p.y && a[2] === p.z) return;
    around(p.x, p.y, p.z);
    turn();
    o.quaternion.premultiply(q.setFromRotationMatrix(m4.set(R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, 0, 0, 0, 1)));
    p.set(a[0], a[1], a[2]);
  };
  const reseat = (outer) => {
    const swing = outer.children[0], inner = swing && swing.children[0], feet = outer.userData.hinge.feet;
    if (!inner) return null;
    if (feet) {
      const A = at(...feet[0]), B = at(...feet[1]), was = new THREE.Vector3(feet[1][0] - feet[0][0], feet[1][1] - feet[0][1], feet[1][2] - feet[0][2]).normalize();
      outer.quaternion.premultiply(q.setFromUnitVectors(was, v3.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize()));
      outer.position.set((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2);
      // what turns on it stays in the bag's own coordinates
      outer.updateMatrix();
      m4.copy(outer.matrix).invert().decompose(inner.position, inner.quaternion, inner.scale);
      outer.userData.hinge.feet = [A, B];
    }
    return inner;
  };
  const done = new Set();
  const visit = (o) => {
    for (const c of o.children) {
      if (c.userData.hinge) { const inner = reseat(c); if (inner) visit(inner); continue; }
      if (!asBuilt(c)) { carry(c); continue; }
      if (c.isInstancedMesh) each(c);
      else if (c.isMesh && !done.has(c.geometry)) { done.add(c.geometry); soften(c.geometry); }
      if (c.children.length) visit(c);
    }
  };
  visit(group);
}
