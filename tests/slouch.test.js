// How a soft bag settles when it stands empty (src/slouch.js): how much a leather gives, the one smooth move that
// takes every point of the bag to where it settles, and that move made on a built bag, piece by piece.
import './support/canvas.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MAT } from '../src/data.js';
import { softness } from '../src/pliable.js';
import { slackOf, slouch, slump } from '../src/slouch.js';
import { undo } from './support/as-cut.js';

const give = (type, thick = 1.6) => slackOf(softness(MAT[type].puff), MAT[type].crochet ? null : thick);
const moved = (w, p) => { const q = w.at(...p); return [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; };
// a tote and a bucket, as soft as leather comes
const TOTE = { W: 36, Wt: 36, H: 32, D: 12 }, BUCKET = { round: true, W: 22, Wt: 37, H: 28 };

test('a firm leather stands as it is cut; a soft one gives, a softer one more, and crochet most', () => {
  for (const type of ['box', 'vegtan', 'croc', 'lizard', 'stingray', 'fine']) assert.equal(give(type), 0, type + ' does not give');
  assert.ok(give('pebbled') > 0.15 && give('pebbled') < 0.6, 'pebbled gives a little: ' + give('pebbled'));
  assert.ok(give('tumbled') > give('pebbled') + 0.3, 'tumbled gives far more than pebbled');
  assert.ok(give('suede') > give('pebbled') + 0.3, 'so does suede');
  assert.ok(give('tumbled') <= 1.0001, 'tumbled, at the usual thickness, is the measure: ' + give('tumbled'));
  for (const type of ['rib', 'single', 'bobble']) assert.ok(give(type) >= give('tumbled') - 1e-9, type + ' crochet gives at least as much as the softest leather');
});

test('a thin leather gives more than a thick one, and the thickest soft leather still gives', () => {
  const by = [1, 1.2, 1.6, 2, 2.4, 3.2].map((t) => give('tumbled', t));
  for (let i = 1; i < by.length; i++) assert.ok(by[i] <= by[i - 1] + 1e-9, 'never more as it thickens: ' + by);
  assert.ok(by[0] > by[2] * 1.2, 'at 1 mm clearly more than at 1.6 mm');
  assert.ok(by.at(-1) < by[2] * 0.75 && by.at(-1) > 0.3, 'at 3.2 mm clearly less, yet it gives: ' + by.at(-1));
  assert.equal(give('box', 1), 0, 'a firm leather does not give however thin');
  // yarn is not measured in millimetres of leather: its thickness makes no difference
  assert.equal(slackOf(softness(MAT.rib.puff), null), slackOf(softness(MAT.rib.puff)));
});

test('a bag that does not give has nothing to settle', () => {
  assert.equal(slouch({ ...TOTE, slack: 0 }), null);
  assert.ok(slouch({ ...TOTE, slack: 0.3 }));
});

test('a soft tote stands on its base and keeps its corners: nothing moves along the base, nor up its four corner seams', () => {
  const w = slouch({ ...TOTE, slack: 1 });
  for (const p of [[0, 0, 0], [7, 0, 6], [-18, 0, -6], [3, -0.1, 2], [0, -5, 0]]) assert.deepEqual(w.at(...p), p, 'on or under the base: ' + p);
  for (const sx of [1, -1]) for (const sz of [1, -1]) for (const y of [0, 5, 16, 27, 32]) {
    const d = moved(w, [18 * sx, y, 6 * sz]);
    assert.ok(Math.hypot(...d) < 1e-9, `the corner seam at height ${y}: ${d}`);
  }
});

test("its top edge dips between the corners and its mouth parts a little: most at the middle, the back as the front", () => {
  const w = slouch({ ...TOTE, slack: 1 }), mid = moved(w, [0, 32, 6]), back = moved(w, [0, 32, -6]);
  assert.ok(mid[1] < -0.5 && mid[1] > -1.6, 'the middle of the front edge is lower by ' + -mid[1]);
  assert.ok(mid[2] > 0.3 && mid[2] < 2, 'and stands out by ' + mid[2]);
  assert.ok(Math.abs(back[1] - mid[1]) < 0.4 && back[2] < -0.3, 'the back edge dips too, and stands out the other way');
  // from the corner to the middle it only goes down
  let was = 0;
  for (let x = 18; x >= 0; x -= 1.5) { const d = moved(w, [x, 32, 6])[1]; assert.ok(d <= was + 0.12, `lower towards the middle (at ${x}: ${d})`); was = Math.min(was, d); }
  // and the panel's lower half hardly moves down
  assert.ok(Math.abs(moved(w, [0, 8, 6])[1]) < 0.25 * -mid[1], 'low on the panel it has hardly dipped');
});

test('the edge hangs between its corners as a line held at two points does: it leaves each corner at a slope, and does not lie flat there as if it were clamped', () => {
  const w = slouch({ ...TOTE, slack: 1 }), mid = moved(w, [0, 32, 6]);
  // a tenth of the way in from a corner it has already come down, and out, by a good part of what the middle has
  for (const x of [16.2, -16.2]) {
    const d = moved(w, [x, 32, 6]);
    assert.ok(d[1] / mid[1] > 0.12 && d[1] / mid[1] < 0.3, `at ${x} the edge has dipped by ${(d[1] / mid[1]).toFixed(3)} of the middle's dip`);
    assert.ok(d[2] / mid[2] > 0.08 && d[2] / mid[2] < 0.4, `and stands out by ${(d[2] / mid[2]).toFixed(3)} of the middle's`);
  }
  // half way from the corner to the middle it is three quarters of the way down: a smile, not a step
  const half = moved(w, [9, 32, 6])[1] / mid[1];
  assert.ok(half > 0.68 && half < 0.82, 'half way in: ' + half);
  // and what lies just beyond the corner seam, in the gusset's bow, is not pulled down with the panel
  for (const x of [18.2, -18.2]) { const d = moved(w, [x, 32, 6]); assert.ok(Math.abs(d[1]) < 1e-9 && Math.abs(d[2]) < 1e-9, 'beyond the seam nothing dips'); }
});

test('its gusset folds inwards towards the top, along the middle of its depth: both sides alike, and not at the seams', () => {
  const w = slouch({ ...TOTE, slack: 1 }), top = moved(w, [18, 32, 0]);
  assert.ok(top[0] < -0.6 && top[0] > -2.5, 'the right gusset has folded in by ' + -top[0]);
  assert.ok(Math.abs(moved(w, [-18, 32, 0])[0] + top[0]) < 1e-9, 'the left one as far, the other way');
  assert.ok(moved(w, [18, 16, 0])[0] > top[0] / 2, 'half way up, less than half as far');
  assert.ok(Math.abs(moved(w, [18, 5, 0])[0]) < 1e-9, 'near the base, not at all');
  assert.ok(Math.abs(moved(w, [18, 32, 5.99])[0]) < 0.02, 'nor where it is sewn to the front');
  // it folds as a sheet held along two seams does: it leaves each seam at a slope, and does not stand flat beside it
  for (const z of [5.4, -5.4]) { const share = moved(w, [18, 32, z])[0] / top[0]; assert.ok(share > 0.12 && share < 0.3, `a tenth of the way in from a seam (z ${z}) it has folded by ${share.toFixed(3)} of the middle's fold`); }
  const half = moved(w, [18, 32, 3])[0] / top[0];
  assert.ok(half > 0.68 && half < 0.82, 'and half way in, by three quarters: ' + half);
});

test('what stands above the top edge goes with the edge under it, and no further: a handle is not stretched', () => {
  const w = slouch({ ...TOTE, slack: 1 });
  for (const [x, z] of [[0, 6], [8, 6.3], [-8, -6.3], [4, 0]]) {
    const edge = moved(w, [x, 32, z]), over = moved(w, [x, 52, z]);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(edge[i] - over[i]) < 1e-9, `20 cm over (${x}, ${z}) as at the edge`);
  }
});

