// The scales of a crocodile's or an alligator's belly: where each lies, and how high the leather stands at every
// point of one repeat, from 0 (down in a crease) to 1. Plain numbers, no canvas, so it is tested on its own;
// grain.js paints them.
//
// A belly is rows of oblong scales lying across it. The creases between the scales of one row are not in line with
// those of the next, the rows waver, and no two scales are quite alike. A crocodile's scales each carry a small pit
// near one edge. An alligator's have none; they are larger, largest down the middle of the belly, and towards the
// flanks they turn small and round and lie in rows of their own.

// a length of L whole pixels in parts that go as the weights ws, each a whole number of pixels
const split = (L, ws) => { const sum = ws.reduce((a, b) => a + b, 0); let run = 0, last = 0; return ws.map((w) => { run += w; const end = Math.round(run / sum * L), part = end - last; last = end; return part; }); };
const mod = (v, N) => ((v % N) + N) % N;

// How far the picture is pulled out of true, in pixels: slow waves a few scales long, in whole numbers across the
// repeat so that it still goes round. It bends every crease a little and every row with it. at(x, y) gives the pull
// at any point; row(Y, out) fills out with the pull at every whole pixel of row Y, from tables, for the whole picture.
function warpOf(N, pc, kind, R) {
  const T = 2 * Math.PI / N, [long, short] = kind === 'gator' ? [0.13 * pc, 0.06 * pc] : [0.06 * pc, 0.03 * pc], [f1, f2] = kind === 'gator' ? [3, 7] : [2, 5];
  const p = Array.from({ length: 6 }, () => R() * 2 * Math.PI);
  const at = (x, y) => [
    long * Math.sin(T * f1 * y + p[0]) + short * Math.sin(T * (f2 * y + 2 * x) + p[1]) + short * 0.6 * Math.sin(T * (f2 + 4) * y + p[4]),
    long * Math.sin(T * f1 * x + p[2]) + short * Math.sin(T * (f2 * x - 3 * y) + p[3]) + short * 0.6 * Math.sin(T * (f2 + 4) * x + p[5]),
  ];
  // the same sums with every sine looked up: sin(a + b) = sin a cos b + cos a sin b
  const tab = (f) => Float32Array.from({ length: N }, (_, i) => f(i));
  const ownX = tab((y) => long * Math.sin(T * f1 * y + p[0]) + short * 0.6 * Math.sin(T * (f2 + 4) * y + p[4])), ownY = tab((x) => long * Math.sin(T * f1 * x + p[2]) + short * 0.6 * Math.sin(T * (f2 + 4) * x + p[5]));
  const s1 = tab((y) => short * Math.sin(T * f2 * y + p[1])), c1 = tab((y) => short * Math.cos(T * f2 * y + p[1])), s2 = tab((x) => Math.sin(T * 2 * x)), c2 = tab((x) => Math.cos(T * 2 * x));
  const s3 = tab((x) => short * Math.sin(T * f2 * x + p[3])), c3 = tab((x) => short * Math.cos(T * f2 * x + p[3])), s4 = tab((y) => Math.sin(T * 3 * y)), c4 = tab((y) => Math.cos(T * 3 * y));
  const row = (Y, wx, wy) => { for (let X = 0; X < N; X++) { wx[X] = ownX[Y] + s1[Y] * c2[X] + c1[Y] * s2[X]; wy[X] = ownY[X] + s3[X] * c4[Y] - c3[X] * s4[Y]; } };
  return { at, row };
}

