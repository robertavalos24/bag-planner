// The scales of a crocodile's or an alligator's belly (src/scales.js): where they lie and how high the leather
// stands at every point. Plain numbers, no canvas, so it is tested on its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bellyHeights } from '../src/scales.js';
import { rnd, resOf } from '../src/grain.js';

const src = readFileSync(new URL('../src/grain.js', import.meta.url), 'utf8');
const made = {};
const belly = (kind) => made[kind] || (made[kind] = bellyHeights(kind, resOf(kind), rnd(7)));
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const at = (b, x, y) => b.H[(((Math.round(y) % b.N) + b.N) % b.N) * b.N + (((Math.round(x) % b.N) + b.N) % b.N)];

test('the scales cover the whole repeat, each point in one scale, the same on every visit', () => {
  for (const kind of ['croc', 'gator']) {
    const b = belly(kind), N = b.N;
    assert.equal(N, resOf(kind));
    assert.equal(b.H.length, N * N);
    assert.equal(mean(b.cells.map((c) => c.w * c.h)) * b.cells.length, N * N, kind + ': the scales\' areas add up to the repeat');
    const seen = new Uint32Array(b.cells.length);
    for (let i = 0; i < N * N; i++) { assert.ok(b.ids[i] < b.cells.length); seen[b.ids[i]]++; }
    b.cells.forEach((c, i) => assert.equal(seen[i], c.w * c.h, `${kind}: scale ${i} holds its own points and no others`));
    for (const v of b.H) assert.ok(v >= 0 && v <= 1);
    const again = bellyHeights(kind, N, rnd(7));
    assert.deepEqual(again.cells, b.cells);
    assert.ok(again.H.every((v, i) => v === b.H[i]));
  }
});

// The scales were rounded rectangles with upright sides, set in flat channels: about a sixth of the picture was
// channel floor, the leather dropped to it in one step, and it read as tiles in grout. A scale curves down into the
// crease by a rounded shoulder, and the floor of the crease is thin.
test('a scale curves down into a thin crease: no wall, and little flat floor', () => {
  for (const kind of ['croc', 'gator']) {
    const b = belly(kind), N = b.N;
    let floor = 0, step = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const v = b.H[y * N + x];
      if (v < 0.06) floor++;
      step = Math.max(step, Math.abs(v - b.H[y * N + (x + 1) % N]), Math.abs(v - b.H[((y + 1) % N) * N + x]));
    }
    assert.ok(step < 0.4, `${kind}: the steepest step from one point to the next is ${step.toFixed(2)} of the whole height (it was 0.75)`);
    assert.ok(floor / N / N < 0.12, `${kind}: ${(100 * floor / N / N).toFixed(1)}% is crease floor (it was 15%)`);
    assert.ok(floor / N / N > 0.015, kind + ': and yet the creases are there');
    // a belly scale's middle stands high
    for (const c of b.cells.filter((c) => c.row !== undefined)) assert.ok(at(b, c.x + c.w / 2, c.y + c.h * 0.4) > 0.75, kind);
  }
});

// An alligator's belly: transverse rows of large oblong scales down the middle, smaller and rounder towards the
// flanks, where they lie in rows of their own, out of step with the belly's.
test("an alligator's scales are largest down the middle and small and round on the flanks", () => {
  const b = belly('gator'), N = b.N, pc = N / 36, off = (c) => Math.abs(c.x + c.w / 2 - N / 2) / pc;
  const middle = b.cells.filter((c) => off(c) < 4), flank = b.cells.filter((c) => off(c) > 15);
  assert.ok(middle.length >= 30 && flank.length >= 100);
  const area = (cs) => mean(cs.map((c) => c.w * c.h)) / pc / pc;
  assert.ok(area(middle) > 4.5 && area(middle) < 8, `the middle scales are about 3 by 2 cm (${area(middle).toFixed(2)} cm²)`);
  assert.ok(area(flank) < 1.4, `the flank scales about 1 cm across (${area(flank).toFixed(2)} cm²)`);
  assert.ok(mean(middle.map((c) => c.w / c.h)) > 1.2, 'the middle scales are wider than tall');
  assert.ok(mean(middle.map((c) => c.round)) < 0.45 && mean(flank.map((c) => c.round)) > 0.7, 'square-cornered in the middle, round on the flanks');
  // the flanks' rows are their own: far more of them than the belly has, and not on the belly's lines
  const rows = (cs) => new Set(cs.map((c) => c.y)).size;
  assert.ok(rows(middle) >= 14 && rows(middle) <= 20);
  assert.ok(rows(flank) > 2.5 * rows(middle), `${rows(flank)} lines of flank scales to ${rows(middle)} rows of belly scales`);
});

