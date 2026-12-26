// A flap bag's back, lid and flap are one piece of leather, and leather bends. Here is that piece from where it
// leaves the back to the flap's tip (the sheet), seen from the side:
//   - how it lies when the bag is shut: over a tight fold at the top of the back, level along the lid, over a round
//     fold at the front and straight down the front (sheetProfile);
//   - how it bends when the bag is opened (bendSheet): the flap swings off the front first and the lid follows; the
//     two folds open out into curves instead of turning like hinges; whatever part of it stands out sideways hangs
//     under its own weight, a soft leather further than a firm one, and the flap's free corners a little further
//     than its middle; and where a plate or a loop is fixed to it, it stays flat;
//   - and, in a 3D model, everything that lies on the sheet and goes with it (pliableSheet): the leather and its
//     lining, the cut edge, stitches and bobbles bend with it, and fittings ride on it as the stiff things they are.
//
// Lengths are in cm. From the side, y is up and z out of the front. s is the distance along the sheet from the top
// of the back, and an angle is the way the sheet runs there: π/2 straight up, 0 level and forwards, -π/2 straight
// down. n is how far a point stands off the sheet's outer face.
import * as THREE from 'three';

const ease = (u) => { const c = Math.max(0, Math.min(1, u)); return c * c * (3 - 2 * c); };
const HALF = Math.PI / 2;

// How readily a leather bends, from how far its panels bow (data.js: puff): just under a half for the firmest
// skins, one for tumbled leather, a little more for crochet.
export const softness = (puff) => 0.35 + 21.7 * puff;

// The sheet when the bag is shut. It leaves the back at (y0, z0) going up, turns forwards over a fold of radius r2,
// runs level for `lid`, turns down over a roll of radius r1 and hangs for `flap`.
// Returns its marks along s (L1: the end of the back fold, sA and sB: where the roll begins and ends, S: the tip),
// at(s): [y, z, angle] there, and locate(y, z): [s, n] of the point of the sheet nearest to (y, z).
export function sheetProfile({ y0, z0, r2, lid, r1, flap }) {
  const L1 = r2 * HALF, sA = L1 + lid, sB = sA + r1 * HALF, S = sB + flap;
  const yTop = y0 + r2, zLid = z0 + r2, zA = zLid + lid, yA = yTop - r1, zF = zA + r1;
  const at = (s) => {
    if (s <= 0) return [y0 + s, z0, HALF];
    if (s < L1) { const b = s / r2; return [y0 + r2 * Math.sin(b), zLid - r2 * Math.cos(b), HALF - b]; }
    if (s <= sA) return [yTop, zLid + (s - L1), 0];
    if (s < sB) { const c = (s - sA) / r1; return [yA + r1 * Math.cos(c), zA + r1 * Math.sin(c), -c]; }
    return [yA - (s - sB), zF, -HALF];
  };
  const locate = (y, z) => {
    if (z < zLid) {
      if (y <= y0) return [y - y0, z0 - z]; // below the fold: on the back
      const dy = y - y0, dz = zLid - z;
      return [r2 * Math.atan2(dy, dz), Math.hypot(dy, dz) - r2];
    }
    if (z <= zA) return [L1 + (z - zLid), y - yTop];
    if (y > yA) return [sA + r1 * Math.atan2(z - zA, y - yA), Math.hypot(y - yA, z - zA) - r1];
    return [sB + (yA - y), z - zF];
  };
  return { y0, z0, r2, r1, lid, flap, L1, sA, sB, S, yTop, yA, zA, zF, at, locate };
}

// How the bend is made. All of it is what the sheet does when open; shut, it lies as sheetProfile has it.
export const BEND = {
  hinge: (20 * Math.PI) / 180, // open, the lid leans this far back past upright,
  hingeLong: (10 * Math.PI) / 180, // (a flap far longer than the lid is deep is thrown up to this much further back, to hang clear of the mouth)
  hingeOver: 2, // in a curve this long where the tight fold was
  fold: (38 * Math.PI) / 180, // the roll at the front keeps about this much of its quarter turn (a soft leather more,
  foldSoft: [0.7, 0.5], // as the flap's own weight holds it: this much of it, plus this much for each unit of softness),
  foldLid: 1.6, foldFlap: 2.2, // spread this far into the lid and into the flap
  flapBy: 0.7, lidFrom: 0.15, // the flap has swung out by here on the way open (0 to 1); the lid starts to rise here
  lidSag: 0.5, flapSag: 2.2, // how far a level lid and a level flap of leather of softness 1 hang, in radians
  corners: 1.3, // the flap's free corners hang this many times further than its middle
};

