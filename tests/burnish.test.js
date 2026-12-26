// Burnished edges: how near a cut edge each point of a piece of leather is (its wear).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EDGE, outlineOf, edgeWear, bandWear } from '../src/burnish.js';
import { panelGeometry, wallGeometry, bandGeometry } from '../src/shapes3d.js';
import { roundPoly } from '../src/geometry.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
// how far the point q is from the stretch between a and b (each a Vector3)
const fromStretch = (q, a, b) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, q.clone().sub(a).dot(ab) / ab.lengthSq())); return a.clone().addScaledVector(ab, t).distanceTo(q); };
// how far each point of a piece is from its outline: from the nearest of the outline's edges, not only their ends
const fromOutline = (g) => {
  const p = g.attributes.position, { rim, edges } = outlineOf(g.index.array, p.count), at = (i) => new THREE.Vector3().fromBufferAttribute(p, i), ends = [];
  for (let e = 0; e < edges.length; e += 2) ends.push([at(rim[edges[e]]), at(rim[edges[e + 1]])]);
  return Array.from({ length: p.count }, (_, i) => { const q = at(i); return Math.min(...ends.map(([a, b]) => fromStretch(q, a, b))); });
};
// a flat sheet w by h about the middle, in cells of `cell` cm
const sheet = (w, h, cell) => new THREE.PlaneGeometry(w, h, Math.round(w / cell), Math.round(h / cell));
// how far a point of that sheet is from its nearest edge
const inFrom = (g, i, w, h) => Math.min(w / 2 - Math.abs(g.attributes.position.getX(i)), h / 2 - Math.abs(g.attributes.position.getY(i)));

test("a piece's outline is found from how it is meshed: the edges that only one triangle uses", () => {
  const g = sheet(6, 4, 1), n = g.attributes.position.count, o = outlineOf(g.index.array, n);
  const rim = [...o.rim].sort((a, b) => a - b), want = [];
  for (let i = 0; i < n; i++) if (near(inFrom(g, i, 6, 4), 0)) want.push(i);
  assert.deepEqual(rim, want);
  assert.equal(rim.length, 2 * 7 + 2 * 3);
  // a panel with rounded corners: every point of its outline, and no other
  const poly = roundPoly([[-15, 20], [-15, 0], [15, 0], [15, 20]], [0, 3, 3, 0]), p = panelGeometry(poly, { nx: 30, ny: 20 }), pn = p.attributes.position.count;
  const rows = pn / 31, onRim = new Set(outlineOf(p.index.array, pn).rim);
  for (let j = 0; j < rows; j++) for (let i = 0; i <= 30; i++) assert.equal(onRim.has(j * 31 + i), j === 0 || j === rows - 1 || i === 0 || i === 30, `row ${j}, point ${i}`);
  // a bucket's wall: its base, its top edge and its back seam (its first and last columns, which meet there)
  const w = wallGeometry(11, 18, 28, { n: 32, rows: 6 }), wn = w.attributes.position.count, wr = new Set(outlineOf(w.index.array, wn).rim);
  for (let j = 0; j <= 6; j++) for (let i = 0; i <= 32; i++) assert.equal(wr.has(j * 33 + i), j === 0 || j === 6 || i === 0 || i === 32);
});

test('a cut edge is burnished: the leather is darkest at the edge and as dyed a little over a centimetre in', () => {
  assert.ok(EDGE.width >= 1 && EDGE.width <= 1.5, 'the burnish reaches a little over a centimetre: ' + EDGE.width);
  assert.ok(EDGE.panel >= 0.5 && EDGE.panel <= 0.7, 'a panel is not rubbed as dark as the edge itself: ' + EDGE.panel);
  const g = sheet(30, 20, 0.5), wear = edgeWear(g), n = g.attributes.position.count;
  let far = 0;
  for (let i = 0; i < n; i++) {
    const d = inFrom(g, i, 30, 20), want = EDGE.panel * Math.max(0, 1 - d / EDGE.width);
    assert.ok(near(wear[i], want, 1e-5), `${d} cm in from the edge: ${wear[i]}, not ${want}`);
    if (d > EDGE.width) far++;
  }
  assert.ok(far > 0.75 * n, 'most of a panel is as dyed');
  // other strengths and widths, for other pieces
  const strong = edgeWear(sheet(30, 20, 0.5), { most: 1, width: 0.8 });
  for (let i = 0; i < n; i++) assert.ok(near(strong[i], Math.max(0, 1 - inFrom(g, i, 30, 20) / 0.8), 1e-5));
});

