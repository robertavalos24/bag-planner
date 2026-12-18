import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitChecks, dRingFor } from '../src/seams.js';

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