// Where the sheet is sampled: closely round the folds, every 1.5 mm elsewhere, and at the ends of each stiff run.
function sampling(P, stiff) {
  const at = [0], run = (to, n) => { const from = at.at(-1); for (let k = 1; k <= n; k++) at.push(from + ((to - from) * k) / n); };
  run(P.L1, 6);
  run(P.sA, Math.max(8, Math.ceil(P.lid / 0.15)));
  run(P.sB, 10);
  run(P.S, Math.max(8, Math.ceil(P.flap / 0.15)));
  for (const [a, b] of stiff) for (const s of [a, b]) if (s > 0 && s < P.S) at.push(s);
  at.sort((a, b) => a - b);
  return Float64Array.from(at.filter((s, i) => i === 0 || s - at[i - 1] > 1e-6));
}

// The sheet P when the bag is `open` (0 shut to 1 open), of leather of this softness. stiff: runs [s0, s1] along it
// that stay flat (under a loop on the lid, under a plate on the flap). edge: as its free corners hang, not its
// middle (a plate stiffens only the middle of a flap).
// Returns { s, y, z, phi }: where it is and the way it runs at each sample along it, and at(s): [y, z, angle]
// anywhere along it (and straight on past either end).
export function bendSheet(P, open, { soft = 0.75, stiff = [], edge = false } = {}) {
  const s = sampling(P, stiff), n = s.length, y = new Float64Array(n), z = new Float64Array(n), phi = new Float64Array(n);
  const { L1, sA, sB, S, lid, flap } = P, L3 = sB - sA;
  const wF = ease(open / BEND.flapBy), wH = ease((open - BEND.lidFrom) / (1 - BEND.lidFrom)), lifted = ease(open / 0.25);
  const onLid = stiff.filter((r) => r[0] < sA), onFlap = stiff.filter((r) => r[0] >= sA);
  // the curves that take the folds' places keep clear of what is fixed to the sheet
  const over = Math.max(L1, Math.min(BEND.hingeOver, L1 + 0.45 * lid, ...onLid.map((r) => r[0] - 0.05)));
  const intoLid = Math.max(0, Math.min(BEND.foldLid, 0.4 * lid, ...onLid.map((r) => sA - r[1] - 0.05))) * wH; // (the lid lies on the bag until it lifts)
  const intoFlap = Math.max(0, Math.min(BEND.foldFlap, 0.5 * flap, ...onFlap.map((r) => r[0] - sB - 0.05)));
  const bump = (v, a, b) => (v > a && v < b ? (1 - Math.cos((2 * Math.PI * (v - a)) / (b - a))) / (b - a) : 0);
  const free = (v, runs) => !runs.some((r) => v > r[0] && v < r[1]);
  const kept = BEND.fold * (BEND.foldSoft[0] + BEND.foldSoft[1] * soft), back = BEND.hinge + BEND.hingeLong * ease((flap - 3 * lid) / (4 * lid));
  const sagL = (wH * BEND.lidSag * soft) / lid, sagF = (lifted * BEND.flapSag * soft * (edge ? BEND.corners : 1)) / flap;
  // how sharply it turns at v along it, running at angle a there
  const turn = (v, a) => {
    let k = wH * back * bump(v, 0, over) - wF * kept * bump(v, sA - intoLid, sB + intoFlap);
    if (v < L1) k -= ((1 - wH) * HALF) / L1;
    else if (v < sA) { if (free(v, onLid)) k -= sagL * Math.cos(a); }
    else if (v < sB) k -= ((1 - wF) * HALF) / L3;
    else if (edge || free(v, onFlap)) k -= sagF * Math.pow((S - v) / flap, 1.5) * Math.cos(a);
    return k;
  };
  y[0] = P.y0; z[0] = P.z0; phi[0] = HALF;
  for (let i = 0; i < n - 1; i++) {
    const h = s[i + 1] - s[i], m = s[i] + h / 2, k = turn(m, phi[i] + (turn(m, phi[i]) * h) / 2), d = k * h;
    // each step is an arc of a circle: as long as the step along it, and so a chord a little shorter
    const c = Math.abs(d) < 1e-9 ? h : (h * Math.sin(d / 2)) / (d / 2), mid = phi[i] + d / 2;
    phi[i + 1] = phi[i] + d;
    y[i + 1] = y[i] + c * Math.sin(mid);
    z[i + 1] = z[i] + c * Math.cos(mid);
  }
  const at = (v) => {
    if (v <= 0) return [P.y0 + v, P.z0, HALF];
    if (v >= S) return [y[n - 1] + (v - S) * Math.sin(phi[n - 1]), z[n - 1] + (v - S) * Math.cos(phi[n - 1]), phi[n - 1]];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const md = (lo + hi) >> 1; if (s[md] <= v) lo = md; else hi = md; }
    const h = v - s[lo], d = ((phi[lo + 1] - phi[lo]) * h) / (s[lo + 1] - s[lo]), c = Math.abs(d) < 1e-9 ? h : (h * Math.sin(d / 2)) / (d / 2), mid = phi[lo] + d / 2;
    return [y[lo] + c * Math.sin(mid), z[lo] + c * Math.cos(mid), phi[lo] + d];
  };
  return { s, y, z, phi, at };
}

