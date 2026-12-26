// The bag's soft shapes for the 3D view. Real leather panels are not flat: held at their seams, they bow out a
// little in the middle, more in soft leathers than in stiff ones. So a panel is filled with a grid, row by row
// between the left and right edges of its outline, and each point is moved out by how far the panel bows there.
// The gusset bows out along its length (never through the base), and every seam and edge is a rounded bead.
// Lengths are in cm and so are uv coordinates, so a leather's grain has the same size on every part.
import * as THREE from 'three';

// How far a panel bows at t (0 to 1 across it): nothing at the seams, rising quickly, nearly flat across the middle.
export const swell = (t) => {
  if (!(t > 0 && t < 1)) return 0;
  const s = Math.sin(Math.PI * t);
  return s * (2 - s);
};
const smooth = (t) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };

export function yRange(poly) {
  let lo = Infinity, hi = -Infinity;
  for (const p of poly) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
  return [lo, hi];
}
// The left and right edges of a closed outline at height y. Bag outlines cross each height once on each side.
export function spanAt(poly, y) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
    if (y < Math.min(y1, y2) || y > Math.max(y1, y2)) continue;
    if (y1 === y2) { lo = Math.min(lo, x1, x2); hi = Math.max(hi, x1, x2); continue; }
    const x = x1 + ((x2 - x1) * (y - y1)) / (y2 - y1);
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
  }
  return [lo, hi];
}
// The same, kept from one call to the next while the height asked for stays the same: a grid asks for a whole row
// of points at one height.
function spanOf(poly) {
  let at = NaN, span = [Infinity, -Infinity];
  return (y) => { if (y !== at) { span = spanAt(poly, y); at = y; } return span; };
}
// How far the panel with this outline bows out at (x, y), puff being the most it bows, in the middle.
export function bulge(poly, puff) {
  const [y0, y1] = yRange(poly), span = spanOf(poly);
  return (x, y) => {
    if (!(puff > 0) || !(y > y0 && y < y1)) return 0;
    const [lo, hi] = span(y);
    return hi > lo ? puff * swell((x - lo) / (hi - lo)) * swell((y - y0) / (y1 - y0)) : 0;
  };
}
// The grid's rows: n evenly spaced, plus one at the height of every point of the outline, so the edge of the
// grid runs through every point of the outline and follows rounded corners exactly.
export function rowsFor(poly, n) {
  const [y0, y1] = yRange(poly), all = [];
  for (let j = 0; j <= n; j++) all.push(y0 + ((y1 - y0) * j) / n);
  for (const p of poly) all.push(p[1]);
  all.sort((a, b) => a - b);
  const rows = [all[0]];
  for (const y of all) if (y - rows.at(-1) > 0.02) rows.push(y);
  rows[rows.length - 1] = y1;
  return rows;
}
// Extra points along each straight run of a path (2D or 3D), so no two points are more than step apart.
export function densify(path, step, closed = false) {
  const n = path.length, out = [];
  if (n < 2) return path.map((p) => [...p]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = path[i], b = path[(i + 1) % n], k = Math.max(1, Math.ceil(Math.hypot(...a.map((v, d) => b[d] - v)) / step - 1e-9));
    for (let j = 0; j < k; j++) out.push(a.map((v, d) => v + ((b[d] - v) * j) / k));
  }
  if (!closed) out.push([...path[n - 1]]);
  return out;
}
// Walking along an open path in x and y: its length, and at(s), the point s cm along it with the direction square to
// it, to the left of the way it runs (up from a path that runs from left to right).
export function pathWalk(path) {
  const acc = [0];
  for (let i = 1; i < path.length; i++) acc.push(acc[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  return {
    len: acc.at(-1),
    at(s) {
      let i = 1;
      while (i < path.length - 1 && acc[i] < s) i++;
      const [ax, ay] = path[i - 1], [bx, by] = path[i], l = acc[i] - acc[i - 1] || 1, t = (s - acc[i - 1]) / l;
      return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, nx: (ay - by) / l, ny: (bx - ax) / l };
    },
  };
}
// A closed outline cut in two at height y: [the part below, the part above].
export function splitAt(poly, y) {
  const low = [], high = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    if (p[1] <= y) low.push(p);
    if (p[1] >= y) high.push(p);
    if (p[1] < y !== q[1] < y && p[1] !== y && q[1] !== y) { const c = [p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]), y]; low.push(c); high.push(c); }
  });
  return [low, high];
}
function mesh(pos, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// A panel: the closed outline poly (in x, y) filled with a grid at depth z, facing +z (dir 1) or -z (dir -1),
// bowed out by up to puff, and pushed out further by lift(x, y) if given (quilting, or a flap lying on a front).
// Its uv is its x and y in cm.
export function panelGeometry(poly, { z = 0, dir = 1, puff = 0, nx = 36, ny = 28, lift = null } = {}) {
  const b = bulge(poly, puff), rows = rowsFor(poly, ny), pos = [], uv = [], idx = [], w = nx + 1;
  for (const y of rows) {
    const [lo, hi] = spanAt(poly, y);
    for (let i = 0; i <= nx; i++) {
      const x = lo + ((hi - lo) * i) / nx;
      pos.push(x, y, z + dir * (b(x, y) + (lift ? lift(x, y) : 0)));
      uv.push(x, y);
    }
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < nx; i++) {
    const a = j * w + i, c = a + w + 1;
    if (dir > 0) idx.push(a, a + 1, c, a, c, a + w);
    else idx.push(a, c, a + 1, a, a + w, c);
  }
  return mesh(pos, uv, idx);
}
// A patch lying on any surface: the closed outline poly (in x, y) filled with a grid, each point placed by
// at(x, y), which returns [x, y, z]. It faces +z where at() leaves x and y as they are. Its uv is x and y in cm.
export function patchGeometry(poly, at, nx = 12, ny = 8) {
  const rows = rowsFor(poly, ny), pos = [], uv = [], idx = [], w = nx + 1;
  for (const y of rows) {
    const [lo, hi] = spanAt(poly, y);
    for (let i = 0; i <= nx; i++) {
      const x = lo + ((hi - lo) * i) / nx;
      pos.push(...at(x, y));
      uv.push(x, y);
    }
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < nx; i++) {
    const a = j * w + i, c = a + w + 1;
    idx.push(a, a + 1, c, a, c, a + w);
  }
  return mesh(pos, uv, idx);
}
// Along an open path that runs anticlockwise round the bag (the U from top left, down, across the base and up),
// each point's distance along it and the direction straight out of the bag.
export function pathFrame(path) {
  const n = path.length, acc = [0], out = [];
  for (let i = 1; i < n; i++) acc.push(acc[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    out.push([dy / l, -dx / l]);
  }
  return { acc, out, len: acc[n - 1] };
}
// How far the gusset bows out at point i of its path and t (0 to 1) across its depth: not at all along the base,
// where the bag stands, nor in the last 2 cm before the top, where the rim holds it.
export function gussetBow(frame, puff) {
  return (i, t) => {
    if (!(puff > 0)) return 0;
    const s = frame.acc[i], ends = smooth(Math.min(s, frame.len - s) / 2), up = Math.max(0, Math.min(1, 1 + frame.out[i][1]));
    return puff * swell(t) * ends * up;
  };
}
// The gusset: a strip along the path from z = -D/2 to D/2, bowed out by up to puff, facing out of the bag.
// Its uv (in cm) is how far across its depth and how far along the path from the middle of the base, so a
// grain or stitch runs up both sides of the bag the same way and meets under the base.
export function gussetGeometry(path, D, { puff = 0, nz = 12 } = {}) {
  const f = pathFrame(path), bow = gussetBow(f, puff), pos = [], uv = [], idx = [], w = nz + 1;
  path.forEach((p, i) => {
    for (let k = 0; k <= nz; k++) {
      const t = k / nz, d = bow(i, t), z = -D / 2 + D * t;
      pos.push(p[0] + f.out[i][0] * d, p[1] + f.out[i][1] * d, z);
      // the grain runs up the bag on both sides, as it does on the panels: across the depth, then the
      // distance from the middle of the base (ribs of crochet and the scales of a skin stand upright)
      uv.push(z, Math.abs(f.acc[i] - f.len / 2));
    }
  });
  // along the path then across the depth: (along × across) points out of the bag
  for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < nz; k++) {
    const a = i * w + k, d = a + w;
    idx.push(a, d, d + 1, a, d + 1, a + 1);
  }
  return mesh(pos, uv, idx);
}
// Scale a geometry's 0-to-1 uv to centimetres: su across u and sv across v.
export function cmUV(g, su, sv) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return g;
}
// A rounded bead along a path of [x, y, z] points: the painted edge of a seam, or a rim.
export function beadGeometry(points, radius, closed = false, sides = 8, per = 4) {
  const pts = [];
  for (const p of points) {
    const v = new THREE.Vector3(p[0], p[1], p[2]);
    if (!pts.length || v.distanceTo(pts.at(-1)) > 1e-4) pts.push(v);
  }
  if (closed && pts.length > 2 && pts[0].distanceTo(pts.at(-1)) <= 1e-4) pts.pop();
  const curve = new THREE.CurvePath();
  for (let i = 0; i < pts.length - 1; i++) curve.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
  if (closed) curve.add(new THREE.LineCurve3(pts.at(-1), pts[0]));
  const L = curve.getLength(), g = new THREE.TubeGeometry(curve, Math.max(8, Math.min(700, Math.round(L * per))), radius, sides, closed);
  return cmUV(g, L, 2 * Math.PI * radius);
}