test('half as soft, it settles less: the move grows with how much the leather gives', () => {
  const full = slouch({ ...TOTE, slack: 1 }), half = slouch({ ...TOTE, slack: 0.5 });
  for (const p of [[0, 32, 6], [18, 32, 0], [9, 20, 6], [0, 30, -6]]) {
    const a = Math.hypot(...moved(full, p)), b = Math.hypot(...moved(half, p));
    assert.ok(b < a * 0.7 && b > a * 0.3, `at ${p}: ${b} against ${a}`);
  }
});

// the move as a smooth one: how it changes from a point to its neighbours, by trying
const turnAt = (w, p, h = 1e-4) => {
  const a = w.at(...p), cols = [0, 1, 2].map((i) => { const q = [...p]; q[i] += h; const b = w.at(...q); return [0, 1, 2].map((k) => (b[k] - a[k]) / h); });
  const [c0, c1, c2] = cols;
  return c0[0] * (c1[1] * c2[2] - c1[2] * c2[1]) - c1[0] * (c0[1] * c2[2] - c0[2] * c2[1]) + c2[0] * (c0[1] * c1[2] - c0[2] * c1[1]);
};
test('settling folds nothing over and tears nothing: no part of the bag is squeezed or stretched by much, and no point jumps', () => {
  // the planner's own bags, and the narrowest, widest, deepest, thinnest, tallest and lowest its sliders allow
  const shapes = [TOTE, { W: 30, Wt: 30, H: 20, D: 16 }, { W: 20, Wt: 28, H: 45, D: 4 }, { W: 10, Wt: 10, H: 50, D: 25 }, { W: 60, Wt: 60, H: 8, D: 3 }, { W: 60, Wt: 40, H: 50, D: 25 },
    BUCKET, { round: true, W: 12, Wt: 12, H: 40 }, { round: true, W: 45, Wt: 60, H: 8 }, { round: true, W: 10, Wt: 10, H: 50 }];
  for (const shape of shapes) {
    const w = slouch({ ...shape, slack: 1.25 }), big = Math.max(shape.W, shape.Wt, shape.H), half = Math.max(shape.W, shape.Wt) / 2 + 1, deep = shape.round ? half : shape.D / 2 + 1;
    for (let i = 0; i <= 14; i++) for (let j = 0; j <= 16; j++) for (let k = 0; k <= 8; k++) {
      const p = [-half + (2 * half * i) / 14, (shape.H * 1.3 * j) / 16, -deep + (2 * deep * k) / 8], d = moved(w, p), vol = turnAt(w, p);
      assert.ok(Math.hypot(...d) < 0.09 * big, `${JSON.stringify(shape)} at ${p}: moved ${d}`);
      assert.ok(vol > 0.6 && vol < 1.5, `${JSON.stringify(shape)} at ${p}: squeezed to ${vol}`);
      // a step of a tenth of a millimetre never takes a point more than a little further
      const e = moved(w, [p[0] + 0.01, p[1] + 0.01, p[2] + 0.01]);
      assert.ok(Math.hypot(e[0] - d[0], e[1] - d[1], e[2] - d[2]) < 0.02, `${JSON.stringify(shape)} at ${p}: a jump`);
    }
  }
});