test('the wear is given to the piece, one number for each of its points', () => {
  const g = sheet(8, 6, 1), wear = edgeWear(g);
  assert.equal(g.attributes.wear.array, wear);
  assert.equal(g.attributes.wear.itemSize, 1);
  assert.equal(g.attributes.wear.count, g.attributes.position.count);
  assert.ok(wear instanceof Float32Array);
});

test('the band is as wide on a coarsely meshed piece as on a fine one', () => {
  for (const cell of [0.4, 0.5, 1, 2]) {
    const g = sheet(24, 16, cell), wear = edgeWear(g);
    for (let i = 0; i < wear.length; i++) {
      const d = inFrom(g, i, 24, 16);
      assert.ok(near(wear[i], EDGE.panel * Math.max(0, 1 - d / EDGE.width), 1e-5), `cells of ${cell} cm, ${d} cm in: ${wear[i]}`);
    }
  }
});

test('a piece of any shape, however unevenly it is meshed: every point by how far it is from the outline', () => {
  // (a panel with rounded corners has a row through each point of its corners: by the base they are a hair apart)
  for (const [W, H, R, nx] of [[30, 20, 4, 40], [30, 32, 2, 36], [60, 50, 8, 60], [24, 18, 9, 36], [30, 32, 0.5, 36]]) {
    const poly = roundPoly([[-W / 2, H], [-W / 2, 0], [W / 2, 0], [W / 2, H]], [0, R, R, 0]), g = panelGeometry(poly, { nx, ny: 28, puff: 0.4 }), p = g.attributes.position, wear = edgeWear(g);
    const from = fromOutline(g);
    let rows = 0;
    for (let i = 0; i < p.count; i++) {
      assert.ok(near(wear[i], EDGE.panel * Math.max(0, 1 - from[i] / EDGE.width), 1e-5), `${W} by ${H}, corners of ${R}: point ${i}, ${from[i].toFixed(2)} cm from the outline: ${wear[i]}`);
      if (i % (nx + 1) === nx / 2 && wear[i] > 0 && p.getY(i) < H / 2) rows++;
    }
    assert.ok(rows > (R > 1 ? 4 : 1), `up the middle of the base, ${rows} rows are within the burnish: the band is as wide there as anywhere`);
  }
});

test('the band is even along an edge the mesh meets at a slant: a point is burnished by how far it is from the edge, not from the nearest point of the mesh on it', () => {
  // a panel narrower at the top: its columns lean, so no point of the mesh has one straight out from it on the edge
  const poly = [[-12, 30], [-16, 0], [16, 0], [12, 30]], g = panelGeometry(poly, { nx: 20, ny: 30 }), p = g.attributes.position, wear = edgeWear(g), from = fromOutline(g);
  for (let i = 0; i < p.count; i++) assert.ok(near(wear[i], EDGE.panel * Math.max(0, 1 - from[i] / EDGE.width), 1e-5), `point ${i}, ${from[i].toFixed(3)} cm from the outline: ${wear[i]}`);
  // a row in from the base (1 cm up), every point is as worn as the next: 1 cm from the edge, whatever is under it
  const row = [];
  for (let i = 0; i < p.count; i++) if (near(p.getY(i), 1, 1e-4) && Math.abs(p.getX(i)) < 13) row.push(wear[i]);
  assert.ok(row.length > 10);
  for (const w of row) assert.ok(near(w, EDGE.panel * (1 - 1 / EDGE.width), 1e-5), `1 cm above the base: ${w}`);
});

