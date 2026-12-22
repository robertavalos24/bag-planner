// The pattern engine: turns a design into flat pieces with cut lines, stitch lines
// and stitching holes, plus the seams, thread, leather and hardware it needs.
// It only does arithmetic (no page or 3D code), so it can be tested on its own.
// Lengths are in centimetres with y up; the design's own settings use mm where the
// controls do (stitch line, seam allowance, pitch, thickness, punch radius).
//
// Construction: seams are stitched flush, through two edge margins pressed together.
// A gusset, side or bucket wall is therefore cut to the length of the panel's stitch
// line (plus the margin at each end), and punched hole for hole with it.
//
// A part can be crochet instead of leather. Its pieces are then worked to the same finished
// outline (so many stitches by so many rows, from the stitch's gauge) and take yarn, not hide:
// they have no holes, no seam allowance and no stiffener. Where crochet meets leather, the
// leather keeps its holes and the crochet edge is sewn on through them.
import { MAT, LCOL, YCOL, EDGE, LINING, LNAME, CONE_M, hasFlap, chainStyles, leatherOf, thickOf, isMixed, isCrochet } from './data.js';
import { plen, area, roundPoly, offsetPoly, insetRounded, punch, subPath } from './geometry.js';
import { fitChecks, dRingFor } from './seams.js';

export const hasChain = (st) => st.chain !== 'leather' && chainStyles.includes(st.style);

export function formats(units) {
  const inch = units === 'in';
  return {
    fmt: (cm, d) => (inch ? (cm / 2.54).toFixed(d ?? (cm < 25 ? 2 : 1)) + ' in' : cm.toFixed(d ?? 1) + ' cm'),
    fmtL: (cm) => (inch ? (cm / 2.54 / 12 >= 3 ? (cm / 91.44).toFixed(1) + ' yd' : (cm / 2.54).toFixed(0) + ' in') : cm >= 200 ? (cm / 100).toFixed(1) + ' m' : cm.toFixed(0) + ' cm'),
    mm: (v) => (inch ? (v / 25.4).toFixed(3) + ' in' : v + ' mm'),
  };
}

/* ---------- the shape of the bag ---------- */

export function geo(st) {
  const s = st.style, W = st.W, H = st.H, D = s === 'pouch' ? 1.2 : s === 'bucket' ? st.W : st.D, Wt = Math.max(4, W * (1 - st.T / 100));
  const R = s === 'bucket' ? 0 : Math.max(0, Math.min(st.R, W / 2 - 0.5, H / 2));
  const flap = hasFlap(s), sideLen = Math.hypot(H, (W - Wt) / 2), wide = (y) => W + ((Wt - W) * y) / H; // the bag's width at height y
  // The rounded top. On a flap bag the top strip is sewn between the arched back and the arched flap, so the front
  // stops a little lower, clear of that seam. The curve may take the top's whole width, but leaves some straight side
  // above the bottom corner (and straight flap below it): 1 cm, and room for the stitch line to turn at each end.
  const m = st.sa > 0 ? 0 : st.edge / 10, drop = flap ? m + thickOf(st, 'flap') / 10 : 0;
  const half = topAngle(W, Wt, H) / 2, reach = Math.min(Wt / 2, sideLen - drop * (sideLen / H) - R * Math.tan(half) - 1 - 2 * m, flap ? st.F * (sideLen / H) - 1 - m : Infinity);
  const topMax = s === 'bucket' ? 0 : Math.max(0, reach * Math.tan(half)), top = Math.min(st.TR || 0, topMax), topR = top >= 1 ? top : 0;
  const back = panel(W, Wt, H, R, topR), front = topR && flap ? panel(W, wide(H - drop), H - drop, R, topR) : back;
  // a rounded flap carries on down the line of the bag's sides; a square one hangs straight from the fold
  const flapW = topR && flap ? wide(H - st.F) : Wt;
  const flapR = !flap ? 0 : topR
    ? Math.max(0, Math.min(st.FR, flapW / 2, (st.F * (sideLen / H) - topR / Math.tan(half) - 0.5) * Math.tan(Math.PI / 2 - half)))
    : Math.max(0, Math.min(st.FR, st.F, Wt / 2));
  return {
    s, W, H, D, Wt, R, prof: back.poly, sideLen, F: st.F, L: st.L, S: st.S, topR, topMax, front, back, flapR, flapW,
    flapArch: topR && flap ? panel(flapW, Wt, st.F, flapR, topR) : null,
    boxPanels: s === 'box' && R === 0,
  };
}
// the angle inside a panel's top corners, between its top edge and its side
const topAngle = (W, Wt, H) => Math.acos((Wt - W) / 2 / Math.hypot(H, (W - Wt) / 2));
// A panel W wide at the base, Wt at the top and H tall, its bottom corners rounded by R and its top corners by TR.
// base and radii draw it (from the top left, anticlockwise); spring is how high its sides run before the top curves in.
// With a rounded top each side has an extra point on its straight part, so the two corners it joins do not have to
// halve it between them.
function panel(W, Wt, H, R, TR) {
  const w = (y) => (W + ((Wt - W) * y) / H) / 2, L = Math.hypot(H, (W - Wt) / 2), half = topAngle(W, Wt, H) / 2;
  if (!TR) {
    const base = [[-Wt / 2, H], [-W / 2, 0], [W / 2, 0], [Wt / 2, H]], radii = [0, R, R, 0];
    return { W, Wt, H, L, base, radii, poly: roundPoly(base, radii), spring: H };
  }
  const spring = H * (1 - TR / Math.tan(half) / L), ym = (spring + (H * R * Math.tan(half)) / L) / 2;
  const base = [[-Wt / 2, H], [-w(ym), ym], [-W / 2, 0], [W / 2, 0], [w(ym), ym], [Wt / 2, H]], radii = [TR, 0, R, R, 0, TR];
  return { W, Wt, H, L, base, radii, poly: roundPoly(base, radii), spring };
}
// The point on a panel's left or right side (sx -1 or 1) where its top curve springs, moved in cm in from the edge
// and down cm down the side.
export function springPoint(p, sx, inset = 0, down = 0) {
  const d = (p.W - p.Wt) / 2 / p.L, h = p.H / p.L, x = (p.W + ((p.Wt - p.W) * p.spring) / p.H) / 2;
  return [sx * (x + d * down - h * inset), p.spring - h * down - d * inset];
}
// a panel's top edge from its right spring point over the curve to its left one, and the rest of its outline: the U
// down the left side, across the base and up the right
export const topPath = (p) => subPath(p.poly, springPoint(p, 1), springPoint(p, -1));
export const sidePath = (p) => subPath(p.poly, springPoint(p, -1), springPoint(p, 1));
// how high a panel's top edge is at x
export function topAt(p, x) {
  const t = topPath(p);
  for (let i = 1; i < t.length; i++) {
    const [a, b] = [t[i - 1], t[i]];
    if (x <= a[0] && x >= b[0] && a[0] > b[0]) return a[1] + ((b[1] - a[1]) * (a[0] - x)) / (a[0] - b[0]);
  }
  return p.spring;
}
// half a millimetre below the spring point: there the stitch line inside a curve is surely still straight
export const LEVEL = 0.05;
const flapBase = (g) => [[-g.Wt / 2, 0], [g.Wt / 2, 0], [g.Wt / 2, -g.F], [-g.Wt / 2, -g.F]];
// the flap as it hangs over the front, from the top edge (y = 0) down
const down = (pts, y) => pts.map((q) => [q[0], q[1] - y]);
export const flapOutline = (g) => (g.flapArch ? down(g.flapArch.poly, g.F) : roundPoly(flapBase(g), [0, 0, g.flapR, g.flapR]));
export const flapStitch = (g, e) => (g.flapArch ? down(insetRounded(g.flapArch.base, g.flapArch.radii, e), g.F) : insetRounded(flapBase(g), [0, 0, g.flapR, g.flapR], e));
export const frontStitch = (g, e) => insetRounded(g.front.base, g.front.radii, e);
export const backStitch = (g, e) => insetRounded(g.back.base, g.back.radii, e);

