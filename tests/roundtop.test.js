// The rounded top: the panels' top corners curve in, and every piece that meets them follows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { geo, buildPattern, flapOutline, springPoint, topPath, topAt, LEVEL } from '../src/pattern.js';
import { splitAt, pathWalk } from '../src/shapes3d.js';
import { area, plen } from '../src/geometry.js';
import { sanitize } from '../src/design.js';
import { DEFAULTS, STYLES } from '../src/data.js';

const design = (style, over = {}) => ({ ...DEFAULTS, style, ...STYLES[style], ...over });
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const piece = (r, name) => r.P.find((p) => p.name === name);
const joined = (r) => Object.fromEntries(r.seams.filter((s) => s.joined).map((s) => [s.n, s]));
const ROUND = Object.keys(STYLES).filter((s) => s !== 'bucket');
const finite = (r) => r.P.every((p) => [...p.cut, ...(p.stitch || []), ...p.holes].flat().every(Number.isFinite));

test('a square top is the default, and a design saved before there was a rounded top still opens', () => {
  for (const s of Object.keys(STYLES)) assert.equal(geo(design(s)).topR, 0, s);
  const { TR, ...old } = design('tote');
  assert.equal(TR, 0);
  assert.equal(sanitize(old).TR, 0);
  assert.equal(sanitize(design('bucket', { TR: 9 })).TR, 0, 'a bucket is round already');
});

test('the top corners take the radius asked for, up to a full curve', () => {
  const g = geo(design('box', { TR: 6 })); // 30 wide, 20 high, no taper
  assert.equal(g.topR, 6);
  assert.ok(near(g.front.spring, 14));
  assert.ok(near(topAt(g.front, 0), 20) && near(topAt(g.front, 15 - 6 + 3), 14 + Math.sqrt(27), 0.01));
  assert.ok(near(geo(design('box', { TR: 20 })).topR, 15), 'half the width: a semicircle');
});

test('the curve always leaves straight side above the bottom corners, and flap below it', () => {
  for (const style of ROUND) for (const T of [-30, 0, 40]) for (const H of [8, 20, 50]) for (const R of [0, 12]) for (const F of [5, 14]) {
    const st = design(style, { T, H, R, F, FR: 12, TR: 20, edge: 7 }), g = geo(st), at = `${style} T${T} H${H} R${R} F${F}`;
    assert.ok(g.topR === 0 || g.topR >= 1, at);
    if (g.topR) {
      // how far up its side the bottom corner's curve reaches, and how far up the top one starts
      const { L, H: h, W, Wt, spring } = g.front, tan = Math.tan(Math.acos((Wt - W) / 2 / L) / 2);
      assert.ok((spring * L) / h - g.R * tan > 0.99, at + ': straight side');
      assert.ok(near(Math.max(...g.front.poly.map((q) => q[1])), g.front.H), at);
      if (g.flapArch) assert.ok(near(Math.min(...flapOutline(g).map((q) => q[1])), -g.F), at + ': flap length');
    }
    assert.ok(finite(buildPattern(st)), at);
  }
});

test('the gusset ends where the curve starts and still matches the panels hole for hole', () => {
  for (const style of ['tote', 'crossbody', 'tophandle', 'twohandle']) for (const sa of [0, 8]) {
    const st = design(style, { TR: 6, sa }), r = buildPattern(st), g = r.g, gus = piece(r, 'Gusset'), s = joined(r)['Front ↔ gusset'];
    assert.equal(gus.holes.length, 2 * s.h + 2 * (gus.endHoles - 2), style);
    const m = sa ? 0 : st.edge / 10, [x, y] = springPoint(g.front, -1, m, m);
    assert.ok(piece(r, style === 'tote' ? 'Front / back' : 'Front').holes.some((h) => near(h[0], x) && near(h[1], y)), style + ': a hole where the seam ends');
    assert.ok(Math.max(...s.gaps) < st.pitch * 1.05 && Math.min(...s.gaps) > st.pitch * 0.95, style);
  }
  const sq = piece(buildPattern(design('tote')), 'Gusset').length, rd = piece(buildPattern(design('tote', { TR: 6 })), 'Gusset').length;
  assert.ok(rd < sq - 11 && rd > sq - 13, `${sq} to ${rd}`);
});

