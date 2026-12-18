// Plane geometry for pattern pieces. Points are [x, y] in centimetres, y up.

const EPS = 1e-9;
const DEG = Math.PI / 180;

export const plen = (p, closed) => {
  let L = 0;
  for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  if (closed && p.length > 1) L += Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]);
  return L;
};
// signed area: positive when the points run anticlockwise
export const area = (p) => {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; }
  return a / 2;
};

// Drop points that repeat the one before them (and, on a closed outline, the first point).
export function dedupe(p, closed = true) {
  const out = [];
  for (const q of p) if (!out.length || Math.hypot(q[0] - out.at(-1)[0], q[1] - out.at(-1)[1]) > EPS) out.push(q);
  if (closed) while (out.length > 1 && Math.hypot(out[0][0] - out.at(-1)[0], out[0][1] - out.at(-1)[1]) <= EPS) out.pop();
  return out;
}

// The radius each corner can really have. An arc may use all of an edge whose other
// end is square, but only half of an edge it shares with another rounded corner.
export function fitRadii(pts, radii) {
  const n = pts.length;
  return pts.map((P, i) => {
    const r = radii[i] || 0;
    if (!(r > 0)) return 0;
    const ip = (i - 1 + n) % n, inx = (i + 1) % n, A = pts[ip], B = pts[inx];
    const l1 = Math.hypot(A[0] - P[0], A[1] - P[1]), l2 = Math.hypot(B[0] - P[0], B[1] - P[1]);
    if (!l1 || !l2) return 0;
    const cos = ((A[0] - P[0]) * (B[0] - P[0]) + (A[1] - P[1]) * (B[1] - P[1])) / (l1 * l2);
    const th = Math.acos(Math.max(-1, Math.min(1, cos)));
    if (th < 1e-6 || th > Math.PI - 1e-6) return 0; // folded back, or no corner at all
    const reach = Math.min(l1 * (radii[ip] > 0 ? 0.5 : 1), l2 * (radii[inx] > 0 ? 0.5 : 1));
    return Math.min(r, reach * Math.tan(th / 2));
  });
}

// Round the corners of a closed polygon; radii are per corner. Arcs are split finely
// enough that no facet strays more than tol from the true curve, and no facet turns
// more than 25 degrees, so an arc never reads as a sharp corner.
export function roundPoly(pts, radii, tol = 0.004) {
  const n = pts.length, fit = fitRadii(pts, radii), out = [];
  for (let i = 0; i < n; i++) {
    const P = pts[i], r = fit[i];
    if (!(r > 0)) { out.push([P[0], P[1]]); continue; }
    const A = pts[(i - 1 + n) % n], B = pts[(i + 1) % n];
    const l1 = Math.hypot(A[0] - P[0], A[1] - P[1]), l2 = Math.hypot(B[0] - P[0], B[1] - P[1]);
    const v1 = [(A[0] - P[0]) / l1, (A[1] - P[1]) / l1], v2 = [(B[0] - P[0]) / l2, (B[1] - P[1]) / l2];
    const th = Math.acos(Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1])));
    const t = r / Math.tan(th / 2), bis = [v1[0] + v2[0], v1[1] + v2[1]], bl = Math.hypot(...bis), h = r / Math.sin(th / 2);
    const C = [P[0] + bis[0] / bl * h, P[1] + bis[1] / bl * h];
    const S = [P[0] + v1[0] * t, P[1] + v1[1] * t], E = [P[0] + v2[0] * t, P[1] + v2[1] * t];
    const a0 = Math.atan2(S[1] - C[1], S[0] - C[0]);
    let da = Math.atan2(E[1] - C[1], E[0] - C[0]) - a0;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    const step = Math.min(25 * DEG, 2 * Math.acos(Math.max(-1, 1 - tol / r)));
    const seg = Math.max(1, Math.ceil(Math.abs(da) / step - 1e-9));
    out.push(S);
    for (let j = 1; j < seg; j++) { const a = a0 + da * j / seg; out.push([C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)]); }
    out.push(E);
  }
  return dedupe(out, true);
}

// Offset a polygon outward by d (negative d: inward). Each edge moves exactly d.
export function offsetPoly(p, d, closed = true) {
  const n = p.length, s = area(p) > 0 ? 1 : -1, out = [];
  const nrm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [s * dy / l, -s * dx / l]; };
  for (let i = 0; i < n; i++) {
    const hasPrev = closed || i > 0, hasNext = closed || i < n - 1;
    const n1 = hasPrev ? nrm(p[(i - 1 + n) % n], p[i]) : null, n2 = hasNext ? nrm(p[i], p[(i + 1) % n]) : null;
    let m = n1 && n2 ? [n1[0] + n2[0], n1[1] + n2[1]] : (n1 || n2);
    const ml = Math.hypot(...m) || 1;
    m = [m[0] / ml, m[1] / ml];
    const c = Math.max(0.1, n1 ? m[0] * n1[0] + m[1] * n1[1] : 1);
    out.push([p[i][0] + m[0] * d / c, p[i][1] + m[1] * d / c]);
  }
  return out;
}

