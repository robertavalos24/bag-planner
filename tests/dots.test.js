// The shape dots of the 3D picture (src/dots.js): how big they are, which one a pointer catches, and how far the
// top corner's two dots stand apart. Plain numbers, so it is tested on its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATCH, FINGER, dotRad, topDotOut, nearestDot, cornerDot, sideDotY, settledDot } from '../src/dots.js';
import { slouch } from '../src/slouch.js';

const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

// On a phone the picture is about half as large as on a desktop, and so were the dots: a white dot seven pixels
// across, caught only within nine pixels of its middle. A finger is not that exact.
test('a dot is larger where the picture is narrow', () => {
  assert.equal(dotRad(28, 22, false), 28 * 0.017);
  assert.equal(dotRad(10, 8, false), 0.42, 'never smaller than this on a small bag');
  assert.equal(dotRad(28, 22, true), 28 * 0.017 * 1.45);
  assert.equal(dotRad(20, 40, true), 40 * 0.017 * 1.45, 'it goes by the longer of width and height');
});

// The top corner has two dots: the taper's, on the corner, and the rounding's, outside it. They stood 2.2 cm apart
// whatever their size, less than their catch areas reach: on a phone, fifteen pixels from middle to middle.
test("the rounding's dot stands clear of the taper's, whatever the dots' size", () => {
  for (const rad of [0.42, 0.476, 0.612, 0.69, 0.887, 1.2]) {
    const out = topDotOut(rad);
    assert.ok(out >= 2 * CATCH * rad + 0.5 * rad, `at ${rad} cm the catch areas (${CATCH} dot widths each) leave room between them`);
    assert.ok(out <= 7 * rad, 'and it does not drift far off the bag');
  }
  assert.equal(CATCH, 2.6);
});

// The top corner's rounding is set by a dot outside the corner, on its diagonal: it stays the same way off the middle
// of the curve as the corner rounds, and its arrow points into the corner.
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);
test("the top corner's dot stands off the middle of its curve", () => {
  const D2 = Math.SQRT1_2;
  for (const radius of [0, 1.5, 4, 9]) {
    const out = 2.9, cx = 14, cy = 22, c = cornerDot(cx, cy, radius, out);
    // the middle of a quarter curve of this radius in the corner
    const mx = cx - radius + radius * D2, my = cy - radius + radius * D2;
    near(Math.hypot(c.x - mx, c.y - my), out);
    near((c.x - mx) * D2 + (c.y - my) * D2, out); // outside it, on the diagonal
    assert.deepEqual([c.ax, c.ay], [-D2, -D2], 'the arrow points into the corner');
    near(c.radiusAt(c.x, c.y), radius); // where the dot is dragged to says the radius
    near(c.radiusAt(c.x - D2, c.y - D2), radius + 1 / (Math.SQRT2 - 1)); // 1 cm inwards: the curve's middle moves 1 cm too
  }
});

// The base corner has two dots as well: the rounding's, on the base where the curve begins, and the width's. The
// width's stood on the base corner itself: seen from the front, two centimetres from the rounding's, thirteen pixels
// on a phone. It stands on the side now, above the corner, as the taper's dot stands at the side's head.
test("the width's dot stands on the side, clear of the base corner's dot and of the taper's", () => {
  // an everyday bag: as far up the side as the top corner's dot stands out
  assert.equal(sideDotY(1.5, 2.9, 22), 2.9);
  // a well rounded base: above where its curve ends
  assert.equal(sideDotY(5, 2.9, 22), 5);
  // a side that is short under a rounded top: no nearer the taper's dot than that
  near(sideDotY(5, 2.9, 7), 4.1);
  assert.equal(sideDotY(1, 2.9, 2), 0, 'never below the base');
  for (const [R, out, spring] of [[0, 2.5, 16], [1.5, 2.9, 22], [3, 2.55, 16], [8, 4.1, 30], [2, 5.3, 34]]) {
    const y = sideDotY(R, out, spring);
    assert.ok(y >= out && spring - y >= out, `R ${R}: at least ${out} cm from the base and from the taper's dot (${y})`);
  }
});

const two = [{ x: 100, y: 100, r: 15 }, { x: 126, y: 100, r: 15 }];
test('a pointer catches the dot it is nearest to, where two are in reach', () => {
  assert.equal(nearestDot(two, 110, 100), 0, 'nearer the first');
  assert.equal(nearestDot(two, 116, 100), 1, 'nearer the second, though still inside the first one\'s catch area');
  assert.equal(nearestDot(two, 126, 108), 1);
});

