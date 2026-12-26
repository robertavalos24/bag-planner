// The 3D bag's surfaces: every face points out of the bag, uv runs in centimetres, and quilting stays inside
// its panel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { densify, wallGeometry, bandGeometry, quiltLines, panelGeometry, gussetGeometry, beadCap, beadGeometry, ripple, waviness, wallRipple, WAVE, waveDepth, edgeBand, creased, pillowed } from '../src/shapes3d.js';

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

test('a bead ends in a cap that rises only as far as asked beyond its end', () => {
  const far = (g, end, t) => { const p = g.attributes.position; let most = -Infinity, wide = 0; for (let i = 0; i < p.count; i++) { const d = [p.getX(i) - end[0], p.getY(i) - end[1], p.getZ(i) - end[2]], along = d[0] * t[0] + d[1] * t[1] + d[2] * t[2]; most = Math.max(most, along); wide = Math.max(wide, Math.hypot(d[0] - along * t[0], d[1] - along * t[1], d[2] - along * t[2])); } return { most, wide }; };
  // a ball by default, as round as the bead: it stands a whole radius proud of where the bead stops
  const ball = far(beadCap([0, 9, 0], [0, 10, 0], 1), [0, 10, 0], [0, 1, 0]);
  assert.ok(Math.abs(ball.most - 1) < 1e-6 && Math.abs(ball.wide - 1) < 1e-6, JSON.stringify(ball));
  // a low dome: as wide as the bead, so it closes the end, but only a little higher than it
  const low = far(beadCap([0, 9, 0], [0, 10, 0], 1.06, 0.3), [0, 10, 0], [0, 1, 0]);
  assert.ok(Math.abs(low.most - 0.3) < 1e-6, 'rises 3 mm, got ' + low.most);
  assert.ok(Math.abs(low.wide - 1.06) < 1e-6, 'as wide as the bead, got ' + low.wide);
  // it follows the way the bead was going, whatever that is
  const t = [0.6, 0.8, 0], lean = far(beadCap([4 - 0.6, 5 - 0.8, 2], [4, 5, 2], 0.5, 0.1), [4, 5, 2], t);
  assert.ok(Math.abs(lean.most - 0.1) < 1e-6 && Math.abs(lean.wide - 0.5) < 1e-6, JSON.stringify(lean));
  // and its faces look outwards, so it is lit like the bead
  const g = beadCap([0, 9, 0], [0, 10, 0], 1, 0.3), p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) assert.ok(n.getX(i) * p.getX(i) + n.getY(i) * (p.getY(i) - 10) + n.getZ(i) * p.getZ(i) > -1e-6, 'normal ' + i + ' faces in');
});

// ---------- leather is never quite flat ----------
// A panel held at its seams bows out, and across that it wanders a little: a millimetre or so, over a hand's width.
// Drawn dead smooth it reads as a sheet of card. The wander is what makes a glazed panel's sheen move, and a matt
// one's light fall unevenly, as on a real bag.
test('a sheet wanders gently: never far, never suddenly, as much up as down', () => {
  let lo = Infinity, hi = -Infinity, sum = 0, n = 0;
  for (let u = -4; u <= 4; u += 0.05) for (let v = -4; v <= 4; v += 0.05) {
    const r = ripple(u, v);
    lo = Math.min(lo, r); hi = Math.max(hi, r); sum += r; n++;
    assert.ok(Math.abs(ripple(u + 0.01, v) - r) < 0.12 && Math.abs(ripple(u, v + 0.01) - r) < 0.12, `no sudden step at ${u}, ${v}`);
  }
  assert.ok(lo >= -1.3 && hi <= 1.3, `within its bounds: ${lo} to ${hi}`);
  assert.ok(lo < -0.8 && hi > 0.8, `it rises and falls: ${lo} to ${hi}`);
  assert.ok(Math.abs(sum / n) < 0.05, 'as much one way as the other: ' + sum / n);
});

test('its pattern does not come round again within a bag: a wave is one unit long, a bag five across', () => {
  for (const [du, dv] of [[1, 0], [0, 1], [2, 0], [0, 2], [3, 1], [5, 0], [0, 5], [4, 3]]) {
    let diff = 0, m = 0;
    for (let u = 0; u < 3; u += 0.1) for (let v = 0; v < 3; v += 0.1) { diff += Math.abs(ripple(u + du, v + dv) - ripple(u, v)); m++; }
    assert.ok(diff / m > 0.2, `moved ${du}, ${dv} it is another pattern (${(diff / m).toFixed(2)})`);
  }
});

