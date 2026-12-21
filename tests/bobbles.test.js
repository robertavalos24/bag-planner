// The bobble stitch's bobbles are real shapes standing on the fabric: where they stand on a piece, and the shape of one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BOBBLE, bobbleSites, bobbleGeometry, bobbleMeshes } from '../src/bobbles.js';
import { panelGeometry, gussetGeometry, wallGeometry, densify, cmUV, bulge } from '../src/shapes3d.js';
import { crestTone } from '../src/grain.js';

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
// a flat piece w × h cm facing +z, its uv in cm from its bottom left corner
const flat = (w, h) => cmUV(new THREE.PlaneGeometry(w, h, 8, 6), w, h);

test('bobbles stand on every second stitch of every second row, each row one stitch along from the last', () => {
  const sites = bobbleSites(flat(20, 15)), P = BOBBLE.pitch;
  // rows 2.5 cm apart from 3.125 cm up; odd rows start 1.25 cm in, even rows 2.5 cm
  assert.equal(sites.length, 38);
  for (const { p, n, t } of sites) {
    const u = p[0] + 10, v = p[1] + 7.5, m = Math.round(v / P - 0.25), i = u / P - (m % 2 ? 0.5 : 0);
    assert.ok(near(v, (m + 0.25) * P), `row height ${v}`);
    assert.ok(near(i, Math.round(i)), `place along the row ${u} in row ${m}`);
    assert.ok(near(p[2], 0) && near(n[2], 1) && near(t[0], 1), 'on the piece, facing out of it, its strands upright');
  }
  const rows = new Set(sites.map(({ p }) => p[1].toFixed(3)));
  assert.equal(rows.size, 5);
});

test('a bobble keeps its whole foot, and a little more, on the piece', () => {
  const reachU = BOBBLE.a + BOBBLE.clear, reachV = BOBBLE.b + BOBBLE.clear;
  for (const { p } of bobbleSites(flat(20, 15))) {
    assert.ok(Math.abs(p[0]) <= 10 - reachU + 1e-6 && Math.abs(p[1]) <= 7.5 - reachV + 1e-6, `too near the edge: ${p}`);
  }
  assert.equal(bobbleSites(flat(40, 2)).length, 0, 'a strap narrower than a bobble has none');
  // a rounded outline: no bobble's foot reaches over the curve of a corner
  const R = 6, poly = [[-10, 0], [10, 0], [10, 20], [-10, 20]], round = [];
  for (const [cx, cy, a0] of [[-10 + R, R, Math.PI], [10 - R, R, 1.5 * Math.PI]]) for (let k = 0; k <= 12; k++) { const a = a0 + (Math.PI / 2) * (k / 12); round.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); }
  round.push(poly[2], poly[3]);
  const sites = bobbleSites(panelGeometry(round, { nx: 40, ny: 40 }));
  assert.ok(sites.length > 20);
  for (const { p } of sites) {
    const dx = Math.abs(p[0]) - (10 - R), dy = R - p[1];
    if (dx > 0 && dy > 0) assert.ok(Math.hypot(dx, dy) <= R - BOBBLE.a - BOBBLE.clear + 0.35, `over a rounded corner: ${p}`);
  }
});

test('nothing stands where something else lies on the fabric, and where bobbles start can be moved', () => {
  const all = bobbleSites(flat(20, 15)), left = bobbleSites(flat(20, 15), { avoid: (p) => p[0] > 0 });
  assert.equal(left.length, all.filter(({ p }) => p[0] <= 0).length);
  assert.ok(left.length > 0 && left.every(({ p }) => p[0] <= 0));
  const moved = bobbleSites(flat(20, 15), { u0: 0.5, v0: 0.625 });
  assert.ok(moved.some(({ p }) => near(p[1] + 7.5, 3.75)), 'rows start v0 higher');
  assert.ok(moved.every(({ p }) => near(((p[0] + 10 - 0.5) / 1.25) % 1, 0, 1e-6) || near(((p[0] + 10 - 0.5) / 1.25) % 1, 1, 1e-6)));
});

test('on a bowed panel bobbles sit on its surface and face the way it does, front or back', () => {
  const poly = [[-15, 0], [15, 0], [13, 22], [-13, 22]], puff = 0.9, b = bulge(poly, puff);
  for (const dir of [1, -1]) {
    const sites = bobbleSites(panelGeometry(poly, { z: dir * 5, dir, puff }));
    assert.ok(sites.length > 60, `${sites.length} on a 30 × 22 cm panel`);
    for (const { p, n, t } of sites) {
      assert.ok(Math.abs(p[2] - dir * (5 + b(p[0], p[1]))) < 0.03, `off the surface at ${p}`);
      assert.ok(n[2] * dir > 0.9, 'faces out of the bag');
      assert.ok(near(Math.hypot(...n), 1, 1e-6) && near(Math.hypot(...t), 1, 1e-6) && Math.abs(n[0] * t[0] + n[1] * t[1] + n[2] * t[2]) < 1e-6, 'a square frame');
    }
  }
});

