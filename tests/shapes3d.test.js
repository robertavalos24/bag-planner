// The 3D bag's surfaces: every face points out of the bag, uv runs in centimetres, and quilting stays inside
// its panel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { densify, wallGeometry, bandGeometry, quiltLines, panelGeometry, gussetGeometry } from '../src/shapes3d.js';

// the triangles of g whose front faces towards centre(m), m being the triangle's middle
function inward(g, centre) {
  const p = g.attributes.position.array, ix = g.index.array;
  let n = 0;
  for (let t = 0; t < ix.length; t += 3) {
    const [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]].map((i) => [p[3 * i], p[3 * i + 1], p[3 * i + 2]]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const m = [0, 1, 2].map((d) => (a[d] + b[d] + c[d]) / 3), o = centre(m);
    if (nn[0] * (m[0] - o[0]) + nn[1] * (m[1] - o[1]) + nn[2] * (m[2] - o[2]) < 0) n++;
  }
  return { n, of: ix.length / 3 };
}

test('densify adds points along each straight run, in 2D or 3D, open or closed', () => {
  assert.deepEqual(densify([[0, 0], [3, 0]], 1), [[0, 0], [1, 0], [2, 0], [3, 0]]);
  assert.equal(densify([[0, 0], [2, 0], [2, 2], [0, 2]], 1, true).length, 8);
  assert.deepEqual(densify([[0, 0, 0], [0, 0, 1]], 0.5), [[0, 0, 0], [0, 0, 0.5], [0, 0, 1]]);
  assert.deepEqual(densify([[0, 0], [0.5, 0]], 1), [[0, 0], [0.5, 0]], 'a short run stays as it is');
});

test("a bucket's wall faces out all the way round, its uv in cm round the wall and up the slant", () => {
  const g = wallGeometry(10, 12, 20, { n: 16, rows: 2 });
  assert.deepEqual(inward(g, (m) => [0, m[1], 0]), { n: 0, of: 64 });
  const uv = g.attributes.uv.array;
  let umax = 0, vmax = 0;
  for (let i = 0; i < uv.length; i += 2) { umax = Math.max(umax, uv[i]); vmax = Math.max(vmax, uv[i + 1]); }
  assert.ok(Math.abs(umax - Math.PI * 12) < 1e-4, 'half way round the top, from the seam at the back');
  assert.ok(Math.abs(vmax - Math.hypot(20, 2)) < 1e-4, 'up the slant');
});

test("a gusset faces out of the bag, and its grain runs up both sides from the middle of the base", () => {
  // the U of a bag 20 cm wide and 10 cm tall: down the left side, across the base and up the right
  const path = densify([[-10, 10], [-10, 0], [10, 0], [10, 10]], 1), g = gussetGeometry(path, 8, { nz: 4 });
  assert.equal(inward(g, (m) => [0, 5, m[2]]).n, 0);
  const p = g.attributes.position.array, uv = g.attributes.uv.array, at = {};
  for (let i = 0; i < uv.length / 2; i++) at[[p[3 * i], p[3 * i + 1], p[3 * i + 2]].map((v) => Math.round(v)).join(',')] = [uv[2 * i], uv[2 * i + 1]];
  assert.deepEqual(at['0,0,-4'], [-4, 0], 'the middle of the base, at the back edge');
  assert.deepEqual(at['0,0,4'], [4, 0], 'across the depth in cm');
  assert.deepEqual(at['-10,10,0'], [0, 20], 'the top of the left side: 10 cm of base, then 10 cm up');
  assert.deepEqual(at['10,10,0'], at['-10,10,0'], 'the right side runs up the same way');
  assert.ok(at['10,4,0'][1] < at['10,8,0'][1], 'further up the side is further up the grain');
});

test('a strap faces out on every side, ends included, and its uv runs along it in cm', () => {
  const path = densify([[0, 0, 0], [10, 0, 0]], 1), ups = path.map(() => [0, 0, 1]);
  const g = bandGeometry(path, ups, 2.5, 0.3);
  const r = inward(g, () => [5, 0, 0]);
  assert.equal(r.n, 0, `${r.n} of ${r.of} faces point in`);
  const p = g.attributes.position.array;
  let zmax = -1, xmax = -1;
  for (let i = 0; i < p.length; i += 3) { zmax = Math.max(zmax, p[i + 2]); xmax = Math.max(xmax, Math.abs(p[i + 1])); }
  assert.ok(Math.abs(zmax - 0.15) < 1e-6, 'half its thickness up: ' + zmax);
  assert.ok(xmax > 1.2 && xmax <= 1.25 + 1e-6, 'about half its width across, its rounded edge inside it: ' + xmax);
  const uv = g.attributes.uv.array;
  let umax = 0;
  for (let i = 0; i < uv.length; i += 2) umax = Math.max(umax, uv[i]);
  assert.ok(Math.abs(umax - 10) < 1e-9);
});

test('a panel faces the way it is told, bows out from its edge, and its uv is its x and y in cm', () => {
  const sq = [[-5, 0], [5, 0], [5, 8], [-5, 8]];
  for (const dir of [1, -1]) {
    const g = panelGeometry(sq, { z: 2, dir, puff: 0.5 }), n = g.attributes.normal.array, p = g.attributes.position.array, uv = g.attributes.uv.array;
    for (let i = 0; i < n.length; i += 3) assert.ok(n[i + 2] * dir > 0, 'normal ' + dir);
    let deepest = 0;
    for (let i = 0, j = 0; i < p.length; i += 3, j += 2) {
      assert.deepEqual([uv[j], uv[j + 1]], [p[i], p[i + 1]]);
      deepest = Math.max(deepest, (p[i + 2] - 2) * dir);
    }
    assert.ok(deepest > 0.3 && deepest <= 0.5 + 1e-9, 'bows out by up to puff: ' + deepest);
  }
});

test('quilting runs on both diagonals, q cm apart, and only inside the panel', () => {
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]], lines = quiltLines(sq, 4);
  assert.equal(lines.length, 9);
  for (const [[x1, y1], [x2, y2]] of lines) {
    assert.ok(Math.abs(Math.abs(x2 - x1) - Math.abs(y2 - y1)) < 1e-9, 'diagonal');
    for (const v of [x1, y1, x2, y2]) assert.ok(v >= -1e-9 && v <= 10 + 1e-9, 'inside');
  }
  assert.deepEqual(quiltLines(sq, 0), []);
});