test("a soft bucket stands on its base; its rim dips at the front and the back, between where the strap holds it, and its mouth narrows to an oval", () => {
  const w = slouch({ ...BUCKET, slack: 1 }), R = 18.5;
  for (const p of [[0, 0, 0], [11, 0, 0], [0, 0, -11], [5, -0.1, 5]]) assert.deepEqual(w.at(...p), p, 'the base: ' + p);
  const front = moved(w, [0, 28, R]), back = moved(w, [0, 28, -R]), right = moved(w, [R, 28, 0]), left = moved(w, [-R, 28, 0]);
  assert.ok(front[1] < -0.4 && front[1] > -1.8, 'the front of the rim is lower by ' + -front[1]);
  assert.ok(Math.abs(back[1] - front[1]) < 0.5, 'and the back');
  assert.ok(Math.abs(right[1]) < 0.15 && Math.abs(left[1]) < 0.15, 'the sides, where the strap is, are not');
  assert.ok(front[2] < -0.4 && back[2] > 0.4, 'front and back have come together');
  assert.ok(right[0] > 0.4 && left[0] < -0.4, 'and the sides have parted');
  // the rim is as long as it was, within a fiftieth
  let len = 0, was = null;
  for (let i = 0; i <= 720; i++) { const a = (i / 720) * 2 * Math.PI, q = w.at(R * Math.sin(a), 28, R * Math.cos(a)); if (was) len += Math.hypot(q[0] - was[0], q[1] - was[1], q[2] - was[2]); was = q; }
  assert.ok(Math.abs(len / (2 * Math.PI * R) - 1) < 0.02, 'the rim keeps its length: ' + len / (2 * Math.PI * R));
  const mid = moved(w, [0, 28, 0]);
  assert.ok(Math.hypot(mid[0], mid[2]) < 1e-9, 'the middle of the mouth stays over the middle of the base');
});