test('a gusset has bobbles up both of its sides, and none where the bag stands', () => {
  const path = densify([[-12, 20], [-12, 0], [12, 0], [12, 20]], 1), g = gussetGeometry(path, 10, { nz: 8 });
  const sites = bobbleSites(g, { avoid: (p, n) => n[1] < -0.5 });
  const leftSide = sites.filter(({ p }) => p[0] < -11.9), rightSide = sites.filter(({ p }) => p[0] > 11.9);
  assert.ok(leftSide.length >= 8 && leftSide.length === rightSide.length, `${leftSide.length} and ${rightSide.length}`);
  assert.equal(leftSide.length + rightSide.length, sites.length, 'none under the base');
  for (const { n } of leftSide) assert.ok(n[0] < -0.9);
  for (const { n } of rightSide) assert.ok(n[0] > 0.9);
});

test('a bobble is five strands side by side, gathered at both ends, standing on the fabric and never through it', () => {
  const g = bobbleGeometry(), p = g.attributes.position, nrm = g.attributes.normal;
  let top = 0, out = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    assert.ok(Math.abs(x) <= BOBBLE.a + 1e-6 && Math.abs(y) <= BOBBLE.b + 1e-6 && z >= -1e-9 && z <= BOBBLE.h + 1e-6, `outside its size: ${[x, y, z]}`);
    top = Math.max(top, z);
    if (nrm.getX(i) * x + nrm.getY(i) * y + nrm.getZ(i) * (z + 0.3) > 0) out++;
  }
  assert.ok(top > BOBBLE.h - 0.1, 'stands its full height');
  assert.ok(out > p.count * 0.97, 'faces outwards');
  assert.ok(g.attributes.color, 'shaded in its grooves');
  // across its middle, from one side over the top to the other: five crests
  const ys = Array.from({ length: p.count }, (_, i) => p.getY(i)), y0 = Math.min(...ys.filter((y) => y > 0)), mid = [];
  for (let i = 0; i < p.count; i++) if (near(p.getY(i), y0)) mid.push([Math.atan2(p.getZ(i), -p.getX(i)), Math.hypot(p.getX(i) / BOBBLE.a, p.getZ(i) / BOBBLE.h)]);
  mid.sort((a, b) => a[0] - b[0]);
  let crests = 0;
  for (let i = 1; i < mid.length - 1; i++) if (mid[i][1] > mid[i - 1][1] && mid[i][1] > mid[i + 1][1]) crests++;
  assert.equal(crests, 5);
});

test("a piece's bobbles are one instanced mesh, with their soft shadows as another", () => {
  const sites = bobbleSites(flat(20, 15)), [domes, shadows] = bobbleMeshes(sites, new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial());
  assert.equal(domes.count, sites.length);
  assert.equal(shadows.count, sites.length);
  const m = new THREE.Matrix4(), v = new THREE.Vector3();
  domes.getMatrixAt(0, m);
  v.setFromMatrixPosition(m);
  assert.ok(near(v.x, sites[0].p[0], 1e-5) && near(v.y, sites[0].p[1], 1e-5), 'placed at its site');
  // the whole set is in the mesh's bounds, so it is not hidden while its first bobble is off screen
  const box = domes.geometry.boundingBox;
  for (const { p } of sites) assert.ok(box.containsPoint(new THREE.Vector3(...p)));
  assert.equal(bobbleMeshes([], new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()), null);
});

test("a bobble's yarn is the tone its fabric has on the tops of its stitches", () => {
  // the grain's picture lays the height of the stitches over the dye, a fifth as strong: a top is that much lighter
  assert.equal(crestTone('bobble', '#000000'), '#000000');
  assert.equal(crestTone('bobble', '#ffffff'), '#ffffff');
  assert.equal(crestTone('bobble', '#404040'), '#4d4d4d');
  assert.equal(crestTone('bobble', '#d97706'), '#e18f07');
});

test('round a bucket each row of bobbles is evenly spaced, with no gap where the round closes', () => {
  const r0 = 9, r1 = 12, h = 26, slant = Math.hypot(h, r1 - r0), wall = wallGeometry(r0, r1, h, { rows: 6 });
  const sites = bobbleSites(wall, { around: (v) => 2 * Math.PI * (r0 + ((r1 - r0) * v) / slant) });
  const rows = new Map();
  for (const { p, n } of sites) {
    const k = p[1].toFixed(2);
    if (!rows.has(k)) rows.set(k, []);
    rows.get(k).push(Math.atan2(p[0], p[2]));
    const r = Math.hypot(p[0], p[2]);
    assert.ok((n[0] * p[0] + n[2] * p[2]) / r > 0.95, 'faces out of the bucket');
  }
  assert.ok(rows.size >= 9, `${rows.size} rows`);
  for (const [y, angles] of rows) {
    const r = r0 + ((r1 - r0) * Number(y)) / h, count = Math.round((2 * Math.PI * r) / BOBBLE.pitch);
    assert.equal(angles.length, count, `row at ${y} cm`);
    angles.sort((a, b) => a - b);
    for (let i = 0; i < count; i++) {
      const gap = i ? angles[i] - angles[i - 1] : angles[0] + 2 * Math.PI - angles[count - 1];
      assert.ok(Math.abs(gap - (2 * Math.PI) / count) < 1e-3, `gap ${gap} in the row at ${y} cm`);
    }
  }
});
