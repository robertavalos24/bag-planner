// Python's markings: blotches that follow the scales, laid out over an area large enough that no repeat shows on a bag.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MARKS, markTone } from '../src/grain.js';
import { tileOf } from '../src/data.js';

const W = MARKS.cols * MARKS.tiles, H = MARKS.rows * MARKS.tiles;
// how many of the layout's scales have the same tone as the scale dc columns and dr rows along
const same = (dc, dr) => { let n = 0; for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (markTone(c, r) === markTone(c + dc, r + dr)) n++; return n / (W * H); };

test('the markings are laid out over 40 cm each way, on the same scales as the grain', () => {
  assert.equal(MARKS.tiles * tileOf('python'), 40);
  assert.deepEqual([MARKS.cols, MARKS.rows], [14, 20]); // the scales in one repeat of the grain
});

test('the markings repeat after 40 cm, without a seam, and not after every 10 cm', () => {
  assert.equal(same(W, 0), 1);
  assert.equal(same(0, H), 1);
  assert.equal(same(-W, -H), 1);
  for (const [dc, dr] of [[MARKS.cols, 0], [0, MARKS.rows], [MARKS.cols, MARKS.rows], [2 * MARKS.cols, 0], [0, 2 * MARKS.rows]]) {
    const s = same(dc, dr);
    assert.ok(s < 0.75, `${Math.round(s * 100)}% of scales the same ${dc} columns and ${dr} rows along`);
  }
});

test('every scale is pale net, dark rim or the inside of a blotch, in a python\'s proportions', () => {
  const n = [0, 0, 0];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) n[markTone(c, r)]++;
  const share = n.map((x) => x / (W * H));
  assert.equal(n[0] + n[1] + n[2], W * H);
  assert.ok(share[0] > 0.22 && share[0] < 0.45, `pale net ${share[0]}`);
  assert.ok(share[1] > 0.2 && share[1] < 0.45, `dark rims ${share[1]}`);
  assert.ok(share[2] > 0.2 && share[2] < 0.5, `inside blotches ${share[2]}`);
});

test('blotches come in many sizes', () => {
  // the insides of blotches, as groups of scales that touch (a row is half a scale along from the next)
  const seen = new Set(), sizes = [], key = (c, r) => ((r + H) % H) * W + ((c + W) % W);
  for (let r0 = 0; r0 < H; r0++) for (let c0 = 0; c0 < W; c0++) {
    if (markTone(c0, r0) !== 2 || seen.has(key(c0, r0))) continue;
    let n = 0;
    const todo = [[c0, r0]];
    seen.add(key(c0, r0));
    while (todo.length) {
      const [c, r] = todo.pop(), odd = ((r % 2) + 2) % 2;
      n++;
      for (const [dc, dr] of [[-1, 0], [1, 0], [odd ? 0 : -1, -1], [odd ? 1 : 0, -1], [odd ? 0 : -1, 1], [odd ? 1 : 0, 1]]) {
        const k = key(c + dc, r + dr);
        if (!seen.has(k) && markTone(c + dc, r + dr) === 2) { seen.add(k); todo.push([c + dc, r + dr]); }
      }
    }
    sizes.push(n);
  }
  sizes.sort((a, b) => a - b);
  assert.ok(sizes.length >= 40, `${sizes.length} blotches`);
  const small = sizes[Math.floor(sizes.length * 0.15)], large = sizes[Math.floor(sizes.length * 0.85)];
  assert.ok(large >= 2.5 * Math.max(1, small), `sizes from ${small} to ${large} scales`);
});