// The scales stood in a ruled grid: every crease ran dead straight from one edge of the skin to the other.
test('no crease runs ruler-straight: the columns shift from row to row, and the rows waver', () => {
  for (const kind of ['croc', 'gator']) {
    const b = belly(kind), N = b.N, big = b.cells.filter((c) => c.row !== undefined);
    // the scales of one row, left to right; in the row below, the creases between them are not in line with these
    const byRow = new Map();
    for (const c of big) { if (!byRow.has(c.row)) byRow.set(c.row, []); byRow.get(c.row).push(c.x); }
    const rowsX = [...byRow.keys()].sort((a, c) => a - c).map((k) => byRow.get(k).sort((a, c) => a - c));
    assert.ok(rowsX.length >= 6);
    let shift = 0, n = 0;
    for (let j = 0; j + 1 < rowsX.length; j++) for (const x of rowsX[j]) { shift += Math.min(...rowsX[j + 1].map((q) => Math.min(Math.abs(q - x), N - Math.abs(q - x)))); n++; }
    const pc = N / (kind === 'gator' ? 36 : 10);
    assert.ok(shift / n > 0.05 * pc && shift / n < 0.45 * pc, `${kind}: creases shift by ${(shift / n / pc * 10).toFixed(1)} mm from a row to the next`);
    // along one row's lower edge the crease is found a few pixels higher here, lower there
    const c0 = big.find((c) => c.row === 3), yb = c0.y + c0.h, found = [];
    for (let x = 0; x < N; x += 4) {
      let lowest = 2, where = 0;
      for (let dy = -14; dy <= 14; dy++) { const v = at(b, x, yb + dy); if (v < lowest) { lowest = v; where = dy; } }
      if (lowest < 0.2) found.push(where);
    }
    assert.ok(found.length > N / 8, kind + ': the crease is found most of the way across');
    assert.ok(Math.max(...found) - Math.min(...found) >= 5, `${kind}: the row's edge wavers by ${Math.max(...found) - Math.min(...found)} px`);
  }
});

test('the picture goes round at its edges without a seam', () => {
  for (const kind of ['croc', 'gator']) {
    const b = belly(kind), N = b.N;
    let seam = 0, inside = 0;
    for (let i = 0; i < N; i++) {
      seam += Math.abs(b.H[i * N] - b.H[i * N + N - 1]) + Math.abs(b.H[i] - b.H[(N - 1) * N + i]);
      inside += Math.abs(b.H[i * N + 200] - b.H[i * N + 199]) + Math.abs(b.H[200 * N + i] - b.H[199 * N + i]);
    }
    assert.ok(seam < 2.5 * inside + 1, `${kind}: across the edge ${seam.toFixed(1)}, inside ${inside.toFixed(1)}`);
  }
});

// A crocodile's belly scales each carry a small pit near one edge; an alligator's do not. It is how the two are told apart.
test("a crocodile's scales each have a pit near their lower edge, an alligator's have none", () => {
  const croc = belly('croc'), gator = belly('gator');
  assert.ok(croc.cells.every((c) => Array.isArray(c.pit)));
  for (const c of croc.cells) {
    const [px, py] = c.pit;
    assert.ok(py > c.y + c.h * 0.55 && py < c.y + c.h, 'in the lower half');
    assert.ok(at(croc, px, py) < at(croc, px, py - 0.3 * c.h) - 0.12, 'and it is a hollow');
  }
  assert.ok(gator.cells.every((c) => c.pit === undefined));
});

test('the grain is painted from these heights', () => {
  assert.match(src, /import \{ bellyHeights \} from '\.\/scales\.js';/);
  assert.match(src, /else if\(type==='croc'\|\|type==='gator'\)\{[^}]*paint\(bellyHeights\(type,N,R\)\.H,/);
  assert.doesNotMatch(src, /createRadialGradient\(cx,cy-sh\*0\.12/, "the ruled grid of the alligator's scales is gone");
});
