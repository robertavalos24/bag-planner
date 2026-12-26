// A flap bag's back, lid and flap are one piece of leather, and leather bends: it does not turn on hinges like two
// boards. pliable.js knows that piece from the side: how it lies when the bag is shut (up the back, over a tight
// fold, along the lid, over a round fold and down the front), and how it bends as the bag opens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sheetProfile, bendSheet, softness } from '../src/pliable.js';

const deg = (r) => (r * 180) / Math.PI;
// a top-handle bag's sheet: 10 cm deep, 22 high, a 9.5 cm flap of 1.6 mm leather
const D = 10, H = 22, t = 0.16, gap = 1.5 * t, r2 = 0.75 * t, r1 = 0.55;
const make = (flap = 9.5 + gap - r1, lid = D + gap - r1 - r2) => sheetProfile({ y0: H, z0: -D / 2, r2, lid, r1, flap });
const P = make();
// the bent sheet as points [s, y, z, angle], from where it leaves the back to its tip
const pts = (b) => Array.from(b.s, (s, i) => [s, b.y[i], b.z[i], b.phi[i]]);
// its angle (in degrees: 90 straight up, 0 level and forwards, -90 straight down) at s along it
const angleAt = (b, s) => deg(b.at(s)[2]);

test('shut, the sheet leaves the back going up, lies level along the lid and hangs straight down the front', () => {
  const [y0, z0, a0] = P.at(0);
  assert.ok(Math.abs(y0 - H) < 1e-9 && Math.abs(z0 + D / 2) < 1e-9, 'it starts at the top of the back');
  assert.ok(Math.abs(deg(a0) - 90) < 1e-6, 'going straight up');
  for (const s of [P.L1 + 0.01, (P.L1 + P.sA) / 2, P.sA - 0.01]) {
    const [y, , a] = P.at(s);
    assert.ok(Math.abs(y - (H + r2)) < 1e-3 && Math.abs(deg(a)) < 2, 'the lid is level, a fold radius over the back: ' + [y, deg(a)]);
  }
  const [yT, zT, aT] = P.at(P.S);
  assert.ok(Math.abs(zT - (D / 2 + gap)) < 1e-9, 'the flap hangs a gap off the front: ' + zT);
  assert.ok(Math.abs(yT - (H + r2 - gap - 9.5)) < 1e-9, 'and ends a flap length below the fold: ' + yT);
  assert.ok(Math.abs(deg(aT) + 90) < 1e-6, 'pointing straight down');
});

test('the fold over the front is a roll of its own radius, not a crease', () => {
  // half way round it the sheet has turned 45 degrees, and it is r1 from the roll's middle all the way
  const mid = P.at((P.sA + P.sB) / 2), cy = H + r2 - r1, cz = D / 2 + gap - r1;
  assert.ok(Math.abs(deg(mid[2]) + 45) < 1e-6);
  for (let k = 0; k <= 8; k++) { const [y, z] = P.at(P.sA + ((P.sB - P.sA) * k) / 8); assert.ok(Math.abs(Math.hypot(y - cy, z - cz) - r1) < 1e-9, 'on the roll'); }
  assert.ok(Math.abs(P.sB - P.sA - (r1 * Math.PI) / 2) < 1e-9, 'a quarter turn long');
});

test('any point near the sheet is found on it: how far along, and how far off its face', () => {
  for (const s of [0.05, P.L1 / 2, P.L1 + 0.3, 4, P.sA - 0.2, P.sA + 0.2, (P.sA + P.sB) / 2, P.sB + 0.1, P.sB + 3, P.S - 0.01]) for (const n of [-0.08, 0, 0.3, 2.5]) {
    if (n < 0 && s < P.L1) continue; // inside the tight fold there is no room
    const [y, z, a] = P.at(s), q = P.locate(y + n * Math.cos(a), z - n * Math.sin(a));
    assert.ok(Math.abs(q[0] - s) < 1e-6 && Math.abs(q[1] - n) < 1e-6, `at ${s} and ${n} off: found ${q}`);
  }
  // a point below where the sheet begins belongs to the back: before the start, and off the back's face
  const q = P.locate(H - 2, -D / 2 - 0.4);
  assert.ok(q[0] < 0 && Math.abs(q[1] - 0.4) < 1e-9, 'below the fold: ' + q);
});

test('bent no way at all, the sheet lies exactly as it does shut', () => {
  const b = bendSheet(P, 0, { soft: 0.75 });
  for (const [s, y, z, a] of pts(b)) {
    const [y0, z0, a0] = P.at(s);
    assert.ok(Math.abs(y - y0) < 1e-9 && Math.abs(z - z0) < 1e-9 && Math.abs(a - a0) < 1e-9, 'at ' + s);
  }
  assert.ok(b.s[0] === 0 && Math.abs(b.s.at(-1) - P.S) < 1e-9, 'from the back to the tip');
});

test('open, the lid stands up from the back and leans away, and the flap rises over it and leans forwards', () => {
  const b = bendSheet(P, 1, { soft: 0.75 });
  assert.ok(Math.abs(angleAt(b, 0) - 90) < 1e-6, 'it still leaves the back going straight up');
  const lid = angleAt(b, (P.L1 + P.sA) / 2), tip = angleAt(b, P.S);
  assert.ok(lid > 100 && lid < 130, 'the lid leans back past upright: ' + lid);
  assert.ok(tip > 45 && tip < 88, 'the flap leans forwards of upright: ' + tip);
  const top = b.at(P.S);
  assert.ok(top[0] > H + 0.75 * (P.S - P.L1), 'and it stands nearly its whole length over the bag: ' + (top[0] - H));
});

