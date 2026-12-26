// Burnished edges. A maker rubs the cut edge of vegetable-tanned leather until it is dark and smooth, and the
// leather beside the edge darkens with it: most at the edge, and none a little over a centimetre in. Here each point
// of a piece of leather is given its `wear`, from 0 (as dyed) to 1 (the edge itself), by how near a cut edge it is;
// the leather's material darkens the dye by it (leather-material.js). Only a leather that burnishes is given any.
import * as THREE from 'three';

// width: how far in from a cut edge the burnish reaches, in cm. panel: the wear of a panel at its very edge (the edge
// itself is the bead drawn along it, darker still). strap: the wear of the round of a strap's edge, which is the
// edge itself. keep: how many meshes' outlines are remembered.
export const EDGE = { width: 1.2, panel: 0.6, strap: 1, keep: 48 };

// A piece's outline, from how it is meshed: the edges that only one triangle has. rim: the points on it. edges: its
// edges, as pairs of places in rim. next, from: each point's neighbours in the mesh (next, from from[v] up to
// from[v + 1]).
function trace(idx, n) {
  // each point's neighbours, once for each triangle that has the edge between them
  const at = new Int32Array(n + 1);
  for (let t = 0; t < idx.length; t++) at[idx[t] + 1] += 2;
  for (let v = 0; v < n; v++) at[v + 1] += at[v];
  const fill = at.slice(0, n), nb = new Int32Array(at[n]);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    nb[fill[a]++] = b; nb[fill[a]++] = c;
    nb[fill[b]++] = a; nb[fill[b]++] = c;
    nb[fill[c]++] = a; nb[fill[c]++] = b;
  }
  const place = new Int32Array(n).fill(-1), rim = [], edges = [], from = new Int32Array(n + 1), next = new Int32Array(at[n]);
  const on = (v) => { if (place[v] < 0) { place[v] = rim.length; rim.push(v); } return place[v]; };
  let k = 0;
  for (let a = 0; a < n; a++) {
    for (let q = at[a]; q < at[a + 1]; q++) {
      const b = nb[q];
      let has = 0, before = 0;
      for (let r = at[a]; r < at[a + 1]; r++) if (nb[r] === b) { has++; if (r < q) before++; }
      if (before) continue; // each neighbour once
      next[k++] = b;
      if (has === 1 && b > a) edges.push(on(a), on(b)); // each edge from its lower end
    }
    from[a + 1] = k;
  }
  return { idx: idx.slice(), rim: Int32Array.from(rim), edges: Int32Array.from(edges), from, next: next.slice(0, k) };
}
// A bag is built again at every change, and most of its pieces are meshed as they were: the outline of a mesh met
// before is not traced again. Meshes are told apart by a sum over their triangles, and then by the triangles
// themselves.
const outlines = new Map();
const same = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
export function outlineOf(idx, n) {
  let h = 2166136261;
  for (let i = 0; i < idx.length; i++) h = Math.imul(h ^ idx[i], 16777619);
  const key = n + '|' + idx.length + '|' + (h >>> 0), was = outlines.get(key);
  if (was && same(was.idx, idx)) { outlines.delete(key); outlines.set(key, was); return was; } // the last used is the last to go
  const o = trace(idx, n);
  outlines.delete(key);
  outlines.set(key, o);
  if (outlines.size > EDGE.keep) outlines.delete(outlines.keys().next().value);
  return o;
}

// Give a piece its wear: each point by how far it is from the piece's outline (from the nearest of the outline's
// edges, so the band is even where the mesh meets an edge at a slant), `most` on the outline itself and none `width`
// cm in. cut(x, y, z), if given, says of the middle of each edge of the outline whether the leather is cut there:
// where it runs on into the next piece (a back into its lid) it is not, and nothing is burnished from there.
// Returns the wear, one number for each point.
export function edgeWear(geom, { most = EDGE.panel, width = EDGE.width, cut = null } = {}) {
  const p = geom.attributes.position.array, n = p.length / 3, wear = new Float32Array(n);
  if (geom.index) {
    const { rim, edges, from, next } = outlineOf(geom.index.array, n), w2 = width * width;
    // from each cut edge of the outline, out through the mesh to every point within the burnish's reach of it
    const seen = new Int32Array(n).fill(-1), todo = new Int32Array(n);
    for (let e = 0; e < edges.length; e += 2) {
      const a = rim[edges[e]], b = rim[edges[e + 1]], ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2], ex = p[b * 3] - ax, ey = p[b * 3 + 1] - ay, ez = p[b * 3 + 2] - az;
      if (cut && !cut(ax + ex / 2, ay + ey / 2, az + ez / 2)) continue;
      const e2 = ex * ex + ey * ey + ez * ez;
      let left = 2;
      todo[0] = a;
      todo[1] = b;
      seen[a] = seen[b] = e;
      wear[a] = wear[b] = most;
      while (left) {
        const v = todo[--left];
        for (let q = from[v]; q < from[v + 1]; q++) {
          const u = next[q];
          if (seen[u] === e) continue;
          seen[u] = e;
          // how far u is from the edge: from the nearest point of the stretch between its two ends
          const ux = p[u * 3] - ax, uy = p[u * 3 + 1] - ay, uz = p[u * 3 + 2] - az, t = e2 > 0 ? Math.max(0, Math.min(1, (ux * ex + uy * ey + uz * ez) / e2)) : 0;
          const dx = ux - t * ex, dy = uy - t * ey, dz = uz - t * ez, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= w2) continue;
          const w = most * (1 - Math.sqrt(d2) / width);
          if (w > wear[u]) wear[u] = w;
          todo[left++] = u;
        }
      }
    }
  }
  geom.setAttribute('wear', new THREE.BufferAttribute(wear, 1));
  return wear;
}

// A flat strap (bandGeometry: `rings` sections of 2k + 1 points, then the middle of each end) is two layers with
// their cut edges rubbed round and dark: it is burnished all round its two rounded edges, and its faces are left as
// dyed. ends: whether its first and its last end are cut off (an end sewn down on the bag) rather than running on
// into a ring or the next length of strap; a cut end is burnished across, as a panel is along its edge.
export function bandWear(geom, rings, { k = 6, most = EDGE.strap, across = EDGE.panel, width = EDGE.width, ends = [false, false] } = {}) {
  const m = 2 * k + 1, wear = new Float32Array(geom.attributes.position.count), along = geom.attributes.uv.array, len = along[2 * (rings - 1) * m];
  for (let i = 0; i < rings; i++) {
    // each edge's round is k points, the first and the last of them on the strap's two faces
    const s = along[2 * i * m], face = Math.max(ends[0] ? across * Math.max(0, 1 - s / width) : 0, ends[1] ? across * Math.max(0, 1 - (len - s) / width) : 0);
    for (let j = 0; j < m; j++) wear[i * m + j] = j % k === 0 || j % k === k - 1 ? face : most;
  }
  if (ends[0]) wear[rings * m] = most;
  if (ends[1]) wear[rings * m + 1] = most;
  geom.setAttribute('wear', new THREE.BufferAttribute(wear, 1));
  return wear;
}