test("a free top edge wanders a little, front and back each their own way, and never by more than a few millimetres", () => {
  const w = slouch({ ...TOTE, slack: 1 }), plain = (x, s) => moved(w, [x, 32, 6 * s])[2] * s;
  // against the even bow of the mouth, which is the same either side of the middle
  let front = 0, back = 0, differ = 0;
  for (let x = 1; x < 17; x += 0.5) {
    front = Math.max(front, Math.abs(plain(x, 1) - plain(-x, 1)));
    back = Math.max(back, Math.abs(plain(x, -1) - plain(-x, -1)));
    differ = Math.max(differ, Math.abs(plain(x, 1) - plain(x, -1)));
  }
  assert.ok(front > 0.05 && front < 0.8, 'the front edge is not the same either side of its middle: ' + front);
  assert.ok(back > 0.05 && back < 0.8, 'nor the back: ' + back);
  assert.ok(differ > 0.05, 'and the two do not wander alike: ' + differ);
});

/* ---------- the move made on a built bag ---------- */
// a made-up move, plain enough to check by hand: everything above the floor leans over, further the higher it is,
// and sinks a little
const LEAN = { at: (x, y, z, out = [0, 0, 0]) => { const k = y > 0 ? y * y : 0; out[0] = x + 0.01 * k; out[1] = y - 0.004 * k; out[2] = z + 0.002 * k * x; return out; } };
const sheetOf = (n = 8) => { const g = new THREE.PlaneGeometry(4, 4, n, n); g.translate(0, 4, 0); return g; };

test('a piece of leather settles point by point, and its two skins and its shade settle once, together', () => {
  const group = new THREE.Group(), geom = sheetOf(), before = Float32Array.from(geom.attributes.position.array);
  group.add(new THREE.Mesh(geom), new THREE.Mesh(geom), new THREE.Mesh(geom));
  slump(group, LEAN);
  const p = geom.attributes.position.array;
  for (let i = 0; i < p.length; i += 3) {
    const want = LEAN.at(before[i], before[i + 1], before[i + 2]);
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(p[i + k] - want[k]) < 1e-5, 'moved once, to where the move takes it');
  }
  // the way it faces follows: every point's facing is square to the leather as it now lies
  const check = geom.clone();
  check.computeVertexNormals();
  const n = geom.attributes.normal.array, c = check.attributes.normal.array;
  for (let i = 0; i < n.length; i += 3) assert.ok(n[i] * c[i] + n[i + 1] * c[i + 1] + n[i + 2] * c[i + 2] > 0.999, 'faces square to the settled leather');
  // and its bounds, which the view is framed by
  const box = new THREE.Box3().setFromBufferAttribute(geom.attributes.position);
  assert.ok(geom.boundingBox.equals(box), 'its bounds are where it now is');
  assert.ok(geom.boundingSphere.radius > 0);
});

test("a panel faces square to the settled leather right up to its seams and its top edge: its own tilt there, not the flat of what lies beyond", () => {
  // a tote's front, as it is built: from seam to seam and from the base to the top edge
  const group = new THREE.Group(), geom = new THREE.PlaneGeometry(36, 32, 36, 32);
  geom.translate(0, 16, 6);
  group.add(new THREE.Mesh(geom));
  slump(group, slouch({ ...TOTE, slack: 1 }));
  const check = geom.clone();
  check.computeVertexNormals();
  const n = geom.attributes.normal.array, c = check.attributes.normal.array, p = geom.attributes.position.array;
  let worst = 1, tilt = 1;
  for (let i = 0; i < n.length; i += 3) {
    const dot = n[i] * c[i] + n[i + 1] * c[i + 1] + n[i + 2] * c[i + 2];
    assert.ok(dot > 0.9995, `at ${[p[i], p[i + 1], p[i + 2]].map((v) => v.toFixed(2))}: its facing is ${(Math.acos(Math.min(1, dot)) * 180 / Math.PI).toFixed(1)} degrees off the leather`);
    worst = Math.min(worst, dot);
    tilt = Math.min(tilt, n[i + 2]);
  }
  // (and there is a tilt to follow: at the top corners the panel has turned by several degrees)
  assert.ok(tilt < Math.cos((4 * Math.PI) / 180), 'the panel has turned: its facing is up to ' + (Math.acos(tilt) * 180 / Math.PI).toFixed(1) + ' degrees off straight ahead');
});