// The cap on a bead's end at `end`, the bead having come from `before`: a ball as round as the bead by default,
// standing a whole radius proud of where the bead stops. A smaller `rise` flattens it to a low dome, still as wide
// as the bead, for a bead that should finish level with what it runs up to (a pouch's seam at its zip).
export function beadCap(before, end, radius, rise = radius) {
  const g = new THREE.SphereGeometry(radius, 16, 10), t = new THREE.Vector3(end[0] - before[0], end[1] - before[1], end[2] - before[2]).normalize();
  g.scale(1, rise / radius, 1);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), t)));
  return g.translate(end[0], end[1], end[2]);
}

// A bucket's wall: a cone from radius r0 at the base to r1 at the top, h tall, its seam at the back (-z).
// Its uv is in cm, round the wall at each height and up the slant; lift(u, y) pushes it out at u cm round from the front.
export function wallGeometry(r0, r1, h, { n = 128, rows = 1, lift = null } = {}) {
  const pos = [], uv = [], idx = [], w = n + 1, slant = Math.hypot(h, r1 - r0);
  for (let j = 0; j <= rows; j++) {
    const y = (h * j) / rows, r = r0 + ((r1 - r0) * j) / rows;
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI + (2 * Math.PI * i) / n, u = a * r, rr = r + (lift ? lift(u, y) : 0);
      pos.push(Math.sin(a) * rr, y, Math.cos(a) * rr);
      uv.push(u, (slant * j) / rows);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const a = j * w + i, c = a + w;
    idx.push(a, a + 1, c + 1, a, c + 1, c);
  }
  return mesh(pos, uv, idx);
}