// The scales as whole-pixel rectangles that fill the N × N repeat; one may run over an edge and come round.
// A scale: x, y, w, h; round (its corners, 0 square to 1 a full curve); top (how high it stands); soft (how much of
// it is rounded shoulder); gap (half the crease's floor, in pixels); row (belly scales: which row they lie in).
function layout(kind, N, R) {
  const cells = [], put = (x, y, w, h, more) => cells.push({ x: mod(x, N), y: mod(y, N), w, h, ...more });
  const near = (lo, hi) => lo + R() * (hi - lo);
  if (kind === 'croc') {
    // ten centimetres of belly: seven rows of six scales
    const pc = N / 10, hs = split(N, Array.from({ length: 7 }, () => near(0.86, 1.14))), ws = split(N, Array.from({ length: 6 }, () => near(0.9, 1.1)));
    let y = Math.floor(R() * N / 7);
    const x0 = Math.floor(R() * N / 6);
    hs.forEach((h, j) => {
      // the creases of this row, each a little to one side of where the row above has it
      const xs = [x0]; for (const w of ws) xs.push(xs.at(-1) + w);
      const at = xs.slice(0, 6).map((x, i) => x + Math.round((R() - 0.5) * 0.26 * Math.min(ws[i], ws[(i + 5) % 6])));
      at.push(at[0] + N);
      for (let i = 0; i < 6; i++) put(at[i], y, at[i + 1] - at[i], h, { row: j, round: near(0.24, 0.38), top: near(0.9, 1), soft: near(0.19, 0.25), gap: pc * near(0.016, 0.024) });
      y += h;
    });
    return cells;
  }
  // an alligator's belly, 36 cm from flank to flank, its midline down the middle of the repeat
  const pc = N / 36, mid = N / 2, px = (cm) => Math.round(cm * pc);
  const hs = split(N, Array.from({ length: 17 }, () => near(0.88, 1.12)));
  const wide = [3, 2.7, 2.35, 2, 1.7, 1.45], edge = [wide[0] / 2]; // the belly scales' widths from the midline out, in cm
  for (let i = 1; i < wide.length; i++) edge.push(edge.at(-1) + wide[i]);
  const turn = [1.25, 1.1], F = edge.at(-1) + turn[0] + turn[1]; // then two narrower ones, in half rows, out to F
  let y = Math.floor(R() * N / 17);
  hs.forEach((h, j) => {
    const big = { row: j, round: 0, top: 0, soft: 0, gap: 0 }, scale = () => ({ ...big, round: near(0.2, 0.32), top: near(0.9, 1), soft: near(0.19, 0.25), gap: pc * near(0.02, 0.028) });
    // this row's creases on each side, each a little off the row above's
    const side = () => edge.map((e, i) => px(e + (R() - 0.5) * 0.24 * wide[Math.min(i + 1, wide.length - 1)]));
    const right = side(), left = side();
    put(mid - left[0], y, left[0] + right[0], h, scale());
    for (const [sgn, es] of [[1, right], [-1, left]]) {
      for (let i = 0; i + 1 < es.length; i++) put(sgn > 0 ? mid + es[i] : mid - es[i + 1], y, es[i + 1] - es[i], h, scale());
      // where the belly turns to the flank: two half rows of two smaller, rounder scales
      const h1 = Math.round(h * near(0.44, 0.56));
      for (const [yy, hh] of [[y, h1], [y + h1, h - h1]]) {
        const m = px(edge.at(-1) + turn[0] + (R() - 0.5) * 0.3), xs = [es.at(-1), m, px(F)];
        for (let i = 0; i < 2; i++) put(sgn > 0 ? mid + xs[i] : mid - xs[i + 1], yy, xs[i + 1] - xs[i], hh, { round: near(0.45, 0.62), top: near(0.88, 0.98), soft: near(0.36, 0.46), gap: pc * near(0.02, 0.028) });
      }
    }
    y += h;
  });
  // the flanks: columns of small round scales, each column in rows of its own
  const cols = split(N / 2 - px(F), [1.05, 1, 0.95, 0.95]);
  for (const sgn of [1, -1]) {
    let x = px(F);
    for (const w of cols) {
      const n = Math.round(N / (w * 1.1)), rows = split(N, Array.from({ length: n }, () => near(0.85, 1.15)));
      let yy = Math.floor(R() * N / n);
      for (const hh of rows) { put(sgn > 0 ? mid + x : mid - x - w, yy, w, hh, { round: near(0.72, 0.95), top: near(0.84, 0.97), soft: near(0.55, 0.7), gap: pc * near(0.02, 0.032) }); yy += hh; }
      x += w;
    }
  }
  return cells;
}