test("an edge's bead follows its edge point by point, and each ring of it turns as one: its facing is right, for a third of the work", () => {
  // a painted edge: a thin tube along a line that the move bends and turns
  const line = new THREE.CatmullRomCurve3([new THREE.Vector3(-3, 3, 1), new THREE.Vector3(-1, 5, 1.2), new THREE.Vector3(1, 7, 0.8), new THREE.Vector3(3, 8, 1)]);
  const make = () => new THREE.TubeGeometry(line, 40, 0.144, 8, false);
  const count = (warp) => { let calls = 0; return { calls: () => calls, at: (x, y, z, out) => { calls++; return warp.at(x, y, z, out); } }; };
  const bead = make(), before = Float32Array.from(bead.attributes.position.array), was = Float32Array.from(bead.attributes.normal.array), counted = count(LEAN), group = new THREE.Group();
  group.add(new THREE.Mesh(bead));
  slump(group, counted);
  const p = bead.attributes.position.array, n = bead.attributes.normal.array, points = p.length / 3, rings = 41;
  assert.equal(points, rings * 9);
  for (let i = 0; i < p.length; i += 3) {
    const want = LEAN.at(before[i], before[i + 1], before[i + 2]);
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(p[i + k] - want[k]) < 1e-5, 'every point of the bead is where the move takes it');
  }
  // its facing: as if the move had been worked out round every point, to within a degree
  const full = make(), whole = new THREE.Group();
  full.type = 'BufferGeometry'; // (told that it is no bead, the pass turns each point by itself)
  whole.add(new THREE.Mesh(full));
  slump(whole, LEAN);
  const f = full.attributes.normal.array;
  let turned = 1;
  for (let i = 0; i < n.length; i += 3) {
    assert.ok(n[i] * f[i] + n[i + 1] * f[i + 1] + n[i + 2] * f[i + 2] > Math.cos(Math.PI / 180), 'a ring turned as one faces as its points would each have');
    assert.ok(Math.abs(Math.hypot(n[i], n[i + 1], n[i + 2]) - 1) < 1e-5);
    turned = Math.min(turned, n[i] * was[i] + n[i + 1] * was[i + 1] + n[i + 2] * was[i + 2]);
  }
  assert.ok(turned < Math.cos((4 * Math.PI) / 180), 'and it has turned with the leather, by up to ' + ((Math.acos(turned) * 180) / Math.PI).toFixed(1) + ' degrees');
  // the work: once for each point, and three times more for each ring, not for each point
  assert.ok(counted.calls() <= points + 3 * rings, `the move was worked out ${counted.calls()} times for ${points} points in ${rings} rings`);
  // a thick tube (a rolled handle) is no bead: each of its points turns by itself
  const thick = new THREE.TubeGeometry(line, 40, 0.8, 8, false), c2 = count(LEAN), g2 = new THREE.Group();
  g2.add(new THREE.Mesh(thick));
  slump(g2, c2);
  assert.equal(c2.calls(), 4 * points, 'a thick tube is turned point by point');
});

test('a fitting is carried whole to where the leather under it goes, and turns as the leather there turns: it is not bent', () => {
  const group = new THREE.Group(), ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.2, 8, 24)), before = Float32Array.from(ring.geometry.attributes.position.array);
  ring.position.set(3, 6, 1);
  ring.rotation.set(0.3, 0.2, 0.1);
  ring.scale.set(1, 0.5, 1);
  const q0 = ring.quaternion.clone(), child = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  child.position.set(0, 2, 0);
  ring.add(child);
  group.add(ring);
  slump(group, LEAN);
  assert.deepEqual(Array.from(ring.geometry.attributes.position.array), Array.from(before), 'its own shape is untouched');
  const want = LEAN.at(3, 6, 1);
  assert.ok(ring.position.distanceTo(new THREE.Vector3(...want)) < 1e-9, 'it stands where the move takes the spot it stood on');
  assert.deepEqual(ring.scale.toArray(), [1, 0.5, 1], 'as big as it was');
  assert.deepEqual(child.position.toArray(), [0, 2, 0], 'what it carries stays on it');
  // it has turned by what the leather there has: some 4 or 5 degrees, where the move leans 0.12 in 1 one way and
  // 0.07 in 1 two others
  const angle = 2 * Math.acos(Math.min(1, Math.abs(ring.quaternion.clone().multiply(q0.clone().invert()).w)));
  assert.ok(angle > 0.06 && angle < 0.12, 'turned with the leather: ' + angle);
});