// Leather is never quite flat. A panel held at its seams bows out (bulge), and across that it wanders a little: a
// millimetre or so, over a hand's width. Drawn dead smooth it reads as a sheet of card; the wander is what makes
// a glazed panel's sheen move across it, and a matt one take the light unevenly, as on a real bag.
// How a sheet wanders at (u, v), counted in waves: three slanted waves of different lengths, the third broken up
// by a fourth, so the pattern leans no one way and does not come round again across a bag. From -1.3 to 1.3.
const TAU = 2 * Math.PI;
export function ripple(u, v) {
  return 0.6 * Math.sin(TAU * (0.83 * u + 0.31 * v) + 1.1) + 0.4 * Math.sin(TAU * (-0.42 * u + 0.94 * v) + 4.2)
    + 0.3 * Math.sin(TAU * (1.37 * u + 0.21 * v) + 2.7) * Math.sin(TAU * (0.25 * u - 1.13 * v) + 0.6);
}
// How long a wave is (cm), and how deep the wander: every leather `base`, and `soft` of what a panel `size` across
// bows out, `puff` being the share of its size that the leather bows by (data.js). Stiff box calf on a small bag
// wanders half a millimetre; tumbled leather on a big tote, two.
export const WAVE = { len: 12, base: 0.03, soft: 0.1 };
export const waveDepth = (puff, size) => WAVE.base + WAVE.soft * puff * size;
// The waviness of the panel with outline poly: (x, y) => how far it stands out there, up to 1.3 depth either way,
// nothing at the seams or beyond them. `at` moves the pattern, in waves, so two panels of a bag do not wander alike.
export function waviness(poly, depth, len = WAVE.len, at = [0, 0]) {
  if (!(depth > 0)) return () => 0;
  const hold = bulge(poly, 1);
  return (x, y) => { const h = hold(x, y); return h ? depth * h * ripple(x / len + at[0], y / len + at[1]) : 0; };
}
// The same for a bucket's wall, at angle a round it and k of the way up (0 the base, 1 the rim): waves that go
// round a whole number of times, so they join up at the back, and that are nothing where the wall is sewn.
export function wallRipple(a, k) {
  if (!(k > 0 && k < 1)) return 0;
  return Math.sin(Math.PI * k) * (0.6 * Math.sin(2 * a + 1.1 + 1.5 * k) + 0.4 * Math.sin(3 * a + 4.2 - 2 * k) + 0.3 * Math.sin(5 * a + 2.7));
}