test('a pointer out of every reach catches nothing', () => {
  assert.equal(nearestDot(two, 100, 116), -1);
  assert.equal(nearestDot(two, 60, 60), -1);
  assert.equal(nearestDot([], 100, 100), -1);
  assert.equal(nearestDot(two, 100, 115), 0, 'the edge of the catch area still counts');
});

test('a finger reaches further than a small dot', () => {
  const small = [{ x: 100, y: 100, r: 9 }, { x: 160, y: 100, r: 9 }];
  assert.equal(nearestDot(small, 100, 118), -1, 'a mouse has to be on the dot');
  assert.equal(nearestDot(small, 100, 118, FINGER), 0);
  assert.equal(nearestDot(small, 100, 100 + FINGER + 1, FINGER), -1);
  assert.equal(nearestDot(small, 133, 100, FINGER), -1, 'between two dots, out of reach of both');
  assert.ok(FINGER >= 20 && FINGER <= 24, 'about half of the 44 pixels a finger needs');
  // a large dot keeps its own reach
  assert.equal(nearestDot([{ x: 0, y: 0, r: 40 }], 0, 35, FINGER), 0);
});

test('the planner sizes, places and catches its dots with these', () => {
  assert.match(src, /import \{ FINGER, CATCH, dotRad, topDotOut, nearestDot, cornerDot, sideDotY, settledDot \} from '\.\/dots\.js';/);
  assert.match(src, /c=cornerDot\(g\.Wt\/2,g\.H,g\.topR,out\);hs\.push\(\{k:'TR',/);
  // the width's dot on the side, and what a place on the side says the width at the base is
  assert.match(src, /yw=sideDotY\(g\.R,out,ys\),kw=1\+\(g\.Wt\/g\.W-1\)\*yw\/g\.H;hs\.push\(\{k:'W',p:V\(g\.W\*kw\/2,yw,0\),a:V\(1,0,0\),f:p=>2\*p\.x\/kw\}\)/);
  assert.match(src, /hs\.push\(\{k:'R',p:V\(g\.W\/2-g\.R,0,fz\),a:V\(-1,0,0\),f:p=>g\.W\/2-p\.x\}\);/, "the base corner's dot stays on the base");
  // one size for a dot's look and its place
  assert.equal(src.split('dotRad(g.W,g.H,').length - 1, 1, 'the size is worked out in one place');
  assert.match(src, /out=topDotOut\(rad\)/);
  assert.match(src, /new THREE\.SphereGeometry\(rad\*CATCH,/);
  // the dot under a pointer is chosen on screen, a finger reaching further than a mouse
  assert.match(src, /nearestDot\(at,[^)]*e\.pointerType==='mouse'\?0:FINGER\)/);
  assert.doesNotMatch(src, /intersectObjects/, 'no longer the first catch area along the line of sight');
});

// A soft bag settles as it stands (slouch.js): its top edge dips. A dot stands on the bag as it stands.
test('on a soft bag that has settled, a dot stands where its spot of the bag now is, and remembers how far that went', () => {
  const warp = slouch({ W: 36, Wt: 36, H: 32, D: 12, slack: 1 }), height = settledDot([0, 32, 6], warp), want = warp.at(0, 32, 6);
  assert.deepEqual(height.p, want, "the height's dot is on the dipped edge");
  assert.ok(height.off[1] < -0.5 && height.off[2] > 0.3, 'which went down and out: ' + height.off);
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(height.p[k] - height.off[k] - [0, 32, 6][k]) < 1e-12, 'less how far it went, it is the spot on the bag as cut');
  // a dot on the base, which does not move, stays
  assert.deepEqual(settledDot([14, 0, 6], warp), { p: [14, 0, 6], off: [0, 0, 0] });
  // and on a bag that stands as cut, every dot stays
  assert.deepEqual(settledDot([0, 32, 6], null), { p: [0, 32, 6], off: [0, 0, 0] });
});

test('the planner stands its dots on the settled bag, and reads a drag on the bag as cut', () => {
  // every dot but the strap's (which is given where the strap now is, and is dragged by how far it moves)
  assert.match(src, /const warp=R3\.bag&&R3\.bag\.slouch;\s*for\(const h of hs\)if\(!h\.rel\)\{const s=settledDot\(h\.p\.toArray\(\),warp\);h\.p\.fromArray\(s\.p\);h\.off=V\(\.\.\.s\.off\)\}/);
  // the place a dot is dragged to stands for the place on the bag as cut: less how far its spot went in settling
  assert.match(src, /h\.rel\?dragging\.v0\+\(proj\.y-p0\.y\)\*2\.2:h\.f\(proj\.clone\(\)\.sub\(h\.off\),p0\)/);
});