// Where the sheet's grid has its rows, as distances along it from the back to the tip: no more than `cell` apart, and
// closer where it bends most (over the two folds as it lies shut, and beside them, where it curves when it opens).
// `at`: rows wanted at these distances too (the heights of the points of the flap's outline, so the grid's edge runs
// through them and follows rounded corners exactly).
export function sheetRows(P, cell = 0.45, at = []) {
  const { L1, sA, sB, S } = P;
  const stepAt = (s) => Math.min(
    cell,
    s < L1 ? L1 / 6 : s < L1 + 0.5 ? 0.08 : s < L1 + 2.5 ? 0.15 : cell,
    s < sA - 1.7 ? cell : s < sA ? 0.25 : s < sB ? (sB - sA) / 8 : s < sB + 2.3 ? 0.25 : cell,
  );
  const marks = [...new Set([0, L1, L1 + 0.5, L1 + 2.5, sA - 1.7, sA, sB, sB + 2.3, S].filter((s) => s >= 0 && s <= S))].sort((a, b) => a - b), all = [0];
  for (let i = 1; i < marks.length; i++) {
    const a = marks[i - 1], b = marks[i], n = Math.max(1, Math.ceil((b - a) / stepAt((a + b) / 2) - 1e-9));
    for (let k = 1; k <= n; k++) all.push(a + ((b - a) * k) / n);
  }
  for (const s of at) if (s > 0 && s < S) all.push(s);
  all.sort((a, b) => a - b);
  const rows = [0];
  for (const s of all) if (s - rows.at(-1) > 0.02) rows.push(s);
  rows[rows.length - 1] = S;
  return rows;
}