// The shade a piece throws close under its cut edge on the surface it lies on (a flap on a bag's front): a band
// beside the edge, darkest at the edge and clear at its rim. `edge` is the cut edge, a run of [x, y] points;
// inside(x, y) says whether a point is under the piece, and fits(x, y) whether it is on the surface that takes
// the shade. The band is `width` wide where the edge faces the light and up to `spread` wider where it faces
// `lean`, the way shadows fall across the surface; it multiplies what is under it by `dark` at the edge; and it
// runs `under` beneath the piece, so no light shows between the two. Where it would run off the surface it is
// left clear. Returns five points for each point of the edge, [x, y] each (the second on the edge, the fifth the
// rim), what each multiplies by, and triangles that face +z.
const BAND = [[null, 0], [0, 0], [0.3, 0.55], [0.65, 0.88], [1, 1]]; // how far across the band, and how far from dark to clear
export function edgeBand(edge, inside, fits, { width = 1, dark = 0.55, lean = [0.35, -0.94], spread = 0.5, under = 0.3 } = {}) {
  const pts = [], shade = [], idx = [], n = edge.length;
  for (let i = 0; i < n; i++) {
    const [x, y] = edge[i], a = edge[Math.max(0, i - 1)], b = edge[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // out from under the piece: to the left of the way the edge runs, or to its right
    let nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, left = true;
    if (inside(x + 0.05 * nx, y + 0.05 * ny)) { nx = -nx; ny = -ny; left = false; }
    const w = width * (1 + spread * Math.max(0, nx * lean[0] + ny * lean[1]));
    const across = BAND.map(([f]) => { const d = f === null ? -under : f * w; return [x + nx * d, y + ny * d]; });
    const shown = across.every((q) => fits(q[0], q[1]));
    pts.push(...across);
    for (const [, clear] of BAND) shade.push(shown ? dark + (1 - dark) * clear : 1);
    if (i < n - 1) for (let k = 0; k < 4; k++) {
      const p = 5 * i + k, q = p + 5;
      if (left) idx.push(p, q, p + 1, p + 1, q, q + 1);
      else idx.push(p, p + 1, q, p + 1, q + 1, q);
    }
  }
  return { pts, shade, idx };
}

// Quilting: lines stitched diagonally across a panel, q cm apart along its width, the leather between them
// puffed up into diamonds by up to depth. Nothing puffs within fade cm of the outline, where the panel is seamed.
export function quiltLift(poly, q, depth, fade) {
  const [y0, y1] = yRange(poly), span = spanOf(poly);
  return (x, y) => {
    if (!(q > 0 && depth > 0)) return 0;
    const [lo, hi] = span(y), edge = Math.min(x - lo, hi - x, y - y0, y1 - y);
    if (!(edge > 0)) return 0;
    const a = (x - y) / q, b = (x + y) / q;
    return depth * swell(a - Math.floor(a)) * swell(b - Math.floor(b)) * smooth(edge / fade);
  };
}
// The quilting's stitched runs inside a closed outline, each [[x, y], [x, y]]: the lines x - y and x + y = kq.
export function quiltLines(poly, q) {
  const out = [];
  if (!(q > 0)) return out;
  let lo = Infinity, hi = -Infinity;
  for (const [x, y] of poly) for (const s of [x - y, x + y]) { lo = Math.min(lo, s); hi = Math.max(hi, s); }
  for (const sg of [-1, 1]) for (let k = Math.ceil(lo / q); k * q <= hi; k++) {
    const c = k * q, ys = [];
    // where the line x + sg·y = c crosses the outline, in order up it; it is inside between each pair
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length], f1 = x1 + sg * y1 - c, f2 = x2 + sg * y2 - c;
      if (f1 < 0 !== f2 < 0) ys.push(y1 + ((y2 - y1) * f1) / (f1 - f2));
    }
    ys.sort((a, b) => a - b);
    for (let j = 0; j + 1 < ys.length; j += 2) if (ys[j + 1] - ys[j] > 0.05) out.push([[c - sg * ys[j], ys[j]], [c - sg * ys[j + 1], ys[j + 1]]]);
  }
  return out;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// Along a path of [x, y, z] points, the way each point faces: t along the path, a across it and n out of its