test('where the leather runs on into the next piece it is not cut: nothing is burnished from there', () => {
  // the top of this piece is a fold, not an edge: its two sides are cut right up to the fold, and it is not
  const g = sheet(20, 10, 0.5), p = g.attributes.position, wear = edgeWear(g, { cut: (x, y) => y < 4.99 });
  let top = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), d = Math.min(10 - Math.abs(x), y + 5); // from the two sides and the foot only
    assert.ok(near(wear[i], EDGE.panel * Math.max(0, 1 - d / EDGE.width), 1e-5), `at ${x}, ${y}: ${wear[i]}`);
    if (y > 4.99 && Math.abs(x) < 8 && wear[i] === 0) top++;
  }
  assert.equal(top, 31, 'along the fold the leather is as dyed');
  // (cut is asked about the middle of each edge of the outline, once)
  const asked = [];
  edgeWear(sheet(2, 2, 1), { cut: (x, y, z) => { asked.push([x, y, z].join()); return true; } });
  assert.deepEqual(asked.sort(), ['-0.5,-1,0', '-0.5,1,0', '-1,-0.5,0', '-1,0.5,0', '0.5,-1,0', '0.5,1,0', '1,-0.5,0', '1,0.5,0'].sort());
  // nothing cut: nothing burnished
  assert.ok(edgeWear(sheet(6, 4, 0.5), { cut: () => false }).every((w) => w === 0));
});

test('the outline of a piece meshed like one before it is not worked out again, and its wear is its own', () => {
  const a = sheet(30, 20, 1), b = new THREE.PlaneGeometry(60, 40, 30, 20), c = sheet(30, 21, 1), n = a.attributes.position.count;
  assert.equal(outlineOf(a.index.array, n), outlineOf(b.index.array, n), 'the same mesh, a piece twice the size: one outline');
  assert.notEqual(outlineOf(a.index.array, n), outlineOf(c.index.array, c.attributes.position.count), 'another mesh: another outline');
  // the same triangles in another order are another mesh, with the same outline
  const turned = Uint16Array.from(a.index.array); turned.set(a.index.array.subarray(3, 6), 0); turned.set(a.index.array.subarray(0, 3), 3);
  const o = outlineOf(turned, n);
  assert.notEqual(o, outlineOf(a.index.array, n));
  assert.deepEqual([...o.rim].sort((x, y) => x - y), [...outlineOf(a.index.array, n).rim].sort((x, y) => x - y));
  // the bigger piece's cells are 2 cm: the first row in from its edge is too far in to be burnished
  const wa = edgeWear(a), wb = edgeWear(b);
  for (let i = 0; i < n; i++) {
    assert.ok(near(wa[i], EDGE.panel * Math.max(0, 1 - inFrom(a, i, 30, 20) / EDGE.width), 1e-5));
    assert.ok(near(wb[i], EDGE.panel * Math.max(0, 1 - inFrom(b, i, 60, 40) / EDGE.width), 1e-5));
  }
  // many meshes later, the first is still right
  for (let k = 2; k < 60; k++) edgeWear(new THREE.PlaneGeometry(4, 4, k, 2));
  const again = edgeWear(sheet(30, 20, 1));
  for (let i = 0; i < n; i++) assert.equal(again[i], wa[i]);
});

test('the outlines of the last meshes used are remembered, and no more: reshaping a bag for an hour does not fill the memory', () => {
  const a = sheet(30, 20, 1), n = a.attributes.position.count, others = (rows, count) => { for (let k = 2; k < 2 + count; k++) { const g = new THREE.PlaneGeometry(4, 4, k, rows); outlineOf(g.index.array, g.attributes.position.count); } };
  const first = outlineOf(a.index.array, n);
  others(3, EDGE.keep - 1);
  assert.equal(outlineOf(a.index.array, n), first, 'with one less than it keeps met since, it is still remembered');
  others(5, EDGE.keep - 1);
  assert.equal(outlineOf(a.index.array, n), first, 'and it was used since then, so it is kept ahead of those');
  others(7, EDGE.keep);
  assert.notEqual(outlineOf(a.index.array, n), first, 'as many as it keeps met since: it was let go, and is traced again');
  assert.ok(EDGE.keep >= 24 && EDGE.keep <= 96, 'room for the pieces of a bag in a few sizes: ' + EDGE.keep);
});