const PANEL = [[-10, 0], [10, 0], [10, 16], [-10, 16]]; // a panel 20 wide and 16 high
test("a panel's waviness is nothing at its seams or beyond them, and never deeper than it is told", () => {
  const w = waviness(PANEL, 0.08, 12);
  for (let x = -11; x <= 11; x += 0.5) for (const y of [0, 16, -1, 17]) assert.equal(w(x, y), 0, `at ${x}, ${y}`);
  for (let y = 0; y <= 16; y += 0.5) for (const x of [-10, 10, -11, 11]) assert.equal(w(x, y), 0, `at ${x}, ${y}`);
  let most = 0;
  for (let x = -10; x <= 10; x += 0.25) for (let y = 0; y <= 16; y += 0.25) {
    const v = w(x, y);
    assert.ok(Math.abs(v) <= 0.08 * 1.3 + 1e-12, `at ${x}, ${y}: ${v}`);
    most = Math.max(most, Math.abs(v));
  }
  assert.ok(most > 0.04, 'and it does wander: ' + most);
});

test('with no depth there is no waviness, and two panels of one bag do not wander alike', () => {
  const flat = waviness(PANEL, 0, 12), a = waviness(PANEL, 0.08, 12), b = waviness(PANEL, 0.08, 12, [5.3, 2.9]);
  let diff = 0, n = 0;
  for (let x = -9; x <= 9; x += 0.5) for (let y = 1; y <= 15; y += 0.5) { assert.equal(flat(x, y), 0); diff += Math.abs(a(x, y) - b(x, y)); n++; }
  assert.ok(diff / n > 0.02, 'the back is not the front over again: ' + diff / n);
});

test('every leather wanders a little, a soft one more, a big panel more; never more than a couple of millimetres', () => {
  assert.ok(WAVE.len >= 8 && WAVE.len <= 16, 'a wave about a hand wide');
  assert.ok(waveDepth(0, 20) > 0.01, 'even the stiffest');
  assert.ok(waveDepth(0.03, 20) > waveDepth(0.008, 20), 'tumbled more than box calf');
  assert.ok(waveDepth(0.03, 40) > waveDepth(0.03, 20), 'more across a big panel');
  assert.ok(waveDepth(0.008, 20) * 1.3 < 0.08, 'box calf: under a millimetre');
  assert.ok(waveDepth(0.035, 50) * 1.3 < 0.3, 'the softest, on the biggest bag');
});

test("a round wall's waviness joins up round the back, and is nothing at its base and its rim", () => {
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k <= 1.0001; k += 0.05) for (let a = -Math.PI; a < Math.PI; a += 0.1) {
    const r = wallRipple(a, k);
    assert.ok(Math.abs(wallRipple(a + 2 * Math.PI, k) - r) < 1e-9, `joins up at ${a}, ${k}`);
    assert.ok(Math.abs(r) <= 1.3);
    lo = Math.min(lo, r); hi = Math.max(hi, r);
  }
  for (let a = -Math.PI; a < Math.PI; a += 0.1) {
    for (const k of [0, 1]) assert.ok(Math.abs(wallRipple(a, k)) < 1e-12, `at the seam ${k}`);
    for (const k of [-0.1, 1.1]) assert.equal(wallRipple(a, k), 0);
  }
  assert.ok(lo < -0.6 && hi > 0.6, `it rises and falls: ${lo} to ${hi}`);
});

// ---------- the shade a flap throws close under its edge ----------
// A flap lying on a bag's front keeps the light off the leather right under its edge. A band of shade is laid on
// the front there: darkest at the edge, gone a centimetre out, a little under the flap so no light shows between.
// The flap here is 16 wide and hangs 10 down a front 20 wide and 20 high; its cut edge runs down its right side,
// along the bottom and up the left.
const FLAP = densify([[8, 20], [8, 10], [-8, 10], [-8, 20]], 0.5);
const underFlap = (x, y) => Math.abs(x) < 8 && y > 10 && y < 20.5;
const onFront = (w = 10) => (x, y) => Math.abs(x) <= w - 0.12 && y >= 0.1 && y <= 19.9;
const at = (b, x, y) => { const i = FLAP.findIndex((p) => Math.abs(p[0] - x) < 1e-9 && Math.abs(p[1] - y) < 1e-9); assert.ok(i >= 0, `the edge passes ${x}, ${y}`); return { pts: b.pts.slice(5 * i, 5 * i + 5), shade: b.shade.slice(5 * i, 5 * i + 5) }; };