// face, n as near to ups[i] as it can be while square to the path.
export function bandFrames(path, ups) {
  const n = path.length;
  return path.map((p, i) => {
    const t = unit(sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)])), a = unit(cross(ups[i], t));
    return { t, a, n: cross(t, a) };
  });
}
// A flat strap along a path: width across, thick through, with rounded edges and closed ends, facing ups.
// Its uv is in cm: along the strap, and round its edge from the top of one side.
export function bandGeometry(path, ups, width, thick, k = 6) {
  const f = bandFrames(path, ups), hw = width / 2, r = Math.min(thick / 2, hw), cx = hw - r, sec = [];
  // the cross-section, as [across, out]: round the right edge from the top, then round the left edge
  for (let j = 0; j < k; j++) { const a = Math.PI / 2 - (Math.PI * j) / (k - 1); sec.push([cx + r * Math.cos(a), r * Math.sin(a)]); }
  for (let j = 0; j < k; j++) { const a = -Math.PI / 2 - (Math.PI * j) / (k - 1); sec.push([-cx + r * Math.cos(a), r * Math.sin(a)]); }
  sec.push(sec[0]);
  const per = [0];
  for (let j = 1; j < sec.length; j++) per.push(per[j - 1] + Math.hypot(sec[j][0] - sec[j - 1][0], sec[j][1] - sec[j - 1][1]));
  const m = sec.length, pos = [], uv = [], idx = [];
  let s = 0;
  path.forEach((p, i) => {
    if (i) s += Math.hypot(...sub(p, path[i - 1]));
    const { a, n } = f[i];
    for (let j = 0; j < m; j++) {
      const [u, v] = sec[j];
      pos.push(p[0] + a[0] * u + n[0] * v, p[1] + a[1] * u + n[1] * v, p[2] + a[2] * u + n[2] * v);
      uv.push(s, per[j]);
    }
  });
  for (let i = 0; i < path.length - 1; i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j, b = a + m;
    idx.push(a, b, b + 1, a, b + 1, a + 1);
  }
  // the two ends, each a fan round its middle
  for (const [i, sgn] of [[0, -1], [path.length - 1, 1]]) {
    const c = pos.length / 3;
    pos.push(...path[i]);
    uv.push(s * (sgn > 0 ? 1 : 0), 0);
    for (let j = 0; j < m - 1; j++) {
      const a = i * m + j;
      // the section runs clockwise seen from ahead along the path, so the far end turns it the other way
      if (sgn > 0) idx.push(c, a + 1, a);
      else idx.push(c, a, a + 1);
    }
  }
  return mesh(pos, uv, idx);
}