// the crease's floor, how deep a pit is, and the least width of a scale's rounded shoulder, in cm
const FLOOR = 0.05, PIT = 0.3, SHOULDER = 0.17;
// kind: 'croc' or 'gator'; N: pixels across the repeat; R: a random number generator (the same one gives the same
// skin). Gives H, the heights row by row; cells, the scales; ids, which scale each point of the layout lies in.
export function bellyHeights(kind, N, R) {
  const pc = N / (kind === 'gator' ? 36 : 10), cells = layout(kind, N, R), warp = warpOf(N, pc, kind, R);
  const ids = new Uint16Array(N * N);
  cells.forEach((c, i) => { for (let y = c.y; y < c.y + c.h; y++) { const row = mod(y, N) * N; for (let x = c.x; x < c.x + c.w; x++) ids[row + mod(x, N)] = i; } });
  // each scale's middle, half sizes inside its crease, corner radius, shoulder and height, worked out once
  const shape = new Float32Array(cells.length * 7);
  cells.forEach((c, i) => { const hw = c.w / 2 - c.gap, hh = c.h / 2 - c.gap, least = Math.min(hw, hh); shape.set([c.x + c.w / 2, c.y + c.h / 2, hw, hh, c.round * least, Math.min(least, Math.max(c.soft * least, SHOULDER * pc)), c.top], i * 7); });
  // a crocodile's pit: near the scale's lower edge, a millimetre across
  const pr = pc * 0.055, pits = kind === 'croc' ? cells.map((c) => [c.x + c.w * (0.5 + (R() - 0.5) * 0.3), c.y + c.h * (0.74 + R() * 0.08)]) : null;
  const half = N / 2, H = new Float32Array(N * N), WX = new Float32Array(N), WY = new Float32Array(N);
  for (let Y = 0; Y < N; Y++) {
    warp.row(Y, WX, WY);
    for (let X = 0; X < N; X++) {
      const u = X + WX[X], v = Y + WY[X];
      let iu = Math.floor(u), iv = Math.floor(v);
      if (iu < 0) iu += N; else if (iu >= N) iu -= N;
      if (iv < 0) iv += N; else if (iv >= N) iv -= N;
      const id = ids[iv * N + iu], k = id * 7, hw = shape[k + 2], hh = shape[k + 3], r = shape[k + 4];
      let dx = u - shape[k], dy = v - shape[k + 1];
      if (dx > half) dx -= N; else if (dx < -half) dx += N;
      if (dy > half) dy -= N; else if (dy < -half) dy += N;
      // how far outside the scale's rounded outline (inside it: below zero)
      const q0 = Math.abs(dx) - (hw - r), q1 = Math.abs(dy) - (hh - r), d = (q0 > 0 && q1 > 0 ? Math.sqrt(q0 * q0 + q1 * q1) : Math.max(q0, q1)) - r;
      let h = FLOOR;
      if (d < 0) {
        // a rounded shoulder up from the crease, then a top that is all but flat, a little fuller in its middle
        const t = Math.min(1, -d / shape[k + 5]), ax = dx / hw, ay = dy / hh;
        h = FLOOR + (shape[k + 6] - FLOOR) * (1 - (1 - t) * (1 - t)) * (0.94 + 0.06 * (1 - ax * ax) * (1 - ay * ay));
        if (pits) { let px = u - pits[id][0], py = v - pits[id][1]; if (px > half) px -= N; else if (px < -half) px += N; if (py > half) py -= N; else if (py < -half) py += N; const q = (px * px + py * py) / (pr * pr); if (q < 6) h -= PIT * Math.exp(-q * 1.1); }
      }
      H[Y * N + X] = h < 0 ? 0 : h > 1 ? 1 : h;
    }
  }
  // where each pit lies in the picture: the place that the warp carries onto it
  if (pits) cells.forEach((c, i) => { let [x, y] = pits[i]; for (let k = 0; k < 6; k++) { const [wx, wy] = warp.at(x, y); x = pits[i][0] - wx; y = pits[i][1] - wy; } c.pit = [x, y]; });
  return { N, H, cells, ids };
}