test('the band has five points at each point of the edge: one under the flap, one on the edge, three out from it', () => {
  const b = edgeBand(FLAP, underFlap, onFront());
  assert.equal(b.pts.length, 5 * FLAP.length);
  assert.equal(b.shade.length, 5 * FLAP.length);
  FLAP.forEach((p, i) => assert.deepEqual(b.pts[5 * i + 1], p, 'the second is on the edge'));
  for (const [x, y] of [[0, 10], [-5, 10], [5, 10], [8, 15], [-8, 15]]) {
    const { pts } = at(b, x, y);
    assert.ok(underFlap(...pts[0]), `under the flap at ${x}, ${y}`);
    for (const p of pts.slice(2)) assert.ok(!underFlap(...p), `out from under it at ${x}, ${y}`);
    const far = pts.map((p) => Math.hypot(p[0] - x, p[1] - y));
    assert.ok(Math.abs(far[0] - 0.3) < 1e-9, 'a little way under');
    assert.ok(far[2] < far[3] && far[3] < far[4], 'each further out');
  }
});

test('it is darkest at the edge and clear at its rim', () => {
  const b = edgeBand(FLAP, underFlap, onFront()), { shade } = at(b, 0, 10);
  assert.equal(shade[0], 0.55);
  assert.equal(shade[1], 0.55);
  assert.equal(shade[4], 1);
  assert.ok(shade[1] < shade[2] && shade[2] < shade[3] && shade[3] < shade[4]);
  const deep = edgeBand(FLAP, underFlap, onFront(), { dark: 0.3 });
  assert.equal(at(deep, 0, 10).shade[1], 0.3, 'as dark as it is told');
});

test('it is a centimetre wide towards the light and half as wide again away from it', () => {
  const b = edgeBand(FLAP, underFlap, onFront()), rim = (x, y) => at(b, x, y).pts[4];
  // the lamp is up to the left: the left edge faces it, the bottom edge faces away
  assert.ok(Math.abs(rim(-8, 15)[0] - -9) < 1e-9, 'a centimetre out from the left edge');
  assert.ok(Math.abs(rim(0, 10)[1] - (10 - 1.47)) < 1e-9, 'nearly half as much again under the bottom edge');
  assert.ok(Math.abs(rim(8, 15)[0] - (8 + 1.175)) < 1e-9, 'and a little more out from the right edge');
  const wide = edgeBand(FLAP, underFlap, onFront(), { width: 2 });
  assert.ok(Math.abs(at(wide, -8, 15).pts[4][0] - -10) < 1e-9, 'as wide as it is told');
});

test('where the band would run off the front it is left clear: beside a flap as wide as the bag, and at the top', () => {
  const b = edgeBand(FLAP, underFlap, onFront());
  assert.deepEqual(at(b, 8, 20).shade, [1, 1, 1, 1, 1], 'at the fold, where the front ends');
  assert.equal(at(b, 8, 15).shade[1], 0.55, 'beside the flap, on a front wider than it');
  const narrow = edgeBand(FLAP, underFlap, onFront(8.4));
  assert.deepEqual(at(narrow, 8, 15).shade, [1, 1, 1, 1, 1], 'beside the flap, on a front no wider than it');
  assert.deepEqual(at(narrow, -8, 15).shade, [1, 1, 1, 1, 1]);
  assert.equal(at(narrow, 0, 10).shade[1], 0.55, 'and still under its bottom edge');
});

test('its triangles face out of the front whichever way the edge runs, eight between each pair of points', () => {
  for (const edge of [FLAP, [...FLAP].reverse()]) {
    const b = edgeBand(edge, underFlap, onFront());
    assert.equal(b.idx.length, 3 * 8 * (edge.length - 1));
    let area = 0;
    for (let t = 0; t < b.idx.length; t += 3) {
      const [p, q, r] = [b.idx[t], b.idx[t + 1], b.idx[t + 2]].map((i) => b.pts[i]), z = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      assert.ok(z > -1e-9, `triangle ${t / 3} faces the bag`);
      area += z / 2;
    }
    assert.ok(area > 30, 'and they cover the band: ' + area);
  }
});