test('stitches go one by one: each to where its spot of leather goes, turned with it, none of them stretched', () => {
  const group = new THREE.Group(), im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial(), 5), m4 = new THREE.Matrix4();
  const spots = [[-2, 1, 0], [0, 3, 0], [2, 5, 0], [1, 7, 1], [0, -1, 0]], size = new THREE.Vector3(0.05, 0.16, 0.03);
  spots.forEach((p, i) => im.setMatrixAt(i, m4.compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2 * i, 0.1, 0)), size)));
  const box = new THREE.Box3();
  for (const p of spots) box.expandByPoint(new THREE.Vector3(...p));
  im.geometry.boundingBox = box.expandByScalar(0.3);
  group.add(im);
  slump(group, LEAN);
  const pos = new THREE.Vector3(), rot = new THREE.Quaternion(), scl = new THREE.Vector3();
  spots.forEach((p, i) => {
    im.getMatrixAt(i, m4);
    m4.decompose(pos, rot, scl);
    assert.ok(pos.distanceTo(new THREE.Vector3(...LEAN.at(...p))) < 1e-5, 'stitch ' + i + ' is where its spot went');
    assert.ok(scl.distanceTo(size) < 1e-5, 'and as big as it was: ' + scl.toArray());
  });
  // the row's bounds take in every stitch where it now is, with the margin they had
  for (const p of spots) { const q = LEAN.at(...p); assert.ok(im.geometry.boundingBox.containsPoint(new THREE.Vector3(...q)), 'bounds hold the stitch at ' + q); }
  assert.ok(Math.abs(im.geometry.boundingBox.max.x - (LEAN.at(...spots[2])[0] + 0.3)) < 0.01, 'with the margin they had: ' + im.geometry.boundingBox.max.x);
  assert.ok(im.geometry.boundingSphere && im.geometry.boundingSphere.radius > 3);
});

test('a hinge is set on the line between its two feet as they settle, so what turns on it still turns about where it is held', () => {
  const group = new THREE.Group(), outer = new THREE.Group(), turn = new THREE.Group(), inner = new THREE.Group();
  outer.position.set(0, 6, 2);
  inner.position.set(0, -6, -2);
  outer.userData.hinge = { feet: [[-3, 6, 2], [3, 6, 2]] };
  outer.add(turn);
  turn.add(inner);
  const geom = sheetOf(), arch = new THREE.Mesh(geom);
  inner.add(arch);
  group.add(outer);
  slump(group, LEAN);
  group.updateMatrixWorld(true);
  // at rest, what hangs on it lies where the move puts it
  const at = (i) => new THREE.Vector3().fromBufferAttribute(geom.attributes.position, i).applyMatrix4(arch.matrixWorld);
  const flat = sheetOf().attributes.position;
  for (let i = 0; i < flat.count; i++) assert.ok(at(i).distanceTo(new THREE.Vector3(...LEAN.at(flat.getX(i), flat.getY(i), flat.getZ(i)))) < 1e-5, 'at rest it lies as settled');
  // turned, the two feet stay where they are: the hinge runs through both
  const feet = [[-3, 6, 2], [3, 6, 2]].map((p) => new THREE.Vector3(...LEAN.at(...p))), local = feet.map((f) => inner.worldToLocal(f.clone()));
  turn.rotation.x = 1.1;
  group.updateMatrixWorld(true);
  local.forEach((l, i) => assert.ok(inner.localToWorld(l.clone()).distanceTo(feet[i]) < 1e-6, 'foot ' + i + ' has not moved as it turns'));
  assert.deepEqual(outer.userData.hinge.feet.map((f) => f.map((v) => +v.toFixed(6))), feet.map((f) => f.toArray().map((v) => +v.toFixed(6))), 'and it remembers where its feet now are');
});

test('undone, the move puts everything back where it was built', () => {
  const group = new THREE.Group(), geom = new THREE.PlaneGeometry(30, 28, 10, 10), ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.2, 8, 24));
  geom.translate(0, 16, 6);
  const before = Float32Array.from(geom.attributes.position.array);
  ring.position.set(10, 30, 6.3);
  group.add(new THREE.Mesh(geom), ring);
  const w = slouch({ ...TOTE, slack: 1 });
  slump(group, w);
  const p = geom.attributes.position.array;
  assert.ok(Array.from(p).some((v, i) => Math.abs(v - before[i]) > 0.3), 'it had settled');
  assert.ok(ring.position.distanceTo(new THREE.Vector3(10, 30, 6.3)) > 0.2, 'and the fitting with it');
  slump(group, undo(w));
  for (let i = 0; i < p.length; i++) assert.ok(Math.abs(p[i] - before[i]) < 1e-4, 'back where it was');
  assert.ok(ring.position.distanceTo(new THREE.Vector3(10, 30, 6.3)) < 1e-5, 'the fitting too');
  assert.ok(2 * Math.acos(Math.min(1, Math.abs(ring.quaternion.w))) < 1e-3, 'and upright again');
});