// The sheet as a mesh: a row across it at each distance of `rows`, from span(s)[0] to span(s)[1] in nx steps, each
// point put by at(x, s) => [x, y, z] and given the leather's own centimetres uvOf(x, s) => [u, v]. It faces out of
// the bag: up from the lid, forwards from the flap.
export function sheetGeometry(rows, nx, span, at, uvOf) {
  const pos = [], uv = [], idx = [], w = nx + 1;
  for (const s of rows) {
    const [lo, hi] = span(s);
    for (let i = 0; i <= nx; i++) { const x = lo + ((hi - lo) * i) / nx; pos.push(...at(x, s)); uv.push(...uvOf(x, s)); }
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < nx; i++) {
    const a = j * w + i, c = a + w + 1;
    idx.push(a, c, a + 1, a, a + w, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// The sheet in a 3D model whose x runs across the bag. `group` holds everything that goes with the sheet, built
// where it is when the bag is shut:
//   - a mesh added to the group bends with the sheet, point by point (the leather, its lining, an edge, a decal);
//   - an instanced mesh added to it (stitches, bobbles) keeps each of its shapes whole and moves it with the spot of
//     leather it stands on;
//   - a fitting does not bend: rider(y, z, x) is a group of its own for it, which rides on the spot of the sheet
//     nearest (y, z) from the side, x across (hang: it keeps hanging straight down, as a charm does); and
//     stiffen(s0, s1, halfWidth) keeps the leather flat under it, from s0 to s1 along the sheet. A fitting on the
//     flap that is given a half width keeps the flap from curling at its corners across that width.
// half: half the sheet's width, where its free corners are. Call settle() once everything is in place, then pose(v)
// to bend it all for a bag that far open.
export function pliableSheet(P, { soft, half }) {
  const group = new THREE.Group(), stiff = [], opts = { soft, stiff };
  let flat = 0, grid = null, last = 0, soft3 = [], many = [], fixed = [], bent = false;
  const stiffen = (s0, s1, halfWidth = 0) => {
    const a = Math.max(0.02, Math.min(s0, s1)), b = Math.min(P.S, Math.max(s0, s1));
    if (!(b > a)) return;
    stiff.push([a, b]);
    if (a >= P.sA) flat = Math.min(half, Math.max(flat, halfWidth));
  };
  // how much of the corners' droop the leather takes at x across: none down the middle, all of it at the corners
  const side = (x) => (half - flat > 1e-6 ? Math.max(0, Math.min(1, (Math.abs(x) - flat) / (half - flat))) ** 2 : 0);
  // which step of the sampling s lies in, and how far through it (before the start: none; past the tip: straight on)
  const stepOf = (s) => {
    if (!(s > 0)) return [-1, 0];
    let lo = 0, hi = grid.length - 1;
    while (hi - lo > 1) { const md = (lo + hi) >> 1; if (grid[md] <= s) lo = md; else hi = md; }
    lo = Math.min(lo, last);
    return [lo, (s - grid[lo]) / (grid[lo + 1] - grid[lo])];
  };
  const rider = (y, z, x = 0, { hang = false } = {}) => {
    const g = new THREE.Group();
    g.userData.ride = { s: Math.max(0, Math.min(P.S, P.locate(y, z)[0])), x, hang };
    group.add(g);
    return g;
  };
  // where each point is on the sheet when shut: its step and how far through it, how far off the face, how much
  // of the corners' droop it takes, and the way the sheet runs there
  const place = (count, xyz) => {
    const step = new Int16Array(count), frac = new Float32Array(count), off = new Float32Array(count), w = new Float32Array(count), run = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const [x, y, z] = xyz(i), [s, n] = P.locate(y, z), [k, f] = stepOf(s);
      step[i] = k; frac[i] = f; off[i] = n; w[i] = side(x); run[i] = P.at(s)[2];
    }
    return { step, frac, off, w, run };
  };
  const settle = () => {
    grid = bendSheet(P, 0, opts).s;
    last = grid.length - 2;
    soft3 = []; many = []; fixed = []; bent = false;
    const seen = new Set();
    for (const o of group.children) {
      if (o.userData.ride) {
        const { s, x, hang } = o.userData.ride, [k, f] = stepOf(s), [y0, z0, run] = P.at(s);
        fixed.push({ o, p0: o.position.clone(), q0: o.quaternion.clone(), k, f, w: side(x), y0, z0, run, hang });
      } else if (o.isInstancedMesh) {
        const m0 = Float32Array.from(o.instanceMatrix.array), box = o.geometry.boundingBox;
        let top = -Infinity;
        for (let i = 0; i < o.count; i++) top = Math.max(top, m0[16 * i + 12]);
        many.push({ o, m0, pad: box ? Math.max(0.05, box.max.x - top) : 0.3, box0: box && box.clone(), ...place(o.count, (i) => [m0[16 * i + 12], m0[16 * i + 13], m0[16 * i + 14]]) });
      } else if (o.isMesh && !seen.has(o.geometry)) {
        seen.add(o.geometry);
        const g = o.geometry, p = g.attributes.position, nm = g.attributes.normal;
        g.computeBoundingBox();
        g.computeBoundingSphere();
        soft3.push({ g, p0: Float32Array.from(p.array), n0: nm ? Float32Array.from(nm.array) : null, box0: g.boundingBox.clone(), ball0: g.boundingSphere.clone(), ...place(p.count, (i) => [p.getX(i), p.getY(i), p.getZ(i)]) });
      }
    }
  };
  const pose = (open) => {
    if (!grid) return;
    if (!(open > 0)) {
      if (!bent) return;
      bent = false;
      for (const { g, p0, n0, box0, ball0 } of soft3) {
        g.attributes.position.array.set(p0); g.attributes.position.needsUpdate = true;
        if (n0) { g.attributes.normal.array.set(n0); g.attributes.normal.needsUpdate = true; }
        g.boundingBox.copy(box0); g.boundingSphere.copy(ball0);
      }
      for (const { o, m0, box0 } of many) {
        o.instanceMatrix.array.set(m0); o.instanceMatrix.needsUpdate = true;
        if (box0) { o.geometry.boundingBox = box0.clone(); o.geometry.boundingSphere = box0.getBoundingSphere(new THREE.Sphere()); }
      }
      for (const { o, p0, q0 } of fixed) { o.position.copy(p0); o.quaternion.copy(q0); }
      return;
    }
    bent = true;
    const A = bendSheet(P, open, opts), B = bendSheet(P, open, { ...opts, edge: true });
    // the spot of the sheet at step k, f through it, taking w of the corners' droop: sets Y, Z and the angle RUN
    let Y = 0, Z = 0, RUN = 0;
    const spot = (k, f, w) => {
      const ya = A.y[k] + (A.y[k + 1] - A.y[k]) * f, za = A.z[k] + (A.z[k + 1] - A.z[k]) * f, ra = A.phi[k] + (A.phi[k + 1] - A.phi[k]) * f;
      Y = ya + (B.y[k] + (B.y[k + 1] - B.y[k]) * f - ya) * w;
      Z = za + (B.z[k] + (B.z[k + 1] - B.z[k]) * f - za) * w;
      RUN = ra + (B.phi[k] + (B.phi[k + 1] - B.phi[k]) * f - ra) * w;
    };
    for (const { g, p0, n0, step, frac, off, w, run } of soft3) {
      const p = g.attributes.position.array, nm = n0 && g.attributes.normal.array;
      for (let i = 0, j = 0; i < step.length; i++, j += 3) {
        if (step[i] < 0) continue;
        spot(step[i], frac[i], w[i]);
        p[j + 1] = Y + off[i] * Math.cos(RUN);
        p[j + 2] = Z - off[i] * Math.sin(RUN);
        if (nm) { const d = RUN - run[i], c = Math.cos(d), sn = Math.sin(d); nm[j + 1] = n0[j + 2] * sn + n0[j + 1] * c; nm[j + 2] = n0[j + 2] * c - n0[j + 1] * sn; }
      }
      g.attributes.position.needsUpdate = true;
      if (nm) g.attributes.normal.needsUpdate = true;
      g.computeBoundingBox();
      g.computeBoundingSphere();
    }
    const box = new THREE.Box3(), at = new THREE.Vector3();
    for (const { o, m0, pad, step, frac, off, w, run } of many) {
      const m = o.instanceMatrix.array;
      box.makeEmpty();
      for (let i = 0, j = 0; i < step.length; i++, j += 16) {
        if (step[i] >= 0) {
          spot(step[i], frac[i], w[i]);
          const d = RUN - run[i], c = Math.cos(d), sn = Math.sin(d);
          for (let q = j; q < j + 12; q += 4) { m[q + 1] = m0[q + 2] * sn + m0[q + 1] * c; m[q + 2] = m0[q + 2] * c - m0[q + 1] * sn; }
          m[j + 13] = Y + off[i] * Math.cos(RUN);
          m[j + 14] = Z - off[i] * Math.sin(RUN);
        }
        box.expandByPoint(at.set(m[j + 12], m[j + 13], m[j + 14]));
      }
      o.instanceMatrix.needsUpdate = true;
      box.expandByScalar(pad);
      o.geometry.boundingBox = box.clone();
      o.geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    }
    const qx = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
    for (const { o, p0, q0, k, f, w, y0, z0, run, hang } of fixed) {
      if (k < 0) continue;
      spot(k, f, w);
      const d = RUN - run, c = Math.cos(d), sn = Math.sin(d), dy = p0.y - y0, dz = p0.z - z0;
      o.position.set(p0.x, Y + dz * sn + dy * c, Z + dz * c - dy * sn);
      if (!hang) o.quaternion.copy(qx.setFromAxisAngle(X, -d)).multiply(q0);
    }
  };
  return { group, rider, stiffen, settle, pose, profile: P };
}