// ---------- a piece of cut metal ----------
// three.js draws a piece cut from an outline with every facet flat. For a plate with rounded corners that is right
// across its edges (the rim of its face, the foot of its chamfer) and wrong round its corners, which are drawn as a
// few flats each and showed as such once the metal was polished.
const vertices = (g) => { const p = g.attributes.position, n = g.attributes.normal, out = []; for (let i = 0; i < p.count; i++) out.push({ p: [p.getX(i), p.getY(i), p.getZ(i)], n: [n.getX(i), n.getY(i), n.getZ(i)] }); return out; };
const near = (a, b, tol = 1e-6) => a.every((v, i) => Math.abs(v - b[i]) < tol);
test('creased normals: faces that meet at a slight angle are drawn as one round surface, faces that meet at an edge keep the edge', () => {
  // a rod of 24 flats, 15° from each to the next, with flat ends
  const g = creased(new THREE.CylinderGeometry(1, 1, 2, 24).toNonIndexed(), 25);
  let wall = 0, ends = 0;
  for (const { p, n } of vertices(g)) {
    assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-6, 'one long');
    if (Math.abs(n[1]) > 0.5) { ends++; assert.ok(near(n, [0, Math.sign(p[1]), 0]), 'an end is flat right up to its rim: ' + n); }
    else { wall++; const r = Math.hypot(p[0], p[2]); assert.ok(near(n, [p[0] / r, 0, p[2] / r]), 'round the rod the normal points straight out: ' + n); }
  }
  assert.equal(wall, 24 * 6);
  assert.equal(ends, 2 * 24 * 3);
});
test('flats that meet at more than the angle given stay flats', () => {
  const g = creased(new THREE.CylinderGeometry(1, 1, 2, 24).toNonIndexed(), 10), vs = vertices(g);
  // each flat of the rod keeps the one normal over all its six corners
  for (let f = 0; f < 24; f++) {
    const six = vs.slice(f * 6, f * 6 + 6);
    for (const v of six) assert.ok(near(v.n, six[0].n), 'flat ' + f);
    assert.ok(Math.abs(six[0].n[1]) < 1e-9);
  }
  assert.ok(!near(vs[0].n, vs[6].n), 'and the next flat has its own');
});
test('it gives the piece back, with as many corners as it had', () => {
  const g = new THREE.BoxGeometry(1, 2, 3).toNonIndexed(), n = g.attributes.position.count;
  assert.equal(creased(g, 25), g);
  assert.equal(g.attributes.position.count, n);
  for (const { n: nn } of vertices(g)) assert.equal(nn.filter((v) => Math.abs(v) > 1e-9).length, 1, 'a box keeps its six flat faces: ' + nn);
});

// A polished plate that is dead flat mirrors one spot of the room all over, and reads as a sticker. A real one is
// very slightly pillowed, so the room slides across it. The plate here stays flat, and its face is lit as if it rose
// a little towards its middle.
test('a pillowed face is lit as a low dome: its normals lean out from the middle, more the further out, the same all round', () => {
  const lean = 0.15, g = pillowed(creased(new THREE.BoxGeometry(4, 2, 0.5).toNonIndexed(), 25), lean), k = Math.tan(lean) / 2;
  let face = 0;
  for (const { p, n } of vertices(g)) {
    assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-6, 'one long');
    if (p[2] > 0 && n[2] > 0.5) {
      face++;
      const want = [k * p[0], k * p[1], 1], l = Math.hypot(...want);
      assert.ok(near(n, want.map((v) => v / l)), `at ${p}: ${n}`);
      assert.ok(Math.abs(Math.atan2(Math.abs(n[0]), n[2]) - lean) < 1e-6, 'by the angle given at the ends of its width');
    } else assert.equal(n.filter((v) => Math.abs(v) > 1e-9).length, 1, 'the other faces are as they were: ' + n);
  }
  assert.equal(face, 6);
});
test('only the face that looks straight out is pillowed, and the piece is given back', () => {
  const g = creased(new THREE.CylinderGeometry(1, 1, 2, 24).toNonIndexed(), 25).rotateX(Math.PI / 2), before = vertices(g);
  assert.equal(pillowed(g, 0.2), g);
  vertices(g).forEach((v, i) => {
    if (before[i].n[2] > 0.99) assert.ok(Math.hypot(v.p[0], v.p[1]) < 1e-6 ? near(v.n, [0, 0, 1]) : v.n[2] < 1 - 1e-6, 'the end that looks out leans, but for its middle');
    else assert.ok(near(v.n, before[i].n), 'the rest is as it was');
  });
});

// ---------- a ring of wire ----------
test('a bead is as round as asked: eight flats round it for a painted edge, more for polished wire', () => {
  const line = [[0, 0, 0], [1, 0, 0], [2, 0.5, 0]];
  assert.equal(beadGeometry(line, 0.1).parameters.radialSegments, 8);
  assert.equal(beadGeometry(line, 0.1, false, 14).parameters.radialSegments, 14);
});
test('and as finely stepped along its length: four steps to the centimetre, or as many as asked', () => {
  const line = [[0, 0, 0], [5, 0, 0], [5, 5, 0]];
  assert.equal(beadGeometry(line, 0.1).parameters.tubularSegments, 40);
  assert.equal(beadGeometry(line, 0.1, false, 8, 8).parameters.tubularSegments, 80);
});