test('a piece with no triangles of its own to go by is left as dyed', () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(27), 3));
  assert.ok(edgeWear(g).every((w) => w === 0));
  assert.equal(g.attributes.wear.count, 9);
});

// ---------- straps ----------
// A flat strap is two layers with their cut edges rubbed round and dark: it is burnished all round its two rounded
// edges, and across an end where it is cut off; its two faces are left as dyed.
const strap = (len = 12, width = 2.5, thick = 0.4, step = 0.5) => {
  const path = Array.from({ length: Math.round(len / step) + 1 }, (_, i) => [0, i * step, 0]);
  return { g: bandGeometry(path, path.map(() => [0, 0, 1]), width, thick), rings: path.length, width, thick, len };
};
test('a strap is burnished all round its two rounded edges, and its faces are left as dyed', () => {
  const { g, rings, width, thick, len } = strap(), p = g.attributes.position, wear = bandWear(g, rings);
  assert.equal(g.attributes.wear.array, wear);
  assert.equal(wear.length, p.count);
  assert.ok(EDGE.strap >= 0.9 && EDGE.strap <= 1, 'the edge itself: as dark as burnishing goes');
  let onFace = 0, onEdge = 0;
  for (let i = 0; i < rings * 13; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (near(Math.abs(z), thick / 2, 1e-5)) { assert.equal(wear[i], 0, `on a face, at ${x}, ${y}`); onFace++; }
    else { assert.ok(Math.abs(x) > width / 2 - thick / 2, 'only the round of an edge is off the faces'); assert.equal(wear[i], EDGE.strap, `on the round of an edge, at ${x}, ${y}, ${z}`); onEdge++; }
    assert.ok(y >= 0 && y <= len);
  }
  // (the strap's section is six points round each edge: the first and last of each lie on the faces)
  assert.equal(onFace, rings * 5);
  assert.equal(onEdge, rings * 8);
  // its ends run on into something else (a ring, the next length of strap): they are not burnished across
  assert.equal(wear[rings * 13], 0);
  assert.equal(wear[rings * 13 + 1], 0);
});
test('an end where a strap is cut off is burnished across, as a panel is along its edge', () => {
  const { g, rings, thick, len } = strap(), p = g.attributes.position;
  const wear = bandWear(g, rings, { ends: [false, true] });
  for (let i = 0; i < rings; i++) for (let j = 0; j < 13; j++) {
    const v = i * 13 + j, face = near(Math.abs(p.getZ(v)), thick / 2, 1e-5), fromEnd = len - p.getY(v);
    // its faces by how far they are from the cut, as a panel's are from its edge; its edges as ever
    const want = face ? EDGE.panel * Math.max(0, 1 - fromEnd / EDGE.width) : EDGE.strap;
    assert.ok(near(wear[v], want, 1e-6), `${fromEnd} cm from the cut end, ${face ? 'on a face' : 'on an edge'}: ${wear[v]}`);
  }
  assert.ok(near(wear[(rings - 1) * 13], EDGE.panel), 'at the cut itself');
  assert.equal(wear[0], 0, 'the other end is not cut');
  // the middle of each end's flat is the last two points: the cut one is the edge itself
  assert.equal(wear[rings * 13], 0);
  assert.equal(wear[rings * 13 + 1], EDGE.strap);
  const both = bandWear(strap().g, rings, { ends: [true, true] });
  assert.equal(both[rings * 13], EDGE.strap);
  assert.ok(near(both[0], EDGE.panel));
  // a strap shorter than the burnish is wide, cut at both ends: each face point by the nearer end
  const stub = strap(1, 2.5, 0.4, 0.25), w = bandWear(stub.g, stub.rings, { ends: [true, true] });
  assert.ok(near(w[2 * 13], EDGE.panel * (1 - 0.5 / EDGE.width)), 'the middle of a 1 cm stub: half a centimetre from either cut');
});