export function logoPlace(st, g) {
  const flap = hasFlap(st.style), pos = st.logoPos === 'auto' ? (flap ? 'flap' : 'front') : st.logoPos;
  const asp = st.logo === 'word' ? 6 : 1, w = st.logoSize * (asp > 2 ? 2.2 : 1), h = w / asp;
  if (g.s === 'bucket') return { pos: 'front', x: 0, y: g.H * 0.55, w, h };
  if (pos === 'flap' && flap) return { pos, x: 0, y: g.H - g.F * 0.5, w, h };
  if (pos === 'corner') return { pos, x: g.W / 2 - g.R - w * 0.5 - 1.5, y: h * 0.5 + 1.8, w, h };
  if (pos === 'back') return { pos, x: 0, y: g.H * 0.55, w, h };
  return { pos: 'front', x: 0, y: flap ? Math.min(g.H * 0.45, (g.H - g.F) * 0.5) : g.H * 0.55, w, h };
}

// true when the logo sits on a crochet part (the flap and the back of a flap bag are its 'flap' part)
export function logoOnCrochet(st, g) {
  const pos = logoPlace(st, g).pos, flap = hasFlap(st.style);
  return isCrochet(leatherOf(st, g.s !== 'bucket' && flap && (pos === 'flap' || pos === 'back') ? 'flap' : 'body').t);
}

/* ---------- pattern pieces ---------- */

const rect = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
const gapsMm = (runs) => {
  const g = runs.map((r) => (r.len / r.n) * 10);
  return [Math.min(...g), Math.max(...g)];
};

// which part of the bag each leather piece belongs to (anything else is body)
const PIECE_PART = { 'Back + flap': 'flap', Flap: 'flap', Top: 'flap', Gusset: 'sides', Side: 'sides', Base: 'sides', Welt: 'sides', Strap: 'strap', Handle: 'strap', 'Weaving lace': 'strap' };
const colourName = (c) => ([...LCOL, ...YCOL].find((x) => x[1].toLowerCase() === c.toLowerCase()) || ['custom colour'])[0];
export const leatherLabel = (l) => `${MAT[l.t].n}, ${colourName(l.c).toLowerCase()}`;

