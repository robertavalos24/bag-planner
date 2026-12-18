import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seamChecks, fitChecks, dRingFor } from '../src/seams.js';

const gusseted = { s: 'tote', W: 36, H: 32, Wt: 36, D: 12, R: 3, F: 0, U: 0, sideLen: 32 };

test('a rounded front stitch line is shorter than the gusset, so the check flags it', () => {
  const e = 0.4, pitch = 0.385;
  // gusset follows the outside: 2 straight sides + base, with corner arcs
  const U = 2 * (32 - 3) + (36 - 6) + Math.PI * 3;
  // front stitch is inset by e, so its corner arcs have radius R - e
  const front = 2 * (32 - 3) + (36 - 6) + Math.PI * (3 - e);
  const [c] = seamChecks({ ...gusseted, U }, { edge: e, pitch, frontStitch: front });
  assert.equal(c.ok, false);
  assert.ok(c.diff >= 3, `expected about pi*e/pitch extra holes, got ${c.diff}`);
  // suggested spacing spreads the gusset over the front's hole count exactly
  // spacing is rounded to 0.01 mm, so allow that rounding over every gap
  assert.ok(Math.abs(c.spacingMm / 10 * (c.a.holes - 1) - c.b.len) < 0.001 * (c.a.holes - 1));
});

test('square corners with matching lengths line up', () => {
  const [c] = seamChecks({ ...gusseted, s: 'pouch' }, { edge: 0.4, pitch: 0.385, frontStitch: 80 });
  assert.equal(c.ok, true);
  assert.equal(c.diff, 0);
});

test('bucket base and wall are compared as closed loops', () => {
  const [c] = seamChecks({ s: 'bucket', W: 22, Wt: 22, H: 28 }, { edge: 0.4, pitch: 0.385, frontStitch: 0 });
  assert.equal(c.a.holes, Math.round(2 * Math.PI * 10.6 / 0.385));
  assert.equal(c.b.holes, Math.round(2 * Math.PI * 11 / 0.385));
});

test('fit checks catch a short flap for a twist-lock and a narrow strap', () => {
  const fits = fitChecks({ s: 'crossbody', Wt: 24, H: 17, F: 5 }, { edge: 0.4, clasp: 'turnlock', hasFlap: true, logo: null, strapW: 2, hasStrap: true });
  assert.equal(fits.find((f) => f.name.startsWith('Twist-lock')).ok, false);
  assert.equal(fits.find((f) => f.name.startsWith('Stitch rows')).ok, true);
  const narrow = fitChecks({ s: 'tote', Wt: 36, H: 32, F: 0 }, { edge: 0.5, clasp: 'none', hasFlap: false, logo: null, strapW: 1, hasStrap: true });
  assert.equal(narrow[0].ok, false);
});

test('logo wider than the space between stitch lines fails', () => {
  const [f] = fitChecks({ s: 'tote', Wt: 20, H: 20, F: 0 }, { edge: 0.4, clasp: 'none', hasFlap: false, logo: { w: 19 }, strapW: 2, hasStrap: false });
  assert.equal(f.ok, false);
});

test('D-ring sizes round up to a stock inside width', () => {
  assert.equal(dRingFor(2.5), 25);
  assert.equal(dRingFor(2.2), 25);
  assert.equal(dRingFor(1.5), 16);
});