test('open, it bends in a curve: nowhere does it turn sharply, as it would on a hinge', () => {
  // the most it turns in any half centimetre from `from` along it (shut, each fold turns a quarter of a circle in less)
  const most = (b, from = 0) => { let m = 0; for (let s = from; s + 0.5 <= P.S; s += 0.05) m = Math.max(m, Math.abs(angleAt(b, s + 0.5) - angleAt(b, s))); return m; };
  for (const soft of [softness(0.005), softness(0.035)]) {
    const open = most(bendSheet(P, 1, { soft }));
    assert.ok(open < 24, `soft ${soft}: turns ${open} degrees in half a centimetre`);
    // on the way there the roll at the front has opened out first; the fold at the back is the last to go
    const part = most(bendSheet(P, 0.75, { soft }), P.L1 + 0.5);
    assert.ok(part < 24, `soft ${soft}, three quarters open: past the back fold it turns ${part} degrees in half a centimetre`);
  }
});

test('leather does not stretch: the bent sheet is as long as the flat one, all the way along', () => {
  for (const a of [0.2, 0.6, 1]) {
    const b = bendSheet(P, a, { soft: 1 }), p = pts(b);
    let len = 0;
    for (let i = 1; i < p.length; i++) {
      const step = Math.hypot(p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]), ds = p[i][0] - p[i - 1][0];
      assert.ok(step <= ds + 1e-9 && step > 0.985 * ds, `no step stretched or crumpled at ${p[i][0]}: ${step} of ${ds}`);
      len += step;
    }
    assert.ok(len > 0.998 * P.S, 'as long as it was: ' + len + ' of ' + P.S);
  }
});

test('it opens flap first: the flap has swung well off the front while the lid has hardly risen', () => {
  const b = bendSheet(P, 0.3, { soft: 0.75 });
  const lid = angleAt(b, (P.L1 + P.sA) / 2), flap = angleAt(b, P.sB + 2.5);
  assert.ok(lid < 15, 'the lid is still nearly level: ' + lid);
  assert.ok(flap > -75 && flap < -20, 'the flap has swung out from hanging: ' + flap);
});

test('a softer leather droops more: held out or standing, its flap falls further', () => {
  for (const a of [0.6, 1]) {
    const firm = angleAt(bendSheet(P, a, { soft: softness(0.008) }), P.S), limp = angleAt(bendSheet(P, a, { soft: softness(0.03) }), P.S);
    assert.ok(limp < firm - 2, `open ${a}: the soft flap's tip points lower (${limp}) than the firm one's (${firm})`);
  }
  assert.ok(softness(0.03) > softness(0.018) && softness(0.018) > softness(0.005) && softness(0.005) > 0.3, 'softness follows how far a leather bows');
});

test('on its way open it never passes through the bag it lies on', () => {
  for (const soft of [0.46, 0.75, 1.1]) for (let a = 0; a <= 1.0001; a += 0.05) {
    const b = bendSheet(P, Math.min(1, a), { soft });
    for (const [s, y, z] of pts(b)) {
      if (s < P.L1) continue;
      const inside = y < H - 0.01 && z > -D / 2 + 0.01 && z < D / 2 - 0.01; // the bag: as high as its top edge, as deep as its front
      assert.ok(!inside, `open ${a}, soft ${soft}: at ${s} it is in the bag (${y}, ${z})`);
    }
  }
});

test('open, nothing of it hangs over the mouth: every size of flap leaves the inside in view', () => {
  // the view into an open bag looks down from the front at some 55 degrees: the sheet keeps behind the line that
  // rises from the back of the mouth at 62
  for (const [d, f] of [[10, 9.5], [7, 13], [7, 30], [16, 9], [3, 30], [3, 22.5], [5, 25], [5, 30], [25, 5]]) for (const soft of [0.46, 1.1]) {
    const p = sheetProfile({ y0: H, z0: -d / 2, r2, lid: d + gap - r1 - r2, r1, flap: f + gap - r1 });
    for (const edge of [false, true]) for (const [s, y, z] of pts(bendSheet(p, 1, { soft, edge }))) {
      if (s < p.L1 + 0.5) continue;
      assert.ok(z + d / 2 < (y - H) / Math.tan((62 * Math.PI) / 180) + 0.05, `${d} deep, ${f} flap, soft ${soft}: over the mouth at ${s} (${y - H} up, ${z + d / 2} forward)`);
    }
  }
});

test('where a plate or a loop is fixed to it the leather stays flat', () => {
  const stiff = [[P.sB + 5, P.sB + 7.6]];
  for (const a of [0.4, 0.7, 1]) {
    const free = bendSheet(P, a, { soft: 1 }), held = bendSheet(P, a, { soft: 1, stiff });
    assert.ok(Math.abs(angleAt(free, stiff[0][1]) - angleAt(free, stiff[0][0])) > 0.5, 'left free it bends there');
    assert.ok(Math.abs(angleAt(held, stiff[0][1]) - angleAt(held, stiff[0][0])) < 1e-6, `open ${a}: flat under the plate`);
  }
});

test("the flap's free corners fall a little further than its middle, so it does not bend like a rolled sheet of tin", () => {
  const stiff = [[P.sB + 5, P.sB + 7.6]];
  for (const a of [0.6, 1]) {
    const mid = bendSheet(P, a, { soft: 0.75, stiff }), side = bendSheet(P, a, { soft: 0.75, stiff, edge: true });
    const d = angleAt(mid, P.S) - angleAt(side, P.S);
    assert.ok(d > 1 && d < 25, `open ${a}: the corners point ${d} degrees lower`);
    // along the lid the two are one, so what stands on the lid stands straight
    assert.ok(Math.abs(angleAt(mid, P.sA - 2) - angleAt(side, P.sA - 2)) < 1e-9, 'the lid bends as one across its width');
  }
});