// Normals for a piece of cut metal. three.js draws a piece cut from an outline with every flat on its own, which is
// right across its edges (the rim of its face, the foot of its chamfer) and wrong round its corners: those are a few
// flats each, and showed as flats once the metal was polished. Here flats that meet at less than `degrees` are drawn
// as one round surface: where they meet, each takes the mean of their directions, a flat counting once however many
// triangles it is cut into. Flats that meet at more keep their own, and the edge stays an edge. The piece must have
// its triangles' corners one by one (not indexed), and is given back.
export function creased(g, degrees) {
  const p = g.attributes.position, flats = [], at = new Map(), least = Math.cos((degrees * Math.PI) / 180);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const key = (i) => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
  for (let t = 0; t < p.count / 3; t++) {
    a.fromBufferAttribute(p, 3 * t);
    b.fromBufferAttribute(p, 3 * t + 1).sub(a);
    c.fromBufferAttribute(p, 3 * t + 2).sub(a);
    flats.push(b.clone().cross(c).normalize());
    for (let k = 0; k < 3; k++) { const id = key(3 * t + k); if (!at.has(id)) at.set(id, []); at.get(id).push(t); }
  }
  const normal = new Float32Array(p.count * 3), sum = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const own = flats[Math.floor(i / 3)], met = [];
    for (const t of at.get(key(i))) if (flats[t].dot(own) >= least && !met.some((m) => m.dot(flats[t]) > 1 - 1e-6)) met.push(flats[t]);
    sum.set(0, 0, 0);
    for (const m of met) sum.add(m);
    sum.normalize().toArray(normal, 3 * i);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  return g;
}

// A polished plate that is dead flat mirrors one spot of the room all over, and reads as a sticker. A real one is
// very slightly pillowed, so the room slides across it. The piece's face that looks straight out (along z) stays
// flat, and is lit as if it rose a little towards its middle: its normals lean out from the middle, by `lean`
// (in radians) at the ends of its width and in step with the distance from the middle everywhere. The piece is
// given back.
export function pillowed(g, lean) {
  const p = g.attributes.position, n = g.attributes.normal, face = [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < p.count; i++) {
    if (n.getZ(i) < 0.999) continue;
    face.push(i);
    x0 = Math.min(x0, p.getX(i)); x1 = Math.max(x1, p.getX(i));
    y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i));
  }
  const k = Math.tan(lean) / ((x1 - x0) / 2);
  for (const i of face) {
    const x = k * (p.getX(i) - (x0 + x1) / 2), y = k * (p.getY(i) - (y0 + y1) / 2), l = Math.hypot(x, y, 1);
    n.setXYZ(i, x / l, y / l, 1 / l);
  }
  n.needsUpdate = true;
  return g;
}
