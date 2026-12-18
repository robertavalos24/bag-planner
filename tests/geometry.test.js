import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roundPoly, punch, subPath } from '../src/geometry.js';

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const span = (pts, k) => [Math.min(...pts.map((q) => q[k])), Math.max(...pts.map((q) => q[k]))];

test('a corner next to a square corner may use the whole edge', () => {
  // a 24 cm wide, 13 cm long flap with 11 cm corners keeps a straight end of 24 - 2 x 11 = 2 cm
  const p = roundPoly([[-12, 0], [12, 0], [12, -13], [-12, -13]], [0, 0, 11, 11]);
  const [x0, x1] = span(p.filter(([, y]) => near(y, -13)), 0);
  assert.ok(near(x0, -1) && near(x1, 1), `straight end runs from ${x0} to ${x1}`);
});

test('two rounded corners on one edge share it, giving a true semicircle end', () => {
  const p = roundPoly([[0, 0], [10, 0], [10, 2], [0, 2]], [1, 1, 1, 1]);
  // a 2 cm wide strap with 1 cm corners touches its end line only at mid-width
  const onEnd = p.filter(([x]) => x < 1e-9);
  assert.ok(onEnd.length >= 1 && onEnd.every(([, y]) => near(y, 1)), JSON.stringify(onEnd));
});

test('large corners are smooth enough to cut: no facet strays 0.1 mm from the true arc', () => {
  // a 12 cm corner on a 30 cm square; the arc is centred on (12, 12)
  const p = roundPoly([[0, 0], [30, 0], [30, 30], [0, 30]], [12, 0, 0, 0]);
  let worst = 0;
  for (let i = 0; i + 1 < p.length; i++) {
    const m = [(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2];
    if (m[0] < 12 && m[1] < 12) worst = Math.max(worst, 12 - Math.hypot(m[0] - 12, m[1] - 12));
  }
  assert.ok(worst <= 0.01, `a facet sits ${(worst * 10).toFixed(3)} mm inside the arc`);
});

test('punch puts a hole on every sharp corner and spaces the rest evenly', () => {
  const corners = [[0, 0], [4, 0], [4, 2], [0, 2]];
  const { holes } = punch(corners, 0.4, { closed: true });
  assert.equal(holes.length, 30); // 10 + 5 + 10 + 5 gaps of 4 mm
  for (const c of corners) assert.ok(holes.some((h) => near(h[0], c[0]) && near(h[1], c[1])), `no hole on corner ${c}`);
  holes.forEach((h, i) => {
    const q = holes[(i + 1) % holes.length];
    assert.ok(near(Math.hypot(h[0] - q[0], h[1] - q[1]), 0.4));
  });
});

test('punch stretches the spacing a little so the run still ends on the corner', () => {
  // 4.1 cm at a 4 mm pitch is 10.25 gaps: use 10 gaps of 4.1 mm
  const { holes } = punch([[0, 0], [4.1, 0], [4.1, 2], [0, 2]], 0.4, { closed: true });
  const bottom = holes.filter((h) => near(h[1], 0)).sort((a, b) => a[0] - b[0]);
  assert.equal(bottom.length, 11);
  assert.ok(near(bottom[1][0] - bottom[0][0], 0.41));
  assert.ok(near(bottom.at(-1)[0], 4.1));
});

test('punch on an open line includes both ends', () => {
  const { holes } = punch([[0, 0], [2, 0]], 0.4, { closed: false });
  assert.deepEqual(holes.map((h) => +h[0].toFixed(6)), [0, 0.4, 0.8, 1.2, 1.6, 2]);
});

test('punch walks round a smooth loop with no corners at one even spacing', () => {
  const ring = Array.from({ length: 360 }, (_, i) => [10 * Math.cos(i * Math.PI / 180), 10 * Math.sin(i * Math.PI / 180)]);
  const { holes } = punch(ring, 0.4, { closed: true });
  assert.equal(holes.length, 157); // 62.83 cm / 4 mm = 157.08
});

test('punch keeps a hole on a point it is told to, even where the line does not turn', () => {
  // a straight 3 cm line with a forced hole 1.1 cm along: 3 gaps before it, 5 after
  const { holes } = punch([[0, 0], [1.1, 0], [3, 0]], 0.4, { closed: false, anchors: [[1.1, 0]] });
  assert.ok(holes.some((h) => near(h[0], 1.1)));
  assert.equal(holes.length, 9);
});

test('subPath follows a closed outline from one point on it to another', () => {
  const sq = [[0, 0], [4, 0], [4, 4], [0, 4]];
  assert.deepEqual(subPath(sq, [2, 0], [4, 3]), [[2, 0], [4, 0], [4, 3]]);
  // carries on past the end of the list
  assert.deepEqual(subPath(sq, [0, 2], [3, 0]), [[0, 2], [0, 0], [3, 0]]);
});