// The stitch line m inside a rounded outline. A corner too tight to follow stays
// square on the stitch line, so the line never folds back on itself.
export function insetRounded(base, radii, m) {
  if (!(m > 0)) return roundPoly(base, radii);
  const fit = fitRadii(base, radii);
  return offsetPoly(roundPoly(base, fit.map((r) => (r >= 1.05 * m + 0.01 ? r : 0))), -m);
}

// Hole positions along a stitch line. The line is split into runs at sharp corners
// (turning more than `corner`) and at the anchor points given; each run gets a whole
// number of evenly spaced gaps, as near the iron pitch as fits, so every corner and
// anchor has a hole. Holes are [x, y, dx, dy], dx and dy being the line's direction.
// Returns the holes and the runs, each { len, n } with n gaps.
export function punch(pts, pitch, { closed = true, anchors = [], corner = 30 * DEG } = {}) {
  const v = dedupe(pts, closed).map((q) => ({ x: q[0], y: q[1], brk: false }));
  for (const a of anchors) {
    let best = null;
    const segs = closed ? v.length : v.length - 1;
    for (let i = 0; i < segs; i++) {
      const A = v[i], B = v[(i + 1) % v.length], dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy;
      const t = L2 ? Math.max(0, Math.min(1, ((a[0] - A.x) * dx + (a[1] - A.y) * dy) / L2)) : 0;
      const d = Math.hypot(a[0] - A.x - dx * t, a[1] - A.y - dy * t);
      if (!best || d < best.d) best = { i, t, d, L: Math.sqrt(L2) };
    }
    if (!best || best.d > 1e-6) continue; // not on the line
    if (best.t * best.L < 1e-7) v[best.i].brk = true;
    else if ((1 - best.t) * best.L < 1e-7) v[(best.i + 1) % v.length].brk = true;
    else v.splice(best.i + 1, 0, { x: a[0], y: a[1], brk: true });
  }
  const m = v.length;
  for (let i = 0; i < m; i++) {
    if (!closed && (i === 0 || i === m - 1)) { v[i].brk = true; continue; }
    const A = v[(i - 1 + m) % m], P = v[i], B = v[(i + 1) % m];
    let turn = Math.abs(Math.atan2(B.y - P.y, B.x - P.x) - Math.atan2(P.y - A.y, P.x - A.x));
    if (turn > Math.PI) turn = 2 * Math.PI - turn;
    if (turn > corner) v[i].brk = true;
  }
  const idx = [];
  v.forEach((q, i) => { if (q.brk) idx.push(i); });
  if (!idx.length) idx.push(0); // a smooth loop: one run all the way round
  const holes = [], runs = [], nr = closed ? idx.length : idx.length - 1;
  for (let r = 0; r < nr; r++) {
    const s = idx[r], e = closed ? idx[(r + 1) % idx.length] : idx[r + 1];
    const path = [v[s]];
    let j = s;
    do { j = (j + 1) % m; path.push(v[j]); } while (j !== e);
    const cum = [0];
    for (let q = 1; q < path.length; q++) cum.push(cum[q - 1] + Math.hypot(path[q].x - path[q - 1].x, path[q].y - path[q - 1].y));
    const L = cum.at(-1), n = Math.max(1, Math.round(L / pitch)), last = !closed && r === nr - 1;
    runs.push({ len: L, n });
    let q = 0;
    for (let k = 0; k <= (last ? n : n - 1); k++) {
      const d = (L * k) / n;
      while (q < path.length - 2 && cum[q + 1] <= d) q++;
      const A = path[q], B = path[q + 1], sl = cum[q + 1] - cum[q] || 1, dx = (B.x - A.x) / sl, dy = (B.y - A.y) / sl;
      if (k === 0) holes.push([path[0].x, path[0].y, dx, dy]);
      else if (k === n) holes.push([path.at(-1).x, path.at(-1).y, dx, dy]);
      else holes.push([A.x + dx * (d - cum[q]), A.y + dy * (d - cum[q]), dx, dy]);
    }
  }
  return { holes, runs };
}

// Where a point lies on a closed outline: the edge it is on and how far along it.
function locate(poly, q) {
  let best = null;
  for (let i = 0; i < poly.length; i++) {
    const A = poly[i], B = poly[(i + 1) % poly.length], dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((q[0] - A[0]) * dx + (q[1] - A[1]) * dy) / L2)) : 0;
    const d = Math.hypot(q[0] - A[0] - dx * t, q[1] - A[1] - dy * t);
    if (!best || d < best.d - 1e-12) best = { i, t, d };
  }
  return best;
}

// The part of a closed outline from point a to point b, both on it, in the outline's own order.
export function subPath(poly, a, b) {
  const A = locate(poly, a), B = locate(poly, b), out = [[a[0], a[1]]];
  if (!(A.i === B.i && B.t >= A.t)) {
    let i = A.i;
    do { i = (i + 1) % poly.length; out.push([poly[i][0], poly[i][1]]); } while (i !== B.i);
  }
  out.push([b[0], b[1]]);
  return dedupe(out, false);
}