test('a rounded box bag shortens its sides', () => {
  const r = buildPattern(design('box', { TR: 6 }));
  assert.ok(near(piece(r, 'Side').length, 14, 1e-6), `${piece(r, 'Side').length}`);
});

test('a rounded flap bag is a back, a top strip and a flap, all punched alike along the curve', () => {
  for (const [style, over] of [['tophandle', { TR: 8 }], ['tophandle', { TR: 20, FR: 12, edge: 7 }], ['crossbody', { TR: 9, FR: 3 }], ['twohandle', { TR: 5, sa: 6 }]]) {
    const st = design(style, over), r = buildPattern(st), g = r.g, m = st.sa ? 0 : st.edge / 10, s = joined(r);
    assert.ok(!piece(r, 'Back + flap') && piece(r, 'Back') && piece(r, 'Top') && piece(r, 'Flap'), style);
    assert.equal(s['Back ↔ top'].h, s['Flap ↔ top'].h);
    const [cx, cy] = springPoint(g.back, 1, m, LEVEL), up = (y) => (h) => h[1] >= y - 1e-6;
    const onBack = piece(r, 'Back').holes.filter(up(cy)), onFlap = piece(r, 'Flap').holes.filter(up(cy - g.H));
    assert.equal(onBack.length, s['Back ↔ top'].h, style);
    assert.equal(onFlap.length, onBack.length, style);
    for (const h of onBack) assert.ok(onFlap.some((f) => near(f[0], h[0], 1e-5) && near(f[1], h[1] - g.H, 1e-5)), `${style}: back hole ${h} has no partner on the flap`);
    const lid = piece(r, 'Top');
    assert.equal(lid.holes.length, 2 * onBack.length + 2 * (lid.endHoles - 2), style);
    assert.ok(near(lid.length, s['Back ↔ top'].l + 2 * m), style);
    assert.ok(cx > 0);
  }
});

test('a pouch’s zip is as long as its curved top', () => {
  const st = design('pouch', { TR: 8 }), zip = buildPattern(st).hw.find(([n]) => /^Metal zip/.test(n))[1];
  // 9 cm of straight and two quarter circles of radius 8
  assert.ok(near(plen(topPath(geo(st).front), false), 9 + 8 * Math.PI, 0.05));
  assert.match(zip, /^34\.0 cm/);
});

test('the logo on a rounded flap is drawn on the flap piece, the right way up', () => {
  const r = buildPattern(design('tophandle', { TR: 6, logo: 'serif', logoPos: 'flap' })), L = piece(r, 'Flap').logo;
  assert.ok(L && near(L.y, -r.g.F / 2) && L.rot === 0, JSON.stringify(L));
});

test('crochet panels say how to round the top', () => {
  assert.match(piece(buildPattern(design('tote', { TR: 8, ltype: 'single' })), 'Front / back').work, /decreasing at both ends over the last \d+ to follow the rounded top/);
  assert.doesNotMatch(piece(buildPattern(design('tote', { ltype: 'single' })), 'Front / back').work, /rounded top/);
});

test('an outline cut in two keeps its whole area, and a walk along a path turns with it', () => {
  const p = geo(design('tophandle', { TR: 8 })).back.poly, [a, b] = splitAt(p, 13);
  assert.ok(near(area(a) + area(b), area(p), 1e-6) && Math.max(...a.map((q) => q[1])) === 13 && Math.min(...b.map((q) => q[1])) === 13);
  const w = pathWalk([[0, 0], [4, 0], [4, -3]]);
  assert.equal(w.len, 7);
  assert.deepEqual([w.at(1), w.at(6)].map(({ x, y, nx, ny }) => [x, y, nx, ny].map((v) => v + 0)), [[1, 0, 0, 1], [4, -2, 1, 0]]);
});