export function buildPattern(st) {
  const g = geo(st), { fmt, fmtL, mm } = formats(st.units);
  const e = st.edge / 10, sa = st.sa / 10, pitch = st.pitch / 10, t = st.thick / 10;
  const m = sa > 0 ? 0 : e; // how far the stitch line sits inside the finished outline
  const flap = hasFlap(st.style), chain = hasChain(st);
  // which parts are crochet, and how thick each part is (crochet has its own thickness)
  const isC = (part) => isCrochet(leatherOf(st, part).t), tOf = (part) => (isC(part) ? MAT[leatherOf(st, part).t].thick / 10 : t);
  const backPart = flap ? 'flap' : 'body';
  const P = [], seams = [], hw = []; // hw rows: [name, detail, is it metal]
  let sewnExtra = 0; // seams whose thread is counted on a crochet piece, which carries none of its own
  const shaped = (props, base, radii = base.map(() => 0)) => ({ ...props, poly: roundPoly(base, radii), stitch: insetRounded(base, radii, m) });

  // A strip (gusset, box side or base) whose two long rows join a panel hole for hole.
  // runs: the panel's runs of stitching it joins, in order, each { len, n }.
  const strip = (props, width, runs) => {
    const len = runs.reduce((a, r) => a + r.len, 0), Lg = len + 2 * m, holes = [], ys = [m];
    let y = m;
    for (const r of runs) {
      for (let k = 1; k <= r.n; k++) ys.push(y + (r.len * k) / r.n);
      y += r.len;
    }
    for (const x of [m, width - m]) for (const yy of ys) holes.push([x, yy, 0, 1]);
    const endLen = width - 2 * m, nEnd = Math.max(1, Math.round(endLen / pitch));
    for (const yy of [m, Lg - m]) for (let k = 1; k < nEnd; k++) holes.push([m + (endLen * k) / nEnd, yy, 1, 0]);
    return { ...props, poly: rect(width, Lg), stitch: [[m, m], [width - m, m], [width - m, Lg - m], [m, Lg - m]], holes, length: Lg, endLen, endHoles: nEnd + 1 };
  };

  let joinLen = 0; // length of the main seam a welt runs along
  const topRows = { l: 0, h: 0 }; // decorative stitching along the bag's top edge: leather only
  const topRow = (part, l, h) => { if (!isC(part)) { topRows.l += l; topRows.h += h; } };
  if (g.s === 'bucket') {
    const R1 = g.W / 2, R2 = g.Wt / 2, rs = R1 - m, C = 2 * Math.PI * rs, nBase = Math.max(3, Math.round(C / pitch));
    // base: holes evenly round the stitch circle
    const bh = Array.from({ length: nBase }, (_, k) => {
      const a = (2 * Math.PI * k) / nBase;
      return [rs * Math.cos(a), rs * Math.sin(a), -Math.sin(a), Math.cos(a)];
    });
    const ring = bh.map(([x, y]) => [x, y]), N = 180, ro = R1 / Math.cos(Math.PI / N);
    // the cut circle is drawn as a polygon just outside the true circle, never inside it
    const outline = m > 0 ? Array.from({ length: N }, (_, i) => [ro * Math.cos((2 * Math.PI * i) / N), ro * Math.sin((2 * Math.PI * i) / N)]) : ring;
    P.push({ name: 'Base', count: 1, poly: outline, stitch: ring, holes: bh, dims: 'Ø ' + fmt(g.W), sewn: C });

    // wall: wraps the base's stitch circle; its bottom row takes one hole per base hole
    const flare = R2 - R1, wh = [];
    let S, topLen, endLen, nTop, nEnd, dims;
    if (Math.abs(flare) < 0.05) {
      const yb = m, yt = g.H; // stitch rows; the cut wall runs from 0 to H + m
      nTop = Math.max(1, Math.round(C / pitch));
      nEnd = Math.max(1, Math.round((yt - yb) / pitch));
      const bottom = Array.from({ length: nBase + 1 }, (_, k) => [(C * k) / nBase, yb]);
      const top = Array.from({ length: nTop + 1 }, (_, k) => [C - (C * k) / nTop, yt]);
      S = [...bottom, ...top];
      for (const [x, y] of bottom) wh.push([x, y, 1, 0]);
      for (let k = 1; k < nEnd; k++) wh.push([C, yb + ((yt - yb) * k) / nEnd, 0, 1]);
      for (const [x, y] of top) wh.push([x, y, -1, 0]);
      for (let k = 1; k < nEnd; k++) wh.push([0, yt - ((yt - yb) * k) / nEnd, 0, -1]);
      topLen = C;
      endLen = yt - yb;
      dims = fmt(C + 2 * m) + ' × ' + fmt(g.H + m);
    } else {
      // a tapered or flared wall is part of a cone: unroll it into a ring sector
      const sl = Math.hypot(g.H, flare), th = (2 * Math.PI * Math.abs(flare)) / sl, sg = flare > 0 ? 1 : -1;
      const rb = (rs * sl) / Math.abs(flare), rt = rb + sg * (sl - m); // bottom and top stitch rows
      const pt = (r, a) => [r * Math.sin(a), sg * r * Math.cos(a)];
      nTop = Math.max(1, Math.round((rt * th) / pitch));
      nEnd = Math.max(1, Math.round(Math.abs(rt - rb) / pitch));
      const bottom = Array.from({ length: nBase + 1 }, (_, k) => -th / 2 + (th * k) / nBase);
      const top = Array.from({ length: nTop + 1 }, (_, k) => th / 2 - (th * k) / nTop);
      S = [...bottom.map((a) => pt(rb, a)), ...top.map((a) => pt(rt, a))];
      const radial = (a, r0, r1) => {
        const d = Math.sign(r1 - r0);
        for (let k = 1; k < nEnd; k++) wh.push([...pt(r0 + ((r1 - r0) * k) / nEnd, a), d * Math.sin(a), d * sg * Math.cos(a)]);
      };
      for (const a of bottom) wh.push([...pt(rb, a), Math.cos(a), -sg * Math.sin(a)]);
      radial(th / 2, rb, rt);
      for (const a of top) wh.push([...pt(rt, a), -Math.cos(a), sg * Math.sin(a)]);
      radial(-th / 2, rt, rb);
      topLen = rt * th;
      endLen = Math.abs(rt - rb);
      dims = `cut as an arc, ${fmt(C)} along the bottom stitch line`;
    }
    P.push({ name: 'Side wall', count: 1, quilt: 1, poly: offsetPoly(S, m), stitch: S, holes: wh, dims, note: isC('body') ? '' : 'the back seam is stitched edge to edge, like the base', sewn: topLen + endLen });
    seams.push({ n: 'Base ↔ side wall', l: C, h: nBase, joined: true, gaps: gapsMm([{ len: C, n: nBase }]), parts: ['sides', 'body'] });
    // a crochet wall is worked in the round, so it has no back seam
    if (!isC('body')) seams.push({ n: 'Side wall back seam', l: endLen, h: nEnd + 1, joined: true, gaps: gapsMm([{ len: endLen, n: nEnd }]), parts: ['body', 'body'] });
    topRow('body', topLen, nTop + 1);
    if (isC('sides') && !isC('body')) sewnExtra += C;
    joinLen = C;
    P.push({ name: 'Strap', count: 1, base: rect(g.L, g.S), dims: fmt(g.L) + ' × ' + fmt(g.S), spine: 1 });
  } else {
    const arched = g.topR ? ` · top corners ${fmt(g.topR)} radius` : '';
    const front = shaped({ name: flap ? 'Front' : 'Front / back', count: flap ? 1 : 2, quilt: 1, dims: fmt(g.W) + ' × ' + fmt(g.front.H) + arched }, g.front.base, g.front.radii);
    // the stitch line's top corners: the U-shaped seam runs between them. Under a rounded top it stops where the
    // curve springs, so the gusset ends level with that, and the curve above it is a free edge
    const A = g.topR ? springPoint(g.front, -1, m, m) : front.stitch[0], B = g.topR ? springPoint(g.front, 1, m, m) : front.stitch.at(-1);
    if (g.topR && g.s !== 'pouch') front.note = 'the gusset ends where the curve starts; finish the edge above it';
    front.holes = punch(front.stitch, pitch, { anchors: g.topR ? [A, B] : [] }).holes;
    const U = punch(subPath(front.stitch, A, B), pitch, { closed: false });
    const uLen = U.runs.reduce((a, r) => a + r.len, 0), uGaps = U.runs.reduce((a, r) => a + r.n, 0), loop = plen(front.stitch, true);
    // a and b: the parts the seam joins, the panel first (its piece carries the seam's thread)
    const uSeam = (n, a, b) => {
      if (isC(a) && !isC(b)) sewnExtra += uLen;
      return { n, l: uLen, h: uGaps + 1, joined: true, gaps: gapsMm(U.runs), parts: [a, b] };
    };
    const frontTop = { l: loop - uLen, h: front.holes.length - uGaps + 1 };
    joinLen = uLen;
    P.push(front);
    if (g.s === 'pouch') {
      front.sewn = 2 * loop - uLen; // the two halves share the U seam
      seams.push(uSeam('Front ↔ back', 'body', 'body'));
      topRow('body', 2 * frontTop.l, 2 * frontTop.h);
    } else {
      front.sewn = front.count * loop;
      topRow('body', frontTop.l * front.count, frontTop.h * front.count);
      let backName = 'Back', flapRow = null;
      if (flap && g.topR) {
        // a curved edge cannot fold, so a rounded top is three pieces: the back and the flap, their tops cut to the
        // same curve, and a strip between them that bends over it. Each side of the strip is punched like the curve
        // it joins; the strip is wider than the gusset by one leather thickness for each seam, as a fold would be.
        const tf = tOf('flap'), C = springPoint(g.back, -1, m, LEVEL), E = springPoint(g.back, 1, m, LEVEL), flapPt = ([x, y]) => [x, y - g.H];
        const back = shaped({ name: 'Back', count: 1, quilt: 1, dims: fmt(g.W) + ' × ' + fmt(g.H) + arched }, g.back.base, g.back.radii);
        back.holes = punch(back.stitch, pitch, { anchors: [A, B, C, E] }).holes;
        back.sewn = plen(back.stitch, true);
        const fl = shaped({ name: 'Flap', count: 1, quilt: 1, dims: fmt(Math.max(g.Wt, g.flapW)) + ' × ' + fmt(g.F) + arched, note: 'its rounded top is sewn to the top strip' }, down(g.flapArch.base, g.F), g.flapArch.radii);
        fl.holes = punch(fl.stitch, pitch, { anchors: [flapPt(C), flapPt(E)] }).holes;
        fl.sewn = plen(fl.stitch, true);
        const arc = punch(subPath(back.stitch, E, C), pitch, { closed: false }).runs;
        const lid = strip({ name: 'Top', count: 1, note: 'bends over the curve between the back and the flap' }, g.D + 2 * tf, arc);
        lid.dims = fmt(g.D + 2 * tf) + ' × ' + fmt(lid.length);
        lid.sewn = 2 * lid.endLen; // its two ends; the long rows are the back and flap seams
        P.push(back, lid, fl);
        const aLen = arc.reduce((a, r) => a + r.len, 0), aGaps = arc.reduce((a, r) => a + r.n, 0), lidSeam = (n) => ({ n, l: aLen, h: aGaps + 1, joined: true, gaps: gapsMm(arc), parts: ['flap', 'flap'] });
        seams.push(uSeam('Front ↔ gusset', 'body', 'sides'), uSeam('Back ↔ gusset', 'flap', 'sides'), lidSeam('Back ↔ top'), lidSeam('Flap ↔ top'));
        if (!isC('flap')) flapRow = { n: 'Flap edge', l: fl.sewn - aLen, h: fl.holes.length - aGaps + 1, joined: false };
      } else if (flap) {
        // the back carries on over the top and down the front as the flap;
        // each 90° fold over the gusset takes about one leather thickness of extra length
        const tf = tOf('flap'), top = g.H + g.D + g.F + 2 * tf;
        const back = shaped({
          name: 'Back + flap', count: 1, quilt: 1, folds: [g.H + tf / 2, g.H + g.D + 1.5 * tf], foldW: g.Wt / 2, dims: fmt(g.W) + ' × ' + fmt(top),
          note: isC('flap') ? 'worked in one piece; it folds over the top at the dashed lines' : `fold at the dashed lines; includes ${mm(2 * st.thick)} fold allowance; skive folds to half thickness`, topEdge: top,
        }, [[-g.W / 2, 0], [g.W / 2, 0], [g.Wt / 2, g.H], [g.Wt / 2, top], [-g.Wt / 2, top], [-g.Wt / 2, g.H]], [g.R, g.R, 0, g.flapR, g.flapR, 0]);
        // holes at the front's stitch corners, so the back's U is punched exactly like the front's
        back.holes = punch(back.stitch, pitch, { anchors: [A, B] }).holes;
        const bl = plen(back.stitch, true);
        back.sewn = bl;
        P.push(back);
        backName = 'Back + flap';
        seams.push(uSeam('Front ↔ gusset', 'body', 'sides'), uSeam('Back + flap ↔ gusset', 'flap', 'sides'));
        if (!isC('flap')) flapRow = { n: 'Flap edge', l: bl - uLen, h: back.holes.length - uGaps + 1, joined: false };
      } else seams.push(uSeam('Front ↔ ' + (g.boxPanels ? 'sides + base' : 'gusset'), 'body', 'sides'), uSeam(backName + ' ↔ ' + (g.boxPanels ? 'sides + base' : 'gusset'), 'body', 'sides'));
      if (g.boxPanels) {
        // square box: sides and base take the runs between the front's corners
        const side = strip({ name: 'Side', count: 2 }, g.D, [U.runs[0]]), base = strip({ name: 'Base', count: 1 }, g.D, [U.runs[1]]);
        side.dims = fmt(g.D) + ' × ' + fmt(side.length);
        side.sewn = 2 * side.endLen; // their top ends; the rest is in the panel and base seams
        base.dims = fmt(base.length) + ' × ' + fmt(g.D);
        base.sewn = 0;
        P.push(side, base);
        seams.push({ n: 'Base ↔ each side', l: side.endLen, h: side.endHoles, joined: true, gaps: gapsMm([{ len: side.endLen, n: side.endHoles - 1 }]), parts: ['sides', 'sides'] });
        topRow('sides', 2 * side.endLen, 2 * side.endHoles);
      } else {
        const gus = strip({ name: 'Gusset', count: 1, note: 'one strip: up one side, across the base, up the other' }, g.D, U.runs);
        gus.dims = fmt(g.D) + ' × ' + fmt(gus.length);
        gus.sewn = 2 * gus.endLen; // its two ends; the long rows are the front and back seams
        P.push(gus);
        topRow('sides', 2 * gus.endLen, 2 * gus.endHoles);
      }
      if (flapRow) seams.push(flapRow);
    }
    if (g.s === 'tote' || g.s === 'box') P.push({ name: 'Handle', count: 2, base: rect(g.L, g.S), dims: fmt(g.L) + ' × ' + fmt(g.S), spine: 1 });
    // a rolled leather handle is two layers stitched as one round cord filler; a crochet one is a single strip
    const rolled = (n) => P.push(isC('strap')
      ? { name: 'Handle', count: n, base: rect(g.L, g.S * 2.2), dims: fmt(g.L) + ' × ' + fmt(g.S * 2.2), spine: 1, wrap: 1 }
      : { name: 'Handle', count: 2 * n, layers: 2, base: rect(g.L, g.S * 2.2), dims: fmt(g.L) + ' × ' + fmt(g.S * 2.2), spine: 1, note: n > 1 ? '2 per handle, rolled around cord filler' : 'roll around cord filler, cut 2 and stitch as one' });
    if (g.s === 'twohandle') rolled(2);
    if (g.s === 'tophandle') rolled(1);
    if (g.s === 'crossbody') P.push({ name: 'Strap', count: 1, base: rect(g.L, g.S), dims: fmt(g.L) + ' × ' + fmt(g.S), spine: 1 });
  }

  // chain straps replace leather straps
  if (chain) {
    const idx = P.findIndex((p) => p.name === 'Strap' || p.name === 'Handle');
    if (idx >= 0) {
      const cnt = P[idx].count;
      P.splice(idx, 1);
      hw.push(['Metal purse chain, 8–10 mm', fmt(g.L * cnt) + (cnt > 1 ? ` (2 × ${fmt(g.L)})` : ''), 1]);
      hw.push(['Jump rings or D-rings', cnt * 2 + '', 1]);
      hw.push(['Leather tabs to hold the rings', cnt * 2 + ' × ' + fmt(6) + ' × ' + fmt(1.5)]);
      if (st.chain === 'woven') {
        if (isC('strap')) hw.push(['T-shirt yarn to weave through the chain', `${cnt} × ${fmt(g.L * 1.3)}, in ${colourName(leatherOf(st, 'strap').c).toLowerCase()}`]);
        else P.push({ name: 'Weaving lace', count: cnt, poly: rect(g.L * 1.3, 1.2), dims: fmt(g.L * 1.3) + ' × ' + fmt(1.2), spine: 1, nostitch: 1, note: 'skive thin, fold and weave through the chain' });
      }
    }
  }
  // straps and handles: square, rounded with a corner punch, or fully round ends
  const punchR = st.punch / 10;
  for (const p of P) {
    if (!p.base) continue;
    if (isC('strap')) { p.poly = p.base; delete p.base; continue; } // a crochet strap is a plain strip
    const h = p.base[2][1], r = st.ends === 'round' ? h / 2 : st.ends === 'rounded' ? Math.min(punchR, h / 2) : 0;
    Object.assign(p, shaped({}, p.base, [r, r, r, r]));
    if (h - 2 * m < 0.3) {
      // the two rows would meet or cross (the fit checks say so too)
      Object.assign(p, { nostitch: 1, note: `too narrow for a stitch row ${mm(st.edge)} in from each edge: leave it unstitched and finish the edges, or widen it` });
      delete p.stitch;
    } else {
      p.holes = punch(p.stitch, pitch).holes;
      p.sewn = (plen(p.stitch, true) * p.count) / (p.layers || 1);
    }
    if (st.ends === 'rounded') { p.punched = 1; p.dims += ` · ${mm(st.punch)} corners`; }
    if (st.ends === 'round') { p.roundEnds = 1; p.dims += ' · round ends'; }
    delete p.base;
  }

  if (!chain && (g.s === 'crossbody' || g.s === 'bucket')) hw.push([`D-rings, ${dRingFor(g.S)} mm inside width`, `2, to fit the ${fmt(g.S)} strap, each on a leather tab`, 1]);
  if (g.s === 'pouch') hw.push(['Metal zip with pull', fmt(Math.ceil(plen(topPath(g.front), false) - 1)) + ' or the next stock length up', 1]);
  if (flap && st.clasp === 'turnlock') hw.push(['Twist-lock clasp set (base with its turn piece, slotted flap plate and backing plate)', '1', 1]);
  if (flap && st.clasp === 'snap') hw.push(['Magnetic snap, 14–18 mm', '1 pair', 1]);
  const quilted = st.quilt > 0 && !isC('body'); // crochet is not quilted
  if (quilted) hw.push(['3 mm foam or felt backing, plus lining for quilted panels', 'same size as quilted pieces']);
  if (st.logo !== 'none') {
    const pl = logoPlace(st, g);
    // crochet takes neither a stamp nor foil: on it the logo is a plate
    const onCrochet = logoOnCrochet(st, g), finish = onCrochet ? 'plate' : st.finish;
    const fin = { deboss: 'blind deboss: brass stamp pressed into damp veg-tan before assembly', foil: 'gold foil: hot-foil stamp with a brass die, before assembly', plate: onCrochet ? 'metal plate: engraved, its prongs set through a leather patch behind the crochet' : 'metal plate: engraved, fixed with prongs or screws before lining' }[finish];
    hw.push([`Hook & Chain logo, ${LNAME[st.logo]}, ${fmt(pl.w)} wide`, fin, finish === 'plate' ? 1 : 0]);
    const arch = P.find((p) => p.name === 'Flap'), backFlap = P.find((p) => p.name === 'Back + flap' || p.name === 'Back');
    const tgt = pl.pos === 'flap' ? arch || backFlap : pl.pos === 'back' ? backFlap || P.find((p) => p.name === 'Front / back') : P.find((p) => /^Front/.test(p.name));
    if (tgt && tgt === arch) tgt.logo = { x: pl.x, y: pl.y - g.H, w: pl.w, h: pl.h, rot: 0 };
    // on a back and flap in one the logo is measured from the flap's free edge, and reads upside down on the flat piece
    else if (tgt && g.s !== 'bucket') tgt.logo = { x: pl.x, y: pl.pos === 'flap' ? tgt.topEdge - (pl.y - (g.H - g.F)) : pl.y, w: pl.w, h: pl.h, rot: pl.pos === 'flap' ? 180 : 0 };
  }
  const brand = st.logo === 'none' ? 'mono' : st.logo;
  if (st.engrave && flap && st.clasp === 'turnlock') hw.push(['Clasp engraving', 'H&C ' + LNAME[brand].toLowerCase() + ', laser engraved']);
  if (st.engrave && (g.s === 'tote' || g.s === 'box')) hw.push(['Branded double-cap rivets, 8 mm', (chain ? '4' : '8') + ', stamped H&C', 1]);
  if (st.charm === 'disc') hw.push(['Logo charm', '32 mm engraved disc on a 14 mm split ring', 1]);
  if (st.charm === 'tag') hw.push(['Leather hang tag', '3.2 × 5 cm, H&C stamped, with eyelet and split ring', 1]);
  // the maker's label inside the back, as the 3D view shows it
  if (g.s !== 'pouch') { const lw = Math.min(5, g.Wt * 0.32); hw.push(['Inside label', `a small piece of leather, ${fmt(lw)} × ${fmt(lw * 0.34)}, foil-stamped HOOK & CHAIN and stitched inside the back, under the top edge`]); }
  // each leather piece belongs to a part of the bag, which may have its own leather
  for (const p of P) {
    if (p.lining) continue;
    p.part = PIECE_PART[p.name] || 'body';
    p.leather = leatherOf(st, p.part);
  }
  // stiffener backs the panels and gusset of any leather that cannot hold its own shape
  const s2 = P.filter((p) => !p.lining && MAT[p.leather.t].stiff && (p.quilt || p.name === 'Gusset' || p.name === 'Top' || p.name === 'Side' || p.name === 'Base')).reduce((a, p) => a + Math.abs(area(p.poly)) * p.count, 0);
  if (s2 > 0) hw.push(['Stiffener (bonded leather or Salpa), 0.8 mm', (s2 / 929.03).toFixed(1) + ' sq ft, cut 3 mm inside the stitch line']);
  if (st.edgeCol && P.some((p) => !p.lining && !isCrochet(p.leather.t))) hw.push(['Edge paint', (EDGE.find((x) => x[1] === st.edgeCol) || ['custom'])[0]]);

  // welted seams: a strip sits in each main seam (leather to leather only: a crochet edge takes no welt)
  const welted = st.seamType === 'welted' && !['body', 'sides', backPart].some(isC);
  if (welted) {
    const wl = joinLen + 2 * m, wc = g.s === 'bucket' || g.s === 'pouch' ? 1 : 2;
    P.push({ name: 'Welt', count: wc, poly: rect(wl, 1), dims: fmt(wl) + ' × ' + fmt(1), spine: 1, nostitch: 1, welt: 1, note: 'stitched through with the seam; skive to half thickness' });
  }
  // lining: a copy of each body panel, 1.5 mm smaller so it sits flat inside
  const lin = LINING[st.lining];
  if (st.lining !== 'none') {
    for (const p of P.filter((x) => !x.spine && !x.welt)) {
      P.push({ name: p.name + ' lining', count: p.count, poly: offsetPoly(p.poly, -0.15), dims: p.dims, nostitch: 1, lining: 1, folds: p.folds, foldW: p.foldW && p.foldW - 0.15, note: `cut 1.5 mm smaller all round than the ${isCrochet(p.leather.t) ? 'crochet' : 'leather'} piece` });
    }
  }
  if (st.pocket !== 'none') {
    const pw = Math.round(Math.min(g.s === 'bucket' ? Math.PI * g.Wt * 0.3 : g.Wt * 0.65, 20) * 2) / 2, ph = Math.round(Math.min(g.H * 0.55, 15) * 2) / 2;
    const inLining = st.lining !== 'none';
    // an unlined crochet bag has no leather back to stitch a pocket to: the pocket is then cut from a leather the
    // bag already uses and sewn on through its own holes, or from fabric when the whole bag is crochet
    const parts = ['body', 'sides', backPart, 'strap'].filter((q) => P.some((x) => x.part === q)), pocketPart = isC('body') ? parts.find((q) => !isC(q)) : 'body';
    if (st.pocket === 'slip') {
      const c = Math.min(pw, ph) / 2, radii = st.ends === 'round' ? [c, c, 0, 0] : st.ends === 'rounded' ? [punchR, punchR, punchR, punchR] : [0, 0, 0, 0];
      const pk = shaped({ name: 'Slip pocket', count: 1, dims: fmt(pw) + ' × ' + fmt(ph) }, rect(pw, ph), radii);
      if (st.ends === 'rounded') pk.punched = 1;
      if (inLining) Object.assign(pk, { nostitch: 1, lining: 1, note: 'fold the top edge over 1 cm, sew to the back lining on three sides' });
      else if (!pocketPart) Object.assign(pk, { nostitch: 1, lining: 1, punched: 0, note: 'cut from fabric: hem all four edges, then sew it to the inside of the crochet back on three sides' });
      else {
        // stitched to the back on three sides; the top stays open
        const topY = Math.max(...pk.stitch.map((q) => q[1])), top = pk.stitch.filter((q) => topY - q[1] < 1e-9);
        const left = top.reduce((a, q) => (q[0] < a[0] ? q : a)), right = top.reduce((a, q) => (q[0] > a[0] ? q : a));
        pk.stitch = subPath(pk.stitch, left, right);
        pk.stitchOpen = 1;
        pk.holes = punch(pk.stitch, pitch, { closed: false }).holes;
        pk.sewn = plen(pk.stitch, false);
        pk.note = isC(backPart) ? 'punch three sides, then sew it to the inside of the crochet back through its holes; the top stays open' : 'stitch to the inside of the back on three sides; the top stays open';
        if (pocketPart !== 'body') { pk.part = pocketPart; pk.leather = leatherOf(st, pocketPart); }
      }
      P.push(pk);
    } else {
      P.push({ name: 'Zip pocket bag', count: 1, poly: rect(pw + 2, ph * 2 + 2), dims: fmt(pw + 2) + ' × ' + fmt(ph * 2 + 2), nostitch: 1, lining: 1,
        note: inLining ? 'fold in half behind a zip opening cut into the back lining' : 'lining fabric or thin leather; fold in half behind the zip and sew inside the back' });
      hw.push(['Pocket zip', fmt(pw) + ' opening, closed-end zip', 1]);
    }
  }
  if (P.some((p) => p.punched)) {
    const what = [...new Set(P.filter((p) => p.punched).map((p) => p.name.toLowerCase()))];
    hw.push(['Corner punch', `${mm(st.punch)} radius, for the ${what.join(' and ')} corners`]);
  }
  if (P.some((p) => p.roundEnds)) hw.push(['Round strap end punch', 'the width of the strap, or cut the ends round with a knife']);

  // lay tall pieces on their side, then add the seam allowance and total up
  const mixed = isMixed(st);
  for (const p of P) {
    if (p.lining || p.leather) continue;
    p.part = PIECE_PART[p.name] || 'body';
    p.leather = leatherOf(st, p.part);
  }
  // Crochet pieces: worked to the outline, so many stitches by so many rows at the stitch's gauge.
  const span = (pts) => { const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]); return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; };
  const count = (cm, per10) => Math.max(1, Math.round((cm * per10) / 10));
  for (const p of P) {
    if (p.lining || !isCrochet(p.leather.t)) continue;
    const c = MAT[p.leather.t], [gs, gr] = c.gauge, [w, h] = span(p.poly);
    let work;
    if (p.name === 'Base' && g.s === 'bucket') work = `in the round from a ring, increasing evenly to ${count(Math.PI * g.W, gs)} stitches in about ${count(g.W / 2, gr)} rounds`;
    else if (p.name === 'Side wall') work = `in the round on ${count(Math.PI * g.W, gs)} stitches${Math.abs(g.Wt - g.W) > 0.05 ? `, shaping to ${count(Math.PI * g.Wt, gs)} at the top,` : ''} for ${count(g.sideLen, gr)} rounds`;
    else if (p.spine) work = `${count(Math.min(w, h), gs)} stitches wide for ${count(Math.max(w, h), gr)} rows`;
    else if (/^(Front|Back)/.test(p.name)) work = `${count(g.W, gs)} stitches at the base${Math.abs(g.Wt - g.W) > 0.05 ? `, shaping to ${count(g.Wt, gs)} at the top` : ''}, for ${count(h, gr)} rows${g.topR ? `, decreasing at both ends over the last ${count(g.H - g.back.spring, gr)} to follow the rounded top` : ''}`;
    else work = `${count(w, gs)} stitches for ${count(h, gr)} rows`;
    Object.assign(p, { crochet: 1, nostitch: 1, holes: [], sewn: 0, work, mat: leatherLabel(p.leather) });
    p.note = `crochet ${work}${p.wrap ? '; wrap it round cord filler and sew it closed along the underside' : ''}${p.note ? '; ' + p.note : ''}`;
    delete p.stitch;
    delete p.quilt;
    delete p.stitchOpen;
    delete p.punched;
    delete p.roundEnds;
  }
  if (mixed) for (const p of P) if (p.leather) p.mat = leatherLabel(p.leather);
  let holes = 0, cm2 = 0, liningCm2 = 0, sewn = sewnExtra;
  const byLeather = new Map(), byYarn = new Map();
  for (const p of P) {
    const xs = p.poly.map((q) => q[0]), ys = p.poly.map((q) => q[1]);
    if (!p.folds && Math.max(...ys) - Math.min(...ys) > 1.3 * (Math.max(...xs) - Math.min(...xs))) {
      const turn = (q) => [q[1], -q[0]];
      p.poly = p.poly.map(turn);
      if (p.stitch) p.stitch = p.stitch.map(turn);
      if (p.holes) p.holes = p.holes.map(([x, y, dx, dy]) => [y, -x, dy, -dx]);
      if (p.logo) p.logo = { ...p.logo, x: p.logo.y, y: -p.logo.x, w: p.logo.h, h: p.logo.w, rot: (p.logo.rot || 0) + 90 };
    }
    p.holes = p.nostitch ? [] : p.holes || [];
    p.cut = sa > 0 && !p.crochet ? offsetPoly(p.poly, sa) : p.poly;
    holes += p.holes.length * p.count;
    if (p.lining) liningCm2 += Math.abs(area(p.cut)) * p.count;
    else if (p.crochet) {
      const a = Math.abs(area(p.poly)) * p.count, key = p.leather.t + p.leather.c;
      if (!byYarn.has(key)) byYarn.set(key, { ...p.leather, cm2: 0, pieces: [] });
      const Y = byYarn.get(key);
      Y.cm2 += a;
      Y.pieces.push(p.name);
    } else {
      const a = Math.abs(area(p.cut)) * p.count, key = p.leather.t + p.leather.c;
      cm2 += a;
      if (!byLeather.has(key)) byLeather.set(key, { ...p.leather, cm2: 0, pieces: [] });
      const L = byLeather.get(key);
      L.cm2 += a;
      L.pieces.push(p.name);
    }
    sewn += p.sewn || 0;
    if (p.quilt && quilted) sewn += ((Math.abs(area(p.poly)) * 2 * Math.SQRT2) / st.quilt) * p.count * 0.6;
  }
  // saddle stitch: two needles each run the seam and pass through the stack at every hole
  const stack = ((welted ? 3 : 2) * st.thick) / 10;
  const thread = sewn > 0 ? (sewn * 2 + 2 * (sewn / pitch) * stack) * 1.1 + 60 : 0;

  // how each seam is made: leather to leather is saddle-stitched hole for hole; leather to crochet is sewn through
  // the leather's holes; crochet to crochet is joined in yarn, with no holes at all
  for (const s of seams) {
    if (!s.parts) continue;
    const n = s.parts.filter(isC).length;
    s.join = n === 2 ? 'yarn' : n === 1 ? 'mixed' : 'leather';
    delete s.parts;
  }
  // stitching that does not join two pieces
  if (topRows.l) seams.push({ n: g.s === 'pouch' ? 'Zip edges' : 'Top edge', l: topRows.l, h: topRows.h, joined: false });
  for (const p of P) {
    if (p.spine && !p.nostitch) seams.push({ n: `${p.name}, all round${p.count > 1 ? ` (× ${p.count})` : ''}`, l: plen(p.stitch, true), h: p.holes.length, joined: false });
    if (p.stitchOpen) seams.push({ n: `${p.name}, three sides`, l: plen(p.stitch, false), h: p.holes.length, joined: false });
  }
  if (st.lining !== 'none') {
    if (lin.fabric) hw.push([`Lining: ${lin.n.toLowerCase()}`, `${fmtL((liningCm2 * 1.15) / 140)} of 140 cm wide fabric`]);
    else hw.push([`Lining: ${lin.n.toLowerCase()}`, `${((liningCm2 * 1.2) / 929.03).toFixed(1)} sq ft`]);
    if (P.some((p) => !p.lining && !p.crochet && !p.spine)) hw.push(['Contact cement or lining adhesive', 'to bond lining to each leather panel before stitching']);
    if (P.some((p) => p.crochet && !p.spine)) hw.push(['Sewing thread to match the yarn', 'slip-stitch the lining to the crochet along the top edge; do not glue it']);
  } else if (liningCm2 > 0) hw.push(['Lining fabric for the pocket', `${fmtL((liningCm2 * 1.15) / 140)} of 140 cm wide fabric`]);
  // one finish for every metal part, listed after the last of them
  const lastMetal = hw.findLastIndex((r) => r[2]);
  if (lastMetal >= 0) {
    const fn = { gold: 'gold', silver: 'palladium (silver)', gunmetal: 'gunmetal', rose: 'rose gold' }[st.hwFinish];
    hw.splice(lastMetal + 1, 0, ['Metal finish for all hardware', fn]);
  }

  const hasStrap = P.some((p) => (p.name === 'Strap' || p.name === 'Handle') && !p.crochet && !/cord/.test(p.note || ''));
  const fits = fitChecks(g, { edge: m, clasp: st.clasp, hasFlap: flap, logo: st.logo !== 'none' ? logoPlace(st, g) : null, strapW: g.S, hasStrap });
  if (flap && st.clasp !== 'none' && (isC('flap') || isC('body'))) fits.push({ name: 'Clasp on crochet', ok: true, detail: 'Set each half of the clasp through a leather patch sewn behind the crochet, so its prongs grip firm leather, not yarn.' });
  // leather to buy: each leather's area with its own allowance for waste and matching, body first
  const leathers = [...byLeather.values()].map((L) => ({ ...L, pieces: [...new Set(L.pieces)], sqft: (L.cm2 / 929.03) * MAT[L.t].waste }));
  const total = leathers.reduce((a, L) => a + L.sqft, 0);
  // yarn to buy: each stitch's metres for its area, a tenth more for tails, joins and the swatch, by the cone
  const yarns = [...byYarn.values()].map((Y) => { const metres = (Y.cm2 / 100) * MAT[Y.t].yarn * 1.1; return { ...Y, pieces: [...new Set(Y.pieces)], m: metres, cones: Math.max(1, Math.ceil(metres / CONE_M)) }; });
  if (yarns.length) {
    const hooks = [...new Set(yarns.map((Y) => MAT[Y.t].hook))];
    hw.push([`Crochet hook, ${hooks.join(' and ')} mm`, 'or the size that gives the gauge on your swatch']);
    hw.push(['Blunt yarn needle and stitch markers', 'for joining panels and weaving in the tails']);
  }
  // exotics are sold by the skin: how many skins each takes, and whether every piece fits on one
  for (const L of leathers) {
    const sk = MAT[L.t].skin;
    if (!sk) continue;
    L.skins = Math.max(1, Math.ceil((L.cm2 * MAT[L.t].waste) / (sk.w * sk.l)));
    let big = null;
    for (const p of P) {
      if (p.lining || p.leather.t !== L.t || p.leather.c !== L.c) continue;
      const xs = p.cut.map((q) => q[0]), ys = p.cut.map((q) => q[1]), a = Math.max(...xs) - Math.min(...xs), b = Math.max(...ys) - Math.min(...ys);
      if (!((a <= sk.w && b <= sk.l) || (b <= sk.w && a <= sk.l)) && (!big || a * b > big.a * big.b)) big = { p, a, b };
    }
    const n = MAT[L.t].n.toLowerCase(), skin = `${/^[aeiou]/.test(n) ? 'an' : 'a'} ${n} skin, about ${fmt(sk.w, 0)} × ${fmt(sk.l, 0)}`;
    fits.push({
      name: `${mixed ? leatherLabel(L) : MAT[L.t].n} skin size`,
      ok: !big,
      detail: big
        ? `The ${big.p.name.toLowerCase()} is ${fmt(big.a)} × ${fmt(big.b)} and will not fit on ${skin}. Join it from two pieces with a seam, make the bag smaller, or make that part in another leather.`
        : `Every ${n} piece fits on ${skin}.`,
    });
  }
  return { g, P, seams, fits, holes, cm2, liningCm2, thread, leathers, yarns, sqft: total, mixed, hw: hw.map(([n, v]) => [n, v]) };
}
